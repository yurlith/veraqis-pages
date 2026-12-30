// One qubit: tilt its arrow, see the amplitudes and the odds, then measure — once (it collapses) or 100 fresh copies.
import { QState, ry, drawBloch, rng } from './qsim.js';

export function mount(el, o, api) {
  const { h, L } = o;
  const rnd = rng();
  let deg = 0, collapsed = null, shots = null, shotsDeg = null;
  const cv = h('canvas', { class: 'w-bloch', width: '300', height: '300', 'aria-label': L('Bloch sphere of the qubit', 'Сфера Блоха кубита') });
  const ctx = cv.getContext('2d');
  const range = h('input', { type: 'range', class: 'w-range', min: '0', max: '180', step: '1', value: '0', 'aria-label': L('Tilt of the arrow, degrees', 'Наклон стрелки, градусы') });
  const angle = h('span', { class: 'w-mono' });
  const ket = h('p', { class: 'w-big w-ket' });
  const bar = (k) => { const fill = h('span', { class: 'w-pbar-f' + (k ? ' one' : '') }); const lab = h('span', { class: 'w-pbar-l' }); return { row: h('div', { class: 'w-pbar' }, h('b', {}, `P(${k})`), h('span', { class: 'w-pbar-t' }, fill), lab), fill, lab }; };
  const b0 = bar(0), b1 = bar(1);
  const once = h('button', { type: 'button', class: 'btn', onclick: measureOnce }, L('Measure once', 'Измерить один раз'));
  const many = h('button', { type: 'button', class: 'btn primary', onclick: measureMany }, L('Measure 100 fresh copies', 'Приготовить и измерить 100 раз'));
  const reset = h('button', { type: 'button', class: 'btn ghost', hidden: true, onclick: () => { collapsed = null; reset.hidden = true; draw(); } }, L('Prepare it again', 'Приготовить заново'));
  const say = h('p', { class: 'w-small', role: 'status' });
  const hist = h('div', { class: 'w-hist', hidden: true });
  const goal = h('p', { class: 'w-goal' }, L('Goal: Mira needs a qubit that gives 1 three times out of four. Tilt the arrow until P(1) = 0.75, then measure 100 copies to check.', 'Цель: Мире нужен кубит, который даёт 1 три раза из четырёх. Наклони стрелку так, чтобы P(1) = 0,75, и проверь себя, измерив кубит 100 раз.'));
  el.append(h('p', { class: 'w-title' }, L('One qubit', 'Один кубит')),
    h('div', { class: 'w-qrow' }, cv, h('div', { class: 'w-qside' }, h('label', { class: 'w-small' }, L('Tilt θ: ', 'Наклон θ: '), angle), range, ket, b0.row, b1.row, h('div', { class: 'w-row' }, once, many, reset), say, hist)), goal);
  range.addEventListener('input', () => { deg = Number(range.value); collapsed = null; reset.hidden = true; draw(); });

  function state() { return collapsed != null ? new QState(1, collapsed) : new QState(1).apply(ry((deg * Math.PI) / 180), 0); }
  function draw() {
    const s = state(), p1 = s.prob1(0), a = s.re[0], b = s.re[1];
    angle.textContent = `${deg}°`;
    drawBloch(ctx, 300, 300, s.bloch());
    ket.textContent = collapsed != null ? `|ψ⟩ = |${collapsed}⟩` : `|ψ⟩ = ${a.toFixed(3)} |0⟩ + ${b.toFixed(3)} |1⟩`;
    b0.fill.style.width = `${(1 - p1) * 100}%`; b1.fill.style.width = `${p1 * 100}%`;
    b0.lab.textContent = (1 - p1).toFixed(3); b1.lab.textContent = p1.toFixed(3);
    range.disabled = false;
  }
  function measureOnce() {
    const out = state().sample(rnd);
    collapsed = out; reset.hidden = false;
    say.textContent = L(`Result: ${out}. The qubit is now |${out}⟩ — measure it again and you will get ${out} every time.`, `Результат: ${out}. Теперь кубит — |${out}⟩: измеришь снова — каждый раз получишь ${out}.`);
    draw();
  }
  function measureMany() {
    if (collapsed != null) { collapsed = null; reset.hidden = true; }
    const s = state(); let ones = 0;
    for (let i = 0; i < 100; i++) ones += s.sample(rnd);
    shots = ones; shotsDeg = deg;
    hist.hidden = false; hist.textContent = '';
    const col = (k, n) => { const f = h('span', { class: 'w-hist-f' + (k ? ' one' : '') }); f.style.height = `${n}%`; return h('div', { class: 'w-hist-c' }, h('span', { class: 'w-hist-n' }, String(n)), h('span', { class: 'w-hist-b' }, f), h('b', {}, String(k))); };
    hist.append(col(0, 100 - ones), col(1, ones));
    const p1 = s.prob1(0);
    say.textContent = L(`100 fresh copies: ${100 - ones} × 0, ${ones} × 1. Expected about ${Math.round(p1 * 100)} ones — chance makes it wobble a little.`, `100 измерений: ${100 - ones} раз 0, ${ones} раз 1. Ожидалось около ${Math.round(p1 * 100)} единиц — из-за случайности результат немного колеблется.`);
    draw();
    if (Math.abs(p1 - 0.75) < 0.006) {
      goal.classList.add('ok'); goal.textContent = L(`Exactly: θ = ${deg}° gives amplitudes ${s.re[0].toFixed(3)} and ${s.re[1].toFixed(3)}, so P(1) = 0.75 — and ${ones} ones out of 100 in this run.`, `Точно: θ = ${deg}° даёт амплитуды ${s.re[0].toFixed(3)} и ${s.re[1].toFixed(3)}, значит P(1) = 0,75 — и ${ones} единиц из 100 в этом прогоне.`);
      if (!api.isSolved()) api.solved();
    }
  }
  draw();
}
