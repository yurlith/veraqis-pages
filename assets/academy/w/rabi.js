// Stage 3: find the qubit (spectroscopy sweep) and calibrate pulses (Rabi oscillation). The hidden qubit
// frequency is random; detuning from it really does shrink and speed up the Rabi curve.
import { plot, gauss, seeded } from './plot.js';

export function mount(el, o, api) {
  const { h, L } = o;
  const rnd = seeded();
  const lang = o.lang === 'ru' ? 'ru-RU' : 'en-US';
  const fq = 4.92 + Math.round(rnd() * 160) / 1000;         // GHz, hidden
  const OMEGA = 12.5;                                         // Rabi frequency, MHz (period 80 ns)
  let stage = 'spec', fset = null, tpi = null, tpi2 = null, sweep = null;
  const cv = h('canvas', { class: 'w-plot wide', width: '560', height: '240' });
  const fs = h('input', { type: 'range', min: '4800', max: '5200', step: '1', value: '5000', 'aria-label': L('Drive frequency, MHz', 'Частота сигнала, МГц') });
  const fo = h('b', { class: 'w-mono' });
  const ts = h('input', { type: 'range', min: '0', max: '200', step: '1', value: '0', 'aria-label': L('Pulse length, ns', 'Длина импульса, нс') });
  const to = h('b', { class: 'w-mono' });
  const bSweep = h('button', { type: 'button', class: 'btn', onclick: doSweep }, L('Sweep 4.8–5.2 GHz', 'Пройти 4,8–5,2 ГГц'));
  const bLock = h('button', { type: 'button', class: 'btn primary', onclick: lock }, L('Lock the drive here', 'Зафиксировать частоту'));
  const bPi = h('button', { type: 'button', class: 'btn primary', onclick: () => setPulse('pi') }, L('Use as π pulse', 'Это π-импульс'));
  const bPi2 = h('button', { type: 'button', class: 'btn', onclick: () => setPulse('pi2') }, L('Use as π/2 pulse', 'Это π/2-импульс'));
  const rowF = h('label', { class: 'w-sl' }, h('span', {}, L('Drive frequency', 'Частота сигнала')), fs, fo);
  const rowT = h('label', { class: 'w-sl', hidden: true }, h('span', {}, L('Pulse length', 'Длина импульса')), ts, to);
  const nudge = (d) => { fs.value = String(Number(fs.value) + d); draw(); };
  const bar1 = h('div', { class: 'w-row' }, bSweep, h('button', { type: 'button', class: 'btn ghost', onclick: () => nudge(-1), 'aria-label': L('1 MHz lower', 'на 1 МГц ниже') }, '−1'), h('button', { type: 'button', class: 'btn ghost', onclick: () => nudge(1), 'aria-label': L('1 MHz higher', 'на 1 МГц выше') }, '+1'), bLock), bar2 = h('div', { class: 'w-row', hidden: true }, bPi, bPi2);
  const info = h('p', { class: 'w-mono w-small' });
  const say = h('p', { class: 'w-small', role: 'status' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: find the qubit’s frequency to within about a megahertz, then calibrate a π pulse (|0⟩ → |1⟩) and a π/2 pulse (halfway).', 'Цель: найди частоту кубита с точностью около мегагерца, а потом откалибруй π-импульс (|0⟩ → |1⟩) и π/2-импульс (половина пути).'));
  el.append(h('p', { class: 'w-title' }, L('Microwave control — spectroscopy, then Rabi', 'Микроволновое управление — спектроскопия, потом Раби')), cv, rowF, bar1, rowT, bar2, info, say, goal);
  fs.addEventListener('input', draw); ts.addEventListener('input', draw);
  if (api.isSolved()) { stage = 'done'; fset = fq; tpi = 40; tpi2 = 20; }
  draw();

  const mhz = (g) => (g * 1000).toLocaleString(lang, { maximumFractionDigits: 0 });
  function specP(f) { const d = (f - fq) * 1000; return 0.48 / (1 + (d / 4) ** 2); }      // Lorentzian, half-width 4 MHz
  function rabiP(t, detMHz) { const W = Math.hypot(OMEGA, detMHz); return (OMEGA ** 2 / W ** 2) * Math.sin(Math.PI * W * t / 1000) ** 2; }
  function doSweep() {
    sweep = [];
    for (let f = 4800; f <= 5200; f += 2) sweep.push([f, Math.max(0, specP(f / 1000) + 0.012 * gauss(rnd))]);
    say.textContent = L('There it is — a peak. Move the drive to its very top.', 'Вот он — пик. Поставь частоту сигнала точно на вершину.'); draw();
  }
  function lock() {
    if (!sweep) { say.textContent = L('Sweep first — you do not know where the qubit is yet.', 'Сначала пройди по частотам — ты ещё не знаешь, где кубит.'); return; }
    const f = Number(fs.value) / 1000, d = Math.abs(f - fq) * 1000;
    if (d > 1.5) { say.textContent = d < 8 ? L(`Close, but not on top of the peak — about ${d.toFixed(0)} MHz off. Off resonance the qubit never fully flips.`, `Близко, но не на вершине — промах около ${d.toFixed(0)} МГц. Вне резонанса кубит никогда полностью не перевернётся.`) : L('That is not the peak. Look for the highest point of the curve.', 'Это не пик. Ищи самую высокую точку кривой.'); return; }
    fset = f; stage = 'rabi'; rowF.hidden = true; bar1.hidden = true; rowT.hidden = false; bar2.hidden = false;
    say.textContent = L(`Drive locked at ${mhz(f)} MHz. Now sweep the pulse length and watch the qubit swing between |0⟩ and |1⟩.`, `Частота зафиксирована: ${mhz(f)} МГц. Теперь меняй длину импульса и смотри, как кубит качается между |0⟩ и |1⟩.`);
    draw();
  }
  function setPulse(which) {
    const t = Number(ts.value), p = rabiP(t, (fset - fq) * 1000);
    if (which === 'pi') {
      if (p < 0.97) { say.textContent = L(`P₁ = ${p.toFixed(2)} at ${t} ns — a π pulse must take |0⟩ all the way to |1⟩. Find a peak.`, `P₁ = ${p.toFixed(2).replace('.', ',')} при ${t} нс — π-импульс должен довести |0⟩ до |1⟩ целиком. Найди вершину.`); return; }
      tpi = t; say.textContent = t > 60 ? L(`Works, but ${t} ns is a later peak. The first one is shorter — shorter pulses leave less time for errors.`, `Работает, но ${t} нс — это не первая вершина. Возьми первую: чем короче импульс, тем меньше времени на ошибки.`) : L(`π pulse = ${t} ns. That is your X gate.`, `π-импульс = ${t} нс. Это твой вентиль X.`);
    } else {
      if (Math.abs(p - 0.5) > 0.04) { say.textContent = L(`P₁ = ${p.toFixed(2)} — a π/2 pulse should leave the qubit halfway: P₁ = 0.5.`, `P₁ = ${p.toFixed(2).replace('.', ',')} — π/2-импульс должен оставить кубит на полпути: P₁ = 0,5.`); return; }
      if (tpi != null && t >= tpi) { say.textContent = L('Halfway, yes — but on the way back down. Take the point before the first peak.', 'Половина верная, но кубит уже на обратном пути. Возьми точку до первой вершины.'); return; }
      tpi2 = t; say.textContent = L(`π/2 pulse = ${t} ns.`, `π/2-импульс = ${t} нс.`);
    }
    if (tpi != null && tpi2 != null) {
      stage = 'done'; goal.classList.add('ok');
      goal.textContent = L(`Calibrated: drive at ${mhz(fset)} MHz, π = ${tpi} ns, π/2 = ${tpi2} ns. The qubit does what it is told.`, `Откалибровано: частота ${mhz(fset)} МГц, π = ${tpi} нс, π/2 = ${tpi2} нс. Кубит слушается.`);
      if (!api.isSolved()) api.solved();
    }
    draw();
  }
  function draw() {
    fo.textContent = `${Number(fs.value).toLocaleString(lang)} ${L('MHz', 'МГц')}`; to.textContent = `${ts.value} ${L('ns', 'нс')}`;
    if (stage === 'spec') {
      plot(cv, { xmin: 4800, xmax: 5200, ymin: 0, ymax: 0.6, xt: 4, xlabel: L('drive frequency, MHz', 'частота сигнала, МГц'), ylabel: 'P₁', series: sweep ? [{ kind: 'dots', pts: sweep, color: '#7c3aed', r: 2.2 }] : [], vlines: [{ x: Number(fs.value), color: '#db2777', dash: [5, 4] }] });
      info.textContent = sweep ? '' : L('No data yet. Press “Sweep”.', 'Данных пока нет. Нажми «Пройти».');
    } else {
      const det = (fset - fq) * 1000, pts = [];
      for (let t = 0; t <= 200; t += 1) pts.push([t, rabiP(t, det)]);
      const t = Number(ts.value), p = rabiP(t, det);
      plot(cv, { xmin: 0, xmax: 200, ymin: 0, ymax: 1, xlabel: L('pulse length, ns', 'длина импульса, нс'), ylabel: 'P₁', series: [{ pts, color: '#7c3aed' }], vlines: [{ x: t, color: '#db2777', label: `P₁ = ${p.toFixed(2)}` }], hlines: [{ y: 0.5 }] });
      info.textContent = L(`π pulse: ${tpi ?? '—'} ns · π/2 pulse: ${tpi2 ?? '—'} ns`, `π-импульс: ${tpi ?? '—'} нс · π/2-импульс: ${tpi2 ?? '—'} нс`);
    }
  }
}
