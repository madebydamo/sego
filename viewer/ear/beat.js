// Tempo and beat of music, from the sound alone and without a trained model.
//
// 1. Onsets: how much louder each of 40 frequency bands becomes from one moment to the next (100 values per second). Each band is measured against its own
//    loudness of the last seconds, so quiet music counts as much as loud music. The bands make five groups, from the bass drum to the cymbals.
// 2. A long memory (14 s): how well do the onsets of each group repeat after each time from 0.2 to 4.6 s? Groups that repeat well count most. Talk does not repeat.
//    From this comes a score for each tempo. One tempo is held until another one is clearly better. A short memory (5 s) notices a new piece of music.
// 3. A hidden Markov model holds the chance of each pair (tempo, place in the beat). Each step moves every pair on by 10 ms.
//    At a beat the tempo may change a little. An onset makes the pairs that expect a beat now more likely. Tempos with a bad score lose weight.
// 4. A slow phase lock turns the most likely pair into a smooth clock: `f` beats per second, `x` counted beats.
import { FFT, hann, bands, bandPower, clamp } from './dsp.js';
const HOP = 160, WIN = 1024, N = 1024, FPS = 100, LOW = 54, HIGH = 200; // LOW, HIGH: beats per minute
const WIDE = 12, STIFF = 90, PULL = 1.2, KEEP = .02, TAU = 2 * Math.PI; // a beat fills 1 / WIDE of the time between two beats
const GROUP = [0, 6, 14, 22, 31, 40], LAGS = 462, MEM = 14, SHORT = 5, HOLD = 1.25, REG = .010, BASS = [3, 1, 1, 1, 1]; // groups of bands: up to about 210, 700, 1700, 3900, 7600 Hz. MEM: seconds. HOLD: so much better must another tempo be

export class Onset {
  constructor() { this.fft = new FFT(N); this.win = hann(WIN); this.B = bands(40, 35, 7600, N); this.p = new Float64Array(N / 2 + 1); this.e = new Float64Array(40); this.hist = [0, 1, 2].map(() => new Float64Array(40)); this.k = 0; this.gain = new Float64Array(40).fill(1e-3); this.all = 1e-3; this.mean = new Float64Array(5); this.dev = new Float64Array(5).fill(.1); this.out = new Float64Array(5); }
  // x: at least WIN values, the newest last. Returns the strength of the onset in each group: about 0 = as usual, 2 = a clear hit.
  step(x) { this.fft.power(x, x.length - WIN, this.win, this.p); bandPower(this.p, this.B, this.e); return this.flux(this.e); }
  flux(e) {
    const { hist, gain, mean, dev, out } = this, now = hist[this.k % 3], old = hist[(this.k + 1) % 3], w = Math.max(.004, 1 / ++this.k); let tot = 0; for (let b = 0; b < 40; b++) tot += e[b] / 40; this.all += (tot - this.all) * (tot > this.all ? .05 : .003);
    for (let b = 0; b < 40; b++) { gain[b] += (e[b] - gain[b]) * (e[b] > gain[b] ? .05 : .003); now[b] = Math.log1p(20 * e[b] / (gain[b] + .03 * this.all + 1e-8)); }
    for (let g = 0; g < 5; g++) { const a = GROUP[g], z = GROUP[g + 1]; let f = 0; for (let b = a; b < z; b++) f += Math.max(0, now[b] - Math.max(old[b], b ? old[b - 1] : 0, b < 39 ? old[b + 1] : 0)); f /= z - a; mean[g] += (f - mean[g]) * w; dev[g] += (Math.abs(f - mean[g]) - dev[g]) * w; out[g] = clamp((f - mean[g]) / (dev[g] * 2 + 1e-4), -1, 4); }
    return out;
  }
}

export class Beat {
  constructor() {
    this.on = new Onset(); const lo = Math.round(6000 / HIGH), hi = Math.round(6000 / LOW), T = this.T = []; let at = 0;
    for (let t = lo; t <= hi; t++) { T.push({ t, at, pr: Math.exp(-.5 * (Math.log2(6000 / t / 115) / .6) ** 2), like: Math.exp(-.5 * (Math.log2(6000 / t / 105) / .45) ** 2) }); at += t; } // people prefer tempos near 115
    this.p = new Float64Array(at).fill(1 / at); this.ptr = new Int32Array(T.length); this.out = new Float64Array(T.length); this.mass = new Float64Array(T.length); this.fit = new Float64Array(T.length).fill(1);
    this.M = T.map(a => { const w = T.map(b => Math.exp(-STIFF * Math.abs(b.t / a.t - 1))), s = w.reduce((x, y) => x + y); return Float64Array.from(w, v => v / s); });
    const ps = T.reduce((s, t) => s + t.pr, 0); for (const t of T) t.pr /= ps;
    this.past = GROUP.slice(1).map(() => new Float64Array(2 * LAGS)); this.rep = GROUP.slice(1).map(() => new Float64Array(LAGS)); this.fast = GROUP.slice(1).map(() => new Float64Array(LAGS)); this.share = new Float64Array(5).fill(.2); this.q = new Float64Array(LAGS); this.score = new Float64Array(T.length); this.now = new Float64Array(T.length); this.held = -1; this.other = 0;
    this.n = 0; this.act = 0; this.f = 0; this.x = 0; this.tempo = 0; this.place = 0; this.sharp = 0; this.regular = 0; this.sure = 0; this.err = 0; this.beats = 0;
  }
  // One step of 10 ms. x = the newest sound, at least WIN values.
  step(x) { return this.put(this.on.step(x)); }
  put(g) {
    let a = 0, all = 0; const at = this.n % LAGS + LAGS, m = Math.min(this.n++, LAGS - 1), keep = 1 - 1 / (MEM * FPS), lose = 1 - 1 / (SHORT * FPS); for (let i = 0; i < 5; i++) { const h = this.past[i], r = this.rep[i], s = this.fast[i], v = g[i]; h[at] = h[at - LAGS] = v; for (let k = 0; k <= m; k++) { const y = v * h[at - k]; r[k] = r[k] * keep + y; s[k] = s[k] * lose + y; } a += this.share[i] * BASS[i] * clamp(.1 + v / 2); all += this.share[i] * BASS[i]; } a /= all; if (this.n % 25 === 0 && this.n > 200) this.choose();
    const { T, p, ptr, out, mass, fit } = this, n = T.length, hit = Math.max(.02, a), miss = Math.max(.02, 1 - a) * 1.6 / (WIDE - 1); this.act = a;
    // ptr[i]: where place 0 of the beat is in the ring of tempo i. One step back = every place moves on by one, and the last place becomes place 0.
    let flow = 0; for (let i = 0; i < n; i++) { const { t, at } = T[i]; ptr[i] = ptr[i] ? ptr[i] - 1 : t - 1; flow += out[i] = p[at + ptr[i]]; }
    for (let j = 0; j < n; j++) { const { at, pr } = T[j]; let s = 0; for (let i = Math.max(0, j - 14); i < Math.min(n, j + 15); i++) s += out[i] * this.M[i][j]; p[at + ptr[j]] = s + flow * KEEP * pr; }
    let sum = 0; for (let i = 0; i < n; i++) { const { t, at } = T[i], w = Math.max(1, Math.round(t / WIDE)), q = ptr[i], g = fit[i]; let m = 0; for (let k = 0; k < t; k++) { let j = q + k; if (j >= t) j -= t; m += (p[at + j] *= g * (k < w ? hit : miss)); } mass[i] = m; sum += m; }
    const z = 1 / sum; for (let i = 0; i < p.length; i++) p[i] *= z; for (let i = 0; i < n; i++) mass[i] *= z;
    let best = 0, bm = 0; for (let i = 0; i < n; i++) { let m = 0; for (let k = Math.max(0, i - 2); k <= Math.min(n - 1, i + 2); k++) m += mass[k]; if (m > bm) { bm = m; best = i; } }
    // Tempo and place in the beat: the average of the tempos close to the best one
    let c = 0, s = 0, tm = 0, w = 1e-12;
    for (let i = Math.max(0, best - 2); i <= Math.min(n - 1, best + 2); i++) { const { t, at } = T[i], q = ptr[i]; tm += mass[i] * t; w += mass[i]; for (let k = 0; k < t; k++) { let j = q + k; if (j >= t) j -= t; const v = p[at + j], y = TAU * (k + .5) / t; c += v * Math.cos(y); s += v * Math.sin(y); } }
    this.tempo = 6000 * w / tm; this.place = Math.atan2(s, c) / TAU; this.sharp = Math.hypot(c, s) / w; this.sure += (this.sharp * bm * clamp((this.regular - REG) / .016) - this.sure) * .01; this.follow(1 / FPS); return this;
  }
  // A score for each tempo from one of the two memories. Returns the best one, and how well the onsets repeat.
  // The self-similarity has false peaks at slower tempos, its spectrum has false peaks at faster ones. Only the true tempo is strong in both.
  rate(rep, out, share) {
    const { T, q } = this, w = [0, 0, 0, 0, 0], n = T.length; let sum = 1e-9, mean = 0, max = 0, top = 0; q.fill(0);
    const soft = (r, k) => r[k - 2] + r[k + 2] + 2 * (r[k - 1] + r[k + 1]) + 3 * r[k], near = k => Math.max(q[k - 1], q[k], q[k + 1]);
    for (let g = 0; g < 5; g++) { const r = rep[g]; for (let k = 30; k < 240; k++) w[g] = Math.max(w[g], soft(r, k)); sum += w[g] = w[g] / (9 * r[0] + .01) + 1e-4; }
    for (let g = 0; g < 5; g++) { const r = rep[g], c = w[g] / sum / (9 * r[0] + .01); if (share) share[g] += (w[g] / sum - share[g]) * .1; for (let k = 20; k < LAGS - 2; k++) q[k] += c * soft(r, k); } for (let k = 30; k < LAGS - 2; k++) mean += q[k] / (LAGS - 32);
    for (let i = 0; i < n; i++) {
      const { t, like } = T[i], c = Math.max(0, near(t) + near(2 * t) + .6 * near(3 * t) + near(4 * t)) / 3.6, a = 2 * Math.cos(TAU / t); let s = 0, x = Math.cos(TAU * 20 / t), y = Math.cos(TAU * 19 / t); for (let k = 20; k < LAGS - 2; k++) { s += (q[k] - mean) * (1 - k / LAGS) * x; const z = a * x - y; y = x; x = z; }
      const v = Math.sqrt(c * Math.max(0, s) / 220); if (v > max) max = v; out[i] = v * like; if (out[i] > out[top]) top = i;
    }
    return [top, max];
  }
  // Four times per second: holds one tempo, and makes the hidden Markov model prefer it.
  choose() {
    const { T, fit, score, now, rep, fast } = this, n = T.length, best = (s, i) => { let b = i; for (let k = Math.max(0, i - 2); k <= Math.min(n - 1, i + 2); k++) if (s[k] > s[b]) b = k; return b; }; let h = this.held;
    // another piece of music: the short memory hears another tempo clearly. Then the long memory starts again with the short one. Half, double and 3 : 2 can be the same piece.
    const [fresh, clear] = this.rate(fast, now), way = h < 0 ? 0 : Math.abs(Math.log2(T[h].t / T[fresh].t)), kin = Math.abs(way - 1) < .06 || Math.abs(way - .585) < .06; this.other = h >= 0 && !kin && clear > .035 && now[fresh] > 1.6 * now[best(now, h)] ? this.other + 1 : 0; if (this.other > 7) { this.other = 0; rep.forEach((r, g) => r.set(fast[g])); score.fill(0); h = -1; }
    const [, max] = this.rate(rep, now, this.share); this.regular = max * clamp(this.n / 1200); const u = h < 0 ? 1 : .06; let top = 0; for (let i = 0; i < n; i++) { score[i] += (now[i] - score[i]) * u; if (score[i] > score[top]) top = i; }
    // the held tempo: it may drift, and another tempo takes its place only if that one is clearly better. Music that fades is no reason for another tempo.
    if (h >= 0) h = best(score, h); if (h < 0 || score[top] > (this.sure > .2 && max < REG + .016 ? 2 : HOLD) * score[h]) h = top; this.held = h;
    const m = score[h] * HOLD + 1e-6; for (let i = 0; i < n; i++) fit[i] = Math.exp(PULL * Math.min(0, score[i] * (Math.abs(i - h) < 3 ? HOLD : 1) - m) / m);
  }
  // The smooth clock. It never jumps: it corrects its speed and its place slowly.
  follow(dt) {
    const f = this.tempo / 60; if (!this.f) { this.f = f; this.x = this.place; }
    this.f += (f - this.f) * dt / .8; this.err = this.place - this.x - Math.round(this.place - this.x); const b = Math.floor(this.x); this.x += this.f * dt + this.err * dt / .35;
    if (Math.floor(this.x) > b) this.beats++;
  }
}
Beat.FPS = FPS; Beat.HOP = HOP; Beat.WIN = WIN;
