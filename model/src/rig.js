// Rig: [name, parent, head, tail]. Same landmarks as bones and skin.
import { J, C7, T13, L7, SAC, TAIL, NCAUD, FORE, HIND, hd } from './joints.js'; import { EARPTS } from './skin_shape.js'; import { table, len, sub, lerp } from './geo.js';
const m0 = ([f, z]) => [0, f, z];
export function tailPoints() { // equal steps that get a little shorter towards the tip
  const f = table(TAIL.map((p, i) => [i, ...p])), P = []; for (let i = 0; i <= 400; i++) P.push(f(i / 400 * (TAIL.length - 1)));
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const w = Array.from({ length: NCAUD }, (_, i) => 1.15 - .35 * i / NCAUD), W = w.reduce((a, b) => a + b), out = [P[0]]; let acc = 0, k = 0;
  for (const q of w) { acc += q / W * S[S.length - 1]; while (k < S.length - 1 && S[k] < acc - 1e-9) k++; out.push(P[k]); } return out.map(m0);
}
export function rig() {
  const R = [], b = (n, p, h, t) => R.push({ name: n, parent: p, head: h, tail: t });
  b('Root', null, [0, 0, 0], [0, .1, 0]); b('Pelvis', 'Root', m0(SAC[1]), m0(L7[6]));
  let prev = 'Pelvis'; const chain = [];
  for (let i = 7; i >= 1; i--) chain.push(['L' + i, L7[i - 1]]); for (let i = 13; i >= 1; i--) chain.push(['T' + i, T13[i - 1]]); for (let i = 7; i >= 1; i--) chain.push(['C' + i, C7[i - 1]]);
  // each vertebra turns about the disc behind it
  const joint = i => i === 0 ? lerp(m0(SAC[0]), m0(chain[0][1]), .5) : lerp(m0(chain[i - 1][1]), m0(chain[i][1]), .5);
  chain.forEach(([n], i) => { b(n, prev, joint(i), i + 1 < chain.length ? joint(i + 1) : hd(0, -.004, .004)); prev = n; });
  b('Head', 'C1', hd(0, -.004, .004), hd(0, .15, .01)); b('Jaw', 'Head', hd(0, .036, -.012), hd(0, .175, -.026));
  const TP = tailPoints(); prev = 'Pelvis'; for (let i = 0; i < NCAUD; i++) { b('Cd' + (i + 1), prev, TP[i], TP[i + 1]); prev = 'Cd' + (i + 1); }
  for (const [sd, sg] of [['L', 1], ['R', -1]]) {
    const M = p => [p[0] * sg, p[1], p[2]], n = q => q + '_' + sd;
    let q = 'Head'; for (let i = 0; i < 3; i++) { b(n('Ear' + (i + 1)), q, M(hd(...EARPTS[i])), M(hd(...EARPTS[i + 1]))); q = n('Ear' + (i + 1)); }
    b(n('Scapula'), 'T4', M(lerp(J.scapTop, J.shoulder, .28)), M(J.shoulder)); b(n('Humerus'), n('Scapula'), M(J.shoulder), M(J.elbow)); b(n('Radius'), n('Humerus'), M(J.elbow), M(J.carpus));
    b(n('Metacarpus'), n('Radius'), M(J.carpus), M([.068, .149, .037]));
    b(n('Femur'), 'Pelvis', M(J.hip), M(J.stifle)); b(n('Patella'), n('Femur'), M([.067, -.171, .338]), M([.067, -.169, .326])); b(n('Tibia'), n('Femur'), M(J.stifle), M(J.hock)); b(n('Metatarsus'), n('Tibia'), M(J.hock), M([.065, -.263, .037]));
    for (const [T, foot, par] of [[FORE, 'F', 'Metacarpus'], [HIND, 'H', 'Metatarsus']]) T.forEach((t, i) => {
      const d = foot + 'D' + (i + 2); b(n(d + 'P1'), n(par), M(t.mp), M(t.pip)); b(n(d + 'P2'), n(d + 'P1'), M(t.pip), M(t.dip)); b(n(d + 'P3'), n(d + 'P2'), M(t.dip), M(t.tip));
    });
  }
  b('Scrotum', 'Pelvis', [0, -.2255, .4080], [0, -.2285, .3560]); // hangs free and swings (viewer/gait.js)
  for (const [sd, sg] of [['L', 1], ['R', -1]]) b('Carpus_' + sd, 'Radius_' + sd, [J.carpus[0] * sg, J.carpus[1], J.carpus[2]], [J.carpus[0] * sg, J.carpus[1], J.carpus[2] - .010]); // first row of the wrist: turns half as far as the foot
  return R;
}
