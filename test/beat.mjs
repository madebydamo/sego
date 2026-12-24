// Music -> beat tracker -> mind -> dog. Prints how well the tempo is found and how exactly his paws land on the beat.
//   node test/beat.mjs [bpm,bpm,...] [style,style,...] [file.wav with talk, mixed in as loud as the music] [db=-60] [k/n]
// db=-60: the sound is as quiet as that (dBFS), with the noise of a microphone at -66.
// k/n (always the last): only part k of n, so that parts run at the same time. Example for all cases: for k in 0 1 2; do node test/beat.mjs $k/3 & done; wait
// Use - for a list that you do not want to change: node test/beat.mjs - rock talk.wav 0/2
import { createRequire } from 'module'; import * as Q from './sound.mjs'; import { Beat } from '../viewer/ear/beat.js'; import { Tape } from '../viewer/ear/dsp.js';
globalThis.window = globalThis; const { Gait, rig } = createRequire(import.meta.url)('./rig.cjs'), { Mind } = await import('../viewer/ear/mind.js'), { blank } = await import('../viewer/ear/ear.js');
const args = process.argv.slice(2).filter(a => !/^db=/.test(a)), db = +(process.argv.find(a => /^db=/.test(a)) || '').slice(3), [part, parts] = /^\d+\/\d+$/.test(args.at(-1) || '') ? args.pop().split('/').map(Number) : [0, 1], [A, B, file] = args.map(a => a === '-' ? '' : a), bpms = A ? A.split(',').map(Number) : [60, 75, 90, 105, 120, 135, 150, 165, 180], styles = B ? B.split(',') : Q.STYLES, talk = file && Q.wav(file), rows = [], SEC = 45; let turn = 0;
const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
for (const st of styles) for (const bpm of bpms) {
  if (turn++ % parts !== part) continue;
  const m = Q.music(st, bpm, SEC, { seed: 4 }), y = talk ? Q.mixIn(m.x, talk, 0) : m.x, x = db ? Q.quiet(y, db) : y, b = new Beat(), tape = new Tape(8192), dog = new Gait.Mover(rig), mind = new Mind(dog), s = blank(), D = 1 / 60; dog.want('walk', 'relaxed'); dog.snap(); dog.do = undefined; // no poses in this test
  s.music = .9; s.energy = .35 + .5 * (bpm - 60) / 120; s.bright = .3; let n = 0, lock = 0, good = 0; const hits = [], tempo = [], gaits = {}, was = {}, per = 60 / bpm;
  for (let t = 0; t < SEC; t += D) {
    while ((n + 1) * 160 <= t * 16000) { tape.push(x.subarray(n * 160, ++n * 160)); if (tape.n >= Beat.WIN) b.step(tape.last(Beat.WIN)); } s.f = b.f; s.x = b.x; s.sure = b.sure; s.at = n * 10; if (!b.f) continue;
    mind.step(s, t * 1000 - 55, D); dog.go(D); gaits[dog.now] = (gaits[dog.now] || 0) + 1; // 55 ms: the mind works ahead for the way of the sound and the picture; the test has no such way
    for (const L of ['LH', 'RH']) { const d = dog.st[L].down; if (d && was[L] === false && t > 25) hits.push(t); was[L] = d; } if (t > 25) tempo.push(b.f * 60);
    const k = [1, 2, .5, 3, 1.5].find(k => Math.abs(b.f * 60 / bpm / k - 1) < .04) || 0; const on = k && dog.beat && dog.lock > .6 && Math.abs(dog.off()) < .06; if (on) { good++; if (good === 30) lock = t - .5; } else if (t < 25) { good = 0; lock = 0; }
  }
  // for each beat after 25 s: how far away is the nearest landing of a hind paw?
  const T = med(tempo), k = [1, 2, .5, 3, 1.5].find(k => Math.abs(T / bpm / k - 1) < .04) || 0, e = []; for (let i = Math.ceil((25.5 - .5) / per); .5 + i * per < SEC - .5; i++) { const b = .5 + i * per; e.push(hits.reduce((a, h) => Math.abs(h - b) < Math.abs(a) ? h - b : a, 9) * 1000); }
  rows.push({ style: st, bpm, found: +T.toFixed(1), level: k, 'error %': k ? +(100 * Math.abs(T / bpm / k - 1)).toFixed(2) : '-', 'locked after s': k ? +lock.toFixed(1) : '-', gait: Object.entries(gaits).sort((a, b) => b[1] - a[1])[0][0], 'steps/beat': +(hits.length / (SEC - 25) * per).toFixed(2), 'step from beat ms': +med(e).toFixed(0), 'within 50 ms %': Math.round(100 * e.filter(v => Math.abs(v) <= 50).length / e.length), 'worst ms': +Math.max(...e.map(Math.abs)).toFixed(0) });
}
console.table(rows); const g = rows.filter(r => r.level); console.log(`tempo found in ${g.length} of ${rows.length}; typical error ${med(g.map(r => r['error %']))} %, lock ${med(g.map(r => r['locked after s']))} s, a step within 50 ms of the beat: ${Math.round(g.reduce((a, r) => a + r['within 50 ms %'], 0) / g.length)} %`);
