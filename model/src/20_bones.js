// Fuse every bone on its own, then pack them in one mesh. Vertex groups carry the rig bone, u = (part + .5) / 512.
import { fuse, apply } from './geo.js'; import { skeleton } from './bones.js'; import { VIEWS } from './preview.js';
const t0 = Date.now(), sk = skeleton(), scale = params.scale || 1, only = params.only, tmp = [];
for (const n of ['Cube', 'Bones']) { const o = D.objects.get(n); if (o) D.objects.remove(o); }
// Triangle budget per bone, so that the whole skeleton stays light enough for a web page.
const BUDGET = [[/^Skull/, 9000], [/^Pelvis/, 4200], [/^Mandible/, 1600], [/teeth/, 1500], [/^(Atlas|Axis|Cerv|Thor|Lumb)/, 1500], [/^Sacrum/, 1800], [/^Caudal/, 260], [/^Rib/, 460], [/^Costal/, 150], [/^(Scap|Hum|Fem)/, 1900], [/^(Tib|Ulna|Radius)/, 1200], [/^(Fibula|Calc|Talus)/, 460], [/^Meta/, 340], [/phalanx/, 260], [/./, 170]];
const pos = [], fv = [], fs_ = [], id = [], parts = []; let base = 0;
const push = (m, part, sg) => { const n = m.positions.length / 3; for (let i = 0; i < m.positions.length; i += 3) pos.push(m.positions[i] * sg, m.positions[i + 1], m.positions[i + 2]); let q = 0; for (const k of m.face_sizes) { for (let j = 0; j < k; j++) fv.push(base + m.face_vertices[q + (sg > 0 ? j : k - 1 - j)]); fs_.push(k); q += k; } for (let i = 0; i < n; i++) id.push(part); base += n; };
for (const [k, b] of sk.entries()) {
  if (params.of && k % params.of !== params.shard) continue;
  if (only && !new RegExp(only).test(b.id)) continue;
  const ob = await b.s.upload('tmpBone'); let cut = null; if (b.cut) { const { Soup } = await import('./geo.js'); const c = new Soup(); b.cut(c); cut = await c.upload('tmpCut'); cut.hide_render = true; }
  fuse(ob, { voxel: b.voxel * scale, layers: [{ fillet: b.fillet || 0, mean: 1 }], cut, curv: 1, adapt: params.adapt ?? .0 }); const g = ob.modifiers[0].node_group; apply(ob); D.node_groups.remove(g);
  { const quads = ob.data.polygons.length, dm = ob.modifiers.new('dec', 'DECIMATE'); dm.ratio = Math.min(1, BUDGET.find(q => q[0].test(b.id))[1] / (2 * quads)); apply(ob); }
  const m = bulk.mesh_read({ object: ob.name }); D.objects.remove(ob); if (cut) D.objects.remove(cut);
  if (!m.positions.length) throw new Error('empty bone ' + b.id);
  for (const [sd, sg] of b.mid ? [['', 1]] : [['_L', 1], ['_R', -1]]) { const limb = /^(Scapula|Humerus|Radius|Carpus|Metacarpus|Femur|Patella|Tibia|Metatarsus|[FH]D)/.test(b.bone); parts.push({ name: b.id + (sd ? sd === '_L' ? ', left' : ', right' : ''), latin: b.latin, bone: b.bone + (limb ? sd : ''), v: m.positions.length / 3 }); push(m, parts.length - 1, sg); }
}
const ob = D.objects.new('Bones', D.meshes.new('Bones')); C.scene.collection.objects.link(ob); const uv = new Float32Array(fv.length * 2); for (let i = 0; i < fv.length; i++) { uv[2 * i] = (id[fv[i]] + .5) / 512; uv[2 * i + 1] = .5; }
await bulk.mesh_upload({ object: 'Bones', positions: new Float32Array(pos), face_vertices: new Int32Array(fv), face_sizes: new Int32Array(fs_), uvs: uv }); ob.data.shade_smooth();
let mt = D.materials.get('Bone') || D.materials.new('Bone'); mt.diffuse_color = [.86, .80, .66, 1]; ob.data.materials.append(mt);
const X_ = params.of ? `_${params.shard}` : '';
if (!only) { fs.write(`build/bones_parts${X_}.json`, JSON.stringify(parts)); fs.write_bytes(`build/bones_pos${X_}.f32`, new Float32Array(pos)); fs.write_bytes(`build/bones_fv${X_}.i32`, new Int32Array(fv)); fs.write_bytes(`build/bones_fs${X_}.i32`, new Int32Array(fs_)); fs.write_bytes(`build/bones_id${X_}.i32`, new Int32Array(id)); }
const ms = Date.now() - t0; let sheet; if (params.sheet) sheet = (await ba.render.contact_sheet({ path: params.sheet, preset: 'workbench', views: (params.views || ['left', 'front', 'q', 'head', 'headq', 'paw', 'hind', 'top', 'back']).map(q => VIEWS[q]), tile_width: params.w || 900, tile_height: params.h || 760 })).path;
return { ms, parts: parts.length, verts: base, sheet };
