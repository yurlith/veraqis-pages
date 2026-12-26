// Tools for the questions about cipher, keys and seals. All numbers are toy-sized.
import { h, svg, wait, calm, bulb, toggle, digits, tags, dial } from './kit.js';
import { btn, btns, say, stack, gate } from './tools.js';
const C = '/assets/academy/zero/crypto/s-', times = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export const pic = (n, cls = '') => h('img', { src: `${C}${n}.webp`, alt: '', class: cls, draggable: 'false', decoding: 'async' });
export const RU = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ', EN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', abcOf = (t) => (/[А-ЯЁ]/.test(t) ? RU : EN);

/** A text, a number of steps, the shifted text. The learner turns the number. */
export function shifter(L, text, { hint, dir = 1, max = 5, start = 0 } = {}) {
  const A = abcOf(text), a = tags(), b = tags(), n = digits('small'); let k = start; a.set(text); const put = () => { n.set(k > 0 ? `+${k}` : String(k)); b.set([...text].map((c) => { const p = A.indexOf(c); return p < 0 ? c : A[(p + k + 3 * A.length) % A.length]; }).join('')); }; put();
  return stack(say(hint), a.el, h('div', { class: 'lv-row lv-turn' }, btn(L('− one step', '− шаг'), () => { if (k > -max) k--; put(); }, dir < 0 ? 'pri' : ''), h('span', { class: 'lv-key' }, pic('key'), n.el), btn(L('+ one step', '+ шаг'), () => { if (k < max) k++; put(); }, dir > 0 ? 'pri' : '')), b.el);
}
/** The alphabet as a street; a finger walks along it. */
export function walk(L, A, from, hint) {
  let at = A.indexOf(from), n = 0; const st = h('div', { class: 'lv-abc', translate: 'no' }, [...A].map((c) => h('b', {}, c))), out = h('output', { class: 'lv-sum' }); const put = () => { [...st.children].forEach((e, i) => { e.classList.toggle('now', i === at); e.classList.toggle('from', i === A.indexOf(from)); }); out.textContent = L(`steps: ${n}`, `шагов: ${n}`); }; put();
  return stack(say(hint), st, out, btns(btn(L('one step forward', 'шаг вперёд'), () => { at = (at + 1) % A.length; n++; put(); }, 'pri'), btn(L('start again', 'сначала'), () => { at = A.indexOf(from); n = 0; put(); })));
}
/** A lock with wheels: tries one combination after the other. */
export function wheels(L, n, { hint, clock = 0, add = false, average = false } = {}) {
  let k = n, tries = 0, code = 0, at = -1, run = 0, runs = []; const w = h('div', { class: 'lv-row lv-wheels', translate: 'no' }), pad = h('span', { class: 'lv-pic pad' }, pic('padlock-shut')), out = h('output', { class: 'lv-sum' }), extra = h('p', { class: 'lv-hint' });
  const put = () => { const t = String(Math.max(0, at)).padStart(k, '0').slice(-k); w.replaceChildren(...[...t].map((c) => h('b', {}, c))); out.textContent = L(`tries: ${tries}`, `попыток: ${tries}`); if (clock) { const s = tries * clock; extra.textContent = L(`time gone: ${Math.floor(s / 60)} min ${s % 60} s`, `прошло: ${Math.floor(s / 60)} мин ${s % 60} с`); } }, fresh = () => { run++; tries = 0; at = -1; code = average ? Math.floor(Math.random() * 10 ** k) : 10 ** k - 1; pad.replaceChildren(pic('padlock-shut')); put(); }, open = () => { pad.replaceChildren(pic('padlock-open')); if (average) { runs.push(tries); extra.textContent = L(`average of ${runs.length} locks: ${Math.round(runs.reduce((a, b) => a + b, 0) / runs.length)}`, `в среднем за ${runs.length} замк.: ${Math.round(runs.reduce((a, b) => a + b, 0) / runs.length)}`); } };
  const go = (m) => { for (let i = 0; i < m && at < code; i++) { at++; tries++; } put(); if (at >= code) { open(); return true; } return false; }; const all = async () => { const me = ++run; if (at >= code) { fresh(); run = me; } const step = Math.max(1, Math.round(10 ** k / 45)); while (me === run && w.isConnected && !go(step)) await wait(38); };
  fresh(); return stack(say(hint), h('div', { class: 'lv-row lv-lockrow' }, pad, w), out, clock || average ? extra : null, btns(btn(L('next try', 'следующая попытка'), () => { run++; if (at >= code) fresh(); else go(1); }, average ? '' : 'pri'), k > 1 || add || average ? btn(average ? L('try them all', 'перебирать') : L('all of them', 'перебрать все'), all, average ? 'pri' : '') : null, add ? btn(L('+ one wheel', '+ колёсико'), () => { k = k >= 4 ? 1 : k + 1; fresh(); }) : null, btn(L('start again', 'сначала'), () => { runs = []; fresh(); })));
}
/** A text whose letters can be counted: press one and all its twins light up. */
export function letters(L, text, hint) { const el = tags('keys'), out = h('output', { class: 'lv-sum' }), seen = new Map(), log = h('div', { class: 'lv-tallies', translate: 'no' }); el.el.replaceChildren(...[...text].map((c) => (c === ' ' ? h('i', { class: 'gap' }) : h('button', { type: 'button', class: 'lv-letter', onclick: () => { let n = 0; for (const b of el.el.children) { const hit = b.textContent === c; b.classList.toggle('hit', hit); n += hit; } seen.set(c, n); out.textContent = `${c}: ${n}`; log.replaceChildren(...[...seen].map(([x, m]) => h('span', {}, h('b', {}, x), h('i', {}, '|'.repeat(m))))); } }, c)))); out.textContent = ' '; return stack(say(hint), el.el, out, log); }
/** Two rows of lamps and the switch between them. fix: the rows that cannot be turned. */
export function xor(L, a, b, { names, hint, turn = false } = {}) {
  const n = a.length, A = [...a].map(Number), Bb = turn ? Array(n).fill(0) : [...b].map(Number), out = Array(n).fill(null), nm = names || [L('message', 'сообщение'), L('key', 'ключ'), L('result', 'итог')], mk = (v) => v.map((x) => { const l = bulb(); if (x != null) l.set(x); return l; }), ra = mk(A), rb = mk(Bb), rc = mk(out);
  const calc = (i) => { out[i] = A[i] ^ Bb[i]; rc[i].set(out[i]); rc[i].el.parentElement?.classList.remove('dark'); };
  const cols = times(n, (i) => h('button', { type: 'button', class: 'lv-tap lv-xcol', 'aria-label': L(`column ${i + 1}`, `столбик ${i + 1}`), onclick: () => { if (turn) { Bb[i] ^= 1; rb[i].set(Bb[i]); } calc(i); } }, ra[i].el, rb[i].el, h('span', { class: turn ? '' : 'dark' }, rc[i].el)));
  if (turn) times(n, calc); return stack(say(hint || L('Press a column: the same gives dark, different gives light.', 'Нажми на столбик: одинаково — не горит, по-разному — горит.')), h('div', { class: `lv-xor${n > 4 ? ' eight' : ''}` }, h('div', { class: 'lv-xnames' }, nm.map((x) => h('small', {}, x))), h('div', { class: 'lv-row' }, cols)));
}
/** The clock as a tool. moves: [[label, steps or (position) => steps, repeats]]. */
export function clock(L, { hours, at = 0, moves, hint, count = null, names = null }) {
  const d = dial(), out = h('output', { class: 'lv-sum' }), wrap = h('div', { class: 'lv-clockbox' }, d.el); let p = at, n = 0, sum = 0, busy = false; const put = () => { out.textContent = count ? count(n, p, sum) : `${names ? names[p] : p}`; }; const reset = () => { p = at; n = 0; sum = 0; d.set({ hours, at }); if (names) d.el.querySelectorAll('text').forEach((t, i) => { t.textContent = names[i]; t.setAttribute('x', t.getAttribute('x') * 0.88); t.setAttribute('y', (t.getAttribute('y') - 2.4) * 0.9 + 2); }); put(); }; reset();
  return stack(say(hint), wrap, out, btns(moves.map(([t, s], i) => btn(t, async () => { if (busy) return; busy = true; const k = typeof s === 'function' ? s(p) : s; await d.go(k, Math.min(900, 260 + 26 * k)); p = (p + k) % hours; n++; sum += k; put(); busy = false; }, i ? '' : 'pri')), btn(L('start again', 'сначала'), () => { if (!busy) reset(); })));
}
export const mult = (f, N) => (p) => (((p * f) % N) - p + N) % N || (p * f >= N ? N : 0);
/** A calculation in steps, one press each. */
export function chain(L, hint, steps) { const box = h('ol', { class: 'lv-chain', translate: 'no' }); let k = 0; const go = btn(L('next step', 'следующий шаг'), () => { if (k < steps.length) box.append(h('li', {}, steps[k++])); go.disabled = k >= steps.length; }, 'pri'); return stack(say(hint), box, btns(go, btn(L('start again', 'сначала'), () => { k = 0; box.replaceChildren(); go.disabled = false; }))); }
/** Letters with their number and their place: press one to add it. */
export function places(L, items, { hint, plain = false }) { let sum = 0; const parts = [], out = h('output', { class: 'lv-sum' }, '0'); return stack(say(hint), h('div', { class: 'lv-row lv-places', translate: 'no' }, items.map(([c, v], i) => h('button', { type: 'button', class: 'lv-peg open', onclick: (e) => { if (e.currentTarget.classList.contains('done')) return; e.currentTarget.classList.add('done'); const x = plain ? v : v * (i + 1); sum += x; parts.push(plain ? `${v}` : `${v}×${i + 1}`); out.textContent = `${parts.join(' + ')} = ${sum}`; } }, h('b', {}, c), h('small', {}, plain ? `${v}` : `${v} × ${i + 1}`)))), out); }
export { h, svg, wait, calm, bulb, toggle, digits, tags, dial, btn, btns, say, stack, gate };
