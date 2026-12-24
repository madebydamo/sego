// Counts people without sound: made lists of 192 numbers that are as similar as the lists of real voices (measured with 92 minutes of talk).
//   node test/people.mjs
import { People, HOP, KEEP, alone } from '../viewer/ear/people.js'; import { rng } from './sound.mjs';
const N = 192, R = rng(7), gauss = () => Math.sqrt(-2 * Math.log(R() + 1e-12)) * Math.cos(2 * Math.PI * R()), unit = v => { const s = Math.hypot(...v); return v.map(x => x / s); };
const common = unit(Array.from({ length: N }, gauss)), person = () => { const v = unit(Array.from({ length: N }, gauss)); return v.map((x, i) => x * Math.sqrt(.82) + common[i] * Math.sqrt(.18)); }; // lists of two people: likeness .14
const list = (p, sec) => { const a = Math.sqrt(.76) * Math.min(1, sec / (sec + .9) / .847), n = unit(Array.from({ length: N }, gauss)); return p.map((x, i) => x * a + n[i] * Math.sqrt(1 - a * a)); }; // same person: .76 for 5 s of speech or more, less for short speech
// talk: function of the time (s) -> number of the person who talks, or -1
function run(talk, sec, P = Array.from({ length: 9 }, person)) {
  const c = new People(), out = [], F = 500; for (let t = 1; t <= sec; t++) {
    const act = new Uint8Array(F), who = []; for (let i = 0; i < F; i++) { const u = t - 10 + i / 50, p = u < 0 ? -1 : talk(u); if (p < 0) continue; let k = who.indexOf(p); if (k < 0 && who.length < 3) k = who.push(p) - 1; if (k >= 0) act[i] = 1 << k; }
    const some = act.some(a => a); if (some) { c.segments(t, act); if (t % (HOP / 16000) === 0) for (const o of alone(act, 998)) { const k = Math.log2(act[Math.min(F - 1, Math.floor((o.rows[0] + 1) / 998 * F))]); c.voice(t, list(P[who[k]], Math.min(5, o.sec)), o.sec); } }
    out.push(c.update(t, act.subarray(200).filter(a => a).length / 300));
  } return out;
}
const turns = (n, seed) => { const r = rng(seed), T = []; let t = 0, last = -1; while (t < 400) { let p = Math.floor(r() * n); if (p === last && n > 1) p = (p + 1) % n; const d = 1.5 + r() * 5; T.push([t, t + d, p]); last = p; t += d + r() * .8; } return u => { const x = T.find(x => u >= x[0] && u < x[1]); return x ? x[2] : -1; }; };
let bad = 0; const is = (name, got, want) => { const ok = got === want; if (!ok) bad++; console.log(ok ? 'ok   ' : 'WRONG', name, got, ok ? '' : `(must be ${want})`); };
const said = (talk, t) => { const n = {}; for (let u = Math.max(0, t - KEEP); u < t; u += .1) { const p = talk(u); if (p >= 0) n[p] = (n[p] || 0) + .1; } return Object.values(n).filter(x => x > 1.5).length; }; // who really talked in the last minute
for (const n of [1, 2, 3, 4, 5, 6]) { let good = 0, all = 0; for (let s = 1; s <= 6; s++) { const f = turns(n, s * 31); run(f, 180).forEach((c, i) => { if (i < 60) return; all++; good += c === said(f, i + 1); }); } const part = good / all; if (part < .85) bad++; console.log(part < .85 ? 'WRONG' : 'ok   ', `${n} people: right in ${(part * 100).toFixed(0)} % of the time`); }
const two = turns(2, 5), gone = t => t < 25 && Math.floor(t / 5) % 3 === 2 ? 2 : Math.max(-1, two(t)); let c = run(gone, 120); is('one of three is quiet for 40 s: he still counts', c[64], 3); is(`after more than ${KEEP} s he does not count`, c[104], 2);
c = run(t => t < 30 ? two(t) : -1, 60); is('nobody talks for 15 s', c[45], 0); c = run(t => t < 3 ? -1 : 0, 12); is('the first person counts at once', c[5], 1);
const least = (talk, sound) => { const p = new People(); let m = 9; for (let t = 1; t <= 60; t++) { const n = p.update(t, talk(t), sound(t)); if (t > 5) m = Math.min(m, n); } return m; };
is('one model misses the voice, the other hears it: never 0', least(() => 0, () => .6), 1); is('and the other way round', least(() => .4, () => 0), 1); is('pauses of 4 s: never 0', least(t => t % 8 < 4 ? .5 : 0, t => t % 8 < 4 ? .7 : .05), 1); is('no voice at all', least(() => 0, () => .1), 0);
process.exit(bad ? 1 : 0);
