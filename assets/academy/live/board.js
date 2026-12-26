// The board of the sandbox: eight lamps that show what the program prints, line after line. A number lights the lamps that make it up
// (128 64 32 16 8 4 2 1); a text of zeros and ones lights them directly.
import { css, h, bulb, row, calm } from './kit.js';

/** What one printed line means for the lamps: eight zeros and ones, or null. */
export function read(line, n = 8) {
  const t = line.trim().replace(/[[\](),;]+/g, ' ').replace(/\s+/g, ' ').trim(); if (!t) return null;
  if (/^[01]( [01])+$/.test(t) && t.length < 2 * n) return t.split(' ').map(Number);
  if (/^[01]{2,8}$/.test(t)) return [...t].map(Number);
  if (/^(True|true)$/.test(t)) return [1]; if (/^(False|false)$/.test(t)) return [0];
  if (/^\d{1,3}$/.test(t) && Number(t) < 2 ** n) return Number(t) < 2 ? [Number(t)] : [...Number(t).toString(2).padStart(n, '0')].map(Number);
  return null;
}
export function createBoard(L) {
  const lamps = Array.from({ length: 8 }, (_, i) => bulb(2 ** (7 - i))), r = row(lamps, 'tight'), one = bulb(), big = h('span', { class: 'lv-one' }, one.el), say = h('p', { class: 'lv-caption', role: 'status' }), el = h('div', { class: 'lv lv-board' }, h('div', { class: 'lv-body wide' }, big, r.el), say);
  let turn = 0, seen = true; new IntersectionObserver((e) => { seen = e.at(-1).isIntersecting; }).observe(el); css();
  const put = (a) => { const single = a.length === 1; big.hidden = !single; r.el.hidden = single; if (single) one.set(a[0]); else { const pad = 8 - a.length; lamps.forEach((x, i) => { x.el.hidden = i < pad; x.set(i < pad ? 0 : a[i - pad]); }); } };
  const idle = () => { turn++; put([0]); say.textContent = L('Print 1 and the lamp lights up. Print 0 and it goes out.', 'Напечатай 1, и лампочка загорится. Напечатай 0, и погаснет.'); };
  idle();
  return { el, idle, async show(text) {
    const lines = String(text || '').split('\n'), shots = lines.map((t) => [t.trim(), read(t)]).filter((x) => x[1]).slice(0, 400); const me = ++turn; if (!shots.length) return idle();
    const wide = shots.some((x) => x[1].length > 1); for (let k = 0; me === turn && el.isConnected; k++) { const [t, a] = shots[k % shots.length]; put(wide && a.length === 1 ? [0, 0, 0, 0, 0, 0, 0, a[0]] : a); say.replaceChildren(L('line ', 'строка '), String((k % shots.length) + 1), ': ', h('code', { translate: 'no' }, t)); if (shots.length < 2 || calm()) return; await new Promise((ok) => setTimeout(ok, k % shots.length === shots.length - 1 ? 700 : 330)); while (!seen && me === turn) await new Promise((ok) => setTimeout(ok, 400)); }
  } };
}
