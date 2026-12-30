// The things of the courses "Quantum computing" and "Build a quantum computer": the Bloch sphere, a small circuit with its amplitudes, a plot
// that is drawn by a knob, two bars to be made equal, the line with attenuators, the cloud of readout dots, the codes against errors.
// Used by live/tasks/quantum.js and live/tasks/qc-lab.js. Constants and formulas are those of the stands (w/qsim.js, wiring.js, cryo.js, drag.js …).
import { h, svg, wait, calm, css as liveCss } from './kit.js';
import { btn, btns, say, stack } from './tools.js';
import { draw as binom, img, src } from './tools-qnet.js';
import { bars } from '../w/q0-kit.js';
import { QState, fmtAmp } from '../w/qsim.js';
export const times = (n, f) => Array.from({ length: n }, (_, i) => f(i)), live = (cls = '') => h('p', { class: `qc-out ${cls}`, role: 'status' });
export function css() {
  liveCss(); if (document.querySelector('link[data-qc]')) return Promise.resolve();
  return new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/assets/academy/live/qc.css'; l.dataset.qc = ''; l.onload = l.onerror = () => ok(); document.head.append(l); setTimeout(ok, 1500); });
}
css();
/** A number in the language of the page with d digits after the point; without d as many as needed, three at most. */
export const fmt = (L, v, d) => v.toLocaleString(L('en-US', 'ru-RU'), { useGrouping: L('always', 'min2'), minimumFractionDigits: d ?? 0, maximumFractionDigits: d ?? 3 }).replace('-', '−');
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export const pow10 = (e) => `10${e < 0 ? '⁻' : ''}${[...String(Math.abs(e))].map((c) => SUP[c]).join('')}`;
export const sci = (L, x) => { if (!x) return '0'; let e = Math.floor(Math.log10(x)), m = x / 10 ** e; if (m >= 9.95) { m = 1; e++; } return e >= -3 && e < 4 ? fmt(L, x, x >= 10 ? 0 : x >= 1 ? 1 : e < -2 ? 4 : 3) : `${fmt(L, m, 1)}·${pow10(e)}`; };
/** Runs f(0 … 1) for some milliseconds; at once when the reader asks for less motion. */
export const glide = (ms, f) => new Promise((ok) => { if (calm()) { f(1); ok(); return; } const t0 = performance.now(), step = () => { const a = Math.min(1, (performance.now() - t0) / ms); f(a * a * (3 - 2 * a)); if (a < 1) requestAnimationFrame(step); else ok(); }; step(); });

/** A knob with a step button on each side. list: the only values it may take. */
export function knob(L, name, { min = 0, max = 10, step = 1, value = min, fmt: f = String, on, list } = {}) {
  const dec = (String(step).split('.')[1] || '').length, get = () => (list ? list[Number(i.value)] : Number(Number(i.value).toFixed(dec))), b = h('b', { translate: 'no' }), i = h('input', { type: 'range', min: String(list ? 0 : min), max: String(list ? list.length - 1 : max), step: String(list ? 1 : step), value: String(list ? Math.max(0, list.indexOf(value)) : value), 'aria-label': name });
  const put = () => { b.textContent = f(get()); i.setAttribute('aria-valuetext', b.textContent); }, move = (d) => { i.value = String(Number(i.value) + d * (list ? 1 : step)); put(); on?.(get()); };
  i.addEventListener('input', () => { put(); on?.(get()); }); put();
  return { el: h('div', { class: 'qc-knob' }, h('span', {}, name, ' ', b), h('div', {}, btn('−', () => move(-1), 'qc-sq'), i, btn('+', () => move(1), 'qc-sq'))), get value() { return get(); }, set(v) { i.value = String(list ? list.indexOf(v) : v); put(); } };
}
/** A button that stays pressed. */
export const toggle = (text, on, f) => { const b = btn(text, () => { on = !on; b.setAttribute('aria-pressed', String(on)); f(on); }); b.setAttribute('aria-pressed', String(on)); return b; };
/** Several buttons, one of which is pressed. */
export function choose(names, at, f) { const B = names.map((n, i) => btn(n, () => { put(i); f(i); })), put = (k) => B.forEach((b, i) => b.setAttribute('aria-pressed', String(i === k))); put(at); return Object.assign(btns(B), { put }); }
/** Steps one after the other: every press runs the next one, which says a sentence. After the last one it starts again. */
export function stages(L, hint, view, list, names = []) { let k = 0; const out = live('two'), b = btn('', () => { k = (k + 1) % list.length; put(); }, 'pri'), put = () => { out.textContent = list[k](); b.textContent = k === list.length - 1 ? L('start again', 'сначала') : names[k] || L('next step', 'следующий шаг'); }; put(); return stack(say(hint), view, out, btns(b)); }

/** Axes and what is drawn between them. Everything has a name, so that it can be drawn again. */
export function plot(L, { x, y, xt = [], yt = [], xl = '', yl = '', fx, fy, H = 180, label = '', pick }) {
  const W = 320, l = Math.max(32, 12 + 8.6 * Math.max(0, ...yt.map((v) => String((fy || ((q) => fmt(L, q)))(v)).length))), r = 12, t = yl ? 24 : 10, b = xl ? 38 : 22, X = (v) => l + ((v - x[0]) / (x[1] - x[0])) * (W - l - r), Y = (v) => H - b - ((v - y[0]) / (y[1] - y[0])) * (H - t - b), cy = (v) => Math.max(t - 2, Math.min(H - b + 1, Y(v)));
  const txt = (at, s) => { const e = svg('text', at); e.textContent = s; return e; }, layer = svg('g'), S = {}, fX = fx || ((v) => fmt(L, v)), fY = fy || ((v) => fmt(L, v));
  const el = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'qc-plot', role: 'img', 'aria-label': label || yl || xl }, xt.map((v) => svg('line', { class: 'gr', x1: X(v), x2: X(v), y1: t, y2: H - b })), yt.map((v) => svg('line', { class: 'gr', x1: l, x2: W - r, y1: Y(v), y2: Y(v) })), svg('path', { class: 'fr', d: `M${l} ${t}V${H - b}H${W - r}` }), xt.map((v) => (X(v) + 3.8 * String(fX(v)).length > W - 2 ? txt({ x: W - 3, y: H - b + 15, 'text-anchor': 'end' }, fX(v)) : txt({ x: X(v), y: H - b + 15, 'text-anchor': 'middle' }, fX(v)))), yt.map((v) => txt({ x: l - 5, y: Y(v) + 4, 'text-anchor': 'end' }, fY(v))), xl ? txt({ x: (l + W - r) / 2, y: H - 6, class: 'lab', 'text-anchor': 'middle' }, xl) : null, yl ? txt({ x: 8, y: 15, class: 'lab' }, yl) : null, layer);
  const put = (k, e) => { if (S[k]) S[k].replaceWith(e); else layer.append(e); S[k] = e; return api; };
  if (pick) { const go = (e) => { const q = el.getBoundingClientRect(); pick(x[0] + (((e.clientX - q.left) / q.width) * W - l) / (W - l - r) * (x[1] - x[0])); }; el.addEventListener('pointerdown', (e) => { go(e); el.setPointerCapture(e.pointerId); }); el.addEventListener('pointermove', (e) => { if (e.buttons) go(e); }); }
  const api = { el, X, Y,
    path(k, pts, cls = '') { return put(k, svg('path', { class: `c ${cls}`, d: pts.map(([a, c], i) => `${i ? 'L' : 'M'}${X(a).toFixed(1)} ${cy(c).toFixed(1)}`).join('') || 'M0 0' })); },
    area(k, pts, cls = '') { return put(k, svg('path', { class: `area ${cls}`, d: `${pts.map(([a, c], i) => `${i ? 'L' : 'M'}${X(a).toFixed(1)} ${cy(c).toFixed(1)}`).join('')}Z` })); },
    dot(k, a, c, cls = '', s = '') { const right = X(a) > W * 0.62, top = cy(c) < t + 20; return put(k, svg('g', {}, svg('circle', { class: `d ${cls}`, cx: X(a), cy: cy(c), r: cls.includes('s') ? 3.4 : 5.5 }), s ? txt({ class: 't', x: X(a) + (right ? -10 : 10), y: cy(c) + (top ? 17 : -9), 'text-anchor': right ? 'end' : 'start' }, s) : null)); },
    v(k, a, cls = '', s = '') { const right = X(a) > W * 0.7; return put(k, svg('g', {}, svg('line', { class: `ln ${cls}`, x1: X(a), x2: X(a), y1: t, y2: H - b }), s ? txt({ x: X(a) + (right ? -5 : 5), y: t + 12, 'text-anchor': right ? 'end' : 'start' }, s) : null)); },
    z(k, c, cls = '', s = '') { return put(k, svg('g', {}, svg('line', { class: `ln ${cls}`, x1: l, x2: W - r, y1: cy(c), y2: cy(c) }), s ? txt({ x: W - r - 4, y: cy(c) - 5, 'text-anchor': 'end' }, s) : null)); },
    clear(k) { S[k]?.remove(); delete S[k]; return api; } }; return api;
}
/** A curve drawn by hand: turn the knob, and the line appears up to the place where you have been. words(x, y) is said about the place. */
export function curve(L, { hint, f, name, step, value, fmt: fk, words, marks, more = [], open = false, ...o }) {
  let far = value ?? o.x[0]; const out = live(o.two ? 'two' : ''), p = plot(L, { ...o, pick: (v) => { const s = Math.max(o.x[0], Math.min(o.x[1], Math.round(v / step) * step)); k.set(s); put(k.value); } });
  const pts = (to) => times(181, (i) => { const v = o.x[0] + ((to - o.x[0]) * i) / 180; return [v, f(v)]; }), k = knob(L, name, { min: o.x[0], max: o.x[1], step, value: far, fmt: fk, on: put }); marks?.(p);
  function put(v) { far = Math.max(far, v); p.path('c', pts(open ? o.x[1] : far)); p.dot('d', v, f(v)); out.textContent = words(v, f(v)); }
  const api = { el: stack(say(hint), p.el, k.el, ...more, out), plot: p, redraw() { put(k.value); }, knob: k, out }; put(far); return api;
}

/** The Bloch sphere: 0 on top, 1 at the bottom, |+⟩ on the right, |−⟩ on the left. Drawn as on the stand: the third axis goes a little down. */
const AX = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1], S: [0, 0, 1], T: [0, 0, 1], H: [Math.SQRT1_2, 0, Math.SQRT1_2] }, ANG = { X: Math.PI, Y: Math.PI, Z: Math.PI, H: Math.PI, S: Math.PI / 2, T: Math.PI / 4 }; let uid = 0;
export const rot = ([x, y, z], [a, b, c], t) => { const C = Math.cos(t), S = Math.sin(t), d = (a * x + b * y + c * z) * (1 - C); return [x * C + (b * z - c * y) * S + a * d, y * C + (c * x - a * z) * S + b * d, z * C + (a * y - b * x) * S + c * d]; };
export function ball(L, { cls = '', v = [0, 0, 1], names = true } = {}) {
  const id = `qcb${uid++}`, R = 42, P = ([x, y, z]) => [R * (x + 0.19 * y), R * (0.19 * y - z)], txt = (x, y, s) => { const e = svg('text', { x, y }); e.textContent = s; return e; }, way = svg('path', { class: 'way' }), arm = svg('line', { class: 'arm', x1: 0, y1: 0 }), tip = svg('path', { class: 'tip' }), many = svg('g');
  const el = svg('svg', { viewBox: '-62 -56 124 112', class: `qc-ball ${cls}`, role: 'img', 'aria-label': L('Bloch sphere', 'Сфера Блоха') }, svg('defs', {}, svg('radialGradient', { id, cx: 0.36, cy: 0.28, r: 0.8 }, svg('stop', { offset: 0, 'stop-color': '#5d7899' }), svg('stop', { offset: 0.35, 'stop-color': '#263a55' }), svg('stop', { offset: 1, 'stop-color': '#0a111c' }))), svg('circle', { r: R, fill: `url(#${id})` }), svg('path', { class: 'eq back', d: `M${-R} 0A${R} 13.4 0 0 1 ${R} 0` }), svg('path', { class: 'eq', d: `M${-R} 0A${R} 13.4 0 0 0 ${R} 0` }), svg('path', { class: 'ax', d: `M0 ${-R}V${R}M${-R} 0H${R}` }), svg('circle', { class: 'rim', r: R }), names ? [txt(0, -46, '|0⟩'), txt(0, 53.5, '|1⟩'), txt(52.5, 3, '|+⟩'), txt(-52.5, 3, '|−⟩')] : null, many, way, arm, tip, svg('circle', { class: 'pin', r: 2.6 }));
  let trail = []; const api = { el, v, P, set(n) { api.v = n; const [x, y] = P(n), d = Math.hypot(x, y); if (d < 3) { arm.setAttribute('x2', 0); arm.setAttribute('y2', 0); tip.setAttribute('d', `M${x - 2.5} ${y}a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0`); return api; } const a = x / d, b = y / d, q = Math.min(9, d * 0.6), X = x - a * q, Y = y - b * q; arm.setAttribute('x2', X); arm.setAttribute('y2', Y); tip.setAttribute('d', `M${x} ${y}L${X - b * 4.4} ${Y + a * 4.4}L${X + b * 4.4} ${Y - a * 4.4}Z`); return api; },
    async turn(axis, angle, ms = 620) { const from = api.v; trail = []; await glide(ms, (t) => { api.set(rot(from, axis, angle * t)); trail.push(P(api.v)); way.setAttribute('d', trail.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')); }); },
    gate: (g, ms) => api.turn(AX[g], ANG[g], ms), wipe() { trail = []; way.setAttribute('d', ''); }, crowd(list) { many.replaceChildren(...list.map((q) => { const [x, y] = P(q); return svg('line', { class: 'many', x1: 0, y1: 0, x2: x, y2: y }); })); } }; api.set(v); return api;
}
export const vec = (s) => { const b = s.bloch(); return [b.x, b.y, b.z]; };
export const START = { 0: [], 1: ['X'], '+': ['H'], '-': ['X', 'H'] };
/** One qubit on the sphere and buttons with gates. looks: a button that prepares and measures the state 100 times. */
export function sphere(L, { start = '0', gates = ['X', 'H', 'Z'], hint, looks = false, max = 8, cls = '', words } = {}) {
  const S = () => { const s = new QState(1); for (const g of START[start]) s.gate(g, 0); return s; }; let s = S(), seq = [], busy = false; const b = ball(L, { v: vec(s), cls }), path = h('div', { class: 'qc-path', translate: 'no' }), out = words ? live() : null, B = looks ? bars(['0', '1']) : null, name = { 0: '|0⟩', 1: '|1⟩', '+': '|+⟩', '-': '|−⟩' }[start];
  const put = () => { path.replaceChildren(name, ...seq.map((g) => h('i', {}, g))); if (out) out.textContent = words(seq, s); };
  const press = (g) => async () => { if (busy || seq.length >= max) return; busy = true; seq.push(g); s.gate(g, 0); put(); B?.set([0, 0]); await b.gate(g); b.set(vec(s)); busy = false; }; put();
  return stack(say(hint), b.el, path, B?.el, btns(gates.map((g) => btn(g, press(g), 'pri')), B ? btn(L('measure 100', 'измерить 100'), () => { const k = binom(100, s.prob1(0)); B.set([100 - k, k]); }) : null, btn(L('start again', 'сначала'), () => { if (busy) return; s = S(); seq = []; b.wipe(); b.set(vec(s)); B?.set([0, 0]); put(); })), out);
}

/* Gates of a circuit: 'H0' = H on qubit 0, 'CX01' = CNOT from 0 to 1, 'CZ01'. */
const op = (s) => (s.length > 2 ? { g: s.slice(0, 2), c: Number(s[2]), t: Number(s[3]) } : { g: s[0], q: Number(s[1]) });
export function play(s, list) { for (const x of list) { const o = op(x); if (o.g === 'CX') s.cnot(o.c, o.t); else if (o.g === 'CZ') s.phaseFlip(times(s.N, (i) => i).filter((i) => i & s.mask(o.c) && i & s.mask(o.t))); else s.gate(o.g, o.q); } return s; }
export function wires(n, list, lit = list.length, slots = Math.max(6, list.length)) {
  const W = 320, H = n * 42, y = (q) => 21 + q * 42, x = (i) => 52 + (i + 0.5) * ((W - 62) / slots), T = (a, b, s, c) => { const e = svg('text', { x: a, y: b, class: c }); e.textContent = s; return e; };
  return svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'qc-wires', 'aria-hidden': 'true' }, times(n, (q) => [svg('line', { class: 'w', x1: 34, x2: W - 6, y1: y(q), y2: y(q) }), T(17, y(q) + 5, `q${q + 1}`, 'n')]).flat(), list.map((s, i) => { const o = op(s), g = svg('g', { class: i < lit ? 'lit' : '' }), X = x(i); if (o.g[0] === 'C') { const box = o.g === 'CZ'; g.append(svg('line', { class: 'j', x1: X, x2: X, y1: y(o.c), y2: y(o.t) }), svg('circle', { class: 'p', cx: X, cy: y(o.c), r: 6 }), box ? svg('circle', { class: 'p', cx: X, cy: y(o.t), r: 6 }) : svg('circle', { class: 'o', cx: X, cy: y(o.t), r: 12 }), box ? '' : svg('path', { class: 'j', d: `M${X - 12} ${y(o.t)}h24M${X} ${y(o.t) - 12}v24` })); } else g.append(svg('rect', { class: 'k', x: X - 15, y: y(o.q) - 15, width: 30, height: 30, rx: 5 }), T(X, y(o.q) + 5, o.g)); return g; }));
}
/** Amplitudes as bars: up is plus, down is minus. counts(list) writes measured results below. */
export function amps(L, n, { signs = true, labels, chance = false } = {}) {
  const N = 1 << n, el = h('div', { class: `qc-amps n${n}${signs ? '' : ' up'}`, translate: 'no' }), C = times(N, (i) => { const u = h('i'), d = h('i'), v = h('small'), b = h('b', {}, labels ? labels[i] : i.toString(2).padStart(n, '0')), k = h('em'); const e = h('span', {}, v, h('span', { class: 'u' }, u), h('span', { class: 'd' }, d), b, k); el.append(e); return { u, d, v, k, e }; });
  const api = { el, set(s) { C.forEach((c, i) => { const a = s.re[i], m = Math.hypot(a, s.im[i]), neg = a < -1e-9; c.u.style.height = `${neg ? 0 : m * 100}%`; c.d.style.height = `${neg ? m * 100 : 0}%`; c.v.textContent = L(fmtAmp(a, s.im[i], n > 2 ? 2 : 3), fmtAmp(a, s.im[i], n > 2 ? 2 : 3).replace('.', ',')); if (chance) c.k.textContent = `${Math.round(m * m * 100)}%`; }); }, counts(list) { C.forEach((c, i) => { c.k.textContent = list ? String(list[i]) : ''; }); }, hit(i) { C.forEach((c, k) => c.e.classList.toggle('hit', k === i)); } }; return api;
}
export const sample = (s, n) => { const c = Array(s.N).fill(0); for (let i = 0; i < n; i++) c[s.sample()]++; return c; };
/** Wires, gates, amplitudes. fixed: gates that are run one by one; keys: gates to choose from ([label, gate]). shots: how often it is measured. */
export function circuit(L, { n = 2, fixed, keys, start = [], prep, hint, shots = 100, words, max = 6 } = {}) {
  let list = fixed ? [...fixed] : [], k = 0; const init = () => { const s = new QState(n); prep?.(s); return play(s, start); }, W = h('div', { class: 'lv-row' }), A = amps(L, n), out = words ? live() : null, now = () => play(init(), list.slice(0, fixed ? k : undefined));
  const put = () => { const s = now(); W.replaceChildren(wires(n, list, fixed ? k : list.length, fixed ? Math.max(4, list.length) : max)); A.set(s); A.counts(null); if (out) out.textContent = words(s, k, list); if (go) go.disabled = k >= list.length; }, go = fixed ? btn(L('next gate', 'следующий вентиль'), () => { if (k < list.length) k++; put(); }, 'pri') : null;
  const api = { el: stack(say(hint), W, A.el, btns(go, (keys || []).map(([t, g]) => btn(t, () => { if (list.length < max) list.push(g); put(); }, 'pri')), shots ? btn(L(`measure ${shots}`, `измерить ${shots}`), () => A.counts(sample(now(), shots))) : null, btn(L('start again', 'сначала'), () => { k = 0; if (!fixed) list = []; put(); })), out), now, put }; put(); return api;
}

/** A field of n little balls; set(i => class): a amber, b blue, r red, x faded. */
export function dots(n, cols, px) { const T = times(n, () => h('i')), el = h('div', { class: 'qc-dots', 'aria-hidden': 'true' }, T); el.style.gridTemplateColumns = `repeat(${cols}, 1fr)`; if (px) el.style.maxWidth = `${px}px`; if (cols > 30) el.style.gap = '1px'; return { el, set(f) { T.forEach((t, i) => { t.className = f(i) || ''; }); } }; }
export const shuffled = (n) => { const a = times(n, (i) => i); for (let i = n - 1; i; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** Two bars: the upper one is given, the lower one grows with the knob. Make them equally long. */
export function fit(L, { hint, name, names, target, tol = 1e-9 * target, f, show = (v) => fmt(L, v), words, ...o }) {
  const bar = (n, cls) => { const i = h('i'), b = h('b', { translate: 'no' }), u = h('u', {}, i); return { i, b, u, el: h('div', { class: cls }, h('span', {}, n, b), u) }; }, A = bar(names[0], 'fix'), B = bar(names[1], ''), ends = o.list ? [o.list[0], o.list.at(-1)] : [o.min, o.max], top = Math.max(target, ...ends.map(f)) * 1.02, box = h('div', { class: 'qc-fit rod' }, A.el, B.el), out = words ? live() : null;
  A.b.textContent = show(target); for (const x of [A, B]) { x.u.style.setProperty('--at', `${(100 * target) / top}%`); } A.i.style.width = `${(100 * target) / top}%`;
  const put = (k) => { const v = f(k); B.b.textContent = show(v); B.i.style.width = `${(100 * v) / top}%`; box.classList.toggle('eq', Math.abs(v - target) < tol); if (out) out.textContent = words(k, v); }, K = knob(L, name, { ...o, on: put }); put(K.value); return stack(say(hint), box, K.el, out);
}

/* The fridge of the stand "wiring": plates, temperatures and cooling powers after Krinner et al. 2019; 6 GHz, 100 lines, −78 dBm at each qubit. */
const HK = 0.04799243, PQ = 1e-3 * 10 ** (-78 / 10); export const nbe = (T, F = 6) => 1 / Math.expm1((HK * F) / T);
export const PLATES = (L) => [{ n: L('50 K plate', 'Плита 50 K'), s: '35 K', T: 35, cool: 30 }, { n: L('4 K plate', 'Плита 4 K'), s: L('2.85 K', '2,85 K'), T: 2.85, cool: 1.5 }, { n: L('Still', 'Испаритель'), s: L('882 mK', '882 мК'), T: 0.882, cool: 0.04 }, { n: L('Cold plate', 'Холодная плита'), s: L('82 mK', '82 мК'), T: 0.082, cool: 200e-6 }, { n: L('Mixing chamber', 'Камера смешения'), s: L('10 mK', '10 мК'), T: 0.01, cool: 19e-6 }];
/** One line from the room to the chip. Press an attenuator: 0 → 20 → 40 → 60 dB. show: photons that come through, or heat as a share of the cooling power. */
export function fridge(L, { att = [0, 0, 0, 0, 0], steps = [0, 20, 40, 60], show = 'photons', hint, words, limit = 60 } = {}) {
  const a = [...att], P = PLATES(L), out = live('two'), top = h('b'), end = h('b'), dB = (v) => L(`${v} dB`, `${v} дБ`), R = P.map((p, i) => { const b = h('button', { type: 'button', class: 'qc-att', 'aria-label': L(`${p.n}: attenuator`, `${p.n}: аттенюатор`), onclick: () => { do a[i] = steps[(steps.indexOf(a[i]) + 1) % steps.length]; while (a.reduce((x, y) => x + y, 0) > limit && a[i]); put(); } }), v = h('b', { translate: 'no' }); return { b, v, el: h('div', { class: 'qc-pl' }, h('span', {}, p.n, h('small', {}, p.s)), b, v) }; });
  function put() { const total = a.reduce((x, y) => x + y, 0); let n = nbe(300), W = PQ * 10 ** (total / 10); const heat = []; top.textContent = show === 'photons' ? L(`${fmt(L, n, 0)} photons`, `${fmt(L, n, 0)} фотонов`) : `${sci(L, W)} ${L('W', 'Вт')}`; P.forEach((p, i) => { const A = 10 ** (-a[i] / 10); heat[i] = (100 * W * (1 - A)) / p.cool; n = A * n + (1 - A) * nbe(p.T); W *= A; R[i].b.textContent = a[i] ? dB(a[i]) : '0'; R[i].b.classList.toggle('no', !a[i]); R[i].v.textContent = show === 'photons' ? sci(L, n) : heat[i] > 0 ? `${heat[i] < 1e-4 ? '<0' + L('.', ',') + '01' : fmt(L, heat[i] * 100, heat[i] < 0.1 ? 2 : 0)}%` : '0%'; R[i].el.classList.toggle('hot', heat[i] > 1); }); end.textContent = show === 'photons' ? sci(L, n) : `${sci(L, W)} ${L('W', 'Вт')}`; out.textContent = words(n, heat, total, a); }
  put(); return stack(say(hint), h('div', { class: 'qc-fr' }, h('div', { class: 'qc-pl end' }, h('span', {}, L('Room, 300 K', 'Комната, 300 K')), h('i'), top), R.map((r) => r.el), h('div', { class: 'qc-pl end' }, h('span', {}, L('Chip', 'Чип')), h('i'), end)), out);
}

/* The readout cloud of the stand "iq": centres at −1 and +1, spread 0.6/√t, |1⟩ falls with T1 = 40 µs. */
const gauss = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };
export function cloud(L, { n = 200, T1 = 40, shift = 1 } = {}) {
  const A = times(n, () => [gauss(), gauss()]), B = times(n, () => [gauss(), gauss(), -T1 * Math.log(1 - Math.random())]), c = h('canvas', { width: 660, height: 380, class: 'qc-cloud', role: 'img', 'aria-label': L('Every measurement is one dot', 'Каждое измерение — одна точка') });
  const api = { el: c, set({ t, s = 0.6 / Math.sqrt(t), x = 0, sep = shift, line = true, fall = true }) { const g = c.getContext('2d'), X = (v) => 330 + v * 135, Y = (v) => 190 - v * 100, spot = (p, q, col) => { g.fillStyle = col; g.beginPath(); g.arc(X(p), Y(q), 4.6, 0, 7); g.fill(); }; g.fillStyle = '#0d1522'; g.fillRect(0, 0, 660, 380); g.strokeStyle = '#26354c'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 190); g.lineTo(660, 190); g.moveTo(330, 0); g.lineTo(330, 380); g.stroke();
      let e0 = 0, e1 = 0, fell = 0; for (const [a, b] of A) { const p = -sep + s * a; e0 += p > x; spot(p, s * b, 'rgba(111,198,255,.62)'); } for (const [a, b, u] of B) { const f = fall && u < t, p = -sep + 2 * sep * (f ? u / t : 1) + s * a; fell += f; e1 += p < x; spot(p, s * b, f ? 'rgba(255,111,80,.95)' : 'rgba(255,195,92,.62)'); }
      if (line) { g.strokeStyle = '#fff'; g.setLineDash([12, 9]); g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), 380); g.stroke(); g.setLineDash([]); } g.font = '700 26px ui-monospace,Menlo,monospace'; g.fillStyle = '#8fd0ff'; g.fillText('|0⟩', 14, 32); g.fillStyle = '#ffcf7d'; g.fillText('|1⟩', 600, 32); return { e0: e0 / n, e1: e1 / n, fell: fell / n, wrong: e0 + e1 }; } }; return api;
}

/** Repetition code: d qubits in a row, a check between each two. Press a qubit to flip it. */
export function repeat(L, { d = 3, first = 1, hint, words, decode = false } = {}) {
  const e = Array(d).fill(0), out = live('two'), Q = e.map((_, i) => h('button', { type: 'button', onclick: () => { e[i] ^= 1; put(); } }, `q${i + first}`)), C = times(d - 1, () => h('span', {}));
  function put() { Q.forEach((q, i) => { q.classList.toggle('x', !!e[i]); q.setAttribute('aria-pressed', String(!!e[i])); q.setAttribute('aria-label', L(`qubit ${i + first}${e[i] ? ', flipped' : ''}`, `кубит ${i + first}${e[i] ? ', перевёрнут' : ''}`)); }); C.forEach((c, i) => { const no = e[i] !== e[i + 1]; c.textContent = no ? '≠' : '='; c.classList.toggle('on', no); }); const w = e.reduce((a, b) => a + b, 0); out.textContent = words(e, w, w > d / 2); }
  const api = { el: stack(say(hint), h('div', { class: 'qc-rep', role: 'group' }, Q.map((q, i) => [q, C[i]])), out, btns(decode ? btn(L('let the decoder repair it', 'запустить декодер'), () => { const v = e.reduce((a, b) => a + b, 0) > d / 2 ? 1 : 0; e.fill(v); put(); }, 'pri') : null, btn(L('all back to 0', 'всё в 0'), () => { e.fill(0); put(); }))), e }; put(); return api;
}
/** The rotated surface code: d × d data qubits, d² − 1 measuring qubits between and around them. Press a data qubit: the checks beside it answer. */
export function surface(L, { list = [3, 5, 7], d = 3, hint, words } = {}) {
  const box = h('div', { class: 'lv-row' }), out = live('two');
  function build(k) { d = k; const bad = new Set(), s = 200 / d, at = (i) => 20 + (i + 0.5) * s, art = svg('svg', { viewBox: '0 0 240 240', class: 'qc-art', role: 'img', 'aria-label': L(`Surface code, distance ${d}`, `Поверхностный код, расстояние ${d}`) }), M = []; art.style.maxWidth = '236px';
    for (let i = 0; i <= d; i++) for (let j = 0; j <= d; j++) { const z = (i + j) % 2 === 0, side = i === 0 || i === d, end = j === 0 || j === d; if ((side && end) || (side && !z) || (end && z)) continue; const y = at(i - 0.5), x = at(j - 0.5), half = s / 2, y0 = Math.max(y - half, at(0)), y1 = Math.min(y + half, at(d - 1)), x0 = Math.max(x - half, at(0)), x1 = Math.min(x + half, at(d - 1)), c = (i === 0 && `M${x0} ${y1}A${half} ${half} 0 0 1 ${x1} ${y1}Z`) || (i === d && `M${x0} ${y0}A${half} ${half} 0 0 0 ${x1} ${y0}Z`) || (j === 0 && `M${x1} ${y0}A${half} ${half} 0 0 0 ${x1} ${y1}Z`) || (j === d && `M${x0} ${y0}A${half} ${half} 0 0 1 ${x0} ${y1}Z`) || `M${x0} ${y0}H${x1}V${y1}H${x0}Z`, g = svg('g', {}, svg('path', { class: z ? 'z' : 'xx', d: c }), svg('circle', { class: 'm', cx: j === 0 ? x + half * 0.72 : j === d ? x - half * 0.72 : x, cy: i === 0 ? y + half * 0.72 : i === d ? y - half * 0.72 : y, r: Math.max(2.6, s * 0.09) })); art.append(g); M.push({ g, z, near: [[i - 1, j - 1], [i - 1, j], [i, j - 1], [i, j]].filter(([a, b]) => a >= 0 && b >= 0 && a < d && b < d).map(([a, b]) => a * d + b) }); }
    for (let i = 0; i < d * d; i++) { const c = svg('circle', { class: 'q', cx: at(i % d), cy: at(Math.floor(i / d)), r: Math.max(6, s * 0.2) }), t = svg('circle', { class: 'tap', cx: at(i % d), cy: at(Math.floor(i / d)), r: s / 2, fill: 'transparent' }); t.addEventListener('click', () => { if (bad.has(i)) bad.delete(i); else bad.add(i); c.classList.toggle('x', bad.has(i)); let on = 0; M.forEach((m) => { const v = m.z && m.near.filter((q) => bad.has(q)).length % 2 === 1; m.g.classList.toggle('on', v); on += v; }); out.textContent = words(d, M.length, bad.size, on); }); art.append(c, t); }
    box.replaceChildren(art); out.textContent = words(d, M.length, 0, 0); }
  build(d); return stack(say(hint), box, out, choose(list.map((k) => `d = ${k}`), list.indexOf(d), (i) => build(list[i])));
}

/** A chain of n steps, each right with the chance p. Knob: n. Button: 100 runs drawn by chance. */
export function chain(L, { p, max, name, hint, one, step = 5, value = 0, xl, words }) {
  const D = dots(100, 20, 300), out = live(); D.set(() => 'x'); let n = value; const P = plot(L, { x: [0, max], y: [0, 1], xt: [0, max / 2, max], yt: [0, 0.5, 1], xl, H: 140 }); let far = value;
  const put = (v) => { n = v; far = Math.max(far, v); P.path('c', times(101, (i) => [(far * i) / 100, p ** ((far * i) / 100)])).dot('d', n, p ** n); D.set(() => 'x'); out.textContent = words(n, p ** n); }, k = knob(L, name, { min: 0, max, step, value, on: put }); put(value);
  return stack(say(hint), P.el, k.el, D.el, btns(btn(one, () => { const r = times(100, () => { for (let i = 0; i < n; i++) if (Math.random() > p) return false; return true; }), ok = r.filter(Boolean).length; D.set((i) => (r[i] ? 'a' : 'r')); out.textContent = L(`Without a fault: ${ok} of 100.`, `Без ошибок: ${ok} из 100.`); }, 'pri')), out);
}
/** The same qubit is prepared and measured n times; the last series stay in a row. */
export const tally = (L, p, n, hint, { verb, one = 0 } = {}) => { const B = bars(['0', '1'], { max: n }), log = h('div', { class: 'lv-shelf', translate: 'no' }), out = live(); out.textContent = L(`How often ${one} came, series by series:`, `Сколько раз выпал${one ? 'а' : ''} ${one} в каждой серии:`); return stack(say(hint), B.el, btns(btn(verb || L(`prepare and measure ${n} times`, `приготовить и измерить ${n} раз`), () => { const k = binom(n, p); B.set([n - k, k]); log.append(h('span', {}, String(one ? k : n - k))); if (log.children.length > 10) log.firstChild.remove(); }, 'pri')), out, log); };
/** Two states side by side, each measured 100 times. */
export function duel(L, list) { const B = list.map(() => bars(['0', '1'])); return { el: h('div', { class: 'qc-pairs' }, list.map((t, i) => h('div', {}, h('small', {}, t), B[i].el))), set: (i, k) => B[i].set([100 - k, k]), clear: () => B.forEach((b) => b.set([0, 0])) }; }
/** Padlocks that may be broken. words(open) says what follows. */
export function locks(L, names, { hint, words, verb } = {}) {
  const open = names.map(() => false), out = live('two'), I = names.map(() => h('img', { src: '/assets/academy/zero/crypto/s-padlock-shut.webp', alt: '', draggable: 'false' })), B = names.map((n, i) => h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => { open[i] = !open[i]; put(); } }, I[i], h('span', {}, n)));
  const put = () => { B.forEach((b, i) => { b.classList.toggle('open', open[i]); b.setAttribute('aria-pressed', String(open[i])); I[i].src = `/assets/academy/zero/crypto/s-padlock-${open[i] ? 'open' : 'shut'}.webp`; }); out.textContent = words(open); }; put(); return stack(say(hint), h('div', { class: 'qc-locks' }, B), out);
}
/** Numbers with captions, set all at once: set([[number, caption], …]). */
export function stats() { const el = h('div', { class: 'qc-stat', role: 'status' }); return { el, set(l) { el.replaceChildren(...l.map(([v, t]) => h('span', {}, h('b', { translate: 'no' }, v), t))); } }; }
/** Bars with a text at the end: set([[share 0 … 1, text], …]). */
export function meters(names) { const R = names.map((n) => { const i = h('i'), b = h('b', { translate: 'no' }); return { i, b, el: h('div', {}, h('span', {}, n, b), h('u', {}, i)) }; }); return { el: h('div', { class: 'qc-fit' }, R.map((r) => r.el)), set(l) { l.forEach(([v, t], k) => { R[k].i.style.width = `${Math.max(0, Math.min(100, v * 100))}%`; R[k].b.textContent = t; }); } }; }
export { h, svg, wait, calm, btn, btns, say, stack, bars, binom, img, src, QState };
