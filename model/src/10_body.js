// Step 1 of the skin: the body without the head. Step 2 is 12_head.js (finer grid), step 3 is 13_join.js.
import { fuse, apply } from './geo.js'; import { bodyCore, bodyDetail, bodyCut } from './skin_shape.js'; import { VIEWS, clay } from './preview.js';
const t0 = Date.now(), v = params.voxel || .002, k = .003 / v;
for (const n of ['Cube', 'Skin', 'SkinCut', 'SkinDetail', 'Ears', 'Eyes', 'Claws']) { const o = D.objects.get(n); if (o) D.objects.remove(o); }
const cut = await bodyCut().upload('SkinCut'), det = await bodyDetail().upload('SkinDetail');
for (const o of [cut, det]) { o.hide_render = true; o.hide_viewport = true; }
const ob = await bodyCore().upload('Skin'); const t1 = Date.now(), n = q => Math.max(1, Math.round(q * k * k));
fuse(ob, { voxel: v, layers: [{ fillet: n(params.f1 ?? 14), mean: 2, curv: n(params.c1 ?? 6) }, { object: det, fillet: n(params.f2 ?? 4), curv: n(params.c2 ?? 1) }], cut, curv: n(params.c3 ?? 1) });
apply(ob); ob.data.shade_smooth(); ob.data.materials.clear(); ob.data.materials.append(clay());
const t2 = Date.now(); let sheet = null;
if (params.sheet) sheet = (await ba.render.contact_sheet({ path: params.sheet, preset: 'workbench', views: (params.views || ['left', 'front', 'back', 'q', 'head', 'headq']).map(q => VIEWS[q]), tile_width: params.w || 720, tile_height: params.h || 600 })).path;
if (params.save) await ba.session.save({ path: params.save });
if (params.dump !== false) { const m = bulk.mesh_read({ object: 'Skin' }); fs.write_bytes('build/b_pos.f32', m.positions); fs.write_bytes('build/b_fv.i32', m.face_vertices); fs.write_bytes('build/b_fs.i32', m.face_sizes); }
return { verts: ob.data.vertices.length, build_ms: t1 - t0, fuse_ms: t2 - t1, sheet };
