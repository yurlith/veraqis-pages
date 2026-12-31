// Tasks that are done in the circuit lab (type "lab"): reach a goal with your hands, or answer a series of random exercises.
import { table, css, h } from './lesson.js';
import { roll, right, unitName } from './drills.js';
export function mountLab(slot, task, { L, T, lang, finish, solved }) {
  const box = h('div', { class: 'cl-task' }); slot.append(box); css(); let won = solved(); if (task.drill) return drill(box, task, { L, lang, finish, won });
  const list = h('ul', { class: 'cl-goals' }, task.goals.map((g) => { const e = h('li'); e.innerHTML = T(g[1]); return e; })), room = h('div', {});
  const start = () => { const t = table(task.b, { lang, goals: task.goals.map((g) => g[0]), change: (now, used) => { [...list.children].forEach((e, i) => e.classList.toggle('ok', now[i])); if (!won && used && now.every(Boolean)) { won = true; finish(true, 'done'); } } }); room.replaceChildren(t.root); box.lab = t.lab; };
  box.append(room, list, h('div', { class: 'cl-under' }, h('button', { type: 'button', class: 'cl-go alt', onclick: start }, L('Start again', 'Начать сначала')))); start(); return box;
}
function drill(box, task, { L, lang, finish, won }) {
  const need = task.n || 4, kinds = [task.drill].flat(); let got = 0, turn = 0; const lamps = h('div', { class: 'cl-count', 'aria-hidden': 'true' }, Array.from({ length: need }, () => h('i'))), room = h('div', {}); box.append(room, lamps);
  function next() {
    const x = roll(kinds[turn++ % kinds.length], L), t = x.c ? table({ still: true, ...x }, { lang }) : null, inp = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-label': L('Your answer', 'Твой ответ') }), msg = h('p', { class: 'cl-msg', role: 'status' }), go = h('button', { type: 'submit', class: 'cl-go' }, L('Check', 'Проверить')), more = h('button', { type: 'button', class: 'cl-go', hidden: true, onclick: () => { next(); room.querySelector('input')?.focus({ preventScroll: true }); } }, L('Next one →', 'Следующая →')), u = unitName(x.unit, L); let over = false, miss = 0;
    const open = () => { over = true; t?.show(); go.hidden = true; inp.disabled = true; more.hidden = false; };
    const form = h('form', { class: 'cl-under', onsubmit: (e) => { e.preventDefault(); if (over || !inp.value.trim()) return; if (right(inp.value, x.a)) { msg.className = 'cl-msg ok'; msg.textContent = `✓ ${x.how} ${u}`; open(); if (!miss) { got++; lamps.children[got - 1]?.classList.add('on'); } if (got >= need && !won) { won = true; finish(true, 'done'); } more.focus({ preventScroll: true }); } else { msg.className = 'cl-msg bad'; if (++miss > 1) { msg.textContent = `${L('This is how it goes:', 'Вот как считается:')} ${x.how} ${u}`; open(); } else msg.textContent = L('Not yet. Look at the numbers once more and try again.', 'Пока нет. Посмотри на числа ещё раз и попробуй снова.'); } } }, inp, h('span', {}, u), go, more);
    room.replaceChildren(...[h('p', {}, x.q), t?.root, form, msg].filter(Boolean)); box.now = x; box.form = form;
  }
  if (won) [...lamps.children].forEach((e) => e.classList.add('on')); next(); return box;
}
