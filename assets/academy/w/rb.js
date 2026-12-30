// Stage 9: randomized benchmarking. Random single-qubit Clifford sequences of length m followed by the recovery gate;
// survival P(m) = A·p^m + B with B = 1/2. Error per Clifford r = (1 − p)/2. The true r is hidden; each length is
// measured with 30 random sequences × 50 shots. The learner picks lengths and fits p; A comes from least squares.
import { plot, seeded } from './plot.js';

export function mount(el, o, api) {
  const { h, L } = o;
  const loc = o.lang === 'ru' ? 'ru-RU' : 'en-US';
  const rnd = seeded((Date.now() & 0xffff) + 11);
  const R_TRUE = 0.0008 + 0.0017 * rnd(), P_TRUE = 1 - 2 * R_TRUE, A_TRUE = 0.46 + 0.03 * rnd(), B = 0.5, SHOTS = 30 * 50;
  const LENGTHS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
  const data = new Map();
  const binom = (n, q) => { const mu = n * q, sd = Math.sqrt(n * q * (1 - q)); let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.min(n, Math.max(0, Math.round(mu + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)))); };
  const measure = (m) => { const seqSpread = 1 + 0.02 * (rnd() - 0.5); return binom(SHOTS, Math.min(1, A_TRUE * Math.pow(P_TRUE, m) * seqSpread + B)) / SHOTS; };

  const chips = LENGTHS.map((m) => {
    const b = h('button', { type: 'button', class: 'btn', 'aria-pressed': 'false' }, String(m));
    b.addEventListener('click', () => { if (data.has(m)) data.delete(m); else data.set(m, measure(m)); draw(); });
    return [m, b];
  });
  const ps = h('input', { type: 'range', min: '0.99', max: '1', step: '0.0001', value: '0.999', 'aria-label': L('Decay per Clifford p', 'Затухание на один вентиль Клиффорда p') });
  const po = h('b', { class: 'w-mono' });
  const cv = h('canvas', { class: 'w-plot wide', width: '560', height: '240', 'aria-label': L('Survival probability against sequence length', 'Вероятность вернуться в |0⟩ от длины последовательности') });
  const stats = h('div', { class: 'w-ctr' });
  const say = h('p', { class: 'w-small', role: 'status' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: measure at least four lengths, including one of 100 or more, and fit p so that your error per Clifford is within 20% of the real one. The real value is hidden until you hit it.',
    'Цель: измерь не меньше четырёх длин, среди них хотя бы одну от 100, и подбери p так, чтобы ошибка одного вентиля Клиффорда отличалась от настоящей не больше чем на 20%. Настоящее значение скрыто, пока ты в него не попадёшь.'));
  el.append(h('p', { class: 'w-title' }, L('Randomized benchmarking — one number for gate quality', 'Рандомизированный бенчмаркинг — одно число для качества вентилей')),
    h('p', { class: 'w-small' }, L('Sequence lengths to run (30 random sequences × 50 shots each):', 'Какие длины запустить (по 30 случайных последовательностей × 50 прогонов):')),
    h('div', { class: 'w-togs w-rb-lens' }, ...chips.map(([, b]) => b)),
    cv, h('label', { class: 'w-sl' }, h('span', {}, L('Fitted decay p', 'Подобранное затухание p')), ps, po), stats, say, goal);
  ps.addEventListener('input', draw);
  if (api.isSolved()) { [5, 50, 200, 1000].forEach((m) => data.set(m, measure(m))); ps.value = P_TRUE.toFixed(4); }
  draw();

  function fitA(p) {                                        // least squares for A at fixed p and B
    let sxy = 0, sxx = 0;
    for (const [m, y] of data) { const x = Math.pow(p, m); sxy += x * (y - B); sxx += x * x; }
    return sxx ? sxy / sxx : 0;
  }
  function draw() {
    const p = Number(ps.value), A = fitA(p), r = (1 - p) / 2;
    po.textContent = p.toFixed(4);
    chips.forEach(([m, b]) => { b.classList.toggle('on', data.has(m)); b.setAttribute('aria-pressed', String(data.has(m))); });
    const pts = [...data].sort((a, b) => a[0] - b[0]).map(([m, y]) => [Math.log10(m), y]);
    const curve = Array.from({ length: 121 }, (_, i) => { const lm = (i / 120) * 3; return [lm, A * Math.pow(p, 10 ** lm) + B]; });
    plot(cv, { xmin: 0, xmax: 3, ymin: 0.4, ymax: 1, xt: 3, xfmt: (t) => String(Math.round(10 ** t)), xlabel: L('sequence length m (log scale)', 'длина последовательности m (логарифмическая шкала)'), ylabel: L('back in |0⟩', 'вернулось в |0⟩'),
      series: [...(data.size ? [{ pts: curve, color: '#7c3aed' }] : []), { pts, kind: 'dots', color: '#db2777', r: 4 }], hlines: [{ y: B }] });
    const n = data.size, longest = n ? Math.max(...data.keys()) : 0;
    let rms = 0; for (const [m, y] of data) rms += (y - (A * Math.pow(p, m) + B)) ** 2; rms = n ? Math.sqrt(rms / n) : 0;
    stats.textContent = '';
    const c = (label, v, bad) => stats.append(h('span', { class: 'w-c' + (bad ? ' bad' : '') }, h('b', {}, v), ' ', label));
    c(L('lengths measured', 'длин измерено'), String(n), n < 4);
    c(L('error per Clifford r = (1 − p)/2', 'ошибка вентиля Клиффорда r = (1 − p)/2'), `${(r * 100).toLocaleString(loc, { minimumFractionDigits: 3, maximumFractionDigits: 3 })}%`);
    c(L('fit residual (rms)', 'отклонение кривой от точек (ср. кв.)'), n ? rms.toLocaleString(loc, { maximumFractionDigits: 3, minimumFractionDigits: 3 }) : '—', n > 1 && rms > 0.03);
    c('A', n ? A.toLocaleString(loc, { maximumFractionDigits: 2, minimumFractionDigits: 2 }) : '—');
    const enough = n >= 4 && longest >= 100, close = Math.abs(r - R_TRUE) <= 0.2 * R_TRUE;
    say.textContent = n === 0 ? L('Pick a few lengths to run.', 'Выбери несколько длин для запуска.')
      : longest < 100 ? L('Short sequences all look almost perfect — errors need many gates to pile up. Run longer ones.', 'Короткие последовательности почти идеальны: ошибки ещё не успели накопиться. Запусти длинные.')
        : n < 4 ? L('Add more lengths: a curve needs points along the whole decay.', 'Добавь длин: кривой нужны точки по всему спаду.')
          : rms > 0.02 ? L('The curve misses the points. Move p until the residual is as small as it gets.', 'Кривая проходит мимо точек. Двигай p, пока отклонение не станет минимальным.') : '';
    if (enough && close) {
      goal.classList.add('ok');
      goal.textContent = L(`Benchmarked: your r = ${(r * 100).toFixed(3)}% per Clifford, the hidden value was ${(R_TRUE * 100).toFixed(3)}%. That is about ${(R_TRUE / 1.875 * 100).toFixed(3)}% per physical gate.`,
        `Измерено: твоя r = ${(r * 100).toLocaleString(loc, { maximumFractionDigits: 3 })}% на вентиль Клиффорда, скрытое значение было ${(R_TRUE * 100).toLocaleString(loc, { maximumFractionDigits: 3 })}%. Это около ${(R_TRUE / 1.875 * 100).toLocaleString(loc, { maximumFractionDigits: 3 })}% на физический вентиль.`);
      if (!api.isSolved()) api.solved();
    } else if (!api.isSolved()) goal.classList.remove('ok');
  }
}
