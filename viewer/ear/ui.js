// The listening mode on the page. This file is small. Models, workers and styles load only after the person turns the listening on.
const $ = id => document.getElementById(id), el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const { ACTS, G, M } = window.Gait;
let ear, mind, store, words = [], box, sig = {}, on = false, bare = false, idle = 0, flash = 0, lock = null, link = null; const keys = {};
const note = (t = '') => { $('earsay').textContent = t; }, conf = { sense: 50, moves: 'head' }; try { Object.assign(conf, JSON.parse(localStorage.getItem('sego-ear') || '{}')); } catch { }
const save = () => { try { localStorage.setItem('sego-ear', JSON.stringify(conf)); } catch { } };
const css = () => css.p || (css.p = new Promise((ok, no) => { const l = el('link'); l.rel = 'stylesheet'; l.href = new URL('ear.css', import.meta.url); l.onload = ok; l.onerror = no; document.head.append(l); }));
const lib = async () => { if (store) return; store = await import('./store.js'); words = await store.all(); };
const give = () => { if (ear) ear.setWords(words.map(w => ({ id: w.id, name: w.name, act: w.act, samples: w.samples })), conf.sense); };

// ---- the legend: what he hears, how much, and how he shows it
const ROWS = [['people', 'People talking', 'n'], ['talk', 'Talk', 'm'], ['loud', 'Loudness', 'm'], ['joy', 'Joy', 'm'], ['mood', 'Mood, a guess', 'v'], ['music', 'Music', 'v'], ['sound', 'Sound', 'v'], ['quiet', 'Silence', 'v']];
function build() {
  if (box) return; box = el('div'); box.id = 'live'; box.hidden = true;
  box.innerHTML = `<div id="mic" role="status"><b></b><span>Microphone on</span></div><div id="word" role="status" aria-live="polite"></div><dl id="sig"></dl><div id="bar2"><button type="button" data-do="legend">Hide legend</button><button type="button" data-do="words">His words</button><button type="button" data-do="full">Full screen</button><button type="button" data-do="end">Stop listening</button></div>`;
  $('stage').append(box); for (const [k, name, kind] of ROWS) { const a = el('dt', 'k'), b = el('dd', 'v'), c = el('dd', 'd'); b.style.margin = c.style.margin = 0; a.textContent = name; if (kind === 'm') b.innerHTML = '<span class="m"><i></i></span>'; if (kind === 'n') b.innerHTML = '<span class="n">' + '<i></i>'.repeat(6) + '</span>'; $('sig').append(a, b, c); if (k === 'loud') { c.innerHTML = '<button type="button" id="moves"></button>'; } sig[k] = { a, b, c, i: b.querySelector('.m i'), dots: [...b.querySelectorAll('.n i')], t: '' }; }
  $('moves').onclick = () => { conf.moves = conf.moves === 'ears' ? 'head' : 'ears'; save(); moves(); }; moves();
  $('bar2').onclick = e => { const k = e.target.dataset.do; if (k === 'legend') legend(!bare); if (k === 'words') openWords(); if (k === 'full') full(); if (k === 'end') stop(); };
  for (const n of ['pointermove', 'pointerdown', 'keydown']) addEventListener(n, () => { idle = 0; box.classList.remove('idle'); document.body.classList.remove('idle'); }, { passive: true });
}
// A small choice behind the row of the loudness: it moves his head, or (as before) his ears.
const moves = () => { const m = conf.moves = conf.moves === 'ears' ? 'ears' : 'head', b = $('moves'); if (b) { b.textContent = m; b.title = `Change to ${m === 'head' ? 'ears' : 'head'}`; b.setAttribute('aria-label', `Loudness moves his ${m}. ${b.title}`); } if (mind) mind.moves = m; };
const legend = b => { bare = b; box.classList.toggle('bare', b); $('bar2').children[0].textContent = b ? 'Show legend' : 'Hide legend'; };
const full = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => { }); };
const put = (k, v, d, off) => { const r = sig[k]; if (r.i) r.i.style.transform = `scaleX(${v.toFixed(3)})`; else if (r.dots.length) r.dots.forEach((x, i) => x.classList.toggle('on', i < v)); else if (r.b.textContent !== v) r.b.textContent = v; if (r.t !== d) r.c.textContent = r.t = d; if (r.off !== !!off) { r.off = !!off; for (const x of [r.a, r.b, r.c]) x.classList.toggle('off', r.off); } };
const say = (t, s = 2.2) => { $('word').textContent = t; $('word').classList.add('on'); flash = s; };
const TALK = { relaxed: 'talk as usual here', happy: 'cheerful voices', proud: 'strong voices', tired: 'slow, soft voices', sneaky: 'whispering' };
let slow = 0, shift = 0;
// The legend is on the left, so the dog moves to the right. The part is of the width of the picture.
const aside = dt => { const to = !bare && innerWidth > 700 ? -.1 : 0; shift += (to - shift) * (1 - Math.exp(-dt * 4)); sego.cam.view = Math.abs(shift) > .001 ? { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: shift, offsetY: 0, width: 1, height: 1 } : null; };
function show(s, dt) {
  aside(dt);
  $('mic').firstChild.style.setProperty('--l', (1 + s.loud * .8).toFixed(2)); if (flash > 0 && (flash -= dt) <= 0) $('word').classList.remove('on'); if ((idle += dt) > 3.5 && !$('words')?.open) { box.classList.add('idle'); document.body.classList.add('idle'); }
  put('loud', s.loud, '', s.loud < .05); if ((slow += dt) < .2) return; slow = 0; const d = sego.dog, g = G[mind.gait], top = Object.entries(mind.mix).sort((a, b) => b[1] - a[1])[0], act = d.doing;
  put('people', s.count, `last 60 s${act ? '' : `: ${g.name.toLowerCase()}, ${Math.round(d.v * 3.6)} km/h`}`, !s.count); put('talk', s.talk, (conf.moves === 'ears' ? 'head up' : 'ears up') + (s.both > .15 ? ', two or more at once' : ''), s.talk < .03); put('joy', mind.joy, 'tail', mind.joy < .05);
  put('mood', mind.music ? (s.bright > .25 ? 'bright music' : s.bright < -.25 ? 'dark music' : 'even music') : mind.glad > 0 ? 'laughter' : s.count ? TALK[mind.tone?.lead] || TALK.relaxed : '–', `style: ${M[top[0]].name.toLowerCase()}`, !mind.music && !s.count && !mind.glad);
  put('music', mind.music ? `${Math.round(s.f * 60)} BPM` : mind.tune > .1 ? 'listening' : '–', mind.music ? 'steps on the beat, he nods' : 'steps on the beat', !mind.music); put('sound', s.name || '–', 'a sudden noise: he jumps', !s.name);
  put('quiet', s.quiet > 3 && !s.count ? `${Math.round(s.quiet)} s` : '–', 'he sits, then he lies down', !(s.quiet > 3 && !s.count));
}

// ---- on and off
async function start(state) { // state: numbers from another place (a phone) instead of this microphone
  if (on || start.busy) return; start.busy = true; $('listen').disabled = true; note(state ? '' : 'The browser asks for the microphone.');
  try {
    await Promise.all([css(), lib()]); const [{ Ear }, { Mind }] = await Promise.all([import('./ear.js'), import('./mind.js')]); if (!window.sego) throw new Error('The 3D view is not ready yet.'); build();
    ear = state || new Ear(event); ear.tell = event; mind = new Mind(sego.dog); moves(); on = true; mount(); if (!state) { give(); note('He learns to listen.'); await ear.start(); } note();
  } catch (e) { stop(); note(e.name === 'NotAllowedError' ? 'The browser does not allow the microphone. Allow it in the settings of this page, then try again.' : e.name === 'NotFoundError' ? 'This device has no microphone.' : e.message || 'It did not start.'); } finally { start.busy = false; $('listen').disabled = false; }
}
// The camera goes back a little, so that a jump and his whole length fit into the picture. The person can still move it.
const tall = () => { const c = sego.ren.domElement.parentElement; return Math.max(1, c.clientHeight / c.clientWidth); }, back = k => { const c = sego.cam.position, t = sego.ctl.target; c.sub(t).multiplyScalar(k).add(t); sego.ctl.update(); };
function mount() {
  const w = tall(); document.body.classList.add('live'); back(mount.far = 1.22 * tall() / w); box.hidden = false; legend(bare); $('mic').lastChild.textContent = ear.phone ? 'Phone microphone on' : 'Microphone on'; const was = sego.state.play; sego.state.play = true; sego.state.slow = 1; mount.was = was; mount.t = 0;
  sego.before = (t, dt) => { if (dt > 0) mind.step(ear.state, performance.now(), Math.min(dt, .1)); show(ear.state, dt); }; navigator.wakeLock?.request('screen').then(l => { lock = l; }).catch(() => { });
}
function stop() {
  if (!on) return; on = false; const e = ear; if (window.sego) { sego.before = null; sego.cam.view = null; shift = 0; mind?.stop(); } e?.stop(); document.body.classList.remove('live', 'idle'); if (window.sego && mount.far) { back(1 / mount.far); mount.far = 0; } if (box) box.hidden = true; lock?.release().catch(() => { }); lock = null; if (document.fullscreenElement) document.exitFullscreen(); if (window.sego) sego.set({ play: mount.was ?? true }); $('listen').focus({ preventScroll: true });
}
function event(kind, m = {}) {
  if (!on) return; if (kind === 'load' && m.part < 1) { say(`He learns to listen: ${Math.round(m.part * 100)} %`, 30); note(''); } if (kind === 'load' && m.part >= 1 || kind === 'ready') say('He listens', 1.5);
  if (kind === 'bang') mind.bang(m.strength); if (kind === 'stop') { stop(); note(m.why || ''); } if (kind === 'error') note(m.text); if (kind === 'away') say('The phone is away. Open its page again.', 8);
  if (kind === 'word') { const w = words.find(w => w.id === m.id) || m; if (w && Object.hasOwn(ACTS, w.act)) { mind.command(w.act); say(`“${w.name}”: ${store.DO[w.act]}`); } } for (const f of event.also) f(kind, m);
}
event.also = new Set();
async function openWords() { const { panel } = await import('./words-ui.js'); await Promise.all([css(), lib()]); panel({ $, el, words, store, conf, save, give, DO: store.DO, event, ear: () => on ? ear : null, start }); }

// From a file, without a server, the browser does not load this module. Then the page shows no listening.
$('hear').hidden = false; $('listen').onclick = () => start(); $('mywords').onclick = openWords;
addEventListener('keydown', e => { if (!on || e.metaKey || e.ctrlKey || e.altKey || e.target.matches('input,select') || $('words')?.open) return; const k = e.key.toLowerCase(); if (k === 'l') legend(!bare); if (k === 'f') full(); if (k === 'escape' && !document.fullscreenElement) stop(); });
// Hidden, only on a large screen: type "phone", or click the title five times. A QR code then turns a phone into the microphone.
const wide = () => matchMedia('(min-width:900px)').matches, openPair = async () => { if (!wide()) return; if (on) stop(); await css(); (await import('./pair.js')).pair({ $, el, event, start }); }; let typed = '', taps = [];
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input[type=text],select') || document.querySelector('dialog[open]')) return; typed = (typed + e.key.toLowerCase()).slice(-5); if (typed === 'phone') { typed = ''; openPair(); } });
document.querySelector('h1')?.parentElement.parentElement.addEventListener('click', e => { const r = document.querySelector('h1').getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return; const t = performance.now(); taps = [...taps.filter(x => t - x < 2500), t]; if (taps.length > 4) { taps = []; openPair(); } });
addEventListener('pagehide', () => stop());
export { start, stop, say, build, css };
