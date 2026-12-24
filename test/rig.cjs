// loads the motion engine and the bones without a browser
const fs = require('fs'), path = require('path'), V = process.env.SEGO_VIEWER ? process.env.SEGO_VIEWER.replace(/\/?$/, '/') : path.join(__dirname, '../viewer/');
for (const f of ['gait.js', 'move.js', 'acts.js']) if (fs.existsSync(V + f)) require(V + f);
const js = fs.readFileSync(V + 'data.js', 'utf8'), rig = JSON.parse(js.slice(js.indexOf('"rig":') + 6, js.indexOf(',"parts"'))), Gait = globalThis.Gait, { LEGS } = Gait;
const rot = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
// the two middle toe tips of one paw: place, and height above the ground
function paw(d, L) { const l = d.leg[L]; let y = 9, x = 0, z = 0; [1, 2].forEach(i => { const b = l.toes[i][2], h = rig[b].h, r = rot(d.W[b], l.tips[i].map((q, j) => q - h[j])); x += (d.P[b][0] + r[0]) / 2; z += (d.P[b][2] + r[2]) / 2; y = Math.min(y, d.P[b][1] + r[1] - l.tips[i][1]); }); return [x, y, z]; }
const LEGB = rig.map((b, i) => /^(Scap|Hum|Rad|Metac|Fem|Tib|Metat|[HF]D)/.test(b.n) ? i : -1).filter(i => i >= 0), CORE = rig.map((b, i) => /^(Pelvis|L\d|T\d|C\d|Head)/.test(b.n) ? i : -1).filter(i => i >= 0);
// Follows the dog picture by picture. slide: how far a paw moves over the ground while it is on it (mm). low, high: height of a paw that carries weight (mm).
// step: longest way of a joint in one picture, without the way of the last picture (mm): a jump shows here, a fast but even movement does not. turn: the same for the rotation of a bone (degrees).
class Watch {
  constructor(d) { this.d = d; this.m = { slide: 0, low: 0, high: 0, step: 0, turn: 0, air: 0 }; this.at = {}; this.a = this.b = null; this.air = 0; this.where = {}; }
  put(k, v, w) { if (v > this.m[k]) { this.m[k] = v; this.where[k] = w; } }
  see(dist, dt, tag) {
    const d = this.d, now = d.P.map(p => p.slice()), W = d.W.map(q => q.slice()); let ground = 0;
    for (const L of LEGS) { const [x, y, z] = paw(d, L), f = d.F[L], at = this.at[L]; this.m.low = Math.min(this.m.low, y * 1000); if (!isFinite(x + y + z)) throw new Error('NaN ' + tag); if (f.stance) { ground++; this.put('high', y * 1000, L + tag); } if (f.stance && y < .004) { if (!at) this.at[L] = [x, z + dist]; else this.put('slide', 1000 * Math.hypot(x - at[0], z + dist - at[1]), L + tag); } else this.at[L] = null; }
    this.air = ground ? 0 : this.air + dt; this.put('air', this.air, tag);
    if (this.b) { for (const i of [...LEGB, ...CORE]) { const s = [0, 1, 2].map(j => now[i][j] - 2 * this.a[i][j] + this.b[i][j]); this.put('step', 1000 * Math.hypot(...s), rig[i].n + tag); const an = (p, q) => 2 * Math.acos(Math.min(1, Math.abs(p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3]))) * 180 / Math.PI; this.put('turn', Math.abs(an(W[i], this.wa[i]) - this.wt[i]), rig[i].n + tag); } }
    if (this.a) this.wt = W.map((q, i) => 2 * Math.acos(Math.min(1, Math.abs(q[0] * this.wa[i][0] + q[1] * this.wa[i][1] + q[2] * this.wa[i][2] + q[3] * this.wa[i][3]))) * 180 / Math.PI); this.b = this.a; this.a = now; this.wa = W;
  }
}
module.exports = { Gait, rig, LEGS, paw, Watch, rot, V };
