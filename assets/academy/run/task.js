// VERAQIS Code — a programming task inside a lesson. academy.js calls mountCode(slot, task, ctx) for tasks of the type 'code'.
//   task = { id, uid, starter: { py?, js? }, check }      check = { fn, cases: [[[arg, …], expected], …] } and/or { stdout }
// The rules are those of tools/check_code_tasks.py, with which authors validate a task: what passes there passes here.
import { createBench, h, styles } from './bench.js';

/** The text of a value inside a JSON document, exactly as written. JSON.parse would turn 2.0 into 2 and round 18446744073709551617;
 *  Python has to receive the numbers the author checked the task with. path: ['tasks', 0, 'check'] */
export function rawValue(json, path) {
  let i = 0;
  const space = () => { while (/\s/.test(json[i] || '')) i++; };
  const string = () => { const from = i++; while (json[i] !== '"') i += json[i] === '\\' ? 2 : 1; return JSON.parse(json.slice(from, ++i)); };
  const skip = () => { space(); if (json[i] === '"') string(); else if (json[i] === '{' || json[i] === '[') members(skip); else while (i < json.length && !/[\s,\]}]/.test(json[i])) i++; };
  function members(visit) {      // calls visit(key) at the start of every value of an object or array; true stops the walk
    const object = json[i++] === '{'; let n = 0;
    for (space(); json[i] !== '}' && json[i] !== ']'; space()) {
      let key = n++; if (object) { key = string(); space(); i++; }
      space(); if (visit(key) === true) return true;
      space(); if (json[i] === ',') i++;
    }
    i++; return false;
  }
  const find = (p) => { space(); if (!p.length) return true; let hit = false; if (json[i] !== '{' && json[i] !== '[') return false; members((k) => { if (k === p[0]) { hit = find(p.slice(1)); return true; } skip(); return false; }); return hit; };
  if (!find(path)) return null;
  const from = i; skip(); return json.slice(from, i);
}
function checkText(task) {
  const plain = JSON.stringify(task.check);
  try {
    const json = document.getElementById('lesson-data').textContent, at = JSON.parse(json).tasks.findIndex((t) => t.id === task.id), raw = rawValue(json, ['tasks', at, 'check']);
    return raw && JSON.stringify(JSON.parse(raw)) === plain ? raw : plain;
  } catch { return plain; }
}

const lines = (s) => s.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trimEnd()).join('\n').trim().split('\n');
export const sameText = (a, b) => lines(a).join('\n') === lines(b).join('\n');
export function passed(result, check) {
  if (result.status !== 'ok') return false;
  if (check.fn !== undefined && (result.missing || result.cases.length !== check.cases.length || !result.cases.every((c) => c.ok))) return false;
  return check.stdout === undefined || sameText(result.stdout, check.stdout);
}

export async function mountCode(slot, task, ctx) {
  await styles();
  const { L, T } = ctx, starter = {}; for (const l of ['py', 'js']) if (task.starter?.[l] !== undefined) starter[l] = T(task.starter[l]);
  const langs = Object.keys(starter), check = task.check, text = checkText(task);
  const mark = (ok) => [h('b', { 'aria-hidden': 'true' }, ok ? '✓' : '✗'), h('span', { class: 'vc-hide' }, ok ? L('passed', 'верно') : L('failed', 'неверно'))];

  function caseRow(c) {
    const got = c.error ? [h('code', { translate: 'no' }, c.error.name || L('error', 'ошибка')), c.error.line ? L(` on line ${c.error.line}`, ` в строке ${c.error.line}`) : ''] : [h('code', { translate: 'no' }, c.got ?? '')];
    return h('li', { class: `vc-case ${c.ok ? 'ok' : 'no'}` }, mark(c.ok)[0], h('div', {}, mark(c.ok)[1], ' ', h('code', { translate: 'no' }, c.call)),
      h('dl', {}, h('div', {}, h('dt', {}, L('expected ', 'нужно ')), h('dd', {}, h('code', { translate: 'no' }, c.want))), h('div', {}, h('dt', {}, L('received ', 'получено ')), h('dd', {}, got))));
  }
  function textRow(printed) {
    const ok = sameText(printed, check.stdout), want = lines(check.stdout), got = lines(printed), at = want.findIndex((l, i) => l !== got[i]), first = ok ? -1 : at < 0 ? want.length : at;
    const block = (list) => h('pre', { translate: 'no', dir: 'ltr' }, list.flatMap((l, i) => [i ? '\n' : '', i === first ? h('mark', {}, l || ' ') : l]));
    return h('li', { class: `vc-case ${ok ? 'ok' : 'no'}` }, mark(ok)[0], h('div', {}, mark(ok)[1], ' ', ok ? L('The printed text is right.', 'Напечатанный текст верный.') : L('The printed text is different.', 'Напечатан другой текст.')),
      ok ? null : h('div', { class: 'vc-diff' }, h('div', {}, h('p', {}, L('Expected', 'Нужно')), block(want)), h('div', {}, h('p', {}, L('Printed by your program', 'Напечатала твоя программа')), printed.trim() ? block(got) : h('p', {}, L('nothing', 'ничего')))));
  }

  // the scene under the Run button: the program moves it, and once it has run it also follows the typing
  let live = null, later = 0;
  const follow = () => { clearTimeout(later); if (!live || live.el.classList.contains('idle') || /\bwhile\b|\bfor\s*\(\s*;/.test(bench.editor.value)) return; later = setTimeout(async () => { const r = await bench.peek(); if (!r || (r.status !== 'ok' && r.status !== 'error')) return; live.show(r); bench.panel.hidden = true;      // the older report is out of date
    if (passed(r, check)) { bench.say(L('It works: all checks passed.', 'Работает: все проверки пройдены.'), 'ok'); ctx.finish(true, bench.lang); } else bench.say(L('The scene follows your typing.', 'Картинка меняется вместе с кодом.')); }, 550); };

  let bad = 0;      // the check that went wrong last: this one is shown line by line
  function end(result, lang) {
    bad = Math.max(0, (result.cases || []).findIndex((c) => !c.ok));
    live?.show(result);
    if (result.status === 'stopped' || result.status === 'failed') return;      // not an attempt
    const ok = passed(result, check), rows = [];
    if (result.status === 'ok') {
      if (result.missing) bench.notes.append(h('p', { class: 'vc-error' }, L('The checks call the function ', 'Проверка вызывает функцию '), h('code', { translate: 'no' }, check.fn), L(', but your program has no function with this name. Keep the name from the task.', ', но в твоей программе функции с таким именем нет. Оставь имя из задачи.')));
      rows.push(...result.cases.map(caseRow));
      if (check.stdout !== undefined && !result.missing) rows.push(textRow(result.stdout));
      const good = rows.filter((r) => r.classList.contains('ok')).length, broken = result.cases.find((c) => c.error);
      if (rows.length) bench.notes.append(h('p', { class: 'vc-title' }, L(`Checks: ${good} of ${rows.length} passed`, `Проверки: пройдено ${good} из ${rows.length}`)), h('ul', { class: 'vc-cases' }, rows));
      if (broken) { bench.editor.mark(broken.error.line); bench.notes.append(bench.errorBox(broken.error, lang)); }
      bench.panel.hidden = !rows.length && bench.output.empty && !result.missing;
      if (!ok) bench.say(result.missing ? L('The function was not found.', 'Функция не найдена.') : L(`${good} of ${rows.length} checks passed.`, `Пройдено проверок: ${good} из ${rows.length}.`), 'no');
      else bench.say(L('All checks passed.', 'Все проверки пройдены.'), 'ok');
    }
    if (ok) ctx.finish(true, lang); else ctx.finish(false);
  }

  const reset = h('button', { type: 'button', class: 'vc-btn', onclick: () => { bench.replace(starter[bench.lang]); bench.editor.focus(); } }, L('Reset', 'Сбросить'));
  const bench = createBench({ ui: ctx.lang, langs, starter, key: `veraqis.code.${task.uid}`, rows: Math.min(18, Math.max(6, ...Object.values(starter).map((s) => s.split('\n').length + 1))), task: true, tools: reset, check: () => text, failed: () => bad, end, onInput: follow });
  slot.replaceChildren(bench.el);
  import('../live/code.js').then((m) => m.mountLive({ uid: task.uid, check, L })).then((x) => { if (x) { live = x; bench.act.after(x.el); } }).catch((e) => console.warn('academy live', e));
  if (ctx.solved()) bench.say(L('Solved. You can keep experimenting.', 'Решено. Можно экспериментировать дальше.'), 'ok');
  return bench;
}
