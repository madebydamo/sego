// Numbers for every way from one pose to another, in every style: node test/poses.cjs [from|-] [to|-] [style,style|-] [part/parts]
// wait: the next order comes when he is in the first pose (late), or while he is still on the way into it (early).
const { Gait, rig, Watch } = require('./rig.cjs'), { ACTS, Mover } = Gait, [one, two, sty, part] = process.argv.slice(2).map(a => a === '-' ? '' : a), DT = 1 / 60, rows = [], [pk, pn] = (part || '1/1').split('/').map(Number), styles = sty ? sty.split(',') : Object.keys(Gait.M); let nr = 0;
const from = Object.keys(ACTS).filter(a => a !== 'go' && a !== 'look' && a !== 'jump' && a !== 'stand' && (!one || a === one)), to = Object.keys(ACTS).filter(a => a !== 'go' && a !== 'look' && (!two || a === two));
for (const a of from) for (const b of to) for (const mood of styles) {
  if (a === b || nr++ % pn !== pk - 1) continue; const m = {}, at = {}; for (const wait of ['late', 'early']) {
    const d = new Mover(rig), w = new Watch(d); d.want('stand', mood); d.snap(.3); let t = -.4, told = 0, came = null; for (; t < 14; t += DT) {
      if (!told && t >= 0) { d.do(a, 9); told = 1; } if (told === 1 && (wait === 'late' ? a === 'up' ? d.act && d.act.from === a : d.act && d.act.to === a && d.act.t >= d.act.T && t > 2.5 : t > .5)) { d.do(b, 2); told = 2; }
      if (told === 2 && came === null && (b === 'jump' ? d.jump && d.jump.stage === 'fly' : b === 'up' ? d.act && d.act.from === b : d.doing === b && (!d.act || d.act.to === b && d.act.t >= d.act.T))) came = t; d.F = d.go(DT); w.see(d.dist, DT, ` ${wait} ${t.toFixed(2)}s`); if (came !== null && t > came + 4.5) break; }
    if (came === null) console.log('never:', a, b, mood, wait, d.doing, d.now); for (const k in w.m) if (m[k] === undefined || Math.abs(w.m[k]) > Math.abs(m[k])) { m[k] = w.m[k]; at[k] = w.where[k]; } }
  rows.push({ from: a, to: b, mood, slide: +m.slide.toFixed(1), low: +m.low.toFixed(1), high: +m.high.toFixed(1), step: +m.step.toFixed(0), turn: +m.turn.toFixed(0), where: `${at.slide}|${at.step}|${at.turn}` }); }
rows.sort((x, y) => y.slide - x.slide); console.table(one ? rows : rows.slice(0, 6)); const mx = k => Math.max(...rows.map(r => Math.abs(r[k]))); console.log(rows.length, 'ways, worst: slide', mx('slide'), 'mm, low', mx('low'), 'mm, high', mx('high'), 'mm, step', mx('step'), 'mm, turn', mx('turn'), 'deg');
