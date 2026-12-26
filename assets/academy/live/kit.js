// Living things for the tasks: lamps, weights, clocks, locks … drawn from the photographed sprites of the two beginner courses.
// Every thing is { el, set(value) }; it knows nothing about right or wrong.
const DIR = '/assets/academy/zero/', K = `${DIR}computer/s/`, C = `${DIR}crypto/s-`;
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const wait = (ms) => new Promise((r) => setTimeout(r, calm() ? Math.min(ms, 30) : ms));
export function css() {
  if (document.querySelector('link[data-live]')) return Promise.resolve();
  return new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/assets/academy/live/live.css'; l.dataset.live = ''; l.onload = l.onerror = () => ok(); document.head.append(l); setTimeout(ok, 1500); });
}
export function h(tag, at = {}, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(at)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else e.setAttribute(k, v === true ? '' : v); } e.append(...kids.flat(3).filter((x) => x != null && x !== false)); return e; }
export function svg(tag, at = {}, ...kids) { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(at)) if (v != null) e.setAttribute(k, v); e.append(...kids.flat().filter((x) => x != null)); return e; }
const img = (src, cls = '') => h('img', { src: src + '.webp', class: cls, alt: '', draggable: 'false', decoding: 'async' });
const two = (cls, a, b, extra) => { const el = h('span', { class: `lv-two ${cls}` }, extra, img(a, 'a'), img(b, 'b')); return { el, set: (v) => el.classList.toggle('on', !!v) }; };
export const isOn = (v) => v === true || v === 1 || v === '1';

/** The lamp of the first lesson: wooden block, bulb, plate with 0 or 1. */
export const lamp = (note) => { const t = two('lv-lamp', K + 'lamp-0', K + 'lamp-1', h('i', { class: 'lv-glow' })), el = h('span', { class: 'lv-thing' }, t.el, note != null ? h('small', {}, note) : null); return { el, set(v) { const odd = v !== undefined && v !== null && !isOn(v) && v !== 0 && v !== false && v !== '0'; t.set(isOn(v)); el.classList.toggle('odd', odd); el.dataset.odd = odd ? String(v).slice(0, 8) : ''; } }; };
/** A hanging bulb without a plate: small, for rows. */
export const bulb = (note) => { const t = two('lv-bulb', C + 'lamp-off', C + 'lamp-on', h('i', { class: 'lv-glow' })), el = h('span', { class: 'lv-thing' }, t.el, note != null ? h('small', {}, note) : null); return { el, set: (v) => t.set(isOn(v)) }; };
export const toggle = (note) => { const t = two('lv-switch', C + 'switch-down', C + 'switch-up'); return { el: h('span', { class: 'lv-thing' }, t.el, note != null ? h('small', {}, note) : null), set: t.set }; };
/** Several things side by side; set() takes a list or a text of digits. */
export const row = (list, cls = '') => ({ el: h('span', { class: `lv-row ${cls}` }, list.map((x) => x.el)), list, set(v) { const a = v == null ? [] : typeof v === 'string' ? [...v] : Array.isArray(v) ? v : [v]; list.forEach((x, i) => x.set(a[i])); } });
/** Glowing digits. Counts up to a whole number. */
export function digits(cls = '') {
  const el = h('output', { class: `lv-num ${cls}`, translate: 'no' }); let run = 0;
  const put = (t) => { el.textContent = t; el.classList.toggle('long', t.length > 7); el.classList.toggle('longer', t.length > 13); };
  return { el, async set(v, { count = false } = {}) {
    const me = ++run; if (v === undefined || v === null) return put('');
    if (count && !calm() && Number.isInteger(v) && v > 1 && v < 1e15) for (let i = 1; i <= 16; i++) { put(String(Math.round(v * (i / 16) ** 2))); await wait(32); if (me !== run) return; }
    put(typeof v === 'string' ? v : typeof v === 'number' ? String(v) : JSON.stringify(v).replace(/"/g, '')); } };
}
/** Letters on tags; roll() turns the drum to another letter. */
export function tags(cls = '') {
  const el = h('span', { class: `lv-tags ${cls}`, translate: 'no' });
  return { el, set(v) { const a = v == null ? [] : Array.isArray(v) ? v : [...String(v)]; el.replaceChildren(...a.map((c) => h('b', {}, String(c)))); el.classList.toggle('many', a.length > 6); }, get list() { return [...el.children]; },
    async roll(v, abc) { const to = [...String(v ?? '')]; for (let i = 0; i < Math.max(to.length, el.children.length); i++) { const e = el.children[i] || el.appendChild(h('b', {})); const a = abc.indexOf(e.textContent), z = abc.indexOf(to[i] ?? ''); if (!calm() && a >= 0 && z >= 0) { const n = (z - a + abc.length) % abc.length; for (let k = 1; k <= n; k++) { e.textContent = abc[(a + k) % abc.length]; e.classList.add('turn'); await wait(Math.max(24, 170 / n)); } } e.textContent = to[i] ?? ''; e.classList.remove('turn'); } } };
}
export const thing = (name, cls = '', from = 'c') => ({ el: h('span', { class: `lv-pic ${cls}` }, img((from === 'c' ? C : K) + name)), set() {} });
export const swap = (a, b, cls = '', from = 'c') => two(`lv-pic ${cls}`, (from === 'c' ? C : K) + a, (from === 'c' ? C : K) + b);
export const pictures = (names, cls = '') => { const el = h('span', { class: `lv-pic lv-stack ${cls}` }, names.map((n) => { const i = img(K + n); i.dataset.n = n; return i; })); return { el, set: (n) => { for (const i of el.children) i.classList.toggle('on', i.dataset.n === n); } }; };
/** Weights 8 4 2 1: those that count stand there, the others are shadows. */
export const weights = () => { const p = [8, 4, 2, 1], e = p.map((n) => h('span', { class: 'lv-weight' }, img(`${K}weight-${n}`), h('small', {}, n))); return { el: h('span', { class: 'lv-row lv-weights' }, e), set(v) { const a = v == null ? [] : typeof v === 'string' ? [...v] : v; e.forEach((x, i) => x.classList.toggle('on', isOn(a[i]))); } }; };
/** A clock with any number of hours. set({hours, at}) puts the hand; go(steps) walks; mark(n) lights the answer. */
export function dial() {
  const hand = svg('g', { class: 'lv-hand' }, svg('path', { d: 'M-2.2 8 L0 -31 L2.2 8z' }), svg('circle', { r: 3.4 })), nums = svg('g', { class: 'lv-hours' }), spot = svg('circle', { r: 7.4, class: 'lv-spot' }), s = svg('svg', { viewBox: '-50 -50 100 100', 'aria-hidden': 'true' }, spot, nums, hand);
  const el = h('span', { class: 'lv-dial' }, img(C + 'clock'), s); let N = 12, turn = 0; const xy = (n, r) => { const a = (n / N) * 2 * Math.PI; return [Math.sin(a) * r, -Math.cos(a) * r]; };
  const draw = () => { hand.style.transform = `rotate(${turn * 360}deg)`; };
  return { el, set(v) { spot.classList.remove('on'); if (!v) return; N = v.hours; nums.replaceChildren(...(N <= 34 ? Array.from({ length: N }, (_, i) => { const [x, y] = xy(i, N > 24 ? 40 : 38); return svg('text', { x, y: y + (N > 24 ? 1.6 : 2.4), class: N > 24 ? 'xs' : N > 13 ? 's' : '' }, String(i)); }) : [svg('text', { x: 0, y: -35 }, '0')])); hand.style.transition = 'none'; turn = (v.at % N) / N; draw(); void s.getBoundingClientRect(); hand.style.transition = ''; },
    async go(steps, ms = 700) { hand.style.transitionDuration = `${calm() ? 0 : ms}ms`; turn += steps / N; draw(); await wait(ms + 60); }, mark(n) { const ok = Number.isInteger(n) && n >= 0 && n < N; spot.classList.toggle('on', ok); if (ok) { const [x, y] = xy(n, N > 24 ? 40 : 38); spot.setAttribute('cx', x); spot.setAttribute('cy', y); } return ok; } };
}
/** A field of little lights, up to 1,600 of them; more than that stands for more. */
export function field() {
  const c = h('canvas', { width: 480, height: 300 }), el = h('span', { class: 'lv-field' }, c); let run = 0;
  const draw = (n, cols) => { const g = c.getContext('2d'), k = Math.min(n, 1600), w = cols || Math.max(1, Math.ceil(Math.sqrt(k * 1.6))), rows = Math.max(1, Math.ceil(k / w)), s = Math.min(480 / w, 300 / rows, 64), x0 = (480 - w * s) / 2, y0 = (300 - rows * s) / 2; g.clearRect(0, 0, 480, 300); for (let i = 0; i < k; i++) { const x = x0 + (i % w + 0.5) * s, y = y0 + (Math.floor(i / w) + 0.5) * s, r = Math.max(1, s * 0.3), q = g.createRadialGradient(x, y, 0, x, y, r * 1.6); q.addColorStop(0, '#fff3cf'); q.addColorStop(0.45, '#ffc35c'); q.addColorStop(1, 'rgba(255,150,40,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r * 1.6, 0, 7); g.fill(); } };
  return { el, async set(n, { rows = 0 } = {}) { const me = ++run; if (!Number.isInteger(n) || n < 1) return draw(0); const cols = rows ? Math.round(n / rows) : 0, parts = rows || Math.min(n, 16); for (let i = 1; i <= parts; i++) { draw(Math.round((Math.min(n, 1600) * i) / parts), cols); await wait(rows ? 120 : 46); if (me !== run) return; } } };
}
/** A paper tape that comes out of the machine, one value after the other. */
export function tape() { const el = h('span', { class: 'lv-tape', translate: 'no' }); return { el, async set(v) { el.replaceChildren(); if (v == null) return; for (const x of Array.isArray(v) ? v.slice(0, 24) : [v]) { el.append(h('b', {}, typeof x === 'string' ? x : JSON.stringify(x))); await wait(210); if (!el.isConnected) return; } } }; }
/** Letter boxes with a number inside each; open(i) shows it. */
export function boxes() { const el = h('span', { class: 'lv-row lv-boxes' }); let list = []; return { el, set(v) { list = (v || []).map((x, i) => { const t = two('lv-box', K + 'mbox-shut', K + 'mbox-open'), n = h('b', {}, String(x)); return { t, el: h('span', { class: 'lv-thing' }, h('span', { class: 'lv-boxin' }, t.el, n), h('small', {}, String(i))) }; }); el.replaceChildren(...list.map((x) => x.el)); }, open(i, on = true) { if (list[i]) { list[i].t.set(on); list[i].el.classList.toggle('open', on); } }, all(on = true) { list.forEach((_, i) => this.open(i, on)); } }; }
