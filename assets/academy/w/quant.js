// Quantization: fewer bits per sample → a coarser staircase and a bigger error.
export function mount(el, o, api) {
  const { h, L } = o;
  const bits = h('input', { type: 'range', class: 'w-range', min: '1', max: '10', value: '2', 'aria-label': L('Bits per sample', 'Битов на отсчёт') });
  const rate = h('input', { type: 'range', class: 'w-range', min: '8', max: '96', value: '48', 'aria-label': L('Samples', 'Отсчётов') });
  const cv = h('canvas', { class: 'w-canvas', width: '720', height: '300', role: 'img', 'aria-label': L('A signal and its quantized copy', 'Сигнал и его квантованная копия') });
  const info = h('p', { class: 'w-mono' });
  const goal = h('p', { class: 'w-goal' }, L(`Goal: find the smallest number of bits that keeps every sample within ${o.tol * 100}% of full scale.`, `Цель: найди наименьшее число битов, при котором каждый отсчёт отличается не больше чем на ${o.tol * 100}% от полной шкалы.`));
  el.append(h('p', { class: 'w-title' }, L('Sampling and quantization', 'Дискретизация и квантование')),
    h('label', { class: 'w-row' }, L('bits per sample ', 'битов на отсчёт '), bits), h('label', { class: 'w-row' }, L('samples ', 'отсчётов '), rate), cv, info, goal);
  const f = (t) => 0.6 * Math.sin(2 * Math.PI * t) + 0.3 * Math.sin(2 * Math.PI * 3.1 * t + 0.7);   // stays inside ±1
  function draw() {
    const b = Number(bits.value), N = Number(rate.value), levels = 2 ** b, step = 2 / levels;
    const qz = (v) => Math.max(-1 + step / 2, Math.min(1 - step / 2, Math.round((v + 1) / step - 0.5) * step + step / 2 - 1));
    const g = cv.getContext('2d'); const W = 720, H = 300, Y = (v) => H / 2 - v * (H / 2 - 12);
    g.fillStyle = '#110b24'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,.06)'; for (let k = 0; k <= levels && levels <= 64; k++) { const y = Y(-1 + k * step); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.strokeStyle = '#6c5ba7'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= W; x++) { const y = Y(f(x / W)); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    let maxErr = 0, se = 0, ss = 0;
    g.strokeStyle = '#ffd166'; g.lineWidth = 2.5; g.beginPath();
    for (let i = 0; i < N; i++) {
      const t = i / N, v = f(t), q = qz(v), x0 = (i / N) * W, x1 = ((i + 1) / N) * W;
      maxErr = Math.max(maxErr, Math.abs(v - q)); se += (v - q) ** 2; ss += v * v;
      i ? g.lineTo(x0, Y(q)) : g.moveTo(x0, Y(q)); g.lineTo(x1, Y(q));
      g.fillStyle = '#ef476f'; g.fillRect(x0 - 2, Y(v) - 2, 4, 4);
    }
    g.stroke();
    const snr = 10 * Math.log10(ss / Math.max(se, 1e-12));
    const errPct = (maxErr / 2) * 100;
    info.textContent = L(`${levels} levels · max error ${errPct.toFixed(2)}% of full scale · SNR ≈ ${snr.toFixed(1)} dB · ${b * N} bits for this wave`,
      `${levels} уровней · макс. ошибка ${errPct.toFixed(2)}% шкалы · SNR ≈ ${snr.toFixed(1)} дБ · ${b * N} битов на эту волну`);
    const need = Math.ceil(Math.log2(1 / (2 * o.tol)));     // max error = step/2 = 1/2^b of the ±1 range → (1/2^b)/2 of full scale
    if (b === need && maxErr / 2 <= o.tol && !api.isSolved()) { goal.classList.add('ok'); goal.textContent = L(`${b} bits: the error stays under ${o.tol * 100}%, and ${b - 1} would not.`, `${b} бит: ошибка меньше ${o.tol * 100}%, а при ${b - 1} уже нет.`); api.solved(); }
  }
  bits.addEventListener('input', draw); rate.addEventListener('input', draw);
  draw();
}
