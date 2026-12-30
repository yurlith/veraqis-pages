// Help that comes in small steps. After a wrong answer the page first says what kind of slip it looks like (it can test a guess against the
// stored fingerprint of the answer without knowing the answer), then a hint, then a similar task solved line by line, then the place in the
// lesson that explains it. The solution stands last; whoever opens it still writes the answer, for a third of the points.
const LOOK = { a: 'а', e: 'е', o: 'о', p: 'р', c: 'с', x: 'х', y: 'у', k: 'к', m: 'м', t: 'т', b: 'в', h: 'н' }, BACK = Object.fromEntries(Object.entries(LOOK).map(([a, b]) => [b, a]));
const tidy = (n) => String(Math.round(n * 1000) / 1000), swap = (s, map) => [...s].map((c) => map[c] ?? c).join('');
/** What a wrong answer looks like: [the answer it would have been, what to say]. The first one that fits is told. */
function slips(v, kind, L) {
  const out = [], n = Number(v), num = kind === 'num' && v !== '' && Number.isFinite(n), back = [...v].reverse().join('').replace(/^0+(?=.)/, '');
  if (num) {
    if (/^[01]{2,}$/.test(v)) out.push([String(parseInt(v, 2)), L('You wrote it in ones and zeros. Here an ordinary number is wanted.', 'Ты записал ответ нулями и единицами. Здесь нужно обычное число.')]);
    out.push([tidy(n + 1), L('One too few. Did you leave out the first or the last one?', 'Твой ответ на единицу меньше. Может быть, ты не посчитал первый или последний?')], [tidy(n - 1), L('One too many. Was the starting point counted as well?', 'Твой ответ на единицу больше. Может быть, ты посчитал и начальную точку?')], [tidy(-n), L('The number is right, the sign is not.', 'Число верное, а знак неверный.')], [tidy(n * 2), L('That is exactly half. Something has to be counted twice.', 'Это ровно половина ответа. Что-то нужно посчитать дважды.')], [tidy(n / 2), L('That is exactly twice as much. Something was counted twice.', 'Это вдвое больше ответа. Что-то ты посчитал два раза.')]);
    for (const k of [10, 100, 1000]) out.push([tidy(n * k), L('The digits are right, the size is not: look at the zeros or the unit.', 'Цифры верные, но число нулей другое. Проверь единицы измерения.')], [tidy(n / k), L('The digits are right, the size is not: look at the zeros or the unit.', 'Цифры верные, но число нулей другое. Проверь единицы измерения.')]);
    if (v.length > 1) out.push([back, L('The digits stand in the wrong order.', 'Цифры стоят не в том порядке.')]);
  }
  if (kind === 'bin') { if (/[2-9]/.test(v)) out.push([Number.isFinite(n) ? n.toString(2) : '', L('The number is right. Now write it in ones and zeros.', 'Число верное. Теперь запиши его нулями и единицами.')]); if (/^[01]+$/.test(v)) out.push([back, L('Read from the wrong side: the largest weight stands on the left.', 'Число прочитано не с той стороны: самый большой разряд стоит слева.')], [`${v}0`.replace(/^0+(?=.)/, ''), L('One digit is missing at the end.', 'В конце не хватает одной цифры.')], [v.slice(0, -1), L('There is one digit too many at the end.', 'В конце лишняя цифра.')]); for (let i = 0; i < Math.min(12, v.length); i++) if (/^[01]+$/.test(v)) out.push([(v.slice(0, i) + (v[i] === '1' ? '0' : '1') + v.slice(i + 1)).replace(/^0+(?=.)/, ''), L('Exactly one digit is wrong.', 'Неверна ровно одна цифра.')]); if (/^[01]+$/.test(v)) out.push([`1${v.padStart(3, '0')}`, L('One digit is missing at the front.', 'Впереди не хватает одной цифры.')], [`1${v.padStart(4, '0')}`, L('One digit is missing at the front.', 'Впереди не хватает одной цифры.')]); }
  if (kind === 'hex') { if (/^\d+$/.test(v)) out.push([n.toString(16), L('The number is right. Now write it in hex: 10 is A, 11 is B … 15 is F.', 'Число верное. Теперь запиши его в hex: 10 — это A, 11 — B … 15 — F.')]); if (/^[01]{4,}$/.test(v)) out.push([parseInt(v, 2).toString(16), L('Now turn every four digits into one hex sign.', 'Теперь замени каждые четыре цифры одним знаком hex.')]); if (v.length > 1) out.push([back, L('The signs stand in the wrong order.', 'Знаки стоят не в том порядке.')]); }
  if (kind === 'text') { out.push([swap(v, LOOK), L('The right word, but typed with English letters.', 'Слово верное, но набрано английскими буквами. Переключи раскладку.')], [swap(v, BACK), L('The right word, but typed with Russian letters.', 'Слово верное, но набрано русскими буквами. Переключи раскладку.')], [v.replace(/ё/g, 'е'), L('Look at the letter ё.', 'Проверь букву ё: здесь она написана как е.')], [[...v].reverse().join(''), L('The right letters, the other way round.', 'Буквы верные, но слово читается с конца.')]); for (const A of ['abcdefghijklmnopqrstuvwxyz', 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя']) for (const d of [1, -1]) if ([...v].every((c) => A.includes(c))) out.push([[...v].map((c) => A[(A.indexOf(c) + d + A.length) % A.length]).join(''), L('Every letter is off by one step. Count the steps again.', 'Каждая буква сдвинута на один шаг лишний. Пересчитай шаги.')]); }
  return out;
}
/** The step of the lesson that speaks most about the words of the question. */
function place(text) {
  const words = [...new Set((text.toLowerCase().match(/[a-zа-яё0-9]{4,}/g) || []).map((w) => w.slice(0, 5)))]; let best = null, top = 0;
  for (const s of document.querySelectorAll('[data-step^="idea-"]')) { const t = s.textContent.toLowerCase(), n = words.filter((w) => t.includes(w)).length / Math.sqrt(400 + t.length); if (n > top) { top = n; best = s; } }
  return best;
}
export function helper({ task, id, L, T, h, digest, store }) {
  const list = h('ol', { class: 'ac-rungs' }), more = h('button', { type: 'button', class: 'ac-more', onclick: () => next(true) }), el = h('div', { class: 'ac-help' }, list, more); let at = 0, wrong = 0, opened = false, over = false;
  const html = (s) => { const d = h('div'); d.innerHTML = s; return d; }, rungs = [];      // lesson text is our own, generated content
  if (task.hint) rungs.push(() => [L('Hint', 'Подсказка'), html(T(task.hint))]);
  if (task.example) { const d = html(T(task.example)), li = [...d.querySelectorAll('li')], intro = [...d.children].filter((x) => x.tagName !== 'OL' && x.tagName !== 'UL').map((x) => x.outerHTML).join(''); if (li.length) { rungs.push(() => [L('A similar task', 'Похожее задание'), html(`${intro}<ol class="one"><li>${li[0].innerHTML}</li></ol>`)]); li.slice(1).forEach((x, i) => rungs.push(() => { const l = list.querySelector('ol.one:last-of-type') || list.querySelector('ol.one'); if (l) { const e = h('li'); e.innerHTML = x.innerHTML; l.append(e); return null; } return [L('And then', 'Дальше'), html(x.innerHTML)]; })); } else rungs.push(() => [L('A similar task', 'Похожее задание'), d]); }
  rungs.push(() => { const s = place(`${html(T(task.q)).textContent} ${task.options ? '' : task.hint ? html(T(task.hint)).textContent : ''}`); return s ? [L('Where the lesson explains it', 'Где это объясняется'), h('p', {}, h('a', { href: `#${s.dataset.step}` }, `«${s.dataset.title}»`), L('. Read it again and come back.', '. Перечитай и возвращайся к заданию.'))] : null; });
  const solution = () => { opened = true; if (task.type === 'choice') { const p = h('p'); (async () => { for (let i = 0; i < task.options.length; i++) if ((await digest(i)) === task.digest) { p.innerHTML = T(task.options[i]); break; } })(); return [L('Solution', 'Решение'), h('div', {}, p, task.explain ? html(T(task.explain)) : null)]; } return [L('Solution', 'Решение'), html(T(task.explain))]; };
  if (task.type === 'choice' || (task.type === 'input' && task.explain)) rungs.push(solution);
  const last = () => rungs[at] === solution;
  function label() { more.hidden = over || at >= rungs.length || (last() && wrong < 2); more.textContent = last() ? L('Show the solution (a third of the points)', 'Показать решение (треть баллов)') : at ? L('What next?', 'А дальше?') : L('Give me a hint', 'Показать подсказку'); }
  function put(title, body, kind = '') { list.append(h('li', { class: kind }, h('b', {}, title), body)); }
  function next(byHand) { while (at < rungs.length) { if (last() && !byHand) break; const x = rungs[at++](); if (x) { put(...x); break; } if (x === null && list.querySelector('ol.one')) break; } label(); }
  label();
  return {
    el, seen: () => opened,
    async wrong(value) {
      wrong++; store.set((s) => { s.miss = s.miss || {}; s.miss[id] = Math.min(99, (s.miss[id] || 0) + 1); }); el.classList.add('on'); list.querySelectorAll('.slip').forEach((x) => x.remove());
      if (task.type === 'input') for (const [v, words] of slips(String(value), task.kind, L)) if (v !== '' && v !== value && (await digest(v)) === task.digest) { list.prepend(h('li', { class: 'slip' }, h('b', {}, L('Nearly', 'Почти')), h('p', {}, words))); label(); return; }
      if (task.type === 'choice') { const b = el.closest('.ac-task')?.querySelectorAll('.ac-choice')[value]; if (b) { b.classList.add('out'); b.disabled = true; } }
      next(false);
    },
    solved() { over = true; label(); },
  };
}
