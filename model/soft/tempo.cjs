// writes bone rotations and positions while the tempo of the music changes, in the format of poses.cjs: node tempo.cjs out.f64. The real "mind" of the page dances; every tenth second around the change is one pose
const { play, ready } = require('../../test/legs.cjs'), fs = require('fs'); (async () => {
  await ready(); const o = []; let nb = 0;
  for (const [a, x, b, y] of [[130, 'high', 60, 'low'], [60, 'low', 130, 'high'], [180, 'high', 75, 'middle'], [60, 'middle', 180, 'high'], [130, 'middle', 60, 'low'], [90, 'low', 130, 'middle'], [100, 'high', 180, 'high'], [120, 'high', 120, 'low']]) for (const ph of [0, .5]) { let k = 0; play([[0, a, x], [10, b, y, 0, ph]], 15, (d, w, t) => { if (t > 9.5 && k++ % 6 === 0) { nb = d.W.length; for (let i = 0; i < nb; i++) o.push(...d.W[i], ...d.P[i]); } }); }
  if (o.some(x => !isFinite(x))) throw new Error('bad pose'); fs.writeFileSync(process.argv[2], Buffer.from(Float64Array.from(o).buffer)); console.log('tempo poses', o.length / 7 / nb);
})();
