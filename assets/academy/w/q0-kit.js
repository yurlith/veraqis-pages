// Parts of "Quantum from zero": a coin that spins, a dial with one arrow, a tiled floor, waves, dark glasses, boxes with mittens, a small circuit.
// Used by the interactive part of the lessons (w/q0-*.js) and by the tools under the questions (live/tasks/quantum-zero.js).
// The arrow: straight up is a sure 0, to the right a sure 1. deg is counted from "up", clockwise. A mirror throws the arrow to the other side of its line.
import { h, svg } from '../live/kit.js';
import { calm, wait, rand, buzz } from './c0-kit.js';
export { h, svg, calm, wait, rand, buzz };
const S = '/assets/academy/zero/quantum/', R = Math.PI / 180;
export function css() { if (document.querySelector('link[data-q0]')) return; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `${S}q0.css`; l.dataset.q0 = ''; document.head.append(l); }
export const pic = (n, cls = '', alt = '') => h('img', { src: `${S}s/${n}.webp`, alt, class: cls, draggable: 'false', decoding: 'async' });
export const chance = (deg) => Math.sin(deg * R) ** 2;                       // how often the answer is 1
export const draw = (p) => (rand(1000000) < p * 1000000 ? 1 : 0);
export const num = (L, x, d = 0) => { const s = x.toFixed(d).replace('-', '−'); return L(s, s.replace('.', ',')); };
export const tidy = (deg) => { let d = deg % 360; if (d > 180) d -= 360; if (d <= -180) d += 360; return Math.abs(d) < 1e-9 ? 0 : d; };
export const MIRROR = { X: 45, H: 22.5, Z: 0 };                                  // where the line of each mirror stands
export const bounce = (deg, m) => tidy(2 * MIRROR[m] - deg);

/** A coin with 0 on one side and 1 on the other. */
export function coin(cls = '') {
  css(); const el = h('span', { class: `q0-coin ${cls}`, role: 'img' }, pic('coin0', 'f0'), pic('coin1', 'f1'), h('i')); let v = null, run = 0;
  const api = { el, get value() { return v; },
    set(x) { run++; v = x; el.classList.remove('spin'); el.classList.toggle('one', x === 1); el.setAttribute('aria-label', x == null ? '?' : String(x)); },
    spin() { run++; v = null; el.classList.add('spin'); el.setAttribute('aria-label', '?'); },
    async land(x, ms = 520) { const me = ++run; el.classList.add('spin'); await wait(ms); if (me === run) { api.set(x); buzz(8); } } };
  api.set(0); return api;
}

/** The dial. drag: the learner may turn it; steps: the only angles it may stop at; minus: the left side may be used too; shadow: height and width of the arrow in tenths. */
export function dial(L, { deg = 0, drag = false, steps = null, minus = false, shadow = false, cls = '', change = () => {} } = {}) {
  css(); let d = deg; const lo = minus ? -90 : 0, hi = 90, arrow = pic('arrow', 'arm'), g = svg('g', { class: 'sh' }), glass = svg('line', { class: 'glass', x1: 0, y1: -47, x2: 0, y2: 47 });
  const ticks = Array.from({ length: 24 }, (_, i) => svg('line', { x1: 0, y1: -46.5, x2: 0, y2: i % 6 ? -43.5 : -41, transform: `rotate(${i * 15})` })), txt = (x, y, t, c = '') => { const e = svg('text', { x, y, class: c }); e.textContent = t; return e; };
  const s = svg('svg', { viewBox: '-50 -50 100 100', 'aria-hidden': 'true' }, svg('g', { class: 'tk' }, ticks), txt(0, -33.5, '0'), txt(36, 0, '1'), minus ? txt(-35, 0, '−1', 'dim') : null, g, glass);
  const el = h('span', { class: `q0-dial ${cls}${drag ? ' drag' : ''}`, ...(drag ? { role: 'slider', tabindex: '0', 'aria-label': L('Arrow', 'Стрелка'), 'aria-valuemin': String(lo), 'aria-valuemax': String(hi) } : {}) }, s, arrow);
  const near = (x) => { x = Math.max(lo, Math.min(hi, x)); return steps ? steps.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)) : Math.round(x); };
  function show() { arrow.style.transform = `rotate(${d}deg)`; if (drag) { el.setAttribute('aria-valuenow', String(Math.round(d))); el.setAttribute('aria-valuetext', words(L, d)); }
    if (shadow) { const q = 38, x = Math.sin(d * R) * q, y = -Math.cos(d * R) * q, w = Math.abs(Math.sin(d * R) * 10), t = Math.abs(Math.cos(d * R) * 10), line = (a, c) => svg('line', { x1: a[0], y1: a[1], x2: a[2], y2: a[3], class: c }), f = (v) => num(L, v, Math.abs(v - Math.round(v)) < 0.02 ? 0 : 1); g.replaceChildren(line([x, y, 0, y], 'dash'), line([x, y, x, 0], 'dash'), t > 0.05 ? line([0, 0, 0, y], 'up') : '', w > 0.05 ? line([0, 0, x, 0], 'side') : '', t > 1 ? txt(-7, y / 2, f(t), 'nu up') : '', w > 1 ? txt(x / 2, 7.5, f(w), 'nu side') : ''); } }
  const api = { el, get deg() { return d; }, set(x, quiet = true) { d = x; show(); if (!quiet) change(d); }, words: () => words(L, d),
    async mirror(m) { glass.setAttribute('transform', `rotate(${MIRROR[m]})`); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); await wait(260); api.set(bounce(d, m), false); await wait(420); el.classList.remove('flash'); } };
  if (drag) { let on = false; const at = (e) => { const b = el.getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = b.top + b.height / 2 - e.clientY; const n = near(Math.atan2(x, y) / R); if (n !== d) { api.set(n, false); buzz(4); } };
    el.addEventListener('pointerdown', (e) => { on = true; el.setPointerCapture(e.pointerId); el.classList.add('live'); at(e); }); el.addEventListener('pointermove', (e) => { if (on) at(e); }); const up = () => { on = false; el.classList.remove('live'); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('keydown', (e) => { const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!k) return; e.preventDefault(); if (steps) { const i = steps.indexOf(d); api.set(steps[Math.max(0, Math.min(steps.length - 1, i + k))], false); } else api.set(Math.max(lo, Math.min(hi, Math.round(d) + k * 3)), false); }); }
  show(); return api;
}
/** What the arrow says, in words. */
export function words(L, deg) { const p = chance(deg); return p < 0.002 ? L('surely 0', 'точно 0') : p > 0.998 ? L('surely 1', 'точно 1') : Math.abs(p - 0.5) < 0.02 ? L('half and half', 'пополам') : p < 0.5 ? L('0 more often', 'чаще 0') : L('1 more often', 'чаще 1'); }

/** A floor of 10 × 10 tiles. set(w) paints a square with the side w (in tiles, may be a fraction) blue. */
const TILE = {}; const tileImg = (k) => (TILE[k] ||= new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = `${S}s/tile${k}.webp`; }));
export function floor(cls = '') {
  css(); const c = h('canvas', { width: 400, height: 400 }), el = h('span', { class: `q0-floor ${cls}` }, c); let w = 0;
  const put = async () => { const now = w, [a, b] = await Promise.all([tileImg(0), tileImg(1)]); if (now !== w) return; const g = c.getContext('2d'), lay = (im, col) => { for (let i = 0; i < 100; i++) { const x = (i % 10) * 40, y = Math.floor(i / 10) * 40; if (im) g.drawImage(im, x + 0.5, y + 0.5, 39, 39); else { g.fillStyle = col; g.fillRect(x + 1, y + 1, 38, 38); } } }; g.clearRect(0, 0, 400, 400); lay(a, '#e6dcc4'); if (w > 0) { g.save(); g.beginPath(); g.rect(0, 400 - w * 40, w * 40, w * 40); g.clip(); lay(b, '#2d63a8'); g.restore(); } };
  const api = { el, set(x) { w = x; void put(); } }; api.set(0); return api;
}

/** Two waves and, below them, what they make together. set({ a, b, shift }): heights and the shift of the second one in parts of a wave. */
export function waves(L, { a = 1, b = 1, shift = 0, names } = {}) {
  css(); const c = h('canvas', { width: 720, height: 450 }), el = h('span', { class: 'q0-waves', role: 'img' }, c); let v = { a, b, shift }, seen = false, raf = 0; const n = names || [L('first', 'первая'), L('second', 'вторая'), L('together', 'вместе')];
  function frame(t = 0) { const g = c.getContext('2d'), T = calm() ? 0 : t / 900; g.clearRect(0, 0, 720, 450); const f = [(x) => v.a * Math.sin(x - T), (x) => v.b * Math.sin(x - T - v.shift * 2 * Math.PI)]; f.push((x) => f[0](x) + f[1](x)); const y0 = [62, 172, 338], col = ['#ffcf7d', '#8fb7ff', '#7bffd9'], k = [36, 36, 44];
    f.forEach((fn, i) => { g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, y0[i]); g.lineTo(720, y0[i]); g.stroke(); g.beginPath(); for (let x = 0; x <= 720; x += 4) { const y = y0[i] - fn(x / 57.3) * k[i]; if (x) g.lineTo(x, y); else g.moveTo(x, y); } g.strokeStyle = col[i]; g.lineWidth = i === 2 ? 7 : 5; g.shadowColor = col[i]; g.shadowBlur = 14; g.stroke(); g.shadowBlur = 0; g.fillStyle = col[i]; g.font = '600 21px system-ui,sans-serif'; g.fillText(n[i], 10, y0[i] - (i === 2 ? 92 : 40)); });
    raf = seen && !calm() ? requestAnimationFrame(frame) : 0; }
  new IntersectionObserver((e) => { seen = e.at(-1).isIntersecting; if (seen && !raf) frame(performance.now()); }, { threshold: 0.05 }).observe(el);
  const api = { el, set(x) { v = { ...v, ...x }; const top = Math.hypot(v.a + v.b * Math.cos(v.shift * 2 * Math.PI), v.b * Math.sin(v.shift * 2 * Math.PI)); api.top = top; el.setAttribute('aria-label', L(`together ${num(L, top, 1)} high`, `вместе высота ${num(L, top, 1)}`)); if (!raf) frame(performance.now()); } }; api.set({}); return api;
}

/** Lamp, dark glasses one behind the other, a screen. angles: how each glass is turned. set(angles). The first glass lets half of the lamp's light through; here 100 is what comes out of the first one. */
export function glasses(L, angles, { turn = null, onturn } = {}) {
  css(); const el = h('div', { class: 'q0-glasses' }); let A = [...angles];
  const share = (k) => { let p = 1; for (let i = 1; i <= k; i++) p *= Math.cos((A[i] - A[i - 1]) * R) ** 2; return p; };
  const lens = (a, i) => { const s = svg('svg', { viewBox: '-50 -50 100 100', 'aria-hidden': 'true' }, svg('g', { transform: `rotate(${a})` }, Array.from({ length: 9 }, (_, k) => { const x = (k - 4) * 8.4, y = Math.sqrt(40 * 40 - x * x); return svg('line', { x1: x, y1: -y, x2: x, y2: y }); }), svg('path', { class: 'mark', d: 'M0 -50V-39M0 50V39' }))); return h('span', { class: 'lens' }, pic('lens'), s, h('small', {}, `${a}°`)); };
  function draw() { const n = A.length, out = share(n - 1); el.style.setProperty('--n', String(n)); const ray = (p, first) => { const r = h('i', { class: 'ray' }); r.style.opacity = String(first ? 1 : Math.max(0, p) ** 0.6); return r; };
    const scr = h('span', { class: 'screen' }, h('i')); scr.firstChild.style.opacity = String(out ** 0.6); el.replaceChildren(h('span', { class: 'lamp' }, pic('lampon')), ray(1, true), ...A.flatMap((a, i) => [lens(a, i), ray(share(i))]), scr); el.dataset.out = String(Math.round(out * 100)); }
  const api = { el, get angles() { return [...A]; }, out: () => share(A.length - 1), set(x) { A = [...x]; draw(); } }; draw(); return api;
}

/** Counters that grow: names and numbers with a bar each. */
export function bars(names, { max = 100, unit = '' } = {}) { css(); const el = h('div', { class: 'q0-bars', translate: 'no' }), rows = names.map((n) => { const i = h('i'), b = h('b', {}, '0'); el.append(h('span', { class: 'q0-bar' }, h('small', {}, n), h('span', {}, i), b)); return { i, b }; }); return { el, set(v, top = max) { rows.forEach((r, k) => { r.i.style.width = `${Math.min(100, (100 * (v[k] || 0)) / (top || 1))}%`; r.b.textContent = `${v[k] ?? 0}${unit}`; }); } }; }

/** Two qubits, four boxes: the arrows of 00, 01, 10, 11 as four numbers. Gates: H, X, Z on wire 0 or 1, L = "flip the second if the first is 1". */
export const START = [1, 0, 0, 0];
export function gate(s, g, w = 0) {
  const q = Math.SQRT1_2, o = [...s]; if (g === 'L') return [s[0], s[1], s[3], s[2]];
  for (const [i, j] of w === 0 ? [[0, 2], [1, 3]] : [[0, 1], [2, 3]]) { const a = s[i], b = s[j]; if (g === 'X') { o[i] = b; o[j] = a; } else if (g === 'Z') o[j] = -b; else if (g === 'H') { o[i] = (a + b) * q; o[j] = (a - b) * q; } } return o;
}
export const measure = (s) => { let r = rand(1000000) / 1000000; for (let i = 0; i < 4; i++) { r -= s[i] * s[i]; if (r < 0) return i; } return s.findLastIndex((x) => x * x > 1e-9); };
export const BOX = ['00', '01', '10', '11'];
/** Arrows on a line of numbers, one after the other; the last one shows where you end up. */
export function numline(L, { lo = -7, hi = 7 } = {}) {
  css(); const X = (v) => ((v - lo) / (hi - lo)) * 430 + 15, g = svg('g', {}), s = svg('svg', { viewBox: '0 0 460 128', class: 'q0-num', role: 'img' }, svg('line', { class: 'ax', x1: 8, y1: 96, x2: 452, y2: 96 }), ...Array.from({ length: hi - lo + 1 }, (_, i) => { const v = lo + i, e = svg('text', { x: X(v), y: 116 }); e.textContent = v < 0 ? `−${-v}` : String(v); return svg('g', {}, svg('line', { class: 'ax', x1: X(v), y1: 91, x2: X(v), y2: 101 }), e); }), g);
  const arrow = (a, b, y, c) => { if (a === b) return svg('circle', { cx: X(a), cy: y, r: 3.5, class: c }); const d = Math.sign(b - a), p = X(a), q = X(b); return svg('path', { class: c, d: `M${p} ${y - 3.5}H${q - d * 13}V${y - 9}L${q} ${y}L${q - d * 13} ${y + 9}V${y + 3.5}H${p}z` }); };
  return { el: h('div', { class: 'q0-col' }, s), set(list, sum = true) { let at = 0; const kids = list.map((v, i) => { const e = arrow(at, at + v, 20 + i * 24, i % 2 ? 'b' : 'a'); at += v; return e; }); if (sum) kids.push(arrow(0, at, 78, 'c')); g.replaceChildren(...kids); s.setAttribute('aria-label', L(`you end at ${at}`, `итог: ${at}`)); } };
}
