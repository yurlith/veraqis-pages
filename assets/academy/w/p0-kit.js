// Shared parts of the post-quantum widgets (courses pqc-zero and pq-seals), on top of the bench of "Cryptography from zero".
import { bench as base, svg, buzz, calm, wait } from './c0-kit.js';
export * from './c0-kit.js';
const P = '/assets/academy/zero/pqc/';
/** 2,272 in English, 2272 in Russian (a gap only from five digits on). */
export const thin = (n, o) => n.toLocaleString(o.lang === 'ru' ? 'ru-RU' : 'en-US', { useGrouping: o.lang === 'ru' ? 'min2' : 'always' });
export const pp = (n) => `${P}s-${n}.webp`;
export function bench(...a) { if (!document.querySelector('link[data-p0]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `${P}p0.css`; l.dataset.p0 = ''; document.head.append(l); } return base(...a); }
export const focus = (ui) => (ui.tools.querySelector('button:not(:disabled),input') || ui.stage.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
/** A question with buttons: right is the number of the right one, no(i) says why the others are not. */
export function ask(ui, items, right, ok, no) { ui.use(...items.map((t, i) => ui.btn(t, () => { if (i === right) ok(); else { ui.no(typeof no === 'function' ? no(i) : no); buzz(20); } }))); focus(ui); }
export const wheels = (ui, n) => ui.h('div', { class: 'p0-wheels', 'aria-hidden': 'true' }, Array.from({ length: n }, (_, i) => ui.h('b', {}, String((i * 7 + 3) % 10))));
/** Counts a number up in an element. */
export async function run(el, to, o, ms = 900) { const t0 = performance.now(); if (calm()) { el.textContent = thin(to, o); return; } await new Promise((r) => { const f = (t) => { const k = Math.min(1, (t - t0) / ms); el.textContent = thin(Math.round(to * k ** 3), o); if (k < 1 && el.isConnected) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); }); el.textContent = thin(to, o); }
/** A clock with any number of hours. go(from, steps) walks, mark(list) paints hours, pick(fn) makes the hours pressable. */
export function clock(o, hours, { every = 1, label = '' } = {}) {
  const at = (i, r) => { const a = (i / hours) * 2 * Math.PI - Math.PI / 2; return [100 + r * Math.cos(a), 100 + r * Math.sin(a)]; }, face = svg('g'), hand = svg('g', { class: 'p0-hand' }, svg('path', { d: 'M97.4 108 L98.6 34 L100 26 L101.4 34 L102.6 108 Z' })), out = svg('text', { x: 100, y: 140, class: 'p0-at' });
  const dots = Array.from({ length: hours }, (_, i) => { const [x, y] = at(i, 80), [a, b] = at(i, 93), [c, d] = at(i, 90), big = i % every === 0; const g = svg('g', { 'data-i': i }, svg('line', { x1: a, y1: b, x2: c, y2: d }), svg('circle', { cx: x, cy: y, r: hours > 24 ? 6 : 11 }), big ? svg('text', { x, y: y + 0.5, class: hours > 24 ? 'sm' : '', text: String(i) }) : null); face.append(g); return g; });
  const el = svg('svg', { viewBox: '0 0 200 200', class: 'p0-clock', role: 'img', 'aria-label': label }, svg('circle', { cx: 100, cy: 100, r: 97, class: 'rim' }), face, hand, svg('circle', { cx: 100, cy: 100, r: 5, class: 'pin' }), out); let turn = 0;
  const put = (v) => { hand.style.transform = `rotate(${v * 360}deg)`; };
  const api = { el, dots, set(i) { turn = i / hours; put(turn); out.textContent = String(((i % hours) + hours) % hours); }, async go(steps, ms = 420) { const from = Math.round(turn * hours); turn = (from + steps) / hours; put(turn); await wait(ms); out.textContent = String((((from + steps) % hours) + hours) % hours); }, mark(list, cls = 'on') { dots.forEach((d, i) => d.classList.toggle(cls, list.includes(i))); },
    pick(fn) { dots.forEach((d, i) => { d.classList.add('can'); d.setAttribute('role', 'button'); d.setAttribute('tabindex', '0'); d.setAttribute('aria-label', String(i)); const f = () => fn(i, d); d.onclick = f; d.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } }; }); }, free() { dots.forEach((d) => { d.classList.remove('can'); d.onclick = d.onkeydown = null; d.removeAttribute('tabindex'); d.removeAttribute('role'); }); } };
  api.set(0); return api;
}
/** A labelled slider. */
export function slider(ui, name, min, max, value, unit, change) { const b = ui.h('b'), i = ui.h('input', { type: 'range', min: String(min), max: String(max), value: String(value), step: '1' }), put = () => { b.textContent = unit(Number(i.value)); i.setAttribute('aria-valuetext', b.textContent); }; i.addEventListener('input', () => { put(); change(Number(i.value)); }); put(); return { el: ui.h('label', { class: 'p0-slide' }, ui.h('span', {}, name, ' ', b), i), get value() { return Number(i.value); }, set value(v) { i.value = String(v); put(); }, input: i }; }
/** − number + */
export function stepper(ui, name, min, max, value, change) { let v = value; const b = ui.h('b', { 'aria-live': 'polite' }, String(v)), set = (d) => { v = Math.max(min, Math.min(max, v + d)); b.textContent = String(v); buzz(6); change(v); }; return { el: ui.h('div', { class: 'p0-step' }, ui.h('span', {}, name), ui.btn('−', () => set(-1)), b, ui.btn('+', () => set(1))), get value() { return v; } }; }
export const plural = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a > 1 && a < 5 && (b < 12 || b > 14) ? few : many; };
