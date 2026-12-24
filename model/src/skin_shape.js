import { Soup, table, add, sub, mul, norm, lerp } from './geo.js';
import { J, FORE, HIND, TAIL, hd, HEAD } from './joints.js';

import { EYE, EYE_R, EAR, headVolume, headDetail, headCut } from './head_shape.js';
export { EYE, EYE_R };
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

// ---- trunk: f, top z, bottom z, half width, z of widest point, squareness, taper (+ = narrower keel)
const TRUNK = [
  [.292, .442, .402, .022, .422, 2.0, .05], [.282, .468, .378, .044, .425, 2.0, .10], [.262, .505, .358, .063, .432, 2.05, .16], [.235, .548, .343, .078, .444, 2.05, .20],
  [.200, .582, .333, .088, .454, 2.05, .22], [.150, .5995, .326, .095, .462, 2.05, .22], [.100, .5995, .328, .099, .470, 2.1, .18], [.050, .5985, .346, .101, .478, 2.1, .12],
  [.000, .6010, .378, .098, .488, 2.1, .06], [-.050, .6070, .407, .088, .502, 2.1, .02], [-.100, .6130, .424, .076, .512, 2.15, 0], [-.150, .6130, .433, .070, .516, 2.2, 0],
  [-.200, .6040, .440, .071, .516, 2.2, 0], [-.245, .5865, .446, .069, .510, 2.15, 0], [-.280, .5650, .456, .056, .502, 2.1, 0], [-.306, .5380, .472, .036, .500, 2.0, 0],
];
// ---- legs, horizontal slices: z, front f, back f, x centre, half width, squareness
const SHOULDER = [
  [.566, .180, .122, .034, .014, 2], [.548, .206, .099, .049, .024, 2], [.525, .235, .084, .066, .029, 2.1], [.490, .257, .074, .073, .031, 2.1], [.455, .276, .069, .077, .033, 2.1],
  [.420, .279, .067, .079, .034, 2.1], [.385, .258, .068, .079, .0335, 2.1], [.350, .218, .074, .077, .0315, 2.1], [.318, .182, .083, .075, .0290, 2.1], [.292, .172, .093, .073, .0265, 2.1],
  [.262, .166, .101, .072, .0238, 2.1], [.225, .1605, .108, .071, .0208, 2.1], [.185, .158, .1135, .070, .0186, 2.15], [.150, .1585, .1165, .069, .0188, 2.2], [.120, .1605, .1165, .0685, .0208, 2.25],
  [.095, .1615, .119, .068, .0202, 2.3], [.070, .1650, .1235, .068, .0212, 2.3], [.050, .1730, .1290, .068, .0236, 2.3], [.034, .1760, .1340, .068, .0240, 2.3],
];
const THIGH = [
  [.574, -.182, -.262, .044, .018, 2], [.550, -.150, -.290, .055, .026, 2.1], [.515, -.137, -.311, .063, .031, 2.1], [.480, -.135, -.3175, .067, .034, 2.1], [.445, -.140, -.3175, .069, .0355, 2.1],
  [.410, -.146, -.312, .070, .0355, 2.1], [.375, -.151, -.303, .0705, .0340, 2.1], [.345, -.156, -.294, .070, .0315, 2.1], [.315, -.166, -.286, .069, .0288, 2.1], [.288, -.184, -.280, .068, .0255, 2.1],
  [.262, -.205, -.281, .067, .0220, 2.1], [.236, -.227, -.283, .066, .0188, 2.1], [.210, -.246, -.291, .065, .0165, 2.1], [.186, -.260, -.306, .0645, .0160, 2.15], [.166, -.264, -.311, .0645, .0175, 2.2],
  [.142, -.260, -.305, .065, .0168, 2.2], [.110, -.253, -.297, .065, .0158, 2.25], [.080, -.247, -.291, .065, .0175, 2.3], [.055, -.239, -.286, .065, .0215, 2.3], [.036, -.236, -.279, .065, .0230, 2.3],
];
const vslice = (T, n) => { const f = table(T); return range(T[0][0], T[T.length - 1][0], n).map(z => { const [a, b, x, w, sq] = f(z); return { c: [x, (a + b) / 2, z], u: [1, 0, 0], v: [0, 1, 0], ru: w, vp: (a - b) / 2, vm: (a - b) / 2, n: sq }; }); };

const neck = s => {
  { // neck: centre f,z, dorsal radius, ventral radius, half width
    const N = table([[0, .120, .490, .095, .115, .078], [1, .180, .505, .087, .112, .077], [2, .226, .540, .074, .094, .068], [3, .264, .585, .0655, .083, .0600], [4, .296, .628, .060, .076, .0550], [5, .322, .662, .054, .066, .0510], [6, .345, .688, .044, .050, .044]]);
    const R = range(0, 6, 40).map(t => { const [f, z, d, v, w] = N(t), [f1, z1] = N(Math.min(6, t + .05)), [f0, z0] = N(Math.max(0, t - .05)), T = norm([0, f1 - f0, z1 - z0]); return { c: [0, f, z], u: [1, 0, 0], v: [0, -T[2], T[1]], ru: w, vp: d, vm: v, n: 2.1 }; });
    s.loft(R, 44);
  }
};
// Only the head and the neck, for a quick look while the face is sculpted.
export function headOnly() { const core = new Soup(), detail = new Soup(), cut = new Soup(); neck(core); headVolume(core); headDetail(detail); headCut(cut); return { core, detail, cut }; }

// The body is built in two layers: `core` gets wide, soft blends; `detail` (head, paws) keeps its edges.
export function bodyCore() {
  const s = new Soup();
  { // trunk
    const f = table(TRUNK); s.loft(range(TRUNK[0][0], TRUNK[TRUNK.length - 1][0], 60).map(q => { const [t, b, w, m, sq, tp] = f(q); return { c: [0, q, m], u: [1, 0, 0], v: [0, 0, 1], ru: w, vp: t - m, vm: m - b, n: sq, keel: tp, nt: 1.72 + .3 * Math.min(1, Math.max(0, (.02 - q) / .1)) }; }), 48);
  }
  neck(s);
  headVolume(s); // the skull is also in this layer, so the neck flows into it; bodyCut takes the face away again
  { // tail
    const P = [[0, -.262, .543], [0, -.290, .531], [0, -.318, .5075], ...TAIL.slice(2).map(([f, z]) => [0, f, z])];
    s.tube(P, [.0290, .0255, .0215, .0180, .0158, .0142, .0128, .0112, .0095, .0076, .0050], 22, 6);
  }
  const m = s.mark();
  s.loft(vslice(SHOULDER, 72), 32); s.loft(vslice(THIGH, 76), 32);
  // ---- muscles and bony points that show under his short coat
  s.spindle([.055, .152, .545], [.083, .238, .455], .014, .021, .004);                    // infraspinatus / supraspinatus
  s.spindle([.083, .118, .500], [.092, .090, .350], .015, .029, .006);                    // triceps, long head
  s.spindle([.096, .185, .455], [.092, .132, .365], .012, .021, .004);                    // triceps, lateral head
  s.ell([.082, .256, .428], [.021, .022, .028]);                                           // point of the shoulder
  s.spindle([.038, .262, .415], [.052, .214, .352], .024, .024, .006);                    // pectorals
  s.spindle([.047, .272, .570], [.068, .240, .462], .020, .026, .016);                    // brachiocephalicus
  s.ell([.076, .092, .324], [.0115, .0105, .019]);                                         // olecranon
  s.spindle([.079, .150, .305], [.074, .148, .195], .0140, .0140, .004);                  // extensor carpi
  s.spindle([.071, .116, .300], [.071, .120, .195], .0135, .0125, .004);                  // carpal flexors
  s.ell([.074, .1145, .1020], [.0082, .0068, .0105]);                                      // accessory carpal pad
  s.ell([.0495, .1360, .0830], [.0055, .0080, .0110]);                                     // dewclaw
  s.spindle([.052, -.170, .565], [.076, -.255, .505], .022, .034, .010);                  // gluteals
  s.spindle([.082, -.262, .490], [.090, -.246, .345], .016, .036, .008);                  // biceps femoris
  s.spindle([.060, -.300, .480], [.066, -.284, .350], .019, .017, .010);                  // semitendinosus
  s.spindle([.076, -.180, .470], [.082, -.176, .355], .020, .026, .010);                  // quadriceps
  s.ell([.069, -.167, .334], [.0135, .0110, .017]);                                        // patella
  s.spindle([.069, -.256, .330], [.067, -.276, .236], .0175, .0160, .006);                // gastrocnemius
  s.tube([[.067, -.276, .262], [.066, -.293, .222], [.0645, -.3085, .186]], [.0068, .0056, .0062], 12, 4); // calcanean tendon
  s.ell([.0645, -.3070, .1820], [.0085, .0085, .0110]);                                    // point of the hock
  s.ell([.0800, -.2850, .1720], [.0050, .0080, .0090]); s.ell([.0490, -.2850, .1720], [.0050, .0080, .0090]); // malleoli
  s.ell([.046, -.152, .581], [.020, .030, .014]);                                          // iliac crest
  s.mirror(m);
  // scrotum: two lobes on a short neck, size and place from the photo of his back; the right one hangs a little lower. The lobes are in lobes()
  s.tube([[0, -.2180, .4480], [0, -.2225, .4240], [0, -.2255, .4020]], [[.0125, .0170], [.0105, .0145], [.0125, .0165]], 18, 5);
  s.tube([[0, -.200, .440], [0, -.165, .4270], [0, -.130, .4110], [0, -.104, .4130]], [[.014, .012], [.0160, .0150], [.0150, .0170], [.009, .010]], 18, 5); // prepuce on the belly line
  return s;
}

// Testicles. They join in step 3 with little smoothing: this keeps the groove between them and the space to the thighs.
export function lobes() { const s = new Soup(); s.ell([.0098, -.2270, .3862], [.0110, .0172, .0172]); s.ell([-.0098, -.2290, .3818], [.0110, .0172, .0176]); return s; }

export function bodyDetail() {
  const s = new Soup();
  const m = s.mark();
  // ---- paws
  for (const [T, cx, f0, heel] of [[FORE, .068, .151, .146], [HIND, .065, -.261, -.266]]) {
    for (const t of T) {
      s.spindle(add(t.mp, [0, -.004, -.004]), add(t.pip, [0, .002, -.0045]), .0100, .0118, .010);
      s.spindle(add(t.pip, [0, 0, -.006]), add(t.dip, [0, .002, .0005]), .0098, .0112, .0085);
      s.ell(add(t.dip, [0, .004, .0005]), [.0092, .0125, .0110]);
      s.ell([t.dip[0], t.dip[1] - .003, .0075], [.0082, .0115, .0072]);                    // digital pad
    }
    s.ell([cx, heel + .004, .0110], [.0190, .0145, .0108]); s.ell([cx, heel - .002, .0260], [.0205, .0180, .0190]); // main pad
  }
  s.mirror(m);
  return s;
}

export function bodyCut() {
  const s = new Soup(), m = s.mark();
  for (const T of [FORE, HIND]) for (let i = 0; i < 3; i++) { // grooves between the toes
    const a = T[i], b = T[i + 1], mid = k => mul(add(a[k], b[k]), .5);
    s.tube([add(mid('mp'), [0, .006, .010]), add(mid('pip'), [0, 0, .0085]), add(mid('dip'), [0, .006, .008]), add(mid('tip'), [0, .004, -.002])], [.0010, .0022, .0026, .0030], 10, 5);
  }
  s.mirror(m);
  { const o = hd(0, 0, 0), A = sub(hd(0, 1, 0), o), B = sub(hd(0, 0, 1), o); s.loft([.040, .12, .20, .30].map(a => ({ c: hd(0, a, .02), u: [1, 0, 0], v: B, ru: .16, vp: .13, vm: .13, n: 24 })), 64); } // the face: 12_head.js makes it on a finer grid
  return s;
}

// ---- separate parts: ears (thin folded sheets), eyeballs, claws
// Each ear is a leaf between two edges, in head axes [x, a, b]: the front edge lies on the cheek, the back edge stands off.
// Per row: front edge, back edge, half thickness, outward bulge.
const EARC = EAR.map(r => [0, 1, 2].map(k => (r[k] + r[k + 3]) / 2));
export const EARPTS = [1, 3, 5, 9].map(i => EARC[i]);
export function ears() {
  const s = new Soup(), f = table(EAR.map((r, i) => [i, ...r])), N = 60, m = s.mark(), rings = [], cl = t => Math.min(9, Math.max(0, t));
  const P = t => { const q = f(cl(t)); return hd((q[0] + q[3]) / 2, (q[1] + q[4]) / 2, (q[2] + q[5]) / 2); };
  for (let i = 0; i <= N; i++) {
    const t = 9 * i / N, q = f(t), F = hd(q[0], q[1], q[2]), Bk = hd(q[3], q[4], q[5]), d = sub(F, Bk), T = norm(sub(P(cl(t + .1)), P(cl(t - .1))));
    const u = norm(sub(d, mul(T, d[0] * T[0] + d[1] * T[1] + d[2] * T[2]))), v = norm([u[1] * T[2] - u[2] * T[1], u[2] * T[0] - u[0] * T[2], u[0] * T[1] - u[1] * T[0]]);
    rings.push({ c: P(t), u: norm(d), v, ru: Math.hypot(...d) / 2, vp: q[6], vm: q[6], n: 2.2, curl: q[7] });
  }
  s.loft(rings, 44); s.mirror(m); return s;
}
export function eyes() { const s = new Soup(), m = s.mark(); s.ell(hd(...EYE), [EYE_R, EYE_R, EYE_R], [1, 0, 0], [0, 1, 0], [0, 0, 1], 48, 32); s.mirror(m); return s; }
export function claws() {
  const s = new Soup(), m = s.mark();
  for (const T of [FORE, HIND]) for (const t of T) {
    const a = add(t.dip, [0, .0125, .0005]);
    s.tube([a, add(a, [0, .0055, -.0012]), add(a, [0, .0090, -.0045]), add(a, [0, .0104, -.0078])], [[.0028, .0038], [.0027, .0035], [.0020, .0025], [.0008, .0010]], 14, 5);
  }
  { const a = [.0480, .1400, .0800]; s.tube([a, add(a, [-.001, .005, -.004]), add(a, [-.001, .006, -.011])], [[.0020, .0028], [.0016, .0022], [.0005, .0007]], 12, 5); }
  s.mirror(m); return s;
}
