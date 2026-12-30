// The 3-qubit bit-flip code: encode α|0⟩+β|1⟩ into α|000⟩+β|111⟩, let a storm flip one qubit, read the two
// parity checks (the syndrome) and fix the right qubit — three storms in a row, without ever learning α or β.
import { QState, rng } from './qsim.js';

export function mount(el, o, api) {
  const { h, L } = o;
  const rnd = rng();
  const A = 0.8, B = 0.6;                       // the stored qubit: 0.8|0> + 0.6|1>
  let s = null, stage = 'raw', err = -1, syn = [null, null], fixed = 0;
  const amps = h('div', { class: 'w-qec-amps' });
  const qb = [0, 1, 2].map((i) => h('div', { class: 'w-qb' }, h('b', {}, `q${i + 1}`), h('span', { class: 'w-qb-s' }, '')));
  const qrow = h('div', { class: 'w-qbs' }, ...qb);
  const p12 = h('button', { type: 'button', class: 'btn ghost w-par', onclick: () => check(0) }, L('Check q1 = q2?', 'Проверить q1 = q2?'));
  const p23 = h('button', { type: 'button', class: 'btn ghost w-par', onclick: () => check(1) }, L('Check q2 = q3?', 'Проверить q2 = q3?'));
  const enc = h('button', { type: 'button', class: 'btn', onclick: encode }, L('Encode (2 × CNOT)', 'Закодировать (2 × CNOT)'));
  const storm = h('button', { type: 'button', class: 'btn', onclick: hit }, L('⚡ Storm', '⚡ Буря'));
  const fixB = [0, 1, 2].map((i) => h('button', { type: 'button', class: 'btn w-fix', onclick: () => fix(i) }, L(`X on q${i + 1}`, `X на q${i + 1}`)));
  const count = h('p', { class: 'w-mono' });
  const say = h('p', { class: 'w-small', role: 'status' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: protect the qubit 0.8|0⟩ + 0.6|1⟩. Encode it, then survive three storms in a row: check the parities, flip back the right qubit.', 'Цель: защити кубит 0,8|0⟩ + 0,6|1⟩. Закодируй его, а потом переживи три бури подряд: проверь чётности и переверни обратно нужный кубит.'));
  el.append(h('p', { class: 'w-title' }, L('Bit-flip code — three qubits hold one', 'Код от переворота бита — три кубита хранят один')), qrow, amps,
    h('div', { class: 'w-row' }, enc, storm), h('div', { class: 'w-row' }, p12, p23), h('div', { class: 'w-row' }, h('span', { class: 'w-small' }, L('Fix:', 'Исправить:')), ...fixB), count, say, goal);
  restart();

  function restart() { s = new QState(3); s.re[0] = A; s.re[4] = B; stage = 'raw'; err = -1; syn = [null, null]; draw(); }
  function encode() { if (stage !== 'raw') return; s.cnot(0, 1).cnot(0, 2); stage = 'safe'; say.textContent = L('Encoded: 0.8|000⟩ + 0.6|111⟩. Not three copies — one qubit spread over three.', 'Закодировано: 0,8|000⟩ + 0,6|111⟩. Не три копии, а один кубит, распределённый на три.'); draw(); }
  function hit() {
    if (stage === 'raw') { say.textContent = L('Encode first — an unprotected qubit just gets ruined.', 'Сначала закодируй — незащищённый кубит буря просто испортит.'); return; }
    if (stage !== 'safe') { say.textContent = L('Deal with the last storm first.', 'Сначала разберись с прошлой бурей.'); return; }
    err = Math.floor(rnd() * 3); s.gate('X', err); stage = 'hit'; syn = [null, null];
    say.textContent = L('⚡ Something flipped one of the qubits. Which one? Do not look at them — compare them.', '⚡ Что-то перевернуло один из кубитов. Какой? Не измеряй их, а сравни между собой.');
    draw();
  }
  function parity(a, b) {           // deterministic for the code states: compare bits a and b of any basis state with weight
    for (let i = 0; i < 8; i++) if (s.re[i] ** 2 + s.im[i] ** 2 > 1e-12) { const bit = (q) => (i >> (2 - q)) & 1; return bit(a) ^ bit(b); }
    return 0;
  }
  function check(k) {
    if (stage === 'raw') { say.textContent = L('Encode first.', 'Сначала закодируй.'); return; }
    syn[k] = k === 0 ? parity(0, 1) : parity(1, 2);
    say.textContent = L(`q${k + 1} and q${k + 2} are ${syn[k] ? 'different' : 'the same'}. The amplitudes 0.8 and 0.6 did not change.`, `q${k + 1} и q${k + 2} ${syn[k] ? 'различаются' : 'одинаковы'}. Амплитуды 0,8 и 0,6 не изменились.`);
    draw();
  }
  function fix(q) {
    if (stage !== 'hit') { say.textContent = stage === 'raw' ? L('Encode first.', 'Сначала закодируй.') : L('No storm yet — flipping now would cause an error, not fix one.', 'Бури ещё не было — переворот сейчас создаст ошибку, а не исправит.'); return; }
    if (syn[0] == null || syn[1] == null) { say.textContent = L('Run both parity checks first — guessing is how archives get lost.', 'Сначала выполни обе проверки чётности: если действовать наугад, можно всё испортить.'); return; }
    s.gate('X', q);
    if (q === err) {
      fixed++; stage = 'safe';
      say.textContent = L(`Fixed: X on q${q + 1}. The state is 0.8|000⟩ + 0.6|111⟩ again — and nobody ever learned 0.8 or 0.6.`, `Исправлено: X на q${q + 1}. Состояние снова 0,8|000⟩ + 0,6|111⟩ — и никто так и не узнал 0,8 и 0,6.`);
      if (fixed >= 3) { goal.classList.add('ok'); goal.textContent = L('Three storms survived. The syndrome named the flipped qubit every time without touching the stored state.', 'Три бури пережиты. Синдром каждый раз называл перевёрнутый кубит, не трогая записанное состояние.'); if (!api.isSolved()) api.solved(); }
    } else {
      say.textContent = L(`Wrong qubit: now two are flipped, and the code reads it as the wrong value. Syndrome (${syn[0]}, ${syn[1]}) pointed to q${[null, 2, 0, 1][syn[0] * 2 + syn[1]] + 1}. Start again.`, `Не тот кубит: теперь перевёрнуты два, и код прочитает неверное значение. Синдром (${syn[0]}, ${syn[1]}) указывал на q${[null, 2, 0, 1][syn[0] * 2 + syn[1]] + 1}. Начни заново.`);
      fixed = 0; setTimeout(restart, 2600); stage = 'lost';
    }
    err = -1; syn = [null, null]; draw();
  }
  function draw() {
    amps.textContent = '';
    for (let i = 0; i < 8; i++) {
      const p = s.re[i] ** 2 + s.im[i] ** 2; if (p < 1e-12) continue;
      amps.append(h('span', { class: 'w-qec-a' + (stage === 'hit' || stage === 'lost' ? ' bad' : '') }, `${s.re[i].toFixed(1)} |${i.toString(2).padStart(3, '0')}⟩`));
    }
    qb.forEach((x, i) => { x.querySelector('.w-qb-s').textContent = stage === 'raw' && i ? '|0⟩' : stage === 'raw' ? 'ψ' : '·'; });
    p12.textContent = syn[0] == null ? L('Check q1 = q2?', 'Проверить q1 = q2?') : syn[0] ? L('q1 ≠ q2', 'q1 ≠ q2') : 'q1 = q2';
    p23.textContent = syn[1] == null ? L('Check q2 = q3?', 'Проверить q2 = q3?') : syn[1] ? L('q2 ≠ q3', 'q2 ≠ q3') : 'q2 = q3';
    p12.classList.toggle('lit', syn[0] === 1); p23.classList.toggle('lit', syn[1] === 1);
    enc.disabled = stage !== 'raw';
    count.textContent = L(`Storms survived in a row: ${fixed} / 3`, `Бурь пережито подряд: ${fixed} из 3`);
  }
}
