// Loudness from 0 (as quiet as this room gets) to 1 (as loud as it was in the last minutes), sudden noises, and silence.
import { clamp } from './dsp.js';
export class Level {
  constructor() { this.low = -60; this.top = -30; this.loud = 0; this.db = -90; this.past = new Float32Array(20).fill(-90); this.k = 0; this.wait = 0; this.quiet = 0; this.start = 0; this.hit = 0; this.mean = 0; this.most = -90; }
  // db: level of the newest 20 ms. Returns the strength of a sudden noise, or 0. Above .8 it is a bang: 15 dB louder than the talk (mean of 1 s) of the last time. A new sentence stays below .8.
  put(db, dt = .02) {
    this.db = db; if (db < -85) { this.loud *= .9; this.quiet += dt; return 0; } // no signal at all
    if (this.start < .5) { this.start += dt; this.low = this.start < .05 ? db : Math.min(this.low, db); }
    this.low += db < this.low ? (db - this.low) * .06 : .5 * dt; this.low = clamp(this.low, -85, -42); this.top = clamp(Math.max(this.top - .05 * dt, db), Math.max(-36, this.low + 26), -4);
    const x = clamp((db - this.low - 7) / (this.top - this.low - 7)); this.loud += (x - this.loud) * (x > this.loud ? .6 : .07); this.quiet = this.loud > .13 ? 0 : this.quiet + dt;
    const before = Math.max(...this.past); this.past[this.k++ % 20] = db; this.wait -= dt; if (db - before > 17 && x > .62 && this.wait <= 0 && this.k > 60) { this.wait = 1.5; this.hit = x; this.first = db; this.base = this.most; }
    else if (this.hit) { const hit = Math.max(this.hit, x), bang = Math.max(this.first, db) > this.base + 15; this.hit = 0; this.keep(db, dt); return bang ? hit : Math.min(hit, .7); } // one step later: a bang can start at the end of a step, and then this step is only a part of it
    this.keep(db, dt); return 0;
  }
  keep(db, dt) { this.mean += (10 ** (db / 10) - this.mean) * dt; this.most = Math.max(this.most - dt, 10 * Math.log10(this.mean + 1e-9)); }
}
