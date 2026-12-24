// Small sound tools: Fourier transform, mel bands, level. All sound here is mono, 16000 values per second, -1..1.
export const RATE = 16000;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;

// Power spectrum of a real signal. n is a power of 2.
export class FFT {
  constructor(n) {
    this.n = n; this.re = new Float64Array(n); this.im = new Float64Array(n); this.rev = new Uint32Array(n); this.cos = new Float64Array(n / 2); this.sin = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) { this.cos[i] = Math.cos(2 * Math.PI * i / n); this.sin[i] = Math.sin(2 * Math.PI * i / n); }
    for (let i = 1; i < n; i++) this.rev[i] = (this.rev[i >> 1] >> 1) | (i & 1 ? n >> 1 : 0);
  }
  // x: values, at: first value, win: window (its length <= n), out: n / 2 + 1 powers
  power(x, at, win, out) {
    const { n, re, im, rev, cos, sin } = this, w = win.length, pad = 0;
    for (let i = 0; i < n; i++) { const j = rev[i] - pad; re[i] = j < w ? x[at + j] * win[j] : 0; im[i] = 0; }
    for (let s = 2; s <= n; s <<= 1) {
      const h = s >> 1, q = n / s;
      for (let i = 0; i < n; i += s) for (let j = 0, k = 0; j < h; j++, k += q) {
        const a = i + j, b = a + h, c = cos[k], d = sin[k], r = re[b] * c + im[b] * d, m = im[b] * c - re[b] * d;
        re[b] = re[a] - r; im[b] = im[a] - m; re[a] += r; im[a] += m;
      }
    }
    for (let i = 0; i <= n / 2; i++) out[i] = re[i] * re[i] + im[i] * im[i];
    return out;
  }
}
export const hann = n => Float64Array.from({ length: n }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / n));
const mel = f => 1127 * Math.log(1 + f / 700);
// Triangular mel bands as a list [first bin, weights]
export function bands(count, lo, hi, n) {
  const e = i => mel(lo) + (mel(hi) - mel(lo)) * i / (count + 1), out = [];
  for (let b = 0; b < count; b++) {
    const [l, c, r] = [e(b), e(b + 1), e(b + 2)], w = []; let first = -1;
    for (let k = 1; k <= n / 2; k++) { const m = mel(k * RATE / n), v = Math.min((m - l) / (c - l), (r - m) / (r - c)); if (v > 0) { if (first < 0) first = k; w.push(v); } else if (first >= 0) break; }
    if (first < 0) { first = Math.max(1, Math.round((Math.exp(c / 1127) - 1) * 700 * n / RATE)); w.push(1); } // a band that is narrower than one bin
    out.push([first, Float64Array.from(w)]);
  }
  return out;
}
export function bandPower(p, B, out) { for (let b = 0; b < B.length; b++) { const [f, w] = B[b]; let s = 0; for (let i = 0; i < w.length; i++) s += p[f + i] * w[i]; out[b] = s; } return out; }

// Keeps the last `size` values of the sound. `at(k)` gives a flat piece that ends k values before the newest one.
export class Tape {
  constructor(size) { this.size = size; this.x = new Float32Array(size * 2); this.n = 0; }
  push(v) { const { size, x } = this; if (v.length > size) v = v.subarray(v.length - size); let p = this.n % size; for (let i = 0; i < v.length; i++) { x[p] = x[p + size] = v[i]; if (++p === size) p = 0; } this.n += v.length; }
  last(len, back = 0) { const e = (this.n - back) % this.size + this.size; return this.x.subarray(e - len, e); } // back + len <= size
}
