// The link between a phone (it listens) and a big screen (it shows the dog). Only small messages with numbers go over it, through the server of this page. Never sound.
import { blank } from './ear.js';
const URL_ = () => { const u = new URL('../link', import.meta.url); u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'; return u; };
// the numbers in a message, in this order, each with its limits
const KEYS = [['loud', 0, 1], ['quiet', 0, 1e5], ['count', 0, 20], ['talk', 0, 1], ['both', 0, 1], ['lively', 0, 1], ['laugh', 0, 1], ['shout', 0, 1], ['cry', 0, 1], ['clap', 0, 1], ['song', 0, 1], ['music', 0, 1], ['f', 0, 8], ['x', 0, 1e7], ['at', -1e12, 1e12], ['sure', 0, 1], ['energy', 0, 1], ['bright', -1, 1], ['firm', 0, 1], ['low', 0, 1], ['hush', 0, 1]];
const SOUND = /^[\p{L}\p{N} ,'()-]{0,40}$/u;

// ---- the side of the screen: it looks like an ear (ear.js), but the numbers come from the phone
export class Far {
  constructor(tell = () => {}) { this.tell = tell; this.state = blank(); this.phone = true; this.off = null; this.seen = 0; }
  // resolves with the code of the room. `on` is called each time when a phone comes (true) or goes (false)
  open(on) {
    this.on = on; return new Promise((ok, no) => {
      const w = this.ws = new WebSocket(URL_()); w.onopen = () => w.send('{"k":"screen"}'); w.onerror = () => no(new Error('The link to the server did not start.'));
      w.onclose = () => { no(new Error('The link to the server did not start.')); if (this.ws) { this.ws = null; this.state = blank(); this.tell('stop', { why: 'The link to the phone ended.' }); } clearInterval(this.watch); };
      w.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.k === 'room') ok(m.code); else if (m.k === 'no') no(new Error('Too many screens use this now. Try again later.')); else this.hear(m); };
      this.watch = setInterval(() => { if (this.here && performance.now() - this.seen > 3000) { this.state = blank(); this.off = null; } }, 1000);
    });
  }
  hear(m) {
    if (m.k === 'on') { this.here = true; this.seen = performance.now(); this.off = null; this.on(true); } else if (m.k === 'gone') { this.here = false; this.state = blank(); this.on(false); }
    else if (m.k === 's' && Array.isArray(m.v) && Number.isFinite(m.p)) {
      const now = performance.now(), o = now - m.p, s = this.state; this.seen = now; this.off = this.off === null ? o : Math.min(this.off + .01, o); // the clocks of two devices: the fastest message tells the difference best
      KEYS.forEach(([k, a, b], i) => { const v = +m.v[i]; if (Number.isFinite(v)) s[k] = Math.min(b, Math.max(a, v)); }); s.count = Math.round(s.count); s.at += this.off; s.name = typeof m.n === 'string' && SOUND.test(m.n) ? m.n : '';
    } else if (m.k === 'word' && typeof m.act === 'string') this.tell('word', { name: String(m.name || '').slice(0, 40), act: m.act });
    else if (m.k === 'bang') this.tell('bang', { strength: Math.min(1, Math.max(0, +m.s || 0)) });
  }
  stop() { const w = this.ws; this.ws = null; clearInterval(this.watch); if (w) w.close(); this.state = blank(); }
  setWords() { } record() { }
}

// ---- the side of the phone
export class Near {
  constructor(code, tell) { this.code = code; this.tell = tell; this.on = false; this.last = 0; }
  open() {
    const w = this.ws = new WebSocket(URL_()); w.onopen = () => w.send(JSON.stringify({ k: 'phone', code: this.code }));
    w.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.k === 'on') { this.on = true; this.tell('on'); } if (m.k === 'no') { this.done = m.why === 'unknown'; this.tell('no', m.why); } };
    w.onclose = e => { const was = this.on; this.on = false; if (this.ended) return; if (e.reason === 'end') this.done = true; this.tell(this.done ? 'end' : 'lost', was); if (!this.done) this.again = setTimeout(() => this.open(), 2000); };
  }
  send(m) { if (this.on && this.ws.readyState === 1 && this.ws.bufferedAmount < 4000) this.ws.send(JSON.stringify(m)); }
  state(s) { const now = performance.now(); if (now - this.last < 48) return; this.last = now; const r = v => Math.round(v * 1000) / 1000; this.send({ k: 's', p: Math.round(now), n: s.name.slice(0, 40), v: KEYS.map(([k]) => r(s[k])) }); }
  stop() { this.ended = true; clearTimeout(this.again); this.on = false; if (this.ws) this.ws.close(); }
}
