// VERAQIS Play — NEON RIFT: the course in the game (course.js). Every level belongs to one lesson of the Academy
// (../../academy/path.js) and its portal has a lock (locks.js): when all heroes stand in the portal, the world holds its
// breath and the lock asks up to three small questions about the lesson's idea. The first opens the portal, the other two
// pay a diamond each. Nobody gets stuck: after a wrong try there is a hint and the answer can be shown (then without a reward).
// withCourse(Game) adds the lesson to the level cards, the start card and the result.
import { h, sfx } from '../core.js';
import { LANG, tr } from './i18n.js';
import { grant } from './economy.js';
import { PATH, PARTS, lessonHref, pathHref, progress, saveLock } from '../../academy/path.js';
import { LOCKS, ABC, start, check, answer, optionsOf, goalOf, mixed, counts, caesar, run1, run2, reading, slideValue, say } from './locks.js';

const L = (en, ru) => (LANG === 'ru' ? ru : en);
const NS = 'http://www.w3.org/2000/svg';
const s = (tag, at = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) if (v != null) e.setAttribute(k, v); for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(String(k))); return e; };
const button = (cls, onclick, at, ...kids) => h('button', { class: cls, type: 'button', onclick, ...at }, ...kids);
const pc = (p) => { const x = Math.round(1000 * p) / 10; return `${LANG === 'ru' ? String(x).replace('.', ',') : x} %`; };
const last = { level: 0 };                                   // the lock just answered, for the result screen

// ------------------------------------------------------------------ what a round shows besides its question
function given(r) {
  const out = [];
  if (r.chips) { const list = r.chips.map((c) => tr(c)), code = list.some((c) => /^[A-Z]{3}/.test(c)); out.push(h('ol', { class: `nk-chips${code ? ' nk-chips--code' : ''}` }, list.map((c) => h('li', null, c)))); }
  if (r.rows) out.push(h('div', { class: `nk-rows${r.rows[0][1].length > 6 ? ' nk-rows--many' : ''}` }, r.rows.map(([name, bits]) => h('div', { class: 'nk-row', role: 'img', 'aria-label': `${tr(name)} ${bits.join(' ')}`.trim() }, h('span', { class: 'nk-row-n' }, tr(name)), h('span', { class: 'nk-row-b' }, bits.map((b) => h('i', { class: b ? 'on' : null }, String(b))))))));
  if (r.table) out.push(h('table', { class: 'nk-table' }, h('tbody', null, r.table.map((row, i) => h('tr', null, row.map((c) => h(i ? 'td' : 'th', null, c)))))));
  return out;
}

// ------------------------------------------------------------------ the mechanisms. Each gets the round and c = { v, tries, on(), submit(v) } and gives { el, paint() }
const KINDS = {
  bits(r, c) {
    const sum = r.show ? h('p', { class: 'nk-read' }) : null;
    const lamps = c.v.map((_, i) => button('nk-lamp', () => { c.v[i] ^= 1; c.on(); }, null, h('i', { 'aria-hidden': 'true' }), h('b', null), r.w ? h('span', null, String(r.w[i])) : null));
    return { el: h('div', { class: `nk-lamps${c.v.length > 6 ? ' nk-lamps--many' : ''}` }, h('div', { class: 'nk-lamp-row' }, lamps), sum),
      paint() { lamps.forEach((b, i) => { const on = !!c.v[i]; b.setAttribute('aria-pressed', String(on)); b.children[1].textContent = on ? '1' : '0'; b.setAttribute('aria-label', L(`Lamp ${i + 1} of ${lamps.length}${r.w ? `, weight ${r.w[i]}` : ''}, ${on ? 'on' : 'off'}`, `Лампочка ${i + 1} из ${lamps.length}${r.w ? `, вес ${r.w[i]}` : ''}, ${on ? 'горит' : 'не горит'}`)); }); if (sum) sum.textContent = `${L('On the scales', 'На весах')}: ${c.v.reduce((a, b, i) => a + b * r.w[i], 0)}`; } };
  },
  gate(r, c) {
    const sw = r.names.map((n, i) => button('nk-switch', () => { c.v[i] ^= 1; c.lit = false; c.on(); }, null, h('span', { class: 'nk-switch-k', 'aria-hidden': 'true' }), h('b', null, n))), lamp = h('span', { class: 'nk-bulb', role: 'img' });
    return { el: h('div', { class: 'nk-gate' }, h('div', { class: 'nk-switches' }, sw), h('div', { class: 'nk-door' }, h('code', null, tr(r.text))), lamp),
      paint() { sw.forEach((b, i) => { b.setAttribute('aria-pressed', String(!!c.v[i])); b.setAttribute('aria-label', `${r.names[i]}: ${c.v[i] ? L('on', 'включён') : L('off', 'выключен')}`); }); const known = r.live || c.done, on = known && !!r.f(c.v); lamp.classList.toggle('on', on); lamp.classList.toggle('nk-bulb--q', !known); lamp.setAttribute('aria-label', !known ? L('The lamp shows after checking', 'Лампочка ответит после проверки') : on ? L('The lamp is on', 'Лампочка горит') : L('The lamp is off', 'Лампочка не горит')); } };
  },
  word(r, c) {
    const abc = [...ABC[LANG]], word = [...say(r.goal, LANG)], nums = word.map((ch) => abc.indexOf(ch) + 1); let at = 0; c.v = word.map(() => -1);
    const cells = word.map((_, i) => button('nk-cell', () => { at = i; c.on(); }, null, h('b', null), h('span', null, String(nums[i])))), keys = abc.map((ch, i) => button('nk-key', () => { c.v[at] = i; at = Math.min(at + 1, word.length - 1); c.on(); }, { 'aria-label': ch }, h('b', null, ch), h('span', { 'aria-hidden': 'true' })));
    return { el: h('div', null, h('div', { class: 'nk-word' }, cells), h('div', { class: 'nk-keys' }, keys)),
      paint() { cells.forEach((b, i) => { b.firstChild.textContent = c.v[i] < 0 ? '·' : abc[c.v[i]]; b.classList.toggle('on', i === at && !c.done); b.setAttribute('aria-label', L(`Number ${nums[i]}: ${c.v[i] < 0 ? 'empty' : abc[c.v[i]]}`, `Номер ${nums[i]}: ${c.v[i] < 0 ? 'пусто' : abc[c.v[i]]}`)); }); keys.forEach((b, i) => { b.lastChild.textContent = c.tries || i === 0 || (i + 1) % 5 === 0 ? String(i + 1) : ''; }); } };
  },
  pick(r, c) {
    const bs = optionsOf(r, LANG).map((o, i) => button('nk-opt', () => c.submit(i), null, o));
    return { el: h('div', { class: `nk-opts${bs.every((b) => b.textContent.length < 9) ? ' nk-opts--short' : ''}` }, bs), paint() { bs.forEach((b, i) => { b.classList.toggle('good', c.done && i === r.right); b.classList.toggle('bad', !c.done && c.wrong?.has(i)); if (!c.done && c.wrong?.has(i)) b.disabled = true; }); } };
  },
  many(r, c) {
    const bs = optionsOf(r, LANG).map((o, i) => button(`nk-opt${r.columns ? ' nk-opt--col' : ''}`, () => { c.v = c.v.includes(i) ? c.v.filter((x) => x !== i) : [...c.v, i]; c.on(); }, null, ...(r.columns ? o.split(' ').map((x) => h('span', null, x)) : [o])));
    return { el: h('div', { class: r.columns ? 'nk-opts nk-opts--cols' : 'nk-opts nk-opts--short' }, bs), paint() { bs.forEach((b, i) => b.setAttribute('aria-pressed', String(c.v.includes(i)))); } };
  },
  order(r, c) {
    const bs = mixed(r.items.length).map((x) => ({ x, b: button('nk-line', () => { c.v = c.v.includes(x) ? c.v.filter((y) => y !== x) : [...c.v, x]; c.on(); }, null, h('span', { class: 'nk-line-n' }), h('span', { class: /^[A-Z]{2}/.test(tr(r.items[x])) ? 'nk-code' : null }, tr(r.items[x]))) }));
    return { el: h('div', null, h('p', { class: 'nk-read' }, L('Touch the lines in the right order.', 'Касайся строк по порядку.')), h('div', { class: 'nk-lines' }, bs.map((o) => o.b))),
      paint() { for (const { x, b } of bs) { const k = c.v.indexOf(x); b.firstChild.textContent = k < 0 ? '' : String(k + 1); b.setAttribute('aria-pressed', String(k >= 0)); } } };
  },
  dial(r, c) { return r.ring ? clock(r, c) : slider(r, c, (v) => String(v)); },
  slide(r, c) {
    const W = 300, H = 110, N = 120, of = (t) => (r.log ? r.min * (r.max / r.min) ** t : r.min + (r.max - r.min) * t), back = (x) => (r.log ? Math.log(x / r.min) / Math.log(r.max / r.min) : (x - r.min) / (r.max - r.min)), top = r.log ? 0.5 : 1;
    const px = (t) => 8 + t * (W - 16), py = (p) => H - 10 - (p / top) * (H - 22), dot = s('circle', { r: 6, class: 'nk-dot' }), line = s('polyline', { class: 'nk-curve', points: Array.from({ length: N + 1 }, (_, i) => `${px(i / N).toFixed(1)},${py(r.f(of(i / N))).toFixed(1)}`).join(' ') }), out = h('p', { class: 'nk-read nk-read--big' });
    const fix = (t) => { const x = of(t); return r.log ? Number(x.toPrecision(3)) : Math.round(x / r.step) * r.step; };
    const input = h('input', { type: 'range', min: 0, max: 400, step: 1, class: 'nk-range', 'aria-label': r.log ? L('Temperature', 'Температура') : L('Time', 'Время'), oninput: () => { c.v = fix(input.value / 400); c.on(true); } });
    return { el: h('div', { class: 'nk-slide' }, s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'nk-plot', 'aria-hidden': 'true' }, s('line', { x1: 8, x2: W - 8, y1: H - 10, y2: H - 10, class: 'nk-axis' }), line, dot), input, out),
      paint(live) { const t = back(c.v); if (!live) input.value = String(Math.round(t * 400)); dot.setAttribute('cx', px(t)); dot.setAttribute('cy', py(r.f(c.v))); const val = `${slideValue(r, c.v, LANG)} ${tr(r.unit)}`; out.textContent = L(`${val}: 1 comes up in ${reading(r, c.v, LANG)}`, `${val}: единица выпадает — ${reading(r, c.v, LANG)}`); input.setAttribute('aria-valuetext', out.textContent); } };
  },
  ring(r, c) {
    const abc = [...ABC[LANG]], n = abc.length, text = caesar(say(r.plain, LANG), r.key, LANG), at = (i, rad) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2; return [110 + rad * Math.cos(a), 110 + rad * Math.sin(a)]; };
    const letters = (rad, cls) => abc.map((ch, i) => { const [x, y] = at(i, rad); return s('text', { x, y, class: cls, transform: `rotate(${(i / n) * 360} ${x} ${y})` }, ch); }), inner = s('g', { class: 'nk-ring-in' }, s('circle', { cx: 110, cy: 110, r: 82 }), letters(70, 'nk-ring-c')), mid = s('text', { x: 110, y: 112, class: 'nk-ring-k' }), open = h('p', { class: 'nk-open', role: 'status' });
    let turn = 0; const step = (d) => { c.v = (((c.v + d) % n) + n) % n; turn += d; c.on(); };
    return { el: h('div', { class: 'nk-ringbox' }, h('p', { class: 'nk-secret' }, text), h('div', { class: 'nk-ringrow' }, button('nk-pm', () => step(-1), { 'aria-label': L('Key one less', 'Ключ на один меньше') }, '−'), s('svg', { viewBox: '0 0 220 220', class: 'nk-ring', 'aria-hidden': 'true' }, s('circle', { cx: 110, cy: 110, r: 106, class: 'nk-ring-o' }), letters(94, 'nk-ring-p'), inner, mid), button('nk-pm', () => step(1), { 'aria-label': L('Key one more', 'Ключ на один больше') }, '+')), open),
      paint() { if (((turn % n) + n) % n !== c.v) turn = c.v; inner.style.transform = `rotate(${(-turn / n) * 360}deg)`; mid.textContent = String(c.v); open.textContent = caesar(text, -c.v, LANG); } };
  },
  bars(r, c) {
    const list = counts(r, LANG).slice(0, 8).sort((a, b) => ABC[LANG].indexOf(a[0]) - ABC[LANG].indexOf(b[0])), max = Math.max(...list.map((x) => x[1])), bs = list.map(([ch, k]) => { const bar = h('i', { 'aria-hidden': 'true' }); bar.style.height = `${(100 * k) / max}%`; return button('nk-bar', () => c.submit(ch), { 'aria-label': L(`Sign ${ch}: ${k} times`, `Знак ${ch}: ${k} раз`) }, h('span', { class: 'nk-bar-c' }, String(k)), h('span', { class: 'nk-bar-b' }, bar), h('b', null, ch)); });
    return { el: h('div', null, h('p', { class: 'nk-secret' }, caesar(say(r.plain, LANG), r.key, LANG)), h('div', { class: 'nk-bars' }, bs)), paint() { bs.forEach((b, i) => { b.classList.toggle('good', c.done && list[i][0] === c.v); if (!c.done && c.wrong?.has(list[i][0])) b.disabled = true; }); } };
  },
  arrow(r, c) {
    const pic = compass(), read = h('p', { class: 'nk-read' }), sl = slider({ min: 0, max: 180, step: 5 }, c, (v) => `${v}°`, L('Angle', 'Угол'));
    return { el: h('div', { class: 'nk-q' }, pic.el, h('div', null, sl.el, read)), paint(live) { sl.paint(live); pic.set((c.v * Math.PI) / 180, 0); const p = Math.sin((c.v * Math.PI) / 360) ** 2; read.textContent = L(`0 comes up in ${pc(1 - p)}, 1 in ${pc(p)}`, `0 выпадает в ${pc(1 - p)} случаев, 1 — в ${pc(p)}`); } };
  },
  gates(r, c) {
    const pic = compass(), read = h('p', { class: 'nk-read' }), row = track(r, c);
    return { el: h('div', { class: 'nk-q' }, pic.el, h('div', null, row.el, read)), paint() { row.paint(); const [a, b] = run1(c.v), p = b * b; pic.set(2 * Math.atan2(b, a), 1); read.textContent = L(`0 comes up in ${pc(1 - p)}, 1 in ${pc(p)}`, `0 выпадает в ${pc(1 - p)} случаев, 1 — в ${pc(p)}`); } };
  },
  gates2(r, c) {
    const row = track(r, c), chance = chances(['00', '01', '10', '11']);
    return { el: h('div', null, row.el, chance.el, h('p', { class: 'nk-read' }, L('First digit: A. Second digit: B.', 'Первая цифра — A, вторая — B.'))), paint() { row.paint(); chance.set(run2(c.v).map((a) => a * a)); } };
  },
  grover(r, c) {
    const S = Array.from({ length: r.n }, () => 0), chance = chances(S.map((_, i) => String(i + 1)), r.mark), read = h('p', { class: 'nk-read' }), th = Math.asin(1 / Math.sqrt(r.n));
    const again = button('g-btn g-btn--ghost', () => { c.v = 0; c.on(); }, null, L('From the start', 'Сначала'));
    return { el: h('div', null, chance.el, h('div', { class: 'nk-track-b' }, button('g-btn', () => { c.v = Math.min(c.v + 1, 12); c.on(); }, null, L('One step', 'Сделать шаг')), again), read), stop: true,
      paint() { const p = Math.sin((2 * c.v + 1) * th) ** 2; chance.set(S.map((_, i) => (i === r.mark ? p : (1 - p) / (r.n - 1)))); again.disabled = c.v === 0; read.textContent = L(`Steps: ${c.v}. Chance of the right box: ${pc(p)}`, `Шагов: ${c.v}. Шанс нужного ящика: ${pc(p)}`); } };
  },
};

function slider(r, c, show, label = L('Number', 'Число')) {
  const st = r.step || 1, out = h('output', { class: 'nk-num' }), input = h('input', { type: 'range', class: 'nk-range', min: r.min, max: r.max, step: st, 'aria-label': label, oninput: () => { c.v = Number(input.value); c.on(true); } }), go = (d) => { c.v = Math.max(r.min, Math.min(r.max, c.v + d * st)); c.on(); };
  return { el: h('div', { class: 'nk-slider' }, out, h('div', { class: 'nk-ringrow' }, button('nk-pm', () => go(-1), { 'aria-label': L('Less', 'Меньше') }, '−'), input, button('nk-pm', () => go(1), { 'aria-label': L('More', 'Больше') }, '+'))), paint(live) { out.textContent = show(c.v); if (!live) input.value = String(c.v); } };
}
/** A clock face with any number of hours: drag the hand, or use the buttons and arrow keys. */
function clock(r, c) {
  const n = r.ring, every = n <= 12 ? 1 : n <= 24 ? 2 : 3, at = (i, rad) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2; return [110 + rad * Math.cos(a), 110 + rad * Math.sin(a)]; }, kids = [];
  for (let i = 0; i < n; i++) { const [a, b] = at(i, 103), [x, y] = at(i, i % every ? 97 : 93), [p, q] = at(i, 80); kids.push(s('line', { x1: a, y1: b, x2: x, y2: y, class: 'nk-tick' })); if (i % every === 0) kids.push(s('text', { x: p, y: q, class: 'nk-hour' }, i)); }
  const hand = s('line', { x1: 110, y1: 110, x2: 110, y2: 42, class: 'nk-hand' }), num = s('text', { x: 110, y: 112, class: 'nk-ring-k' }), go = (d) => { c.v = (((c.v + d) % n) + n) % n; turn += d; c.on(); }; let turn = c.v, drag = false;
  const face = s('svg', { viewBox: '0 0 220 220', class: 'nk-clock', role: 'slider', tabindex: 0, 'aria-label': L('Hand of the clock', 'Стрелка часов'), 'aria-valuemin': 0, 'aria-valuemax': n - 1 }, s('circle', { cx: 110, cy: 110, r: 106, class: 'nk-ring-o' }), kids, hand, s('circle', { cx: 110, cy: 110, r: 27, class: 'nk-hub' }), num);
  const aim = (e) => { const b = face.getBoundingClientRect(), a = Math.atan2(e.clientY - b.top - b.height / 2, e.clientX - b.left - b.width / 2) + Math.PI / 2, v = ((Math.round((a / (2 * Math.PI)) * n) % n) + n) % n; if (v !== c.v) { let d = v - c.v; if (d > n / 2) d -= n; if (d < -n / 2) d += n; go(d); } };
  face.addEventListener('pointerdown', (e) => { if (c.done) return; drag = true; try { face.setPointerCapture(e.pointerId); } catch { /* ignore */ } aim(e); }); face.addEventListener('pointermove', (e) => { if (drag && !c.done) aim(e); }); for (const t of ['pointerup', 'pointercancel']) face.addEventListener(t, () => { drag = false; });
  face.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d && !c.done) { e.preventDefault(); go(d); } });
  return { el: h('div', { class: 'nk-ringrow' }, button('nk-pm', () => go(-1), { 'aria-label': L('One hour back', 'На час назад') }, '−'), face, button('nk-pm', () => go(1), { 'aria-label': L('One hour on', 'На час вперёд') }, '+')), paint() { if (((turn % n) + n) % n !== c.v) turn = c.v; hand.style.transform = `rotate(${(turn / n) * 360}deg)`; num.textContent = String(c.v); face.setAttribute('aria-valuenow', c.v); } };
}
/** The qubit's arrow: up is 0, down is 1. */
function compass() {
  const hand = s('g', { class: 'nk-arrow' }, s('line', { x1: 110, y1: 110, x2: 110, y2: 34 }), s('path', { d: 'M110 20l9 18h-18z' }));
  return { el: s('svg', { viewBox: '0 0 220 220', class: 'nk-compass', 'aria-hidden': 'true' }, s('circle', { cx: 110, cy: 110, r: 84, class: 'nk-ring-o' }), s('ellipse', { cx: 110, cy: 110, rx: 84, ry: 22, class: 'nk-eq' }), s('text', { x: 110, y: 13, class: 'nk-pole' }, '0'), s('text', { x: 110, y: 209, class: 'nk-pole' }, '1'), hand, s('circle', { cx: 110, cy: 110, r: 5, class: 'nk-dot' })), set(a) { hand.style.transform = `rotate(${(a * 180) / Math.PI}deg)`; } };
}
function chances(names, mark = -1) {
  const cols = names.map((n, i) => { const bar = h('i'); return { bar, num: h('span', { class: 'nk-bar-c' }), el: h('div', { class: `nk-bar nk-bar--p${i === mark ? ' nk-bar--mark' : ''}` }), n }; }); for (const x of cols) x.el.append(x.num, h('span', { class: 'nk-bar-b' }, x.bar), h('b', null, x.n));
  return { el: h('div', { class: `nk-bars${names.length > 8 ? ' nk-bars--many' : ''}`, 'aria-hidden': 'true' }, cols.map((x) => x.el)), set(p) { cols.forEach((x, i) => { x.bar.style.height = `${100 * p[i]}%`; x.num.textContent = mark >= 0 && i !== mark ? '' : pc(p[i]); }); } };
}
/** A line on which gates are laid one after another. */
function track(r, c) {
  const line = h('div', { class: 'nk-track', role: 'status' }), undo = button('g-btn g-btn--ghost', () => { c.v = c.v.slice(0, -1); c.on(); }, null, L('Take back', 'Убрать последний')), adds = r.allow.map((g) => button('nk-gatebtn', () => { if (c.v.length < r.max) { c.v = [...c.v, g]; c.on(); } }, null, g));
  return { el: h('div', null, line, h('div', { class: 'nk-track-b' }, adds, undo)), paint() { line.replaceChildren(h('span', { class: 'nk-track-0' }, r.k === 'gates2' ? 'A = 0, B = 0' : '0'), ...c.v.map((g) => h('span', { class: 'nk-track-g' }, g)), ...Array.from({ length: r.max - c.v.length }, () => h('span', { class: 'nk-track-e', 'aria-hidden': 'true' }))); undo.disabled = !c.v.length; for (const b of adds) b.disabled = c.v.length >= r.max; } };
}

// ------------------------------------------------------------------ the lock itself
/** Is there anything left to ask at this level? */
export const lockWaits = (level) => level >= 1 && level <= LOCKS.length && progress()[level - 1].lock.some((x) => !x);
/** Opens the lock over the game. onDone() runs when the heroes go through. Gives a function that takes the lock away. */
export function openLock({ host, level, onDone, say: speak = () => {} }) {
  const lock = LOCKS[level - 1], before = progress()[level - 1].lock, todo = [0, 1, 2].filter((i) => !before[i]); let at = 0, open = !!before[0], gone = false;
  Object.assign(last, { level, solved: 0, gems: 0 });
  const id = `nk-${level}`, pips = [0, 1, 2].map((i) => h('i', { class: before[i] ? 'on' : null })), kick = h('p', { class: 'g-kicker' }), head = h('h3', { id, tabindex: '-1' }), idea = h('p', { class: 'nk-idea' }, tr(lock.idea)), text = h('div', { class: 'nk-text' }), board = h('div', { class: 'nk-board' }), note = h('div', { class: 'nk-note', role: 'status', 'aria-live': 'polite' }), acts = h('div', { class: 'nk-acts' });
  text.append(idea, head); const card = h('div', { class: 'nk-card' }, h('div', { class: 'nk-top' }, kick, h('span', { class: 'nk-pips', 'aria-hidden': 'true' }, pips)), h('div', { class: 'nk-main' }, text, h('div', { class: 'nk-right' }, board, note)), acts), el = h('div', { class: 'nk', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': id }, card);
  const close = () => { if (gone) return; gone = true; el.remove(); }, leave = () => { if (gone) return; close(); sfx.power(); onDone(); };
  // keys belong to the lock while it is open: the game must not hear them, and Tab stays inside
  el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); if (open) leave(); return; } if (e.key !== 'Tab') return; const f = [...el.querySelectorAll('button:not([disabled]),input:not([disabled]),[tabindex="0"]')].filter((x) => x.getClientRects().length); if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } });
  el.addEventListener('keyup', (e) => e.stopPropagation()); for (const t of ['pointerdown', 'touchstart', 'wheel']) el.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
  const go = (cls, label, fn, hint) => button(`g-btn ${cls}`, () => { sfx.click(); fn(); }, null, label, hint ? h('span', { class: 'nk-gem' }, hint) : null);

  function round() {
    const n = todo[at], r = lock.rounds[n], c = { v: start(r, LANG), tries: 0, done: false, wrong: new Set() }; let w = null;
    kick.textContent = L(`Portal lock · question ${n + 1} of 3`, `Замок портала · загадка ${n + 1} из 3`); head.textContent = tr(r.ask); idea.hidden = at > 0; note.className = 'nk-note'; note.textContent = '';
    pips.forEach((p, i) => p.classList.toggle('now', i === n)); el.classList.remove('nk--done');
    c.on = (live) => { if (c.done) return; if (!live) sfx.tick(); w.paint(live); };
    const finish = (ok) => {
      c.done = true; if (!ok) c.v = answer(r, LANG); w.paint(); for (const b of board.querySelectorAll('button,input')) b.disabled = true; board.querySelector('.nk-clock')?.removeAttribute('tabindex'); el.classList.add('nk--done');
      const first = !open; open = true; let gem = 0; if (ok && saveLock(level, n)) { last.solved++; pips[n].classList.add('on'); if (n > 0) { gem = 1; last.gems++; grant({ gems: 1 }); } }
      if (ok) sfx.good(3 + n); const rest = at + 1 < todo.length; note.className = `nk-note ${ok ? 'nk-note--good' : 'nk-note--show'}`;
      note.replaceChildren(h('b', null, ok ? L('Right.', 'Верно.') + (gem ? ' ◆ +1' : '') + (first ? L(' The portal is open.', ' Портал открыт.') : '') : L('This is how it goes.', 'Вот как это решается.') + (first ? L(' The portal is open.', ' Портал открыт.') : '')), ' ', ok ? (n === 0 || !rest ? tr(lock.why) : '') : tr(r.hint));
      acts.replaceChildren(...[rest ? go('g-btn--primary g-btn--big', L('One more question', 'Ещё загадка'), () => { at++; round(); }, '◆ +1') : null, go(rest ? '' : 'g-btn--primary g-btn--big', L('Through the portal →', 'В портал →'), leave)].filter(Boolean)); acts.querySelector('button').focus({ preventScroll: true }); note.scrollIntoView?.({ block: 'nearest' });
    };
    c.submit = (v) => {
      if (c.done) return; const val = v === undefined ? c.v : v; if (check(r, val, LANG)) { c.v = val; finish(true); return; }
      c.tries++; if (v !== undefined) c.wrong.add(v); sfx.bad(); w.paint(); note.className = 'nk-note nk-note--bad'; note.replaceChildren(h('b', null, L('Not yet.', 'Пока нет.')), ' ', tr(r.hint)); show.hidden = false; board.classList.remove('nk-shake'); void board.offsetWidth; board.classList.add('nk-shake'); note.scrollIntoView?.({ block: 'nearest' });
      if (!document.activeElement || document.activeElement.disabled || !el.contains(document.activeElement)) board.querySelector('button:not([disabled])')?.focus({ preventScroll: true });
    };
    w = KINDS[r.k](r, c); board.classList.remove('nk-shake'); board.replaceChildren(...given(r), w.el); w.paint();
    const show = go('g-btn--ghost', L('Show me', 'Покажи ответ'), () => finish(false)); show.hidden = true;
    acts.replaceChildren(...[r.k === 'pick' || r.k === 'bars' ? null : go('g-btn--primary g-btn--big', w.stop ? L('Stop here', 'Остановиться') : L('Check', 'Проверить'), () => c.submit()), show, open ? go('g-btn--ghost', L('Through the portal →', 'В портал →'), leave) : null].filter(Boolean));
    el.scrollTop = 0; head.focus({ preventScroll: true }); speak(tr(r.ask));
  }
  host.append(el); round(); sfx.scan(); return close;
}

// ------------------------------------------------------------------ the lesson in the menu, on the start card and on the result
const mark = (p) => (p.lesson ? L('done', 'пройден') : L('open the lesson', 'открыть урок'));
export function withCourse(Base) {
  return class extends Base {
    menu() {
      super.menu();
      try {
        const P = progress(), cards = [...this.view.querySelectorAll('.lv-grid .lv:not(.lv--endless)')].slice(0, PATH.length);
        cards.forEach((b, i) => b.querySelector('.lv-foot')?.before(h('span', { class: `lv-course${P[i].lesson ? ' done' : ''}` }, h('b', null, L(`Lesson ${i + 1}`, `Урок ${i + 1}`)), ' ', tr(PATH[i].name), h('span', { class: 'nk-pips', 'aria-label': L(`Portal lock: ${P[i].lock.filter(Boolean).length} of 3`, `Замок портала: ${P[i].lock.filter(Boolean).length} из 3`) }, P[i].lock.map((x) => h('i', { class: x ? 'on' : null }))))));
        [...this.view.querySelectorAll('.lv-chapter')].slice(0, PARTS.length).forEach((e, k) => e.append(h('span', { class: 'lv-learn' }, L('You learn: ', 'Чему научишься: '), tr(PARTS[k].name).toLowerCase())));
        this.view.querySelector('.lv-howto')?.before(h('p', { class: 'nk-way' }, h('a', { href: pathHref(LANG) }, L(`The whole path: ${PATH.length} lessons and ${PATH.length} levels →`, `Весь путь: ${PATH.length} уроков и ${PATH.length} уровней →`))));
      } catch (err) { console.warn('Neon Rift: course in the menu', err); }
    }
    brief(i) {
      super.brief(i); if (!Number.isInteger(i) || !PATH[i]) return;
      try {
        const p = progress()[i], e = PATH[i], box = h('div', { class: `nk-lesson${p.lesson ? ' done' : ''}` }, h('div', null, h('p', { class: 'g-kicker' }, L(`Lesson ${i + 1} of ${PATH.length}`, `Урок ${i + 1} из ${PATH.length}`), p.lesson ? L(' · done ✓', ' · пройден ✓') : ''), h('b', null, tr(e.name)), h('p', null, p.lock.every(Boolean) ? L('The portal lock of this level is open for good.', 'Замок портала на этом уровне открыт навсегда.') : tr(LOCKS[i].idea))), h('a', { class: 'g-btn', href: lessonHref(e, LANG), 'aria-label': `${tr(e.name)}: ${mark(p)}` }, p.lesson ? L('Read again', 'Повторить') : L('Lesson first', 'Сначала урок')));
        const list = this.view.querySelector('.brief-wrap .brief'); if (list) list.before(box);
      } catch (err) { console.warn('Neon Rift: course on the start card', err); }
    }
    result(i, r) {
      super.result(i, r); if (!Number.isInteger(i) || !PATH[i] || !r?.won) return;
      try {
        const P = progress(), p = P[i], next = PATH[i + 1], got = last.level === i + 1 ? last : { solved: 0, gems: 0 }, extra = PATH[i].extra, links = [];
        if (!p.lesson) links.push(h('a', { class: 'g-btn', href: lessonHref(PATH[i], LANG) }, L(`Lesson ${i + 1}: `, `Урок ${i + 1}: `), tr(PATH[i].name)));
        else if (extra) links.push(h('a', { class: 'g-btn', href: lessonHref(PATH[i], LANG, extra[0]) }, L('Final mission: ', 'Финальная миссия: '), tr(extra[1])));
        if (next) links.push(h('a', { class: 'g-btn g-btn--ghost', href: lessonHref(next, LANG) }, L(`Next lesson ${i + 2}: `, `Следующий урок ${i + 2}: `), tr(next.name)));
        const box = h('div', { class: 'nk-lesson nk-lesson--won' }, h('div', null, h('p', { class: 'g-kicker' }, L(`Portal lock: ${p.lock.filter(Boolean).length} of 3`, `Замок портала: ${p.lock.filter(Boolean).length} из 3`), got.gems ? ` · ◆ +${got.gems}` : ''), h('p', null, tr(LOCKS[i].why))), h('div', { class: 'nk-links' }, links));
        this.view.querySelector('.result .g-actions')?.before(box); last.level = 0;
      } catch (err) { console.warn('Neon Rift: course on the result', err); }
    }
  };
}
