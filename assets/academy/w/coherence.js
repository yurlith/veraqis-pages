// Stage 5: measure T1 (π pulse, wait, measure) and T2 (Ramsey: π/2, wait, π/2). Noisy data from hidden values;
// fit each by eye with a slider and check it.
import { plot, gauss, seeded } from './plot.js';

export function mount(el, o, api) {
  const { h, L } = o;
  const rnd = seeded();
  const T1 = Math.round(60 + rnd() * 80), T2 = Math.round(T1 * (0.5 + rnd() * 0.7)), DET = 0.04;  // µs, µs, MHz
  const shots = 200, binom = (p) => Math.min(1, Math.max(0, p + Math.sqrt(p * (1 - p) / shots) * gauss(rnd)));
  const d1 = Array.from({ length: 26 }, (_, i) => { const t = i * 12; return [t, binom(Math.exp(-t / T1))]; });
  const d2 = Array.from({ length: 61 }, (_, i) => { const t = i * 4; return [t, binom(0.5 + 0.5 * Math.exp(-t / T2) * Math.cos(2 * Math.PI * DET * t))]; });
  let stage = 't1', fit1 = null, fit2 = null;
  const cv = h('canvas', { class: 'w-plot wide', width: '560', height: '240' });
  const sl = h('input', { type: 'range', min: '20', max: '250', step: '1', value: '40', 'aria-label': L('Fitted time constant, µs', 'Подобранная постоянная времени, мкс') });
  const so = h('b', { class: 'w-mono' });
  const rms = h('span', { class: 'w-c' });
  const bCheck = h('button', { type: 'button', class: 'btn primary', onclick: check }, L('Check my fit', 'Проверить подбор'));
  const title = h('p', { class: 'w-title' });
  const lab = h('span', {});
  const info = h('p', { class: 'w-mono w-small' });
  const say = h('p', { class: 'w-small', role: 'status' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: fit the curve to the data — first T1, then T2. A close fit (within 10% for T1, 15% for T2) passes.', 'Цель: подгони кривую под данные — сначала T1, потом T2. Подбор засчитывается, если ошибка не больше 10% для T1 и 15% для T2.'));
  el.append(title, cv, h('label', { class: 'w-sl' }, lab, sl, so), h('div', { class: 'w-row' }, bCheck, rms), info, say, goal);
  sl.addEventListener('input', draw);
  if (api.isSolved()) { stage = 'done'; fit1 = T1; fit2 = T2; }
  draw();

  function model(t, v) { return stage === 't1' ? Math.exp(-t / v) : 0.5 + 0.5 * Math.exp(-t / v) * Math.cos(2 * Math.PI * DET * t); }
  function err(v) { const d = stage === 't1' ? d1 : d2; return Math.sqrt(d.reduce((s, [t, y]) => s + (y - model(t, v)) ** 2, 0) / d.length); }
  function check() {
    const v = Number(sl.value);
    if (stage === 't1') {
      if (Math.abs(v - T1) / T1 > 0.1) { say.textContent = v < T1 ? L('The curve falls too fast — the qubit lives longer than that.', 'Кривая падает слишком быстро — кубит живёт дольше.') : L('The curve falls too slowly — the qubit decays faster than that.', 'Кривая падает слишком медленно — кубит распадается быстрее.'); return; }
      fit1 = v; stage = 't2'; sl.value = '40';
      say.textContent = L(`T1 ≈ ${v} µs (the lab’s long fit says ${T1} µs). Now the Ramsey experiment: π/2, wait, π/2. The oscillation comes from a small detuning; fit how fast it fades.`, `T1 ≈ ${v} мкс (точная подгонка лаборатории даёт ${T1} мкс). Теперь эксперимент Рамзи: π/2, ожидание, π/2. Колебания возникают из-за небольшой отстройки; подбери, как быстро они затухают.`);
    } else if (stage === 't2') {
      if (Math.abs(v - T2) / T2 > 0.15) { say.textContent = v < T2 ? L('The wiggles in the data last longer than your curve.', 'Колебания в данных живут дольше, чем на твоей кривой.') : L('Your curve keeps wiggling after the data has gone flat.', 'Твоя кривая всё ещё колеблется, а данные уже выровнялись.'); return; }
      fit2 = v; stage = 'done';
      goal.classList.add('ok'); goal.textContent = L(`Measured: T1 ≈ ${fit1} µs, T2 ≈ ${fit2} µs. With 50 ns gates that is room for about ${Math.round(Math.min(fit1, fit2) * 1000 / 50).toLocaleString()} operations.`, `Измерено: T1 ≈ ${fit1} мкс, T2 ≈ ${fit2} мкс. При вентилях по 50 нс за это время успеет пройти примерно ${Math.round(Math.min(fit1, fit2) * 1000 / 50).toLocaleString('ru-RU')} операций.`);
      if (!api.isSolved()) api.solved();
    }
    draw();
  }
  function draw() {
    const v = Number(sl.value); so.textContent = `${v} ${L('µs', 'мкс')}`;
    const isT1 = stage === 't1', d = isT1 ? d1 : d2;
    title.textContent = isT1 ? L('T1 — π pulse, wait τ, measure', 'T1 — π-импульс, ожидание τ, измерение') : L('T2 (Ramsey) — π/2, wait τ, π/2, measure', 'T2 (Рамзи) — π/2, ожидание τ, π/2, измерение');
    lab.textContent = isT1 ? L('Your T1', 'Твой T1') : L('Your T2', 'Твой T2');
    if (stage === 'done') { plot(cv, { xmin: 0, xmax: 240, ymin: 0, ymax: 1, xlabel: L('wait τ, µs', 'ожидание τ, мкс'), ylabel: 'P₁', series: [{ kind: 'dots', pts: d2, color: '#7c3aed' }, { pts: Array.from({ length: 241 }, (_, t) => [t, 0.5 + 0.5 * Math.exp(-t / fit2) * Math.cos(2 * Math.PI * DET * t)]), color: '#db2777' }] }); sl.disabled = true; bCheck.disabled = true; info.textContent = `T1 = ${fit1} µs · T2 = ${fit2} µs`; return; }
    const xmax = isT1 ? 300 : 240;
    plot(cv, { xmin: 0, xmax, ymin: 0, ymax: 1, xlabel: L('wait τ, µs', 'ожидание τ, мкс'), ylabel: 'P₁', series: [{ kind: 'dots', pts: d, color: '#7c3aed' }, { pts: Array.from({ length: xmax + 1 }, (_, t) => [t, model(t, v)]), color: '#db2777' }], hlines: isT1 ? [{ y: Math.exp(-1) }] : [{ y: 0.5 }] });
    rms.textContent = L(`mismatch: ${(err(v) * 100).toFixed(1)}`, `расхождение: ${(err(v) * 100).toFixed(1)}`);
    info.textContent = isT1 ? L('Dashed line: 1/e ≈ 0.37. Where the data crosses it, τ ≈ T1.', 'Пунктир: 1/e ≈ 0,37. Где данные его пересекают, там τ ≈ T1.') : L('The envelope of the wiggles shrinks as e^(−τ/T2).', 'Огибающая колебаний сжимается как e^(−τ/T2).');
  }
}
