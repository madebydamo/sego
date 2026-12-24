// Geometry helpers. Dog space: x = lateral (dog's left is +), f = forward, z = up. Metres.
// Blender space: X = x, Y = -f, Z = z.
import bpy from 'bpy';
const D = bpy.data, C = bpy.context;

export class Soup {
  constructor() { this.p = []; this.fv = []; this.fs = []; }
  v(x, f, z) { this.p.push(x, -f, z); return this.p.length / 3 - 1; }
  face(...i) { this.fv.push(...i); this.fs.push(i.length); }
  // rings: [{c:[x,f,z], u:[x,f,z], v:[x,f,z], ru, vp, vm, n, taper}]
  loft(rings, seg = 28) {
    const idx = [];
    for (const r of rings) {
      const row = [], n = r.n || 2, tp = r.taper || 0, keel = r.keel || 0; // keel narrows only the lower half; nt = squareness of the upper half
      for (let k = 0; k < seg; k++) {
        const t = 2 * Math.PI * k / seg, c = Math.cos(t), s = Math.sin(t);
        const e = 2 / (s > 0 && r.nt ? r.nt : n), a = Math.sign(c) * Math.pow(Math.abs(c), e), b = Math.sign(s) * Math.pow(Math.abs(s), e);
        const w = a * r.ru * (1 + tp * b + keel * Math.min(b, 0)), h = b * (b > 0 ? r.vp : r.vm) - (r.curl || 0) * a * a;
        row.push(this.v(r.c[0] + r.u[0] * w + r.v[0] * h, r.c[1] + r.u[1] * w + r.v[1] * h, r.c[2] + r.u[2] * w + r.v[2] * h));
      }
      idx.push(row);
    }
    for (let i = 0; i + 1 < idx.length; i++) for (let k = 0; k < seg; k++) {
      const q = (k + 1) % seg; this.face(idx[i][k], idx[i][q], idx[i + 1][q], idx[i + 1][k]);
    }
    const a = rings[0], z = rings[rings.length - 1];
    const c0 = this.v(...a.c), c1 = this.v(...z.c), L = idx.length - 1;
    for (let k = 0; k < seg; k++) { const q = (k + 1) % seg; this.face(c0, idx[0][q], idx[0][k]); this.face(c1, idx[L][k], idx[L][q]); }
  }
  // ellipsoid with axes A,B,C (unit vectors) and radii r
  ell(c, r, A = [1, 0, 0], B = [0, 1, 0], Cc = [0, 0, 1], seg = 20, rows = 12) {
    const top = this.v(c[0] + Cc[0] * r[2], c[1] + Cc[1] * r[2], c[2] + Cc[2] * r[2]);
    const bot = this.v(c[0] - Cc[0] * r[2], c[1] - Cc[1] * r[2], c[2] - Cc[2] * r[2]);
    const g = [];
    for (let i = 1; i < rows; i++) {
      const ph = Math.PI * i / rows, sp = Math.sin(ph), cp = Math.cos(ph), row = [];
      for (let k = 0; k < seg; k++) {
        const t = 2 * Math.PI * k / seg, a = r[0] * sp * Math.cos(t), b = r[1] * sp * Math.sin(t), d = r[2] * cp;
        row.push(this.v(c[0] + A[0] * a + B[0] * b + Cc[0] * d, c[1] + A[1] * a + B[1] * b + Cc[1] * d, c[2] + A[2] * a + B[2] * b + Cc[2] * d));
      }
      g.push(row);
    }
    for (let k = 0; k < seg; k++) {
      const q = (k + 1) % seg; this.face(top, g[0][k], g[0][q]); this.face(bot, g[g.length - 1][q], g[g.length - 1][k]);
      for (let i = 0; i + 1 < g.length; i++) this.face(g[i][k], g[i + 1][k], g[i + 1][q], g[i][q]);
    }
  }
  // ellipsoid along the segment a->b, with radius rw across (lateral) and rd (the third axis)
  spindle(a, b, rw, rd, ext = 0) {
    const d = sub(b, a), L = len(d), ax = mul(d, 1 / L), c = mul(add(a, b), .5);
    let s = cross(ax, [1, 0, 0]); if (len(s) < .05) s = cross(ax, [0, 1, 0]); s = norm(s);
    const w = norm(cross(s, ax)); this.ell(c, [rw, rd, L / 2 + ext], w, s, ax);
  }
  // round tube through points with radii (number or [lateral, depth])
  tube(pts, rad, seg = 16, sub_ = 4, up = [1, 0, 0], n = 2) {
    const P = resample(pts, sub_), R = resample(rad.map(r => Array.isArray(r) ? r : [r, r]), sub_), rings = [];
    for (let i = 0; i < P.length; i++) {
      const t = norm(sub(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)]));
      let v = norm(cross(t, up)); const u = norm(cross(v, t));
      rings.push({ c: P[i], u, v, ru: R[i][0], vp: R[i][1], vm: R[i][1], n });
    }
    // rounded ends
    const cap = (r, dir, first) => [.35, .7, .92].map(q => { const k = Math.sqrt(1 - q * q), m = Math.min(r.ru, r.vp); return { ...r, c: add(r.c, mul(dir, q * m)), ru: r.ru * k, vp: r.vp * k, vm: r.vm * k }; });
    const d0 = norm(sub(P[0], P[1])), d1 = norm(sub(P[P.length - 1], P[P.length - 2]));
    this.loft([...cap(rings[0], d0).reverse(), ...rings, ...cap(rings[rings.length - 1], d1)], seg);
  }
  // copy everything added since `mark` to the other side
  mark() { return { p: this.p.length / 3, v: this.fv.length, s: this.fs.length }; }
  mirror(m) {
    const n = this.p.length / 3, off = n - m.p;
    for (let i = m.p; i < n; i++) this.p.push(-this.p[3 * i], this.p[3 * i + 1], this.p[3 * i + 2]);
    let q = m.v; const S = this.fs.length;
    for (let i = m.s; i < S; i++) { const k = this.fs[i], f = this.fv.slice(q, q + k).map(j => j + off).reverse(); this.fv.push(...f); this.fs.push(k); q += k; }
  }
  async upload(name, coll) {
    let ob = D.objects.get(name);
    if (!ob) { ob = D.objects.new(name, D.meshes.new(name)); (coll || C.scene.collection).objects.link(ob); }
    await bulk_upload(ob.name, this); return ob;
  }
}
async function bulk_upload(name, s) {
  await bulk.mesh_upload({ object: name, positions: new Float32Array(s.p), face_vertices: new Int32Array(s.fv), face_sizes: new Int32Array(s.fs) });
}
export const add = (a, b) => a.map((v, i) => v + b[i]), sub = (a, b) => a.map((v, i) => v - b[i]), mul = (a, k) => a.map(v => v * k);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(...a), norm = a => mul(a, 1 / (len(a) || 1));
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// monotone cubic interpolation of table rows [t, v1, v2, ...]
export function table(rows) {
  const n = rows.length, m = rows[0].length, X = rows.map(r => r[0]), sg = X[n - 1] > X[0] ? 1 : -1, T = [];
  for (let c = 1; c < m; c++) {
    const y = rows.map(r => r[c]), d = [], g = new Array(n).fill(0);
    for (let i = 0; i + 1 < n; i++) d.push((y[i + 1] - y[i]) / (X[i + 1] - X[i]));
    g[0] = d[0]; g[n - 1] = d[n - 2];
    for (let i = 1; i + 1 < n; i++) g[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
    T.push([y, g]);
  }
  return t => {
    let i = 0; while (i < n - 2 && (t - X[i + 1]) * sg > 0) i++;
    const h = X[i + 1] - X[i], u = Math.min(1, Math.max(0, (t - X[i]) / h)), u2 = u * u, u3 = u2 * u;
    return T.map(([y, g]) => (2 * u3 - 3 * u2 + 1) * y[i] + (u3 - 2 * u2 + u) * h * g[i] + (-2 * u3 + 3 * u2) * y[i + 1] + (u3 - u2) * h * g[i + 1]);
  };
}
export function resample(pts, k) {
  if (pts.length < 2) return pts; const f = table(pts.map((p, i) => [i, ...p])), o = [];
  for (let i = 0; i <= (pts.length - 1) * k; i++) o.push(f(i / k)); return o;
}

// Fuse soups of closed shells into one smooth skin with Blender's OpenVDB nodes.
// layers: [{object, fillet, mean, curv}] are united in order; `cut` is subtracted at the end.
export function fuse(ob, { voxel = .002, layers = [{}], cut = null, curv = 0, adapt = 0 } = {}) {
  const g = D.node_groups.new('fuse_' + ob.name, 'GeometryNodeTree');
  g.interface.new_socket({ name: 'Geometry', in_out: 'INPUT', socket_type: 'NodeSocketGeometry' });
  g.interface.new_socket({ name: 'Geometry', in_out: 'OUTPUT', socket_type: 'NodeSocketGeometry' });
  const N = t => g.nodes.new(t), L = (a, b) => g.links.new(a, b), gi = N('NodeGroupInput'), go = N('NodeGroupOutput');
  const sdf = o => {
    const m = N('GeometryNodeMeshToSDFGrid'); m.inputs.get('Voxel Size').default_value = voxel; m.inputs.get('Band Width').default_value = 4;
    if (!o) L(gi.outputs[0], m.inputs.get('Mesh')); else { const i = N('GeometryNodeObjectInfo'); i.inputs.get('Object').default_value = o; L(i.outputs.get('Geometry'), m.inputs.get('Mesh')); }
    return m.outputs[0];
  };
  const step = (cur, type, set) => { const n = N(type); for (const [k, v] of Object.entries(set)) n.inputs.get(k).default_value = v; L(cur, n.inputs.get('Grid')); return n.outputs[0]; };
  const bool = (a, b, op) => { const n = N('GeometryNodeSDFGridBoolean'); n.operation = op; if (op === 'DIFFERENCE') { L(a, n.inputs[0]); L(b, n.inputs[1]); } else { const m = n.inputs[n.inputs.length - 1]; L(a, m); L(b, m); } return n.outputs[0]; };
  let cur = null;
  for (const l of layers) {
    const s = sdf(l.object); cur = cur ? bool(cur, s, 'UNION') : s;
    if (l.fillet) cur = step(cur, 'GeometryNodeSDFGridFillet', { Iterations: l.fillet });
    if (l.mean) cur = step(cur, 'GeometryNodeSDFGridMean', { Width: 1, Iterations: l.mean });
    if (l.curv) cur = step(cur, 'GeometryNodeSDFGridMeanCurvature', { Iterations: l.curv });
  }
  if (cut) cur = bool(cur, sdf(cut), 'DIFFERENCE');
  if (curv) cur = step(cur, 'GeometryNodeSDFGridMeanCurvature', { Iterations: curv });
  const s2m = N('GeometryNodeGridToMesh'); s2m.inputs.get('Threshold').default_value = 0; s2m.inputs.get('Adaptivity').default_value = adapt;
  L(cur, s2m.inputs.get('Grid')); L(s2m.outputs[0], go.inputs[0]);
  const mod = ob.modifiers.new('fuse', 'NODES'); mod.node_group = g; return mod;
}
// Replace the object's mesh by its evaluated result.
export function apply(ob) {
  C.view_layer.update(); const dg = C.evaluated_depsgraph_get(), me = D.meshes.new_from_object(ob.evaluated_get(dg)), old = ob.data;
  ob.modifiers.clear(); ob.data = me; me.name = ob.name; if (old.users === 0) D.meshes.remove(old); return ob;
}
