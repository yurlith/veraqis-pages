// Stage 4: single-shot readout on the IQ plane. 300 shots prepared in |0⟩ and 300 in |1⟩; the integration time
// shrinks the clouds (noise ∝ 1/√t) but lets |1⟩ shots decay mid-measurement (T1 = 40 µs). Place the threshold.
import { gauss, seeded } from './plot.js';

export function mount(el, o, api) {
  const { h, L } = o;
  const rnd = seeded(12345);
  const lang = o.lang === 'ru' ? 'ru-RU' : 'en-US';
  const N = 300, T1 = 40, S0 = 0.6;
  const shots0 = Array.from({ length: N }, () => [gauss(rnd), gauss(rnd)]);
  const shots1 = Array.from({ length: N }, () => [gauss(rnd), gauss(rnd), -T1 * Math.log(1 - rnd())]);   // + decay time, µs
  const cv = h('canvas', { class: 'w-plot', width: '320', height: '320', 'aria-label': L('IQ plane', 'Плоскость IQ') });
  const ti = h('input', { type: 'range', min: '0.25', max: '8', step: '0.25', value: '0.5', 'aria-label': L('Integration time, µs', 'Время интегрирования, мкс') });
  const th = h('input', { type: 'range', min: '-2', max: '2', step: '0.02', value: '-0.8', 'aria-label': L('Threshold', 'Порог') });
  const tio = h('b', { class: 'w-mono' }), tho = h('b', { class: 'w-mono' });
  const stats = h('div', { class: 'w-ctr' });
  const say = h('p', { class: 'w-small', role: 'status' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: reach a readout fidelity of at least 96%. Choose how long to listen and where to draw the line.', 'Цель: добейся точности считывания не меньше 96%. Выбери, сколько времени измерять и где провести границу.'));
  el.append(h('p', { class: 'w-title' }, L('Readout — 300 shots in |0⟩ (blue) and 300 in |1⟩ (red)', 'Считывание — 300 прогонов в |0⟩ (синие) и 300 в |1⟩ (красные)')),
    h('div', { class: 'w-qrow' }, cv, h('div', { class: 'w-qside' },
      h('label', { class: 'w-sl' }, h('span', {}, L('Integration time', 'Время интегрирования')), ti, tio),
      h('label', { class: 'w-sl' }, h('span', {}, L('Threshold (dashed line)', 'Порог (пунктир)')), th, tho), stats, say)), goal);
  [ti, th].forEach((x) => x.addEventListener('input', draw));
  if (api.isSolved()) { ti.value = '2'; th.value = '0.1'; }
  draw();

  function points(t) {
    const s = S0 / Math.sqrt(t);
    const p0 = shots0.map(([a, b]) => [-1 + s * a, s * b]);
    const p1 = shots1.map(([a, b, u]) => { const frac = Math.min(1, u / t); return [-1 + 2 * frac + s * a, s * b, u < t]; });
    return { p0, p1 };
  }
  function draw() {
    const t = Number(ti.value), x = Number(th.value);
    tio.textContent = `${t.toLocaleString(lang)} ${L('µs', 'мкс')}`; tho.textContent = x.toLocaleString(lang, { minimumFractionDigits: 2 });
    const { p0, p1 } = points(t);
    const ctx = cv.getContext('2d'), W = 320, H = 320, sc = 70, X = (v) => W / 2 + v * sc, Y = (v) => H / 2 - v * sc;
    ctx.fillStyle = '#0f0b26'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#2a2152'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
    ctx.fillStyle = 'rgba(96,165,250,.55)'; for (const [a, b] of p0) { ctx.beginPath(); ctx.arc(X(a), Y(b), 2.1, 0, 7); ctx.fill(); }
    for (const [a, b, dec] of p1) { ctx.fillStyle = dec ? 'rgba(251,191,36,.8)' : 'rgba(244,63,94,.55)'; ctx.beginPath(); ctx.arc(X(a), Y(b), 2.1, 0, 7); ctx.fill(); }
    ctx.strokeStyle = '#f9a8d4'; ctx.setLineDash([6, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(x), 0); ctx.lineTo(X(x), H); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = '12px ui-monospace,monospace'; ctx.fillStyle = '#a39cc0'; ctx.fillText('I', W - 14, H / 2 - 6); ctx.fillText('Q', W / 2 + 6, 14);
    ctx.fillStyle = '#93c5fd'; ctx.fillText(L('“0”', '«0»'), X(x) - 34, 20); ctx.fillStyle = '#fda4af'; ctx.fillText(L('“1”', '«1»'), X(x) + 10, 20);
    const e10 = p0.filter(([a]) => a > x).length / N, e01 = p1.filter(([a]) => a < x).length / N, decayed = p1.filter((p) => p[2]).length / N;
    const F = 1 - (e10 + e01) / 2;
    stats.textContent = '';
    const c = (label, v, bad) => stats.append(h('span', { class: 'w-c' + (bad ? ' bad' : '') }, h('b', {}, v), ' ', label));
    c('P(1|0)', (e10 * 100).toFixed(1) + '%', e10 > 0.04); c('P(0|1)', (e01 * 100).toFixed(1) + '%', e01 > 0.04);
    c(L('decayed during readout (yellow)', 'распались во время считывания (жёлтые)'), (decayed * 100).toFixed(1) + '%', decayed > 0.08);
    c(L('fidelity F', 'точность F'), (F * 100).toFixed(1) + '%', F < 0.96);
    say.textContent = t < 1 ? L('The clouds overlap: too little time to average out the noise.', 'Облака перекрываются: измерение слишком короткое, шум не успел усредниться.')
      : decayed > 0.1 ? L('So many yellow dots: during this long measurement plenty of |1⟩ shots decayed into |0⟩.', 'Слишком много жёлтых точек: за такое долгое измерение многие кубиты успели распасться из |1⟩ в |0⟩.') : '';
    if (F >= 0.96) {
      goal.classList.add('ok'); goal.textContent = L(`Readout fidelity ${(F * 100).toFixed(1)}% with ${t} µs of listening. Every shot now reads as a 0 or a 1.`, `Точность считывания ${(F * 100).toFixed(1)}% при ${t} мкс измерения. Теперь каждый прогон читается как 0 или 1.`);
      if (!api.isSolved()) api.solved();
    } else if (!api.isSolved()) goal.classList.remove('ok');
  }
}
