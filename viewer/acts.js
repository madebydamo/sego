// Things he can do when somebody asks: sit, lie down, stand, jump, play bow, sit up, look at the camera. Works on top of move.js. No graphics here.
// A pose is a list of numbers. A way between two poses is a time table: when the trunk moves, and when each paw takes a step. Paws that carry weight stay where they are.
(function (root) {
'use strict';
const { Mover, LEGS } = root.Gait, { clamp, mix, ease, qm, conj, rot } = root.Gait.util, PI = Math.PI, D2R = PI / 180, sin = Math.sin, bump = (t, a, b) => t <= a || t >= b ? 0 : sin(PI * (t - a) / (b - a)) ** 2;

// X: way of the trunk over the ground, hy and wy: height of the hips and of the withers (m, compared with the stand). fl: bend of the back. neck, head, tail, curl in degrees, against the horizon.
// Legs: z, x: place of the paw on the ground (m, compared with the stand). dl: slope of the foot, gm: slope of the toes, sc: shoulder blade, sw: turn of the knee or the elbow away from the body (degrees).
// The numbers are absolute: a style (sniffing, sneaky ...) fades out while he goes into the pose. Only a little of the way he holds the head and the tail stays.
const leg = (z, dl, o = {}) => ({ z, x: 0, y: 0, dl, gm: 0, sc: 0, sw: 0, ...o });
const POSE = {
  stand: { X: 0, hy: 0, wy: 0, fl: 0, neck: 0, head: 0, tail: 0, curl: 0, wag: 1, F: leg(0, 0), H: leg(0, 0) },
  sit: { X: -.161, hy: -.420, wy: -.105, fl: 44, neck: -8, head: 2, tail: 14, curl: 2, wag: .55, F: leg(-.145, 6, { sc: 3 }), H: leg(.128, -81.5, { sw: 14, x: .018 }) },
  lie: { X: -.100, hy: -.398, wy: -.328, fl: 24, neck: -16, head: 4, tail: 10, curl: -10, wag: .5, F: leg(.087, -83.6, { sw: 6, x: .004 }), H: leg(.060, -81.9, { sw: 14, x: .022 }) },
  bow: { X: -.010, hy: -.012, wy: -.224, fl: -17, neck: -30, head: -4, tail: 46, curl: 26, wag: 1.7, F: leg(.152, -83.4, { sw: 6, x: .010 }), H: leg(0, 3) },
  up: { X: -.176, hy: -.362, wy: -.004, fl: 17, neck: -24, head: 5, tail: 0, curl: 2, wag: .3, F: leg(-.080, 12, { x: -.026, y: .290, gm: 30, sw: 4 }), H: leg(.128, -81.5, { sw: 16, x: .018 }) },
};
// The ways between the poses come from motion capture of a real dog (source: see gait.js). model/motion/acts.py makes the tables.
// The time tables WAY (all but "sit up") and the flight in JUMP come from recorded dog motion: He Zhang, Sebastian Starke, Taku Komura, Jun Saito, Mode-Adaptive Neural Networks for Quadruped Motion Control, 2018. CC BY-NC 4.0, not for commercial use.
// T: seconds. hy, wy, X, fl, dl..: how much of the way is done at 13 even moments, in percent. b..: extra slope of the foot on the way, in degrees.
// step: paw, start, end (part of T), height of the step (m), and up to which part of its way this step brings the paw (1 if not given).
const WAY = {
  'stand>sit': { T: 1.15, hy: [0, 2, 8, 18, 33, 52, 71, 88, 98, 100, 100, 100, 100], wy: [0, 6, 12, 18, 26, 38, 54, 74, 92, 100, 101, 100, 100], X: [0, 0, 3, 11, 24, 38, 51, 63, 74, 84, 92, 97, 100], fl: [0, -4, 0, 20, 42, 57, 66, 74, 80, 85, 90, 96, 100], bLF: [0, 0, -2, -4, 5, 24, 28, 14, 4, 0, 0, 0, 0], bRF: [0, 10, 16, 8, 0, 0, 0, 0, 8, 14, 6, 0, 0], dlLH: [0, 2, 12, 31, 47, 61, 77, 91, 100, 102, 101, 100, 100], dlRH: [0, 2, 6, 14, 28, 52, 77, 95, 103, 103, 102, 101, 100], step: [['RF', .02, .24, .045, .6], ['LF', .30, .56, .055], ['LH', .05, .22, .02], ['RH', .22, .40, .02], ['RF', .60, .84, .035]], more: [['neck', .05, .7, -7]] },
  'sit>lie': { T: 1.13, hy: [0, 0, 4, 13, 25, 36, 49, 66, 74, 80, 87, 94, 100], wy: [0, 2, 5, 9, 15, 25, 38, 49, 58, 70, 82, 92, 100], X: [0, 2, 5, 9, 15, 25, 38, 49, 58, 70, 82, 92, 100], fl: [0, -5, -8, -8, -6, 3, 24, 56, 80, 93, 100, 102, 100], dlLF: [0, 0, 1, 4, 4, 0, 16, 62, 86, 94, 99, 101, 100], dlRF: [0, -5, 1, 25, 46, 58, 65, 70, 74, 80, 88, 95, 100], step: [['RF', .16, .38, .055], ['LF', .36, .60, .065], ['RH', .44, .62, .02], ['LH', .64, .82, .02]], more: [['neck', .05, .8, 14], ['head', .1, .8, 5]] },
  'sit>stand': { T: .86, hy: [0, 3, 9, 19, 32, 46, 61, 76, 89, 97, 100, 101, 100], wy: [0, 14, 30, 48, 66, 80, 91, 99, 104, 105, 104, 102, 100], X: [0, 2, 5, 11, 19, 29, 41, 54, 67, 79, 89, 96, 100], fl: [0, 4, 12, 26, 43, 58, 71, 83, 94, 100, 101, 101, 100], bLF: [0, 0, 0, 4, 20, 32, 20, 4, 0, 0, 0, 0, 0], bRF: [0, 16, 20, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0], dlLH: [0, 0, 2, 9, 22, 40, 60, 76, 86, 94, 100, 102, 100], dlRH: [0, 0, 1, 6, 16, 32, 52, 70, 82, 88, 94, 98, 100], step: [['RF', .02, .24, .045], ['LF', .28, .58, .06], ['LH', .52, .76, .04], ['RH', .74, .97, .04]], more: [['neck', .0, .8, 12]] },
  'stand>lie': { T: 1.53, hy: [0, 0, 2, 6, 9, 13, 16, 23, 38, 64, 88, 99, 100], wy: [0, 24, 44, 59, 68, 70, 72, 77, 83, 90, 94, 97, 100], X: [0, 14, 41, 68, 87, 92, 86, 80, 84, 101, 112, 110, 100], fl: [0, -34, -62, -78, -78, -72, -64, -52, -34, 6, 56, 90, 100], dlLF: [0, 40, 80, 96, 99, 98, 97, 97, 97, 98, 99, 100, 100], dlRF: [0, 8, 36, 76, 94, 98, 98, 97, 97, 98, 99, 100, 100], dlLH: [0, 8, 14, 18, 22, 26, 29, 36, 54, 80, 98, 102, 100], dlRH: [0, 0, 2, 6, 10, 14, 18, 26, 42, 70, 94, 101, 100], step: [['LF', .02, .18, .06], ['RF', .10, .27, .06], ['LH', .24, .36, .025], ['RH', .37, .49, .025]], more: [['neck', .0, .7, 12]] },
  'lie>stand': { T: 1.0, hy: [0, 3, 9, 18, 32, 49, 65, 79, 88, 94, 98, 100, 100], wy: [0, 9, 21, 38, 52, 65, 78, 87, 93, 96, 98, 99, 100], X: [0, 3, 7, 13, 20, 28, 38, 50, 62, 75, 87, 95, 100], fl: [0, -10, -20, -20, -10, 5, 22, 40, 58, 74, 87, 96, 100], dlLF: [0, 0, 4, 14, 36, 68, 98, 106, 106, 103, 101, 100, 100], dlRF: [0, 14, 38, 70, 88, 96, 99, 100, 100, 100, 100, 100, 100], dlLH: [0, 5, 14, 26, 38, 52, 64, 74, 84, 94, 100, 101, 100], dlRH: [0, 0, 5, 16, 34, 52, 66, 76, 84, 90, 95, 98, 100], step: [['RF', .06, .32, .06], ['LF', .24, .58, .07], ['LH', .58, .76, .035], ['RH', .76, .94, .035]], more: [['neck', .1, .9, 10]] },
  'stand>bow': { T: .62, hy: [0, 8, 16, 26, 38, 50, 60, 70, 80, 88, 94, 98, 100], wy: [0, 8, 20, 34, 49, 63, 76, 87, 95, 100, 101, 101, 100], X: [0, 60, 160, 240, 290, 310, 300, 270, 230, 190, 150, 120, 100], fl: [0, 12, 30, 49, 65, 79, 90, 98, 104, 106, 105, 102, 100], dlLF: [0, 14, 40, 68, 84, 92, 96, 98, 100, 101, 101, 100, 100], dlRF: [0, 2, 10, 26, 50, 74, 90, 97, 100, 101, 101, 100, 100], dlLH: [0, 31, 54, 69, 76, 78, 77, 77, 79, 84, 90, 96, 100], step: [['LF', .02, .40, .065], ['RF', .18, .58, .065]] },
  'sit>up': { T: .68, hy: [0, 4, 15, 33, 53, 68, 79, 87, 92, 96, 98, 100, 100], wy: [0, 4, 15, 33, 53, 68, 79, 87, 92, 96, 98, 100, 100], fl: [0, -10, -40, -75, -60, -10, 40, 70, 88, 96, 99, 100, 100], up: [0, 3, 9, 19, 33, 49, 64, 76, 86, 92, 97, 99, 100], bLF: [0, -4, -8, -6, 2, 8, 6, 0, -5, -8, -6, -2, 0], bRF: [0, -5, -9, -2, 6, 6, 0, -6, -6, 0, 4, 2, 0], step: [], more: [['neck', 0, .55, 9], ['neck', .4, 1, -5], ['roll', .55, 1, 2.6]] },
  'up>sit': { T: .70, hy: [0, 1, 2, 5, 10, 18, 30, 46, 66, 86, 100, 104, 100], wy: [0, 1, 2, 5, 10, 18, 30, 46, 66, 86, 100, 104, 100], fl: [0, 2, 6, 16, 32, 52, 72, 90, 108, 124, 122, 108, 100], up: [0, 0, 1, 3, 8, 17, 30, 47, 65, 81, 93, 99, 100], bLF: [0, 5, 9, 4, -6, -12, -16, -17, -14, -10, -5, -1, 0], bRF: [0, -5, -8, -8, -10, -14, -18, -18, -14, -8, -3, 0, 0], step: [], more: [['neck', .1, .75, -7], ['head', .5, 1, 5], ['roll', 0, .5, -2.2]] },
};
// One jump. The flight is recorded from the same dog (model/motion/jump.py). The loading and the push follow the laws of motion (model/motion/leap.cjs makes the table).
// load: from the stand, 9 even moments. The weight goes back (X, mm) over the hind legs, they fold (hy, wy: hips and withers against the stand, mm), and the front paws leave the ground.
// All other rows: 9 moments of the push, then 12 of the flight. pit: withers above hips, mid: height of the middle of the trunk in the recording, cy, cz: centre of mass against this middle (mm).
// z: place of a paw against the middle of the trunk, y: its height (mm). fl, neck, head, dl: degrees.
const JUMP = { load: { T: 0.48, hy: [0, -12, -45, -90, -132, -165, -190, -206, -211], wy: [0, -14, -48, -80, -90, -76, -46, -16, -1], X: [0, -5, -20, -44, -70, -92, -107, -114, -112], fl: [0, 3, 9, 15, 20, 24, 26, 27, 26], neck: [0, 6, 10, 6, -4, -14, -22, -27, -28], head: [0, 2, 4, 3, 0, -4, -7, -8, -8], dl: [0, -8, -20, -32, -41, -46, -48, -49, -48] },
  pit: [210, 222, 232, 238, 240, 238, 232, 224, 213, 185, 155, 123, 93, 60, 22, -20, -60, -99, -135, -166, -190], mid: [-4, -13, -15, -4, 24, 71, 119, 168, 210, 264, 300, 327, 342, 346, 338, 320, 291, 250, 198, 134, 60], fl: [26, 25, 21, 14, 6, -2, -8, -10, -9, -6, -4, -4, -5, -5, -4, -7, -11, -17, -22, -23, -17], neck: [-28, -28, -27, -24, -18, -13, -8, -4, 0, 6, 9, 9, 9, 8, 6, 3, -1, -4, -7, -11, -7], head: [-8, -6, -4, -2, -1, 0, 2, 4, 6, 9, 12, 13, 15, 16, 17, 17, 18, 18, 18, 17, 15], cy: [-25, -21, -17, -15, -14, -15, -18, -24, -30, -37, -42, -47, -53, -59, -67, -74, -81, -86, -90, -93, -94], cz: [81, 82, 85, 90, 97, 101, 102, 100, 96, 96, 98, 99, 97, 93, 86, 78, 69, 60, 52, 47, 46],
  LF: { z: [109, 143, 200, 282, 360, 430, 482, 518, 542, 565, 577, 580, 574, 562, 545, 524, 502, 480, 457, 445, 422], y: [51, 100, 170, 252, 342, 441, 545, 647, 732, 808, 805, 762, 697, 620, 537, 457, 378, 291, 194, 88, 0], dl: [42, 54, 62, 58, 46, 26, 3, -22, -47, -71, -69, -58, -50, -42, -35, -29, -23, -18, -16, -20, -34] },
  RF: { z: [215, 237, 274, 327, 379, 428, 473, 510, 531, 549, 559, 570, 578, 572, 551, 522, 492, 459, 426, 392, 347], y: [35, 94, 173, 260, 350, 441, 537, 631, 716, 799, 806, 772, 707, 622, 535, 453, 369, 274, 172, 61, 0], dl: [23, 32, 42, 49, 45, 30, 5, -23, -44, -66, -71, -65, -56, -46, -38, -30, -24, -18, -12, -6, -21] },
  LH: { z: [18, -9, -40, -66, -98, -136, -159, -168, -163, -153, -144, -127, -125, -149, -168, -175, -194, -205, -207, -173, -122], y: [0, 0, 0, 0, 0, 0, 0, 0, 0, 179, 325, 427, 528, 606, 640, 626, 615, 608, 569, 489, 363], dl: [-48, -50, -48, -42, -32, -18, -3, 9, 16, 5, -2, -13, -23, -27, -28, -27, -17, -19, -20, -33, -40] },
  RH: { z: [98, 86, 64, 34, -4, -48, -88, -123, -146, -178, -193, -176, -143, -116, -117, -159, -221, -271, -297, -270, -206], y: [0, 0, 0, 0, 0, 0, 0, 0, 0, 164, 294, 370, 439, 488, 511, 508, 492, 482, 472, 455, 401], dl: [-48, -50, -48, -42, -32, -18, -3, 9, 16, 17, 15, 2, -14, -27, -33, -26, -10, -1, 5, -2, -21] } };
const BACK = { 'stand>bow': .60, 'sit>lie': 1.15 }, HOLD = { sit: Infinity, lie: Infinity, stand: Infinity, bow: 2.2, up: 0 }, AFTER = 5; // seconds in a pose. After he sat up, he stays in the sit for AFTER seconds
const NEAR = { stand: { up: 'sit' }, bow: { sit: 'stand', lie: 'stand', up: 'stand' }, sit: { bow: 'stand' }, lie: { bow: 'stand', up: 'sit' }, up: { lie: 'sit', stand: 'sit', bow: 'sit' } }; // the pose on the way to another pose
const NUM = ['hy', 'wy', 'fl', 'neck', 'head', 'tail', 'curl', 'wag', 'X'], LN = ['z', 'x', 'y', 'dl', 'gm', 'sc', 'sw'], kind = L => L[1] === 'F' ? 'F' : 'H';
// a smooth line through 13 even values
const line = (v, t) => { const n = v.length - 1, x = clamp(t, 0, 1) * n, i = Math.min(n - 1, x | 0), f = x - i, a = v[Math.max(0, i - 1)], b = v[i], c = v[i + 1], d = v[Math.min(n, i + 2)], m = i ? (c - a) / 2 : 0, k = i < n - 1 ? (d - b) / 2 : 0; return b + f * (m + f * (3 * (c - b) - 2 * m - k + f * (2 * (b - c) + m + k))); };
// all numbers at the part t (0..1) of a way. sty: how much the pose rules (1) and how much the style of the stand (0)
function between(from, to, t) {
  let k = from + '>' + to, a = from, b = to; if (!WAY[k]) { k = to + '>' + from; if (WAY[k]) { a = to; b = from; t = 1 - t; } } const w = WAY[k], A = POSE[a], B = POSE[b], o = { roll: 0, sty: a === 'stand' ? b === 'stand' ? 0 : ease(t / .4) : b === 'stand' ? 1 - ease((t - .5) / .5) : 1 }, C = (n, d) => w && w[n] ? line(w[n], t) / 100 : w && d ? line(w[d], t) / 100 : ease(t);
  for (const n of NUM) o[n] = mix(A[n], B[n], C(n, n === 'hy' ? 0 : n === 'tail' || n === 'curl' ? 'hy' : 'wy'));
  for (const L of LEGS) {
    const x = A[kind(L)], y = B[kind(L)], g = o[L] = {}, f = C('dl' + L, L[1] === 'F' ? 'wy' : 'hy'); let u = 0, up = 0, had = 0; if (w) for (const s of w.step) if (s[0] === L) { const e = clamp((t - s[1]) / (s[2] - s[1]), 0, 1), to = s[4] || 1; if (e > 0) { u += (to - had) * ease(e); if (e < 1) up = s[3] * sin(PI * e) ** 1.2; } had = to; } const air = kind(L) === 'F' && w && w.up ? line(w.up, L === 'RF' ? t * 1.07 : t) / 100 : f; if (!w || !w.step.some(s => s[0] === L)) u = w && w.up ? air : f;
    for (const n of LN) g[n] = mix(x[n], y[n], n === 'z' || n === 'x' ? u : n === 'y' || kind(L) === 'F' && w && w.up ? air : f); g.y += up; if (w && w['b' + L]) g.dl += line(w['b' + L], t); g.gm += Math.max(-1, Math.min(1, up / .05)) * -22;
  }
  if (w) for (const [n, s, e, v] of w.more || []) o[n] += v * bump(t, s, e); return o;
}

Object.defineProperties(Mover.prototype, Object.getOwnPropertyDescriptors({
  // name: sit, lie, stand, bow, jump, go (back to the gait). hold: seconds, or for ever
  do(name, hold) {
    if (name === 'look') { this.look(); return; } // only the head: the pose or the gait goes on
    if (name === 'jump') { if (this.jump) return; if (this.act) { this.then = 'jump'; this.hold = null; } else this.spring(); return; }
    if (name === 'go') { this.hold = null; this.then = null; if (!this.act && !this.jump) this.route(); return; }
    if (!POSE[name]) return; const h = this.hold; if (name === 'up' && this.act && this.act.to === 'up') return; this.hold = { name, left: name === 'up' ? 0 : hold || HOLD[name], back: name !== 'up' ? null : h && h.back || { name: 'sit', left: h && /sit|lie/.test(h.name) ? h.left : AFTER } }; this.then = null; if (!this.act && !this.jump) { if (this.still && name !== 'stand') this.begin('stand', name); else if (this.now !== 'stand') this.route(); }
  },
  get doing() { return this.jump ? 'jump' : this.act ? this.act.to : this.hold && this.still ? 'stand' : null; },
  begin(from, to) { to = NEAR[from] && NEAR[from][to] || to; this.act = { from, to, t: 0, T: from === to ? 0 : WAY[from + '>' + to] ? WAY[from + '>' + to].T : (BACK[to + '>' + from] || 1), X: POSE[from].X, off: this.act ? this.act.off : Object.fromEntries(LEGS.map(L => [L, [this.st[L].z - this.leg[L].mp[2], this.st[L].x - this.leg[L].mp[0]]])) }; },
  // one step in time while he is in a pose, or on the way to one
  play(dt) {
    const a = this.act; this.time += dt; a.t = Math.min(a.T, a.t + dt); const e = a.T ? a.t / a.T : 1, n = this.nums = between(a.from, a.to, e), d = n.X - a.X; a.X = n.X; this.dist += d; this.v = 0; this.f = 0;
    this.p = this.p || { ...this.cur, v: 0, freq: 0 }; for (const L of LEGS) { const f = this.st[L].f = this.place(L, n[L], a.off[L], n.X); f.pole = n.sty; } if (a.t < a.T) return;
    let to = this.hold ? this.hold.name : 'stand'; if (this.hold && this.hold.name === a.to) { this.hold.left -= dt; if (this.hold.left > 0) return; this.hold = this.hold.back; to = this.hold ? this.hold.name : 'stand'; }
    if (a.to === to) { if (to === 'stand') this.end(); return; } this.begin(a.to, to);
  },
  // back on four paws: the engine for the gaits takes over
  end() { for (const L of LEGS) { const s = this.st[L], o = this.act.off[L]; s.z = this.leg[L].mp[2] + o[0]; s.x = this.leg[L].mp[0] + o[1]; s.down = true; s.r = null; } this.act = this.nums = null; this.still = true; if (this.then === 'jump') { this.then = null; this.spring(); } else this.route(); },
  place(L, n, off, X) {
    const g = this.leg[L], k = n.y > 0 ? 1 - ease(clamp(n.y / .02, 0, 1)) : 1; if (k < 1) { off[0] *= k; off[1] *= k; } // a paw that takes a step loses its small error
    const gm = n.gm * D2R, r = rot([sin(gm / 2), 0, 0, Math.cos(gm / 2)], g.tm); return { x: g.mp[0] + g.side * n.x + off[1], y: g.tc[1] + n.y - r[1], z: g.mp[2] + g.tm[2] - r[2] + n.z - X + off[0], dl: n.dl * D2R, gm, sc: n.sc * D2R * 2, sw: n.sw * D2R * g.side * (g.f ? 1 : -1), lift: n.y, stance: n.y < .002, s: 0, u: 0, zn: 0, duty: 1, q: 0 };
  },

  // ---- jump. On the run the gait first brings both hind paws together. Then the recorded jump takes over, until the front paws land. After that the gait engine goes on.
  spring() { if (!this.p) { this.p = { ...this.cur, v: this.v, freq: this.f }; for (const L of LEGS) this.leg1(L, 0); } /* straight after snap(): first find out which paws carry him */ const run = !this.still, J = this.jump = { stage: run ? 'set' : 'load', t: 0, k: 1, L: {} }; this.path = []; if (run) this.bound(clamp(this.v, 1.5, 5.5)); else { J.go = 1.7; J.X = 0; this.lift(); } },
  // both hind legs together, then both front legs
  bound(v) { const was = this.goal; this.goal = { ...was, gait: 'canter', speed: .5 }; const p = this.make('canter'); this.goal = was; const S = v / Math.max(2, v / 2.7); Object.assign(p, { v, vref: v, S, dH: Math.min(.36, .5 / S), dF: Math.min(.34, .5 / S), neck: Math.min(p.neck, 12), head: Math.min(p.head, 6) }); this.now = 'canter'; const o = { LH: 0, RH: .012, LF: .47, RF: .49 }, c = this.cur; let D = 0, best = 9; for (let k = 0; k < 200; k++) { const m = Math.max(...LEGS.map(L => { const e = o[L] + k / 200 - c['o' + L]; return Math.abs(e - Math.round(e)); })); if (m < best) { best = m; D = k / 200; } } for (const L of LEGS) { const e = o[L] + D - c['o' + L]; p['o' + L] = c['o' + L] + e - Math.round(e); } this.to = p; },
  // the paws leave the gait engine: where each paw is now
  lift() { const J = this.jump; for (const L of LEGS) { const f = this.st[L].f || this.foot(L, this.p || this.cur, this.ph), g = this.leg[L], r = rot([sin(f.gm / 2), 0, 0, Math.cos(f.gm / 2)], g.tm); J.L[L] = { on: f.stance, z: f.z - g.tm[2] + r[2], x: f.x, y: Math.max(0, f.y - g.tc[1] + r[1]), dl: f.dl, gm: f.gm, sc: f.sc || 0, a: null }; } },
  // The way of the centre of mass from now on. The ground pushes with (1 - x) + K b(x) times his weight, x: part of the push, b: a hill with its top at two thirds. Then he flies on a parabola.
  // In a fast gait the hind paws are on the ground only for a short time. So he pushes harder, but he does not get so much height.
  aim(go, u, mid, vy) {
    const L = this.jump.L, run = u > .5, T = run ? clamp(((L.LH.z + L.RH.z) / 2 + .50) / go, .09, .24) : .28, K = run ? clamp(2.45 + .32 * (go - 1.6), 2.4, 3.6) : 2.2, gT = 9.81 * T, y0 = mid + JUMP.cy[0] / 1000, y1 = y0 + vy * T + gT * T * (.225 * K - 1 / 6), V = vy + gT * (.5625 * K - .5), y2 = DOWN + JUMP.cy[20] / 1000;
    this.jump.p = { T, flat: run ? clamp(1.12 - .08 * go, .66, 1) : 1, K, go, u, y0, vy, y1, V, Tf: (V + Math.sqrt(Math.max(.5, V * V + 19.62 * (y1 - y2)))) / 9.81 };
  },
  // stages of the jump. true: this part of a second belongs to the jump, not to the gait
  leap(dt) {
    const J = this.jump, c = L => this.st[L].c; J.t += dt; if (J.stage === 'set') { if (LEGS.every(L => Math.abs(this.cur['o' + L] - this.to['o' + L]) < .05)) J.stage = 'wait'; return false; }
    if (J.stage === 'wait') {
      if (!(this.st.LH.down && this.st.RH.down && c('LH') < .5 * this.cur.dH)) return false; const go = Math.max(1.6, this.v * .97), a = this.value(this.over(this.p)), h = this.time - this.lastT, vy = h > 1e-4 ? clamp((a.hy + a.wy - this.last.hy - this.last.wy) / 2 / h, -.6, .8) : 0;
      this.turn(() => { J.stage = 'fly'; J.t = J.T = 0; this.lift(); this.aim(go, go, (a.hy + a.wy) / 2, vy); this.leap(0); }, 22, true); if (this.soft) { this.soft.v.hy -= vy; this.soft.v.wy -= vy; } return true; // leap(0): the numbers of the jump must be there, so that turn() sees the difference
    }
    if (J.stage === 'land') { for (const L of ['LH', 'RH']) if (this.st[L].down && !J[L]) { J[L] = 1; if (this.soft) this.soft.v.hy -= .55; } if (J.t > .45 && !this.soft) this.jump = null; return false; }
    // load, from the stand: the weight goes back over the hind legs, they fold, and the front paws leave the ground. fly: push and flight
    const load = J.stage === 'load', R = JUMP.load, e = clamp(J.t / R.T, 0, 1), n = this.nums = {}; let x = 0, k = 0, low = 0; // low: how much lower than the recorded dog he flies. The paws come along
    if (load) { const X = line(R.X, e) / 1000; this.v = dt ? (X - J.X) / dt : this.v; J.X = X; Object.assign(n, { on: ease(e), sty: ease(e / .6), hy: line(R.hy, e) / 1000, wy: line(R.wy, e) / 1000, fl: line(R.fl, e), neck: line(R.neck, e), head: line(R.head, e), tail: 14 * ease(e) + 26 * ease(e * 1.4 - .3), curl: 8 * ease(e), wag: 1 - .6 * ease(e) }); }
    else {
      J.T += dt; const P = J.p, t = J.T, f = t - P.T; let y; if (f < 0) { x = t / P.T; k = 8 * x; y = P.y0 + P.vy * t + 9.81 * P.T * P.T * (P.K * 6.75 * (x ** 4 / 12 - x ** 5 / 20) - x ** 3 / 6); this.v = P.u + (P.go - P.u) * 12 * (x ** 3 / 3 - x ** 4 / 4); } else { x = 1; k = Math.min(20, 8 + 12 * f / P.Tf); y = P.y1 + P.V * f - 4.905 * f * f; this.v = P.go; }
      const at = v => line(v, k / 20), mid = y - at(JUMP.cy) / 1000, pit = at(JUMP.pit) / 2000 * mix(P.flat, 1, ease((k - 12) / 8)), z = at(JUMP.cz) / 1000; if (dt) this.v -= (z - J.z) / dt; J.z = z; low = (mid - at(JUMP.mid) / 1000) * ease((k + (P.u > .5 ? 5 : 0)) / 10); Object.assign(n, { on: 1, sty: 1, hy: mid - pit, wy: mid + pit, fl: at(JUMP.fl), neck: at(JUMP.neck), head: at(JUMP.head), tail: 14 - 1.5 * k + 26 * (1 - ease((k - 2) / 8)) * (P.u < .5 ? 1 : 0), curl: 8, wag: .4 });
    } n.X = 0; J.k21 = k;
    J.k = Math.max(0, J.k - dt / .12); // the turns of the gait fade out
    this.time += dt; this.dist += this.v * dt; this.f = 0; this.p = { ...this.cur, v: this.v, freq: 0 };
    for (const L of LEGS) {
      const o = J.L[L], w = JUMP[L], g = this.leg[L], front = g.f; if (o.on && (front ? !load || e > (L === 'LF' ? .60 : .55) : x >= 1 || x > .6 && this.long(L))) { o.on = false; o.back = -this.v; } // a stretched leg takes its paw along
      const slope = (load ? front ? w.dl[0] * ease((e - .5) / .5) : line(R.dl, e) : line(w.dl, k / 20)) * D2R; o.d0 = o.d0 === undefined ? o.dl - slope : o.d0; const fade = 1 - ease(J.t / .14);
      if (o.on) { o.z -= this.v * dt; o.y *= Math.exp(-dt * 60); o.dl = slope + (load ? 0 : o.d0 * fade); o.gm *= Math.exp(-dt * 20); }
      else { const Z = MID + line(w.z, k / 20) / 1000, h = line(w.y, k / 20), Y = Math.max(0, h / 1000 + low * Math.min(1, h / 150)); if (!o.a) o.a = { t: 0, z: o.z - Z, y: o.y - Y, x: o.x, v: o.back || 0 }; const a = o.a; a.t += dt; const m = 1 - ease(a.t / (front ? load || !J.p.u || J.p.u < .5 ? .22 : .16 : .20)), in_ = ease(k / 10) * ease((20 - k) / 8); o.z = Z + (a.z + a.v * a.t * Math.exp(-a.t / .035)) * m; o.y = Math.max(0, Y + a.y * m); o.x = g.mp[0] - g.side * .022 * in_ + (a.x - g.mp[0]) * m; o.dl = slope + (load ? 0 : o.d0 * fade); o.gm += ((front ? .75 : .55) * o.dl * Math.min(1, o.y / .06) - o.gm) * (1 - Math.exp(-dt * 30)); }
      const r = rot([sin(o.gm / 2), 0, 0, Math.cos(o.gm / 2)], g.tm); this.st[L].f = { x: o.x, y: g.tc[1] + o.y - r[1], z: o.z + g.tm[2] - r[2], dl: o.dl, gm: o.gm, sc: 0, sw: 0, lift: o.y, stance: o.on, s: 0, u: .5, zn: 0, duty: 1, q: 0 };
    }
    if (load && e >= 1) { J.stage = 'fly'; J.T = 0; this.aim(J.go, 0, (n.hy + n.wy) / 2, 0); J.z = JUMP.cz[0] / 1000; } if (k >= 20) this.down(); return true;
  },
  // the front paws are on the ground: the gait engine takes over. The hind paws land a moment later, near the front paws
  down() {
    const J = this.jump, v = this.v = J.p.go, c = this.cur, F = {}; for (const L of LEGS) F[L] = this.st[L].f;
    this.turn(() => { this.nums = null; J.stage = 'land'; J.t = 0; this.still = false; this.now = 'canter'; const p = this.make('canter'), S = v / Math.max(2.1, v / 2.7), lag = .15 * Math.max(2, v / S); Object.assign(c, { dH: Math.min(.36, .5 / S), dF: Math.min(.34, .5 / S), S, vref: v, on: 1 }); for (const k of ['yH', 'yF', 'fl', 'nk', 'hd', 'yP', 'yT', 'rP', 'rT']) { c[k] = c[k].map(() => 0); this.vel[k] = this.vel[k].map(() => 0); } for (const L of LEGS) { c['t' + L] = p['t' + L].slice(); this.vel['o' + L] = 0; }
      for (const L of LEGS) { const s = this.st[L], front = L[1] === 'F', o = J.L[L]; s.n = 0; s.c = front ? (L === 'RF' ? .015 : 0) : 1 - lag - (L === 'RH' ? .03 : 0); c['o' + L] = this.ph - s.c; if (front) { s.down = true; s.z = o.z; s.x = o.x; s.c0 = c.dF; s.r = null; } else { s.down = false; s.fall = true; s.c0 = s.c; const a = Object.getPrototypeOf(Mover.prototype).foot.call(this, L, { ...c, S: v / Math.max(2, v / S), v }, c['o' + L] + c.dH + .9999 * (1 - c.dH)); s.r = {}; for (const k of ['x', 'y', 'z', 'dl', 'gm', 'sc']) s.r[k] = (F[L][k] || 0) - a[k]; } }
      this.p = { ...c, S, v, freq: v / S }; for (const L of LEGS) this.leg1(L, 0); this.now = v < 1.7 ? 'walk' : v < 3 ? 'trot' : 'canter'; this.route(); }, 15, true);
  },
  // heights and slopes of the trunk as they are shown, to go from one engine to the other without a jolt: the difference fades out like a spring with a damper
  value(q) { const e = c => { let y = c[0]; for (let k = 1; 2 * k < c.length; k++) y += c[2 * k - 1] * Math.cos(2 * PI * k * this.ph) + c[2 * k] * sin(2 * PI * k * this.ph); return y; }; return { hy: e(q.yH) / 1000 - q.crouch, wy: e(q.yF) / 1000 - q.crouch - q.bow, fl: e(q.fl), neck: q.neck + e(q.nk), head: q.head + e(q.hd), tail: q.tail, curl: q.curl, sweep: q.sweep, wag: q.wag }; },
  turn(f, w, keep) { const a = this.value(this.over(this.p || this.cur)), b = this.last, h = this.lastT ? this.time - this.lastT : 0; f(); const old = this.soft; this.soft = null; if (!this.p) return; const n = this.value(this.over(this.p)); this.soft = { w, r: {}, v: {} }; for (const k in n) { this.soft.r[k] = a[k] - n[k]; this.soft.v[k] = keep && b && h > 1e-4 ? clamp((a[k] - b[k]) / h, -400, 400) : 0; } },
  ease(dt) { const s = this.soft; if (!s) return; let on = 0; for (const k in s.r) { const w = s.w * (/^(neck|head|tail|curl|sweep|wag)$/.test(k) ? .5 : 1), e = Math.exp(-w * dt), x = s.r[k], v = s.v[k], t = (v + w * x) * dt; s.r[k] = (x + t) * e; s.v[k] = (v - w * t) * e; on = Math.max(on, Math.abs(s.r[k]) * (k === 'hy' || k === 'wy' ? 1000 : 4), Math.abs(s.v[k]) * (k === 'hy' || k === 'wy' ? 40 : .2)); } if (on < .3) this.soft = null; },

  // what the pose, the jump and the look change in the numbers of the gait
  over(p) { const q = this.eyes(this.pure(p)), s = this.soft, J = this.jump; if (!s && !(J && (J.k < 1 || J.stage !== 'fly' && J.stage !== 'load'))) return q; const o = { ...q }, r = s ? s.r : {}, up = (k, v) => { o[k] = o[k].slice(); o[k][0] += v; }; if (s) { up('yH', r.hy * 1000); up('yF', r.wy * 1000); up('fl', r.fl); o.neck += r.neck; o.head += r.head; o.tail += r.tail; o.curl += r.curl; o.sweep += r.sweep; o.wag += r.wag; } if (J && J.k < 1) for (const k of ['yP', 'yT', 'rP', 'rT']) o[k] = o[k].map(x => x * J.k); if (J && /set|wait/.test(J.stage)) { const w = ease(J.t / .45) * clamp((3 - this.v) / 1.2, 0, 1); up('yH', -85 * w); up('yF', -20 * w); } if (J && J.stage === 'land') up('fl', 17 * bump(J.t, 0, .42)); return o; },
  pure(p) {
    const n = this.nums; if (n) { // the pose replaces the style, it is not added to it
      const w = n.sty, k = 1 - w, r = (c, add) => { const y = c.map(v => v * k); y[0] += add; return y; }, some = (v, f, a, b) => v * k + w * clamp(v * f, a, b);
      return { ...p, on: n.on === undefined ? .5 * w : n.on, v: 0, freq: 0, crouch: p.crouch * k, bow: p.bow * k, sweep: p.sweep * k, limp: p.limp * k, neck: some(p.neck, .14, -4, 9) + n.neck, head: some(p.head, .2, -4, 6) + n.head, tail: some(p.tail, .3, -6, 12) + n.tail, curl: p.curl * k + n.curl, wag: p.wag * n.wag, fl: r(p.fl, n.fl), yH: r(p.yH, n.hy * 1000), yF: r(p.yF, n.wy * 1000), nk: r(p.nk, 0), hd: r(p.hd, 0), ...(n.roll ? { rP: r(p.rP, n.roll), rT: r(p.rT, n.roll) } : {}) }; }
return p;
  },
}));
const DOWN = .060; // height of the middle of the trunk against the stand when the front paws land (m)
// ---- Look at me: the head turns to the point dog.eye = [x, y, z] (m; the page puts the camera there). It lies on top of the pose or the gait.
// All angles in degrees. The face turns at most SIDE away from the body, UP and DOWN. The chest gives CHEST of it, the seven joints of the neck and the joint of the head share the rest (YAW, from the chest to the head).
// In a fast gait he turns less. BACK_: when the eye goes past his tail to the other side, he keeps his side for so long. Then he turns over the front.
const LOOK = { T: 5.2, SIDE: 110, FAST: 45, UP: 42, DOWN: 34, CHEST: 12, BACK_: 35, YAW: [.10, .12, .13, .13, .13, .13, .17, .09], PITCH: [.05, .07, .08, .08, .08, .08, .08, .48] };
const wrapD = a => a - 360 * Math.round(a / 360), spin = (a, x) => { const r = a * D2R / 2; return x === 'y' ? [0, sin(r), 0, Math.cos(r)] : x === 'x' ? [sin(r), 0, 0, Math.cos(r)] : [0, 0, sin(r), Math.cos(r)]; }, near = (a, b, t) => { const k = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, q = a.map((x, i) => x * (1 - t) * k + b[i] * t), n = Math.hypot(...q); return q.map(x => x / n); };
Object.defineProperties(Mover.prototype, Object.getOwnPropertyDescriptors({
  get looks() { return !!this.gaze && this.gaze.left > 0; },
  look(T = LOOK.T) { const g = this.gaze; if (g) { g.left = T; return; } this.looked = (this.looked || 0) + 1; this.gaze = { left: T, t: 0, w: 0, vw: 0, s: 0, at: null, side: 0, yaw: 0, vy: 0, pit: 0, vp: 0, tilt: 0, vt: 0, chest: 0 }; },
  // one step in time: where is the eye, and how far can he turn to it?
  gazing(dt) {
    const g = this.gaze, H = this.ix.Head, e = this.eye || [0, .6, 3], h = rot(this.W[H], [0, .012, .105]), o = this.P[H].map((x, i) => x + h[i]); if (!g.at) g.at = e.slice(); const la = 1 - Math.exp(-dt / .10); g.at = g.at.map((x, i) => x + (e[i] - x) * la); // he sees a movement a little later
    const d = g.at.map((x, i) => x - o[i]), r = Math.hypot(d[0], d[2]), a = Math.atan2(d[0], d[2]) / D2R, max = this.reachable(), first = !g.side; if (first) g.side = a < 0 ? -1 : 1; else if (Math.abs(a) < 90 || a * g.side < 0 && Math.abs(a) < 180 - LOOK.BACK_) g.side = a < 0 ? -1 : 1;
    const to = Math.abs(a) > max || a * g.side < 0 ? g.side * max : a, over = ease(r / .4), behind = ease((Math.abs(a) - max) / 40), lift = clamp(Math.atan2(d[1], r) / D2R, -LOOK.DOWN, LOOK.UP) * (1 - .6 * behind); // over his head there is no side. Behind him: he does not see the eye any more
    const sd = (x, v, y, w, most) => { const a = w * w * (y - x) - 2 * w * v, m = 12 * most + 2 * w * Math.abs(v), n = v + clamp(a, -m, m) * dt, c = clamp(n, -most, most); return [x + c * dt, c]; }, tilt = 11 * (this.looked % 2 ? 1 : -1) * (bump(g.t, .9, 2.7) - .7 * bump(g.t, 3.2, 4.8)) * (1 - .7 * ease((Math.abs(g.yaw) - 50) / 40)) + 1.5 * sin(g.t * 1.9);
    if (first) { g.yaw = to * over; g.pit = lift; } else { [g.yaw, g.vy] = sd(g.yaw, g.vy, to * over, 7, 230); [g.pit, g.vp] = sd(g.pit, g.vp, lift, 7, 150); } [g.tilt, g.vt] = sd(g.tilt, g.vt, tilt, 9, 120);
    const jump = this.jump && !/set|wait/.test(this.jump.stage); g.t += dt; g.left -= dt; g.s += ((g.left > 0 && !jump ? 1 : 0) - g.s) * (1 - Math.exp(-dt / .06)); [g.w, g.vw] = sd(g.w, g.vw, g.s, jump ? 11 : 6.5, 9); if (g.left <= 0 && g.w < .002 && Math.abs(g.vw) < .02) this.gaze = null;
  },
  reachable() { return mix(LOOK.SIDE, LOOK.FAST, ease((this.v - 1.2) / 2.6)); },
  // the back, the neck and the ears help
  eyes(p) { const g = this.gaze; if (!g || g.w <= 0) return p; const w = clamp(g.w, 0, 1), y = Math.abs(g.yaw) / LOOK.SIDE, n = this.nums, c = p.yT.slice(); c[0] += g.yaw / LOOK.SIDE * LOOK.CHEST * w * (n && n.wy < -.09 ? .5 : 1); return { ...p, yT: c, sweep: p.sweep * (1 - w), neck: mix(p.neck, clamp(p.neck, -30, 24) + 13 * y, w), ear: p.ear + 8 * w * (1 - .4 * y), wag: p.wag * (1 + .15 * w) }; },
  // after the pose: turns neck, head, jaw and ears. Each joint adds a little turn around the vertical line, so the neck makes an even arc.
  turnHead() {
    const g = this.gaze; this.calmW = null; if (!g || g.w <= 0) return; const { W, P, q } = this, w = clamp(g.w, 0, 1), I = this.ix, set = (i, x) => { const h = this.par[i]; W[i] = x; q[i] = qm(conj(W[h]), x); P[i] = P[h].map((v, k) => v + rot(W[h], this.o[i])[k]); }; let y = 0, u = 0;
    const old = [...this.neck, I.Head].map(i => W[i]); this.calmW = W.slice(); // calmW: the bones without this turn, for a skin that has not learned it this.neck.forEach((i, j) => { y += LOOK.YAW[j] * g.yaw * w; u += LOOK.PITCH[j] * g.pit * w; set(i, qm(spin(y, 'y'), qm(spin(-u, 'x'), old[j]))); });
    const rest = old[7], face = qm(spin(-g.pit, 'x'), spin(g.tilt, 'z')), head = qm(spin(g.yaw * w, 'y'), near(rest, face, w)), jaw = q[I.Jaw]; set(I.Head, head); set(I.Jaw, qm(head, jaw));
    const f = rot(head, [0, 0, 1]), side = rot(head, [1, 0, 0]), level = spin(Math.atan2(-side[2], side[0]) / D2R, 'y'); // the ears hang down on both sides of the head, also when it points back (see gait.js)
    for (const s of 'LR') { const sg = s === 'L' ? 1 : -1, e = this.ear[s][0]; [[.58, -.05, .10], [.90, -.05, .50], [1, 0, .80]].forEach(([m, r, sw], k) => set(I[`Ear${k + 1}_${s}`], qm(near(head, level, m), qm(spin(sg * (r + e * sw) / D2R, 'z'), spin(e * sw * .7 / D2R, 'x'))))); }
  },
}));
const MID = -.060; // the middle between hips and withers in the stand (m)
const { go, tick } = Mover.prototype;
Mover.prototype.tick = function (dt) {
  if (this.jump && this.leap(dt)) return; if (this.jump && this.jump.stage === 'land') this.jump.k = Math.min(1, this.jump.k + dt / .3); tick.call(this, dt); const h = this.hold; if (!h || !this.still || this.act || this.jump) return; if (h.name !== 'stand') this.begin('stand', h.name); else if ((h.left -= dt) <= 0) { this.hold = null; this.route(); }
};
Mover.prototype.go = function (dt) {
  if (dt > 0) { this.last = this.p ? this.value(this.over(this.p)) : null; this.lastT = this.time; this.ease(dt); if (this.gaze) this.gazing(Math.min(dt, .1)); } const F = go.call(this, dt), W = this.W, P = this.P; if (this.nums) for (const L of LEGS) { // knees and elbows turn out around the line from the first to the last joint of the leg: both ends stay where they are
    const s = F[L].sw; if (!s) continue; const g = this.leg[L], a = P[g.up], c = P[g.mt], d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], l = Math.hypot(...d) || 1, q = [d[0] / l * sin(s / 2), d[1] / l * sin(s / 2), d[2] / l * sin(s / 2), Math.cos(s / 2)], at = i => { const r = rot(q, [P[i][0] - a[0], P[i][1] - a[1], P[i][2] - a[2]]); P[i] = [a[0] + r[0], a[1] + r[1], a[2] + r[2]]; W[i] = qm(q, W[i]); };
    at(g.up); at(g.lo); if (g.pat >= 0) at(g.pat); const loc = (i, j) => { this.q[i] = qm(conj(W[j]), W[i]); }; loc(g.up, this.par[g.up]); loc(g.lo, g.up); if (g.cp >= 0) { const u = W[g.lo], m = W[g.mt], k = u[0] * m[0] + u[1] * m[1] + u[2] * m[2] + u[3] * m[3] < 0 ? -1 : 1, h = u.map((x, i) => x * k + m[i]), n = Math.hypot(...h); W[g.cp] = h.map(x => x / n); loc(g.cp, this.par[g.cp]); } loc(g.mt, this.par[g.mt]); F[L].b = P[g.lo]; }
  this.turnHead(); this.floor(); return F;
};
// The tail lies on the ground behind him, it does not go through. When he sits, its root points down and forward: then the first joints bend it back, each one at most 49 degrees more than the one before.
Mover.prototype.floor = function () {
  const T = this.tail, W = this.W, P = this.P, R = this.rig; if (P[T[0]][1] > .47) return; const ax = rot(W[this.ix.Pelvis], [1, 0, 0]); let t = 0;
  T.forEach((i, j) => {
    const h = this.par[i]; if (j) P[i] = [0, 1, 2].map(k => P[h][k] + rot(W[h], this.o[i])[k]); const tip = rot(W[i], [0, 1, 2].map(k => R[i].t[k] - R[i].h[k])), r = .026 - .013 * j / 19, L = Math.hypot(...tip), flat = Math.hypot(tip[0], tip[2]);
    const now = Math.atan2(tip[1], tip[2] < 0 ? flat : -flat), want = Math.asin(clamp((r - P[i][1]) / L, -1, .5)); t = clamp(Math.max(0, want - (now > 2 ? now - 2 * PI : now)), t - .85, t + .85);
    if (t) W[i] = qm([ax[0] * sin(t / 2), ax[1] * sin(t / 2), ax[2] * sin(t / 2), Math.cos(t / 2)], W[i]); this.q[i] = qm(conj(W[h]), W[i]);
  });
};
// One moment of an action, for pictures and for the simulation of the skin. t: 0..1.
// name: a pose ('sit': the way into it), a way ('sit>lie', 'lie>stand'), a jump ('jump', or 'canter>jump' out of a gait), or a change of gait ('walk>trot').
// 'look>sit>-110>20': in this pose or gait he looks 110 degrees to his right and 20 up. t: how far he has turned.
Mover.prototype.moment = function (name, t) {
  if (/^look/.test(name)) { const [, base, a, up = 0] = name.split('>'); if (POSE[base] && base !== 'stand') this.moment(base, 1); else { this.gaze = null; this.want(base, 'relaxed'); this.snap(.3); this.time = 0; this.go(0); } const m = this.reachable(); this.look(); Object.assign(this.gaze, { w: t, yaw: clamp(+a, -m, m), pit: +up, tilt: 6 * sin(9 * a) }); this.go(0); return this; }
  const [a, b] = (name === 'up' ? 'sit>up' : name).split('>'), run = (gait, s) => { this.gaze = null; this.want(gait, 'relaxed'); this.snap(.3); this.time = 0; if (b === 'jump' || a === 'jump') this.do('jump'); else this.want(b, 'relaxed'); for (let i = 0; i < Math.round(t * s * 120); i++) this.go(1 / 120); return this; };
  if (name === 'jump') return run('stand', 1.5); if (!POSE[b || a]) return run(a, 2); this.gaze = null; this.want('stand', 'relaxed'); this.snap(0); this.time = 3 * t; this.begin(b ? a : 'stand', b || a); this.hold = { name: b || a, left: Infinity }; this.act.t = t * this.act.T; this.act.X = 0; this.play(0); this.go(0); return this;
};
Object.assign(root.Gait, { POSE, WAY, JUMP, ACTS: { sit: 'Sit', lie: 'Lie down', stand: 'Stand', bow: 'Play bow', up: 'Sit up', jump: 'Jump', look: 'Look at me', go: 'Walk on' } });
})(typeof window !== 'undefined' ? window : globalThis);
