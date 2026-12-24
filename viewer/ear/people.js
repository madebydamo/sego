// How many people talk? An estimate in two parts:
// 1. A segmentation model looks at the last 10 s and marks up to 3 voices, also when two people talk at once.
// 2. Every 4 s a voice model turns each of these voices into a list of 192 numbers. It gets only the parts in which this person talks alone. Lists of the same person are similar.
// Groups of similar lists in the last 60 s = people. Somebody who is quiet for 40 s still counts.
// It never knows who somebody is, and it forgets everything after 60 s.
import { FFT, bands, bandPower, hann, clamp } from './dsp.js';
const SETS = [[], [0], [1], [2], [0, 1], [0, 2], [1, 2]]; // the 7 answers of the segmentation model
export const HOP = 64000, KEEP = 60, ALIKE = .46, LEAST = 2; // LEAST: so many seconds of speech make a person

// Output of the segmentation model (frames x 7) -> who is active in each frame
export function voices(out, frames) { const a = new Uint8Array(frames); for (let i = 0; i < frames; i++) { let b = 0; for (let k = 1; k < 7; k++) if (out[i * 7 + k] > out[i * 7 + b]) b = k; for (const s of SETS[b]) a[i] |= 1 << s; } return a; }

// The rows of the voice model (100 per second) in which each voice talks alone, at most the newest 5 s. A voice with less than 1 s says too little.
export function alone(act, frames) { const F = act.length, r = [[], [], []]; for (let i = 0; i < frames; i++) { const a = act[Math.min(F - 1, Math.floor((i + 1) / frames * F))]; if (a && !(a & (a - 1))) r[a >> 1].push(i); } return r.filter(x => x.length >= 100).map(x => ({ rows: x.slice(-500), sec: x.length / 100 })); }

// Input of the voice model: 80 mel bands every 10 ms, as in the Kaldi toolkit
export class Bands {
  constructor(high = 8000) { this.fft = new FFT(512); this.B = bands(80, 20, high, 512); this.w = Float64Array.from({ length: 400 }, (_, i) => Math.pow(.5 - .5 * Math.cos(2 * Math.PI * i / 399), .85)); this.one = new Float64Array(400).fill(1); this.p = new Float64Array(257); this.f = new Float64Array(400); this.e = new Float64Array(80); }
  make(x) {
    const n = 1 + Math.floor((x.length - 400) / 160), out = new Float32Array(n * 80), { f, w, e } = this;
    for (let i = 0; i < n; i++) { const a = i * 160; let m = 0; for (let k = 0; k < 400; k++) m += x[a + k]; m /= 400; for (let k = 399; k > 0; k--) f[k] = (x[a + k] - m - .97 * (x[a + k - 1] - m)) * w[k]; f[0] = (x[a] - m) * .03 * w[0]; this.fft.power(f, 0, this.one, this.p); bandPower(this.p, this.B, e); for (let b = 0; b < 80; b++) out[i * 80 + b] = Math.log(Math.max(e[b], 1.19e-7)); }
    return { data: out, frames: n };
  }
}
// Some rows of the bands, without the mean of each band
export function level(x, rows) { const n = rows.length, y = new Float32Array(n * 80); for (let b = 0; b < 80; b++) { let m = 0; for (const i of rows) m += x[i * 80 + b]; m /= n; for (let r = 0; r < n; r++) y[r * 80 + b] = x[rows[r] * 80 + b] - m; } return y; }

// A list from little speech is less exact, so two lists of the same person are less similar. This part of the likeness is left (measured with 92 minutes of talk).
const clear = sec => Math.min(1, sec / (sec + .9) / .847);
export class People {
  constructor() { this.items = []; this.now = 0; this.count = 0; this.raw = 0; this.wish = 0; this.since = 0; this.heard = -99; this.old = true; this.sum = 0; }
  // One voice of the window that ends at t (s). sec: how long it talks alone in this window.
  voice(t, v, sec) { let s = 0; for (const x of v) s += x * x; s = 1 / Math.sqrt(s) / clear(sec); this.items.push({ t, sec, w: clear(sec) ** 2, v: Float32Array.from(v, x => x * s) }); this.old = true; }
  // act: activity of the last 10 s. n voices with more than 1.5 s of speech = at least n people.
  segments(t, act) { const n = [0, 0, 0], s = 10 / act.length; for (const a of act) for (let k = 0; k < 3; k++) if (a >> k & 1) n[k] += s; this.now = n.filter(x => x > 1.5).length; }
  // Groups of similar lists (average link). Two voices in one window are two people. Returns the seconds of speech of each group.
  groups() {
    const I = this.items, S = I.map(a => I.map(b => { if (a.t === b.t) return -.5; let s = 0; for (let k = 0; k < a.v.length; k++) s += a.v[k] * b.v[k]; return s; })), g = I.map(a => a.w), sec = I.map(a => a.sec), on = I.map((_, i) => i);
    for (;;) { let best = ALIKE, a = -1, b = -1; for (let i = 0; i < on.length; i++) for (let j = 0; j < i; j++) if (S[on[i]][on[j]] > best) { best = S[on[i]][on[j]]; a = on[j]; b = on[i]; } if (a < 0) break; for (const k of on) if (k !== a && k !== b) S[a][k] = S[k][a] = (S[a][k] * g[a] + S[b][k] * g[b]) / (g[a] + g[b]); g[a] += g[b]; sec[a] += sec[b]; on.splice(on.indexOf(b), 1); }
    return on.map(i => sec[i]).sort((a, b) => b - a);
  }
  // The number of people at time t. talk: part of the last 6 s with speech. sound: how sure the sound model hears a voice (talk or laughter) now. The number changes only when the new value stays for some seconds.
  // One of the two models can miss a voice. So 0 needs both: no voice for some seconds.
  update(t, talk, sound = 0) {
    const n = this.items.length; this.items = this.items.filter(i => i.t > t - KEEP); if (this.old || n !== this.items.length) { this.sum = this.groups().filter(s => s >= LEAST).length; this.old = false; }
    const now = talk > .06 || sound > .35; if (now || talk > .02 && this.count) this.heard = t; this.raw = this.heard < t - 3 ? 0 : Math.max(this.sum, this.now, 1);
    if (this.raw !== this.wish) { this.wish = this.raw; this.since = t; } const wait = !this.count ? .3 : this.wish > this.count ? 1.5 : 2.5; if (this.wish !== this.count && t - this.since >= wait) this.count = this.wish; return this.count;
  }
}

// How do the people talk? 12 values of the last 8 s are measured against what is usual in this room and for these voices (a slow mean of the last 3 minutes).
// So a quiet microphone, an echo or a high voice changes nothing. Results, each 0..1:
//   lively: .3 is usual, 1 is much more energy (higher, louder, sharper voices)   firm: part of this energy that is strong and not cheerful
//   low: slower and softer talk with more pauses                                 hush: whispering
//              pitch   treble   bass   loud   shout   rate   talk  laugh  child    cry  whisper  tone
const USUAL = [ 9.21, -11.36, -3.39,     0, -9.07, 2.88,   .68, -8.74, -8.21, -9.04,  -9.1,   .78]; // before the room is known (measured with 100 minutes of talk)
const SPREAD = [ 5.39,  4.63,  5.84,   8.9,    .4,  .72,   .22,    .8,  1.21,   .63,  1.17,   .11];
const POWER = [   .7,     1,    .7,     1,     1,   .4,     0,     0,     0,     0,     0,     0], SLOW = [-.5, -1, -.5, -.5, 0, -1, -1, 0, 0, 0, 0, 0], CHEER = [0, -.6, 0, -.3, -.5, 0, 0, 1, .7, .5, 0, 0], WHISPER = [0, 0, 0, -.5, 0, 0, 0, 0, 0, 0, 1, -1];
const EDGES = [80, 500, 1000, 2000, 4000].map(f => Math.round(f / 15.625)), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0), part = (a, p) => a[Math.floor((a.length - 1) * p)], up = (x, a, b) => clamp((x - a) / (b - a)), order = a => a.sort((x, y) => x - y);
export class Voice {
  constructor() { this.h = []; this.y = []; this.db = []; this.n = 0; this.mean = null; this.lively = .3; this.firm = .5; this.low = 0; this.hush = 0; this.glow = -1.5; this.x = new Float64Array(400); this.c = new Float64Array(121); this.fft = new FFT(1024); this.w = hann(1024); this.p = new Float64Array(513); this.e = [0, 0]; this.off = [1.6, 1.8]; }
  // x: 1024 values (64 ms), the newest last. Call it each 40 ms, also in silence: the quietest moments show the noise of the room.
  hear(x, t) {
    const n = 400, d = this.x, a = x.length - 800, c = this.c; let e = 0; for (let i = 0; i < n; i++) { d[i] = (x[a + 2 * i] + x[a + 2 * i + 1]) / 2; e += d[i] * d[i]; } const db = 10 * Math.log10(e / n + 1e-10); this.db.push(db); if (this.db.length > 1500) this.db.shift(); if (db < this.floor + 8) return this.h.push([t, db, 0, 0]); // 8000 values per second are enough for the pitch
    let best = 0, lag = 0; for (let k = 18; k <= 120; k++) { let s = 0, p = 1e-12, q = 1e-12; for (let i = 0; i + k < n; i++) { s += d[i] * d[i + k]; p += d[i] * d[i]; q += d[i + k] * d[i + k]; } c[k] = s / Math.sqrt(p * q); }
    for (let k = 19; k < 120; k++) if (c[k] > c[k - 1] && c[k] >= c[k + 1] && c[k] > best * 1.08) { best = c[k]; lag = k; }
    this.fft.power(x, x.length - 1024, this.w, this.p); const b = []; for (let i = 0; i < 4; i++) { let s = 1e-12; for (let k = EDGES[i]; k < EDGES[i + 1]; k++) s += this.p[k]; b.push(s); } this.h.push([t, db, best > .55 ? 12 * Math.log2(8000 / lag / 100) : 0, best > .55 ? 1 : 0, ...b]);
  }
  sound(t, tone) { this.y.push([t, ...tone]); } // tone: from sounds.js
  // Once per second. talk: does somebody talk?
  update(t, talk) {
    this.h = this.h.filter(h => h[0] > t - 8); this.y = this.y.filter(y => y[0] > t - 8); this.floor = part(order(this.db.slice()), .05); const H = this.h, on = H.filter(h => h[1] > this.floor + 8 && h.length > 4), Y = this.y, ease = (k, v, r) => { this[k] += (v - this[k]) * r; };
    if (!talk || on.length < 20 || !Y.length || H.length < 100) { ease('lively', .3, .1); ease('low', 0, .1); ease('hush', 0, .1); return this; }
    const b = [4, 5, 6, 7].map(i => 10 * Math.log10(on.reduce((s, h) => s + h[i], 0) / on.length)), v = on.filter(h => h[3]), y = i => Y.reduce((s, q) => s + q[i], 0) / Y.length, m = this.mean || (this.mean = USUAL.slice());
    let peaks = 0; const s = H.map((h, i) => (H[Math.max(0, i - 1)][1] + h[1] + H[Math.min(H.length - 1, i + 1)][1]) / 3); for (let i = 1; i + 1 < s.length; i++) if (s[i] > s[i - 1] && s[i] >= s[i + 1] && s[i] > this.floor + 8) peaks++;
    const x = [v.length > 8 ? part(order(v.map(h => h[2])), .5) : m[0], (b[2] + b[3] - b[0] - b[1]) / 2, b[1] - b[0], part(order(on.map(h => h[1])), .8), y(4), peaks / (H.length * .04), on.length / H.length, y(1), y(2), y(3), y(5), v.length / on.length];
    if (!this.n) m[3] = x[3]; this.n++; for (let i = 0; i < 12; i++) m[i] += (x[i] - m[i]) / Math.min(180, this.n + (i === 3 ? 3 : 15));
    const z = x.map((q, i) => clamp((q - .8 * m[i] - .2 * (i === 3 ? m[3] : i ? USUAL[i] : m[0])) / SPREAD[i], -4, 4)), far = x.map((q, i) => clamp((q - (i === 3 ? m[3] : .4 * m[i] + .6 * USUAL[i])) / SPREAD[i], -4, 4)); // a whisper stays a whisper, also when all people whisper
    const hush = up(dot(far, WHISPER), 2.4, 3.6), k = [dot(z, POWER), dot(z, SLOW)].map((q, i) => { const r = 1 / Math.min(180, this.n + 40), o = q - .8 * this.e[i]; if (!hush) { this.e[i] += o * r; this.off[i] += (Math.abs(o) - this.off[i]) * r; } return o / Math.max(.75, 1.25 * this.off[i]); });
    const g = order(Y.filter(q => q[0] > t - 6).map(q => q[6])).slice(-3).reduce((s, q, i, a) => s + q / a.length, 0); this.glow += (g - this.glow) / Math.min(180, this.n + 30);
    const merry = Math.max(up(g, .5, 1.8), up(g - .7 * this.glow + .3 * 1.5, .7, 2)); // laughing voices: clearly, or more than usual here
    this.see = { x, z, k, hush, merry, cheer: dot(z, CHEER) + 1.5 * merry }; ease('hush', hush, .35); ease('lively', .3 + .7 * Math.max(merry, up(k[0], .1, 1.2)) * (1 - hush), .3); ease('low', up(k[1], .3, 1.4) * (1 - hush) * (1 - up(k[0], 0, .7)) * (1 - merry), .3); ease('firm', clamp(.5 - .6 * (this.see.cheer - .1)), .2); return this;
  }
}
