// The 521 answers of the sound model (YAMNet), put together to a few values
import { clamp } from './dsp.js';
const top = (s, a, b = a) => { let m = 0; for (let i = a; i <= b; i++) if (s[i] > m) m = s[i]; return m; };
// name, then the class numbers from - to
const NAMED = [['Dog', 69, 75], ['Cat', 76, 80], ['Horse', 82, 84], ['Cow', 85, 87], ['Hen', 93, 96], ['Bird', 106, 116], ['Insect', 121, 126], ['Wind', 277, 277], ['Thunder', 280, 281], ['Water', 282, 291], ['Fire', 292, 293], ['Car', 300, 315], ['Siren', 316, 319], ['Motorcycle', 320, 320], ['Train', 322, 328], ['Aircraft', 329, 334], ['Engine', 337, 347], ['Door', 348, 348], ['Doorbell', 349, 350], ['Door', 351, 352], ['Knocking', 353, 354], ['Kitchen', 356, 363], ['Water', 364, 366], ['Hair dryer', 367, 367], ['Toilet', 368, 368], ['Vacuum cleaner', 371, 371], ['Keys', 373, 373], ['Keyboard', 378, 380], ['Telephone', 383, 388], ['Alarm', 382, 382], ['Alarm', 389, 394], ['Clock', 400, 402], ['Fan', 406, 407], ['Tools', 412, 419], ['Bang', 420, 427], ['Glass', 435, 437], ['Water', 438, 446], ['Footsteps', 46, 48], ['Sneezing', 44, 44], ['Coughing', 42, 43], ['Snoring', 38, 38], ['Whistling', 35, 35], ['Clapping', 58, 58], ['Applause', 61, 62], ['Crying', 19, 22], ['Laughter', 13, 18], ['Singing', 24, 32]];
// A small second layer (models/laugh.bin, trained with model/ear/laugh.py) that hears laughter, also far away and behind talk. The model alone misses most of it.
// v: the 1024 inner values of the sound model, s: its 521 answers. Result: about -4 for usual talk, above 2 for a clear laugh.
export function laughter(file) {
  const f = new Float32Array(file, 0, 2097), w = new Int8Array(file, 8388), z = new Float32Array(1024);
  return (v, s) => { for (let i = 0; i < 1024; i++) z[i] = clamp((v[i] - f[i]) * f[1024 + i], -6, 6); let o = f[2096] + .2 * (Math.log(top(s, 13, 18) + 1e-4) + 4); for (let k = 0; k < 24; k++) { let a = f[2072 + k]; for (let i = 0, n = k * 1024; i < 1024; i++) a += z[i] * w[n + i]; if (a > 0) o += a * f[2048 + k]; } return o; };
}
// ha: result of laughter()
export function sounds(s, ha = -4) {
  const L = i => Math.log(s[i] + 1e-4); let name = '', best = .22; for (const [n, a, b] of NAMED) { const v = top(s, a, b); if (v > best) { best = v; name = n; } }
  return {
    speech: Math.max(top(s, 0, 4), top(s, 12), .8 * top(s, 63, 65)), laugh: Math.max(top(s, 13, 18), clamp((ha - 1) / 2)), shout: Math.max(top(s, 6, 11), top(s, 61)), cry: top(s, 19, 22), clap: Math.max(top(s, 58), top(s, 62)), song: top(s, 24, 32), music: s[132], name,
    // for the voices (people.js): laughing, a high or childish voice, crying, shouting, whispering, laughter(). Also very small values say something.
    tone: [[13, 18], [1, 1], [19, 22], [6, 11], [12, 12]].map(([a, b]) => Math.log(top(s, a, b) + 1e-4)).concat(ha),
    // music mood: difference of the mood classes, scaled with 38 pieces of music with known labels
    lift: (L(271) + .5 * L(274) - L(276) - .5 * L(272) - 1.51) / 2.61, drive: (L(274) + L(275) - L(273) - L(272) + 1.68) / 3.95,
  };
}
// Energy 0..1 and brightness -1..1 of the music. t: { high, major } from tune.js, bpm: tempo, s: { lift, drive } from above
export const feel = (t, bpm, s) => { const h = (t.high - .275) / .147, b = (Math.log2((bpm || 118) / 105) - .162) / .459, m = (t.major - .067) / .152; return { energy: clamp(.5 + .1 * (h + b) + .13 * s.drive), bright: Math.tanh((.5 * m + .7 * b + .3 * h + 1.5 * s.lift) * .4) }; };
