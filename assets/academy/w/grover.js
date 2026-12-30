// Grover's search over 8 drawers (3 qubits): spread out, mark, reflect about the mean — watch the bars — then measure.
import { QState, rng } from './qsim.js';

export function mount(el, o, api) {
  const { h, L } = o;
  const rnd = rng();
  let marked = 0, s = null, rounds = 0, phase = 'start';
  const bars = h('div', { class: 'w-grover' });
  const cols = [];
  for (let i = 0; i < 8; i++) {
    const pos = h('span', { class: 'w-gv-pos' }), neg = h('span', { class: 'w-gv-neg' });
    const c = h('div', { class: 'w-gv' }, h('span', { class: 'w-gv-v' }), h('span', { class: 'w-gv-up' }, pos), h('span', { class: 'w-gv-dn' }, neg), h('b', { class: 'w-mono' }, i.toString(2).padStart(3, '0')), h('span', { class: 'w-gv-d', 'aria-hidden': 'true' }, '▭'));
    cols.push({ c, pos, neg }); bars.append(c);
  }
  const bStart = h('button', { type: 'button', class: 'btn', onclick: start }, L('1 · Spread out (H on all)', '1 · Разложить (H на все)'));
  const bMark = h('button', { type: 'button', class: 'btn', onclick: mark }, L('2 · Oracle: mark', '2 · Оракул: отметить'));
  const bDiff = h('button', { type: 'button', class: 'btn', onclick: diffuse }, L('3 · Reflect about the mean', '3 · Отразить относительно среднего'));
  const bMeas = h('button', { type: 'button', class: 'btn primary', onclick: measure }, L('Open a drawer (measure)', 'Открыть ящик (измерить)'));
  const info = h('p', { class: 'w-mono w-small' });
  const say = h('p', { class: 'w-small', role: 'status' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: find Mira’s key with one measurement. Spread out, then repeat “mark, reflect” until one bar towers over the rest — and only then open a drawer.', 'Цель: найти ключ Миры одним измерением. Разложи, потом повторяй «отметить, отразить», пока один столбик не станет намного выше остальных, — и только тогда открывай ящик.'));
  el.append(h('p', { class: 'w-title' }, L('8 drawers, 3 qubits — amplitudes (bars below the line are negative)', '8 ящиков, 3 кубита — амплитуды (столбики ниже линии отрицательные)')), bars, info,
    h('div', { class: 'w-row' }, bStart, bMark, bDiff, bMeas), say, goal);
  reset();

  function reset() { marked = Math.floor(rnd() * 8); s = new QState(3); rounds = 0; phase = 'start'; draw(); }
  function start() { s = new QState(3); for (let q = 0; q < 3; q++) s.gate('H', q); rounds = 0; phase = 'mark'; say.textContent = L('Every drawer now has amplitude 1/√8 ≈ 0.354: a 1-in-8 chance each.', 'У каждого ящика теперь амплитуда 1/√8 ≈ 0,354: шанс 1 из 8.'); draw(); }
  function mark() {
    if (phase === 'start') { say.textContent = L('Spread out first.', 'Сначала разложи.'); return; }
    s.phaseFlip([marked]); phase = 'diff';
    say.textContent = L('One bar flipped below the line. The odds have not changed at all — a minus sign squared is still the same. (Only a simulator lets you see amplitudes; a real machine never shows them.)', 'Один столбик ушёл под линию. Шансы не изменились совсем: минус в квадрате даёт то же самое. (Амплитуды видны только в симуляторе — настоящая машина их никогда не показывает.)');
    draw();
  }
  function diffuse() {
    if (phase !== 'diff') { say.textContent = phase === 'start' ? L('Spread out first.', 'Сначала разложи.') : L('Mark first — reflecting an unmarked state changes nothing.', 'Сначала отметь — отражение неотмеченного состояния ничего не меняет.'); return; }
    s.diffuse(); rounds++; phase = 'mark';
    const p = s.probs()[marked];
    say.textContent = rounds === 1 ? L(`Round 1: the flipped bar was far below the mean, so it landed far above it. One drawer is now at ${(p * 100).toFixed(1)}%.`, `Круг 1: отмеченный столбик был намного ниже среднего, а стал намного выше. У одного ящика теперь ${(p * 100).toFixed(1)}%.`)
      : rounds === 2 ? L(`Round 2: ${(p * 100).toFixed(1)}%. That is the best you can get with 8 drawers.`, `Круг 2: ${(p * 100).toFixed(1)}%. Лучше с 8 ящиками не бывает.`)
        : L(`Round ${rounds}: ${(p * 100).toFixed(1)}%. Too far — the amplitude overshot and is falling again.`, `Круг ${rounds}: ${(p * 100).toFixed(1)}%. Этот круг уже лишний: амплитуда проскочила максимум и снова падает.`);
    draw();
  }
  function measure() {
    if (phase === 'start') { say.textContent = L('Nothing to measure yet — every amplitude is still on drawer 000.', 'Измерять пока нечего — вся амплитуда всё ещё на ящике 000.'); return; }
    const p = s.probs()[marked], got = s.sample(rnd), lab = got.toString(2).padStart(3, '0');
    cols.forEach((x, i) => x.c.classList.toggle('open', i === got));
    if (got === marked && p > 0.9) {
      say.textContent = L(`Drawer ${lab}: the key! Found with one look, after ${rounds} rounds (chance ${(p * 100).toFixed(1)}%).`, `Ящик ${lab}: ключ! Найден одним измерением после ${rounds} кругов (шанс ${(p * 100).toFixed(1)}%).`);
      goal.classList.add('ok'); goal.textContent = L('Found. A classical search would have opened 4 or 5 drawers on average; Grover needed 2 rounds and one look.', 'Найдено. При обычном поиске пришлось бы открыть в среднем 4–5 ящиков, а алгоритму Гровера хватило 2 кругов и одного измерения.');
      cols[marked].c.classList.add('key');
      if (!api.isSolved()) api.solved();
      setTimeout(reset, 2600);
      return;
    }
    say.textContent = got === marked ? L(`Drawer ${lab} — the key, but only by luck: the chance was ${(p * 100).toFixed(1)}%. Make the bar tower first. The key moves to a new drawer.`, `Ящик ${lab} — ключ, но тебе просто повезло: шанс был ${(p * 100).toFixed(1)}%. Сначала сделай столбик самым высоким. Ключ переезжает в новый ящик.`)
      : L(`Drawer ${lab}: empty. The key’s chance was ${(p * 100).toFixed(1)}%. Measuring ended the superposition, so start again — the key moves to a new drawer.`, `Ящик ${lab}: пусто. Шанс ключа был ${(p * 100).toFixed(1)}%. Измерение разрушило суперпозицию, так что начинай заново — ключ переезжает в новый ящик.`);
    setTimeout(reset, 2200);
  }
  function draw() {
    const pr = s.probs();
    cols.forEach((x, i) => {
      const a = s.re[i];
      x.pos.style.height = `${Math.max(0, a) * 100}%`; x.neg.style.height = `${Math.max(0, -a) * 100}%`;
      x.c.querySelector('.w-gv-v').textContent = phase === 'start' && i ? '0' : a.toFixed(2);
      x.c.classList.remove('open', 'key');
    });
    info.textContent = phase === 'start' ? L('Not started.', 'Не начато.') : L(`Rounds: ${rounds} · the best drawer’s chance: ${(Math.max(...pr) * 100).toFixed(1)}%`, `Кругов: ${rounds} · шанс лучшего ящика: ${(Math.max(...pr) * 100).toFixed(1)} %`);
  }
}
