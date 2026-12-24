# How he was made

This page is for people who want to change him or build the model again.

## Files

| Path | Content |
|---|---|
| `viewer/` | The interactive page. `gait.js` is the motion engine, `move.js` changes smoothly between gaits, `acts.js` has the actions (sit, lie, bow, sit up, jump, look at you), `skin.js` corrects the skin, `app.js` is the page, `data.js` is the model |
| `viewer/ear/` | The listening mode: microphone, models, legend, his words, the phone |
| `relay/` | The small program that hands numbers from a phone to a big screen (Go) |
| `test/` | Tests of the motion, the beat, the living diagram and the container image |
| `model/ear/` | Makes the model files of the listening mode |
| `flake.nix`, `modules/` | The Neo plugin: options, container image with nginx, assistant skill and dashboard |
| `model/src/` | The shape of the body, head, bones and rig, as code for Baku |
| `model/shape/` | Fits legs, paws, thickness and the places of the spots to his photos, and builds the ears |
| `model/motion/` | Turns recorded dog motion into the tables of `viewer/gait.js` and `viewer/acts.js` |
| `model/soft/` | Simulates the soft tissue and learns the skin corrections |
| `model/coat/` | Moves the spots and the face from the photos to the skin, computes the skin weights, and writes `viewer/data.js` |
| `model/build/sego.blend` | The dog for Blender: armature (124 bones), coat, skeleton, and one action for each gait (60 frames per second). It uses only the bone weights (four bones for each point): the learned skin correction and the actions (sit, lie, bow, sit up, jump, look at you) are only in the page. Not in git |
| `model/build/sego.glb` | The same dog for other programs. It has the rig and the coat, but no actions. Not in git |
| `reference/` | Photos of the real dog. Not in git |

## Change a gait

The gaits are in the tables `G` (gaits) and `M` (moods) at the top of `viewer/gait.js`. Change a number and load the page again. `wag` and `wagW` set how far and how fast the tail wags.

## Build the model again

You need [Baku](https://github.com/anomalyco/baku) (`ba`), Python 3 with numpy, scipy and opencv, and the photos in `model/coat/ref/`. Run this in `model/`:

```sh
./ba.sh 10_body.js '{"voxel":0.002}'                  # body without the head
./ba.sh 12_head.js '{"voxel":0.001}'                  # head, on a finer grid
./ba.sh 13_join.js                                     # both together, with ears, eyes and claws
./ba.sh 30_mesh.js '{"save":"build/skin.blend","tris":160000}'   # fewer triangles, UV map
./ba.sh 31_claws.js
python3 coat/uvfix.py                                  # repairs tiny pieces of the UV map
for k in 0 1 2 3; do ./ba.sh 20_bones.js "{\"of\":4,\"shard\":$k}"; done   # skeleton
./ba.sh 21_pack.js '{"of":4,"save":"build/bones.blend"}'
python3 shape/shape.py take && python3 shape/shape.py  # fits legs, paws and thickness to his photos
python3 shape/ear.py                                   # ears: round base, turned back edge
python3 coat/weights.py                                # which bone moves which skin
python3 shape/spots.py                                 # shifts the spots to the places that the photos show
python3 coat/face_masks.py                             # cuts him out of the six face photos
python3 coat/coat.py coat/ref coat/ref build 4096      # spots and face
soft/again.sh                                          # the skin: poses, simulation, weights, corrections, data.js and data-bytes
./ba.sh 40_rig.js "{\"save\":\"build/sego.blend\",\"root\":\"$PWD\"}"
./ba.sh 41_render.js '{"glb":"build/sego.glb","shots":[["blend_walk","Walk",8,false,null]]}'
./ba.sh -- session.shutdown
```

`soft/again.sh` writes the exact size of `viewer/data.js` in `data-bytes` in `viewer/index.html` (the loading bar uses it). If you run only `coat/pack.py`, do this by hand. `CORES=4 PY=python3 NODE=node` set the number of cores and the programs.

- After a change of the shape or of the bones: `soft/again.sh`.
- After a change of the motion: `soft/again.sh near`. It keeps the old simulations and adds the new poses that are far from all of them.
- After a change of the learning only: `soft/again.sh learn`.

`python3 coat/coat.py coat/ref coat/ref build 4096 face` paints only the head and the ears again. It is much faster. With `ears` in place of `face` it paints only the ears.

`build/rig.json` holds the bone positions for the Python steps. Make it again only if you change `src/rig.js`, `src/joints.js` or the ears in `src/head_shape.js`.

## How the skin moves

The page first moves each skin point with the bones near it. This alone makes the skin fold and lose volume at the shoulder, the elbow, the flank and the thigh. So the page adds a correction, which depends on the angles of the joints:

1. `soft/build.py` fills his body with small cells (8 mm). Each region has its own stiffness. The bones are fixed inside.
2. `soft/solve.py` finds the balance of the soft tissue for one pose. The volume of each cell stays nearly the same. Where a leg folds, its two halves press against each other. In the actions nothing goes through the floor.
3. `soft/run.py` does this for many poses from all gaits, styles and actions, from changes of the tempo of music (`soft/tempo.cjs`), and from the listening mode (`soft/loud.cjs`), where the loudness moves his head between low and high.
4. `soft/paw.py` does the same for the lower legs with the paws, with cells of 3 mm. The core of the big pad goes with the toes, not with the foot. So the pads stay flat on the ground while the leg turns over them.
5. `soft/skins.py` puts both together, lets the skin slide a little over the muscles, and irons sharp crumples, also at the throat behind the jaw.
6. `soft/reweight.py` finds for each skin point the eight bones and weights that follow these skins best and change slowly over the skin (with four bones the skin broke at the neck and at the chest). `soft/fit.py` learns what is left: how the skin moves when a joint turns. On 18 poses of the gaits that it did not learn from, the middle error is 0.43 mm. On 24 such moments of the actions it is 0.64 mm, and on 24 moments of the listening mode 0.70 mm
7. `viewer/skin.js` adds the learned correction on the graphics card, for every picture.

The scrotum has its own bone (`Scrotum`). `gait.js` calculates its swing as a soft pendulum. The first row of the wrist bones (`Carpus`) turns half as far as the foot, so the wrist bends round.

## How the photos were used

His pose and the camera were calculated for 13 body photos (`soft/photos.py` reads the result). From these come the leg joints (`shape/joints.py`), the outline and the paws (`shape/thick.json`, made by `soft/outline.py`), and the places of the spots (`shape/spots.json`, made by `soft/judge.py` and `shape/spots.py save`).

`soft/judge.py` tests a skin fairly: it leaves out one photo, takes the place of each spot from the other photos, and measures the difference. Middle difference (rms) on left-out photos: 8.1 mm with the bones only, 8.0 mm with the finished skin (median 5.8 and 5.4 mm). Without the contact between thigh and calf it is 7.7 mm, but then the thigh swells through the lower leg in the sit. The difference comes from one spot that lies on this line of contact. The stiffness of the tissue makes almost no difference in this test, so its values are a choice and not a measurement.

## Where the motion comes from

`motion/` turns the recorded motion of a real dog into the tables in `viewer/gait.js`. Unpack the motion capture of [AI4Animation](https://github.com/sebastianstarke/AI4Animation) (SIGGRAPH 2018) to `build/motion/bvh/`, then run `ext.py`, `tab.py`, `dump.cjs`, `fit.py <gait>` for each gait, and `put.py`. The recording is not in this repo.

The actions in `viewer/acts.js` come from the same recording:

- `acts.py <bvh folder>` prints how far the hips, the withers, the back and the feet are on the way at 13 moments, for each way from one pose to another (table `WAY`).
- `jump.py <bvh folder>` prints one jump: push, flight and landing. Only the flight is still in use.
- `leap.cjs` makes the table `JUMP`. The flight is recorded. The loading and the push are not: they follow the physics. The weight goes back over the hind legs, they fold and push him off, and in the air his centre of mass follows a parabola. `mass.cjs` has the masses of the body parts. They are usual values for dogs, not measured on Sego.
- "Sit up" (`sit>up` and `up>sit`) is not recorded. It moves like a mass that is thrown up over the hind feet and falls back.
- "Look at me" (`LOOK`) is not recorded. The page gives the place of the camera in `dog.eye`. His face turns at most 110 degrees to each side (45 in a fast gait), 42 up and 34 down. The chest, seven neck joints and the head share the turn. If you are behind him, he stops at his limit and keeps his side. It lies on top of the pose or the gait, so he does not stop walking.
- The end poses (table `POSE`) are fitted to his size, so that the rump, the belly, the elbows and the heels touch the floor. A style such as "Sniffing" fades out while he goes into a pose. The two are not added.

`node test/acts.cjs` measures each action from each gait and in each style: how far a paw slides, and how deep it goes into the floor. `node test/poses.cjs` measures the same for each way from one pose to another. `node test/force.cjs` checks if a real dog could do the jump: the force from the ground, the parabola and the joints of the hind legs. `node test/up.cjs` checks the same for "Sit up". `node test/look.cjs` checks the limits of the neck, and that his head does not flip when the camera passes behind him. `node test/mind.mjs` measures the same while people, music, noises and commands change at random. `node test/legs.cjs steady|change|music|jumps [k/n]` measures if legs go into each other and if joints leave the range of a real dog.

## How the face was made

The same points of his face (eye corners, spots, nostrils, lips) were marked in six photos. From these marks a solver calculated the place of each camera and the 3D position of each point. `coat/face_cams.json` holds the result. The head in `src/head_shape.js` is shaped to these points and to the outline of his head in each photo. Then `coat/face.py` takes the real fur, nose and lips from the photos back to the skin, and removes the light of the photo.

## Limits

- All sizes come from photos, for a shoulder height of 60 cm. That height is an estimate.
- The height of the elbow comes mostly from the usual proportions of a dog. The photos show the hock clearly, but not the elbow.
- Left and right have the same shape. The spots are different on each side, as on the real dog.
- The spots under the collar and the harness, on the middle of the belly, and on the inner side of some legs are partly a guess.
- The skeleton has the usual proportions of a dog, fitted inside his outline. It is not a scan. The skull is simplified, and some very small bones are missing.
- The gaits come from the recorded motion of another dog, scaled to his size. They are not recorded from him.
