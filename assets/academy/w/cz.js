// Stage 6: tune a CZ gate. The |11⟩ amplitude in a two-level model with |20⟩: coupling J/2π = 10 MHz, detuning Δ,
// interaction time t. Goal: conditional phase π and leakage under 1%.
import { plot } from './plot.js';

export function mount(el, o, api) {
  const { h, L } = o;
  const lang = o.lang === 'ru' ? 'ru-RU' : 'en-US';
  const J = 2 * Math.PI * 10e-3;                             // rad/ns  (10 MHz)
  const ts = h('input', { type: 'range', min: '0', max: '120', step: '0.5', value: '30', 'aria-label': L('Interaction time, ns', 'Время взаимодействия, нс') });
  const ds = h('input', { type: 'range', min: '-30', max: '30', step: '0.5', value: '12', 'aria-label': L('Detuning from the |11⟩–|20⟩ resonance, MHz', 'Отстройка от резонанса |11⟩–|20⟩, МГц') });
  const tso = h('b', { class: 'w-mono' }), dso = h('b', { class: 'w-mono' });
  const dial = h('canvas', { class: 'w-plot', width: '220', height: '220', 'aria-label': L('Amplitude of |11⟩ in the complex plane', 'Амплитуда |11⟩ на комплексной плоскости') });
  const cv = h('canvas', { class: 'w-plot wide', width: '560', height: '200' });
  const stats = h('div', { class: 'w-ctr' });
  const say = h('p', { class: 'w-small', role: 'status' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: a CZ gate — |11⟩ comes back with a phase of π (a minus sign) and less than 1% of it left in |20⟩.', 'Цель: вентиль CZ — |11⟩ возвращается с фазой π (знак минус), а в |20⟩ остаётся меньше 1%.'));
  el.append(h('p', { class: 'w-title' }, L('Two-qubit gate — |11⟩ visits |20⟩ and comes back', 'Двухкубитный вентиль — |11⟩ уходит в |20⟩ и возвращается')),
    h('div', { class: 'w-qrow' }, dial, h('div', { class: 'w-qside' },
      h('label', { class: 'w-sl' }, h('span', {}, L('Interaction time t', 'Время взаимодействия t')), ts, tso),
      h('label', { class: 'w-sl' }, h('span', {}, L('Detuning Δ (flux bias)', 'Отстройка Δ (смещение потоком)')), ds, dso), stats, say)), cv, goal);
  [ts, ds].forEach((x) => x.addEventListener('input', draw));
  if (api.isSolved()) { ts.value = '50'; ds.value = '0'; }
  draw();

  function a11(t, dMHz) {                                    // returns [re, im]
    const d = 2 * Math.PI * dMHz * 1e-3, W = Math.sqrt(d * d + 4 * J * J), c = Math.cos(W * t / 2), s = Math.sin(W * t / 2);
    const pr = c, pi = (d / W) * s, er = Math.cos(-d * t / 2), ei = Math.sin(-d * t / 2);
    return [er * pr - ei * pi, er * pi + ei * pr];
  }
  function draw() {
    const t = Number(ts.value), d = Number(ds.value);
    tso.textContent = `${t.toLocaleString(lang)} ${L('ns', 'нс')}`; dso.textContent = `${d.toLocaleString(lang)} ${L('MHz', 'МГц')}`;
    const [re, im] = a11(t, d), pop = re * re + im * im, leak = 1 - pop;
    let ph = Math.atan2(im, re); if (ph < 0) ph += 2 * Math.PI;
    // dial
    const ctx = dial.getContext('2d'), C = 110, R = 88;
    ctx.fillStyle = '#0f0b26'; ctx.fillRect(0, 0, 220, 220);
    ctx.strokeStyle = '#3a2d66'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(C, C, R, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(C - R - 8, C); ctx.lineTo(C + R + 8, C); ctx.moveTo(C, C - R - 8); ctx.lineTo(C, C + R + 8); ctx.stroke();
    ctx.fillStyle = '#f9a8d4'; ctx.beginPath(); ctx.arc(C - R, C, 5, 0, 7); ctx.fill();
    ctx.font = '11px ui-monospace,monospace'; ctx.fillStyle = '#a39cc0'; ctx.fillText('+1', C + R - 4, C - 8); ctx.fillText('−1', C - R - 4, C - 8);
    ctx.strokeStyle = '#7bffd9'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(C, C); ctx.lineTo(C + re * R, C - im * R); ctx.stroke();
    ctx.fillStyle = '#7bffd9'; ctx.beginPath(); ctx.arc(C + re * R, C - im * R, 6, 0, 7); ctx.fill();
    // trace of |11> population over time at this detuning
    const pts = Array.from({ length: 241 }, (_, i) => { const tt = i / 2, [a, b] = a11(tt, d); return [tt, a * a + b * b]; });
    plot(cv, { xmin: 0, xmax: 120, ymin: 0, ymax: 1, xlabel: L('interaction time, ns', 'время взаимодействия, нс'), ylabel: L('in |11⟩', 'в |11⟩'), series: [{ pts, color: '#7c3aed' }], vlines: [{ x: t, color: '#db2777' }] });
    stats.textContent = '';
    const c = (label, v, bad) => stats.append(h('span', { class: 'w-c' + (bad ? ' bad' : '') }, h('b', {}, v), ' ', label));
    const phDeg = (ph * 180) / Math.PI;
    c(L('conditional phase', 'условная фаза'), `${phDeg.toFixed(1)}°`, Math.abs(ph - Math.PI) > 0.05);
    c(L('leakage into |20⟩', 'утечка в |20⟩'), `${(leak * 100).toFixed(1)}%`, leak > 0.01);
    const okPhase = Math.abs(ph - Math.PI) <= 0.05, okLeak = leak < 0.01;
    say.textContent = leak > 0.3 ? L('Much of |11⟩ is still out in |20⟩. Let it finish the round trip.', 'Большая часть |11⟩ всё ещё в |20⟩. Дай ей завершить круг.')
      : okLeak && !okPhase ? (Math.abs(d) > 0.4 ? L('Back home, no leakage — but off resonance the phase is not π. Tune Δ to the crossing and readjust t.', 'Состояние вернулось без утечки, но вне резонанса фаза не равна π. Поставь Δ точно в резонанс и снова подбери t.') : L('Back home, but the phase is not π yet — one full round trip is needed.', 'Состояние вернулось, но фаза ещё не π. Нужен ровно один полный круг.')) : '';
    if (okPhase && okLeak) {
      goal.classList.add('ok'); goal.textContent = L(`CZ tuned: t = ${t} ns at Δ = ${d} MHz, phase ${phDeg.toFixed(1)}°, leakage ${(leak * 100).toFixed(2)}%. With H on either side, this is your CNOT.`, `CZ настроен: t = ${t} нс при Δ = ${d} МГц, фаза ${phDeg.toFixed(1)}°, утечка ${(leak * 100).toFixed(2)}%. Добавь H до и после, и получится CNOT.`);
      if (!api.isSolved()) api.solved();
    } else if (!api.isSolved()) goal.classList.remove('ok');
  }
}
