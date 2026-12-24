// The window "His words": record, test, change, delete, export and import words.
let dlg, C, job = null, seen = {}; const esc = t => { const d = document.createElement('i'); d.textContent = t; return d.innerHTML.replace(/"/g, '&quot;'); }, NEED = 4;
const options = act => Object.entries(C.DO).map(([k, v]) => `<option value="${k}"${k === act ? ' selected' : ''}>${v}</option>`).join('');
const free = t => { const n = C.$('wsay'); n.textContent = t || ''; };
export async function panel(c) {
  C = c; const { $, el } = C; if (!dlg) {
    dlg = el('dialog'); dlg.id = 'words'; dlg.setAttribute('aria-labelledby', 'wh'); dlg.innerHTML = `<div class="dlg"><div class="row"><h2 id="wh">His words</h2><button type="button" id="wx">Close</button></div>
<p>Say a word ${NEED} times, and choose what he does when he hears it. Two words work better than one, for example “Sego, sit”. He knows the voice that recorded the word best. In a quiet room this works well. When many people talk, he misses most words: say it close to the microphone. Your samples are saved only in this browser.</p>
<form class="new" id="wnew"><div><label for="wname">New word</label><input type="text" id="wname" maxlength="40" autocomplete="off" required></div><div><label for="wact">He does this</label><select id="wact"></select></div><button class="go">Record</button></form>
<div id="rec" hidden><strong id="rt" role="status"></strong><span class="m"><i id="rl"></i></span><div class="end"><button type="button" id="rx">Cancel</button></div></div>
<p id="wsay" role="status"></p><ul id="list"></ul>
<div><div class="row"><label for="sense">How easily he reacts</label><output id="so"></output></div><input type="range" id="sense" min="0" max="100"></div>
<div class="end"><button type="button" id="wout">Save to a file</button><button type="button" id="win">Load from a file</button><input type="file" id="wfile" accept=".json,application/json" hidden></div></div>`;
    document.body.append(dlg); $('wx').onclick = () => dlg.close(); dlg.onclose = () => { cancel(); C.event.also.delete(hear); }; $('rx').onclick = cancel;
    $('wnew').onsubmit = e => { e.preventDefault(); const name = $('wname').value.trim(); if (name) record({ id: Date.now(), name, act: $('wact').value, samples: [] }, true); };
    $('sense').oninput = e => { C.conf.sense = +e.target.value; level(); C.save(); C.give(); };
    $('list').onclick = e => { const id = +e.target.closest('li')?.dataset.id, w = C.words.find(w => w.id === id), k = e.target.dataset.k; if (!w) return; if (k === 'again') record(w); if (k === 'drop') { if (e.target.dataset.sure) { C.store.drop(id); C.words.splice(C.words.indexOf(w), 1); C.give(); list(); } else { e.target.dataset.sure = 1; e.target.textContent = 'Delete it?'; setTimeout(() => { if (e.target.isConnected) { e.target.textContent = 'Delete'; delete e.target.dataset.sure; } }, 3000); } } };
    $('list').onchange = e => { const w = C.words.find(w => w.id === +e.target.closest('li').dataset.id); if (w && e.target.matches('select')) { w.act = e.target.value; C.store.put(w); C.give(); } };
    $('wout').onclick = () => { const a = el('a'); a.href = URL.createObjectURL(new Blob([C.store.text(C.words)], { type: 'application/json' })); a.download = 'words.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    $('win').onclick = () => $('wfile').click(); $('wfile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { if (f.size > 2e7) throw new Error('This file is too large.'); const got = C.store.read(await f.text(), C.DO); for (const w of got) { await C.store.put(w); C.words.push(w); } C.give(); list(); free(`${got.length} ${got.length === 1 ? 'word' : 'words'} loaded.`); } catch (x) { free(x.message); } };
  }
  $('wact').innerHTML = options('sit'); $('sense').value = C.conf.sense; level(); free(C.ear() ? '' : 'Start the listening to record or to test a word.'); list(); C.event.also.add(hear); if (!dlg.open) dlg.showModal();
}
const level = () => { const v = C.conf.sense; C.$('so').textContent = v < 25 ? 'only when he is sure' : v > 75 ? 'very easily, with more mistakes' : v > 58 ? 'easily' : 'normal'; };
// what the comparison of the samples says about a word, in plain words
function rate(w) {
  const r = seen[w.id]; if (!r) return ''; const near = r.like && C.words.find(x => x.id === r.like);
  if (w.samples.length > 1 && r.own < 0) return ['bad', 'His samples of this word are not alike. Record it again in a quiet room.'];
  if (near && r.other > 0) return ['bad', `He can mix it up with “${near.name}”. Choose a word that sounds different.`];
  if (near && r.other > -.07) return ['mid', `Usable, but it sounds a little like “${near.name}”.`];
  if (r.sec < .75) return ['mid', 'Clear, but short. He hears a longer command better, for example “Sego, sit”.'];
  return ['good', near ? `Clear. The nearest other word is “${near.name}”, and it is far enough away.` : 'Clear.'];
}
const rates = () => { for (const li of C.$('list').children) { const w = C.words.find(w => w.id === +li.dataset.id), r = w && rate(w), p = li.querySelector('.rate'); if (p) { p.textContent = r ? r[1] : ''; p.className = 'rate ' + (r ? r[0] : ''); } } };
function list() { const L = C.$('list'); C.$('wout').disabled = !C.words.length; L.innerHTML = C.words.map(w => `<li data-id="${w.id}"><span class="w"><b>${esc(w.name)}</b><small>${w.samples.length} ${w.samples.length === 1 ? 'sample' : 'samples'}</small></span><span class="a"><select aria-label="What he does when he hears ${esc(w.name)}">${options(w.act)}</select></span><button type="button" data-k="again">Record again</button><button type="button" data-k="drop">Delete</button><span class="hear"><i></i></span><small class="rate"></small></li>`).join('') || '<li style="display:block">He knows no words yet.</li>'; rates(); }
// one word is recorded: the worker finds the word in the sound and sends each sample back
async function record(w, isNew) { free(); if (!C.ear()) { await C.start(); if (!C.ear()) { free(C.$('earsay').textContent || 'The microphone did not start.'); return; } } job = { w, isNew, got: [] }; C.$('rec').hidden = false; C.$('wnew').hidden = true; ask(); C.ear().record(true); }
const ask = () => { C.$('rt').textContent = `Say “${job.w.name}” now (${job.got.length + 1} of ${NEED})`; };
function cancel() { if (job) { job = null; C.ear()?.record(false); } C.$('rec').hidden = true; C.$('wnew').hidden = false; }
async function hear(kind, m) {
  if (kind === 'level' && job) C.$('rl').style.transform = `scaleX(${C.ear().state.loud.toFixed(2)})`;
  if (kind === 'near') for (const li of C.$('list').children) { const s = m.scores[li.dataset.id]; if (s !== undefined) { const b = li.querySelector('.hear'); b.firstChild.style.transform = `scaleX(${Math.max(0, Math.min(1, s)).toFixed(2)})`; b.classList.toggle('hit', s >= .7); } }
  if (kind === 'check') { seen = m.words; rates(); }
  if (kind === 'sample' && job) { job.got.push(m.sample); if (job.got.length < NEED) { C.$('rt').textContent = 'Good.'; setTimeout(() => job && ask(), 700); } else { const { w } = job; w.samples = job.got; if (job.isNew) C.words.push(w); await C.store.put(w).catch(() => free('This browser does not save the words. Save them to a file.')); C.give(); cancel(); C.$('wname').value = ''; list(); free(`He knows “${w.name}” now. Say it to test it.`); } }
}
