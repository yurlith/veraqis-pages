// Shared by the scenes: words for numbers, the contents of a file as text, picture or bytes.
import { RU, L, NB, num, upTo, plural, h } from '../../chain/quantum/ui.js';
export { hex } from './crc.js';
export const bytes = (n) => (n < 1024 ? `${num(n)}${NB}${L(n === 1 ? 'byte' : 'bytes', plural(n, 'байт', 'байта', 'байт'))}` : n < 1048576 ? `${upTo(n / 1024, n < 10240 ? 1 : 0)}${NB}${L('KB', 'КБ')}` : `${upTo(n / 1048576, 1)}${NB}${L('MB', 'МБ')}`);
/** Milliseconds, two digits that count. */
export function ms(t) {
  if (t >= 59500) return t < 5.4e6 ? `${num(Math.round(t / 60000))}${NB}${L('min', 'мин')}` : `${upTo(t / 3.6e6, t < 3.6e7 ? 1 : 0)}${NB}${L('h', 'ч')}`;
  if (t >= 950) return `${upTo(t / 1000, t < 9950 ? 1 : 0)}${NB}${L('s', 'с')}`;
  return `${upTo(t, t >= 10 ? 0 : Math.min(8, 1 - Math.floor(Math.log10(t || 1e-6))))}${NB}${L('ms', 'мс')}`;
}
export const spot = (r) => L(`bit ${num(r.bit + 1)} of byte ${num(r.byte + 1)}`, `бит ${num(r.bit + 1)} в байте ${num(r.byte + 1)}`);
export const times = (n) => `${num(n)}${NB}${L(n === 1 ? 'time' : 'times', plural(n, 'раз', 'раза', 'раз'))}`;

const strict = new TextDecoder('utf-8', { fatal: true }), loose = new TextDecoder();
/** What is it? 'text', 'image' or 'bytes'. Judged by the sound version if there is one. */
export function kindOf(d, name = '') {
  if (!d) return 'bytes'; if (/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(name) || (d[0] === 0xFF && d[1] === 0xD8) || (d[0] === 137 && d[1] === 80)) return 'image';
  const t = loose.decode(d.subarray(0, 4096)); let odd = 0; for (const c of t) if (c === '\uFFFD' || (c < ' ' && !'\n\r\t'.includes(c))) odd++; return t.length && odd / t.length < 0.02 + 2 / t.length ? 'text' : 'bytes';
}
export const readable = (d) => { try { return strict.decode(d); } catch { return loose.decode(d); } };
/** The part around the first difference of two texts: [before, changed, after] for each. */
export function difference(a, b, around = 70) {
  const x = [...a], y = [...b]; let i = 0; while (i < x.length && i < y.length && x[i] === y[i]) i++;
  let p = x.length, q = y.length; while (p > i && q > i && x[p - 1] === y[q - 1]) { p--; q--; }
  let from = Math.max(0, i - around); if (from) { while (from < i && x[from] !== ' ' && x[from] !== '\n') from++; }
  const cut = (z, e) => [(from ? '…' : '') + z.slice(from, i).join(''), z.slice(i, Math.min(e, i + 260)).join(''), e > i + 260 ? '…' : z.slice(e, e + around).join('') + (e + around < z.length ? '…' : '')];
  return [cut(x, p), cut(y, q)];
}
/** Signs that nobody would see, made visible. */
export const visible = (t) => [...t].map((c) => (c === '\n' || c === '\r' ? '↵' : /\p{M}/u.test(c) ? `◌${c}` : /[\p{C}]/u.test(c) ? '\uFFFD' : c === ' ' ? '\u00a0' : c)).join('') || '\u00a0';
export const marked = ([a, b, c], cls) => h('p', { class: 'qr-text' }, a, h('mark', { class: cls }, visible(b)), c);
export function row(d, at, cls) { // sixteen bytes around the place, written in the usual way of computer people: two signs per byte
  const from = Math.max(0, at - 7), part = [...d.subarray(from, from + 16)]; return h('p', { class: 'qr-hex' }, part.map((b, i) => [h(from + i === at ? 'mark' : 'span', { class: from + i === at ? cls : '' }, b.toString(16).toUpperCase().padStart(2, '0')), ' ']));
}
/** Draws picture data on a canvas. If the damage is so bad that nothing can be drawn, a sentence takes its place. */
export async function picture(d, label) {
  try { const b = await createImageBitmap(new Blob([d])), k = Math.min(1, 960 / b.width), c = h('canvas', { role: 'img', 'aria-label': label, class: 'qr-photo' }); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close?.(); return c; } catch { return h('p', { class: 'qr-none' }, L('The picture can no longer be opened.', 'Картинка больше не открывается.')); }
}
/** One line above a scene: which file is in work. */
export const about = (job) => h('p', { class: 'qr-about' }, L('In work: ', 'В работе: '), h('b', {}, job.member ? `${job.member.name}, ${bytes(job.member.csize)}` : L('no damaged file', 'повреждённого файла нет')), ' · ', h('a', { href: '#archive' }, L('choose another', 'выбрать другой')));
export { RU, L, NB, num, upTo, plural, h };
