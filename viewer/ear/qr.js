// A QR code from a short text (up to 180 bytes), made here and not by a service. Byte mode, error correction M, versions 1 to 9 (ISO/IEC 18004).
const EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22], BLOCKS = [0, [16], [28], [44], [32, 32], [43, 43], [27, 27, 27, 27], [31, 31, 31, 31], [38, 38, 39, 39], [36, 36, 36, 37, 37]], ALIGN = [0, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46]];
const EXP = new Uint8Array(512), LOG = new Uint8Array(256); for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = x << 1 ^ (x & 128 ? 285 : 0); }
const mul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;
const rest = (data, n) => { let g = [1]; for (let i = 0; i < n; i++) { const h = [...g, 0]; g.forEach((c, k) => { h[k + 1] ^= mul(c, EXP[i]); }); g = h; } const r = [...data, ...Array(n).fill(0)]; for (let i = 0; i < data.length; i++) { const f = r[i]; if (f) for (let k = 0; k <= n; k++) r[i + k] ^= mul(g[k], f); } return r.slice(data.length); };
const bch = (v, poly, n) => { let r = v << n; const top = 31 - Math.clz32(poly); for (let i = 31 - Math.clz32(r || 1); i >= top; i = 31 - Math.clz32(r || 1)) r ^= poly << (i - top); return v << n | r; };
const MASK = [(y, x) => (y + x) % 2, y => y % 2, (y, x) => x % 3, (y, x) => (y + x) % 3, (y, x) => ((y >> 1) + Math.floor(x / 3)) % 2, (y, x) => y * x % 2 + y * x % 3, (y, x) => (y * x % 2 + y * x % 3) % 2, (y, x) => ((y + x) % 2 + y * x % 3) % 2];

// returns rows of true (dark) and false (light)
export function qr(text) {
  const bytes = [...new TextEncoder().encode(text)], v = BLOCKS.findIndex((b, i) => i && b.reduce((s, x) => s + x, 0) >= bytes.length + 2); if (v < 1) throw new Error('This text is too long for the code.');
  const room = BLOCKS[v].reduce((s, x) => s + x, 0); let bits = '0100' + bytes.length.toString(2).padStart(8, '0') + bytes.map(b => b.toString(2).padStart(8, '0')).join('') + '0000'; bits = bits.slice(0, room * 8); bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0'); const data = bits.match(/.{8}/g).map(b => parseInt(b, 2)); for (let k = 0; data.length < room; k++) data.push(k % 2 ? 17 : 236);
  let at = 0; const D = BLOCKS[v].map(n => data.slice(at, at += n)), E = D.map(d => rest(d, EC[v])), out = []; for (let i = 0; i < Math.max(...BLOCKS[v]); i++) for (const d of D) if (i < d.length) out.push(d[i]); for (let i = 0; i < EC[v]; i++) for (const e of E) out.push(e[i]);
  const n = 17 + 4 * v, M = Array.from({ length: n }, () => Array(n).fill(false)), F = Array.from({ length: n }, () => Array(n).fill(false)), set = (y, x, b) => { if (y >= 0 && x >= 0 && y < n && x < n) { M[y][x] = !!b; F[y][x] = true; } };
  for (const [cy, cx] of [[3, 3], [3, n - 4], [n - 4, 3]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(y), Math.abs(x)); set(cy + y, cx + x, d !== 2 && d !== 4); }
  for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const y of ALIGN[v]) for (const x of ALIGN[v]) if (!(y < 9 && x < 9 || y < 9 && x > n - 10 || y > n - 10 && x < 9)) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) set(y + a, x + b, Math.max(Math.abs(a), Math.abs(b)) !== 1);
  const form = m => { const f = bch(m, 0x537, 10) ^ 0x5412, b = i => f >> i & 1; for (let i = 0; i < 6; i++) set(i, 8, b(i)); set(7, 8, b(6)); set(8, 8, b(7)); set(8, 7, b(8)); for (let i = 9; i < 15; i++) set(8, 14 - i, b(i)); for (let i = 0; i < 8; i++) set(8, n - 1 - i, b(i)); for (let i = 8; i < 15; i++) set(n - 15 + i, 8, b(i)); set(n - 8, 8, true); }; form(0); // level M = 00
  if (v > 6) { const f = bch(v, 0x1f25, 12); for (let i = 0; i < 18; i++) { const b = f >> i & 1, a = n - 11 + i % 3, c = Math.floor(i / 3); set(a, c, b); set(c, a, b); } }
  const S = out.flatMap(b => [7, 6, 5, 4, 3, 2, 1, 0].map(i => b >> i & 1)), free = []; for (let x = n - 1, up = true; x > 0; x -= 2, up = !up) { if (x === 6) x--; for (let k = 0; k < n; k++) { const y = up ? n - 1 - k : k; for (const c of [x, x - 1]) if (!F[y][c]) free.push([y, c]); } }
  let best = null; for (let m = 0; m < 8; m++) { free.forEach(([y, x], i) => { M[y][x] = !!((S[i] || 0) ^ (MASK[m](y, x) === 0 ? 1 : 0)); }); form(m); const c = cost(M); if (!best || c < best.c) best = { c, M: M.map(r => [...r]) }; } return best.M;
}
function cost(M) {
  const n = M.length; let c = 0, dark = 0; for (const get of [(a, b) => M[a][b], (a, b) => M[b][a]]) for (let a = 0; a < n; a++) { let run = 1; for (let b = 1; b <= n; b++) if (b < n && get(a, b) === get(a, b - 1)) run++; else { if (run > 4) c += run - 2; run = 1; } const s = Array.from({ length: n }, (_, b) => get(a, b) ? 1 : 0).join(''); for (const p of ['10111010000', '00001011101']) for (let i = s.indexOf(p); i >= 0; i = s.indexOf(p, i + 1)) c += 40; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (M[y][x]) dark++; if (y && x && M[y][x] === M[y - 1][x] && M[y][x] === M[y][x - 1] && M[y][x] === M[y - 1][x - 1]) c += 3; } return c + 10 * Math.floor(Math.abs(dark * 20 / n / n - 10));
}
// as a picture that stays sharp at any size
export const picture = text => { const M = qr(text), n = M.length + 8; let d = ''; M.forEach((r, y) => r.forEach((b, x) => { if (b) d += `M${x + 4} ${y + 4}h1v1h-1z`; })); return `<svg viewBox="0 0 ${n} ${n}" role="img" aria-label="QR code" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#000" d="${d}"/></svg>`; };
