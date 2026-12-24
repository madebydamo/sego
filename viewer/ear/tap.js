// Runs in the audio thread. Turns the sound of the microphone into mono with 16000 values per second and gives pieces of 20 ms to the workers. It keeps nothing.
class Tap extends AudioWorkletProcessor {
  constructor() {
    super(); this.out = []; this.port.onmessage = e => { if (e.data.ports) this.out = e.data.ports; if (e.data.stop) this.done = true; };
    // low-pass filter: tones above 7.2 kHz do not fit into 16000 values per second
    const r = sampleRate / 16000, n = this.n = Math.max(1, Math.ceil(16 * r)) * 2, c = .45 / Math.max(1, r); this.r = r; this.P = 64; this.h = Array.from({ length: this.P }, (_, p) => { const w = new Float32Array(n); let s = 0; for (let i = 0; i < n; i++) { const x = i - n / 2 + 1 - p / this.P, y = Math.PI * 2 * c * x; w[i] = (Math.abs(x) < 1e-9 ? 1 : Math.sin(y) / y) * (.5 + .5 * Math.cos(Math.PI * x / (n / 2 + 1))); s += w[i]; } return w.map(v => v / s); });
    this.b = new Float32Array(8192); this.w = 0; this.pos = n; this.buf = new Float32Array(320); this.k = 0; this.count = 0;
  }
  process(input) {
    if (this.done) return false; const I = input[0]; if (!I || !I.length) return true; const N = I[0].length, b = this.b, M = b.length;
    for (let i = 0; i < N; i++) { let v = 0; for (const c of I) v += c[i]; b[(this.w + i) % M] = v / I.length; } this.w += N;
    while (this.pos + 1 < this.w) {
      const q = Math.floor(this.pos), h = this.h[Math.floor((this.pos - q) * this.P)], a = q - this.n + 1; let v = 0; for (let i = 0; i < this.n; i++) v += b[(a + i + M) % M] * h[i]; this.buf[this.k++] = v; this.pos += this.r;
      if (this.k === 320) { this.k = 0; this.count += 320; let s = 0, m = 0; for (const x of this.buf) { s += x * x; m = Math.max(m, Math.abs(x)); } this.port.postMessage([this.count, 10 * Math.log10(s / 320 + 1e-10), m, currentTime]); for (const p of this.out) p.postMessage(this.buf); }
    }
    return true;
  }
}
registerProcessor('tap', Tap);
