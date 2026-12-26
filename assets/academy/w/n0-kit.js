// Shared parts of the "Networks and security from zero" widgets: the numbered steps of k0-kit.js and the toy network of live/net.js.
import { stepper, kit as base, calm, wait } from './k0-kit.js';
import * as net from '../live/net.js';
export { stepper, calm, wait, net };
export function kit(o) {
  const { h, L } = o, K = base(o);
  K.mid = (...x) => h('div', { class: 'k0-row mid' }, x);
  // one right answer among several; a wrong one gets its own words. list: [text, note for a wrong pick | null for the right one]
  K.ask = (c, list, after) => K.mid(K.choices(list.map(([t, why], i) => [t, i]), (i) => { if (c.won) return; const why = list[i][1]; if (why) c.note(why, 'bad'); else { after?.(); c.win(); } }));
  K.slide = (label, min, max, v, on, unit = '') => { const b = h('b', {}, `${v}${unit}`), i = h('input', { type: 'range', min: String(min), max: String(max), value: String(v), 'aria-label': label, oninput: () => { b.textContent = `${i.value}${unit}`; on(Number(i.value)); } }), w = h('label', { class: 'n0-slide' }, h('span', {}, label, ' ', b), i); w.input = i; return w; };
  // tiles with a picture and words
  K.things = (list, press) => { const E = list.map((t, i) => h(press ? 'button' : 'div', { class: 'n0-thing', ...(press ? { type: 'button', 'aria-pressed': 'false', onclick: () => press(i, E[i]) } : {}) }, t.pic ? net.img(t.pic) : null, h('span', {}, t.name), t.sub ? h('small', {}, t.sub) : null)); return { el: h('div', { class: 'n0-things' }, E), list: E, mark(i, cls, on = true) { E[i].classList.toggle(cls, on); if (press) E[i].setAttribute('aria-pressed', String(on)); } }; };
  K.pic = (n, cls = '') => h('span', { class: `n0-pic ${cls}` }, net.img(n));
  K.say = () => { const p = net.say(); p.setAttribute('role', 'status'); return p; };
  return K;
}
