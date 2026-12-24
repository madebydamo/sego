// The microphone and everything that listens to it. `ear.state` always holds the newest numbers:
// loud 0..1, quiet s, count people, talk 0..1, both 0..1 (two at once), lively, firm, low, hush 0..1 (how they talk, see people.js), laugh, shout, cry, clap, song, music 0..1, name of the sound,
// f, x, at, sure: beat (beats per second, counted beats at the time `at`), energy 0..1 and bright -1..1 of the music.
import { Level } from './level.js';
import { feel } from './sounds.js';
const BASE = new URL('./', import.meta.url).href;
export const blank = () => ({ at: 0, loud: 0, quiet: 0, count: 0, talk: 0, both: 0, lively: .3, firm: .5, low: 0, hush: 0, laugh: 0, shout: 0, cry: 0, clap: 0, song: 0, music: 0, name: '', f: 0, x: 0, sure: 0, energy: .5, bright: 0 });
export class Ear {
  constructor(tell = () => {}) { this.tell = tell; this.state = blank(); this.on = false; this.words = []; this.mood = { lift: 0, drive: 0 }; }
  async start() {
    if (this.on || this.busy) return; this.busy = true;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('This browser gives no microphone here. The page needs https.');
      const S = this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); // the browser must not change the loudness
      const C = this.ctx = new AudioContext({ latencyHint: 'interactive' }); await C.audioWorklet.addModule(BASE + 'tap.js'); this.tap = new AudioWorkletNode(C, 'tap', { numberOfOutputs: 0 }); this.level = new Level(); this.off = null; this.tap.port.onmessage = e => this.sound(e.data);
      const ports = [], parts = ['beat', 'models']; this.team = {}; const ready = parts.map(role => new Promise((ok, no) => { const w = this.team[role] = new Worker(BASE + 'worker.js', { type: 'module' }), c = new MessageChannel(); ports.push(c.port1); w.onmessage = e => { const m = e.data; if (m.kind === 'ready') ok(); else if (m.kind === 'error' && !this.on) no(new Error(m.text)); else this.hear(m); }; w.onerror = e => no(new Error(e.message || 'The listening part did not start.')); w.postMessage({ kind: 'start', role, port: c.port2, base: BASE, words: this.words, sense: this.sense }, [c.port2]); }));
      this.source = C.createMediaStreamSource(S); this.source.connect(this.tap); this.tap.port.postMessage({ ports }, ports); if (C.state !== 'running') await C.resume(); S.getAudioTracks()[0].onended = () => this.stop('The microphone stopped.');
      this.tell('live'); await Promise.all(ready); this.on = true; this.tell('ready');
    } catch (e) { this.stop(); throw e; } finally { this.busy = false; }
  }
  stop(why) { const was = this.on || this.stream; this.on = false; if (this.tap) { this.tap.port.postMessage({ stop: true }); this.tap.disconnect(); } if (this.source) this.source.disconnect(); for (const k in this.team || {}) this.team[k].terminate(); if (this.stream) for (const t of this.stream.getTracks()) { t.onended = null; t.stop(); } if (this.ctx) this.ctx.close().catch(() => {}); this.tap = this.source = this.stream = this.ctx = this.team = null; this.state = blank(); if (was) this.tell('stop', { why }); }
  // Each 20 ms, straight from the audio thread: loudness must not wait for the models.
  sound([n, db]) {
    const now = performance.now(), o = now - n / 16; this.off = this.off === null ? o : Math.min(this.off + .002, o); // when was sound number n here? The fastest message tells it best.
    const s = this.state, bang = this.level.put(db); s.loud = this.level.loud; s.quiet = this.level.quiet; if (bang) this.tell('bang', { strength: bang }); this.tell('level');
  }
  hear(m) {
    const s = this.state;
    if (m.kind === 'beat') { s.f = m.f; s.x = m.x; s.sure = m.sure; s.at = this.off + m.n / 16; this.tune = m; Object.assign(s, feel(m, m.f * 60, this.mood)); }
    else if (m.kind === 'sounds') { const a = .35; for (const k of ['laugh', 'shout', 'cry', 'clap', 'song']) s[k] += (m[k] - s[k]) * (m[k] > s[k] ? (k === 'laugh' ? 1 : .7) : .3); s.music += (m.music - s.music) * a; s.name = m.name; if (m.music > .3) for (const k of ['lift', 'drive']) this.mood[k] += (m[k] - this.mood[k]) * .06; this.tell('sounds', m); }
    else if (m.kind === 'people') { for (const k of ['count', 'talk', 'both', 'lively', 'firm', 'low', 'hush']) s[k] = m[k]; this.load = m.load; this.tell('people', m); }
    else this.tell(m.kind, m);
  }
  setWords(words, sense = 50) { this.words = words; this.sense = sense; if (this.team && this.team.models) this.team.models.postMessage({ kind: 'words', words, sense }); }
  record(on) { if (this.team && this.team.models) this.team.models.postMessage({ kind: 'record', on }); }
}
