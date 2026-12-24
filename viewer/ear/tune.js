// What a piece of music feels like, as two numbers: energy (0 calm .. 1 strong) and bright (-1 dark .. 1 bright).
// Energy: level, onsets per second, share of high tones. Bright: major or minor key, tempo, share of high tones.
import { FFT, hann, clamp, RATE } from './dsp.js';
const N = 4096, MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]; // how well each tone fits a key (Krumhansl)
const norm = a => { const m = a.reduce((x, y) => x + y) / 12, b = a.map(v => v - m), s = Math.hypot(...b); return b.map(v => v / s); }, MA = norm(MAJ), MI = norm(MIN);
export class Tune {
  constructor() { this.fft = new FFT(N); this.win = hann(N); this.p = new Float64Array(N / 2 + 1); this.c = new Float64Array(12); this.now = new Float64Array(12); this.tone = new Int8Array(N / 2 + 1).fill(-1); for (let k = 1; k <= N / 2; k++) { const f = k * RATE / N; if (f > 80 && f < 2000) this.tone[k] = ((Math.round(12 * Math.log2(f / 440)) + 69) % 12 + 12) % 12; } this.major = 0; this.high = 0; this.key = 0; this.w = 0; }
  // Call it about 5 times per second with at least 4096 values.
  step(x, dt = .2) {
    const { p, c, now, tone } = this; this.fft.power(x, x.length - N, this.win, p); now.fill(0); let lo = 1e-9, hi = 1e-9;
    for (let k = 2; k < N / 2; k++) { const v = Math.sqrt(p[k]); if (k > 384) hi += v; else lo += v; if (tone[k] >= 0 && p[k] > p[k - 1] && p[k] > p[k + 1]) now[tone[k]] += v; } // only peaks; bin 384 = 1500 Hz
    let s = 1e-9; for (const v of now) s += v; const a = 1 - Math.exp(-dt / 12); for (let i = 0; i < 12; i++) c[i] += (now[i] / s - c[i]) * a; this.w += (1 - this.w) * a; this.high += (hi / (hi + lo) - this.high) * a;
    const q = norm(Array.from(c)); let M = -1, m = -1; for (let k = 0; k < 12; k++) { let u = 0, v = 0; for (let i = 0; i < 12; i++) { u += q[(i + k) % 12] * MA[i]; v += q[(i + k) % 12] * MI[i]; } if (u > M) { M = u; if (M > m) this.key = k; } if (v > m) { m = v; if (m > M) this.key = k; } }
    this.major = (M - m) || 0; return this;
  }
}
