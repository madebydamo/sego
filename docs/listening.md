# The listening mode

![Sego walks on the beat and the legend shows what he hears](listening.jpg)

"Start listening" turns Sego into a living diagram. The browser measures the sound of the microphone, and he shows it with his body. The page needs `https` (or `localhost`) for this. When you open `viewer/index.html` as a file, the listening box does not appear.

| What the microphone hears | What he does |
|---|---|
| How many people talked in the last 60 s | Gait and speed: 0 stand, 1 walk, 2 amble, 3 trot, 4 canter, 5 or more gallop |
| How much talk there is | He lifts his ears, and he goes faster in his gait |
| Loudness | Head: low when it is quiet, high when it is loud |
| Laughter, lively voices, bright music | Tail |
| How the people talk (a guess) | Style of the walk: as usual → relaxed, cheerful or laughing → happy, strong and loud → proud, slow and soft → tired, whispering → sneaky. Styles mix, so there are no hard steps. A style stays for at least 5 s. A laugh makes him happy at once |
| Music | His steps land on the beat, and he nods. The energy of the music chooses the gait. Then the number of people only makes him faster |
| A sudden loud noise | He jumps (not when music plays) |
| 15 s of silence, 45 s of silence | He sits, then he lies down |
| One of his own words | The action that you chose for this word |

Keys: L hides the legend, F is full screen, Escape stops.

**Head or ears.** In the legend, click the word "head" in the row "Loudness". Then loudness moves his ears, and he holds his head up when somebody talks. Click it again to go back. The browser keeps this choice.

**His words.** Give a name, choose an action, and say the word four times. The page then says how well this word separates from the others. You can record a word again, change its action, delete it, and save or load the library as a file. The samples stay in the browser.

**A phone as the microphone (hidden).** This is for a television. On a screen that is at least 900 pixels wide, type `phone`, or click the title five times. Scan the QR code with a phone and turn the microphone on there. The phone does the whole analysis and sends about 17 small messages with numbers per second (2 kB/s). It never sends sound. The code works for one phone, and for 15 minutes if no phone comes. Words for this case are recorded on the phone.

## Where the sound goes

Nowhere. The sound stays in the memory of the browser for at most 12 seconds. Models and program files come from this server, and they load only after a click.

The phone link needs one small program on the server: `relay/` (Go). It runs in the same container as nginx and listens on the socket file `/tmp/link.sock`. nginx sends the path `/link` (WebSocket) to it. There is no new port, no new container, no setting and no stored data. Its limits: 100 screens, 8 connections and 30 new connections per minute from one address, 600 bytes per message, 40 messages per second. Only the page itself can use it, not other sites.

## Files

`viewer/ear/`: `ui.js` buttons and legend, `ear.js` microphone, `tap.js` sound thread, `worker.js` models, `level.js` loudness, `beat.js` tempo and beat, `tune.js` key of the music, `people.js` counting and how the people talk, `sounds.js` kinds of sound, `words.js` own words, `mind.js` from numbers to movement, `pair.js`, `qr.js`, `link.js`, `phone.html` and `phone.js` the phone. `model/ear/` makes the model files.

## What was measured

All tests used files, not a microphone in a room. A real room has echo and other noise, so expect somewhat worse results.

| Part | Result |
|---|---|
| Tempo, made music, 60 to 180 BPM | Found in 36 of 36 (some as half or double tempo). With talk as loud as the music: 36 of 36 |
| Tempo, 30 real pieces | See the next table |
| Steps on the beat, made music | A paw lands within 50 ms of each beat, after 7 to 11 s. This does not include the delay of microphone and screen |
| Number of people | See the table below |
| Sudden noise (he jumps) | In 2.8 hours of talk: 1.4 wrong jumps per hour. In a quiet room he jumped at 19 of 24 noises (knocking, clapping, breaking glass, a bark, a cough, a sneeze). During talk he misses most bangs. The rule was set with these same recordings |
| Own words | See the next table |
| Speed | 45 pictures per second with listening and 51 without, on a busy computer. The models use about a fifth of one processor core, and his words a little more |

**Tempo of real music.** 30 pieces by Kevin MacLeod (CC BY) from 21 kinds of music, with a known BPM. We tuned with other pieces. Half, double and triple tempo count as right. The noise of the microphone is at -66 dBFS. "Room" is a small loudspeaker with a strong echo.

| Sound | Tempo right, before | Tempo right, now | Tempo jumps in 35 s, before | now |
|---|---|---|---|---|
| Loud, -20 dBFS | 67 % | 80 % | 19 | 1 |
| Quiet, -60 dBFS | 77 % | 90 % | 19 | 2 |
| As quiet as the noise, -65 dBFS | 57 % | 87 % | 25 | 4 |
| Room, -45 dBFS | 70 % | 80 % | 15 | 3 |
| Room, -65 dBFS | 57 % | 83 % | 25 | 3 |
| Room, talk as loud as the music | 47 % | 73 % | 38 | 5 |
| Room, talk 5 dB louder | 23 % | 67 % | 48 | 7 |
| Room, talk 10 dB louder | 20 % | 53 % | 62 | 9 |
| Room, talk 15 dB louder | 7 % | 40 % | 65 | 12 |

He moves to the music only when the sound model hears music and the beat is sure. In the same pieces (40 s each), he moved at the right tempo for 81 % of the time in the room at -45 dBFS (before: 76 %), 65 % at -60 dBFS (51 %), 46 % with talk 5 dB louder (7 %) and 24 % with talk 10 dB louder (0 %). He starts about 9 s after loud music starts, and 11 to 16 s after quiet music. He never danced to 36 recordings of talk or to 22 of machines, rain and keys. He danced to 1 of 5 hand saws and for a moment to 1 of 15 ticks, steps and claps. The limits were set with these same recordings of talk and noise.

**Own words.** 22 people (Speech Commands data set) whose voices we did not use for tuning. Each person recorded three samples of a word and then said it again. "Two words" are two single words of the same person, joined. The limits were fixed before this test. The talk came from the same recordings as in the tuning, but from other parts of them.

| How loud is other talk? | One word | Two words |
|---|---|---|
| Quiet room | 99 % | 100 % |
| 20 dB below the voice | 73 % | 91 % |
| 15 dB below | 44 % | 69 % |
| 10 dB below | 19 % | 40 % |
| 5 dB below | 12 % | 11 % |

In one hour of talk without the word, he reacted wrongly 1.1 times (one word) and 0.6 times (two words), for each word in his library. When the same person said another single word, he took it for a word of the library in 14 to 15 % of the cases. The slider "How easily he reacts" changes this balance.

So: **in a quiet room it works well. When many people talk, he misses most words.** Say the word close to the microphone, or use a phone as the microphone.

**Number of people.** He counts the people who talked for 2 s or more in the last 60 s. A new person counts after about 3 to 8 s of talk. After about 12 s of silence the number goes to 0. While somebody talks or laughs it is never 0 (after the first 3 s). The recordings for this test were not used for tuning, but we set two limits again after a first look at them. "Real" are 24 pieces of 3 minutes: meetings recorded with one microphone in the room (AMI), and videos and television (VoxConverse), half of them with added echo and noise and a low level. "Made" are 36 talks with 1 to 6 people from LibriSpeech, most with real room echo and noise.

| | Exact | Within one | Mean error |
|---|---|---|---|
| Real, before | 49 % | 88 % | 0.2 too few |
| Real, now | 59 % | 93 % | 0.1 too many |
| Made, before | 50 % | 93 % | 0.1 too many |
| Made, now | 63 % | 95 % | 0.2 too many |

The true number is here who talked in the last 60 s. The version before remembered only 30 s. Measured against its own 30 s it had 57 % and 93 % on the real recordings, so there the gain is mostly the longer memory. Real recordings, by the true number: 1 person is exact in 84 %, 2 in 56 %, 3 in 62 %, 4 in 27 %. **So take the number as "about".** With 4 people it is within one in 82 %.

**How the people talk.** He compares 12 values of the last 8 s (height, loudness and sharpness of the voices, syllables per second, pauses, and what the sound model thinks of laughter, shouting and whispering) with what is usual in this room in the last 3 minutes. So the style shows a change, and "relaxed" means "as usual here". If all people talk in one way all the time, this way becomes the usual one. Only whispering stays whispering. Share of the time in each style, for recordings that we did not use for tuning (Expresso: usual talk, then 45 s of another kind, 2 people, some of them also in other tuning recordings; RAVDESS: other actors than in the tuning). Close microphone, and in brackets far away with echo and noise:

| Kind of talk | relaxed | happy | proud | tired | sneaky |
|---|---|---|---|---|---|
| Usual talk | 78 (63) | 6 (30) | 14 (1) | 3 (6) | 0 (0) |
| Calm | 54 (60) | 1 (0) | 1 (0) | 42 (40) | 3 (0) |
| Loud, to a big room | 10 (9) | 11 (80) | 79 (10) | 1 (2) | 0 (0) |
| Arguing | 22 (7) | 13 (76) | 65 (13) | 0 (4) | 0 (0) |
| Sleepy | 56 (16) | 0 (0) | 0 (0) | 44 (84) | 0 (0) |
| Sad | 53 (51) | 0 (0) | 0 (0) | 47 (49) | 0 (0) |
| Whispering | 13 (100) | 0 (0) | 0 (0) | 0 (0) | 87 (0) |
| Happy | 64 (52) | 28 (46) | 7 (0) | 2 (2) | 0 (0) |
| Talk with a laughing voice | 41 (49) | 48 (51) | 0 (0) | 11 (0) | 0 (0) |
| Actors: angry | 10 (7) | 7 (78) | 83 (9) | 0 (7) | 0 (0) |
| Actors: happy | 16 (41) | 14 (39) | 70 (20) | 0 (0) | 0 (0) |
| Real meetings (AMI) | 63 | 17 | 1 | 13 | 7 |

So: he hears well if the voices have more or less energy than usual, and he hears a whisper near the microphone. **He often cannot tell joy from anger**, and he misses a whisper that is far away. The page calls it a guess. The style changes about 3 times per minute. Before this change he was relaxed in 95 to 100 % of the time in all these cases (fast talk: 49 %, the rest happy). In the Expresso recordings a whisper is as loud as talk, so we made it 12 dB quieter.

**Laughter.** The sound model alone hears a loud laugh near the microphone, but it misses most others. So a small layer (`laugh.bin`) reads its inner values. A laugh makes him happy at once, and he stays happy for about 9 s after it. The laugh must be at least 1 s long, with no other laugh in the 8 s before. The recordings and most voices were not used for the training. After a first look at them we made him react a little more easily.

| Laugh | Happy after 1.5 s | Happy after 2.5 s | Before, after 2.5 s |
|---|---|---|---|
| Near and clear (ESC-50, 5 laughs) | 100 % | 100 % | 0 % |
| Near, loud and quiet, a third of them over talk (VocalSound, 26) | 46 % | 54 % | 8 % |
| Far, with echo and noise (VocalSound, 69) | 35 % | 49 % | 1 % |
| Far, with echo and noise (ESC-50, 7) | 14 % | 29 % | 0 % |
| Real meetings, one microphone in the room (AMI, 30) | 43 % | 57 % | 3 % |

If he hears a laugh, he is usually happy 0.8 to 1.5 s after its start. Wrong laughs in one hour: 4 when people read aloud (1.5 hours), 2 in usual and calm talk (30 minutes, so 1 case), and 24 in meetings (2.7 hours, but some of these can be real laughs that nobody marked). About 1 of 11 coughs, cries, claps and animal sounds counts as a laugh. **So a clear laugh near the microphone works. He misses about half of the soft and far laughs.** Talk with a laughing or happy voice makes him happy more often than before, but not each time.

Not measured: shouting and clapping in a real room.

`node test/people.mjs` and `node test/mood.mjs` test the counting and the moods with made voices, without recordings. `node test/beat.mjs` repeats the beat test. To run it in parts at the same time, give `0/3`, `1/3` and `2/3`. `db=-60` makes the sound quiet and adds the noise of a microphone. `go test ./...` in `relay/` tests the link and its limits.

## Models and licences

| File | What it is | Licence |
|---|---|---|
| `sounds.onnx` 8.1 MB | [YAMNet](https://github.com/tensorflow/models/tree/master/research/audioset/yamnet), Google | Apache 2.0 |
| `segmentation.onnx` 3.0 MB | [segmentation-3.0](https://huggingface.co/pyannote/segmentation-3.0), pyannote, CNRS | MIT |
| `voice.onnx` 14.4 MB | [CAM++ zh-en](https://modelscope.cn/models/iic/speech_campplus_sv_zh_en_16k-common_advanced), 3D-Speaker, Alibaba | Apache 2.0 |
| `laugh.bin` 33 kB | Small layer after `sounds.onnx`, trained for this page (`model/ear/laugh.py`) with VocalSound (CC BY-SA 4.0), the AMI meetings and LibriSpeech (CC BY 4.0), ESC-50 and Expresso (CC BY-NC) | as the page, not for commercial use |
| `words.onnx` 4.6 MB | Encoder of the keyword model [zipformer zh-en 3M](https://github.com/k2-fsa/sherpa-onnx/releases/tag/kws-models), k2-fsa | Apache 2.0 |
| `words.bin`, `words.json` | Small layer, trained for this page (`model/ear/words.py`) with LibriSpeech and the Multilingual Spoken Words Corpus (CC BY 4.0), ESC-50 (CC BY-NC) and music by Kevin MacLeod (CC BY) | as the page, not for commercial use |
| `ort/` 14.9 MB | [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.31.1, Microsoft | MIT |

The full texts are in `viewer/ear/models/LICENSES.txt`. The link program uses [coder/websocket](https://github.com/coder/websocket) (ISC). With compression, a visitor downloads about 34 MB, once.
