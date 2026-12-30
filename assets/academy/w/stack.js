// Final mission: stack the machine from the coldest layer up, set four calibrations (incl. cold attenuation from stage 3), run a Bell pair (H, CZ, H)
// for 1,000 shots with an error model built from those calibrations, and reach P(00)+P(11) ≥ 0.9.
import { seeded } from './plot.js';

export function mount(el, o, api) {
  const { h, L } = o;
  const rnd = seeded();
  const lang = o.lang === 'ru' ? 'ru-RU' : 'en-US';
  const LAYERS = [
    L('Quantum chip in a shielded box', 'Квантовый чип в экранированном корпусе'),
    L('Mixing-chamber plate, 10 mK', 'Плита камеры смешения, 10 мК'),
    L('Coax lines: attenuators down, amplifiers up', 'Коаксиальные линии: аттенюаторы вниз, усилители вверх'),
    L('Room-temperature electronics: microwave sources and waveform generators', 'Электроника при комнатной температуре: микроволновые источники и генераторы сигналов'),
    L('Calibration software', 'Программы калибровки'),
    L('Compiler: H and CNOT → pulses', 'Компилятор: H и CNOT → импульсы'),
    L('Your program: a Bell pair', 'Твоя программа: пара Белла'),
  ];
  const shuffled = [3, 0, 5, 2, 6, 1, 4];
  let built = [];
  const tower = h('ol', { class: 'w-tower', reversed: true });
  const pool = h('div', { class: 'w-pool' });
  const calib = h('div', { class: 'w-calib', hidden: true });
  const sl = (min, max, step, val, label, unit) => { const i = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(val), 'aria-label': label }); const b = h('b', { class: 'w-mono' }); const upd = () => { b.textContent = `${Number(i.value).toLocaleString(lang)} ${unit}`; }; i.addEventListener('input', () => { upd(); budget(); }); upd(); return { i, row: h('label', { class: 'w-sl' }, h('span', {}, label), i, b) }; };
  const sPi = sl(10, 80, 1, 30, L('π-pulse length', 'Длина π-импульса'), L('ns', 'нс'));
  const sRo = sl(0.25, 8, 0.25, 0.5, L('Readout time', 'Время считывания'), L('µs', 'мкс'));
  const sCz = sl(20, 80, 0.5, 35, L('CZ interaction time (at resonance)', 'Время взаимодействия CZ (в резонансе)'), L('ns', 'нс'));
  const sAt = sl(0, 40, 10, 0, L('Cold attenuation (cold plate + mixing chamber, 20 dB already at 4 K)', 'Затухание на холодных ступенях (холодная плита + камера смешения, 20 дБ уже на 4 K)'), L('dB', 'дБ'));
  const bars = h('div', { class: 'w-budget' });
  const run = h('button', { type: 'button', class: 'btn primary', onclick: doRun }, L('Run 1,000 shots', 'Запустить 1000 прогонов'));
  const hist = h('div', { class: 'w-hist four', hidden: true });
  const say = h('p', { class: 'w-small', role: 'status' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: build the stack from the coldest layer up, set the calibrations and the cold attenuation from your earlier stages, and get P(00) + P(11) of at least 0.90.', 'Цель: собери компьютер слой за слоем, от самого холодного вверх, введи калибровки и затухание из прошлых этапов и получи P(00) + P(11) не меньше 0,90.'));
  calib.append(h('p', { class: 'w-title' }, L('Calibrations (from your notebook)', 'Калибровки (из твоего блокнота)')), sPi.row, sRo.row, sCz.row, sAt.row, bars, h('div', { class: 'w-row' }, run), hist);
  el.append(h('p', { class: 'w-title' }, L('Build the machine — click the layers from the bottom (coldest) up', 'Собери компьютер: нажимай на слои снизу вверх, начиная с самого холодного')), h('div', { class: 'w-qrow' }, pool, tower), calib, say, goal);
  if (api.isSolved()) { built = [0, 1, 2, 3, 4, 5, 6]; sPi.i.value = '40'; sRo.i.value = '2'; sCz.i.value = '50'; sAt.i.value = '40'; }
  drawStack(); budget();

  function drawStack() {
    pool.textContent = ''; tower.textContent = '';
    shuffled.forEach((k) => { if (!built.includes(k)) pool.append(h('button', { type: 'button', class: 'w-layer', onclick: () => add(k) }, LAYERS[k])); });
    [...built].reverse().forEach((k) => tower.append(h('li', { class: 'w-layer in' }, LAYERS[k])));
    if (!built.length) tower.append(h('li', { class: 'w-layer empty' }, L('(empty — start at the bottom)', '(пусто — начни снизу)')));
    calib.hidden = built.length < LAYERS.length; pool.hidden = built.length === LAYERS.length;
  }
  function add(k) {
    const want = built.length;
    if (k !== want) {
      const hint = [L('Start with what has to be coldest.', 'Начни с того, что должно быть холоднее всего.'), L('The chip needs something cold to sit on.', 'Чипу нужно на чём-то холодном стоять.'), L('How do signals get between the cold chip and the warm racks?', 'Как сигналы проходят между холодным чипом и тёплыми стойками?'), L('Something has to generate the pulses.', 'Кто-то должен генерировать импульсы.'), L('Before any program, the machine needs its numbers measured.', 'Перед запуском программы нужно ввести измеренные параметры.'), L('Programs are written in gates; the hardware speaks pulses.', 'Программы пишут на вентилях, а железо понимает импульсы.'), L('Last: the thing you actually want to run.', 'Последнее — то, что ты хочешь запустить.')][want];
      say.textContent = L('Not yet. ', 'Пока нет. ') + hint; return;
    }
    built.push(k); say.textContent = built.length === LAYERS.length ? L('The machine is assembled. Now the numbers.', 'Компьютер собран. Теперь введи числа.') : '';
    drawStack(); budget();
  }
  // error model, in the same units as the earlier stages
  function errors() {
    const tpi = Number(sPi.i.value), tro = Number(sRo.i.value), tcz = Number(sCz.i.value);
    const over = (Math.PI * (tpi - 40)) / 40, e1 = Math.min(0.5, Math.sin(over / 2) ** 2 + 0.001);
    const ecz = Math.min(0.75, Math.sin((Math.PI * (tcz - 50)) / 50 / 2 * 2) ** 2 * 0.5 + 0.005);
    const sig = 0.6 / Math.sqrt(tro), miss = 0.5 * erfc(1 / sig / Math.SQRT2), decay = 0.5 * (1 - Math.exp(-tro / 40)) * 0.9, er = Math.min(0.5, miss + decay);
    const edec = 1 - Math.exp(-((3 * tpi / 2 + tcz) / 1000) / 100);
    // thermal photons in the readout resonator (stage 3): 300 K → 20 dB at 4 K → a/2 dB on the cold plate → a/2 dB in the mixing chamber, 6 GHz;
    // dephasing rate n·κ/2 with κ/2π = 2 MHz over the circuit time
    const nbe = (T) => 1 / Math.expm1((0.04799243 * 6) / T), a = Number(sAt.i.value) / 2;
    let n = 0.01 * nbe(300) + 0.99 * nbe(2.85);
    for (const T of [0.082, 0.010]) { const A = 10 ** (-a / 10); n = A * n + (1 - A) * nbe(T); }
    const eth = 1 - Math.exp(-n * Math.PI * 2e6 * ((3 * tpi / 2 + tcz) * 1e-9));
    const pOk = (1 - e1) ** 3 * (1 - ecz) * (1 - er) ** 2 * (1 - edec) * (1 - eth);
    return { e1, ecz, er, edec, eth, n, pOk };
  }
  function erfc(x) { const t = 1 / (1 + 0.3275911 * x), y = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))); return y * Math.exp(-x * x); }
  function budget() {
    if (calib.hidden) return;
    const { e1, ecz, er, edec, eth, n, pOk } = errors();
    bars.textContent = '';
    const row = (label, ok) => { const f = h('span', { class: 'w-bud-f' }); f.style.width = `${Math.min(100, Math.max(1, (1 - ok) * 400))}%`; bars.append(h('div', { class: 'w-bud' + (1 - ok > 0.05 ? ' bad' : '') }, h('span', {}, label), h('span', { class: 'w-bud-t' }, f), h('b', { class: 'w-mono' }, `${((1 - ok) * 100).toFixed(1)}%`))); };
    row(L('3 single-qubit gates', '3 однокубитных вентиля'), (1 - e1) ** 3);
    row('CZ', 1 - ecz);
    row(L('readout of 2 qubits', 'считывание 2 кубитов'), (1 - er) ** 2);
    row(L('decay during the circuit', 'распад во время схемы'), 1 - edec);
    row(L(`thermal photons in the lines (n = ${n < 0.01 ? n.toExponential(1) : n.toFixed(2)})`, `тепловые фотоны в линиях (n = ${(n < 0.01 ? n.toExponential(1) : n.toFixed(2)).replace('.', ',')})`), 1 - eth);
    bars.append(h('p', { class: 'w-mono w-small' }, L(`Chance a run has no error: ${(pOk * 100).toFixed(1)}%`, `Вероятность прогона без ошибок: ${(pOk * 100).toFixed(1)} %`)));
  }
  function doRun() {
    const { pOk } = errors();
    const p = [pOk / 2 + (1 - pOk) / 4, (1 - pOk) / 4, (1 - pOk) / 4, pOk / 2 + (1 - pOk) / 4];
    const n = [0, 0, 0, 0];
    for (let i = 0; i < 1000; i++) { let r = rnd(), k = 0; while (k < 3 && r >= p[k]) { r -= p[k]; k++; } n[k]++; }
    hist.hidden = false; hist.textContent = '';
    ['00', '01', '10', '11'].forEach((lab, i) => { const f = h('span', { class: 'w-hist-f' }); f.style.height = `${n[i] / 10}%`; hist.append(h('div', { class: 'w-hist-c' }, h('span', { class: 'w-hist-n' }, String(n[i])), h('span', { class: 'w-hist-b' }, f), h('b', {}, lab))); });
    const F = (n[0] + n[3]) / 1000;
    if (F >= 0.9) {
      say.textContent = '';
      goal.classList.add('ok'); goal.textContent = L(`P(00) + P(11) = ${F.toFixed(3)}. The lab’s own quantum computer has run its first program.`, `P(00) + P(11) = ${F.toFixed(3).replace('.', ',')}. Собственный квантовый компьютер лаборатории выполнил первую программу.`);
      if (!api.isSolved()) api.solved();
    } else {
      const { e1, ecz, er, eth } = errors(), worst = Math.max((1 - (1 - e1) ** 3), ecz, 1 - (1 - er) ** 2, eth);
      say.textContent = L(`P(00) + P(11) = ${F.toFixed(3)} — not a clean Bell pair yet. The biggest loss: `, `P(00) + P(11) = ${F.toFixed(3).replace('.', ',')} — пока не чистая пара Белла. Больше всего теряется на: `) + (worst === eth ? L('thermal photons. How much attenuation did the cold plates need in the wiring stage?', 'тепловых фотонах. Сколько затухания нужно было холодным плитам на этапе проводки?') : worst === ecz ? L('the CZ gate. What time gave a phase of exactly π?', 'вентиле CZ. При каком времени фаза была ровно π?') : worst === 1 - (1 - er) ** 2 ? L('readout. Which integration time gave the best fidelity?', 'считывании. Какое время интегрирования давало лучшую точность?') : L('the single-qubit gates. How long was your π pulse?', 'однокубитных вентилях. Какой длины был твой π-импульс?'));
    }
  }
}
