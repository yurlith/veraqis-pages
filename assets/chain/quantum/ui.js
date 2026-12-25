// Small helpers shared by the scenes: building elements, numbers in both languages, controls.
export const RU = document.documentElement.lang === 'ru';
export const L = (en, ru) => (!RU ? en : typeof ru === 'string' ? ru.replace(/ — /g, '\u00a0— ') : ru);
export const NB = '\u00a0';
export const num = (x, d = 0) => new Intl.NumberFormat(RU ? 'ru-RU' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(x);
export const upTo = (x, d) => new Intl.NumberFormat(RU ? 'ru-RU' : 'en-US', { maximumFractionDigits: d }).format(x);
/** A share as text; very small chances become "1 in 8,103". */
export function share(p) {
  if (p <= 0) return `0${RU ? NB : ''}%`;
  if (p < 1e-7) return L('practically 0%', `практически 0${NB}%`);
  if (p < 0.002) { const n = 1 / p, r = n < 1e5 ? Math.round(n) : Number(n.toPrecision(2)); return L(`1${NB}in${NB}${num(r)}`, `1${NB}из${NB}${num(r)}`); }
  return `${num(p * 100, p >= 0.9995 ? 0 : p >= 0.01 ? 1 : 2)}${RU ? NB : ''}%`;
}
export const plural = (n, one, few, many) => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many; };
export function time(t) {
  const u = L(['s', 'min', 'h'], ['с', 'мин', 'ч']);
  if (t < 9.95) return `${upTo(t, 1)}${NB}${u[0]}`;
  t = Math.round(t);
  if (t < 60) return `${t}${NB}${u[0]}`;
  if (t < 3600) return `${Math.floor(t / 60)}${NB}${u[1]}${t % 60 ? ` ${t % 60}${NB}${u[0]}` : ''}`;
  t = Math.round(t / 60);
  return `${Math.floor(t / 60)}${NB}${u[2]}${t % 60 ? ` ${t % 60}${NB}${u[1]}` : ''}`;
}
const motion = matchMedia('(prefers-reduced-motion: reduce)');
export const calm = () => motion.matches;
const pool = new Uint32Array(1024); let left = 0;
export const rnd = () => { if (!left) { crypto.getRandomValues(pool); left = pool.length; } return pool[--left] / 4294967296; };

const SVG = 'http://www.w3.org/2000/svg';
function build(el, attrs, kids) {
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string' && !(el instanceof SVGElement)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((x) => x != null && x !== false));
  return el;
}
export const h = (tag, attrs, ...kids) => build(document.createElement(tag), attrs, kids);
export const s = (tag, attrs, ...kids) => build(document.createElementNS(SVG, tag), attrs, kids);
export const go = (text, onclick, extra = {}) => h('button', { type: 'button', class: 'qk-btn go', onclick, ...extra }, text);
export const alt = (text, onclick, extra = {}) => h('button', { type: 'button', class: 'qk-btn', onclick, ...extra }, text);
export const say = (text) => h('p', { class: 'qk-say', role: 'status', 'aria-live': 'polite' }, text);

let uid = 0;
/** One choice out of a few: native radio buttons, so arrow keys work. */
export function pick(label, options, value, onchange) {
  const name = `qk-r${++uid}`, inputs = options.map(([v]) => h('input', { type: 'radio', name, value: String(v), checked: v === value, onchange: () => onchange(v) }));
  const el = h('fieldset', { class: 'qk-pick' }, h('legend', {}, label), h('div', {}, options.map(([, text], i) => h('label', {}, inputs[i], h('span', {}, text)))));
  el.set = (v) => inputs.forEach((x, i) => { x.checked = options[i][0] === v; });
  return el;
}
export function slider({ label, min, max, step = 1, value, format = String, oninput }) {
  const id = `qk-s${++uid}`, out = h('output', { for: id }), input = h('input', { type: 'range', id, min: String(min), max: String(max), step: String(step), value: String(value) });
  const show = () => { out.textContent = format(Number(input.value)); input.setAttribute('aria-valuetext', out.textContent); };
  input.addEventListener('input', () => { show(); oninput(Number(input.value)); });
  const el = h('div', { class: 'qk-slider' }, h('label', { for: id }, label), out, input);
  el.set = (v, o = {}) => { if (o.max) input.max = String(o.max); input.value = String(v); show(); };
  Object.defineProperty(el, 'value', { get: () => Number(input.value) });
  show();
  return el;
}
export const tile = (label) => { const b = h('b', {}, '–'), sm = h('span', {}, label); const el = h('div', { class: 'qk-tile' }, sm, b); el.set = (v) => { b.textContent = v; }; el.label = (v) => { sm.textContent = v; }; return el; };
/** Run fn(progress 0…1) for ms milliseconds; with reduced motion only the final frame. Returns a stop function. */
export function animate(ms, fn, done = () => {}) {
  if (calm()) { fn(1); done(); return () => {}; }
  let id, t0; const f = (t) => { t0 ??= t; const k = Math.min(1, (t - t0) / ms); fn(k); if (k < 1) id = requestAnimationFrame(f); else done(); };
  id = requestAnimationFrame(f);
  return () => cancelAnimationFrame(id);
}
/** Canvas that keeps its drawing sharp at every width. */
export function stage(draw, attrs) {
  const c = h('canvas', { role: 'img', ...attrs }), ctx = c.getContext('2d');
  const fit = () => { const w = c.clientWidth, d = Math.min(3, devicePixelRatio || 1); if (!w) return; const W = Math.round(w * d); if (c.width !== W) { c.width = W; c.height = W; } draw(ctx, W, d); };
  new ResizeObserver(fit).observe(c);
  c.redraw = fit;
  return c;
}
