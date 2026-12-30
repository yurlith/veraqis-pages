// Two qubits: H, X and CNOT buttons, four amplitude bars, and 100 measured pairs. Build two Bell states.
import { QState, fmtAmp, rng } from './qsim.js';

export function mount(el, o, api) {
  const { h, L } = o;
  const rnd = rng();
  const ops = [
    ['H0', L('H on q1', 'H на q1'), (s) => s.gate('H', 0)], ['H1', L('H on q2', 'H на q2'), (s) => s.gate('H', 1)],
    ['X0', L('X on q1', 'X на q1'), (s) => s.gate('X', 0)], ['X1', L('X on q2', 'X на q2'), (s) => s.gate('X', 1)],
    ['Z0', L('Z on q1', 'Z на q1'), (s) => s.gate('Z', 0)], ['CX', 'CNOT q1 → q2', (s) => s.cnot(0, 1)],
  ];
  const R = Math.SQRT1_2;
  const targets = [
    { name: '(|00⟩ + |11⟩)/√2', amp: [R, 0, 0, R], note: L('the Bell pair: always the same', 'пара Белла: всегда одинаковы') },
    { name: '(|01⟩ + |10⟩)/√2', amp: [0, R, R, 0], note: L('the twin pair: always opposite', 'вторая пара Белла: всегда противоположны') },
  ];
  let seq = [], ti = 0;
  const btns = ops.map(([k, label]) => h('button', { type: 'button', class: 'w-gate wide' + (k === 'CX' ? ' g-C' : ' g-' + k[0]), onclick: () => add(k) }, label));
  const wire = h('div', { class: 'w-wire' });
  const bars = h('div', { class: 'w-amps' });
  const tgt = h('p', { class: 'w-tgt' });
  const hist = h('div', { class: 'w-hist four', hidden: true });
  const say = h('p', { class: 'w-small', role: 'status' });
  const meas = h('button', { type: 'button', class: 'btn primary', onclick: measure }, L('Measure 100 pairs', 'Измерить 100 пар'));
  const undo = h('button', { type: 'button', class: 'btn ghost', onclick: () => { seq.pop(); hist.hidden = true; say.textContent = ''; draw(); } }, L('Undo', 'Отменить'));
  const clear = h('button', { type: 'button', class: 'btn ghost', onclick: () => { seq = []; hist.hidden = true; say.textContent = ''; draw(); } }, L('Clear', 'Очистить'));
  const goal = h('p', { class: 'w-goal' }, L('Goal: starting from |00⟩, build two entangled states: first (|00⟩ + |11⟩)/√2, then (|01⟩ + |10⟩)/√2.', 'Цель: начиная с |00⟩, построй два запутанных состояния: сначала (|00⟩ + |11⟩)/√2, потом (|01⟩ + |10⟩)/√2.'));
  el.append(h('p', { class: 'w-title' }, L('Two qubits', 'Два кубита')), tgt, h('div', { class: 'w-row w-gates' }, ...btns),
    h('div', { class: 'w-wirebox' }, h('span', { class: 'w-mono' }, '|00⟩ ─'), wire), bars, h('div', { class: 'w-row' }, meas, undo, clear), say, hist, goal);

  function state() { const s = new QState(2); for (const k of seq) ops.find((x) => x[0] === k)[2](s); return s; }
  function add(k) { if (seq.length >= 10) return; seq.push(k); hist.hidden = true; say.textContent = ''; draw(); }
  function draw() {
    const s = state();
    wire.textContent = '';
    seq.forEach((k) => wire.append(h('span', { class: 'w-chip ' + (k === 'CX' ? 'g-C' : 'g-' + k[0]) }, ops.find((x) => x[0] === k)[1])));
    if (!seq.length) wire.append(h('span', { class: 'w-small' }, L('(no gates yet)', '(пока без вентилей)')));
    bars.textContent = '';
    for (let i = 0; i < 4; i++) {
      const re = s.re[i], im = s.im[i], p = re * re + im * im;
      const f = h('span', { class: 'w-amp-f' + (re < -1e-9 ? ' neg' : '') }); f.style.height = `${Math.sqrt(p) * 100}%`;
      bars.append(h('div', { class: 'w-amp' }, h('span', { class: 'w-amp-v' }, fmtAmp(re, im)), h('span', { class: 'w-amp-b' }, f), h('b', { class: 'w-mono' }, `|${s.label(i)}⟩`), h('span', { class: 'w-small' }, `${Math.round(p * 100)}%`)));
    }
    if (ti < targets.length) {
      const t = targets[ti];
      tgt.textContent = ''; tgt.append(h('b', {}, L(`Target ${ti + 1} of 2: `, `Цель ${ti + 1} из 2: `)), h('span', { class: 'w-mono' }, t.name), ' — ', t.note);
      if (t.amp.every((a, i) => Math.abs(s.re[i] - a) < 1e-9 && Math.abs(s.im[i]) < 1e-9)) {
        say.textContent = L(`That is ${t.name}! Measure 100 pairs to see the correlation.`, `Это ${t.name}! Измерь 100 пар, чтобы увидеть корреляцию.`);
        tgt.classList.add('hit');
      } else tgt.classList.remove('hit');
    } else tgt.textContent = L('Both entangled states built.', 'Оба запутанных состояния построены.');
  }
  function measure() {
    const s = state(); const n = [0, 0, 0, 0];
    for (let i = 0; i < 100; i++) n[s.sample(rnd)]++;
    hist.hidden = false; hist.textContent = '';
    n.forEach((c, i) => { const f = h('span', { class: 'w-hist-f' }); f.style.height = `${c}%`; hist.append(h('div', { class: 'w-hist-c' }, h('span', { class: 'w-hist-n' }, String(c)), h('span', { class: 'w-hist-b' }, f), h('b', {}, s.label(i)))); });
    const t = targets[ti];
    if (t && t.amp.every((a, i) => Math.abs(s.re[i] - a) < 1e-9 && Math.abs(s.im[i]) < 1e-9)) {
      const same = n[0] + n[3];
      say.textContent = ti === 0 ? L(`${same} of 100 pairs agree — all of them. Each qubit alone was a coin toss: q1 gave 1 in ${n[2] + n[3]} pairs.`, `Совпали ${same} пар из 100 — все. Каждый кубит по отдельности был как монетка: q1 дал 1 в ${n[2] + n[3]} парах.`)
        : L(`${n[1] + n[2]} of 100 pairs disagree — all of them. Entangled, but opposite.`, `Различаются ${n[1] + n[2]} пар из 100 — все. Запутаны, но противоположны.`);
      ti++; seq = [];
      if (ti >= targets.length) { goal.classList.add('ok'); goal.textContent = L('Done: H then CNOT entangles two qubits; an X on q2 turns “always the same” into “always opposite”.', 'Готово: H, а затем CNOT запутывают два кубита; X на q2 превращает «всегда одинаковы» во «всегда противоположны».'); if (!api.isSolved()) api.solved(); }
      else say.textContent += L(' Now the second target — the qubits are back at |00⟩.', ' Теперь вторая цель — кубиты снова в |00⟩.');
      draw(); return;
    }
    say.textContent = L(`Results: 00 × ${n[0]}, 01 × ${n[1]}, 10 × ${n[2]}, 11 × ${n[3]}.`, `Результаты: 00 — ${n[0]}, 01 — ${n[1]}, 10 — ${n[2]}, 11 — ${n[3]}.`) + (n.filter(Boolean).length > 2 ? L(' Every combination turns up: these qubits are not entangled yet.', ' Выпадают все комбинации: эти кубиты пока не запутаны.') : '');
  }
  if (api.isSolved()) { ti = targets.length; goal.classList.add('ok'); }
  draw();
}
