// Pictures from the finished Blender file, and a GLB copy for other programs.
const arm = D.objects.get('Sego'), sk = D.objects.get('Skeleton'), out = [];
const show = (act, frame, bones) => { const a = D.actions.get(act); arm.animation_data.action = a; arm.animation_data.action_slot = a.slots.get(0); sk.hide_render = !bones; for (const n of ['Skin', 'Ears', 'Claws', 'Eyes']) D.objects.get(n).hide_render = bones; C.scene.frame_set(frame); };
C.scene.view_settings.view_transform = 'AgX'; for (const [n, act, f, b, v] of params.shots) { show(act, f, b); out.push((await ba.render.frame({ path: `build/${n}.png`, width: 1200, height: 900, engine: params.engine || 'BLENDER_EEVEE', samples: params.samples || 48, attach: 'none', ...(v ? { view: v } : {}) })).path); }
show('Walk', 8, false); let glb = null; if (params.glb) { glb = await ba.export.glb({ path: params.glb, objects: ['Sego', 'Skin', 'Ears', 'Claws', 'Eyes', 'Skeleton'], apply_modifiers: false }); }
return { out, glb };
