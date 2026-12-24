// The word library in the browser (IndexedDB). A word: { id, name, act, samples: [Int16Array of 2 s] }. Nothing is sent anywhere.
export const DO = { sit: 'He sits', lie: 'He lies down', stand: 'He stands', up: 'He sits up', bow: 'He bows', jump: 'He jumps', look: 'He looks at you', go: 'He walks on' }; // what a word can start (viewer/acts.js)
const open = () => new Promise((ok, no) => { const r = indexedDB.open('sego-words', 1); r.onupgradeneeded = () => r.result.createObjectStore('words', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = async (mode, fn) => { const db = await open(); try { return await new Promise((ok, no) => { const t = db.transaction('words', mode), q = fn(t.objectStore('words')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); } };
export const all = async () => { try { return (await run('readonly', s => s.getAll())).sort((a, b) => a.id - b.id); } catch { return []; } };
export const put = w => run('readwrite', s => s.put(w));
export const drop = id => run('readwrite', s => s.delete(id));
const b64 = a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }, un = t => { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Int16Array(u.buffer, 0, u.length >> 1); };
export const text = words => JSON.stringify({ format: 'sego-words', version: 1, words: words.map(w => ({ name: w.name, act: w.act, samples: w.samples.map(b64) })) });
// Reads a file made by `text`. It may come from anybody, so everything is checked.
export function read(t, acts) {
  let d; try { d = JSON.parse(t); } catch { throw new Error('This file is not a word library.'); } if (!d || d.format !== 'sego-words' || !Array.isArray(d.words)) throw new Error('This file is not a word library.');
  const out = d.words.slice(0, 40).map((w, i) => ({ id: Date.now() + i, name: String(w.name || '').slice(0, 40).trim(), act: Object.hasOwn(acts, w.act) ? w.act : 'sit', samples: (Array.isArray(w.samples) ? w.samples : []).slice(0, 8).map(s => { try { return typeof s === 'string' && s.length < 200000 ? un(s) : null; } catch { return null; } }).filter(s => s && s.length >= 16000 && s.length <= 64000) })).filter(w => w.name && w.samples.length);
  if (!out.length) throw new Error('There are no words in this file.'); return out;
}
