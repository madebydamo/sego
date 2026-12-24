// The hidden window on a big screen: a QR code that turns a phone into the microphone.
import { Far } from './link.js';
import { picture } from './qr.js';
let dlg, far;
export async function pair({ $, el, event, start }) {
  if (!dlg) {
    dlg = el('dialog'); dlg.id = 'pair'; dlg.setAttribute('aria-labelledby', 'ph'); dlg.innerHTML = `<div class="dlg"><div class="row"><h2 id="ph">Use a phone as the microphone</h2><button type="button" id="px">Close</button></div>
<div class="qr" id="pq"></div><p id="ps" role="status"></p><p>The phone listens and sends only numbers to this screen, for example how loud it is and how many people talk. The sound stays on the phone.</p></div>`;
    document.body.append(dlg); $('px').onclick = () => dlg.close(); dlg.onclose = () => { if (far && !far.used) { far.stop(); far = null; } };
  }
  $('pq').innerHTML = ''; $('ps').textContent = 'One moment.'; if (!dlg.open) dlg.showModal(); if (far) far.stop(); const f = far = new Far(event);
  try {
    const code = await f.open(here => {
      if (here && !f.used) { f.used = true; dlg.close(); start(f); } else event(here ? 'ready' : 'away');
    });
    const u = new URL('phone.html', import.meta.url); u.hash = code; $('pq').innerHTML = picture(u.href); $('ps').textContent = 'Scan this code with the camera of your phone. It works for 15 minutes and for one phone.'; f.url = u.href;
  } catch (e) { $('ps').textContent = e.message; }
}
