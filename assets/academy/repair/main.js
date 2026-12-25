// Starts the scenes of /academy/qc-lab/repair/. Each entry: id of the placeholder in the page → function that fills it.
import { hero, book, place, never } from './s-book.js';
import { search, result } from './s-search.js';
import { ordinary, real } from './s-ordinary.js';
import { archive } from './s-archive.js';

for (const [id, start] of [['qr-hero', hero], ['qr-book', book], ['qr-place', place], ['qr-never', never], ['qr-search', search], ['qr-result', result], ['qr-ordinary', ordinary], ['qr-real', real], ['qr-archive', archive]]) {
  const el = document.getElementById(id); if (el) { el.querySelector('noscript')?.remove(); Promise.resolve(start(el)).catch(() => {}); }
}
