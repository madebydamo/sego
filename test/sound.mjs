// Test sound: small pieces of music with exactly known beats, and tools to read and write WAV files (16 kHz, mono).
import fs from 'fs';
export const RATE = 16000;
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
export function wav(file) {
  const b = fs.readFileSync(file); let p = 12, ch = 1, x; while (p < b.length - 8) { const id = b.toString('ascii', p, p + 4), n = b.readUInt32LE(p + 4); if (id === 'fmt ') { ch = b.readUInt16LE(p + 10); if (b.readUInt32LE(p + 12) !== RATE) throw new Error('not 16 kHz: ' + file); } if (id === 'data') { const m = Math.min(n, b.length - p - 8) >> 1; x = new Float32Array(Math.floor(m / ch)); for (let i = 0; i < x.length; i++) x[i] = b.readInt16LE(p + 8 + i * 2 * ch) / 32768; break; } p += 8 + n + (n & 1); }
  return x;
}
export function save(file, x, rate = RATE) { const b = Buffer.alloc(44 + x.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40); for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))), 44 + i * 2); fs.writeFileSync(file, b); }
export const rms = x => { let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / x.length); };

export const STYLES = ['rock', 'house', 'waltz', 'folk'];
// music('rock', 120, 30, { minor: true }) -> { x, beats: times in s, bar: beats per bar }
export function music(style, bpm, sec, { minor = false, seed = 1, start = .5, key = 9 } = {}) {
  const n = Math.round(sec * RATE), x = new Float32Array(n), R = rng(seed * 7919 + Math.round(bpm)), T = 60 / bpm, bar = style === 'waltz' ? 3 : 4, beats = []; for (let t = start; t < sec; t += T) beats.push(t);
  const add = (t, len, fn) => { const a = Math.round(t * RATE), m = Math.min(n - a, Math.round(len * RATE)); for (let i = Math.max(0, -a); i < m; i++) x[a + i] += fn(i / RATE); }, jit = () => (R() - .5) * .012;
  const kick = (t, g) => { let ph = 0; add(t, .28, s => { ph += 2 * Math.PI * (48 + 90 * Math.exp(-s * 38)) / RATE; return g * Math.sin(ph) * Math.exp(-s * 13); }); }, noise = (t, g, k, hp) => { let l = 0; add(t, 5 / k, s => { const w = R() * 2 - 1, h = w - l; l += h * hp; return g * h * Math.exp(-s * k); }); };
  const tone = (t, len, f, g, soft = 0) => { const p = R() * 6; add(t, len, s => { const e = Math.min(1, s / (soft ? .05 : .006)) * Math.exp(-s * (soft ? 1 : 3.2)) * Math.min(1, (len - s) / .03); let v = 0; for (let h = 1; h <= 5; h++) v += Math.sin(2 * Math.PI * f * h * s + p * h) / h ** 1.4; return g * e * v; }); };
  const hz = m => 440 * 2 ** ((m - 69) / 12), prog = minor ? [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]] : [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]];
  beats.forEach((t, i) => {
    const b = i % bar, ch = prog[Math.floor(i / bar) % 4], root = 36 + key + ch[0] % 12;
    if (style === 'rock') { if (b % 2 === 0) kick(t + jit(), .8); else { noise(t + jit(), .35, 22, .5); tone(t, .1, 190, .25); } noise(t + jit(), .1, 60, .9); noise(t + T / 2 + jit(), .08, 60, .9); if (b === 0) ch.forEach(c => tone(t, T * 3.8, hz(48 + key + c), .09)); tone(t, T * .9, hz(root), .2); if (R() < .5) tone(t + T / 2, T * .45, hz(root), .16); }
    if (style === 'house') { kick(t, .9); noise(t + T / 2, .16, 30, .85); if (b % 2) noise(t, .25, 26, .6); if (R() < .6) noise(t + T * (R() < .5 ? .25 : .75), .07, 70, .9); ch.forEach(c => tone(t + T / 2, T * .4, hz(60 + key + c), .08)); if (b === 0) ch.forEach(c => tone(t, T * 4, hz(48 + key + c), .05, 1)); }
    if (style === 'waltz') { if (b === 0) tone(t + jit(), T * .95, hz(root), .4); else ch.forEach(c => tone(t + jit(), T * .5, hz(60 + key - 12 + c), .1)); tone(t + jit(), T * .9, hz(72 + key - 12 + ch[(i * 5 + 1) % 3]), .13); if (R() < .4) tone(t + T / 2 + jit(), T * .45, hz(72 + key - 12 + ch[(i + 2) % 3]), .1); }
    if (style === 'folk') { ch.forEach((c, k) => tone(t + jit() + k * .008, T * .8, hz(48 + key + c), b === 0 ? .13 : .08)); tone(t + T / 2 + jit(), T * .4, hz(60 + key + ch[(i * 3) % 3]), .1); if (R() < .5) tone(t + (R() < .5 ? .25 : .75) * T + jit(), T * .3, hz(64 + key + ch[(i + 1) % 3] - 4), .07); if (b % 2 === 0) tone(t + jit(), T * .9, hz(root), .2); }
  });
  let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) x[i] *= .5 / m; return { x, beats, bar };
}
export const mixIn = (a, b, db) => { const g = rms(a) / rms(b) * 10 ** (db / 20), y = a.slice(); for (let i = 0; i < y.length; i++) y[i] = (y[i] + b[i % b.length] * g) * .7; return y; }; // b is db louder than a
// the sound as a microphone gives it when it is quiet: level db (dBFS), noise of the microphone at `noise` (dBFS, more of it in the low tones), 16 bits
export function quiet(x, db, noise = -66) { const R = rng(5), n = new Float32Array(x.length); let a = 0, b = 0; for (let i = 0; i < n.length; i++) { const w = (R() + R() + R() - 1.5) * 2; a += (w - a) * .02; b += (w - b) * .2; n[i] = w * .35 + b * .8 + a * 5; } const g = 10 ** (db / 20) / rms(x), q = 10 ** (noise / 20) / rms(n); return x.map((v, i) => Math.round(Math.max(-1, Math.min(1, v * g + n[i] * q)) * 32768) / 32768); }
