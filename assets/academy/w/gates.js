// One qubit and a row of gate buttons: steer the arrow on the Bloch sphere to three targets in turn.
import { QState, drawBloch, fmtAmp } from './qsim.js';

export function mount(el, o, api) {
  const { h, L } = o;
  const R = Math.SQRT1_2;
  const targets = [
    { name: '|1⟩', v: { x: 0, y: 0, z: -1 }, hint: L('Turn the arrow upside down.', 'Переверни стрелку вниз.') },
    { name: '|−⟩', v: { x: -1, y: 0, z: 0 }, hint: L('Lay it on the equator, on the back side. Two gates are enough.', 'Положи её на экватор, на заднюю сторону. Хватит двух вентилей.') },
    { name: '(|0⟩ + i|1⟩)/√2', v: { x: 0, y: 1, z: 0 }, hint: L('On the equator again, but a quarter turn from |+⟩. Which gate turns by a quarter?', 'Стрелка снова на экваторе, но на четверть оборота от |+⟩. Какой вентиль поворачивает на четверть?') },
  ];
  let seq = [], ti = 0;
  const cv = h('canvas', { class: 'w-bloch', width: '300', height: '300', 'aria-label': L('Bloch sphere', 'Сфера Блоха') });
  const ctx = cv.getContext('2d');
  const wire = h('div', { class: 'w-wire', 'aria-label': L('Circuit', 'Схема') });
  const ket = h('p', { class: 'w-big w-ket' });
  const tgt = h('p', { class: 'w-tgt' });
  const say = h('p', { class: 'w-small', role: 'status' });
  const btns = ['X', 'Y', 'Z', 'H', 'S', 'T'].map((g) => h('button', { type: 'button', class: 'w-gate g-' + g, onclick: () => add(g), 'aria-label': L(`Gate ${g}`, `Вентиль ${g}`) }, g));
  const undo = h('button', { type: 'button', class: 'btn ghost', onclick: () => { seq.pop(); say.textContent = ''; draw(); } }, L('Undo', 'Отменить'));
  const clear = h('button', { type: 'button', class: 'btn ghost', onclick: () => { seq = []; say.textContent = ''; draw(); } }, L('Clear', 'Очистить'));
  const goal = h('p', { class: 'w-goal' }, L('Goal: reach three target states in turn, starting from |0⟩ each time. The pink dashed arrow shows where to go.', 'Цель: по очереди дойди до трёх целевых состояний, каждый раз начиная с |0⟩. Розовая пунктирная стрелка показывает, куда идти.'));
  el.append(h('p', { class: 'w-title' }, L('One qubit — gates', 'Один кубит — вентили')),
    h('div', { class: 'w-qrow' }, cv, h('div', { class: 'w-qside' }, tgt, h('div', { class: 'w-row w-gates' }, ...btns), h('div', { class: 'w-wirebox' }, h('span', { class: 'w-mono' }, '|0⟩ ─'), wire, h('span', { class: 'w-mono' }, '─ ⟶')), ket, h('div', { class: 'w-row' }, undo, clear), say)), goal);

  function state() { const s = new QState(1); for (const g of seq) s.gate(g, 0); return s; }
  function close(a, b) { return Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6 && Math.abs(a.z - b.z) < 1e-6; }
  function add(g) {
    if (ti >= targets.length || seq.length >= 12) return;
    const before = state().bloch();
    seq.push(g);
    const after = state().bloch();
    const n = seq.length;
    if (n >= 2 && seq[n - 1] === seq[n - 2] && 'XYZH'.includes(g)) say.textContent = L(`${g} twice in a row: back where you were. Every gate can be undone.`, `${g} дважды подряд — и ты там же, где был. Любой вентиль можно отменить.`);
    else if (close(before, after)) say.textContent = L(`${g} did not move the arrow here: on the axis it turns around, the point stays put — only a hidden phase changed.`, `${g} не сдвинул стрелку: она лежит на оси вращения, поэтому изменилась только скрытая фаза.`);
    else say.textContent = '';
    draw();
  }
  function draw() {
    const s = state(), v = s.bloch();
    wire.textContent = '';
    seq.forEach((g) => wire.append(h('span', { class: 'w-chip g-' + g }, g)));
    if (!seq.length) wire.append(h('span', { class: 'w-small' }, L('(no gates yet)', '(пока без вентилей)')));
    ket.textContent = `|ψ⟩ = ${fmtAmp(s.re[0], s.im[0])} |0⟩ + ${fmtAmp(s.re[1], s.im[1])} |1⟩`;
    const t = targets[Math.min(ti, targets.length - 1)];
    drawBloch(ctx, 300, 300, v, ti < targets.length ? { target: t.v } : {});
    if (ti < targets.length) {
      tgt.textContent = '';
      tgt.append(h('b', {}, L(`Target ${ti + 1} of 3: `, `Цель ${ti + 1} из 3: `)), h('span', { class: 'w-mono' }, t.name), h('br'), h('span', { class: 'w-small' }, t.hint));
      if (close(v, t.v)) {
        const used = seq.join(' ');
        ti++; seq = [];
        say.textContent = L(`Reached ${t.name} with ${used}.`, `Дошёл до ${t.name}: ${used}.`) + (ti < targets.length ? L(' Next target — the qubit is back at |0⟩.', ' Следующая цель — кубит снова в |0⟩.') : '');
        draw();
        if (ti >= targets.length) {
          tgt.textContent = L('All three targets reached.', 'Все три цели достигнуты.');
          goal.classList.add('ok'); goal.textContent = L('Done: X flips, H lays the arrow on the equator, Z and S turn it around the vertical axis.', 'Готово: X переворачивает, H кладёт стрелку на экватор, Z и S поворачивают её вокруг вертикальной оси.');
          btns.forEach((b) => { b.disabled = true; });
          if (!api.isSolved()) api.solved();
        }
      }
    }
  }
  if (api.isSolved()) { ti = targets.length; btns.forEach((b) => { b.disabled = true; }); goal.classList.add('ok'); }
  draw();
  if (api.isSolved()) tgt.textContent = L('All three targets reached.', 'Все три цели достигнуты.');
}
