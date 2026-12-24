// Step 2 of the skin: the head, on a finer grid. Its shape comes from marks in six photos (head_shape.js).
import { fuse, apply } from './geo.js'; import { headOnly, ears, eyes } from './skin_shape.js'; import { clay } from './preview.js';
const t0 = Date.now(), v = params.voxel || .001; for (const n of ['Head', 'HeadCut', 'HeadDetail', 'HeadEars', 'HeadEyes', 'Cube']) { const o = D.objects.get(n); if (o) D.objects.remove(o); }
const h = headOnly(), ob = await h.core.upload('Head'), det = await h.detail.upload('HeadDetail'), cut = await h.cut.upload('HeadCut');
fuse(ob, { voxel: .002, layers: [{ fillet: params.f0 ?? 24, mean: 2, curv: params.c0 ?? 9 }] }); apply(ob);
fuse(ob, { voxel: v, layers: [{}, { object: det, fillet: params.f ?? 26, curv: params.c ?? 9 }], cut, curv: params.c3 ?? 1 }); apply(ob); ob.data.shade_smooth();
const e = await ears().upload('HeadEars'), dump = (n, k) => { const m = bulk.mesh_read({ object: n }); fs.write_bytes(`build/${k}_pos.f32`, m.positions); fs.write_bytes(`build/${k}_fv.i32`, m.face_vertices); fs.write_bytes(`build/${k}_fs.i32`, m.face_sizes); };
await eyes().upload('HeadEyes'); dump('HeadEyes', 'hy'); dump('Head', 'h'); dump('HeadEars', 'he'); return { verts: ob.data.vertices.length, ms: Date.now() - t0 };
