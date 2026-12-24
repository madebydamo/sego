// The listening work outside of the picture thread. Two copies run: "beat" (tempo and key of music, no model) and "models" (people, sounds, own words).
// Input: pieces of 20 ms from tap.js. Output: small messages with numbers. The sound stays in this file, at most 12 s of it, and is overwritten all the time.
import { Tape, RATE, clamp } from './dsp.js';
const say = (kind, m) => postMessage({ kind, ...m });
let feed = () => {};
onmessage = async e => {
  const d = e.data; if (d.kind === 'start') { try { feed = await (d.role === 'beat' ? beat() : models(d)); d.port.onmessage = m => feed(m.data); say('ready', { role: d.role }); } catch (x) { say('error', { role: d.role, text: String(x && x.message || x) }); } } else if (tell[d.kind]) tell[d.kind](d);
};
const tell = {};

async function beat() {
  const [{ Beat }, { Tune }] = await Promise.all([import('./beat.js'), import('./tune.js')]), tape = new Tape(8192), b = new Beat(), t = new Tune(); let k = 0;
  return x => { tape.push(x); if (tape.n < 8192) return; b.step(tape.last(Beat.WIN, 160)); b.step(tape.last(Beat.WIN)); if (++k % 10 === 0) t.step(tape.last(4096)); if (k % 5 === 0) say('beat', { n: tape.n, f: b.f, x: b.x, sure: b.sure, major: t.major, high: t.high, hit: b.act }); };
}

async function models({ words, sense, base }) {
  const ort = await import(base + 'ort/ort.wasm.bundle.min.mjs'), { sounds, laughter } = await import('./sounds.js'), { People, Bands, Voice, voices, alone, level, HOP } = await import('./people.js'), { Words } = await import('./words.js');
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = { wasm: base + 'ort/ort-wasm-simd-threaded.wasm' }; ort.env.logLevel = 'error'; const M = {};
  // The first two models are enough to start. The voices follow, and the word models load only when there are words.
  const load = async (n, part) => { const r = await fetch(`${base}models/${n}.onnx`); if (!r.ok) throw new Error(`The file ${n}.onnx did not load (${r.status}).`); M[n] = await ort.InferenceSession.create(await r.arrayBuffer(), { executionProviders: ['wasm'], logSeverityLevel: 3 }); if (part) say('load', { part }); };
  await load('sounds', .6); const ha = laughter(await (await fetch(base + 'models/laugh.bin')).arrayBuffer()); await load('segmentation', 1); const later = names => names.reduce((p, n) => p.then(() => load(n)), Promise.resolve()).catch(x => say('error', { role: 'models', text: String(x && x.message || x) }));
  let asked = null; const wordsToo = () => asked = asked || later(['words']).then(async () => {
    const s = M.words, z = await (await fetch(base + 'models/words.json')).json(), w = new Int8Array(await (await fetch(base + 'models/words.bin')).arrayBuffer()), T = ort.Tensor, first = () => Object.fromEntries(s.inputMetadata.filter(m => m.name !== 'x').map(m => { const d = m.shape.map(v => typeof v === 'string' ? 1 : v), k = d.reduce((a, b) => a * b, 1); return [m.name, new T(m.type, m.type === 'int64' ? new BigInt64Array(k) : new Float32Array(k), d)]; }));
    W.net = { ...z, w, run: async (x, st) => { const o = await s.run({ x: new T('float32', x, [1, 29, 80]), ...(st || first()) }), n = {}; s.outputNames.forEach((k, i) => { if (i) n[k.replace('new_', '')] = o[k]; }); return [o[s.outputNames[0]].data, n]; } };
  }).catch(x => say('error', { role: 'models', text: String(x && x.message || x) }));
  const run = async (n, data, dims) => { const s = M[n], o = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', data, dims) }); return s.outputNames.map(k => o[k]); };
  const tape = new Tape(RATE * 12), people = new People(), bandsOf = new Bands(), voice = new Voice(), W = new Words(words, sense, say); let busy = false, next = { sound: RATE, seg: RATE * 2, voice: 0 }, own = [], talk = 0, speech = 0, sure = 0, both = 0, busyPart = 0, peak = .02, last = 0;
  later(['voice']); if ((words || []).length) wordsToo(); tell.words = d => { W.set(d.words, d.sense); if (d.words.length) wordsToo(); }; tell.record = d => { W.record(d.on); if (d.on) wordsToo(); };
  // The models know sound with a usual level. A quiet microphone gets more gain, slowly.
  const loudest = []; const gain = () => clamp(.08 / peak, .5, 12), piece = (len, back = 0) => { const g = gain(), x = tape.last(len, back), y = new Float32Array(len); for (let i = 0; i < len; i++) y[i] = clamp(x[i] * g, -1, 1); return y; };
  async function work() {
    if (busy) return; busy = true; const t0 = performance.now();
    try {
      for (;;) {
        const n = tape.n, t = n / RATE;
        if (W.due(n)) { await W.step(n, tape, gain()); continue; } // own words first: a command must be quick
        if (n >= next.sound && n > 16000) {
          next.sound = n + 7680; const [s, v] = await run('sounds', piece(15600), [15600]), o = sounds(s.data, ha(v.data, s.data)); speech += (o.speech - speech) * .5; sure = Math.max(o.speech, o.laugh); voice.sound(t, o.tone); say('sounds', { t, ...o }); continue;
        }
        if (n >= next.seg) {
          next.seg = n + (busyPart > .6 ? 32000 : 16000); if (speech > .08 || talk > .02) {
            const x = new Float32Array(160000), m = Math.min(n, 160000); x.set(piece(m), 160000 - m); const [s] = await run('segmentation', x, [1, 1, 160000]); const act = voices(s.data, s.dims[1]); let a = 0, b = 0; const from = Math.floor(act.length * .4); for (let i = from; i < act.length; i++) { if (act[i]) a++; if (act[i] & (act[i] - 1)) b++; } talk = a / (act.length - from); both = a ? b / a : 0; people.segments(t, act); if (M.voice && n >= next.voice) { next.voice = n + HOP * (busyPart > .6 ? 2 : busyPart > .4 ? 1.5 : 1); const f = bandsOf.make(x); own = alone(act, f.frames).map(o => ({ t, sec: o.sec, n: o.rows.length, x: level(f.data, o.rows) })); }
          } else { talk = 0; both = 0; }
          const { lively, firm, low, hush } = voice.update(t, talk > .1 || speech > .3); say('people', { t, count: people.update(t, talk, sure), raw: people.raw, talk, both, lively, firm, low, hush, load: busyPart }); continue;
        }
        if (own.length) { const o = own.shift(), [v] = await run('voice', o.x, [1, o.n, 80]); people.voice(o.t, v.data, o.sec); continue; } // one voice at a time, so that a command does not wait
        break;
      }
    } catch (x) { say('error', { role: 'models', text: String(x && x.message || x) }); }
    last += performance.now() - t0; busy = false;
  }
  setInterval(() => { busyPart += (Math.min(1, last / 2000) - busyPart) * .5; last = 0; }, 2000);
  return x => {
    tape.push(x); let s = 0; for (const v of x) s += v * v; loudest.push(s / x.length); if (loudest.length > 500) loudest.shift(); if (tape.n % 16000 < 320) { const o = loudest.slice().sort((a, b) => a - b), q = Math.sqrt(o[Math.floor(o.length * .93)]); peak += (Math.max(q, .004) - peak) * (q > peak ? .5 : .15); }
    W.hear(4.343 * Math.log(s / x.length + 1e-9), tape.n); if (tape.n % 640 === 0 && tape.n > 1600) voice.hear(tape.last(1024), tape.n / RATE); work();
  };
}
