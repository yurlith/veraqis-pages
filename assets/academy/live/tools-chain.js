// The things of the course "Blockchain without cryptocurrency": pages that carry each other's seals, a tree of seals, a round table of
// machines that may fall silent or lie, a drum of lots, a vending machine, sensors, a folder of papers. Used by the widgets (w/b0-*.js)
// and by the scenes under the tasks (live/tasks/chain-zero.js). Everything happens inside the page; there is no real network behind it.
import { h, svg, wait, calm, css as liveCss } from './kit.js';
import { btn, btns, say, stack } from './tools.js';
const DIR = '/assets/academy/zero/chain/', times = (n, f) => Array.from({ length: n }, (_, i) => f(i)), kids = (...k) => k.flat(3).filter((x) => x != null && x !== false);
export function css() {
  liveCss(); if (document.querySelector('link[data-b0]')) return Promise.resolve();
  return new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `${DIR}b0.css`; l.dataset.b0 = ''; l.onload = l.onerror = () => ok(); document.head.append(l); setTimeout(ok, 1500); });
}
css();
export const src = (n) => `${DIR}s/${n}.webp`;
export const img = (n, cls = '') => h('img', { src: src(n), class: `b0-i ${cls}`, alt: '', draggable: 'false', decoding: 'async' });
export const two = (n) => String(n).padStart(2, '0');
/** The toy seal of the course: three times the left number plus the right one, only the last two digits are kept. */
export const join = (a, b) => (3 * a + b) % 100;
export const seal = (t, cls = '') => h('span', { class: `b0-seal ${cls}`, translate: 'no' }, t);
const live = () => h('p', { class: 'b0-out', role: 'status' });

/** Pages in a row. Each carries the seal of the page before (prev), a number and its own seal. */
export function book(L, { nums, first = 0, hint, edit = true, reseal = false, hide = [], names, given = null, onchange, words }) {
  const P = nums.map((n) => ({ n })), out = live(); let p = first; P.forEach((x, i) => { x.prev = p; p = x.seal = given ? given[i] : join(p, x.n); });
  const good = (i) => join(P[i].prev, P[i].n) === P[i].seal, tied = (i) => P[i].prev === (i ? P[i - 1].seal : first);
  const cell = P.map((x, i) => { const e = {}; e.prev = h('span', { class: 'b0-prev', translate: 'no' }); e.num = h('b', { translate: 'no' }); e.seal = seal(''); e.el = h('div', { class: 'b0-page' }, h('small', {}, names ? names[i] : L(`page ${i + 1}`, `страница ${i + 1}`)), e.prev, e.num, edit ? h('span', { class: 'b0-pm' }, h('button', { type: 'button', 'aria-label': L(`page ${i + 1}: less`, `страница ${i + 1}: меньше`), onclick: () => move(i, -1) }, '−'), h('button', { type: 'button', 'aria-label': L(`page ${i + 1}: more`, `страница ${i + 1}: больше`), onclick: () => move(i, 1) }, '+')) : null, e.seal, reseal ? h('button', { type: 'button', class: 'b0-re', onclick: () => stamp(i) }, L('seal again', 'новая печать')) : null); return e; });
  const ties = P.map((_, i) => h('i', { class: 'b0-tie', 'aria-hidden': 'true' }));
  function move(i, d) { P[i].n = Math.max(0, P[i].n + d); draw(); onchange?.(api, i); }
  function stamp(i) { if (i) P[i].prev = P[i - 1].seal; P[i].seal = join(P[i].prev, P[i].n); draw(); onchange?.(api, i, true); }
  function draw() { P.forEach((x, i) => { const e = cell[i]; e.prev.textContent = two(x.prev); e.num.textContent = String(x.n); const h1 = hide.includes(i); e.seal.textContent = h1 ? '··' : two(x.seal); const bad = !h1 && !good(i); e.seal.classList.toggle('bad', bad); e.el.classList.toggle('bad', bad); const cut = !tied(i) && !hide.includes(i - 1); e.prev.classList.toggle('bad', cut); ties[i].classList.toggle('cut', cut); }); const b = P.map((_, i) => i).filter((i) => !good(i) && !hide.includes(i)), c = P.map((_, i) => i).filter((i) => i && !tied(i)); if (words !== false) out.textContent = words ? words(api) : b.length ? L(`The seal of page ${b[0] + 1} does not fit its text.`, `Печать страницы ${b[0] + 1} не подходит к тому, что на ней написано.`) : c.length ? L(`Page ${c[0] + 1} remembers another seal of page ${c[0]}.`, `Страница ${c[0] + 1} помнит другую печать страницы ${c[0]}.`) : L('Every seal fits.', 'Все печати сходятся.'); }
  const api = { el: null, P, good, tied, whole: () => P.every((_, i) => good(i) && tied(i)), draw, stamp, move, show(i) { hide = hide.filter((x) => x !== i); draw(); } };
  api.el = stack(hint ? say(hint) : null, h('div', { class: `b0-book n${P.length}` }, P.map((_, i) => [i ? ties[i] : null, cell[i].el])), words === false ? null : out); draw(); return api;
}

/** The seal press: two numbers go in, three times the left one plus the right one comes out; only the last two digits stay. */
export function press(L, { a = 0, b = 0, hint, names, maxA = 99, maxB = 60, onchange } = {}) {
  const o = h('output', { class: 'b0-press-out', translate: 'no' }), nm = names || [L('left', 'слева'), L('right', 'справа')], one = (t, v, max, set) => { const x = h('input', { type: 'range', min: '0', max: String(max), value: String(v), 'aria-label': t }), n = h('b', { translate: 'no' }, String(v)); const put = () => { n.textContent = x.value; set(Number(x.value)); }; x.addEventListener('input', put); const step = (d) => btn(d < 0 ? '−' : '+', () => { x.value = String(Number(x.value) + d); put(); }, 'b0-sq'); return h('label', { class: 'b0-slide' }, h('span', {}, t, ' ', n), h('span', { class: 'b0-line' }, step(-1), x, step(1))); };
  const draw = () => { const s = 3 * a + b, t = String(s); o.replaceChildren(`3 × ${a} + ${b} = `, t.length > 2 ? h('s', {}, t.slice(0, -2)) : '', h('b', {}, t.length < 2 ? `0${t}` : t.slice(-2))); onchange?.(a, b, s % 100); };
  const el = stack(hint ? say(hint) : null, h('div', { class: 'b0-press' }, one(nm[0], a, maxA, (v) => { a = v; draw(); }), one(nm[1], b, maxB, (v) => { b = v; draw(); })), o); draw(); return el;
}

/** A tree of seals. Press an entry: its way to the top lights up, and so do the seals beside the way. */
export function tree(L, leaves, { hint, mode = 'proof', hide = false, onpick, words } = {}) {
  const v = [...leaves], n = v.length, H = Math.log2(n), base = [], rows = () => { const r = [[...v]]; while (r.at(-1).length > 1) { const x = r.at(-1); r.push(times(x.length / 2, (i) => join(x[2 * i], x[2 * i + 1]))); } return r; }, first = rows(); let at = -1, lvl = new Set();
  const pos = (r, k) => [((k + 0.5) * 2 ** r * 100) / n, 90 - (r * 80) / H], lines = svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }), box = h('div', { class: `b0-tree n${n}` }, lines), out = live(), N = {};
  first.forEach((row, r) => row.forEach((x, k) => { const [X, Y] = pos(r, k); if (r < H) { const [A, C] = pos(r + 1, k >> 1); const l = svg('line', { x1: X, y1: Y, x2: A, y2: C }); lines.append(l); N[`l${r},${k}`] = l; } const e = r ? h('span', { class: 'b0-node' }) : h('button', { type: 'button', class: 'b0-node leaf', 'aria-label': L(`entry ${k + 1}`, `запись ${k + 1}`), onclick: () => pick(k) }); Object.assign(e.style, { left: `${X}%`, top: `${Y}%` }); N[`${r},${k}`] = e; box.append(e); }));
  function pick(k) { if (mode === 'edit') { v[k] += 1; lvl.add(k); } at = k; draw(); onpick?.(k, api); }
  function draw() { const now = rows(); let sib = 0; now.forEach((row, r) => row.forEach((x, k) => { const e = N[`${r},${k}`], way = at >= 0 && at >> r === k, side = at >= 0 && r < H && (at >> r) === (k ^ 1); e.textContent = hide && r ? '··' : r ? two(x) : String(x); e.classList.toggle('way', way && mode !== 'edit'); e.classList.toggle('side', side && mode === 'proof'); e.classList.toggle('bad', mode === 'edit' && x !== first[r][k]); N[`l${r},${k}`]?.classList.toggle('on', way); sib += side; })); out.textContent = words ? words(at, sib, now) : ''; }
  const api = { el: stack(hint ? say(hint) : null, box, words ? out : null), draw, rows, reset() { leaves.forEach((x, i) => { v[i] = x; }); at = -1; draw(); }, node: (r, k) => N[`${r},${k}`] }; draw(); return api;
}

/** The round table. Press a machine: awake → silent → lying (if lies are allowed here). */
export function table(L, { n, state = [], lies = false, hint, need, words, press: can = true, middle = 'ledger', label, onchange }) {
  const S = times(n, (i) => state[i] || 'ok'), order = lies ? ['ok', 'off', 'lie'] : ['ok', 'off'], name = { ok: L('awake', 'работает'), off: L('silent', 'молчит'), lie: L('lies', 'врёт') }, out = live(), box = h('div', { class: `b0-table n${n}` }, middle ? img(middle, 'mid') : null);
  const E = S.map((_, i) => { const a = (2 * Math.PI * i) / n - Math.PI / 2, t = h('small', {}), e = h(can ? 'button' : 'span', { class: 'b0-seat', ...(can ? { type: 'button', onclick: () => { S[i] = order[(order.indexOf(S[i]) + 1) % order.length]; draw(); onchange?.(api); } } : {}) }, img('server'), t); Object.assign(e.style, { left: `${50 + 40 * Math.cos(a)}%`, top: `${50 + 37 * Math.sin(a)}%` }); e.t = t; box.append(e); return e; });
  const bar = need != null ? h('div', { class: 'b0-bar', 'aria-hidden': 'true' }, times(n, () => h('i')), h('u', {})) : null;
  function draw() { const c = api.count(); S.forEach((s, i) => { E[i].className = `b0-seat ${s}`; E[i].t.textContent = label ? label(i, s) : name[s]; if (can) E[i].setAttribute('aria-label', L(`machine ${i + 1}: ${name[s]}`, `машина ${i + 1}: ${name[s]}`)); }); if (bar) { const k = [...times(c.ok, () => 'ok'), ...times(c.lie, () => 'lie'), ...times(c.off, () => 'off')]; [...bar.querySelectorAll('i')].forEach((e, i) => { e.className = k[i]; }); bar.lastChild.style.left = `${(100 * need) / n}%`; } out.textContent = words ? words(c, S) : ''; }
  const api = { S, E, count: () => ({ ok: S.filter((s) => s === 'ok').length, off: S.filter((s) => s === 'off').length, lie: S.filter((s) => s === 'lie').length }), draw, set(i, s) { S[i] = s; draw(); }, el: null }; api.el = stack(hint ? say(hint) : null, box, bar, words ? out : null); draw(); return api;
}

/** Bars that grow when their line is pressed. rows: [name, value, words shown at the end]. */
export function bars(L, rows, { hint, max, open = false, onopen } = {}) {
  const m = max || Math.max(...rows.map((r) => r[1])), el = h('div', { class: 'b0-bars' }); let k = 0;
  rows.forEach(([name, v, t]) => { const i = h('i'), b = h('b', { translate: 'no' }), e = h('button', { type: 'button', class: 'b0-brow', onclick: () => { if (e.dataset.on) return; e.dataset.on = '1'; i.style.width = `${Math.max(0.6, (100 * v) / m)}%`; b.textContent = t ?? String(v); k++; onopen?.(k); } }, h('span', {}, name, ' ', b), h('u', {}, i)); el.append(e); if (open) e.click(); });
  return stack(hint ? say(hint) : null, el);
}

/** Cards to press; each tells one thing. list: [name, words, sprite or null]. */
export function cards(L, hint, list, { onall } = {}) {
  const out = live(), seen = new Set(), el = h('div', { class: 'b0-cards' }, list.map(([n, t, p], i) => h('button', { type: 'button', class: 'b0-card', onclick: (e) => { for (const b of el.children) b.classList.toggle('sel', b === e.currentTarget); out.textContent = t; seen.add(i); if (seen.size === list.length) onall?.(); } }, p ? img(p) : null, h('span', {}, n)))); return stack(hint ? say(hint) : null, el, out);
}

/** A drum of lots. parts: [name, number of lots]. */
export function lots(L, parts, { hint, ondraw, verb } = {}) {
  const sum = () => P.reduce((s, x) => s + x[1], 0), P = parts.map((x) => [...x]), C = ['#d9a441', '#3aa6a0', '#b5564e', '#7d8fd6', '#8a9b4a', '#a36bb0'], won = P.map(() => 0), strip = h('div', { class: 'b0-strip', 'aria-hidden': 'true' }), rows = P.map(([n], i) => { const b = h('b', { translate: 'no' }), k = h('i'); k.style.background = C[i % 6]; return { b, el: h('span', {}, k, n, ' ', b) }; }), out = live();
  const draw = () => { strip.replaceChildren(...P.map(([, v], i) => { const e = h('i'); e.style.flexGrow = String(v); e.style.background = C[i % 6]; return e; })); rows.forEach((r, i) => { r.b.textContent = L(`${P[i][1]} lots, drawn ${won[i]}`, `жребиев: ${P[i][1]}, выпал: ${won[i]}`); }); };
  const pull = (n) => { let last = 0; for (let k = 0; k < n; k++) { let r = Math.random() * sum(), i = 0; while (r >= P[i][1]) r -= P[i++][1]; won[i]++; last = i; } draw(); out.textContent = n === 1 ? `${verb || L('This page is written by', 'Эту страницу пишет')}: ${P[last][0]}` : L(`${won.reduce((a, b) => a + b, 0)} pages written.`, `Написано страниц: ${won.reduce((a, b) => a + b, 0)}.`); [...strip.children].forEach((e, i) => e.classList.toggle('hit', n === 1 && i === last)); ondraw?.(won, n); };
  draw(); return stack(hint ? say(hint) : null, strip, h('div', { class: 'b0-legend' }, rows.map((r) => r.el)), btns(btn(L('draw one', 'вытянуть один'), () => pull(1), 'pri'), btn(L('draw 100', 'вытянуть 100'), () => pull(100))), out);
}

/** Two branches of one book; the longer one counts. */
export function fork(L, { a = 0, b = 0, hint, names, max = 7, onchange, words } = {}) {
  const v = [a, b], nm = names || [L('upper branch', 'верхняя ветка'), L('lower branch', 'нижняя ветка')], R = [h('div', { class: 'b0-branch' }), h('div', { class: 'b0-branch' })], out = live();
  const draw = () => { R.forEach((r, i) => { r.replaceChildren(h('small', {}, nm[i]), ...times(v[i], (k) => h('i', { class: v[i] < v[1 - i] ? 'grey' : '' }, String(k + 1)))); }); out.textContent = words ? words(v) : v[0] === v[1] ? L('Both are equally long. Nobody knows yet which one stays.', 'Ветки равны. Какая останется, пока не знает никто.') : L(`The ${v[0] > v[1] ? 'upper' : 'lower'} one is longer: everybody goes on writing there. The other pages drop out.`, `${v[0] > v[1] ? 'Верхняя' : 'Нижняя'} длиннее: дальше все пишут в неё. Страницы другой ветки выпадают.`); };
  draw(); return stack(hint ? say(hint) : null, h('div', { class: 'b0-fork' }, h('span', { class: 'b0-stem' }, h('i', {}, '·'), h('i', {}, '·')), h('div', {}, R)), btns([0, 1].map((i) => btn(L(`page for the ${i ? 'lower' : 'upper'}`, `страница ${i ? 'вниз' : 'вверх'}`), () => { if (v[i] < max) v[i]++; draw(); onchange?.(v); }, i ? '' : 'pri')), btn(L('start again', 'сначала'), () => { v[0] = a; v[1] = b; draw(); })), out);
}

/** The vending machine: a state, two or three buttons, a tape with everything that happened. */
export function vending(L, { price = 2, cans = 3, hint, onchange, refund = true } = {}) {
  let paid = 0, left = cans, box = 0; const st = h('dl', { class: 'b0-state', translate: 'no' }), log = h('ol', { class: 'b0-log', 'aria-label': L('tape', 'лента') }), pic = h('span', { class: 'b0-vend' }, img('vend')), note = (t, bad) => { log.prepend(h('li', { class: bad ? 'bad' : '' }, t)); while (log.children.length > 4) log.lastChild.remove(); };
  const draw = () => { st.replaceChildren(...[['paid', paid], ['cans', left], ['till', box]].flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, String(v))])); onchange?.({ paid, left, box }); };
  draw(); return stack(hint ? say(hint) : null, h('div', { class: 'b0-vrow' }, pic, h('div', {}, st, log)), btns(btn(L('insert a token', 'бросить жетон'), () => { paid++; note('Paid(1)'); draw(); }, 'pri'), btn(L('press “can”', 'нажать «банка»'), () => { if (paid < price) note(L('refused: paid too little', 'отказ: мало жетонов'), true); else if (!left) note(L('refused: empty', 'отказ: пусто'), true); else { paid -= price; box += price; left--; note('Sold(1)'); } draw(); }), refund ? btn(L('give it back', 'вернуть'), () => { if (!paid) note(L('refused: nothing paid', 'отказ: возвращать нечего'), true); else { note(`Refund(${paid})`); paid = 0; } draw(); }) : null));
}

/** Sensors side by side. Line them up, then take away the smallest and the largest until one is left. */
export function sensors(L, vals, { hint, unit = '', mean = false, turn = false, onchange, tools = true } = {}) {
  let V = vals.map((v, i) => ({ v, i, out: false })), sorted = false; const row = h('div', { class: 'b0-sens' }), out = live(), m = () => Math.max(...V.map((x) => x.v), 1), fmt = (x) => String(Math.round(x * 100) / 100).replace('.', L('.', ','));
  const draw = () => { row.replaceChildren(...V.map((x) => { const i = h('i'); i.style.height = `${6 + (70 * x.v) / m()}%`; return h(turn ? 'button' : 'span', { class: `b0-sen${x.out ? ' out' : ''}`, ...(turn ? { type: 'button', 'aria-label': L(`sensor ${x.i + 1}: change`, `датчик ${x.i + 1}: изменить`), onclick: () => { x.v = x.v > 60 ? 4 : x.v + 24; draw(); } } : {}) }, h('span', { class: 'col' }, i), h('b', { translate: 'no' }, fmt(x.v)), h('small', {}, `№ ${x.i + 1}`)); })); const live2 = V.filter((x) => !x.out); out.textContent = mean ? L(`all added up: ${fmt(V.reduce((s, x) => s + x.v, 0))}, sensors: ${V.length}`, `в сумме: ${fmt(V.reduce((s, x) => s + x.v, 0))}, датчиков: ${V.length}`) : live2.length === 1 ? L('One is left: the one in the middle.', 'Остался один — тот, что посередине.') : ''; onchange?.(V, live2, sorted); };
  draw(); return stack(hint ? say(hint) : null, row, tools ? btns(btn(L('line up by size', 'построить по росту'), () => { V.sort((a, b) => a.v - b.v); sorted = true; draw(); }, 'pri'), btn(L('take away smallest and largest', 'убрать крайних'), () => { if (!sorted) { out.textContent = L('First line them up.', 'Сначала построй их по росту.'); return; } const a = V.filter((x) => !x.out); if (a.length > 2) { a[0].out = a.at(-1).out = true; draw(); } }), btn(L('start again', 'сначала'), () => { V = vals.map((v, i) => ({ v, i, out: false })); sorted = false; draw(); })) : null, out);
}

/** A paper of which only some lines are shown. fields: [name, value]; the checker sees the other side. */
export function wallet(L, fields, { hint, shown = [], onchange, words, pic = 'id' } = {}) {
  const on = new Set(shown), out = live(), list = h('div', { class: 'b0-fields' }, fields.map(([k, v], i) => h('button', { type: 'button', 'aria-pressed': String(on.has(i)), onclick: (e) => { if (on.has(i)) on.delete(i); else on.add(i); e.currentTarget.setAttribute('aria-pressed', String(on.has(i))); draw(); } }, h('span', {}, k), h('b', {}, v)))), seen = h('div', { class: 'b0-seen' });
  const draw = () => { seen.replaceChildren(h('small', {}, L('the checker sees', 'проверяющий видит')), ...(on.size ? fields.map(([k, v], i) => (on.has(i) ? h('span', {}, `${k}: `, h('b', {}, v)) : h('i', { 'aria-hidden': 'true' }))) : [h('span', {}, '—')])); if (words) out.textContent = words(on); onchange?.(on); };
  draw(); return stack(hint ? say(hint) : null, h('div', { class: 'b0-wallet' }, h('div', {}, pic ? img(pic) : null, list), seen), words ? out : null);
}

/** Packed data in columns: hide some, ask for a few at random. */
export function columns(L, { n = 16, gone = 0, ask = 4, hint, onask, slider = true } = {}) {
  let hid = new Set(); const grid = h('div', { class: 'b0-cols' }, times(n, () => h('i'))), out = live(), lab = h('b', {}, String(gone)); const put = () => [...grid.children].forEach((e, i) => { e.className = hid.has(i) ? 'gone' : ''; }), hide = (k) => { const a = times(n, (i) => i).sort(() => Math.random() - 0.5); hid = new Set(a.slice(0, k)); gone = k; lab.textContent = String(k); put(); };
  hide(gone); const test = (rounds) => { let caught = 0; for (let r = 0; r < rounds; r++) { const a = times(n, (i) => i).sort(() => Math.random() - 0.5).slice(0, ask); if (rounds === 1) { put(); a.forEach((i) => grid.children[i].classList.add(hid.has(i) ? 'miss' : 'got')); } caught += a.some((i) => hid.has(i)); } out.textContent = rounds === 1 ? (caught ? L('A column is missing: this machine sounds the alarm.', 'Столбца нет: эта машина бьёт тревогу.') : L('All columns asked for are there.', 'Все запрошенные столбцы на месте.')) : L(`Alarm raised by ${caught} of ${rounds} machines.`, `Тревогу подняли ${caught} из ${rounds} машин.`); onask?.(caught, rounds, gone); };
  const s = h('input', { type: 'range', min: '0', max: String(n), value: String(gone), 'aria-label': L('columns held back', 'спрятано столбцов'), oninput: () => hide(Number(s.value)) });
  return stack(hint ? say(hint) : null, grid, slider ? h('label', { class: 'b0-slide' }, h('span', {}, L('held back: ', 'спрятано: '), lab), s) : null, btns(btn(L('one machine asks', 'спрашивает одна машина'), () => test(1), 'pri'), btn(L('100 machines ask', 'спрашивают 100 машин'), () => test(100))), out);
}

/** A way with yes and no. qs: [question, next if yes, next if no]; a text instead of a number is the end. */
export function route(L, qs, { hint, onend } = {}) {
  let at = 0; const box = h('div', { class: 'b0-route' }), way = h('ol', { class: 'b0-way' }), go = (v) => { way.append(h('li', {}, qs[at][0], ' ', h('b', {}, v ? L('yes', 'да') : L('no', 'нет')))); const nx = qs[at][v ? 1 : 2]; if (typeof nx === 'string') { box.replaceChildren(h('p', { class: 'end', role: 'status' }, nx)); onend?.(nx); } else { at = nx; draw(); } };
  const draw = () => box.replaceChildren(h('p', {}, qs[at][0]), btns(btn(L('yes', 'да'), () => go(true), 'pri'), btn(L('no', 'нет'), () => go(false)))); const reset = () => { at = 0; way.replaceChildren(); draw(); }; reset();
  const el = stack(hint ? say(hint) : null, way, box, btns(btn(L('start again', 'сначала'), reset))); el.reset = reset; return el;
}

/** A number that is moved by buttons, with a tape of the moves. moves: [[label, delta]]. */
export function counter(L, { start = 0, moves, hint, unit = '', times: cap = 12, onchange, fmt = String } = {}) {
  let v = start, n = 0; const out = h('output', { class: 'lv-num' }), tape = h('div', { class: 'b0-mini wide' }), draw = () => { out.textContent = `${fmt(v)}${unit}`; onchange?.(v, n); };
  const el = stack(hint ? say(hint) : null, out, tape, btns(moves.map(([t, d], i) => btn(t, () => { if (n >= cap) return; v = typeof d === 'function' ? d(v) : v + d; n++; tape.append(h('span', {}, t)); draw(); }, i ? '' : 'pri')), btn(L('start again', 'сначала'), () => { v = start; n = 0; tape.replaceChildren(); draw(); }))); draw(); return el;
}
/** A sheet about one thing: a question on the left, the answer on the right. */
export function sheet(L, rows, { hint } = {}) { const el = h('dl', { class: 'b0-sheet' }, rows.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])); return stack(hint ? say(hint) : null, el); }

/** A small picture made of 36 dots with its fingerprint; press a dot and the print changes. */
export function photo(L, { hint, onchange, shield = true } = {}) {
  const base = times(36, (i) => (i < 12 ? 0 : i < 18 ? (i % 6 === 4 ? 2 : 1) : i < 30 ? 3 : i % 5 ? 3 : 4)), now = [...base], C = ['#53679e', '#d9a06b', '#ffe6b0', '#2e4b66', '#f3efe4'], fp = (a) => a.reduce((s, x, i) => (s * 31 + x * (i + 7) + 11) % 9973, 5), was = fp(base), out = live(), code = h('b', { translate: 'no' }), sealed = h('b', { translate: 'no' }, String(was).padStart(4, '0'));
  const D = now.map((_, i) => h('button', { type: 'button', 'aria-label': L(`dot ${i + 1}`, `точка ${i + 1}`), onclick: () => { now[i] = (now[i] + 1) % 5; draw(); onchange?.(fp(now) === was); } })), draw = () => { D.forEach((e, i) => { e.style.background = C[now[i]]; }); const f = fp(now); code.textContent = String(f).padStart(4, '0'); const ok = f === was; out.textContent = ok ? L('The print fits the seal.', 'Отпечаток сходится с печатью.') : L('The print does not fit the seal any more.', 'Отпечаток больше не сходится с печатью.'); box.classList.toggle('bad', !ok); }, box = h('div', { class: 'b0-photo' }, h('div', { class: 'b0-dots' }, D), h('div', {}, h('p', {}, h('small', {}, L('print of the picture now', 'отпечаток снимка сейчас')), code), shield ? h('p', {}, h('small', {}, L('print under the seal', 'отпечаток под печатью')), sealed) : null)); draw();
  return stack(hint ? say(hint) : null, box, btns(btn(L('back to the original', 'вернуть как было'), () => { base.forEach((x, i) => { now[i] = x; }); draw(); onchange?.(true); })), out);
}
export { h, svg, wait, calm, btn, btns, say, stack, times, live };
