// The living diagram for some minutes: people come and go, music starts and stops, styles mix, commands and noises come at any time.
// Measures the same things as change.cjs: does a paw slide, go into the floor or jump? Counts changes of the gait, too.
//   node test/mind.mjs [seconds] [seed]
import { createRequire } from 'module'; globalThis.window = globalThis; const { Gait, rig, Watch, V } = createRequire(import.meta.url)('./rig.cjs'), { Mind } = await import(V + 'ear/mind.js'), { blank } = await import(V + 'ear/ear.js');
const SEC = +process.argv[2] || 120, seed = +process.argv[3] || 1; let r = seed * 7919 % 2147483647; const R = (a = 0, b = 1) => a + (b - a) * ((r = r * 48271 % 2147483647) / 2147483647), pick = a => a[Math.floor(R(0, a.length))];
const run = (parts, SEC, name) => {
  const d = new Gait.Mover(rig), w = new Watch(d), m = new Mind(d), s = blank(), D = 1 / 60; d.want('stand', 'relaxed'); d.snap(); const rows = [], seen = {}; let next = 0, dist = 0, changes = 0, was = d.now, beat = 0, tempo = 0, cmd = '';
  for (let t = 0; t < SEC; t += D) {
    if (t >= next) { next = t + parts(s, t, m, c => { cmd = c; m.command(c); }); tempo = s.f; }
    beat += s.f * D; s.x = beat; s.at = t * 1000; s.loud += (R() * .8 - s.loud) * .2; if (s.count || s.music) s.quiet = 0; else s.quiet += D; m.step(s, t * 1000, D); d.eye = [2.6 * Math.sin(t * .35), .75, 2.6 * Math.cos(t * .35)]; if (d.looks) seen.look = (seen.look || 0) + D; d.F = d.go(D); w.see(d.dist, D, `${d.now}|${d.doing || ''}|${t.toFixed(1)}`); if (d.now !== was) { changes++; was = d.now; } seen[d.doing || d.now] = (seen[d.doing || d.now] || 0) + D;
  }
  return { name, slide: +w.m.slide.toFixed(1), low: +w.m.low.toFixed(1), step: +w.m.step.toFixed(0), turn: +w.m.turn.toFixed(0), changes, seen: Object.entries(seen).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', '), where: w.where.slide + ' / ' + w.where.step };
};
const people = (s, n) => { s.count = n; s.talk = n ? R(.3, 1) : 0; s.lively = R(); s.laugh = R() < .2 ? R(.4, 1) : 0; s.shout = R() < .1 ? .8 : 0; s.cry = 0; s.firm = R(); s.low = R() < .2 ? R(.4, 1) : 0; s.hush = R() < .1 ? 1 : 0; }, music = (s, on) => { s.music = on ? .9 : 0; s.sure = on ? .9 : 0; s.f = on ? R(60, 180) / 60 : 0; s.energy = R(.1, 1); s.bright = R(-1, 1); };
const rows = [
  run((s, t) => { people(s, Math.floor(R(0, 7))); return R(3, 14); }, SEC, 'people'),
  run((s, t) => { music(s, R() < .85); return R(6, 16); }, SEC, 'music'),
  run((s, t) => { people(s, Math.floor(R(0, 5))); music(s, R() < .6); return R(4, 12); }, SEC, 'both'),
  run((s, t, m, tell) => { people(s, Math.floor(R(0, 5))); if (R() < .35) music(s, R() < .5); if (R() < .7) tell(pick(['sit', 'lie', 'stand', 'bow', 'up', 'jump', 'look', 'look', 'go'])); if (R() < .3) m.bang(.95); return R(1.5, 8); }, SEC, 'commands'),
  run((s, t, m) => { people(s, 0); music(s, false); if (t > 3 && t < 5) m.bang(.95); return 2; }, 12, 'bang'),
  run((s, t) => { people(s, t < 5 || t > 70 ? 2 : 0); music(s, false); return 5; }, 90, 'silence'),
];
console.table(rows); if (!/jump/.test(rows.find(r => r.name === 'bang').seen)) { console.log('WRONG: he did not jump after a bang'); process.exit(1); }
