// Tasks that are done on the bench (type "bench"): reach a goal with your hands, or answer a series of random exercises.
import { Bench, css } from './bench.js';
import { roll, right, unitName } from './drills.js';
/** The bench of an exercise: what is asked for stays covered until open(). */
export function stage(x, { h, L, lang }) {
  css(); if (!x.c) return { root: null, open() {} };
  const b = new Bench({ c: x.c }, { h, L, lang }), was = b.paint.bind(b); let over = false; b.locked = true; for (const id of x.hide || []) b.cir.by.get(id).hide = true;
  b.paint = () => { was(); if (over) return; for (const [id, v] of Object.entries(x.fake || {})) { const e = b.V.get(id), t = `${String(v).replace('.', L('.', ','))} ${L('A', 'А')}`; if (e.disp) e.disp.textContent = t; else e.out.textContent = t; } if (x.cover) for (const e of b.V.values()) if (e.disp?.classList.contains('psu')) e.disp.textContent = '?'; }; b.draw(); b.paint();
  return { b, root: b.root, open() { over = !x.fake; if (x.after) b.shown = x.after.split(',').map((s) => s.trim().split(' ')); for (const p of b.cir.parts) p.hide = false; b.draw(); b.paint(); } };
}
export function mountBench(slot, task, { L, T, h, lang, finish, solved }) {
  const box = h('div', { class: 'eb-task' }); slot.append(box); css(); let won = solved();
  if (task.drill) return drill(box, task, { L, T, h, lang, finish, won });
  const list = h('ul', { class: 'eb-goals' }, task.goals.map((g) => { const e = h('li'); e.innerHTML = T(g[1]); return e; })), all = task.goals.map((g) => [g[0]].flat());
  const b = new Bench(task.b, { h, L, lang, change: (x) => { const now = all.map((g) => x.met(g)); [...list.children].forEach((e, i) => e.classList.toggle('ok', now[i])); if (!won && x.used.size && now.every(Boolean)) { won = true; finish(true, 'done'); } } });
  box.append(b.root, list, h('div', { class: 'eb-row' }, h('button', { type: 'button', class: 'eb-go alt', onclick: () => { box.remove(); mountBench(slot, task, { L, T, h, lang, finish, solved: () => won }); } }, L('Start again', 'Начать сначала')))); b.change(b); box.bench = b; return b;
}
function drill(box, task, { L, h, lang, finish, won }) {
  const need = task.n || 4, kinds = [task.drill].flat(); let got = 0, turn = 0; const lamps = h('div', { class: 'eb-lamps', 'aria-hidden': 'true' }, Array.from({ length: need }, () => h('i'))), room = h('div', { class: 'eb-drill' }); box.append(room, lamps);
  function next() {
    const x = roll(kinds[turn++ % kinds.length], L, lang), q = h('p', { class: 'q' }, x.q), inp = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-label': L('Your answer', 'Твой ответ') }), msg = h('p', { class: 'msg', role: 'status' }), go = h('button', { type: 'submit', class: 'eb-go' }, L('Check', 'Проверить')), more = h('button', { type: 'button', class: 'eb-go', hidden: true, onclick: () => { next(); room.querySelector('input')?.focus({ preventScroll: true }); } }, L('Next one →', 'Следующая →')); let over = false, miss = 0; const b = stage(x, { h, L, lang });
    const open = () => { over = true; b.open(); go.hidden = true; inp.disabled = true; more.hidden = false; };
    const form = h('form', { onsubmit: (e) => { e.preventDefault(); if (over || !inp.value.trim()) return; const u = unitName(x.unit, lang); if (right(inp.value, x.a)) { msg.className = 'msg ok'; msg.textContent = `✓ ${x.how} ${u}`; open(); if (!miss) { got++; lamps.children[got - 1]?.classList.add('on'); } if (got >= need && !won) { won = true; finish(true, 'done'); } more.focus({ preventScroll: true }); } else { msg.className = 'msg bad'; if (++miss > 1) { msg.textContent = `${L('This is how it goes:', 'Вот как считается:')} ${x.how} ${u}`; open(); } else msg.textContent = L('Not yet. Look at the numbers once more and try again.', 'Пока нет. Посмотри на числа ещё раз и попробуй снова.'); } } }, inp, h('span', { class: 'u' }, unitName(x.unit, lang)), go, more);
    room.replaceChildren(...[q, b.root, form, msg].filter(Boolean)); box.now = x; box.form = form;
  }
  if (won) [...lamps.children].forEach((e) => e.classList.add('on')); next(); return box;
}
