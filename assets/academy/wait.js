// Says at once that something is on its way: a ring, words and, if the size is known, how much has arrived. The words change when it takes longer.
const RU = document.documentElement.lang === 'ru', L = (e, r) => (RU ? r : e), make = (t, c, x) => { const e = document.createElement(t); e.className = c; if (x) e.textContent = x; return e; };
export function waiting(slot, { what = L('Loading the model', 'Загружаю модель'), cover = false } = {}) {
  const box = make('div', `ac-wait${cover ? ' cover' : ''}`), ring = make('i', 'ac-ring'), title = make('b', '', what), bar = make('span', 'ac-wait-bar'), fill = make('i', ''), note = make('small', ''); box.setAttribute('role', 'status'); ring.setAttribute('aria-hidden', 'true'); bar.append(fill); bar.hidden = true; box.append(ring, title, bar, note);
  const t = [setTimeout(() => { note.textContent = L('The first time takes a little longer. After that it is stored in your browser.', 'В первый раз это чуть дольше, потом модель берётся из памяти браузера.'); }, 2500), setTimeout(() => { note.textContent = L('The connection is slow. You can read on, this will appear by itself.', 'Связь медленная. Читай пока дальше, модель появится сама.'); }, 9000)]; let gone = false; slot.append(box);
  return {
    el: box,
    say(x) { title.textContent = x; },
    part(got, all) { if (!all) return; bar.hidden = false; const p = Math.min(100, Math.round((100 * got) / all)); fill.style.width = `${p}%`; title.textContent = `${what}: ${p}${RU ? '\u00a0' : ''}%`; },
    fail(again) { t.forEach(clearTimeout); ring.remove(); bar.hidden = true; title.textContent = L('This did not load', 'Не загрузилось'); note.textContent = L('Check the connection.', 'Проверь связь.'); if (again) { const b = make('button', 'btn', L('Try again', 'Ещё раз')); b.type = 'button'; b.addEventListener('click', () => { box.remove(); again(); }); box.append(b); } },
    done() { if (gone) return; gone = true; t.forEach(clearTimeout); box.remove(); },
  };
}
/** Fetches a file and tells how much is there; afterwards it lies in the browser's store and import() takes it from there. */
export async function fetchWith(url, onPart) { const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`); const zipped = r.headers.get('content-encoding'), all = zipped ? 0 : Number(r.headers.get('content-length')) || 0, rd = r.body.getReader(); let got = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; got += value.length; onPart(got, all); } return got; }
export const drawn = () => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0))); });
