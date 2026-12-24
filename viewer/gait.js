// Locomotion of the dog. No graphics here: input is time and a style, output is the position and rotation of each bone.
// Axes: x = his left, y = up, z = forward. Metres, radians. The body stays in place and the ground moves back.
(function (root) {
'use strict';
const PI = Math.PI, D2R = PI / 180, cos = Math.cos, sin = Math.sin, wave = p => cos(2 * PI * p);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t, frac = x => x - Math.floor(x);
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.sqrt(dot(a, a)), norm = a => mul(a, 1 / (len(a) || 1)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const qx = t => [sin(t / 2), 0, 0, cos(t / 2)], qy = t => [0, sin(t / 2), 0, cos(t / 2)], qz = t => [0, 0, sin(t / 2), cos(t / 2)], conj = q => [-q[0], -q[1], -q[2], q[3]];
const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const rot = (q, v) => { const t = mul(cross(q, v), 2), u = cross(q, t); return [v[0] + q[3] * t[0] + u[0], v[1] + q[3] * t[1] + u[1], v[2] + q[3] * t[2] + u[2]]; };
const between = (a, b) => { const c = cross(a, b), w = 1 + dot(a, b), l = Math.hypot(c[0], c[1], c[2], w) || 1; return [c[0] / l, c[1] / l, c[2] / l, w / l]; };
// Direction of the knee or the elbow. In the gaits it follows the pelvis or the chest (m). When he sits, lies or stands up, the trunk turns too far for that: then the knee points forward and up, the elbow back and down (part k).
const bendTo = (m, e, r, front, k) => { if (!k) return m; const p = [r[0], r[1] + (front ? -.35 : .55), r[2]], d = dot(p, e), t = norm([p[0] - d * e[0], p[1] - d * e[1], p[2] - d * e[2]]); return norm([0, 1, 2].map(i => m[i] * (1 - k) + t[i] * k)); };
// rotation that takes the frame (d0,h0) to (d1,h1); h is perpendicular to d
function frame(d0, h0, d1, h1) { const q = between(d0, d1), h = rot(q, h0), s = dot(cross(h, h1), d1), c = dot(h, h1), a = Math.atan2(s, c) / 2; return qm([d1[0] * sin(a), d1[1] * sin(a), d1[2] * sin(a), cos(a)], q); }
const slerp = (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1, o = Math.acos(Math.min(1, d * s)), k = Math.sin(o); const u = k < 1e-4 ? 1 - t : Math.sin((1 - t) * o) / k, v = (k < 1e-4 ? t : Math.sin(t * o) / k) * s; return a.map((x, i) => x * u + b[i] * v); };
// smooth curve through keys [t, value], for one full cycle or a segment
function curve(k, t) { let i = 0; while (i < k.length - 2 && k[i + 1][0] <= t) i++; const [t0, a] = k[i], [t1, b] = k[i + 1], h = t1 - t0, m = j => j <= 0 || j >= k.length - 1 ? 0 : (k[j + 1][1] - k[j - 1][1]) / (k[j + 1][0] - k[j - 1][0]); const u = clamp((t - t0) / h, 0, 1), u2 = u * u, u3 = u2 * u; return a * (2 * u3 - 3 * u2 + 1) + m(i) * h * (u3 - 2 * u2 + u) + b * (3 * u2 - 2 * u3) + m(i + 1) * h * (u3 - u2); }

// smooth curve through n equal steps, stored from place i in c
function row(c, i, n, t) { const x = clamp(t, 0, 1) * (n - 1), j = Math.min(n - 2, Math.floor(x)), u = x - j, y = k => k < 0 ? 2 * c[i] - c[i + 1] : k > n - 1 ? 2 * c[i + n - 1] - c[i + n - 2] : c[i + k], a = y(j - 1), b = y(j), d = y(j + 1), e = y(j + 2); return b + .5 * u * (d - a + u * (2 * a - 5 * b + 4 * d - e + u * (3 * (b - d) + e - a))); }

// ---------------------------------------------------------------- gaits
// off = moment of touch-down in the stride; duty = part of the stride with the foot on the ground.
// v = [slow, usual, fast] in m/s, S = stride length at the usual speed.
const G = {
  stand:  { name: 'Stand',  v: [0, 0, 0], S: .7, off: { LH: 0, LF: .22, RH: .5, RF: .72 }, dF: .62, dH: .62, on: 0 },
  walk:   { name: 'Walk',   v: [.5, .95, 1.35], S: .84, off: { LH: 0, LF: .18, RH: .5, RF: .68 }, dF: .60, dH: .59, sway: .006, on: 1 },
  amble:  { name: 'Amble',  v: [1.1, 1.5, 2.0], S: .98, off: { LH: 0, LF: .11, RH: .5, RF: .61 }, dF: .52, dH: .51, sway: .008, on: 1 },
  pace:   { name: 'Pace',   v: [1.5, 2.0, 2.8], S: 1.06, off: { LH: 0, LF: .01, RH: .5, RF: .51 }, dF: .47, dH: .44, sway: .018, on: 1 },
  trot:   { name: 'Trot',   v: [1.8, 2.5, 3.7], S: 1.24, off: { LH: 0, LF: .45, RH: .5, RF: .95 }, dF: .41, dH: .37, on: 1 },
  canter: { name: 'Canter', v: [2.5, 3.3, 5.0], S: 1.76, off: { LH: 0, RH: .19, LF: .27, RF: .47 }, dF: .32, dH: .31, on: 1 },
  gallop: { name: 'Gallop', v: [5.0, 7.5, 11.0], S: 2.70, off: { LH: 0, RH: .12, RF: .47, LF: .60 }, dF: .20, dH: .20, on: 1 },
};
// Each mood changes the gait. f* are factors, the others are added. wag: swing of the tail to each side in degrees, wagW: its speed in radians per second.
const M = {
  relaxed: { name: 'Relaxed', wag: 52, wagW: 11.5, tail: 6 },
  proud:   { name: 'Proud', wag: 58, wagW: 12.5, fLift: 1.45, fBob: 1.25, neck: -13, head: 5, tail: 38, curl: 22, crouch: .008, fV: 1.05, ear: 4 },
  sneaky:  { name: 'Sneaky', wag: 12, wagW: 6, fV: .5, fS: .74, duty: .09, crouch: .070, neck: 46, head: -4, tail: -6, fLift: .9, fBob: .35, fScap: 1.3 },
  sniffing:{ name: 'Sniffing', wag: 46, wagW: 12, fV: .62, fS: .82, duty: .03, crouch: .020, neck: 122, head: 50, tail: 14, sweep: 9, bow: .060, fLift: .8, fBob: .6 },
  tired:   { name: 'Tired', wag: 16, wagW: 6.5, fV: .6, fS: .80, duty: .04, crouch: .014, neck: 32, head: 16, tail: -20, fLift: .42, fBob: 1.1, fRoll: 1.6, ear: -4 },
  happy:   { name: 'Happy', wag: 112, wagW: 16, fLift: 1.5, fBob: 1.7, neck: -7, head: -5, tail: 34, curl: 8, fRoll: 1.3, ear: 6, crouch: .014 },
  limping: { name: 'Limping', wag: 26, wagW: 9, fV: .8, fS: .86, limp: 1, head: 4, neck: 6, tail: -8 },
  boots:   { name: 'New boots', wag: 20, wagW: 8, fV: .62, fS: .72, fLift: 2.7, boots: 1, neck: 16, head: 14, tail: 10, fBob: 1.2 },
};
// Trunk and neck over one stride, measured on a real dog: Fourier rows [mean, cos1, sin1, cos2, sin2, ...], phase 0 = the left hind foot touches down.
// yH, yF: height of the croup and of the withers in mm. fl: bend of the back. nk, hd: slope of the neck and of the head. yP, yT, rP, rT: turn and roll of the pelvis and of the chest. Degrees.
// Source: dog motion capture by Zhang, Starke, Komura and Saito, "Mode-Adaptive Neural Networks for Quadruped Motion Control" (2018), CC BY-NC 4.0. Averaged over strides, smoothed and scaled to his size.
// <trunk tables>
const TR = {
  walk: { yH: [-30.2, 0, 0, -7.7, -7.8, 0, 0, -.1, -1.3], yF: [-21.7, 0, 0, 14.2, 0, 0, 0, .5, .6], fl: [6.7, 0, 0, 5.1, .7, 0, 0, .3, .8], nk: [0, 0, 0, 3, 1.5, 0, 0, .6, .8], hd: [0, 0, 0, 2.8, 2.8, 0, 0, .8, 1.2], yP: [0, -8.6, 6.3, 0, 0, 1.3, -.3], yT: [0, -2.3, -2.6, 0, 0, .3, -.3], rP: [0, -1.8, -.4, 0, 0, .6, -.7], rT: [0, -2.8, -2.2, 0, 0, .3, .1] },
  amble: { yH: [-27.9, 0, 0, -6.8, -3.9, 0, 0, .4, -.6], yF: [-37.8, 0, 0, 10.8, 7, 0, 0, .4, .7], fl: [6.3, 0, 0, 3.9, 1.3, 0, 0, -.4], nk: [0, 0, 0, 2.1, .1, 0, 0, -.2, .5], hd: [0, 0, 0, 1.1, .2, 0, 0, -.2, .5], yP: [0, -8.4, 6.6, 0, 0, .8, .1], yT: [0, -2.6, -5.7, 0, 0, .3, -1.1], rP: [0, -1.6, -1.6, 0, 0, .2, -.4], rT: [0, -2.5, -2.7, 0, 0, .1, .1] },
  pace: { yH: [-24, 0, 0, 8.3, -5.3, 0, 0, 1.7, -.9], yF: [-32.8, 0, 0, 12.8, 5.4, 0, 0, .1, .2], fl: [8, 0, 0, 1.9, 1.8, 0, 0, -.4], nk: [0, 0, 0, 1.4, -1, 0, 0, 0, .1], hd: [0, 0, 0, .4, 1.3, 0, 0, -.2, .1], yP: [0, -5.7, 6.7, 0, 0, 1.6, -.4], yT: [0, -4.3, -2.4, 0, 0, -.4, -.5], rP: [0, -2.7, -1.4, 0, 0, .5, -.5], rT: [0, -4.3, -1, 0, 0, .1] },
  trot: { yH: [-22.7, 0, 0, 14.7, -19.3, 0, 0, -.6, -.1], yF: [-21.6, 0, 0, 14.9, -12.1, 0, 0, .2, -.6], fl: [5.8, 0, 0, .3, .3, 0, 0, .3, .5], nk: [0, 0, 0, .4, -.6, 0, 0, .1, .1], hd: [0, 0, 0, 1.4, 1.4, 0, 0, .2], yP: [0, -2.1, 6.7, 0, 0, .8, -1.1], yT: [0, 4.3, -4.1, 0, 0, -.1, -.6], rP: [0, 6.7, .3, 0, 0, .1, -.3], rT: [0, 6.3, 0, 0, 0, .1, -.2] },
  canter: { yH: [-18.4, -46, -54.1, 6.7, -2.5, 2.4, 4.4], yF: [-18, 10.7, -5.7, .2, -9.6, -1.6, -1.1], fl: [7.3, 5.8, -10.4, 1.2, 3.8, -.9, 2.9], nk: [0, -12.3, .2, 2.2, -2.9, .2, -.3], hd: [0, -7.6, 1, 2.1, -1.8, -.5, -1.4], yP: [0, -1, 4.1, .5, 1.4, -.1, .6], yT: [0, -3.4, -.2, 1.4, .2, .4, .3], rP: [0, 0, -1.2, -.5, -.2, .5, -.4], rT: [0, 1, -2.7, -.7, 1.2, -.1, .8] },
  gallop: { yH: [-6.1, -51.8, -40.6, 9.7, -4.7, 3.2, 3.3], yF: [16.7, 8.1, 48.6, 6.9, -14.2, -1.1, -3.7], fl: [5.1, 20.5, -18.8, 3.2, -2.3, .1, .9], nk: [0, -9.2, -.8, .1, -.9, -.4, -.2], hd: [0, -8.3, 3.4, 1.6, -1.6, .2, -2.4], yP: [0, 3.6, 2.4, .8, -.8, .1, .3], yT: [0, 2.3, 1.6, 1.1, -1.4], rP: [0, -3.2, 1.6, -.6, -.6, .4, -.4], rT: [0, -5, 3.3, -.1, -.8, .6, -.5] },
};
// </trunk tables>
// Legs over one stride, fitted so that his limbs show the same angles as the recorded dog while the paw stays on the ground.
// One row = stride on the ground (m), centre of the stance (mm from the hip or shoulder joint), then samples: slope of the metapodium in stance (9) and swing (13), slope of the toes (9, 13), swing of the shoulder blade (9, 13), height of the toes in swing in mm (13), way forward in swing (13, from -.5 to .5).
// <leg tables>
const LT = {
  walk: { LF: [0.504, -95, -35, -36, -36, -31, -15, 9, 33, 49, 57, 57, 61, 63, 61, 53, 39, 23, 6, -7, -19, -27, -32, -35, 0, 0, 0, 0, 0, 0, 8, 30, 48, 48, 46, 38, 26, 13, 2, -5, -8, -7, -6, -4, -2, 0, 11, 7, 3, -3, -9, -10, -12, -14, -12, -12, -9, -6, -2, 1, 4, 6, 7, 8, 9, 11, 12, 11, 0, 12, 16, 25, 38, 50, 55, 54, 48, 41, 34, 26, 0, -.5, -.41, -.32, -.18, -.02, 0.13, 0.26, 0.36, 0.44, 0.5, 0.53, 0.53, 0.5], LH: [0.496, -2, -29, -33, -31, -23, -13, -1, 13, 29, 44, 44, 48, 47, 41, 29, 13, -4, -18, -28, -33, -33, -31, -29, 1, 0, 0, 0, 0, -3, -4, 0, 0, 0, -3, -6, -7, -7, -7, -7, -7, -6, -4, -2, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 50, 58, 61, 59, 55, 49, 41, 34, 29, 24, 16, 0, -.5, -.51, -.49, -.42, -.31, -.17, -.01, 0.15, 0.29, 0.41, 0.49, 0.51, 0.5] },
  amble: { LF: [0.51, -73, -37, -35, -36, -36, -33, -18, 5, 26, 46, 46, 58, 71, 79, 79, 65, 39, 7, -20, -38, -44, -42, -37, 0, 0, 0, 0, 0, -1, 4, 14, 23, 23, 25, 24, 18, 10, 2, -5, -7, -8, -7, -5, -3, 0, 14, 12, 7, 2, -3, -8, -13, -18, -17, -17, -15, -10, -6, -2, 1, 4, 6, 8, 10, 12, 14, 14, 0, 9, 13, 17, 24, 35, 50, 66, 75, 74, 62, 44, 0, -.5, -.49, -.45, -.36, -.22, -.06, 0.11, 0.27, 0.41, 0.51, 0.56, 0.55, 0.5], LH: [0.5, -13, -28, -30, -30, -24, -15, -2, 13, 30, 46, 46, 51, 50, 42, 29, 12, -5, -19, -29, -34, -34, -32, -28, 1, 0, 0, 0, 0, -1, 1, 7, 7, 7, 2, -3, -6, -7, -7, -7, -7, -5, -3, -1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 43, 51, 56, 57, 56, 51, 43, 35, 28, 21, 13, 0, -.5, -.51, -.49, -.42, -.31, -.17, -.02, 0.13, 0.27, 0.4, 0.49, 0.52, 0.5] },
  pace: { LF: [0.498, -72, -35, -29, -31, -34, -34, -26, -10, 12, 37, 37, 54, 70, 83, 88, 80, 58, 25, -9, -35, -46, -43, -35, 0, 0, 0, 0, 0, -2, -1, 8, 23, 23, 32, 37, 34, 25, 13, 2, -5, -7, -7, -6, -3, 0, 17, 15, 10, 2, -4, -11, -17, -21, -20, -20, -17, -13, -7, -2, 3, 7, 9, 11, 12, 14, 16, 17, 0, 13, 18, 23, 30, 38, 47, 57, 64, 66, 59, 45, 0, -.5, -.52, -.49, -.41, -.27, -.11, 0.07, 0.24, 0.39, 0.5, 0.56, 0.56, 0.5], LH: [0.466, -25, -19, -22, -26, -23, -15, -3, 12, 28, 42, 42, 48, 47, 38, 23, 5, -12, -24, -32, -34, -32, -25, -19, 2, 0, 0, 0, 0, 0, 5, 17, 25, 25, 17, 6, -3, -7, -7, -7, -6, -3, -1, 2, 3, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 47, 54, 54, 52, 49, 45, 38, 32, 27, 23, 17, 0, -.5, -.53, -.48, -.37, -.22, -.07, 0.09, 0.24, 0.36, 0.46, 0.53, 0.54, 0.5] },
  trot: { LF: [0.508, -84, -22, -18, -25, -32, -33, -26, -11, 11, 36, 36, 58, 78, 94, 100, 88, 59, 20, -18, -43, -49, -39, -22, 2, 0, 0, 0, -1, -2, 3, 15, 30, 30, 39, 42, 38, 28, 15, 2, -5, -7, -7, -6, -2, 2, 17, 15, 9, 2, -7, -13, -18, -21, -23, -23, -22, -18, -12, -5, 2, 9, 14, 16, 16, 17, 17, 17, 0, 22, 35, 49, 63, 76, 91, 104, 110, 106, 91, 66, 0, -.5, -.52, -.47, -.35, -.19, -.01, 0.18, 0.36, 0.5, 0.59, 0.62, 0.59, 0.5], LH: [0.459, -56, -17, -22, -27, -25, -15, 0, 16, 32, 42, 42, 47, 45, 35, 18, -3, -21, -34, -39, -39, -33, -24, -17, 2, 0, 0, 0, 0, 5, 16, 28, 30, 30, 19, 6, -4, -7, -7, -7, -6, -3, 0, 4, 5, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 65, 77, 79, 75, 72, 69, 64, 53, 40, 31, 23, 0, -.5, -.52, -.47, -.34, -.17, 0.01, 0.18, 0.32, 0.42, 0.5, 0.55, 0.56, 0.5] },
  canter: { LF: [0.563, -110, -27, -29, -33, -35, -31, -19, 1, 26, 51, 51, 80, 90, 72, 36, 0, -22, -29, -30, -33, -37, -35, -27, 1, 0, 0, 0, 0, 1, 8, 20, 33, 33, 45, 40, 23, 5, -6, -7, -3, 4, 5, 2, 1, 1, 2, -3, -7, -12, -16, -19, -20, -19, -17, -17, -11, -2, 8, 15, 17, 14, 10, 10, 12, 10, 6, 2, 0, 25, 50, 81, 118, 155, 160, 120, 92, 98, 92, 60, 0, -.5, -.47, -.31, -.04, 0.21, 0.42, 0.51, 0.48, 0.44, 0.49, 0.57, 0.59, 0.5], RF: [0.563, -72, -35, -33, -34, -36, -37, -32, -16, 13, 46, 46, 85, 100, 92, 84, 89, 85, 52, 3, -38, -55, -49, -35, 1, 0, 0, 0, -1, 0, 7, 22, 36, 36, 44, 37, 19, 1, -7, -7, -7, -7, -7, -6, -3, 1, 20, 20, 17, 12, 5, -2, -7, -11, -11, -11, -11, -8, -6, -6, -6, -4, -1, 1, 5, 10, 15, 20, 0, 64, 99, 98, 72, 72, 102, 127, 147, 158, 135, 84, 0, -.5, -.47, -.33, -.22, -.2, -.15, 0.01, 0.23, 0.43, 0.57, 0.63, 0.61, 0.5], LH: [0.546, -47, -37, -37, -38, -35, -25, -6, 17, 38, 52, 52, 58, 53, 45, 33, 17, -1, -19, -32, -40, -42, -40, -37, 0, 0, 0, 0, 0, -2, -2, 0, 2, 2, 3, -1, -6, -7, -7, -7, -7, -6, -4, -2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 80, 113, 140, 156, 157, 150, 135, 113, 88, 61, 31, 0, -.5, -.51, -.47, -.39, -.29, -.17, -.03, 0.13, 0.28, 0.42, 0.54, 0.58, 0.5], RH: [0.546, 28, -40, -38, -37, -35, -27, -13, 4, 23, 36, 36, 42, 34, 13, -11, -28, -35, -39, -46, -53, -56, -50, -40, -1, 0, 0, -1, 1, 10, 27, 43, 44, 44, 24, 4, -6, -7, -7, -7, -6, -6, -7, -6, -4, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 102, 120, 116, 102, 87, 67, 43, 33, 46, 53, 34, 0, -.5, -.52, -.42, -.25, -.07, 0.07, 0.13, 0.13, 0.12, 0.21, 0.4, 0.53, 0.5] },
  gallop: { LF: [0.54, -85, -38, -37, -37, -38, -36, -30, -15, 5, 26, 26, 71, 100, 117, 104, 64, 17, -19, -41, -52, -53, -47, -38, -1, 0, 0, -1, -1, 0, 6, 15, 26, 26, 55, 64, 55, 43, 32, 24, 17, 8, -1, -5, -4, -1, 21, 21, 18, 13, 7, 1, -3, -5, -6, -6, -8, -7, -2, 3, 7, 10, 11, 11, 11, 14, 18, 21, 0, 65, 93, 123, 151, 175, 203, 230, 239, 220, 179, 111, 0, -.5, -.59, -.53, -.35, -.1, 0.16, 0.4, 0.57, 0.68, 0.73, 0.74, 0.7, 0.5], RF: [0.54, -160, -19, -17, -17, -15, -10, -1, 12, 29, 47, 47, 88, 110, 101, 67, 22, -18, -40, -47, -47, -43, -32, -19, 2, 1, 0, -1, 0, 1, 5, 11, 19, 19, 37, 36, 23, 7, -4, -7, -6, -2, 1, 1, 0, 2, -9, -12, -16, -19, -23, -25, -26, -25, -23, -23, -14, -5, 2, 7, 8, 7, 4, 1, -1, -3, -5, -9, 0, 49, 66, 86, 111, 145, 181, 211, 221, 205, 166, 102, 0, -.5, -.55, -.42, -.18, 0.09, 0.36, 0.58, 0.72, 0.78, 0.8, 0.81, 0.75, 0.5], LH: [0.54, -58, -36, -36, -33, -25, -13, 4, 22, 40, 54, 54, 72, 68, 55, 35, 16, -4, -21, -33, -40, -39, -36, -36, 1, 0, 0, 0, 0, 1, 4, 8, 11, 11, 14, 9, 3, 1, 1, 3, 3, 3, 4, 5, 5, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 88, 130, 154, 164, 163, 148, 124, 98, 76, 54, 29, 0, -.5, -.57, -.53, -.44, -.33, -.18, -.01, 0.17, 0.35, 0.49, 0.6, 0.64, 0.5], RH: [0.54, 8, -39, -38, -38, -36, -29, -16, 1, 21, 38, 38, 62, 61, 47, 26, 4, -17, -33, -43, -47, -47, -43, -39, 0, 0, 0, 0, -1, -1, 0, 2, 4, 4, 7, 6, 1, -3, -5, -4, -4, -4, -3, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 108, 142, 155, 161, 163, 157, 146, 126, 104, 89, 57, 0, -.5, -.61, -.57, -.45, -.3, -.13, 0.03, 0.18, 0.34, 0.47, 0.57, 0.63, 0.5] },
};
// </leg tables>
const TK = ['yH', 'yF', 'fl', 'nk', 'hd', 'yP', 'yT', 'rP', 'rT'], ev = (c, x) => { let y = c[0]; for (let k = 1; 2 * k <= c.length; k++) { const w = 2 * PI * k * x; y += c[2 * k - 1] * cos(w) + (c[2 * k] || 0) * sin(w); } return y; };
const ss = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const LEGS = ['LF', 'RF', 'LH', 'RH'], ZERO = { crouch: 0, sway: 0, on: 1 };
const MZ = { neck: 0, head: 0, tail: 0, curl: 0, wag: 0, wagW: 12, sweep: 0, bow: 0, ear: 0, limp: 0, boots: 0 };

function params(gait, mood, speed = .5, lame = 'LF') { // speed 0..1: slow..fast inside the gait
  const g = { ...ZERO, ...G[gait] }, m = { fV: 1, fS: 1, fLift: 1, fBob: 1, fScap: 1, fRoll: 1, duty: 0, crouch: 0, ...MZ, ...M[mood] }, p = { ...g }; delete p.name; delete p.off;
  const v0 = speed < .5 ? mix(g.v[0], g.v[1], speed * 2) : mix(g.v[1], g.v[2], speed * 2 - 1), r = g.v[1] ? v0 / g.v[1] : 1;
  p.v = v0 * m.fV; p.S = g.S * Math.pow(r, .42) * m.fS; const dd = m.duty - (r - 1) * .32 * g.dF; p.dF = clamp(g.dF + dd, .16, .82); p.dH = clamp(g.dH + dd, .16, .82);
  for (const L of LEGS) p['o' + L] = g.off[L]; const run = gait === 'canter' || gait === 'gallop', fb = run ? clamp(m.fBob, .6, 1.12) : m.fBob, fr = run ? 1 : m.fRoll, F = { yH: fb, yF: fb, fl: run ? clamp(m.fBob, .75, 1.1) : 1, nk: clamp(m.fBob, .5, 1.2), hd: clamp(m.fBob, .5, 1.2), rP: fr, rT: fr };
  for (const k of TK) { const c = (TR[gait] || {})[k] || [0]; p[k] = Array.from({ length: 9 }, (_, i) => (c[i] || 0) * (i ? F[k] || 1 : 1)); }
  p.lift = m.fLift * Math.pow(r, .3); p.scap = m.fScap; for (const L of LEGS) { const q = LT[gait] || {}; p['t' + L] = (q[L] || q['L' + L[1]] || new Array(94).fill(0)).slice(); } p.crouch += m.crouch; for (const k in MZ) p[k] = m[k]; if (gait === 'stand') { p.crouch = Math.max(0, m.crouch); p.v = 0; }
  if (run) { p.neck = p.neck * .55 + 9; p.tail = p.tail * .6 + 10; } p.freq = p.v / p.S; for (const L of LEGS) p['k' + L] = m.limp && L === lame ? 1 : 0; return p;
}
function blend(a, b, t) { const o = {}; for (const k in b) if (Array.isArray(b[k])) o[k] = b[k].map((x, i) => mix(a[k] ? a[k][i] : x, x, t)); else if (typeof b[k] === 'number') { const x = a[k] ?? b[k]; let d = b[k] - x; if (/^o[LR]/.test(k)) d -= Math.round(d); o[k] = x + d * t; } return o; }

// ---------------------------------------------------------------- skeleton
class Dog {
  constructor(rig) {
    this.rig = rig; this.ix = {}; rig.forEach((b, i) => this.ix[b.n] = i); const n = rig.length; this.n = n; this.H = rig.map(b => b.h); this.par = rig.map(b => b.p); this.o = rig.map((b, i) => b.p < 0 ? b.h : sub(b.h, rig[b.p].h));
    this.q = Array.from({ length: n }, () => [0, 0, 0, 1]); this.W = Array.from({ length: n }, () => [0, 0, 0, 1]); this.P = rig.map(b => b.h.slice()); this.ear = { L: [0, 0], R: [0, 0], y: 0, vy: 0 }; this.hang = { r: [0, 0, 0], v: [0, 0, 0], x: null, u: null, a: [0, 0, 0] };
    const I = this.ix, h = k => this.H[I[k]]; this.leg = {};
    for (const L of LEGS) {
      const s = L[0], f = L[1] === 'F', S = '_' + s, up = f ? 'Humerus' : 'Femur', lo = f ? 'Radius' : 'Tibia', mt = f ? 'Metacarpus' : 'Metatarsus', a = h(up + S), b = h(lo + S), c = h(mt + S), tip = rig[I[mt + S]].t, F = f ? 'F' : 'H';
      const mean = a => mul(a.reduce(add), 1 / a.length), mp = mean([1, 2].map(i => h(`${F}D${i + 2}P1${S}`))), tc = mean([1, 2].map(i => rig[I[`${F}D${i + 2}P3${S}`]].t)), e = norm(sub(c, a)), t = dot(sub(b, a), e), m = sub(sub(b, a), mul(e, t));
      this.leg[L] = { s, f, side: s === 'L' ? 1 : -1, up: I[up + S], lo: I[lo + S], mt: I[mt + S], cp: f && I['Carpus' + S] >= 0 ? I['Carpus' + S] : -1, sc: f ? I['Scapula' + S] : -1, pat: f ? -1 : I['Patella' + S], a, b, c, mp, l1: len(sub(b, a)), l2: len(sub(c, b)), e, m: norm(m), hinge: norm(cross(e, norm(m))), du: norm(sub(b, a)), dl: norm(sub(c, b)), cm: sub(c, mp), tm: sub(tc, mp), tc,
        toes: [2, 3, 4, 5].map(i => [1, 2, 3].map(k => I[`${F}D${i}P${k}${S}`])), tips: [2, 3, 4, 5].map(i => rig[I[`${F}D${i}P3${S}`]].t), out: {} };
    }
    this.spine = ['L7', 'L6', 'L5', 'L4', 'L3', 'L2', 'L1', 'T13', 'T12', 'T11', 'T10', 'T9', 'T8', 'T7', 'T6', 'T5', 'T4', 'T3', 'T2', 'T1'].map(k => I[k]); this.wS = [.17, .13, .11, .10, .10, .09, .08, .06, .05, .04, .03, .02, .01, .01, 0, 0, 0, 0, 0, 0]; this.wY = this.spine.map((_, i) => i < 14 ? 1 / 14 : 0);
    this.neck = ['C7', 'C6', 'C5', 'C4', 'C3', 'C2', 'C1'].map(k => I[k]); this.wN = [.30, .15, .12, .10, .09, .10, .14]; this.tail = Array.from({ length: 20 }, (_, i) => I['Cd' + (i + 1)]); { const w = this.tail.map((_, j) => .02 + .13 * Math.exp(-j / 3.2) + .022 * j / 19), n = w.reduce((a, b) => a + b, 0); this.wT = w.map(x => x / n); }
    this.hip = mul(add(h('Femur_L'), h('Femur_R')), .5); this.wit = h('T4'); this.angles = {}; this.pose(params('stand', 'relaxed'), 0, 0, 0);
  }
  // a value that may not jump: at most k per second. When the picture stands still, it is there at once
  calmly(L, n, x, k, dt) { const S = this.eased = this.eased || {}, i = L + n; return S[i] = dt > 0 && dt < .1 && S[i] !== undefined ? clamp(x, S[i] - k * dt, S[i] + k * dt) : x; }
  fk(i, slide) { const p = this.par[i]; if (p < 0) return; this.W[i] = qm(this.W[p], this.q[i]); this.P[i] = add(this.P[p], rot(this.W[p], slide ? add(this.o[i], slide) : this.o[i])); }
  setW(i, w, slide) { this.q[i] = qm(conj(this.W[this.par[i]]), w); this.fk(i, slide); }

  // The wag is counted on from picture to picture. Time x speed would make the tail race when the speed of the wag changes.
  wagAt(t, w) { const d = t - this.wagT; this.wag = d >= 0 && d < .25 ? this.wag + d * w : t * w; this.wagT = t; return this.wag; }

  // The scrotum hangs free: a mass on soft skin. The acceleration of the pelvis moves it, its weight and the skin bring it back (about 3 swings per second).
  swing(i, pel, dt) {
    const S = this.hang, W = this.W, P = this.P, h = this.H[i], b = sub(this.rig[i].t, h), L = len(b), iw = conj(W[pel]), x = add(P[pel], rot(W[pel], sub(this.rig[i].t, this.H[pel])));
    const G = 9.81, g = rot(iw, [0, -G, 0]); const down = norm(g), hold = .5 + .35 * clamp((1 + down[1]) * 1.5, 0, 1), c = rot(slerp([0, 0, 0, 1], between([0, -1, 0], down), hold), b); // turned pelvis: it hangs down, not along with the body. The skin holds it back a little
    if (dt > 0 && dt < .1) {
      S.on = 1; if (S.x) { const u = mul(sub(x, S.x), 1 / dt); if (S.u) { const a = mul(sub(u, S.u), 1 / dt), k = 1 - Math.exp(-dt * 90); S.a = S.a.map((q, j) => q + (clamp(a[j], -45, 45) - q) * k); } S.u = u; }
      const al = rot(iw, S.a), n = Math.max(1, Math.ceil(dt * 400)), e = dt / n, K = [430, 1500, 380], C = [9, 22, 9], R = [.009, .006, .016]; // side, up, forward: stiffness (1/s2), damping (1/s), and the way (m) after which the skin gets tight
      for (let s = 0; s < n; s++) for (let j = 0; j < 3; j++) { S.v[j] += (-K[j] * S.r[j] * (1 + (S.r[j] / R[j]) ** 2) - C[j] * S.v[j] - al[j]) * e; S.r[j] += S.v[j] * e; }
    } else { S.u = null; if (!S.on) S.r = [0, 0, 0]; } // paused: it keeps its place
    if (dt >= 0) S.x = x; const soft = (q, m) => m * Math.tanh(q / m), r = [soft(S.r[0], .020), soft(S.r[1], .012), soft(S.r[2], .040)], o = add(P[pel], rot(W[pel], sub(h, this.H[pel]))); let to = norm(add(c, [r[0], 0, r[2]]));
    // on the floor it lies to the side where it already points
    const d = rot(W[pel], to), y = clamp((.024 - o[1] - r[1]) / L, -1, .9); if (d[1] < y) { let u = [d[0], 0, d[2]]; if (len(u) < .05) u = rot(W[pel], [0, 0, 1]); u = norm([u[0], 0, u[2]]); const k = Math.sqrt(1 - y * y); to = rot(iw, [u[0] * k, y, u[2] * k]); }
    this.setW(i, qm(W[pel], between(norm(b), to)), [0, r[1], 0]);
  }
  // path of one paw: position of the ball of the foot, pitch of the metapodium (dl) and of the toes (gm), swing of the shoulder blade (sc)
  foot(L, p, ph) {
    const g = this.leg[L], lame = p['k' + L], duty = (g.f ? p.dF : p.dH) * (1 - .38 * lame), on = p.on, Dn = p.S * duty * on, x = frac(ph - p['o' + L]), c = p['t' + L], k = Math.pow(clamp(Dn / (c[0] || 1), 0, 1.3), .7), end = clamp(p.v / 3, 0, 1), boot = 1 + .2 * p.boots, h = clamp(p.lift * (1 + .4 * lame), 0, Math.max(1, 175 / Math.max(1, ...c.slice(68, 81)))), hb = clamp(h, 0, 1.3) * boot;
    const base = mix(g.mp[2], g.a[2] + c[1] / 1000, on), o = { x: g.mp[0] * (1 - .30 * end * on), stance: x < duty, s: x / duty, u: (x - duty) / (1 - duty) }, tab = (i, n, t) => row(c, i, n, t);
    if (o.stance) { const s = o.s; o.z = base + Dn * (.5 - s); o.dl = k * tab(2, 9, s); o.gm = k * tab(24, 9, s); o.sc = k * tab(46, 9, s); o.lift = 0; }
    else { const u = o.u, m = u * u * (3 - 2 * u), sw = i => { const a = c[i], b = c[i + 12], l = mix(a, b, m); return k * l + hb * (tab(i, 13, u) - l); }; o.z = base + Dn * tab(81, 13, u); o.lift = h * tab(68, 13, u) / 1000; if (g.f) o.lift += .03 * on * Math.min(1, p.lift) * ss(u / .28) * (1 - ss((u - .4) / .3)) * (1 - ss(o.lift / .08)); /* the toes hang down here: they need room */ o.dl = sw(11); o.gm = sw(33); o.sc = k * tab(55, 13, u);
      if (p.boots) { const w = sin(PI * u); o.x += g.side * .022 * w * p.boots * sin(u * 34) * w; } }
    { const m = g.f ? 25 : 42, k = o.stance ? 1 : 1 - ss(o.u / .25), e = o.dl - o.gm - m; if (e > 0) o.gm += k * (e - 9 * Math.tanh(e / 9)); } // when the heel comes up, the foot rolls over the toes: they bend only so far
    o.dl *= D2R; o.gm *= D2R; o.sc *= D2R * p.scap; { const r = rot(qx(o.gm), g.tm); o.y = g.tc[1] + o.lift - r[1]; o.z += g.tm[2] - r[2]; } o.zn = Dn > .02 ? clamp((o.z - base) / (Dn / 2), -1.2, 1.2) : 0; o.duty = duty; o.base = base; return o;
  }
  pose(p, ph, t, dt) {
    const I = this.ix, { W, P, q } = this, F = {}; for (const L of LEGS) F[L] = this.foot(L, p, ph); const mid = L => p['o' + L] + (L[1] === 'F' ? p.dF : p.dH) / 2, on = p.on;
    const vs = clamp(p.v / 8, 0, 1), wag = p.wag * D2R * (1 - .6 * vs), wt = this.wagAt(t, p.wagW); // at high speed the tail is a balance, so it wags less
    // ---- trunk: height at the withers and at the croup, bending of the spine
    let yF = -p.crouch - p.bow + ev(p.yF, ph) / 1000, yH = -p.crouch + ev(p.yH, ph) / 1000, lameF = 0; const lf = (mid('LF')), lh = (mid('LH'));
    for (const L of LEGS) if (p['k' + L]) { const c = wave(ph - mid(L)) * p['k' + L] * on; if (L[1] === 'F') { yF += .016 * c; lameF += c; } else { yH += .018 * c; lameF -= .5 * c; } } const breath = .0012 * sin(t * 2.4); yF += breath * (1 - on);
    const th = ev(p.fl, ph) * D2R, yawP = ev(p.yP, ph) * D2R + wag * .045 * sin(wt + .7), yawT = ev(p.yT, ph) * D2R - wag * .018 * sin(wt + .7), rP = ev(p.rP, ph) * D2R, rT = ev(p.rT, ph) * D2R, swayX = p.sway * wave(ph - lh);
    let tilt = 0; q[0] = [0, 0, 0, 1]; W[0] = q[0]; P[0] = [0, 0, 0]; const pel = I.Pelvis;
    for (let k = 0; k < 3; k++) { // two heights fix the slope of the trunk
      W[pel] = qm(qy(yawP), qm(qx(tilt - th * .62), qz(rP))); q[pel] = W[pel]; P[pel] = this.H[pel].slice();
      this.spine.forEach((i, j) => { q[i] = qm(qx(th * this.wS[j]), qm(qy((yawT - yawP) * this.wY[j]), qz((rT - rP) * this.wY[j]))); this.fk(i); });
      const hp = add(P[pel], rot(W[pel], sub(this.hip, this.H[pel]))), w = P[I.T4], want = (this.wit[1] + yF) - (this.hip[1] + yH), err = want - (w[1] - hp[1]); if (k < 2) tilt -= err / (w[2] - hp[2]); else this.shift = [swayX - (hp[0] + w[0]) / 2, this.hip[1] + yH - hp[1], (this.hip[2] + this.wit[2] - hp[2] - w[2]) / 2];
    }
    P[pel] = add(P[pel], this.shift); for (const i of this.spine) this.fk(i);
    // ---- neck and head
    const tau = tilt + th * .38, nb = ev(p.nk, ph) * D2R - lameF * 9 * D2R, sweep = p.sweep * D2R * sin(t * 1.7), look = (1 - on) * (sin(t * .55) * .22 + sin(t * .23 + 1) * .16), N = p.neck * D2R + nb - tau * mix(.8, 1, on);
    this.neck.forEach((i, j) => { q[i] = qm(qx(N * this.wN[j]), qy((sweep + look * .6 - yawT) * this.wN[j])); this.fk(i); });
    this.setW(I.Head, qm(qy(sweep * 1.6 + look), qm(qx((p.head + ev(p.hd, ph)) * D2R - lameF * 3 * D2R + Math.min(1, p.sweep / 9) * 2.5 * D2R * sin(t * 7)), qz(sin(t * .7) * .03 * (1 - on) + rT * .3)))); q[I.Jaw] = qx(D2R * (.6 + .6 * sin(t * 9) * clamp(p.v / 5, 0, 1))); this.fk(I.Jaw);
    // ---- tail: carriage by mood, wave runs from root to tip
    // The muscles at the root of the tail do most of the wag. The tip follows late, like a whip.
    this.tail.forEach((i, j) => {
      const r = j / 19, up = (p.tail + 26 * vs) * D2R * (j < 6 ? .13 : .22 / 14) + p.curl * D2R / 14 * (j > 5);
      const sw = wag * this.wT[j] * sin(wt - 2.5 * Math.pow(r, 1.2)) + 2.2 * on * D2R * sin(2 * PI * (ph - lh) - j * .30) * (.5 + .7 * r);
      q[i] = qm(qx(up + .5 * D2R * on * sin(4 * PI * ph - j * .4) - wag * .012 * Math.abs(sin(wt - 2.5 * r))), qy(sw)); this.fk(i);
    });
    // ---- legs
    this.reach = 0;
    for (const L of LEGS) {
      const g = this.leg[L], f = F[L]; let a, tw;
      if (g.f) { // the shoulder blade glides on the rib cage: there is no collar-bone joint
        const ps = -f.sc * on, T4 = I.T4, load = f.stance ? sin(PI * f.s) : 0, sl = [0, (.007 * load - .004) * on, 0]; this.setW(g.sc, qm(W[T4], qx(ps)), sl); a = add(P[g.sc], rot(W[g.sc], sub(g.a, this.H[g.sc]))); tw = W[T4]; f.scap = ps;
      } else { a = add(P[pel], rot(W[pel], sub(g.a, this.H[pel]))); tw = W[pel]; }
      const side = rot(tw, [1, 0, 0]), yaw = qy(Math.atan2(-side[2], side[0]) * .35), mp = [f.x, f.y, f.z], max = (g.l1 + g.l2) * .985; let dl = f.dl, c, d, best = 1e9, bd = dl;
      const at = x => add(mp, rot(qm(yaw, qx(x)), g.cm)); c = at(dl); d = len(sub(c, a));
      // In a step he does not pull a stretched leg behind him: when the paw has left the ground, the leg folds at once
      const step = !f.stance && f.duty < 1, calm = this.calmly(L, 'step', f.duty < 1 ? 1 : 0, 8, dt), air = step ? calm * ss(f.u / .14) * (1 - ss((f.u - .6) / .3)) : 0; if (step) { const k = max * .87, m = max * .965, over = d - k, w = air; if (over > 0 && w > 0) { const r = mul(sub(a, c), w * (over - (m - k) * Math.tanh(over / (m - k))) / d); mp[0] += r[0]; mp[1] += r[1]; mp[2] += r[2]; c = add(c, r); d = len(sub(c, a)); } }
      if (step && g.f) { const lo = Math.sqrt(g.l1 ** 2 + g.l2 ** 2 - 2 * g.l1 * g.l2 * cos(60 * D2R)), e = lo - d; if (e > 0) { const r = mul(sub(c, a), (e - .02 * Math.tanh(e / .02)) / d); if (mp[1] + r[1] > .045) { mp[0] += r[0]; mp[1] += r[1]; mp[2] += r[2]; c = add(c, r); d = len(sub(c, a)); } } } // the elbow does not close more than a real one
      if (d > max) { for (let k = 1; k <= 40; k++) { let done = 0; for (const s of [1, -1]) { const x = f.dl + s * k * .022, e = len(sub(at(x), a)); if (e < best) { best = e; bd = x; } if (e <= max && !done) { bd = x; done = 1; best = e; } } if (done) break; } dl = mix(bd, f.dl, air); c = at(dl); d = len(sub(c, a)); if (d > max && (!f.stance || f.s > .8)) { /* a fully stretched leg takes the paw off the ground */ const r = mul(sub(a, c), (d - max) / d); mp[0] += r[0]; mp[1] += r[1]; mp[2] += r[2]; c = add(c, r); d = max; } this.reach = Math.max(this.reach, d - max); }
      const e1 = norm(sub(c, a)), dd = Math.min(d, (g.l1 + g.l2) * .9995), qa = qm(between(rot(tw, g.e), e1), tw), m1 = bendTo(rot(qa, g.m), e1, rot(yaw, g.m), g.f, f.pole || 0), tt = (g.l1 ** 2 - g.l2 ** 2 + dd * dd) / (2 * dd), hh = Math.sqrt(Math.max(0, g.l1 ** 2 - tt * tt)), b = add(a, add(mul(e1, tt), mul(m1, hh))), h1 = norm(cross(e1, m1));
      const h0 = g.hinge; this.setW(g.up, frame(g.du, h0, norm(sub(b, a)), h1)); P[g.up] = a; this.setW(g.lo, frame(g.dl, h0, norm(sub(c, b)), h1)); P[g.lo] = b; 
      // carpus and hock: in the air they do not fold more than those of a real dog. A dog who sits or lies has folded hocks, and he keeps them folded in a small step
      if (!f.stance) { const lim = (g.f ? 86 - 14 * clamp((p.v - 2.5) / 5, 0, 1) : 76) * D2R, up = norm(sub(b, c)), ang = x => Math.acos(clamp(dot(up, norm(rot(qm(yaw, qx(x)), mul(g.cm, -1)))), -1, 1)), open = g.f ? -1 : 1; let be = ang(dl); if (be < lim) { let s = ang(dl + .02) > be ? 1 : -1; if (s !== open && be < .7) { s = open; be = -be; } /* folded past the leg: it opens to the same side as before */ dl += s * (lim - 9 * D2R * Math.tanh((lim - be) / (24 * D2R)) - be) * (g.f || !f.pole ? 1 : 1 - f.pole * (1 - clamp((f.lift - .025) / .03, 0, 1))); const q = sub(c, rot(qm(yaw, qx(dl)), g.cm)); mp[0] = q[0]; mp[1] = q[1]; mp[2] = q[2]; } }
      const wm = qm(yaw, qx(dl)); this.setW(g.mt, wm); P[g.mt] = c;
      if (g.cp >= 0) { const u = W[g.lo], k = u[0] * wm[0] + u[1] * wm[1] + u[2] * wm[2] + u[3] * wm[3] < 0 ? -1 : 1, h = u.map((x, i) => x * k + wm[i]), n = Math.hypot(...h); this.setW(g.cp, h.map(x => x / n)); P[g.cp] = c; } // the first row of the wrist turns half as far
      if (g.pat >= 0) { const rel = Math.acos(clamp(dot(norm(sub(b, a)), norm(sub(c, b))), -1, 1)) - Math.acos(clamp(dot(g.du, g.dl), -1, 1)), o = sub(this.H[g.pat], g.b), r = rot(qx(rel * .5), o); q[g.pat] = qx(rel * .5); this.fk(g.pat, sub(r, o)); }
      // toes: in the air they hang loose, nearly in line with the foot. They come forward before the paw lands
      const hang = this.calmly(L, 'hang', f.stance ? 0 : (1 - (f.pole || 0)) * (step ? ss(f.u / .3) * (1 - ss((f.u - .55) / .4)) * ss(f.lift / .03) : ss(f.lift / .12)), 22, dt); let gm = f.gm; if (!f.stance) {
        const R = Math.hypot(g.tm[1], g.tm[2]), t0 = Math.atan2(-g.tm[1], g.tm[2]); gm = Math.max(mix(f.gm, Math.max(f.gm, dl + (g.f ? 40 : 26) * D2R), hang), dl - mix(61, g.f ? 28 : 47, calm) * D2R);
        const q = (mp[1] - g.tc[1]) / R, most = (q < 1 ? Math.asin(clamp(q, -1, 1)) : PI / 2 + (q - 1) * 5) - t0 - .1; if (gm > most) gm = Math.max(most, Math.min(gm, f.gm)); } f.tc = (gm - dl) / D2R; // they do not touch the ground
      const fan = this.calmly(L, 'fan', f.stance ? 3.5 * mix(.7, sin(PI * clamp(f.s, 0, 1)), on) : -1.6 * sin(PI * f.u) * on, 60, dt) * D2R; // the toes spread under weight and close in the air
      g.toes.forEach((T, i) => T.forEach((b_, k) => this.setW(b_, qm(yaw, qm(qy(g.side * [-1, -.35, .35, 1][i] * fan), qx(gm + (f.stance ? 0 : k * .10 * sin(PI * f.u) * clamp(f.lift / .04, 0, 1))))))));
      f.mp = mp; f.dl2 = dl; f.a = a; f.b = b; f.c = c; const an = (x, y, z) => Math.acos(clamp(dot(norm(sub(x, y)), norm(sub(z, y))), -1, 1)) / D2R; f.up = an(g.f ? P[g.sc] : add(a, rot(W[pel], [0, .05, .10])), a, b); f.midA = an(a, b, c); f.low = an(b, c, mp);
    }
    // ---- ears swing like small pendulums
    const hy = P[I.Head][1], E = this.ear; if (dt > 0 && dt < .1) { const vy = (hy - E.y) / dt, ay = clamp((vy - E.vy) / dt, -40, 40); E.vy = vy; const back = clamp(p.v / 9, 0, 1) * .55 + p.ear * D2R; for (const s of 'LR') { const e = E[s]; e[1] += (-(e[0] - back) * 260 - e[1] * 13 - ay * 3.2) * dt; e[0] = clamp(e[0] + e[1] * dt, -.35, 1.0); } } E.y = hy;
    // ears hang down: the root is fixed on the head, the middle and the tip follow gravity more and more
    const hq = W[I.Head], fz = rot(hq, [0, 0, 1]), level = qy(Math.atan2(fz[0], Math.max(.05, fz[2])));
    for (const s of 'LR') { const sg = s === 'L' ? 1 : -1, e = E[s][0]; [[.58, -.05, .10], [.90, -.05, .50], [1.0, .00, .80]].forEach(([g, r, sw], k) => this.setW(I[`Ear${k + 1}_${s}`], qm(slerp(hq, level, g), qm(qz(sg * (r + e * sw)), qx(e * sw * .7))))); }
    if (I.Scrotum !== undefined) this.swing(I.Scrotum, pel, dt);
    this.F = F; return F;
  }
}
root.Gait = { G, M, LEGS, params, blend, Dog, frac, curve };
})(typeof window !== 'undefined' ? window : globalThis);
