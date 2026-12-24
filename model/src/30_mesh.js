// Final skin: reduce the dense volume mesh, keep it symmetric, unfold it, and write plain buffers for the coat step.
import { apply } from './geo.js'; import { VIEWS } from './preview.js';
const t0 = Date.now(), ob = D.objects.get('Skin'), target = params.tris || 150000; for (const n of ['SkinCut', 'SkinDetail', 'HeadCut', 'HeadDetail', 'HeadEars', 'HeadEyes']) { const o = D.objects.get(n); if (o) D.objects.remove(o); }
// The head gets more triangles than the body: first the body is reduced (vertex group), then everything a little.
const big = ob.data.vertices.length, co = new Float32Array(big * 3); ob.data.vertices.foreach_get('co', co);
const g = ob.vertex_groups.new({ name: 'less' }), rows = Array.from({ length: 11 }, () => []);
for (let i = 0; i < big; i++) { const y = -co[3 * i + 1], z = co[3 * i + 2], a = (y - .318) * .9511 - (z - .652) * .3090, face = Math.min(1, Math.max(0, (a - .055) / .05)); rows[Math.round((1 - face * .93) * 10)].push(i); }
rows.forEach((r, k) => { for (let j = 0; j < r.length; j += 50000) g.add(r.slice(j, j + 50000), k / 10, 'REPLACE'); });
const tris = () => { let n = 0; for (const s of bulk.mesh_read({ object: 'Skin' }).face_sizes) n += s - 2; return n; }, t1 = tris();
const d = ob.modifiers.new('dec', 'DECIMATE'); d.ratio = target / t1; d.vertex_group = 'less'; d.vertex_group_factor = params.keep ?? 1e-5; d.use_symmetry = true; d.symmetry_axis = 'X'; apply(ob); ob.data.shade_smooth(); ob.vertex_groups.clear();
for (const o of D.objects) o.select_set(false); ob.hide_viewport = false; ob.select_set(true); C.view_layer.objects.active = ob;
if (!ob.data.uv_layers.length) ob.data.uv_layers.new({ name: 'UVMap' });
// The head and the body are unfolded apart, then packed together: the head gets more texture pixels per centimetre.
{ const q = bulk.mesh_read({ object: 'Skin' }), n = q.face_sizes.length, isHead = new Uint8Array(n), L = ob.data.uv_layers.active.data, uv = new Float32Array(L.length * 2), start = new Int32Array(n + 1), P = i => [q.positions[3 * i], q.positions[3 * i + 1], q.positions[3 * i + 2]];
  for (let i = 0; i < n; i++) { start[i + 1] = start[i] + q.face_sizes[i]; let a = 0; for (let k = start[i]; k < start[i + 1]; k++) { const p = P(q.face_vertices[k]); a += ((-p[1] - .318) * .9511 - (p[2] - .652) * .3090) / q.face_sizes[i]; } isHead[i] = a > .045 ? 1 : 0; }
  const project = (flag) => { ob.data.polygons.foreach_set('select', Array.from(isHead, x => x === flag)); ob.data.update(); bpy.ops.object.mode_set({ mode: 'EDIT' }); bpy.ops.uv.smart_project({ angle_limit: params.angle || 1.25, island_margin: .002, area_weight: .6, correct_aspect: true, scale_to_bounds: false }); bpy.ops.object.mode_set({ mode: 'OBJECT' }); };
  bpy.ops.object.mode_set({ mode: 'EDIT' }); bpy.ops.mesh.select_mode({ type: 'FACE' }); bpy.ops.mesh.select_all({ action: 'DESELECT' }); bpy.ops.object.mode_set({ mode: 'OBJECT' }); project(0); project(1);
  ob.data.uv_layers.active.data.foreach_get('uv', uv); const A3 = [0, 0], A2 = [0, 0];
  for (let i = 0; i < n; i++) for (let k = start[i] + 1; k < start[i + 1] - 1; k++) { const [a, b, c] = [start[i], k, k + 1].map(j => P(q.face_vertices[j])), u = [0, 1, 2].map(j => b[j] - a[j]), v = [0, 1, 2].map(j => c[j] - a[j]); A3[isHead[i]] += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]); const [x, y, z] = [start[i], k, k + 1].map(j => [uv[2 * j], uv[2 * j + 1]]); A2[isHead[i]] += Math.abs((y[0] - x[0]) * (z[1] - x[1]) - (z[0] - x[0]) * (y[1] - x[1])); }
  const f = [Math.sqrt(A3[0] / A2[0]), Math.sqrt(A3[1] / A2[1]) * (params.face || 1.9)]; for (let i = 0; i < n; i++) for (let k = start[i]; k < start[i + 1]; k++) { uv[2 * k] = uv[2 * k] * f[isHead[i]] + 3 * isHead[i]; uv[2 * k + 1] *= f[isHead[i]]; } ob.data.uv_layers.active.data.foreach_set('uv', uv); ob.data.update();
  bpy.ops.object.mode_set({ mode: 'EDIT' }); bpy.ops.mesh.select_all({ action: 'SELECT' }); bpy.ops.uv.select_all({ action: 'SELECT' }); bpy.ops.uv.pack_islands({ rotate: true, scale: true, margin_method: 'FRACTION', margin: .0016, shape_method: 'CONVEX' }); bpy.ops.object.mode_set({ mode: 'OBJECT' }); }
const m = bulk.mesh_read({ object: 'Skin' }); const keys = Object.keys(m);
fs.write_bytes('build/m_pos.f32', m.positions); fs.write_bytes('build/m_fv.i32', m.face_vertices); fs.write_bytes('build/m_fs.i32', m.face_sizes);
const uv = new Float32Array(ob.data.uv_layers.active.data.length * 2); ob.data.uv_layers.active.data.foreach_get('uv', uv); fs.write_bytes('build/m_uv.f32', uv);
const e = bulk.mesh_read({ object: 'Ears' }); fs.write_bytes('build/e_pos.f32', e.positions); fs.write_bytes('build/e_fv.i32', e.face_vertices); fs.write_bytes('build/e_fs.i32', e.face_sizes);
const nf = m.face_sizes.length; let inHead = 0; { let o = 0; for (let i = 0; i < nf; i++) { const p = m.face_vertices[o]; o += m.face_sizes[i]; if ((-m.positions[3 * p + 1] - .318) * .9511 - (m.positions[3 * p + 2] - .652) * .3090 > .055) inHead++; } }
if (params.save) await ba.session.save({ path: params.save });
return { inHead, ms: Date.now() - t0, keys, verts: ob.data.vertices.length, faces: ob.data.polygons.length, loops: uv.length / 2 };
