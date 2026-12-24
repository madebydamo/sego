// His own words. A person records a word some times; the page then finds this word in the live sound.
// A small speech model (the first part of a keyword recogniser) turns the sound into 320 numbers every 40 ms. It learned from thousands of hours of speech, so these numbers
// follow the sounds of a word. A second, very small layer, trained for this page (model/ear/words.py), makes them more alike when other people talk at the same time. A sample is a short row of such numbers. The live row may be faster or slower than the sample (dynamic time warping).
import { clamp } from './dsp.js';
import { Bands } from './people.js';
const IN = 320, LONG = 4880, HOP = 2560, PER = 640, LEVEL = .08, FLOOR = .0015; // the model reads 305 ms each 160 ms and gives 4 rows of numbers
// A constant quiet noise covers small background sounds, so a silent room and a room with a fan look the same.
const hiss = (() => { let s = 77; const g = () => { let u = 0; for (let i = 0; i < 6; i++) { s = (s * 16807) % 2147483647; u += s / 2147483647; } return (u - 3) * 1.414; }; return Float32Array.from({ length: 48000 }, () => g() * FLOOR); })();
const loud = (x, a, b) => { let s = 1e-9; for (let i = a; i < b; i++) s += x[i] * x[i]; return s / Math.max(1, b - a); };

// where is the word in a sample of 2 s? It lies around the middle.
export function edges(x) {
  const n = Math.floor(x.length / 320), e = Array.from({ length: n }, (_, i) => 4.343 * Math.log(loud(x, i * 320, i * 320 + 320))), mid = n >> 1; let top = -99; for (let i = mid - 20; i < mid + 20; i++) top = Math.max(top, e[i] ?? -99);
  const on = i => e[i] > top - 26; let a = mid, b = mid; for (let i = mid, gap = 0; i >= 0 && gap < 11; i--) if (on(i)) { a = i; gap = 0; } else gap++; for (let i = mid, gap = 0; i < n && gap < 11; i++) if (on(i)) { b = i; gap = 0; } else gap++; return [Math.max(0, a * 320 - 320), Math.min(x.length, b * 320 + 640)];
}

// Finds one spoken word in the level of the sound
export class Catch {
  constructor() { this.low = null; this.on = 0; this.off = 0; this.at = 0; }
  put(db, n) { // db: level of the newest 20 ms, n: number of values up to now. Returns [start, end] of a word
    this.low = this.low === null ? db : this.low + (db < this.low ? (db - this.low) * .15 : .012); const up = db > Math.max(this.low + 11, -62);
    if (!this.at) { this.on = up ? this.on + 1 : 0; if (this.on >= 3) { this.at = n - 960; this.end = n; this.off = 0; } return null; }
    if (up) { this.end = n; this.off = 0; } else this.off++; if (this.off < 18 && n - this.at < 32000) return null;
    const a = this.at, b = this.end; this.at = this.on = 0; return b - a > 2400 && b - a < 25600 ? [a, b] : null;
  }
}

// How alike must a sample be? A long sample cannot fit by chance so easily, so its limit is lower. Measured with 1 to 2 hours of talk (docs/listening.md).
const need = rows => clamp(.56 - (rows - 17) * .0073, .43, .6);

// one sample against the live rows
class Match {
  constructor(rows) { this.rows = rows; this.need = need(rows.length); const m = this.m = rows.length; this.s = new Float64Array(m); this.c = new Float64Array(m); this.clear(); }
  clear() { this.s.fill(-1e6); this.c.fill(1); }
  put(v) { // returns how alike the best way through the sample is that ends now, -1..1
    const { m, s, c, rows } = this; for (let i = m - 1; i >= 0; i--) {
      let d = 0; const r = rows[i]; for (let k = 0; k < r.length; k++) d += r[k] * v[k];
      let S = i ? s[i - 1] : 0, C = i ? c[i - 1] : 0, q = (S + d) / (C + 1); const q0 = (s[i] + d) / (c[i] + 1) - .02; if (q0 > q) { q = q0; S = s[i]; C = c[i]; } if (i > 1) { const q2 = (s[i - 2] + d) / (c[i - 2] + 1) - .02; if (q2 > q) { S = s[i - 2]; C = c[i - 2]; } } s[i] = S + d; c[i] = C + 1;
    } return s[m - 1] / c[m - 1];
  }
}

export class Words {
  // net: { run(x, state) -> [rows, state], and the small layer (words.json, words.bin) }; it comes later, when the model is there
  constructor(words, sense, say) { this.say = say; this.net = null; this.bands = new Bands(7600); this.known = new Map(); this.next = 0; this.state = null; this.rec = null; this.pend = null; this.wait = 0; this.set(words || [], sense); }
  // sense 0..100: how easily he reacts
  set(words, sense = 50) { this.words = words; this.ease = (sense - 50) * .0018; this.todo = words.filter(w => { const k = this.known.get(w.id); return !k || k.key !== this.key(w); }); for (const id of [...this.known.keys()]) if (!words.some(w => w.id === id)) this.known.delete(id); if (this.net && !this.todo.length && this.known.size) this.compare(); }
  key(w) { return w.samples.length + ':' + w.samples.reduce((s, x) => s + x[1000] * 3 + x[16000] + x[15000] * 7, 0); }
  record(on) { this.rec = on ? { c: new Catch(), hit: null } : null; }
  due(n) { return !!this.net && !!(this.todo.length || (this.rec && this.rec.hit && n >= this.rec.hit[2]) || (this.words.length && n >= this.next)); }
  // each 20 ms
  hear(db, n) { const R = this.rec; if (R && !R.hit) { const h = R.c.put(db, n); if (h) R.hit = [...h, Math.max(h[1] + 4800, ((h[0] + h[1]) >> 1) + 16000)]; } }
  async rows(x, state) { const f = this.bands.make(x, false), [out, st] = await this.net.run(f.data, state), o = []; for (let r = 0; r < out.length / IN; r++) o.push(this.even(out.subarray(r * IN, r * IN + IN))); return [o, st]; }
  even(x) { // the small layer: 320 -> middle -> out, then length 1
    const { mean, scale, size: [, H, O], a, aa, b, bb, w } = this.net, u = new Float32Array(IN), h = new Float32Array(H), v = new Float32Array(O); for (let k = 0; k < IN; k++) u[k] = (x[k] - mean[k]) * scale[k];
    for (let i = 0; i < H; i++) { let s = 0; for (let k = 0, p = i * IN; k < IN; k++) s += w[p + k] * u[k]; h[i] = Math.max(0, s * a[i] + aa[i]); } let n = 1e-9; for (let i = 0; i < O; i++) { let s = 0; for (let k = 0, p = H * IN + i * H; k < H; k++) s += w[p + k] * h[k]; v[i] = s * b[i] + bb[i]; n += v[i] * v[i]; } n = 1 / Math.sqrt(n); for (let i = 0; i < O; i++) v[i] *= n; return v;
  }
  async learn(w) {
    const M = [], A = []; let sec = 0; for (const i16 of w.samples) {
      const x = Float32Array.from(i16, v => v / 32768), [a, b] = edges(x), g = LEVEL / Math.sqrt(loud(x, a, b)), y = new Float32Array(16000 + x.length + 9600); for (let i = 0; i < y.length; i++) y[i] = clamp((x[i - 16000] || 0) * g + hiss[i % 48000], -1, 1); const all = []; let st = null, r;
      for (let i = 0; i + LONG <= y.length; i += HOP) { [r, st] = await this.rows(y.subarray(i, i + LONG), st); all.push(...r); } const from = Math.floor((16000 + a - 900) / PER), to = Math.floor((16000 + b + 1700) / PER); M.push(all.slice(from, to)); A.push(all); sec += (b - a) / 16000 / w.samples.length;
    } this.known.set(w.id, { key: this.key(w), rows: M, all: A, sec, M: M.filter(m => m.length > 3).map(m => new Match(m)) }); if (!this.todo.length) this.compare();
  }
  // How good is each word? own: how alike its samples are (each one against the others). other: how alike the nearest other word is. Above 0 he would react.
  compare() {
    const best = (rows, all) => { const m = new Match(rows); let s = -1; for (const v of all) s = Math.max(s, m.put(v)); return s - m.need + this.ease; }, out = {};
    for (const [id, k] of this.known) {
      const own = k.all.map((a, i) => Math.max(-1, ...k.rows.map((r, j) => i === j || r.length < 4 ? -1 : best(r, a)))).sort((a, b) => a - b); let other = -1, like = null; for (const [i2, k2] of this.known) if (i2 !== id) { const L = k2.all.map(a => Math.max(-1, ...k.rows.filter(r => r.length > 3).map(r => best(r, a)))).sort((a, b) => a - b), s = L[L.length >> 1]; if (s > other) { other = s; like = i2; } }
      out[id] = { own: own[own.length > 2 ? 1 : 0], other, like, sec: k.sec };
    } this.say('check', { words: out });
  }
  async step(n, tape, gain) {
    if (this.todo.length) { await this.learn(this.todo.shift()); this.state = null; return; }
    const R = this.rec; if (R && R.hit && n >= R.hit[2]) { // one sample: 2 s with the word in the middle, with an even level
      const end = ((R.hit[0] + R.hit[1]) >> 1) + 16000, x = tape.last(32000, n - end); let p = 1e-6; for (const v of x) p = Math.max(p, Math.abs(v)); const s = Int16Array.from(x, v => v / p * 26000); R.hit = null; R.c = new Catch(); this.say('sample', { sample: s }); return; }
    if (!this.words.length || n < this.next) return; if (!this.state || n - this.next > 16000) { // never listen to old sound: a late reaction is worse than none
      this.state = null; this.next = n; }
    const x = tape.last(LONG, n - this.next), y = new Float32Array(LONG), at = this.next - LONG; for (let i = 0; i < LONG; i++) y[i] = clamp(x[i] * gain + hiss[(at + i + 48000) % 48000], -1, 1); this.next += HOP; const [rows, st] = await this.rows(y, this.state); this.state = st; const near = {};
    for (const v of rows) {
      this.wait--; let top = null; for (const [id, k] of this.known) { let s = -1; for (const m of k.M) s = Math.max(s, m.put(v) - m.need + this.ease); near[id] = Math.max(near[id] || 0, .7 + s * 1.5); if (!top || s > top.s) top = { id, s }; }
      if (top && top.s > 0 && this.wait <= 0 && (!this.pend || top.s > this.pend.s)) this.pend = { ...top, left: this.pend ? this.pend.left : 4 }; // 4 rows = 160 ms: maybe another word fits even better
      if (this.pend && --this.pend.left < 0) { const { id, s } = this.pend, w = this.words.find(w => w.id === id); this.pend = null; this.wait = 25; for (const k of this.known.values()) for (const m of k.M) m.clear(); if (w && !R) this.say('word', { id, name: w.name, act: w.act, score: s }); } // then 1 s without a second reaction, and the same word cannot count again
    } this.say('near', { scores: near });
  }
}
