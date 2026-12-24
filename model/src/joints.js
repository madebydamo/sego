// One set of landmarks drives bones, skin and rig. [x lateral, f forward, z up], metres. Left side.
// Scale: 0.60 m at the withers. Taken from three standing photos.
export const HEAD = { o: [0, .318, .652], pitch: 18 * Math.PI / 180 };
export const hd = (x, a, b) => { const c = Math.cos(HEAD.pitch), s = Math.sin(HEAD.pitch); return [x, HEAD.o[1] + a * c + b * s, HEAD.o[2] - a * s + b * c]; };
export const C7 = [[.306, .636], [.290, .611], [.272, .583], [.256, .557], [.240, .533], [.224, .511], [.207, .494]];
export const T13 = [[.189, .482], [.170, .487], [.151, .493], [.132, .499], [.113, .505], [.094, .511], [.075, .516], [.056, .521], [.037, .525], [.018, .529], [-.001, .533], [-.021, .536], [-.042, .539]];
export const L7 = [[-.064, .541], [-.087, .543], [-.111, .544], [-.135, .543], [-.159, .541], [-.182, .538], [-.204, .534]];
export const SAC = [[-.224, .529], [-.243, .525], [-.262, .520]];
export const TAIL = [[-.278, .517], [-.312, .505], [-.348, .480], [-.386, .448], [-.427, .421], [-.472, .403], [-.517, .396], [-.560, .398], [-.602, .409], [-.640, .427]];
export const NCAUD = 20;
export const J = {
  scapTop: [.036, .150, .564], shoulder: [.078, .243, .437], elbow: [.074, .128, .318], carpus: [.069, .139, .116],
  hip: [.045, -.243, .500], stifle: [.066, -.188, .328], hock: [.063, -.292, .172],
  iliac: [.050, -.150, .572], ischium: [.042, -.305, .497], pubis: [.004, -.262, .463],
};
// toes: lateral offset, forward offset of the toe, length factor. Order II, III, IV, V from inside to outside.
const toe = [[-.0225, -.010, .90], [-.0085, 0, 1], [.0085, 0, 1], [.0225, -.010, .90]];
const digit = (cx, f0) => toe.map(([dx, df, k]) => ({
  mp: [cx + dx * .72, f0 + df * .5, .037], pip: [cx + dx, f0 + df + .026 * k, .0385], dip: [cx + dx * 1.06, f0 + df + .042 * k, .0165], tip: [cx + dx * 1.06, f0 + df + .058 * k, .0095],
}));
export const FORE = digit(.068, .151), HIND = digit(.065, -.261);
export const STERN = [[.262, .408], [.226, .374], [.190, .357], [.155, .349], [.120, .347], [.085, .349], [.050, .361], [.018, .381]];
