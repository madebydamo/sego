// The page on the phone: it listens (ear.js) and sends small numbers to the big screen (link.js).
import { Ear } from './ear.js';
import { Near } from './link.js';
import * as store from './store.js';
const $ = id => document.getElementById(id), el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const code = location.hash.slice(1), say = t => { $('say').textContent = t; }, conf = { sense: 50 }; let ear = null, near = null, words = [], lock = null; try { Object.assign(conf, JSON.parse(localStorage.getItem('sego-ear') || '{}')); } catch { }
const save = () => { try { localStorage.setItem('sego-ear', JSON.stringify(conf)); } catch { } }, give = () => ear?.setWords(words.map(({ id, name, act, samples }) => ({ id, name, act, samples })), conf.sense);
const awake = () => navigator.wakeLock?.request('screen').then(l => { lock = l; }).catch(() => { });
function event(kind, m = {}) {
  if (!ear) return; if (kind === 'level') { near.state(ear.state); $('lv').firstChild.style.transform = `scaleX(${ear.state.loud.toFixed(2)})`; } if (kind === 'bang') near.send({ k: 'bang', s: Math.round(m.strength * 100) / 100 });
  if (kind === 'load' && m.part < 1) say(`One moment: ${Math.round(m.part * 100)} %`); if (kind === 'error') say(m.text); if (kind === 'stop') stop(m.why || 'The microphone is off.');
  if (kind === 'word') { const w = words.find(w => w.id === m.id); if (w) near.send({ k: 'word', name: w.name, act: w.act }); } for (const f of event.also) f(kind, m);
}
event.also = new Set();
function link(kind, why) { if (kind === 'on') say('Microphone on. Look at the big screen.'); if (kind === 'lost') say('The connection is lost. This phone tries again.'); if (kind === 'no' && why === 'busy') say('Another phone is the microphone now.'); if (kind === 'end' || kind === 'no' && why === 'unknown') stop('The big screen stopped. Scan its new code.'); }
async function start() {
  $('go').disabled = true; say('The browser asks for the microphone.'); near = new Near(code, link); ear = new Ear(event);
  try { words = await store.all(); give(); await ear.start(); near.open(); say('Microphone on. One moment.'); $('lv').hidden = $('mywords').hidden = false; $('go').textContent = 'Turn the microphone off'; awake(); }
  catch (e) { stop(e.name === 'NotAllowedError' ? 'The browser does not allow the microphone. Allow it in the settings of this page, then try again.' : e.message || 'It did not start.'); } $('go').disabled = false;
}
function stop(why) { const e = ear, n = near; ear = near = null; n?.stop(); e?.stop(); lock?.release().catch(() => { }); lock = null; $('lv').hidden = $('mywords').hidden = true; $('go').textContent = 'Turn the microphone on'; say(why || 'The microphone is off.'); }
$('go').onclick = () => ear ? stop() : start(); $('mywords').onclick = async () => { const { panel } = await import('./words-ui.js'); panel({ $, el, words, store, conf, save, give, DO: store.DO, event, ear: () => ear, start }); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && ear) awake(); }); addEventListener('pagehide', () => { if (ear) stop(); }); if (!/^[\w-]{22}$/.test(code)) { say('Open this page with the code on the big screen.'); $('go').hidden = true; }
