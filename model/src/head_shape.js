// The head, sculpted to 3D points that were measured in six photos (model/coat/face). Head axes: x to his left, a forward, b up.
// All numbers in this file are centimetres.
import { table, add, sub, mul, norm, cross } from './geo.js';
import { hd } from './joints.js';
const O = hd(0, 0, 0), X = [1, 0, 0], A = sub(hd(0, 1, 0), O), B = sub(hd(0, 0, 1), O);
const p = (x, a, b) => hd(x / 100, a / 100, b / 100), dir = (x, a, b) => norm(add(add(mul(X, x), mul(A, a)), mul(B, b)));
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const E = (s, x, a, b, rx, ra, rb, seg = 24, rows = 16) => s.ell(p(x, a, b), [rx / 100, ra / 100, rb / 100], X, A, B, seg, rows);
const SP = (s, q, r, w, d, ext = 0) => s.spindle(p(...q), p(...r), w / 100, d / 100, ext / 100);
const TB = (s, pts, rad, seg = 16, n = 5) => s.tube(pts.map(q => p(...q)), rad.map(r => Array.isArray(r) ? r.map(v => v / 100) : r / 100), seg, n);
const rings = (T, n) => { const f = table(T); return range(T[0][0], T[T.length - 1][0], n).map(a => { const [t, b, w, m, sq, tp] = f(a); return { c: p(0, a, m), u: X, v: B, ru: w / 100, vp: (t - m) / 100, vm: (m - b) / 100, n: sq, taper: tp }; }); };

// ---- eyes: centre of the eyeball, radius, and the plane of the eyelids (from the two eye corners)
export const EYE = [.0368, .0914, .0476], EYE_R = .0108;
const IN = [3.08, 10.5, 4.62], OUT = [5.08, 8.99, 4.85];
const slit = dir(OUT[0] - IN[0], OUT[1] - IN[1], OUT[2] - IN[2]), out0 = dir(.60, .79, .10), lidUp = norm(cross(slit, out0)), up_ = lidUp[2] < 0 ? mul(lidUp, -1) : lidUp, gaze = norm(sub(out0, mul(slit, out0[0] * slit[0] + out0[1] * slit[1] + out0[2] * slit[2])));
export const LOOK = gaze;

// a, top, bottom, half width, height of the widest point, squareness, taper
const SKULL = [
  [-3.6, 6.4, -3.0, 4.4, 1.6, 2.0, 0], [-1.8, 8.8, -4.2, 5.8, 1.8, 2.05, 0], [.4, 9.8, -5.0, 6.8, 2.0, 2.1, 0], [3.0, 9.95, -5.3, 7.2, 1.9, 2.15, 0], [5.6, 9.4, -5.3, 7.1, 1.6, 2.25, -.02],
  [8.0, 8.45, -5.05, 6.3, .9, 2.35, -.06], [9.8, 7.25, -4.8, 5.3, .3, 2.4, -.12], [11.1, 6.00, -4.5, 4.65, -.2, 2.4, -.16], [12.2, 5.15, -4.25, 4.25, -.5, 2.5, -.19], [13.2, 4.65, -4.3, 4.0, -.6, 2.6, -.21],
  [14.5, 4.30, -3.9, 3.80, -.7, 2.7, -.22], [16.2, 4.10, -3.1, 3.45, -.6, 2.8, -.22], [17.6, 3.95, -2.5, 3.12, -.4, 2.8, -.20], [18.8, 3.65, -1.8, 2.62, -.2, 2.6, -.16], [19.7, 3.2, -1.2, 1.9, .1, 2.3, -.10], [20.2, 2.5, -.6, 1.15, .4, 2.0, 0],
];
const JAW = [ // the lower jaw sits inside the upper lips; only its lower edge and the chin show
  [2.0, -1.0, -5.5, 4.3, -3.2, 2.2, .0], [6.0, -1.0, -5.5, 4.4, -3.4, 2.3, .0], [9.0, -2.0, -5.1, 4.0, -3.6, 2.3, .02], [12.0, -2.4, -4.75, 3.55, -3.6, 2.4, .04], [14.5, -2.3, -4.3, 3.05, -3.35, 2.4, .04], [16.5, -2.0, -3.75, 2.55, -2.9, 2.4, .03],
  [18.0, -1.7, -3.2, 2.05, -2.45, 2.3, .02], [18.9, -1.4, -2.65, 1.5, -2.05, 2.2, 0], [19.5, -1.3, -2.15, .85, -1.75, 2.0, 0],
];
// edge of the upper lip from the middle to the corner of the mouth [x, a, b]
export const LIP = [[0, 21.0, -.75], [.55, 20.8, -.95], [1.1, 20.4, -1.35], [1.7, 19.75, -1.9], [2.35, 18.9, -2.35], [2.95, 17.9, -2.75], [3.5, 16.8, -3.05], [3.98, 15.6, -3.35], [4.4, 14.4, -3.7], [4.85, 13.1, -4.0], [4.95, 12.5, -4.0]];

// The soft layer: skull and muscles, with wide blends.
export function headVolume(s) {
  s.loft(rings(SKULL, 72), 60); const m = s.mark();
  E(s, 2.6, 6.4, 5.7, 3.0, 4.7, 3.3);                                     // frontal bone: two domes with a furrow between them
  E(s, 4.0, 1.8, 4.9, 2.8, 4.6, 3.3);                                      // temporal muscle
  E(s, 3.25, 9.10, 5.75, 1.90, 1.60, 1.15);                                // brow
  SP(s, [4.35, 10.2, 2.2], [6.5, 3.6, 1.7], .95, 1.25, .5);                 // zygomatic arch
  E(s, 4.70, 6.0, -1.7, 1.85, 3.8, 3.5);                                   // masseter
  E(s, 4.05, 11.2, -1.4, 1.10, 3.0, 2.4);                                  // cheek
  SP(s, [3.2, 11.0, 3.0], [2.45, 17.0, 2.0], .85, 1.25, .6);               // upper jaw below the eye
  E(s, 3.25, 12.9, .5, 1.05, 3.0, 2.3);                                    // side of the muzzle below the eye
  E(s, 2.70, 17.0, -1.0, 1.10, 3.1, 1.85);                                  // upper lip beside the canine tooth
  E(s, 3.45, 14.9, -1.9, 1.05, 3.4, 1.7);                                  // hanging part of the lip
  s.mirror(m);
}
// The fine layer: jaw, edges of the lips, eyelids and nose.
export function headDetail(s) {
  s.loft(rings(JAW, 60), 48);
  const m = s.mark();
  TB(s, LIP.map(([x, a, b]) => [Math.max(.1, x - .42), a - .30, b + .40]), [.36, .40, .44, .48, .50, .52, .52, .50, .46, .38, .26], 16, 5); // thick rim of the upper lip
  TB(s, [[.3, 19.5, -1.9], [1.1, 19.05, -2.25], [1.85, 18.1, -2.75], [2.55, 16.8, -3.2], [3.2, 15.1, -3.65], [3.75, 13.6, -4.05], [4.3, 12.7, -4.25]], [.30, .34, .36, .36, .34, .30, .22], 12, 5); // rim of the lower lip
  E(s, 1.20, 18.9, -.55, 1.45, 1.65, 1.30);                                // whisker pad under the nose
  E(s, 4.15, 12.3, -3.85, .60, .95, .60);                                  // corner of the mouth
  // eyelids: a ring around the eyeball that is a little thicker than the ball
  s.ell(add(p(EYE[0] * 100, EYE[1] * 100, EYE[2] * 100), mul(gaze, .0003)), [.0140, .0130, .0124], slit, gaze, up_, 40, 28);
  // nose leather
  E(s, 1.38, 19.7, 2.0, .88, 1.05, 1.2); E(s, 1.72, 19.1, 1.75, .74, 1.0, 1.2); // wings around the nostrils
  E(s, .92, 20.1, .75, .88, .75, .85);                                     // floor below the nostrils
  s.mirror(m);
  s.loft(rings([[17.7, 3.85, .2, 2.20, 2.0, 2.6, -.04], [18.8, 3.90, -.1, 2.30, 2.0, 2.9, .02], [19.7, 3.72, -.4, 2.10, 1.9, 3.1, .04], [20.4, 3.35, -.55, 1.72, 1.75, 3.0, .04], [20.8, 2.95, -.45, 1.28, 1.6, 2.7, .02], [21.05, 2.4, .1, .70, 1.4, 2.3, 0]], 30), 44);
  E(s, 0, 19.45, -1.0, .95, 1.30, .95);                                    // middle of the upper lip
  E(s, 0, 18.5, -2.35, 1.25, 1.10, .75);                                   // chin
}

export function headCut(s) { // everything here is taken away
  const m = s.mark();
  { // eye opening: an almond with pointed corners, longer towards the nose
    const c = p((IN[0] + OUT[0]) / 2, (IN[1] + OUT[1]) / 2, (IN[2] + OUT[2]) / 2), R = [];
    for (const [k, w] of [[-.26, .93], [.1, 1], [.6, 1.08], [1.4, 1.2]]) R.push({ c: add(c, mul(gaze, k / 100)), u: slit, v: up_, ru: .0121 * w, vp: .0090 * w, vm: .0065 * w, n: 1.95 });
    s.loft(R, 40);
    TB(s, [[3.20, 10.45, 4.55], [2.95, 10.85, 4.42]], [.13, .06], 10, 4);   // tear corner
  }
  { // nostril: a round hole in front, with a slit that curves to the side
    E(s, .98, 20.85, 1.70, .46, .85, .52); E(s, 1.08, 20.2, 1.75, .38, .85, .42);
    TB(s, [[1.0, 21.0, 1.48], [1.38, 20.78, 1.12], [1.80, 20.38, .96], [2.17, 19.85, 1.08], [2.40, 19.35, 1.45], [2.45, 19.05, 1.85]], [.24, .21, .19, .17, .14, .06], 12, 6);
  }
  // mouth: a thin gap under the edge of the upper lip that goes inwards
  { const at = table(LIP.map((q, i) => [i, ...q])), n = 60, G = [];
    for (let i = 0; i <= n; i++) { const t = (LIP.length - 1) * i / n, q = at(t), q1 = at(Math.min(LIP.length - 1, t + .05)), q0 = at(Math.max(0, t - .05)), T = dir(q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]);
      const inn0 = dir(-.75, -.45, .42), inn = norm(sub(inn0, mul(T, inn0[0] * T[0] + inn0[1] * T[1] + inn0[2] * T[2]))), v = norm(cross(T, inn)), end = Math.min(1, (n - i) / 9), w = (.075 + .035 * Math.sin(Math.PI * i / n)) * (.35 + .65 * end);
      G.push({ c: add(p(q[0], q[1], q[2] - .10), mul(inn, .0030)), u: inn, v, ru: .0082 * (.5 + .5 * end), vp: w / 100, vm: w / 100, n: 2.2 }); }
    s.loft(G, 20); }
  s.mirror(m);
  TB(s, [[0, 21.35, 2.0], [0, 21.25, 1.2], [0, 21.12, .3], [0, 21.05, -.5], [0, 20.95, -1.1]], [.07, .10, .12, .13, .15], 10, 5);     // groove between the nostrils and in the lip
}

// ---- ears: a leaf between a front edge and a back edge. Per row: front edge, back edge [x, a, b], half thickness, bulge
export const EAR = [
  [2.3, 3.3, 4.0, 2.4, .7, 3.8, .66, 0], [5.5, 4.3, 7.75, 5.9, .1, 7.6, .52, .05], [6.6, 4.95, 7.95, 7.9, -1.0, 7.9, .42, .12], [7.25, 5.3, 7.0, 9.8, -1.9, 7.0, .34, .28],
  [7.55, 5.45, 5.5, 11.3, -1.8, 4.9, .29, .45], [7.70, 5.55, 3.4, 11.9, -1.0, 2.8, .26, .55], [7.75, 5.6, 1.1, 11.8, -.1, .7, .24, .50], [7.75, 5.6, -1.3, 10.9, 1.4, -1.6, .22, .36], [7.80, 5.4, -3.1, 9.8, 3.0, -3.4, .19, .18], [8.05, 5.0, -4.4, 8.9, 4.1, -4.4, .10, 0],
].map(r => r.map(v => v / 100));
