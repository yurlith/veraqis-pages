// Scenes about the check number itself: the photo at the top, one line of a book, the same change in two texts, and the point where every computer has to give up.
import { L, NB, RU, num, upTo, plural, h, hex, bytes, picture, visible } from './show.js';
import { go, alt, say, pick, slider, rnd } from '../../chain/quantum/ui.js';
import { crc32, change } from './crc.js';
import { LINE, PAIR } from './texts.js';
const enc = new TextEncoder(), dec = new TextDecoder(), turn = (d, i) => { const c = d.slice(); c[i >> 3] ^= 1 << (i & 7); return c; };

export async function hero(el) {
  const good = new Uint8Array(await (await fetch(new URL('./photo.jpg', import.meta.url))).arrayBuffer()), at = 8 * 10088 + 5, bad = turn(good, at), box = h('div', { class: 'qr-hero' }), note = el.querySelector('figcaption'); let broken = true;
  const label = { true: L('A photo of a chip. Below a certain line it falls apart into shifted strips and wrong colours.', 'Снимок чипа. Ниже одной линии он рассыпается на сдвинутые полосы и неверные цвета.'), false: L('The same photo of a chip, in order again.', 'Тот же снимок чипа, снова целый.') };
  const pics = { true: await picture(bad, label.true), false: await picture(good, label.false) };
  const b = h('button', { type: 'button', class: 'qk-btn', onclick: () => { broken = !broken; draw(); } });
  const draw = () => { box.replaceChildren(pics[broken]); b.textContent = broken ? L('Turn the bit back', 'Вернуть бит на место') : L('Spoil it again', 'Испортить снова'); note.textContent = broken ? L(`Only one bit of this photo is wrong, one of ${num(8 * good.length)}. We picked a bad spot; many others do hardly any harm.`, `В этом снимке неверен всего один бит из ${num(8 * good.length)}. Мы выбрали неудачное место: многие другие почти не портят картинку.`) : L('One bit turned back, and the photo is whole.', 'Один бит вернули на место, и снимок снова целый.'); };
  draw(); el.prepend(box, b);
}

export function book(el) {
  const good = enc.encode(LINE), printed = crc32(good); let now = good;
  const line = h('p', { class: 'qr-line' }), a = h('b', { class: 'qr-num' }, hex(printed)), b = h('b', { class: 'qr-num' }), msg = say('');
  const spoil = go(L('Spoil one letter', 'Испортить букву'), () => { for (;;) { const i = Math.floor(rnd() * 8 * good.length), t = dec.decode(turn(good, i)), old = [...LINE], x = [...t], k = x.findIndex((c, j) => c !== old[j]); if (x.length === old.length && /\p{L}/u.test(x[k]) && /\p{L}/u.test(old[k])) { now = turn(good, i); show(k, old[k], x[k]); return; } } });
  const back = alt(L('Put it back', 'Вернуть как было'), () => { now = good; show(-1); });
  function show(k, was, is) {
    const t = [...dec.decode(now)], sum = crc32(now), ok = sum === printed; line.replaceChildren(...(k < 0 ? [LINE] : [t.slice(0, k).join(''), h('mark', { class: 'bad' }, t[k]), t.slice(k + 1).join('')])); b.textContent = hex(sum); b.className = `qr-num ${ok ? 'good' : 'bad'}`; back.disabled = k < 0;
    msg.textContent = k < 0 ? L('The numbers agree. The line is as it was printed.', 'Числа совпадают. Строка такая же, как была напечатана.') : L(`“${was}” has become “${is}”, and the number is a completely different one. You see that something is wrong. The number does not tell you where.`, `«${was}» превратилась в «${is}», и число стало совсем другим. Видно, что есть ошибка. Но где она, число не говорит.`);
  }
  el.append(line, h('div', { class: 'qr-pair' }, h('p', {}, h('span', {}, L('Printed on the last page', 'Напечатано на последней странице')), a), h('p', {}, h('span', {}, L('Worked out from the letters now', 'Посчитано по буквам сейчас')), b)), h('div', { class: 'qk-row' }, spoil, back), msg); show(-1);
}

/** 32 small squares: the bits of the number that have changed. */
const strip = (d, label) => h('span', { class: 'qr-strip', role: 'img', 'aria-label': label }, Array.from({ length: 32 }, (_, i) => h('i', { class: (d >>> (31 - i)) & 1 ? 'on' : '' })));
export function place(el) {
  const T = PAIR.map((t) => enc.encode(t)), len = T[0].length, rows = T.map(() => h('div', { class: 'qr-case' })), msg = say('');
  const s = slider({ label: L('Which bit to turn over', 'Какой бит перевернуть'), min: 1, max: 8 * len, value: 60, format: (x) => L(`${num(x)} of ${num(8 * len)}`, `${num(x)} из ${num(8 * len)}`), oninput: draw });
  function draw(v) {
    const i = v - 1, D = T.map((t) => (crc32(t) ^ crc32(turn(t, i))) >>> 0);
    T.forEach((t, k) => { const x = [...dec.decode(turn(t, i))], o = [...PAIR[k]], j = x.findIndex((c, q) => c !== o[q]), more = x.length - o.length + 1; rows[k].replaceChildren(h('p', { class: 'qr-line' }, x.slice(0, j).join(''), h('mark', { class: 'bad' }, visible(x.slice(j, j + Math.max(1, more)).join(''))), x.slice(j + Math.max(1, more)).join('')), h('p', { class: 'qr-was' }, h('span', { class: 'qr-num' }, hex(crc32(t))), ' → ', h('span', { class: 'qr-num' }, hex(crc32(turn(t, i))))), strip(D[k], L(`Changed bits of the number: ${hex(D[k])}`, `Изменившиеся биты числа: ${hex(D[k])}`))); });
    msg.textContent = D[0] === D[1] && D[0] === change(len, i) ? L(`Two different texts, two different numbers, but the same squares light up. They depend only on the place. Every place has its own pattern.`, `Тексты разные, числа разные, а квадратики загорелись одни и те же. Они зависят только от места. У каждого места свой узор.`) : '';
  }
  el.append(s, h('div', { class: 'qr-sides' }, rows), h('p', { class: 'qk-note' }, L('The 32 squares are the 32 bits of the check number. A lit square is a bit that has changed.', '32 квадратика — это 32 бита контрольного числа. Горит тот бит, который изменился.')), msg); draw(60);
}

/** How many ways are there to turn over e of M bits? */
export const ways = (M, e) => { let r = 1; for (let i = 0; i < e; i++) r = (r * (M - i)) / (i + 1); return r; };
export function rounded(x) {
  if (x < 1e4) return num(Math.round(x)); if (x < 1e6 && Number.isInteger(x)) return num(x); const n = Number(x.toPrecision(2)); if (n < 1e6) return num(n);
  if (n >= 1e15) { const d = Math.floor(Math.log10(n)) + 1; return L(`a number with ${d} digits`, `число из ${d} ${plural(d, 'цифры', 'цифр', 'цифр')}`); }
  const [size, en, ...ru] = [[1e12, 'trillion', 'триллион', 'триллиона', 'триллионов'], [1e9, 'billion', 'миллиард', 'миллиарда', 'миллиардов'], [1e6, 'million', 'миллион', 'миллиона', 'миллионов']].find((q) => n >= q[0]), v = n / size;
  return `${upTo(v, 1)}${NB}${RU ? (Number.isInteger(v) ? plural(v, ...ru) : ru[1]) : en}`;
}
export function never(el) {
  let size = 2048, e = 3; const dots = h('div', { class: 'qr-dots', role: 'img' }), msg = say('');
  const p = pick(L('Size of the file', 'Размер файла'), [16, 2048, 131072].map((x) => [x, bytes(x)]), size, (v) => { size = v; draw(); }), s = slider({ label: L('Wrong bits', 'Сколько битов неверны'), min: 1, max: 6, value: 3, format: (x) => num(x), oninput: (v) => { e = v; draw(); } });
  function draw() {
    const all = ways(8 * size, e), extra = e === 1 ? 0 : all / 2 ** 32, fit = 1 + extra, shown = Math.min(400, Math.round(fit)), one = fit < 1.5; dots.replaceChildren(...Array.from({ length: shown }, () => h('i')), ...(fit > 400 ? [h('b', {}, '…')] : [])); dots.classList.toggle('sure', one);
    dots.setAttribute('aria-label', one ? L('One repair fits', 'Подходит одно исправление') : L(`Repairs that fit, on average: ${rounded(fit)}`, `Подходящих исправлений в среднем: ${rounded(fit)}`));
    const A = L(`Ways to turn over ${e} of ${num(8 * size)} bits: ${rounded(all)}. `, `Способов перевернуть ${e} из ${num(8 * size)} битов: ${rounded(all)}. `);
    msg.textContent = A + (e === 1 ? L('Each of them gives a different number, so only one fits: the original.', 'Все дают разные числа, поэтому подходит только один: исходный файл.') : one ? L(`Usually only the right one fits. A wrong one joins it in ${extra < 1e-4 ? 'fewer than 1 case in 10,000' : `about 1 case in ${rounded(1 / extra)}`}.`, `Обычно подходит только верный. Ложный попадается ${extra < 1e-4 ? 'реже, чем в 1 случае из 10 000' : `примерно в 1 случае из ${rounded(1 / extra)}`}.`) : L(`Of these, on average so many fit the check number: ${rounded(fit)}. Each dot is one of them, and one dot is the original. Nothing shows which.`, `С контрольным числом в среднем сходится столько вариантов: ${rounded(fit)}. Каждая точка — один такой вариант, и только одна из них — исходный файл. Какая именно, определить невозможно.`));
  }
  el.append(p, s, dots, msg); draw();
}
