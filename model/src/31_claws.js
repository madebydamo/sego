// Plain buffers of the claws, for the web viewer.
const m = bulk.mesh_read({ object: 'Claws' }); fs.write_bytes('build/c_pos.f32', m.positions); fs.write_bytes('build/c_fv.i32', m.face_vertices); fs.write_bytes('build/c_fs.i32', m.face_sizes); return { v: m.positions.length / 3, objs: [...D.objects].map(o => o.name) };
