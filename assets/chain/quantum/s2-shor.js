// Scene 2: Shor's algorithm on the key of scene 1, one press per step.
import { L, num, upTo, share, plural, h, go, alt, say, pick, animate, stage, rnd } from './ui.js';
import { CURVES } from './curve.js';
import { ShorSim, theory } from './shor.js';
import { picture, paint, ring } from './plane.js';
import { key, setKey } from './key.js';

const flat = (M) => ({ ...picture(new Float64Array(M * M).fill(1), M, 7), spots: [] }); // every pair equally likely

export function mount(el) {
  let sim, step = 0, pics = {}, prob, shot, fade = 1, stop = () => {}, runs = 0;
  const names = [L('Pairs', 'Пары'), L('Point', 'Точка'), L('Waves', 'Волны'), L('Answer', 'Ответ')];
  const steps = h('ol', { class: 'qk-steps' }, names.map((n) => h('li', {}, n)));
  const view = stage(draw), cap = h('figcaption', {});
  const next = go('', advance), many = alt(L('Run it 100 times', 'Запустить 100 раз'), hundred), msg = say('');
  const size = pick(L('Key to attack', 'Какой ключ атаковать'), CURVES.map((c) => [c.id, `${c.bits} ${L('bits', plural(c.bits, 'бит', 'бита', 'бит'))}`]), key.curve.id, (id) => setKey({ curve: id }, 's2'));
  const work = h('div', { class: 'qk-work', hidden: true }), stat = h('div', { class: 'qk-stat', hidden: true });
  el.append(size, h('div', { class: 'qk-two' }, h('figure', { class: 'qk-fig dark' }, view, cap), h('div', { class: 'qk-side' }, steps, h('div', { class: 'qk-row' }, next, many), msg, work, stat)));

  const presses = [L('Start: all pairs at once', 'Старт: все пары сразу'), L('Measure the point', 'Измерить точку'), L('Let the waves interfere', 'Столкнуть волны'), L('Read the counters', 'Прочитать счётчики'), L('Run it again', 'Запустить ещё раз')];
  const axes = (a, b) => L(`Across: counter ${a}, from 0 to ${sim.M - 1}. Up: counter ${b}. The brighter a cell, the more likely it is.`, `По горизонтали счётчик ${a} от 0 до ${sim.M - 1}, по вертикали — ${b}. Чем ярче клетка, тем она вероятнее.`);
  function reset() {
    stop(); runs++; step = 0; pics = {}; shot = null; sim = null; many.disabled = next.disabled = false;
    work.hidden = stat.hidden = true; next.textContent = presses[0];
    const { curve } = key, { q, M } = { q: Math.ceil(Math.log2(curve.r)) + 1, M: 2 ** (Math.ceil(Math.log2(curve.r)) + 1) };
    msg.textContent = L(`Target: your ${curve.bits}-bit public key. The attacker knows the two points, not the number.`, `Цель — твой открытый ключ на ${curve.bits} ${plural(curve.bits, 'бит', 'бита', 'бит')}. Атакующий знает две точки, но не число.`);
    cap.textContent = L(`Two counters of ${q} qubits each: ${num(M)} × ${num(M)} = ${num(M * M)} pairs. A qubit is the quantum version of a bit.`, `Два счётчика по ${q} ${plural(q, 'кубит', 'кубита', 'кубитов')}: ${num(M)} × ${num(M)} = ${num(M * M)} пар. Кубит — квантовый вариант бита.`);
    mark(); view.redraw(); label(L('Empty register, nothing has been calculated yet.', 'Пустой регистр, ничего ещё не посчитано.'));
  }
  const label = (t) => view.setAttribute('aria-label', t);
  const mark = () => [...steps.children].forEach((li, i) => { li.className = i < step ? 'done' : ''; if (i === step - 1) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
  function draw(ctx, W, d) {
    ctx.fillStyle = '#130c30'; ctx.fillRect(0, 0, W, W);
    if (!step) { // an empty field with the scale of the counters
      ctx.strokeStyle = 'rgba(160,140,240,.16)'; ctx.lineWidth = d; for (let i = 1; i < 16; i++) { ctx.beginPath(); ctx.moveTo((i * W) / 16, 0); ctx.lineTo((i * W) / 16, W); ctx.moveTo(0, (i * W) / 16); ctx.lineTo(W, (i * W) / 16); ctx.stroke(); }
      return;
    }
    const now = pics[Math.min(step, 3)], before = pics[Math.min(step, 3) - 1];
    if (fade < 1 && before) paint(ctx, W, before, 1);
    if (now) paint(ctx, W, now, fade);
    if (step === 4 && shot) ring(ctx, W, sim.M, shot, d);
  }
  const show = () => { stop(); fade = 0; stop = animate(700, (k) => { fade = k; view.redraw(); }); };
  let state;
  function advance() {
    if (step === 4) { step = 0; work.hidden = true; shot = null; }
    step++;
    const { curve, d } = key, P = curve.G;
    if (step === 1) {
      sim ??= new ShorSim(curve, curve.mul(d));
      const { M } = sim; pics[1] ??= flat(M);
      msg.textContent = L(`Both counters now hold all ${num(M * M)} pairs (a, b) at the same time, with equal weight. This is called superposition. For each pair the machine also calculates the point a·P + b·Q.`, `Оба счётчика держат все ${num(M * M)} пар (a, b) одновременно и поровну. Это называется суперпозицией. Для каждой пары машина ещё считает точку a·P + b·Q.`);
      cap.textContent = axes('a', 'b'); label(L('Evenly lit square: all pairs equally likely.', 'Ровно освещённый квадрат: все пары равновероятны.'));
    } else if (step === 2) {
      const id = sim.drawPoint(rnd), X = curve.pts[id], n = sim.count[id];
      state = sim.collapse(id); pics[2] = picture(ShorSim.probs(state), sim.M);
      msg.textContent = L(`The point came out as ${X ? `(${X[0]}, ${X[1]})` : 'zero'}. Only the ${num(n)} pairs that lead there remain, on stripes whose slant encodes your secret. But a reading would show one single dot, never the stripes.`, `Выпала точка ${X ? `(${X[0]}, ${X[1]})` : '«ноль»'}. Остались только ${num(n)} ${plural(n, 'пара, которая ведёт', 'пары, которые ведут', 'пар, которые ведут')} в неё. Они лежат на полосах, и в наклоне спрятан секрет. Но измерение покажет одну точку, а не полосы.`);
      label(L(`Slanted stripes: ${n} bright cells with a + secret × b = constant.`, `Наклонные полосы: ${n} ярких клеток, где a + секрет × b постоянно.`));
    } else if (step === 3) {
      sim.qft(state); prob = ShorSim.probs(state); pics[3] = picture(prob, sim.M);
      msg.textContent = L(`Quantum waves add up or cancel out, like ripples on water. This step is called the Fourier transform. About ${num(curve.r)} bright spots remain, and your secret decides where they are.`, `Квантовые волны усиливают или гасят друг друга, как круги на воде. Этот шаг называется преобразованием Фурье. Остались яркие пятна, примерно ${num(curve.r)}, и их места задаёт твой секрет.`);
      cap.textContent = axes('u', 'v'); label(L(`About ${curve.r} bright spots on slanted lines, dark everywhere else.`, `Яркие пятна (примерно ${curve.r}) на наклонных линиях, остальное тёмное.`));
    } else {
      shot = sim.solve(sim.sample(prob, rnd)); solved(shot, P, curve);
      label(L(`The reading gave u = ${shot.u}, v = ${shot.v}, marked with a ring.`, `Измерение дало u = ${shot.u}, v = ${shot.v}, место отмечено кольцом.`));
    }
    next.textContent = presses[step]; mark();
    if (step === 4) { fade = 1; view.redraw(); } else show();
  }
  function solved(x, P, { r }) {
    const M = sim.M, line = (n, v, w, k) => h('li', {}, `${n} = ${v}`, h('span', {}, `${v} · ${r} / ${M} = ${upTo(w, 2)} ≈ `, h('b', {}, String(k))));
    const T = x.d ? sim.curve.mul(x.d) : null;
    work.replaceChildren(h('ul', {}, line('u', x.u, x.su, x.s), line('v', x.v, x.sv, x.t),
      x.d === null ? null : h('li', {}, L('secret', 'секрет'), h('span', {}, `${x.t} ÷ ${x.s} = `, h('b', {}, String(x.d)), ` (${L('modulo', 'по модулю')} ${r})`)),
      T && h('li', { class: x.ok ? 'yes' : 'no' }, L('check', 'проверка'), h('span', {}, `${x.d} · P = (${T[0]}, ${T[1]}) ${x.ok ? L('is the public key ✓', '— это открытый ключ ✓') : L('is not the public key ✗', '— это не открытый ключ ✗')}`))));
    work.hidden = false;
    msg.textContent = x.ok ? L(`One reading, a little school arithmetic, and the secret ${x.d} is out. The toy key is broken.`, `Одно измерение, немного школьной арифметики — и секрет ${x.d} найден. Игрушечный ключ взломан.`)
      : x.d === null ? L('This reading says nothing about the key: u is too close to zero. The attacker runs the machine again.', 'Это измерение ничего не говорит о ключе: u слишком близко к нулю. Атакующий запустит машину ещё раз.')
        : L('This reading fell next to a bright spot, so the check fails. The attacker runs the machine again.', 'Измерение попало рядом с ярким пятном, и проверка не сошлась. Атакующий запустит машину ещё раз.');
  }
  function hundred() {
    const { curve, d } = key, me = ++runs, N = 100;
    sim ??= new ShorSim(curve, curve.mul(d));
    const groups = new Map(); for (let i = 0; i < N; i++) { const id = sim.drawPoint(rnd); groups.set(id, (groups.get(id) || 0) + 1); }
    const list = [...groups], here = sim, exp = theory(curve.r, sim.M, d); let done = 0, hit = 0;
    many.disabled = true;
    const bar = (name, cls) => { const f = h('i', { class: cls }), b = h('b', {}), row = h('div', { class: 'qk-bar' }, h('span', {}, name), h('div', {}, f), b); row.set = (v, t) => { f.style.width = `${v * 100}%`; b.textContent = t; }; return row; };
    const q = bar(L('Quantum run finds the key', 'Квантовый запуск находит ключ'), 'thief'), g = bar(L('One blind guess', 'Одна попытка наугад'), 'plain'), note = h('p', { class: 'qk-note' });
    stat.replaceChildren(q, g, note); stat.hidden = false; g.set(1 / (curve.r - 1), share(1 / (curve.r - 1)));
    const chunk = () => {
      if (me !== runs) return;
      const t0 = performance.now();
      while (list.length && performance.now() - t0 < 24) { const [id, n] = list.pop(); for (const x of here.shots(id, n, rnd)) { done++; if (x.ok) hit++; } }
      q.set(hit / done, L(`${hit} of ${done}`, `${hit} из ${done}`));
      if (list.length) { setTimeout(chunk, 12); return; }
      many.disabled = false;
      note.textContent = L(`Quantum theory expects ${share(exp)} for this key. Misses are readings that fell beside a bright spot.`, `Теория предсказывает для этого ключа ${share(exp)}. Промахи — это измерения рядом с ярким пятном.`);
      msg.textContent = L(`${hit} of 100 complete runs found the key. One or two runs are usually enough.`, `${hit} из 100 полных запусков нашли ключ. Обычно хватает одного-двух.`);
    };
    chunk();
  }
  key.addEventListener('key', (e) => { if (e.detail !== 's2') size.set(key.curve.id); reset(); });
  reset();
}
