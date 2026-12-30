// The things of the course "Quantum networks": a chip that is asked many times, a valley in the dark, a fibre that swallows light, a line
// of stations with linked pairs, two waiting rooms, a field of pairs that is washed, two small machines, a dial for a teleported arrow.
// Used by the widgets (w/w0-*.js) and by the scenes under the tasks (live/tasks/quantum-net.js). All chances are drawn in the page.
import { h, svg, wait, calm, bulb, css as liveCss } from './kit.js';
import { btn, btns, say, stack } from './tools.js';
import * as C from './tools-chain.js';
const DIR = '/assets/academy/zero/qnet/', times = (n, f) => Array.from({ length: n }, (_, i) => f(i)), live = () => h('p', { class: 'b0-out', role: 'status' });
export function css() {
  liveCss(); const b = C.css(); if (document.querySelector('link[data-w0]')) return b;
  return Promise.all([b, new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `${DIR}w0.css`; l.dataset.w0 = ''; l.onload = l.onerror = () => ok(); document.head.append(l); setTimeout(ok, 1500); })]);
}
css();
export const src = (n) => `${DIR}s/${n}.webp`;
export const img = (n, cls = '') => h('img', { src: src(n), class: `w0-i ${cls}`, alt: '', draggable: 'false', decoding: 'async' });
export const num = (n, L) => n.toLocaleString(L('en-US', 'ru-RU'), { useGrouping: L('always', 'min2'), maximumFractionDigits: 3 });
/** How many of n come through when each has the chance p. */
export function draw(n, p) { if (n > 4000) { let s = 0; for (let i = 0; i < 12; i++) s += Math.random(); return Math.max(0, Math.min(n, Math.round(n * p + (s - 6) * Math.sqrt(n * p * (1 - p))))); } let k = 0; for (let i = 0; i < n; i++) k += Math.random() < p; return k; }
export function slider(name, { min = 0, max = 10, value = 0, step = 1, fmt = String, on }) {
  const b = h('b', { translate: 'no' }), i = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(value), 'aria-label': name }), put = () => { b.textContent = fmt(Number(i.value)); i.setAttribute('aria-valuetext', b.textContent); };
  i.addEventListener('input', () => { put(); on?.(Number(i.value)); }); put(); return { el: h('label', { class: 'b0-slide' }, h('span', {}, name, ' ', b), i), input: i, get value() { return Number(i.value); }, set value(v) { i.value = String(v); put(); } };
}

/** Ask the chip: each press is a series of tries; every series leaves a dot on the ruler from 0 to 100. */
export function shots(L, { p = 0.5, sizes = [10, 100, 1000], hint, onrun } = {}) {
  let P = p; const out = live(), rows = {}, api = { set p(v) { P = v; }, get p() { return P; }, clear() { for (const k in rows) rows[k].replaceChildren(); out.textContent = ''; }, n: {} };
  const box = h('div', { class: 'w0-shots' }, sizes.map((n) => { rows[n] = h('span', { class: 'w0-track' }); api.n[n] = []; return h('div', {}, h('small', {}, num(n, L)), rows[n]); }), h('div', { class: 'w0-scale', 'aria-hidden': 'true' }, h('small'), h('span', {}, h('i', {}, '0'), h('i', {}, '50'), h('i', {}, '100'))));
  function run(n) { const k = draw(n, P), per = Math.round((100 * k) / n), d = h('i'); d.style.left = `${per}%`; const r = rows[n]; if (r.children.length > 15) r.firstChild.remove(); r.append(d); api.n[n].push(per); out.textContent = L(`Tries: ${num(n, L)}. A one came ${num(k, L)} times, that is ${per} of 100.`, `Попыток: ${num(n, L)}. Единица выпала ${num(k, L)} раз, это ${per} из 100.`); onrun?.(n, per, api); }
  api.el = stack(hint ? say(hint) : null, box, out, btns(sizes.map((n) => btn(L(`${num(n, L)} tries`, `${num(n, L)} попыток`), () => run(n), 'pri')))); return api;
}

/** A valley in the dark. Set the knob, ask, and one height appears. f(i) = height at knob i, 0 … n−1. */
export function valley(L, { f, n = 21, hint, value = 0, onask, open = false, noise = 0, verb } = {}) {
  const W = 400, H = 170, hi = Math.max(...times(n, f)), X = (i) => 14 + (i / (n - 1)) * (W - 28), Y = (v) => H - 14 - (v / hi) * (H - 40), seen = new Map(), out = live();
  const hill = svg('path', { class: 'hill', d: `M${X(0)} ${H} ${times((n - 1) * 4 + 1, (k) => { const i = k / 4, a = Math.floor(i), t = i - a, v = f(a) + (f(Math.min(n - 1, a + 1)) - f(a)) * t; return `L${X(i).toFixed(1)} ${Y(v).toFixed(1)}`; }).join(' ')} L${X(n - 1)} ${H} Z` }), at = svg('line', { class: 'at', y1: 8, y2: H }), dots = svg('g');
  const pic = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'w0-valley', role: 'img', 'aria-label': L('Heights that were measured so far', 'Высоты, которые уже измерены') }, hill, at, dots), put = (v) => { at.setAttribute('x1', X(v)); at.setAttribute('x2', X(v)); };
  const s = slider(L('knob', 'ручка'), { min: 0, max: n - 1, value, on: put }); put(value); pic.classList.toggle('open', open);
  function ask(i = s.value) { s.value = i; put(i); const v = Math.max(0, f(i) + (noise ? Math.round((Math.random() * 2 - 1) * noise) : 0)), old = seen.get(i); if (old) old.dot.remove(); const g = svg('g', { class: 'dot' }, svg('circle', { cx: X(i), cy: Y(v), r: 6 }), svg('text', { x: X(i), y: Y(v) - 11 }, String(v))); dots.append(g); for (const o of dots.children) o.classList.toggle('new', o === g); seen.set(i, { v, dot: g }); out.textContent = L(`Knob ${i}: height ${v}. Questions: ${seen.size}.`, `Ручка ${i}: высота ${v}. Вопросов: ${seen.size}.`); onask?.(i, v, api); return v; }
  pic.addEventListener('click', (e) => { const r = pic.getBoundingClientRect(); s.value = Math.max(0, Math.min(n - 1, Math.round((((e.clientX - r.left) / r.width) * W - 14) / (W - 28) * (n - 1)))); put(s.value); });
  const api = { el: stack(hint ? say(hint) : null, pic, s.el, btns(btn(verb || L('ask the chip', 'спросить чип'), () => ask(), 'pri')), out), ask, seen, open() { pic.classList.add('open'); }, knob: s, out }; return api;
}

/** Light in a fibre. Half of it is gone after every "half" kilometres; what arrives is drawn by chance. */
export function fibre(L, { stops = [15, 30, 45], half = 15, n = 100, hint, onsend, words } = {}) {
  const track = h('div', { class: 'w0-fibre', 'aria-hidden': 'true' }, img('spool', 'a'), h('u'), img('jar0', 'z')), out = live(), max = Math.max(...stops); let busy = false;
  const marks = stops.map((k) => { const m = h('em', {}, `${k}`); m.style.left = `${12 + (k / max) * 74}%`; return m; }); track.append(...marks);
  async function send(km) { if (busy) return; busy = true; const p = 0.5 ** (km / half), got = draw(n, p), W = track.clientWidth || 320, fly = times(22, () => { const x = -Math.log2(Math.random()) * half, stop = Math.min(x, km), d = h('i'); track.append(d); d.style.top = `${46 + (Math.random() * 10 - 5)}%`; const to = (0.12 + (stop / max) * 0.74) * W; const a = d.animate([{ transform: `translateX(${0.12 * W}px)`, opacity: 1 }, { transform: `translateX(${to}px)`, opacity: 1, offset: 0.92 }, { transform: `translateX(${to}px)`, opacity: x > km ? 1 : 0 }], { duration: calm() ? 1 : 350 + (stop / max) * 900, delay: calm() ? 0 : Math.random() * 260, fill: 'both', easing: 'linear' }); return a.finished.catch(() => 0).then(() => wait(200)).then(() => d.remove()); }); await Promise.all(fly); if (!track.isConnected) return; out.textContent = words ? words(km, got) : L(`${km} km: ${num(got, L)} of ${num(n, L)} arrived.`, `${km} км: дошло ${num(got, L)} из ${num(n, L)}.`); busy = false; onsend?.(km, got, api); return got; }
  const api = { el: stack(hint ? say(hint) : null, track, out, btns(stops.map((k) => btn(L(`${k} km`, `${k} км`), () => send(k), 'pri')))), send }; return api;
}

/** Stations in a row and the linked pairs between them. nodes: [label, sprite]; links: [[a, b]]. A press on a station that holds two ends joins them. */
export function line(L, { nodes, links = [], hint, press, onjoin, onlink, words, ratio = 2.5, free = false } = {}) {
  const N = nodes.length, S = links.map((x) => [...x]), out = live(), x = (i) => 9 + (82 * i) / (N - 1), arcs = svg('svg', { viewBox: '0 0 100 40', preserveAspectRatio: 'none', 'aria-hidden': 'true' }), box = h('div', { class: 'w0-line' }, arcs); box.style.aspectRatio = String(ratio);
  const E = nodes.map(([t, s], i) => { const e = h(press === false ? 'span' : 'button', { class: 'w0-node', ...(press === false ? {} : { type: 'button', onclick: () => (press ? press(i, api) : join(i)) }) }, img(s || 'jar1'), h('small', {}, t)); e.style.left = `${x(i)}%`; e.style.width = `${Math.min(24, 78 / N)}%`; box.append(e); return e; });
  const ends = (i) => S.filter((l) => l.includes(i)), far = (l, i) => (l[0] === i ? l[1] : l[0]);
  function join(i) { const e = ends(i); if (e.length !== 2) { out.textContent = i === 0 || i === N - 1 ? L('This is one of the two who want to be linked.', 'Это один из тех двоих, кого нужно связать.') : L('This station does not hold two ends.', 'У этой станции в руках нет двух концов.'); return false; } const a = far(e[0], i), b = far(e[1], i); S.splice(S.indexOf(e[0]), 1); S.splice(S.indexOf(e[1]), 1); S.push([Math.min(a, b), Math.max(a, b)]); draw_(); onjoin?.(api, i); return true; }
  function link(a, b) { if (!S.some((l) => l[0] === a && l[1] === b)) S.push([a, b]); draw_(); onlink?.(api); }
  function draw_() { arcs.replaceChildren(...S.map(([a, b]) => svg('path', { d: `M${x(a)} 24 Q${(x(a) + x(b)) / 2} ${Math.max(-18, 14 - 9 * (b - a))} ${x(b)} 24`, class: b - a > 1 ? 'long' : '' }))); E.forEach((e, i) => { e.classList.toggle('two', ends(i).length === 2); e.classList.toggle('idle', !ends(i).length && i > 0 && i < N - 1); }); if (words) out.textContent = words(S, api); }
  const api = { el: stack(hint ? say(hint) : null, box, out), S, join, link, set(l) { S.splice(0, S.length, ...l.map((q) => [...q])); draw_(); }, whole: () => S.length === 1 && S[0][0] === 0 && S[0][1] === N - 1, out, draw: draw_, nodes: E }; draw_(); if (free) out.textContent = ''; return api;
}

/** Two sides try to make a linked pair, chance p at every try. Without memory both have to succeed in the same try. life: how many tries a finished half keeps. */
export function duo(L, { p = 0.25, memory = false, life = Infinity, hint, ondone, need = 3 } = {}) {
  let t = 0, a = 0, b = 0, busy = false; const runs = [], out = live(), log = h('p', { class: 'w0-runs', translate: 'no' }), side = (n) => { const e = h('div', { class: 'w0-side' }, img('jar0', 'off'), img('jar1', 'on'), h('small', {}, n)); return e; }, A = side(L('left half', 'левая')), B = side(L('right half', 'правая'));
  const put = () => { A.classList.toggle('lit', !!a); B.classList.toggle('lit', !!b); }; let life_ = life;
  function step() { t++; if (!memory) { a = b = 0; } else { if (a && t - a > life_) a = 0; if (b && t - b > life_) b = 0; } if (!a && Math.random() < p) a = t; if (!b && Math.random() < p) b = t; put(); if (a && b) { runs.push(t); out.textContent = L(`Both at try ${t}. The line stands.`, `Обе на попытке ${t}. Линия есть.`); log.textContent = `${L('tries needed', 'ушло попыток')}: ${runs.slice(-8).join(' · ')}`; ondone?.(runs, api); t = 0; const [x, y] = [a, b]; a = b = 0; A.classList.toggle('lit', !!x); B.classList.toggle('lit', !!y); return true; } out.textContent = L(`Try ${t}: `, `Попытка ${t}: `) + (a || b ? (memory ? L('one half is ready and waits.', 'одна половина готова и ждёт.') : L('only one half. It is lost.', 'только одна половина. Она пропала.')) : L('nothing.', 'ничего.')); return false; }
  async function go() { if (busy) return; busy = true; for (let i = 0; i < 400 && A.isConnected; i++) { if (step()) break; await wait(t > 14 ? 25 : 95); } busy = false; }
  const api = { el: stack(hint ? say(hint) : null, h('div', { class: 'w0-duo' }, A, h('b', { 'aria-hidden': 'true' }), B), out, btns(btn(L('one try', 'одна попытка'), () => { if (!busy) step(); }), btn(L('until it works', 'пока не выйдет'), go, 'pri')), log), runs, set life(v) { life_ = v; } }; return api;
}

/** A field of 200 pairs, each good or bad. wash() compares two at a time, keeps one if they agree and throws both away if not. */
export function pairs(L, { good = 80, n = 200, hint, onwash, slide = false, verb } = {}) {
  let q = good, F = [], round = 0; const box = h('div', { class: 'w0-pairs', 'aria-hidden': 'true' }), out = live(), fresh = () => { const k = Math.round((n * q) / 100); F = times(n, (i) => i < k); for (let i = n - 1; i; i--) { const j = Math.floor(Math.random() * (i + 1)); [F[i], F[j]] = [F[j], F[i]]; } round = 0; put(); }, per = () => (F.length ? Math.round((100 * F.filter(Boolean).length) / F.length) : 0);
  const put = () => { box.replaceChildren(...F.map((g) => h('i', { class: g ? 'g' : '' }))); out.textContent = L(`Pairs: ${F.length}. Good ones: ${per()} of 100.`, `Пар: ${F.length}. Хороших: ${per()} из 100.`); };
  function wash() { if (F.length < 2) return; const o = []; for (let i = 0; i + 1 < F.length; i += 2) if (F[i] === F[i + 1]) o.push(F[i]); F = o; round++; put(); onwash?.(per(), round, F.length, api); }
  const s = slide ? slider(L('good pairs at the start', 'хороших пар в начале'), { min: 50, max: 95, step: 5, value: good, fmt: (v) => L(`${v} of 100`, `${v} из 100`), on: (v) => { q = v; fresh(); } }) : null; fresh();
  const api = { el: stack(hint ? say(hint) : null, s?.el, box, out, btns(btn(verb || L('compare two by two', 'сравнить попарно'), wash, 'pri'), btn(L('new pairs', 'новые пары'), fresh))), per, fresh, get n() { return F.length; }, get start() { return q; } }; return api;
}

/** Two small machines and the jobs that tie the qubits together. Press a qubit: it moves to the other machine. */
export function halves(L, { n = 6, links, side, hint, onmove, words } = {}) {
  const S = side ? [...side] : times(n, (i) => i % 2), out = live(), art = svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }), box = h('div', { class: 'w0-halves' }, h('span', { class: 'm a' }, L('machine A', 'машина А')), h('span', { class: 'm b' }, L('machine B', 'машина Б')), art), Q = times(n, (i) => { const b = h('button', { type: 'button', class: 'w0-q', translate: 'no', 'aria-label': L(`qubit ${i + 1}: move to the other machine`, `кубит ${i + 1}: перенести в другую машину`), onclick: () => { S[i] = 1 - S[i]; put(); onmove?.(api); } }, String(i + 1)); box.append(b); return b; });
  const cut = () => links.filter(([a, b]) => S[a] !== S[b]).length, sizes = () => [S.filter((x) => !x).length, S.filter((x) => x).length];
  function put() { const P = [], c = [0, 0], tot = sizes(); S.forEach((s, i) => { const k = c[s]++, y = 22 + ((k + 0.5) / Math.max(3, tot[s])) * 70, x = s ? 72 + (k % 2) * 12 : 16 + (k % 2) * 12; P[i] = [x, y]; Q[i].style.left = `${x}%`; Q[i].style.top = `${y}%`; }); art.replaceChildren(...links.map(([a, b]) => svg('line', { x1: P[a][0], y1: P[a][1], x2: P[b][0], y2: P[b][1], class: S[a] !== S[b] ? 'cut' : '' }))); const [x, y] = sizes(); out.textContent = words ? words(cut(), x, y) : L(`A: ${x}, B: ${y}. Jobs across the gap: ${cut()}.`, `А: ${x}, Б: ${y}. Работ через щель: ${cut()}.`); }
  const api = { el: stack(hint ? say(hint) : null, box, out), S, cut, sizes }; put(); return api;
}

/** The dial of "Quantum from zero": 0 on top, 1 at the right. The arrow and its opposite mean the same, so the tip is always drawn in the upper half. */
export function dial(name, a = 1, b = 0) {
  const hand = svg('g', { class: 'hand' }, svg('path', { d: 'M48.4 50 L48.4 20 L44 20 L50 9 L56 20 L51.6 20 L51.6 50 Z' })), el = h('div', { class: 'w0-dial' }, svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, svg('circle', { cx: 50, cy: 50, r: 47 }), svg('text', { x: 50, y: 7.5, class: 't' }, '0'), svg('text', { x: 95, y: 53 }, '1'), hand, svg('circle', { cx: 50, cy: 50, r: 4, class: 'pin' })), h('small', {}, name));
  const api = { el, a, b, set(x, y) { if (x < -1e-9 || (Math.abs(x) < 1e-9 && y < 0)) { x = -x; y = -y; } api.a = x; api.b = y; hand.style.transform = `rotate(${(Math.atan2(y, x) * 180) / Math.PI}deg)`; el.classList.remove('gone'); }, gone() { el.classList.add('gone'); }, same: (o) => Math.abs(api.a * o.a + api.b * o.b) > 0.9999 }; api.set(a, b); return api;
}
/** Teleports the real state (a, b) with the full rule for three qubits: message, my half, the half of the friend. */
export function teleport(a, b) {
  const r = Math.SQRT1_2; let s = new Array(8).fill(0); for (const [m, v] of [[0, a], [1, b]]) { s[m * 4 + 0] = v * r; s[m * 4 + 3] = v * r; }      // index = message·4 + mine·2 + friend; the pair is 00 + 11
  s = s.map((_, i) => (i & 4 ? s[i ^ 2] : s[i]));                                                                                                  // if the message is 1, turn my half
  s = s.map((_, i) => (i & 4 ? (s[i ^ 4] - s[i]) * r : (s[i] + s[i | 4]) * r));                                                                    // the mirror H on the message
  const p = times(4, (k) => s[k * 2] ** 2 + s[k * 2 + 1] ** 2); let x = Math.random() * (p[0] + p[1] + p[2] + p[3]), k = 0; while (k < 3 && x >= p[k]) x -= p[k++];
  const n = Math.sqrt(p[k]); return { sign: k >> 1, flip: k & 1, got: [s[k * 2] / n, s[k * 2 + 1] / n] };
}
export const flip = ([a, b]) => [b, a], sign = ([a, b]) => [a, -b];

/** Three rows of lamps: the first two are given, the third is set by hand. good() when each lamp follows the rule "different → 1". */
export function xorset(L, { a, b, names, hint, onok, done } = {}) {
  const n = a.length, S = times(n, () => 0), out = live(), row = (v, t) => { const B = v.map((x) => { const l = bulb(); l.set(x); return l; }); return h('div', { class: 'w0-xrow' }, h('small', {}, t), h('span', {}, B.map((l) => l.el))); }, B = S.map(() => bulb());
  const third = h('div', { class: 'w0-xrow set' }, h('small', {}, names[2]), h('span', {}, B.map((l, i) => h('button', { type: 'button', class: 'lv-tap', 'aria-label': L(`lamp ${i + 1}`, `лампа ${i + 1}`), onclick: () => { S[i] ^= 1; l.set(S[i]); check(); } }, l.el)))); let won = false;
  B.forEach((l) => l.set(0)); function check() { const w = S.filter((x, i) => x === (a[i] ^ b[i])).length; if (w === n) { out.textContent = done || L('It fits.', 'Сходится.'); if (!won) { won = true; onok?.(api); } } else out.textContent = L(`Right lamps: ${w} of ${n}.`, `Верных ламп: ${w} из ${n}.`); }
  const api = { el: stack(hint ? say(hint) : null, h('div', { class: 'w0-xor' }, row(a, names[0]), row(b, names[1]), third), out), S }; return api;
}

/** The spot of a beam: twice as far, twice as wide, and the same light on four times the area. */
export function spot(L, { max = 5, value = 1, hint, onset, light = 3600 } = {}) {
  const T = times(max * max, () => h('i')), grid = h('div', { class: 'w0-spot', 'aria-hidden': 'true' }, T), out = live(); grid.style.gridTemplateColumns = `repeat(${max}, 1fr)`; const put = (d) => { T.forEach((t, k) => { const on = k % max < d && Math.floor(k / max) < d; t.style.opacity = on ? '1' : '.1'; t.style.background = on ? `rgba(255,190,96,${Math.max(0.16, 1 / d ** 1.2)})` : ''; }); out.textContent = L(`Distance × ${d}: ${d * d} ${d === 1 ? 'tile' : 'tiles'}, ${num(light / (d * d), L)} on each.`, `Расстояние × ${d}. Плиток: ${d * d}, на каждую приходится ${num(light / (d * d), L)}.`); onset?.(d); };
  const s = slider(L('distance', 'расстояние'), { min: 1, max, value, fmt: (v) => `× ${v}`, on: put }); put(value); return { el: stack(hint ? say(hint) : null, grid, s.el, out), slider: s };
}

/** Boxes on a belt: how many are waiting after some time. */
export function belt(L, { hint, words } = {}) {
  const row = h('div', { class: 'w0-belt', 'aria-hidden': 'true' }), out = live(), api = { el: stack(hint ? say(hint) : null, row, out), out, set(n, text) { const k = Math.min(9, Math.max(0, Math.round(n))); row.replaceChildren(...times(k, () => img('crate')), n > 9 ? h('b', { translate: 'no' }, `… ${num(Math.round(n), L)}`) : ''); out.textContent = text ?? words?.(n) ?? ''; } }; api.set(0); return api;
}
export const { cards, counter, bars, sheet, route } = C;
export { h, svg, wait, calm, bulb, btn, btns, say, stack, times, live };
