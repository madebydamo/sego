// writes bone rotations and positions of the listening mode, in the format of poses.cjs: node loud.cjs out.f64. The loudness moves the head: the real "mind" of the page says how far (carry) in each gait, style and pose, from quiet to loud, with the look to both sides, and with talk, nodding and a sudden noise
const { rig, Gait: { Mover }, V } = require('../../test/rig.cjs'), fs = require('fs'); (async () => {
  globalThis.window = globalThis; const { Mind } = await import(V + 'ear/mind.js'), DT = 1 / 60, o = [], names = []; let nb = 0;
  // sec: time to settle, n: number of poses, every `gap` pictures
  const run = (gait, mood, act, louds, { look, sec = 1.6, n = 6, gap = 9, ear = 0, nod = 0, way } = {}) => {
    const d = new Mover(rig); d.want(gait, mood); d.snap(.2); d.go(0); const m = new Mind(d); let loud = louds[0]; const go = () => { const nk = m.carry(loud, DT); d.add = { ear, neck: nk - (nod < 0 ? 14 : 0) + 3 * Math.max(nod, 0), head: m.tip + 8 * Math.max(nod, 0), tail: 0, wag: 1, wagW: 0 }; d.go(DT); }, keep = () => { nb = d.W.length; for (let i = 0; i < nb; i++) o.push(...d.W[i], ...d.P[i]); names.push([gait, mood, act || '', loud, look ? look.join() : '', way || '']); };
    if (act) d.do(act); for (let i = 0; i < (act ? 3 : 1) / DT; i++) { if (act === 'up' && i > 1.9 / DT) break; go(); }
    if (way) { d.do(way); for (let i = 0; i < 2.4 / DT; i++) { go(); if (i % 6 === 0) keep(); } return; }
    for (loud of louds) { if (look) { const [a, h] = look; d.eye = [2.2 * Math.sin(a * Math.PI / 180), h, 2.2 * Math.cos(a * Math.PI / 180)]; d.do('look'); } for (let i = 0; i < sec / DT; i++) go(); for (let i = 0; i < n * gap; i++) { go(); if (i % gap === 0) keep(); } }
  };
  const L = [0, .3, .55, 1], M = ['relaxed', 'happy', 'proud', 'tired', 'sneaky', 'sniffing'];
  for (const g of ['walk', 'amble', 'trot', 'canter', 'gallop']) for (const m of M) { run(g, m, '', L, { gap: 7, n: 8 }); run(g, m, '', [1], { nod: -1, ear: 26, n: 3 }); run(g, m, '', [0, 1], { nod: 1.2, ear: 15, n: 3, gap: 12 }); }
  for (const m of M) for (const a of ['sit', 'lie', 'bow', '']) { run('stand', m, a, L, { n: 1 }); run('stand', m, a, [0, 1], { nod: 1.2, ear: 15, n: 1 }); run('stand', m, a, [1], { nod: -1, ear: 26, n: 1 }); }
  for (const [g, a] of [['walk', ''], ['trot', ''], ['gallop', ''], ['stand', ''], ['stand', 'sit'], ['stand', 'lie']]) for (const m of g === 'stand' ? ['relaxed', 'tired'] : ['relaxed', 'proud', 'sneaky', 'sniffing']) for (const s of [-1, 1]) for (const [y, h] of [[45, .6], [90, .2], [90, 1.3], [150, .7]]) run(g, m, a, [0, .5, 1], { look: [s * y, h], ear: h > 1 ? 15 : 0, sec: 1.4, n: g === 'stand' ? 1 : 3, gap: 11 });
  for (const l of [0, 1]) { for (const w of ['sit', 'lie', 'bow', 'jump']) run('stand', 'relaxed', '', [l], { way: w }); run('trot', 'happy', '', [l], { way: 'jump' }); for (const w of ['up', 'lie', 'go']) run('stand', 'relaxed', 'sit', [l], { way: w }); run('walk', 'relaxed', 'lie', [l], { way: 'go' }); }
  if (o.some(x => !isFinite(x))) throw new Error('bad pose'); fs.writeFileSync(process.argv[2], Buffer.from(Float64Array.from(o).buffer)); fs.writeFileSync(process.argv[2].replace('.f64', '.json'), JSON.stringify(names)); console.log('loudness poses', names.length);
})();
