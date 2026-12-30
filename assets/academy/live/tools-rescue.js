// The things of the two recovery courses ("The mathematics of recovery" and "Deleted is not gone"): bytes as lamps, a long division in
// base 2, three checks that point at one lamp, real SHA-256 prints, a round clock with 143 hours, steps on a scale, a memory card with its
// table. Used by live/tasks/rescue-math.js and live/tasks/file-recovery.js. Every number is worked out in the page.
import { h, svg, wait, calm, bulb, css as liveCss } from './kit.js';
import { btn, btns, say, stack } from './tools.js';
const Z = '/assets/academy/zero/', times = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export function css() {
  liveCss(); if (document.querySelector('link[data-rs]')) return Promise.resolve();
  return new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/assets/academy/live/rescue.css'; l.dataset.rs = ''; l.onload = l.onerror = () => ok(); document.head.append(l); setTimeout(ok, 1500); });
}
css();
export const live = (t = '') => h('p', { class: 'rs-out', role: 'status' }, t);
export const hx = (n, w = 2) => n.toString(16).toUpperCase().padStart(w, '0');
export const num = (n, L, d = 3) => n.toLocaleString(L('en-US', 'ru-RU'), { useGrouping: L('always', 'min2'), maximumFractionDigits: d });
/** Russian endings: pl(3, 'бит', 'бита', 'битов'). */
export const pl = (n, a, b, c) => { const m = n % 100, k = n % 10; return m > 10 && m < 20 ? c : k === 1 ? a : k > 1 && k < 5 ? b : c; };
const pic = (n, cls = '') => h('img', { src: `${Z}${n}.webp`, alt: '', class: cls, draggable: 'false', decoding: 'async' });
const again = (L, f) => btn(L('start again', 'сначала'), f);
const flash = (e, cls = 'hot') => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };
/** A slider with a minus and a plus beside it. */
export function knob(L, name, { min = 0, max = 10, step = 1, value = min, fmt = String, on } = {}) {
  const b = h('b', { translate: 'no' }), i = h('input', { type: 'range', min, max, step, value, 'aria-label': name }), put = () => { b.textContent = fmt(Number(i.value)); i.setAttribute('aria-valuetext', b.textContent); }, move = (d) => { i.value = String(Number(i.value) + d * step); put(); on?.(Number(i.value)); };
  i.addEventListener('input', () => { put(); on?.(Number(i.value)); }); put();
  return { el: h('div', { class: 'rs-knob' }, h('span', {}, name, ' ', b), btn('−', () => move(-1), 'rs-sq'), i, btn('+', () => move(1), 'rs-sq')), get value() { return Number(i.value); }, set value(v) { i.value = String(v); put(); } };
}

/* ------------------------------------------------------------------------------------------------ bytes */
/** Bytes as rows of lamps, one row per disk. A press on a column counts its lamps: an odd number lights the lamp below. */
export function stripe(L, rows, { names, result, hint } = {}) {
  const out = live(), used = [[], []], sum = [0, 1].map(() => h('output', {}, '0')), res = times(8, () => bulb());
  const disk = (t, v) => h('span', { class: 'rs-disk' }, pic('computer/s/drive'), h('b', { translate: 'no' }, v), h('small', {}, t));
  const cols = times(8, (i) => { const bits = rows.map((v) => (v >> (7 - i)) & 1), lamp = bits.map((b) => { const l = bulb(); l.set(b); return h('span', {}, l.el); }), dark = h('span', { class: 'res dark' }, res[i].el); return h('button', { type: 'button', class: 'rs-xc', 'aria-label': L(`column ${i + 1}`, `столбик ${i + 1}`), onclick: (e) => { const n = bits.reduce((a, b) => a + b, 0), on = n % 2, w = 8 >> (i % 4), g = used[i >> 2]; res[i].set(on); dark.classList.remove('dark'); flash(e.currentTarget); if (on && !g.includes(w)) { g.push(w); g.sort((a, b) => b - a); } sum[i >> 2].textContent = g.length ? g.join(' + ') + (g.length > 1 ? ` = ${g.reduce((a, b) => a + b, 0)}` : '') : '0'; out.textContent = on ? L(`Column ${i + 1}: ${n} lit, an odd number. The lamp below is on.`, `Столбик ${i + 1}: горит ${n}, число нечётное. Нижняя лампа горит.`) : L(`Column ${i + 1}: ${n} lit, an even number. The lamp below stays dark.`, `Столбик ${i + 1}: горит ${n}, число чётное. Нижняя лампа не горит.`); } }, lamp, dark, h('small', {}, 8 >> (i % 4))); });
  return stack(say(hint), h('div', { class: 'rs-xor' }, h('div', { class: 'rs-xn' }, rows.map((v, i) => disk(names[i], hx(v))), disk(result, '··'), h('small', {}, L('price', 'цена'))), h('div', { class: 'rs-xq' }, h('div', {}, cols.slice(0, 4)), sum[0]), h('div', { class: 'rs-xq' }, h('div', {}, cols.slice(4)), sum[1])), out, h('p', { class: 'rs-abc', translate: 'no' }, '10 = A · 11 = B · 12 = C · 13 = D · 14 = E · 15 = F'));
}
/** Hex digits on wheels: every place has its price. */
export function hexWheels(L, n, hint) {
  const v = times(n, () => 0), price = times(n, (i) => 16 ** (n - 1 - i)), out = h('output', { class: 'lv-sum rs-sum' }), W = v.map((_, i) => { const b = h('b', { translate: 'no' }, '0'); const turn = (d) => { v[i] = (v[i] + d + 16) % 16; b.textContent = hx(v[i], 1); put(); }; return h('div', { class: 'rs-wheel' }, h('small', {}, `× ${price[i]}`), btn('+', () => turn(1), 'rs-sq'), b, btn('−', () => turn(-1), 'rs-sq')); });
  const put = () => { const p = v.map((x, i) => (x ? `${x} × ${price[i]}` : '')).filter(Boolean); out.textContent = p.length ? `${p.join(' + ')} = ${v.reduce((s, x, i) => s + x * price[i], 0)}` : '0'; }; put();
  return stack(say(hint), h('div', { class: `rs-wheels n${n}` }, W), out);
}
const glyph = (c) => (c > 32 && c < 127 ? String.fromCharCode(c) : c === 32 ? '␣' : '·');
/** Rows of bytes; under a pressed byte stands its character. */
export function dump(L, rows, hint) {
  const out = live(); return stack(say(hint), h('div', { class: 'rs-dump', translate: 'no' }, rows.map(([t, b]) => h('div', {}, h('small', {}, t), b.map((c) => { const g = h('i'); return h('button', { type: 'button', class: 'rs-byte', 'aria-label': hx(c), onclick: () => { g.textContent = glyph(c); out.textContent = c > 32 && c < 127 ? L(`${hx(c)} is the character ${glyph(c)}`, `${hx(c)} — это символ ${glyph(c)}`) : L(`${hx(c)} is not a printed character`, `${hx(c)} не соответствует печатному символу`); } }, h('b', {}, hx(c)), g); })))), out);
}
/** The ASCII table: the first digit of a code chooses the line, the second the place in it. Letters are put under the bytes one after another. */
export function ascii(L, bytes, { hint, lines = [4, 5], locked = {}, tail = '' } = {}) {
  let line = lines[0]; const got = bytes.map((_, i) => locked[i] ?? null), out = live(), tabs = h('div', { class: 'lv-btns' }), grid = h('div', { class: 'rs-asc', translate: 'no' }), slots = h('div', { class: 'rs-slots', translate: 'no' }), next = () => got.indexOf(null);
  const put = () => { const at = next(); slots.replaceChildren(...bytes.map((c, i) => h('span', { class: i === at ? 'now' : '' }, h('small', {}, hx(c)), h('b', {}, got[i] ?? ''))), tail ? h('span', {}, h('small', {}, ' '), h('b', { class: 'tail' }, tail)) : ''); tabs.replaceChildren(...lines.map((r) => btn(L(`line ${r}`, `строка ${r}`), () => { line = r; put(); }, r === line ? 'pri' : ''))); grid.replaceChildren(...times(16, (i) => { const c = line * 16 + i; return h('button', { type: 'button', class: 'rs-byte', 'aria-label': `${hx(c)} ${glyph(c)}`, onclick: () => { const k = next(); if (k < 0) return; if (c === bytes[k]) { got[k] = glyph(c); out.textContent = next() < 0 ? L('Every byte has its character.', 'Все байты прочитаны.') : ''; put(); } else out.textContent = L(`${glyph(c)} has the code ${hx(c)}, and the byte is ${hx(bytes[k])}.`, `У символа ${glyph(c)} код ${hx(c)}, а в байте ${hx(bytes[k])}.`); } }, h('b', {}, glyph(c)), h('small', {}, hx(i, 1))); })); };
  put(); return stack(say(hint), slots, tabs, grid, out, btns(again(L, () => { got.forEach((_, i) => { got[i] = locked[i] ?? null; }); out.textContent = ''; put(); })));
}
/** Files on a shelf: a press shows the first bytes (and the last ones). list: [name, first, last?] */
export function shelf(L, hint, list, top = null) {
  const bytes = (t) => h('code', { translate: 'no' }, t);
  return stack(say(hint), top ? h('p', { class: 'rs-top', translate: 'no' }, top) : null, h('div', { class: 'rs-shelf' }, list.map(([n, a, z]) => { const s = h('span', {}, h('i', {}, L('press to read', 'нажми, чтобы прочитать'))); return h('button', { type: 'button', onclick: () => s.replaceChildren(bytes(a), ...(z ? [' … ', bytes(z)] : z === false ? [] : [' …'])) }, h('b', { translate: 'no' }, n), s); })));
}
/** A real small file, eight bytes in a line. FF with a second byte is a marker. collect: the markers D0 to D9 can be pressed and are written down. */
export function reader(L, hex, { hint, collect = false, lines = 4 } = {}) {
  const B = hex.match(/../g).map((x) => parseInt(x, 16)), rows = Math.ceil(B.length / 8), box = h('div', { class: 'rs-hex', translate: 'no' }), tape = h('div', { class: 'rs-tape', translate: 'no' }), mark = (i) => i >= 0 && B[i] === 255 && (collect ? B[i + 1] >= 0xd0 && B[i + 1] <= 0xd9 : B[i + 1] > 0), got = new Set();
  const put = (r) => { box.replaceChildren(...times(lines, (k) => h('div', {}, h('small', {}, String((r + k) * 8)), times(8, (j) => { const i = (r + k) * 8 + j, m = mark(i) ? i : mark(i - 1) ? i - 1 : -1; if (i >= B.length) return h('span', { class: 'end' }, ''); return m >= 0 ? h(collect ? 'button' : 'span', { class: 'mk', ...(collect ? { type: 'button', onclick: () => { if (!got.has(m)) { got.add(m); tape.replaceChildren(...[...got].sort((a, b) => a - b).map((x) => h('span', {}, `FF ${hx(B[x + 1])}`))); } } } : {}) }, hx(B[i])) : h('span', {}, hx(B[i])); })))); };
  const s = knob(L, L('line', 'строка'), { min: 0, max: Math.max(0, rows - lines), fmt: (v) => L(`${v + 1} of ${rows - lines + 1}`, `${v + 1} из ${rows - lines + 1}`), on: put }); put(0);
  return stack(say(hint), box, s.el, collect ? tape : null);
}

/* ------------------------------------------------------------------------------------------------ checks */
export const rem = (w, g) => { const a = [...w].map(Number); for (let i = 0; i <= a.length - g.length; i++) if (a[i]) for (let j = 0; j < g.length; j++) a[i + j] ^= Number(g[j]); return a.slice(1 - g.length).join(''); };
const bitRow = (n, press, label) => { const B = times(n, (i) => h('button', { type: 'button', class: 'rs-bit', 'aria-label': label(i), onclick: () => press(i) })); return { el: h('div', { class: 'rs-bits', translate: 'no' }, B), set: (w, cls = () => '') => B.forEach((b, i) => { b.textContent = String(w[i]); b.className = `rs-bit${Number(w[i]) ? ' on' : ''} ${cls(i)}`; }) }; };
/** Long division in base 2. The divisor slides under the word: XOR where its left end meets a one, otherwise one step on. */
export function divide(L, msg, gen, { hint, zeros = 0 } = {}) {
  const k = gen.length, first = [...msg, ...'0'.repeat(zeros)].map(Number), last = first.length - k; let w, i, xors; const row = h('div', { class: 'rs-dw', translate: 'no' }), g = h('div', { class: 'rs-dg', translate: 'no' }, [...gen].map((c) => h('b', {}, c))), out = live(), done = () => i === last && !w[i];
  const cells = first.map((_, j) => { const b = h('b', { class: j >= msg.length ? 'add' : '' }); row.append(b); return b; });
  const put = () => { cells.forEach((b, j) => { b.textContent = String(w[j]); b.classList.toggle('past', j < i || done()); b.classList.toggle('rest', done() && j > last); }); g.style.transform = `translateX(${(i * 100) / k}%)`; g.classList.toggle('gone', done()); x.disabled = s.disabled = done(); if (done()) out.textContent = L('The divisor cannot go any further. What is left at the right end is the remainder.', 'Дальше делитель сдвинуть некуда. То, что осталось справа, и есть остаток.'); };
  const x = btn('XOR', () => { if (!w[i]) { out.textContent = L('There is a 0 at the left end: nothing to take away, move on.', 'Слева 0, вычитать нечего. Сдвигай делитель.'); return; } for (let j = 0; j < k; j++) w[i + j] ^= Number(gen[j]); xors++; out.textContent = L(`XOR number ${xors}: equal digits give 0, different ones give 1.`, `XOR № ${xors}: где цифры одинаковые, там 0, где разные, там 1.`); flash(g); put(); }, 'pri');
  const s = btn(L('move on →', 'сдвинуть →'), () => { if (w[i]) { out.textContent = L('There is a 1 at the left end: XOR comes first.', 'Слева 1, поэтому сначала XOR.'); return; } if (i < last) i++; out.textContent = ''; put(); });
  const reset = () => { w = [...first]; i = 0; xors = 0; out.textContent = zeros ? L(`${zeros} zeros are already added at the right.`, `Справа уже дописаны нули, их ${zeros}.`) : ''; put(); };
  cells.forEach((b) => { b.style.width = `${100 / first.length}%`; }); g.style.width = `${(100 * k) / first.length}%`; const box = h('div', { class: 'rs-div' }, row, g); box.style.maxWidth = `${first.length * 42}px`; reset(); return stack(say(hint), box, btns(x, s, again(L, reset)), out);
}
/** A word with its CRC. Flip bits by hand, or let the machine try every case with 1, 2, 3 or 4 flipped bits. */
export function crcCases(L, word, gen, hint) {
  const w0 = [...word].map(Number), w = [...w0], out = live(), tab = h('div', { class: 'rs-tab' }), R = bitRow(w.length, (i) => { w[i] ^= 1; put(); }, (i) => L(`bit ${i + 1}`, `бит ${i + 1}`)), done = new Set();
  const put = () => { R.set(w, (i) => (w[i] !== w0[i] ? 'flip' : '')); const n = w.filter((x, i) => x !== w0[i]).length, r = rem(w, gen); out.textContent = L(`Bits flipped: ${n}. Remainder: ${r}.`, `Перевёрнуто битов: ${n}. Остаток: ${r}.`); };
  const cases = (n) => { let all = 0, seen = 0; for (let m = 1; m < 2 ** w.length; m++) { const b = times(w.length, (i) => (m >> i) & 1); if (b.reduce((a, c) => a + c, 0) !== n) continue; all++; seen += rem(w0.map((x, i) => x ^ b[i]), gen).includes('1'); } return [all, seen]; };
  put(); return stack(say(hint), R.el, out, btns(times(4, (k) => btn(L(`${k + 1} ${k ? 'bits' : 'bit'}`, `${k + 1} ${pl(k + 1, 'бит', 'бита', 'битов')}`), () => { if (done.has(k)) return; done.add(k); const [a, s] = cases(k + 1); tab.append(h('p', {}, L(`${k + 1} ${k ? 'bits' : 'bit'}: ${a} cases, ${s} noticed`, `${k + 1} ${pl(k + 1, 'бит', 'бита', 'битов')}: случаев ${a}, замечено ${s}`))); }))), tab);
}
/** A damaged line. Bits can be flipped, the CRC can be bent, or the station can be asked again. */
export function damaged(L, word, gen, sent, hint) {
  const w = [...word].map(Number), out = live(), found = new Set(), k = gen.length - 1, R = bitRow(w.length, (i) => { w[i] ^= 1; put(); }, (i) => L(`bit ${i + 1}`, `бит ${i + 1}`)), shelf_ = h('div', { class: 'rs-tape', translate: 'no' });
  const put = (t = '') => { R.set(w, (i) => (i >= w.length - k ? 'tail' : '')); const r = rem(w, gen); if (!r.includes('1') && !t) found.add(w.join('')); shelf_.replaceChildren(...[...found].map((x) => h('span', {}, x))); out.textContent = `${t}${L('Remainder', 'Остаток')}: ${r}. ${!t && found.size > 1 ? L(`Lines that divide evenly: ${found.size}. Which one was sent, you cannot see from here.`, `Строк с нулевым остатком уже ${found.size}. Какую из них отправляли, отсюда не видно.`) : ''}`; };
  put(); return stack(say(hint), R.el, out, shelf_, btns(btn(L('change the CRC to fit', 'подогнать CRC'), () => { const c = rem([...w.slice(0, -k), ...times(k, () => 0)], gen); times(k, (i) => { w[w.length - k + i] = Number(c[i]); }); put(); }), btn(L('ask for the line again', 'запросить строку ещё раз'), () => { const n = [...sent].map((c) => Number(c) ^ (Math.random() < 0.06 ? 1 : 0)); n.forEach((x, i) => { w[i] = x; }); put(L('The line came once more. ', 'Строка пришла ещё раз. ')); }), btn(L('as it arrived', 'как пришла'), () => { [...word].forEach((c, i) => { w[i] = Number(c); }); put(); })));
}
export const GROUPS = { 1: [1, 3, 5, 7], 2: [2, 3, 6, 7], 4: [4, 5, 6, 7] };
export const syndrome = (w) => w.reduce((s, b, i) => (Number(b) ? s ^ (i + 1) : s), 0);
/** Seven lamps and three checks. A check looks at four lamps and says whether an even number of them is lit. edit: which positions can be turned. */
export function rings(L, word, { hint, edit = [1, 2, 3, 4, 5, 6, 7], open = false, data = false } = {}) {
  const w = [...word].map(Number), seen = new Set(open ? [1, 2, 4] : []), out = live(), odd = (p) => GROUPS[p].reduce((a, i) => a + w[i - 1], 0) % 2, lamps = w.map((b, i) => { const l = bulb(), can = edit.includes(i + 1); l.set(b); return { l, el: h(can ? 'button' : 'span', { class: `rs-pos${data && ![1, 2, 4].includes(i + 1) ? ' data' : ''}`, ...(can ? { type: 'button', 'aria-label': L(`position ${i + 1}: flip`, `позиция ${i + 1}: перевернуть`), onclick: () => { w[i] ^= 1; l.set(w[i]); put(); } } : {}) }, h('small', {}, String(i + 1)), l.el, h('b', { translate: 'no' })) }; });
  const checks = [1, 2, 4].map((p) => ({ p, el: h('button', { type: 'button', class: 'rs-check', onclick: () => { seen.add(p); put(); } }, h('span', {}, L(`check ${p}`, `проверка ${p}`)), times(7, (i) => h('i', { class: GROUPS[p].includes(i + 1) ? 'in' : '' }))) }));
  const put = () => { lamps.forEach((x, i) => { x.el.querySelector('b').textContent = String(w[i]); }); checks.forEach(({ p, el }) => { const s = seen.has(p), o = odd(p); el.classList.toggle('odd', s && !!o); el.classList.toggle('even', s && !o); el.firstChild.textContent = s ? `${p}: ${o ? L('odd', 'нечётно') : L('even', 'чётно')}` : L(`check ${p}`, `проверка ${p}`); [...el.querySelectorAll('i')].forEach((e, i) => e.classList.toggle('lit', s && GROUPS[p].includes(i + 1) && !!w[i])); }); const bad = [1, 2, 4].filter((p) => seen.has(p) && odd(p)); out.textContent = !seen.size ? '' : bad.length ? L(`An odd number of lamps in: ${bad.map((p) => `check ${p}`).join(', ')}.`, `Нечётное число ламп: ${bad.map((p) => `проверка ${p}`).join(', ')}.`) : seen.size < 3 ? L('Even so far.', 'Пока всё чётно.') : L('All three checks are even.', 'Все три проверки дают чётное число.'); };
  put(); return stack(say(hint), h('div', { class: 'rs-rings' }, h('div', { class: 'rs-lamps' }, h('span'), lamps.map((x) => x.el)), checks.map((c) => c.el)), out);
}
/** The same code with more than one fault: flip bits, then let the code repair what it believes is wrong. */
export function overload(L, sent, hint) {
  const w0 = [...sent].map(Number); let w = [...w0], fixed = -1; const out = live(), label = (i) => L(`position ${i + 1}`, `позиция ${i + 1}`), A = bitRow(7, () => {}, label), R = bitRow(7, (i) => { if (fixed >= 0) return; w[i] ^= 1; put(); }, label); A.el.classList.add('still'); for (const b of A.el.children) b.disabled = true; A.set(w0);
  const diff = () => w.map((x, i) => (x !== w0[i] ? i + 1 : 0)).filter(Boolean), put = () => { R.set(w, (i) => `${w[i] !== w0[i] ? 'flip' : ''}${i === fixed ? ' look' : ''}`); if (fixed < 0) out.textContent = L(`Flipped on the way: ${diff().length}.`, `Перевернулось по дороге: ${diff().length}.`); };
  put(); return stack(say(hint), h('div', { class: 'rs-pairrow' }, h('small', {}, L('sent', 'отправлено')), A.el, h('small', {}, L('received', 'получено')), R.el), out, btns(btn(L('let the code repair it', 'пусть код исправит'), () => { if (fixed >= 0) return; const s = syndrome(w); if (!s) { out.textContent = L('Syndrome 0: the code sees nothing to repair.', 'Синдром 0: код не видит, что исправлять.'); return; } fixed = s - 1; w[fixed] ^= 1; put(); const d = diff(); out.textContent = L(`Syndrome ${s}: the code flips position ${s}. Wrong positions now: ${d.length ? d.join(', ') : 'none'}.`, `Синдром ${s}: код переворачивает позицию ${s}. Неверные позиции теперь: ${d.length ? d.join(', ') : 'нет'}.`); }, 'pri'), again(L, () => { w = [...w0]; fixed = -1; put(); })));
}

/* ------------------------------------------------------------------------------------------------ prints */
export const sha = async (t) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
export const hexOf = (u) => [...u].map((x) => x.toString(16).padStart(2, '0')).join('');
/** The print of any text in eight pieces; a press counts a piece. unit: 'bits' or 'hex' */
export function pieces(L, unit, hint, texts) {
  const box = h('div', { class: `rs-pieces ${unit}`, translate: 'no' }), out = h('output', { class: 'lv-sum' }, '0'), used = new Set(), per = unit === 'bits' ? 32 : 8, a = h('input', { class: 'lv-in', value: texts[0], maxlength: '400', 'aria-label': L('text', 'текст') }); let me = 0;
  const P = times(8, (i) => { const b = h('button', { type: 'button', 'aria-label': L(`piece ${i + 1}`, `часть ${i + 1}`), onclick: () => { if (used.has(i)) used.delete(i); else used.add(i); b.classList.toggle('on', used.has(i)); out.textContent = used.size ? `${Array(used.size).fill(per).join(' + ')} = ${used.size * per}` : '0'; } }); box.append(b); return b; });
  async function put() { const k = ++me, u = await sha(a.value); if (k !== me) return; P.forEach((b, i) => { b.replaceChildren(...(unit === 'bits' ? times(32, (j) => h('i', { class: (u[i * 4 + (j >> 3)] >> (7 - (j & 7))) & 1 ? 'one' : '' })) : [hexOf(u.slice(i * 4, i * 4 + 4))])); }); }
  a.addEventListener('input', put); put(); return stack(say(hint), a, btns(texts.slice(1).map(([t, x]) => btn(t, () => { a.value = x; put(); }))), box, out);
}
/** Two copies side by side with their real prints. acts: [[label, (state) => void]]; state.a and state.b are { text, note } */
const size = (L, t) => { const n = new TextEncoder().encode(t).length; return L(`${n} bytes`, `${n} ${pl(n, 'байт', 'байта', 'байт')}`); };
export function twins(L, names, a, b, acts, hint) {
  const st = { a: { ...a }, b: { ...b } }, out = live(), card = (t) => { const e = { n: h('small', {}, t), x: h('p', {}), i: h('small', {}), p: h('code', { translate: 'no' }) }; e.el = h('div', { class: 'rs-copy' }, e.n, e.x, e.i, e.p); return e; }, A = card(names[0]), B = card(names[1]); let me = 0;
  async function put() { const k = ++me, [p, q] = (await Promise.all([sha(st.a.text), sha(st.b.text)])).map(hexOf); if (k !== me) return; for (const [e, s, z] of [[A, st.a, p], [B, st.b, q]]) { e.x.textContent = s.text; e.i.textContent = `${size(L, s.text)}${s.note ? `, ${s.note}` : ''}`; e.p.textContent = `${z.slice(0, 8)}…`; e.el.classList.toggle('same', p === q); } out.textContent = p === q ? L('The two prints are the same, all 256 bits.', 'Отпечатки совпадают, все 256 битов.') : L('The two prints are different.', 'Отпечатки разные.'); }
  put(); return stack(say(hint), h('div', { class: 'rs-copies' }, A.el, B.el), out, btns(acts.map(([t, f]) => btn(t, () => { f(st); put(); })), again(L, () => { st.a = { ...a }; st.b = { ...b }; put(); })));
}
/** A line of text: press a letter and it is replaced by the next one. Below stand the 256 bits of the print; those that changed light up. */
export function avalanche(L, text, hint) {
  const abc = /[А-я]/.test(text) ? 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя' : 'abcdefghijklmnopqrstuvwxyz', T = [...text], grid = h('div', { class: 'rs-256', 'aria-hidden': 'true' }, times(256, () => h('i'))), line = h('div', { class: 'rs-text', translate: 'no' }), out = live(), rule = h('div', { class: 'rs-rule', 'aria-hidden': 'true' }, h('small', {}, '0'), h('small', {}, '256')); let was = null, me = 0;
  const bits = (u) => times(256, (i) => (u[i >> 3] >> (7 - (i & 7))) & 1);
  async function put(first) { const k = ++me, now = bits(await sha(T.join(''))); if (k !== me) return; const d = first ? 0 : now.filter((x, i) => x !== was[i]).length; [...grid.children].forEach((e, i) => { e.className = `${now[i] ? 'one' : ''}${!first && now[i] !== was[i] ? ' new' : ''}`; }); was = now; if (!first) { const m = h('i'); m.style.left = `${(d / 256) * 100}%`; rule.append(m); if (rule.children.length > 16) rule.children[2].remove(); out.textContent = L(`Bits that changed: ${d} of 256.`, `Изменилось битов: ${d} из 256.`); } }
  T.forEach((c, i) => { if (c === ' ') { line.append(h('i')); return; } const b = h('button', { type: 'button', 'aria-label': L(`letter ${c}: change`, `буква ${c}: заменить`), onclick: () => { const p = abc.indexOf(T[i].toLowerCase()); T[i] = p < 0 ? String((Number(T[i]) + 1) % 10) : abc[(p + 1) % abc.length]; b.textContent = T[i]; b.classList.add('hit'); put(false); } }, c); line.append(b); });
  put(true); return stack(say(hint), line, grid, rule, out);
}
/** Names whose prints can be taken, and the line of the manifest. */
export function manifest(L, line, names, hint) {
  const row = h('div', { class: 'rs-shelf' }, names.map((n) => { const s = h('span', {}, h('i', {}, L('press: take the print', 'нажми, чтобы посчитать хеш'))); return h('button', { type: 'button', onclick: async () => { const p = hexOf(await sha(n)); for (let k = 1; k <= 8; k++) { s.replaceChildren(h('code', { translate: 'no' }, `${p.slice(0, k)}…`)); await wait(45); } } }, h('b', { translate: 'no' }, n), s); }));
  return stack(say(hint), h('p', { class: 'rs-top', translate: 'no' }, line), row);
}
/** A key number is written into a text, the print follows it. */
export function keyPrint(L, before, lines, hint) {
  const p = h('code', { class: 'rs-big', translate: 'no' }), t = h('b', { class: 'rs-big', translate: 'no' }); let me = 0; const put = async (v) => { const k = ++me, x = hexOf(await sha(before + v)); if (k !== me) return; t.textContent = before + v; p.textContent = `${x.slice(0, 8)}…`; };
  const s = knob(L, L('your key number', 'твоё число-ключ'), { min: 0, max: 142, value: 0, on: put }); put(0); return stack(say(hint), s.el, h('div', { class: 'rs-two' }, h('small', {}, L('text', 'текст')), t, h('small', {}, 'SHA-256'), p), h('div', { class: 'rs-tape', translate: 'no' }, lines.map((x) => h('span', {}, x))));
}

/* ------------------------------------------------------------------------------------------------ remainders */
export const power = (b, e, n) => { let r = 1; for (let i = 0; i < e; i++) r = (r * b) % n; return r; };
/** Every number m and what the public key makes of it. The line stands at the c that arrived. */
export function keyMap(L, { n, e, c }, hint) {
  const W = 320, H = 190, X = (m) => 10 + (m / (n - 1)) * (W - 20), Y = (v) => H - 10 - (v / (n - 1)) * (H - 20), at = svg('line', { y1: 4, y2: H - 4, class: 'at' }), dot = svg('circle', { r: 6, class: 'now' }), out = h('output', { class: 'lv-sum rs-sum', translate: 'no' });
  const box = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'rs-plot', 'aria-hidden': 'true' }, svg('line', { x1: 10, x2: W - 10, y1: Y(c), y2: Y(c), class: 'goal' }), svg('text', { x: 12, y: Y(c) - 5 }, `c = ${c}`), times(n, (m) => svg('circle', { cx: X(m).toFixed(1), cy: Y(power(m, e, n)).toFixed(1), r: 1.9 })), at, dot);
  const put = (m) => { const v = power(m, e, n); at.setAttribute('x1', X(m)); at.setAttribute('x2', X(m)); dot.setAttribute('cx', X(m)); dot.setAttribute('cy', Y(v)); out.textContent = `${m}^${e} mod ${n} = ${v}`; }, s = knob(L, 'm =', { min: 0, max: n - 1, value: 0, on: put }); put(0);
  return stack(say(hint), box, s.el, out);
}
/** Powers that are easy to get (each is the square of the one before); choose those whose exponents add up to d. */
export function powers(L, { base, exp, n }, hint) {
  const E = times(Math.floor(Math.log2(exp)) + 1, (i) => 2 ** i).reverse(), on = new Set(), a = h('output', { class: 'lv-sum rs-sum' }), b = h('output', { class: 'lv-sum rs-sum', translate: 'no' });
  const put = () => { const l = E.filter((x) => on.has(x)), s = l.reduce((x, y) => x + y, 0); a.textContent = `${L('exponent', 'степень')}: ${l.length ? l.join(' + ') + (l.length > 1 ? ` = ${s}` : '') : 0}`; b.textContent = l.length ? `${l.map((x) => power(base, x, n)).join(' × ')} mod ${n} = ${l.reduce((r, x) => (r * power(base, x, n)) % n, 1)}` : ' '; };
  put(); return stack(say(hint), h('div', { class: 'rs-pow', translate: 'no' }, E.map((x) => h('button', { type: 'button', 'aria-pressed': 'false', onclick: (ev) => { if (on.has(x)) on.delete(x); else on.add(x); ev.currentTarget.setAttribute('aria-pressed', String(on.has(x))); put(); } }, h('small', {}, `${base}^${x}`), h('b', {}, String(power(base, x, n)))))), a, b);
}
/** All numbers below p·q laid out by their remainders. Multiples of p fill one row, multiples of q one column. */
export function coprime(L, p, q, hint) {
  const T = times(p * q, () => null), grid = h('div', { class: 'rs-phi', translate: 'no', 'aria-hidden': 'true' }), out = live(), st = { p: false, q: false }; for (let x = 0; x < p * q; x++) T[(x % p) * q + (x % q)] = h('i', {}, String(x)); grid.style.gridTemplateColumns = `repeat(${q}, 1fr)`; grid.append(...T);
  const put = () => { T.forEach((e, i) => { e.className = `${st.p && Math.floor(i / q) === 0 ? 'off' : ''} ${st.q && i % q === 0 ? 'off' : ''}`; }); out.textContent = L(`Left: ${p - st.p} rows with ${q - st.q} numbers in each.`, `Осталось рядов: ${p - st.p}, в каждом чисел: ${q - st.q}.`); };
  put(); return stack(say(hint), grid, out, btns(btn(L(`remove multiples of ${p}`, `убрать кратные ${p}`), () => { st.p = !st.p; put(); }, 'pri'), btn(L(`remove multiples of ${q}`, `убрать кратные ${q}`), () => { st.q = !st.q; put(); }, 'pri')));
}

/* ------------------------------------------------------------------------------------------------ steps on a scale */
const wave = (t) => 0.5 + 0.33 * Math.sin(2 * Math.PI * t) + 0.13 * Math.sin(6 * Math.PI * t + 0.8), snap = (v, b) => (Math.min(2 ** b - 1, Math.floor(v * 2 ** b)) + 0.5) / 2 ** b;
/** Signal to noise of a full-scale sine that is rounded to b bits: measured, not looked up. */
export const snr = (b, N = 24000) => { let s = 0, e = 0; for (let i = 0; i < N; i++) { const v = 0.5 + 0.4999999 * Math.sin(i * 0.61803398875 + 0.1), d = snap(v, b) - v; s += (v - 0.5) ** 2; e += d * d; } return 10 * Math.log10(s / e); };
/** A smooth curve and its staircase. mode: 'levels' counts the steps, 'error' measures the gap, 'snr' the ratio. */
export function stairs(L, mode, { bits = 1, max = 8, goal = 0, hint } = {}) {
  const W = 340, H = 130, N = 340, X = (i) => (i / N) * W, Y = (v) => H - v * H, curve = svg('path', { class: 'curve', d: times(N + 1, (i) => `${i ? 'L' : 'M'}${X(i)} ${Y(wave(i / N)).toFixed(2)}`).join('') }), st = svg('path', { class: 'stair' }), lines = svg('g', { class: 'levels' }), box = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'rs-plot', 'aria-hidden': 'true' }, lines, curve, st), E = 60, err = svg('path', { class: 'err' }), low = mode === 'levels' ? null : svg('svg', { viewBox: `0 0 ${W} ${E}`, class: 'rs-plot low', 'aria-hidden': 'true' }, goal ? [-1, 1].map((s) => svg('line', { x1: 0, x2: W, y1: E / 2 - s * goal * 4.5, y2: E / 2 - s * goal * 4.5, class: 'goal' })) : null, err), out = live();
  const put = (b) => { const z = 2 ** b; lines.replaceChildren(...(b < 7 ? times(z, (i) => svg('line', { x1: 0, x2: W, y1: Y((i + 0.5) / z), y2: Y((i + 0.5) / z) })) : [])); st.setAttribute('d', times(N + 1, (i) => `${i ? 'L' : 'M'}${X(i)} ${Y(snap(wave(i / N), b)).toFixed(2)}`).join('')); if (low) err.setAttribute('d', times(N + 1, (i) => { const v = wave(i / N), d = (snap(v, b) - v) * (mode === 'snr' ? z * 44 : 450); return `${i ? 'L' : 'M'}${X(i)} ${(E / 2 - Math.max(-E / 2, Math.min(E / 2, d))).toFixed(2)}`; }).join('')); out.textContent = mode === 'levels' ? L(`${b} ${b === 1 ? 'bit' : 'bits'}: ${z} levels.`, `Битов: ${b}. Уровней: ${num(z, L)}.`) : mode === 'error' ? L(`${b} ${b === 1 ? 'bit' : 'bits'}: a step is ${num(100 / z, L, 4)}% of the scale, the largest error is half of it: ${num(50 / z, L, 4)}%.`, `Битов: ${b}. Шаг: ${num(100 / z, L, 4)}% шкалы. Самая большая ошибка вдвое меньше шага: ${num(50 / z, L, 4)}%.`) : L(`${b} ${b === 1 ? 'bit' : 'bits'}: the signal is ${num(snr(b), L, 0)} dB louder than the rounding noise. The error below is magnified ${num(z, L)} times.`, `Битов: ${b}. Сигнал громче шума округления на ${num(snr(b), L, 0)} дБ. Ошибка внизу увеличена в ${num(z, L)} ${pl(z, 'раз', 'раза', 'раз')}.`); };
  if (mode === 'levels') { let b = bits; put(b); return stack(say(hint), box, out, btns(btn(L('+ 1 bit', '+ 1 бит'), () => { if (b < max) put(++b); }, 'pri'), btn(L('− 1 bit', '− 1 бит'), () => { if (b > 1) put(--b); }))); }
  const s = knob(L, L('bits', 'битов'), { min: 1, max, value: bits, on: put }); put(bits); return stack(say(hint), box, low, s.el, out);
}
/** A thermometer that is cut into equal steps: every bit cuts each piece in two. */
export function thermo(L, { lo = -40, hi = 40, bits = 0, max = 4, goal = null, walk = false } = {}, hint) {
  const W = 340, H = 74, span = hi - lo, X = (t) => 24 + ((t - lo) / span) * (W - 48), cuts = svg('g', { class: 'cuts' }), warm = svg('rect', { x: X(lo), y: 18, height: 20, rx: 3, class: 'warm' }), at = svg('path', { class: 'pin', d: 'M0 15 l-6 -12 h12 z' }), got = svg('line', { y1: 14, y2: 42, class: 'got' }), box = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'rs-plot', 'aria-hidden': 'true' }, svg('rect', { x: X(lo), y: 18, width: W - 48, height: 20, rx: 3, class: 'tube' }), warm, cuts, times(span / 20 + 1, (i) => svg('text', { x: X(lo + i * 20), y: 62, class: 'mid' }, `${String(lo + i * 20).replace('-', '−')}°`)), walk ? [got, at] : null), out = live(); let b = bits;
  const deg = (x) => `${num(x, L, 4).replace('-', '−')}°`, draw = () => cuts.replaceChildren(...(b < 9 ? times(2 ** b + 1, (i) => svg('line', { x1: X(lo + (i * span) / 2 ** b), x2: X(lo + (i * span) / 2 ** b), y1: 18, y2: 38 })) : [svg('rect', { x: X(lo), y: 18, width: W - 48, height: 20 })]));
  draw(); if (walk) { const step = span / 2 ** b; let worst = 0; const read = (t) => lo + (Math.min(2 ** b - 1, Math.floor((t - lo) / step)) + 0.5) * step, put = (k, quiet) => { const t = k / 10, r = read(t), d = Math.abs(r - t); worst = Math.max(worst, d); if (quiet) return; warm.setAttribute('width', X(t) - X(lo)); at.setAttribute('transform', `translate(${X(t)} 0)`); got.setAttribute('x1', X(r)); got.setAttribute('x2', X(r)); out.textContent = L(`Outside ${deg(t)}, the station sent ${deg(r)}: off by ${deg(d)}. Largest gap so far: ${deg(worst)}.`, `На улице ${deg(t)}, станция передала ${deg(r)}. Разница ${deg(d)}, самая большая пока ${deg(worst)}.`); }, s = knob(L, L('outside', 'на улице'), { min: lo * 10, max: hi * 10, value: 33, fmt: (k) => deg(k / 10), on: put }); put(33);
    return stack(say(hint), box, s.el, out, btns(btn(L('go through the whole scale', 'пройти всю шкалу'), async () => { for (let k = lo * 10; k <= hi * 10; k++) put(k, true); if (calm()) { s.value = hi * 10; put(hi * 10); return; } for (let k = lo * 10; k <= hi * 10 && box.isConnected; k += 20) { s.value = k; put(k); await wait(24); } }, 'pri'))); }
  warm.remove(); const put = () => { draw(); out.textContent = L(`${b} ${b === 1 ? 'bit' : 'bits'}: ${2 ** b} ${b ? 'steps' : 'step'}, each ${deg(span / 2 ** b)} wide.${goal ? ` Wanted: at most ${deg(goal)}.` : ''}`, `Битов: ${b}. Шагов: ${2 ** b}, ширина каждого ${deg(span / 2 ** b)}.${goal ? ` Нужно не больше ${deg(goal)}.` : ''}`); }; put();
  return stack(say(hint), box, out, btns(btn(L('+ 1 bit: cut every piece in two', '+ 1 бит: разрезать пополам'), () => { if (b < max) { b++; put(); } }, 'pri'), btn(L('− 1 bit', '− 1 бит'), () => { if (b) { b--; put(); } })));
}
/* ------------------------------------------------------------------------------------------------ the memory card */
const loaded = {}, picture = (n) => (loaded[n] ||= new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = `${Z}${n}`; }));
const lot = (seed) => { let x = seed * 2654435761 >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; };
/** What a cluster looks like when it is read as part of a picture: a band of the photo, of the soup, or blocks of nonsense. */
export function band([kind, k = 0, n = 1], w = 236, hh = 32) {
  const c = h('canvas', { width: w, height: hh, 'aria-hidden': 'true' }), g = c.getContext('2d'); g.fillStyle = '#0b111a'; g.fillRect(0, 0, w, hh);
  if (kind === 'photo') picture('files/fr-ending.jpg').then((i) => i && g.drawImage(i, 150, 108 + (230 * k) / n, 590, 230 / n, 0, 0, w, hh));
  else if (kind === 'soup') { g.fillStyle = '#5a3a22'; g.fillRect(0, 0, w, hh); picture('crypto/s-pot.webp').then((i) => i && g.drawImage(i, 40, 18 + (170 * k) / n, 380, 170 / n, 0, 0, w, hh)); }
  else if (kind === 'text') { g.fillStyle = '#e9e1cd'; g.fillRect(0, 0, w, hh); g.fillStyle = '#2a2416'; g.font = `${Math.round(hh * 0.42)}px monospace`; g.fillText('23:10  -31.8  wind 24', 5, hh * 0.42); g.fillText('23:20  -31.9  wind 26', 5, hh * 0.88); }
  else if (kind === 'noise') { const r = lot(k + 7); for (let y = 0; y < hh; y += 8) for (let x = 0; x < w; x += 8) { const a = r(), b = 60 + r() * 140; g.fillStyle = a < 0.55 ? `rgb(${b | 0},${(b * 0.9) | 0},${(b * 0.95) | 0})` : `rgb(${(r() * 255) | 0},${(r() * 200) | 0},${(r() * 255) | 0})`; g.fillRect(x, y, 8, 8); if (r() < 0.4) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, y + (r() * 6 | 0), 8, 2); } } }
  return c;
}
const first = ([kind, k = 0]) => { if (kind === 'photo' && !k) return 'FF D8 FF E1'; if (kind === 'soup' && !k) return 'FF D8 FF E0'; if (kind === 'text') return '32 33 3A 31'; if (kind === 'zero') return '00 00 00 00'; const r = lot(k * 31 + kind.length); return times(4, () => hx(1 + ((r() * 250) | 0))).join(' '); };
/** A card with a folder, a table and clusters. acts: del, soup, format, walk. The record of a file is real: name in ASCII, first cluster. */
export function sdCard(L, { files, cells, acts = [], soup = [], hint }) {
  let F, T, D; const out = live(), folder = h('div', { class: 'rs-folder', translate: 'no' }), grid = h('div', { class: 'rs-clusters' }), mark = new Set(); let run = 0;
  const reset = () => { run++; F = files.map((f) => ({ ...f, b: [...f.name.split('.')[0].padEnd(8)].map((c) => c.charCodeAt(0)) })); T = {}; D = {}; for (const c of cells) { T[c] = 0; D[c] = ['zero']; } files.forEach((f) => f.chain.forEach((c, i) => { T[c] = f.chain[i + 1] ?? 'EOF'; D[c] = [f.what, i, f.chain.length]; })); mark.clear(); out.textContent = ''; put(); };
  const put = () => { folder.replaceChildren(h('small', {}, L('folder', 'папка')), ...(F.length ? F.map((f) => h('div', {}, h('b', { class: f.b[0] === 0xe5 ? 'gone' : '' }, hx(f.b[0])), ` ${f.b.slice(1, 4).map((x) => hx(x)).join(' ')} … `, h('span', {}, `${f.b[0] === 0xe5 ? '?' : String.fromCharCode(f.b[0])}${f.name.slice(1)}`))) : [h('div', {}, L('no records', 'записей нет'))])); grid.replaceChildren(...cells.map((c) => h('button', { type: 'button', class: `rs-cl${T[c] ? '' : ' free'}${mark.has(c) ? ' look' : ''}`, 'aria-label': L(`cluster ${c}`, `кластер ${c}`), onclick: () => { out.textContent = L(`Cluster ${c} begins with ${first(D[c])}. In the table: ${T[c] ? (T[c] === 'EOF' ? 'end of file' : `next is ${T[c]}`) : '0, free'}.`, `Кластер ${c} начинается с ${first(D[c])}. В таблице: ${T[c] ? (T[c] === 'EOF' ? 'конец файла' : `дальше ${T[c]}`) : '0, свободен'}.`); } }, band(D[c], 118, 34), h('b', { translate: 'no' }, String(c)), h('small', { translate: 'no' }, T[c] ? (T[c] === 'EOF' ? 'EOF' : `→ ${T[c]}`) : L('free', 'свободен'))))); };
  const DO = {
    del: [L('press Delete', 'нажать «Удалить»'), () => { const f = F.find((x) => x.what === 'photo'); if (!f || f.b[0] === 0xe5) return; f.b[0] = 0xe5; f.chain.forEach((c) => { T[c] = 0; }); put(); out.textContent = L('Deleted. Compare the record in the folder and look into the clusters.', 'Удалено. Сравни запись в папке и загляни в кластеры.'); }],
    soup: [L('take the soup picture', 'снять фото супа'), () => { if (F.some((f) => f.what === 'soup')) return; if (soup.some((c) => T[c])) { out.textContent = L('The clusters are taken. Delete the photo first.', 'Кластеры заняты. Сначала удали снимок.'); return; } soup.forEach((c, i) => { D[c] = ['soup', i, soup.length]; T[c] = soup[i + 1] ?? 'EOF'; }); F.push({ name: 'SOUP.JPG', what: 'soup', chain: soup, b: [83, 79, 85, 80, 32, 32, 32, 32] }); put(); out.textContent = L(`The new picture was written into clusters ${soup.join(' and ')}.`, `Новый снимок записан в кластеры ${soup.join(' и ')}.`); }],
    format: [L('quick format', 'быстрое форматирование'), () => { run++; F = []; for (const c of cells) T[c] = 0; mark.clear(); put(); out.textContent = L('Formatted. Look into the clusters: what is still there?', 'Отформатировано. Загляни в кластеры: что в них осталось?'); }],
    walk: [L('read the photo by the table', 'прочитать снимок по таблице'), async () => { const me = ++run; mark.clear(); let c = files[0].chain[0]; mark.add(c); put(); while (T[c] && T[c] !== 'EOF') { await wait(500); if (me !== run) return; c = T[c]; mark.add(c); put(); } out.textContent = T[c] === 'EOF' ? L(`Read: ${[...mark].join(', ')}. Then EOF, the photo is whole.`, `Прочитаны кластеры ${[...mark].join(', ')}, дальше EOF. Снимок собран целиком.`) : L(`FAT[${c}] = 0. The table does not say where to go after cluster ${c}.`, `FAT[${c}] = 0. Куда идти после кластера ${c}, в таблице не сказано.`); }],
  };
  reset(); return stack(say(hint), folder, grid, out, btns(acts.map((a, i) => btn(DO[a][0], DO[a][1], i ? '' : 'pri')), again(L, reset)));
}
/** A file is poured into clusters, one box after another. */
export function pour(L, { size: s, cluster = 4096 }, hint) {
  let n = 0; const box = h('div', { class: 'rs-boxes' }), out = live(), need = Math.ceil(s / cluster), go = btn(L('take one more cluster', 'взять ещё кластер'), () => { if (n < need) n++; put(); }, 'pri');
  const put = () => { const k = Math.min(s, n * cluster); while (box.children.length > n) box.lastChild.remove(); while (box.children.length < n) { const part = Math.min(cluster, s - box.children.length * cluster), i = h('i'), e = h('span', {}, i); box.append(e); void e.offsetWidth; i.style.width = `${(part / cluster) * 100}%`; } go.disabled = k >= s; out.textContent = k >= s ? L(`All ${num(s, L)} bytes have a place.`, `Все ${num(s, L)} байт разложены.`) : L(`Stored: ${num(k, L)} of ${num(s, L)} bytes.`, `Разложено ${num(k, L)} из ${num(s, L)} байт.`); };
  put(); return stack(say(hint), box, out, btns(go, again(L, () => { n = 0; put(); })));
}
/** The last cluster of a file, with a mark that can be moved to the end of the data. */
export function lastBox(L, { size: s, cluster = 4096 }, hint) {
  const d = s % cluster || cluster, fill = h('i'), at = h('u'), bar = h('div', { class: 'rs-last', 'aria-hidden': 'true' }, fill, at), out = live(); fill.style.width = `${(d / cluster) * 100}%`;
  const put = (v) => { if (Math.abs(v - d) <= 56) v = d; at.style.left = `${(v / cluster) * 100}%`; out.textContent = L(`Left of the mark: ${num(v, L)} bytes. Right of it: ${num(cluster - v, L)}.`, `Слева от метки ${num(v, L)} байт, справа ${num(cluster - v, L)}.`); }, k = knob(L, L('mark', 'метка'), { min: 0, max: cluster, step: 8, value: 0, fmt: () => '', on: put }); put(0);
  return stack(say(hint), bar, h('div', { class: 'rs-key' }, h('span', {}, h('i'), L('data of the file', 'данные файла')), h('span', {}, h('i', { class: 'e' }), L('slack', 'хвост'))), k.el, out);
}
/** One cluster filled sector by sector. */
export function sectors(L, hint) {
  let n = 0; const T = times(8, () => h('i')), box = h('div', { class: 'rs-sect', 'aria-hidden': 'true' }, T), out = live(), put = () => { T.forEach((e, i) => e.classList.toggle('on', i < n)); go.disabled = n > 7; out.textContent = n > 7 ? L('The cluster is full: 4096 bytes.', 'Кластер заполнен: 4096 байт.') : L(`Filled: ${n * 512} of 4096 bytes.`, `Заполнено ${n * 512} из 4096 байт.`); }, go = btn(L('+ one sector, 512 bytes', '+ сектор, 512 байт'), () => { if (n < 8) n++; put(); }, 'pri'); put(); return stack(say(hint), box, out, btns(go, again(L, () => { n = 0; put(); })));
}
/** A text file that grows; the disk gives only whole clusters. */
export function grow(L, hint) {
  let n = 0; const box = h('div', { class: 'rs-boxes' }), out = live(), put = () => { const k = Math.ceil(n / 4096); box.replaceChildren(...times(k, (j) => { const i = h('i'); i.style.width = `${Math.max(0.8, (Math.min(4096, n - j * 4096) / 4096) * 100)}%`; return h('span', {}, i); })); out.textContent = L(`In the file: ${num(n, L)} ${n === 1 ? 'byte' : 'bytes'}. Taken on the disk: ${num(k * 4096, L)}.`, `В файле ${num(n, L)} ${pl(n, 'байт', 'байта', 'байт')}. На диске занято ${num(k * 4096, L)}.`); }, add = (d) => () => { n = Math.min(12288, n + d); put(); };
  put(); return stack(say(hint), box, out, btns(btn(L('+ one letter', '+ одна буква'), add(1), 'pri'), btn(L('+ 1000 letters', '+ 1000 букв'), add(1000)), again(L, () => { n = 0; put(); })));
}
/** A card that is cut in two again and again; every piece is drawn. */
export function cutCard(L, hint) {
  let k = 0; const c = h('canvas', { width: 512, height: 512, class: 'rs-cut', 'aria-hidden': 'true' }), g = c.getContext('2d'), out = live(), size_ = () => { const kib = 2 * 1024 * 1024 / 2 ** k; return kib >= 1048576 ? `${kib / 1048576} ${L('GiB', 'ГиБ')}` : kib >= 1024 ? `${kib / 1024} ${L('MiB', 'МиБ')}` : `${kib} ${L('KiB', 'КиБ')}`; };
  const put = () => { const a = 2 ** Math.ceil(k / 2), b = 2 ** Math.floor(k / 2), w = 512 / a, q = 512 / b, gap = Math.min(3, Math.min(w, q) * 0.25); g.fillStyle = '#0a1018'; g.fillRect(0, 0, 512, 512); for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) { g.fillStyle = (x + y) % 2 ? '#3f6fa8' : '#4f86c6'; g.fillRect(x * w + gap / 2, y * q + gap / 2, w - gap, q - gap); } out.textContent = L(`Cuts: ${k}. Pieces: ${num(2 ** k, L)}, each ${size_()}.`, `Разрезов: ${k}. Кусков: ${num(2 ** k, L)}, в каждом ${size_()}.`); one.disabled = four.disabled = k >= 16; };
  const one = btn(L('cut in two', 'разрезать пополам'), () => { k = Math.min(16, k + 1); put(); }, 'pri'), four = btn(L('4 more cuts', 'ещё 4 раза'), () => { k = Math.min(16, k + 4); put(); }); put(); return stack(say(hint), c, out, btns(one, four, again(L, () => { k = 0; put(); })));
}
/** A lost first letter: press letters until the word is right. */
export function letterFix(L, rest, hint) { const w = h('div', { class: 'rs-word', translate: 'no' }, h('b', {}, '?'), rest); return stack(say(hint), w, h('div', { class: 'rs-abcd', translate: 'no' }, [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => h('button', { type: 'button', onclick: () => { w.firstChild.textContent = c; flash(w.firstChild); } }, c)))); }
/** What happens to a deleted photo while the disk is being used. acts: [label, clusters written, words] */
export function survive(L, acts, hint) {
  const N = 24, P = [3, 4, 5, 11, 12, 13], used = [0, 1, 7, 8, 16, 17]; let S; const out = live(), grid = h('div', { class: 'rs-free', 'aria-hidden': 'true' }), put = () => grid.replaceChildren(...S.map((s) => { const e = h('span', { class: s[0] }); if (s[0] === 'photo') e.append(band(s, 60, 26)); return e; }));
  const reset = () => { S = times(N, (i) => (P.includes(i) ? ['photo', P.indexOf(i), 6] : used.includes(i) ? ['used'] : ['free'])); put(); out.textContent = L('The photo lies in 6 clusters. All of them count as free.', 'Снимок лежит в 6 кластерах. Все они считаются свободными.'); };
  const go = (n, t) => () => { reset(); const room = S.map((s, i) => (s[0] === 'used' ? -1 : i)).filter((i) => i >= 0); for (let k = 0; k < n && room.length; k++) S[room.splice((Math.random() * room.length) | 0, 1)[0]] = ['new']; put(); out.textContent = `${t} ${L(`Clusters of the photo left: ${S.filter((s) => s[0] === 'photo').length} of 6.`, `От снимка осталось кластеров: ${S.filter((s) => s[0] === 'photo').length} из 6.`)}`; };
  reset(); return stack(say(hint), grid, out, btns(acts.map(([t, n, w]) => btn(t, go(n, w)))));
}
/** The table of the file system. Every cluster names the next one; press them in order. */
export function chainWalk(L, { start, fat, from = 2, to = 10 }, hint) {
  const path = [], out = live(), tape = h('div', { class: 'rs-tape', translate: 'no' }), C = {}, grid = h('div', { class: 'rs-fat', translate: 'no' }, times(to - from + 1, (i) => { const n = from + i, b = h('button', { type: 'button', 'aria-label': L(`cluster ${n}`, `кластер ${n}`), onclick: () => step(n) }, h('small', {}, `FAT[${n}]`), h('b', {}, fat[n] ? String(fat[n]) : '0')); C[n] = b; return b; }));
  const put = () => { for (const n in C) { C[n].classList.toggle('on', path.includes(Number(n))); C[n].classList.toggle('now', path.at(-1) === Number(n)); } tape.replaceChildren(...path.map((n) => h('span', {}, String(n)))); }, step = (n) => { const last = path.at(-1), want = path.length ? fat[last] : start; if (want === 'EOF') { out.textContent = L('EOF: the file is over. Count the clusters below.', 'EOF: файл закончился. Кластеры файла выписаны внизу.'); return; } if (n !== want) { out.textContent = path.length ? L(`FAT[${last}] = ${want}. That is the next cluster.`, `FAT[${last}] = ${want}. Это и есть номер следующего кластера.`) : L(`The file begins at cluster ${start}.`, `Файл начинается с кластера ${start}.`); return; } path.push(n); put(); out.textContent = fat[n] === 'EOF' ? L(`FAT[${n}] = EOF, the end of the file.`, `FAT[${n}] = EOF, это конец файла.`) : ''; }; put();
  return stack(say(hint), grid, tape, out, btns(again(L, () => { path.length = 0; out.textContent = ''; put(); })));
}
/** The carving program copies clusters in a row; beside it the way the table would have shown. */
export function carve(L, hint) {
  const D = { 20: ['photo', 0, 3], 21: ['photo', 1, 3], 22: ['noise', 22], 23: ['noise', 23], 40: ['photo', 2, 3] }, view = h('div', { class: 'rs-view', 'aria-hidden': 'true' }), row = h('div', { class: 'rs-row' }), out = live(); let took = [];
  const E = Object.keys(D).map((c) => { const e = h('span', {}, h('b', { translate: 'no' }, c)); row.append(e); return [Number(c), e]; }), put = () => { E.forEach(([c, e]) => e.classList.toggle('on', took.includes(c))); view.replaceChildren(...times(3, (i) => (took[i] ? band(D[took[i]], 300, 40) : h('span')))); out.textContent = took.length ? L(`Copied: ${took.join(', ')}.`, `Скопированы кластеры: ${took.join(', ')}.`) : L('The photo needs 3 clusters.', 'Снимку нужно 3 кластера.'); };
  put(); return stack(say(hint), row, view, out, btns(btn(L('copy the next one in a row', 'копировать следующий подряд'), () => { if (took.includes(40)) took = []; if (took.length < 3) took.push(20 + took.length); put(); }, 'pri'), btn(L('by the chain 20, 21, 40', 'по цепочке 20, 21, 40'), () => { took = [20, 21, 40]; put(); }), again(L, () => { took = []; put(); })));
}
const SIG = [['FF D8 FF', 'JPEG'], ['89 50 4E 47', 'PNG'], ['25 50 44 46', 'PDF'], ['50 4B 03 04', 'ZIP']];
/** After a format: the table is empty, and the clusters are read one by one. */
export function scan(L, heads, hint) {
  let at = -1; const E = heads.map(([n, b]) => { const s = h('small', {}), c = h('code', { translate: 'no' }, '·· ·· ·· ··'); return { n, b, s, c, el: h('div', {}, h('b', { translate: 'no' }, String(n)), c, s) }; }), go = btn(L('read the next cluster', 'прочитать следующий кластер'), () => { if (at >= E.length - 1) return; const e = E[++at]; e.c.textContent = e.b; const k = SIG.find(([s]) => e.b.startsWith(s)); e.s.textContent = k ? k[1] : '—'; E.forEach((x) => x.el.classList.toggle('now', x === e)); if (k) e.el.classList.add('hit'); go.disabled = at === E.length - 1; }, 'pri');
  return stack(say(hint), h('p', { class: 'rs-top' }, L('table: empty, folder: empty', 'таблица пуста, папка пуста')), h('div', { class: 'rs-scan' }, E.map((e) => e.el)), btns(go, again(L, () => { at = -1; go.disabled = false; E.forEach((e) => { e.c.textContent = '·· ·· ·· ··'; e.s.textContent = ''; e.el.className = ''; }); })));
}
/** Copies of a photo and troubles that may come. copies: [name, sprite, tags]; troubles: [name, tag that dies] */
export function backups(L, copies, troubles, hint) {
  const on = new Set([0]), out = live(); let dead = null; const B = copies.map(([n, p], i) => h('button', { type: 'button', class: 'rs-place', onclick: () => { dead = null; if (on.has(i)) on.delete(i); else on.add(i); put(); } }, pic(p), h('span', {}, n))), put = () => { B.forEach((b, i) => { const x = on.has(i), d = x && dead && copies[i][2].includes(dead); b.setAttribute('aria-pressed', String(x)); b.classList.toggle('dead', !!d); }); if (!dead) out.textContent = L(`Copies of the photo: ${on.size}.`, `Копий снимка: ${on.size}.`); };
  put(); return stack(say(hint), h('div', { class: 'rs-places' }, B), out, btns(troubles.map(([t, tag]) => btn(t, () => { dead = tag; put(); const n = [...on].filter((i) => !copies[i][2].includes(tag)).length; out.textContent = n ? L(`Copies that survived: ${n}. The photo is safe.`, `Уцелело копий: ${n}. Снимок спасён.`) : L('No copy survived. The photo is gone.', 'Не уцелело ни одной копии. Снимка больше нет.'); }))));
}
export { h, svg, wait, calm, bulb, btn, btns, say, stack, times, pic, again, flash };
