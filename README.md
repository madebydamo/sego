# Sego in 3D

**A Dalmatian who walks in your browser, and who can listen to the room.**

![Sego walks, trots and gallops, then he looks at you](docs/sego.webp)

Sego is a 3D model of a real dog, with his real spots, a skeleton with 223 named parts, and skin that moves like skin. He walks on a plain web page. The page loads nothing from other servers.

## What he can do

- **Seven gaits:** stand, walk, amble, pace, trot, canter, gallop. He changes smoothly from one to the next.
- **Eight styles:** relaxed, proud, sneaky, sniffing, tired, happy, limping, and new boots.
- **Eight actions:** sit, lie down, stand, play bow, sit up, jump, look at me, walk on.
- **Three views:** his coat, an X-ray, and only his bones. Tap a bone to read its name.
- **Slow motion:** stop the time, go step by step, and see which paw is on the ground.

![Sit, sit up, jump, X-ray, bones and sniffing](docs/moves.jpg)

## He listens

Press "Start listening". Then Sego becomes a living diagram of the sound around him:

| He hears | He shows it with |
|---|---|
| How many people talk | His gait: one person is a walk, five or more are a gallop |
| How loud it is | His head: low when it is quiet, high when it is loud |
| How the people talk | His style: happy, proud, tired or sneaky |
| Music | His steps, which land on the beat |
| Laughter | His tail and his mood |
| A sudden noise | A jump |
| Silence | He sits, then he lies down |
| A word that you taught him | The action that you chose |

![Sego walks on the beat of the music. A legend shows what he hears](docs/listening.jpg)

**The sound never leaves your device.** Small models in the browser do all the work. A phone can be the microphone for a television, and it sends only numbers. It is a guess and not a measuring instrument: [docs/listening.md](docs/listening.md) says how often he is right.

## Try it

```sh
git clone https://github.com/madebydamo/sego
cd sego
python3 -m http.server 8000 --directory viewer
```

Open `http://localhost:8000`. If you do not need the listening mode, open `viewer/index.html` as a file. The phone link needs the small program in `relay/`, so it works only with the full installation.

Keys: space stops him, the arrow keys go step by step, `B` shows the bones, and `1` to `7` change the gait.

## Install it on Neo

This repository is also a plugin for a [Neo](https://github.com/madebydamo/neo) homeserver. Add it in the web UI (Settings → System → Plugins) or in `settings.toml`:

```toml
[core.plugins.sego]
url = "github:madebydamo/sego"

[services.sego]
enabled = true
```

Then update and activate Neo. The page opens at `https://sego.<your domain>`. Everybody who can reach your server can see him without a login, because the page has no private data. If you want a login, set `services.sego.auth.enabled = true`.

## How it works

- **Motion.** The gaits come from the recorded motion of a real dog. One small engine without other libraries (`viewer/gait.js`, `move.js`, `acts.js`) mixes them, keeps the paws on the ground and calculates the jump with real physics.
- **Skin.** A simulation of the soft tissue ran for hundreds of poses. The page learned from it how the skin moves at each joint, and adds this on the graphics card.
- **Coat.** The place of each spot was measured in photos and moved to the 3D body.
- **Ears.** Four small neural networks and a beat tracker run in a worker of the browser.

| Path | Content |
|---|---|
| `viewer/` | The page. `viewer/ear/` is the listening mode |
| `model/` | Everything that builds the dog: shape, coat, motion and skin |
| `relay/` | The small program that hands numbers from a phone to a big screen (Go) |
| `flake.nix`, `modules/` | The Neo plugin |
| `test/` | Tests of the motion, the beat, the listening mode and the container image |

More: [the listening mode and its measurements](docs/listening.md) · [how he was made, and how to change him](docs/model.md)

The photos are not in this repository. So you can change and run everything, but you cannot build the coat again.

## Licence and credit

This project is as free as possible:

- **Our own work is free for every use** ([0BSD](LICENSE)): the code, the 3D model, the coat, the bones, the pictures and the texts. You may use, change and sell it, and you do not have to name us.
- **A few parts are not for commercial use:** the motion data, the skin corrections that were learned from it, and two small sound models. Other people made the data for them, and they allow only this.

So you must not use the page as a whole commercially, and you must keep the credit below. If you take out or replace these few parts, the rest is free for every use. [LICENSE](LICENSE) has the exact list.

**Credit for the motion data.** The motion tables in `viewer/gait.js` (`TR` and `LT`) and in `viewer/acts.js` (`WAY` without "Sit up", and the flight in `JUMP`) come from the dog motion capture of He Zhang, Sebastian Starke, Taku Komura and Jun Saito, [Mode-Adaptive Neural Networks for Quadruped Motion Control](https://doi.org/10.1145/3197517.3201366), ACM Transactions on Graphics 37(4), 2018 ([AI4Animation](https://github.com/sebastianstarke/AI4Animation)). Licence: [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). We averaged the recording to one stride for each gait, took single clips for the actions, and fitted all of it to his size.

**Programs and models of other people.** The page uses [three.js](https://threejs.org) (MIT). The listening mode uses YAMNet, pyannote segmentation, CAM++, zipformer and ONNX Runtime Web. The list is in [docs/listening.md](docs/listening.md#models-and-licences), and the full texts are in [LICENSES.txt](viewer/ear/models/LICENSES.txt).
