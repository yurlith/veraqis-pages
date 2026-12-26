// The toy network of the course "Networks and security from zero": a map with houses and postcards that travel, numbered cards, lists
// that are read from top to bottom, doors, bars, years. Used by the widgets (w/n0-*.js) and by the scenes of the tasks
// (live/tasks/net-zero.js). Nothing here ever talks to a real network: every host and every address is invented.
import { h, svg, wait, calm } from './kit.js';
const DIR = '/assets/academy/zero/net/';
export function css() {
  if (document.querySelector('link[data-n0]')) return Promise.resolve();
  return new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `${DIR}n0.css`; l.dataset.n0 = ''; l.onload = l.onerror = () => ok(); document.head.append(l); setTimeout(ok, 1500); });
}
css();
export const src = (n) => `${DIR}s/${n}.webp`;
export const img = (n, cls = '') => h('img', { src: src(n), class: `n0-i ${cls}`, alt: '', draggable: 'false', decoding: 'async' });
const kids = (...k) => k.flat(3).filter((x) => x != null && x !== false);

/** A map. nodes: { id: [x %, y %, sprite, label, width %] }, links: [[a, b], …]. send() walks a postcard or an envelope along a path. */
export function map({ nodes, links = [], ratio = 2, press }) {
  const lines = svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }), el = h('div', { class: 'n0-map' }, lines), N = {}, W = {};
  el.style.aspectRatio = String(ratio);
  for (const [a, b] of links) { const l = svg('line', { x1: nodes[a][0], y1: nodes[a][1], x2: nodes[b][0], y2: nodes[b][1] }); W[`${a} ${b}`] = W[`${b} ${a}`] = l; lines.append(l); }
  for (const [id, [x, y, pic, label, w = 17]] of Object.entries(nodes)) {
    const t = h('small', {}, label ?? ''), e = h(press ? 'button' : 'span', { class: 'n0-node', ...(press ? { type: 'button', onclick: () => press(id), 'aria-label': label || id } : {}) }, pic ? img(pic) : h('i', { class: 'n0-hub' }), t);
    Object.assign(e.style, { left: `${x}%`, top: `${y}%`, width: `${w}%` }); e.label = (s) => { t.textContent = s; }; N[id] = e; el.append(e);
  }
  const spot = (e, id, dy = 0) => Object.assign(e.style, { left: `${nodes[id][0]}%`, top: `${nodes[id][1] + dy}%` });
  return { el, node: (id) => N[id], line: (a, b) => W[`${a} ${b}`], set(id, cls, on = true) { N[id].classList.toggle(cls, on); }, clear() { for (const e of Object.values(N)) e.classList.remove('hit', 'bad', 'dim', 'now'); for (const e of el.querySelectorAll('.n0-pk')) e.remove(); for (const l of lines.children) l.classList.remove('on', 'cut'); },
    pic(id, name) { N[id].querySelector('img').src = src(name); },
    async send(path, { what = 'card', text = '', ms = 620, alive = () => true, keep = false, lose = false, cls = '' } = {}) {
      const p = h('span', { class: `n0-pk ${cls}` }, img(what), text !== '' ? h('b', {}, text) : null); p.style.transitionDuration = '0ms'; spot(p, path[0]); el.append(p); void p.offsetWidth; p.style.transitionDuration = `${calm() ? 0 : ms}ms`;
      for (let i = 1; i < path.length; i++) {
        const l = W[`${path[i - 1]} ${path[i]}`]; l?.classList.add('on'); const last = lose && i === path.length - 1;
        if (last) { const a = nodes[path[i - 1]], b = nodes[path[i]]; Object.assign(p.style, { left: `${(a[0] + b[0]) / 2}%`, top: `${(a[1] + b[1]) / 2}%` }); await wait(ms); p.classList.add('fall'); await wait(420); p.remove(); return p; }
        spot(p, path[i]); await wait(ms + 40); if (!alive()) { p.remove(); return p; }
      }
      if (!keep) { p.classList.add('in'); await wait(180); p.remove(); } return p;
    } };
}

/** Numbered postcards side by side; place(order) moves them, a missing one leaves a gap. list: [[number, text], …] */
export function cards(list, { what = 'card', press, slots = list.length } = {}) {
  const el = h('div', { class: `n0-cards${slots > 3 ? ' many' : ''}` }), w = 100 / slots, E = list.map(([n, t], i) => { const e = h(press ? 'button' : 'span', { class: 'n0-card', ...(press ? { type: 'button', onclick: () => press(i), 'aria-label': `${n}: ${t ?? ''}` } : {}) }, img(what), h('b', {}, n ?? ''), t != null && t !== '' ? h('em', {}, t) : null); e.style.width = `calc(${w}% - 6px)`; el.append(e); return e; });
  el.style.aspectRatio = String(slots * 1.32);
  const put = (i, slot) => { E[i].style.left = `calc(${slot * w}% + 3px)`; };
  const api = { el, list: E, put, place(order) { order.forEach((i, slot) => i != null && put(i, slot)); }, cls(i, c, on = true) { E[i].classList.toggle(c, on); }, clear() { E.forEach((e) => { e.className = 'n0-card'; }); } }; api.place(list.map((_, i) => i)); return api;
}

/** A list that is read from top to bottom. rows: arrays of cells. */
export function list(rows, { head, press, cls = '' } = {}) {
  const R = rows.map((r, i) => { const e = h(press ? 'button' : 'div', { class: 'n0-row', ...(press ? { type: 'button', onclick: () => press(i) } : {}) }, r.map((c) => h('span', {}, c))); return e; });
  const el = h('div', { class: `n0-list c${rows[0]?.length || head?.length || 1} ${cls}` }, head ? h('div', { class: 'n0-row head' }, head.map((c) => h('span', {}, c))) : null, R);
  return { el, rows: R, cls(i, c, on = true) { R[i]?.classList.toggle(c, on); }, clear() { R.forEach((e) => { e.classList.remove('now', 'hit', 'bad', 'dim'); }); },
    async walk(to = R.length - 1, { ms = 420, alive = () => true, end = 'hit' } = {}) { for (let i = 0; i <= to; i++) { R.forEach((e, k) => e.classList.toggle('now', k === i)); await wait(ms); if (!alive()) return; } R[to]?.classList.remove('now'); if (end) R[to]?.classList.add(end); } };
}

/** Doors in a row. list: [{ n, open, note }] */
export function doors(items, { press } = {}) {
  const D = items.map((d, i) => { const e = h(press ? 'button' : 'span', { class: `n0-door${d.open ? ' open' : ''}`, ...(press ? { type: 'button', onclick: () => press(i), 'aria-label': `${d.n}${d.note ? ', ' + d.note : ''}` } : {}) }, h('b', {}, String(d.n)), h('span', { class: 'leaf' }, img('door0', 'a'), img('door1', 'b')), d.note != null ? h('small', {}, d.note) : null); return e; });
  return { el: h('div', { class: 'n0-doors' }, D), list: D, set(i, on) { D[i].classList.toggle('open', on); }, cls(i, c, on = true) { D[i].classList.toggle(c, on); }, clear() { D.forEach((e) => e.classList.remove('hit', 'bad', 'now', 'dim')); }, async knock(i) { D[i].classList.add('knock'); await wait(360); D[i].classList.remove('knock'); } };
}

/** A bar with a number: how full, how much. */
export function gauge(label, max, cls = '') {
  const i = h('i'), n = h('b', {}, '0'), el = h('div', { class: `n0-gauge ${cls}` }, h('small', {}, label), h('span', {}, i), n);
  return { el, set(v, text) { i.style.width = `${Math.max(0, Math.min(100, (v / max) * 100))}%`; n.textContent = text ?? String(v); el.classList.toggle('full', v >= max); } };
}

/** Years from a to b with bars on them. */
export function years(a, b, step = 5) {
  const el = h('div', { class: 'n0-years' }), x = (y) => ((y - a) / (b - a)) * 100, axis = h('div', { class: 'axis' });
  for (let y = a; y <= b; y += step) { const t = h('span', {}, String(y)); t.style.left = `${x(y)}%`; axis.append(t); } el.append(axis);
  return { el, bar(label, cls = '') { const i = h('i', { class: cls }), e = h('div', { class: 'bar' }, i, h('small', {}, label)); el.insertBefore(e, axis); return { set(p, q) { i.style.left = `${Math.max(0, x(p))}%`; i.style.width = `${Math.max(0, x(Math.min(q, b)) - x(p))}%`; }, el: e }; },
    mark(label) { const m = h('div', { class: 'mark' }, h('small', {}, label)); el.append(m); return { set(y) { m.style.left = `${Math.max(0, Math.min(100, x(y)))}%`; m.classList.toggle('late', x(y) > 70); }, el: m }; } };
}
export const line = (...k) => h('div', { class: 'n0-line' }, kids(k));
export const col = (...k) => h('div', { class: 'n0-col' }, kids(k));
export const say = (t = '') => h('p', { class: 'n0-say' }, t);
export const paper = (rows, cls = '') => { const E = rows.map(([a, b]) => h('span', {}, a ? h('small', {}, a) : null, h('b', {}, b))); return { el: h('div', { class: `n0-paper ${cls}` }, E), rows: E, set(i, v) { E[i].querySelector('b').textContent = v; }, cls(i, c, on = true) { E[i].classList.toggle(c, on); } }; };
