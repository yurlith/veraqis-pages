// Stage 5: fast pulses and leakage. A three-level transmon (α/2π = −250 MHz) driven by a sin² π pulse with an
// optional DRAG quadrature Ω_y = −β·dΩ_x/dt / α (Motzoi et al. 2009) and a drive-frequency correction.
// Schrödinger equation in the drive frame, RK4 with 600 steps. Goal: an X gate in ≤ 10 ns with error < 10⁻³ and leakage < 10⁻⁴.
import { plot } from './plot.js';

export function sim(T, beta, dMHz, steps = 600) {
  const A = (-2 * Math.PI * 250) / 1000, D = (2 * Math.PI * dMHz) / 1000, R2 = Math.SQRT2;
  const env = (t) => { const w = (2 * Math.PI) / T; return [(Math.PI / T) * (1 - Math.cos(w * t)), (-beta * (Math.PI / T) * w * Math.sin(w * t)) / A]; };
  // state as [re0, im0, re1, im1, re2, im2]
  const f = (t, s) => {
    const [ox, oy] = env(t), hr = ox / 2, hi = -oy / 2;              // H01 = (Ωx − iΩy)/2 = hr + i·hi
    const c0r = s[0], c0i = s[1], c1r = s[2], c1i = s[3], c2r = s[4], c2i = s[5];
    // (H c)_k, H = [[0, h, 0], [h*, D, √2 h], [0, √2 h*, 2D + A]]
    const m0r = hr * c1r - hi * c1i, m0i = hr * c1i + hi * c1r;
    const m1r = hr * c0r + hi * c0i + D * c1r + R2 * (hr * c2r - hi * c2i), m1i = hr * c0i - hi * c0r + D * c1i + R2 * (hr * c2i + hi * c2r);
    const m2r = R2 * (hr * c1r + hi * c1i) + (2 * D + A) * c2r, m2i = R2 * (hr * c1i - hi * c1r) + (2 * D + A) * c2i;
    return [m0i, -m0r, m1i, -m1r, m2i, -m2r];                       // dc/dt = −i H c
  };
  let s = [1, 0, 0, 0, 0, 0];
  const dt = T / steps;
  for (let j = 0; j < steps; j++) {
    const t = j * dt, k1 = f(t, s), k2 = f(t + dt / 2, s.map((v, i) => v + (dt / 2) * k1[i])), k3 = f(t + dt / 2, s.map((v, i) => v + (dt / 2) * k2[i])), k4 = f(t + dt, s.map((v, i) => v + dt * k3[i]));
    s = s.map((v, i) => v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
  }
  return { p0: s[0] ** 2 + s[1] ** 2, p1: s[2] ** 2 + s[3] ** 2, p2: s[4] ** 2 + s[5] ** 2, env };
}

export function mount(el, o, api) {
  const { h, L } = o;
  const loc = o.lang === 'ru' ? 'ru-RU' : 'en-US';
  const mk = (min, max, step, value, label) => h('input', { type: 'range', min, max, step, value, 'aria-label': label });
  const ts = mk('4', '30', '1', '20', L('Gate time, ns', 'Длительность вентиля, нс'));
  const bs = mk('-0.5', '2', '0.05', '0', L('DRAG coefficient β', 'Коэффициент DRAG β'));
  const ds = mk('-15', '15', '0.25', '0', L('Drive frequency correction, MHz', 'Поправка частоты, МГц'));
  const to = h('b', { class: 'w-mono' }), bo = h('b', { class: 'w-mono' }), dso = h('b', { class: 'w-mono' });
  const cvEnv = h('canvas', { class: 'w-plot', width: '360', height: '200', 'aria-label': L('Pulse envelopes I and Q', 'Огибающие импульса I и Q') });
  const cvSp = h('canvas', { class: 'w-plot', width: '360', height: '200', 'aria-label': L('Pulse spectrum', 'Спектр импульса') });
  const bars = h('div', { class: 'w-levels' });
  const stats = h('div', { class: 'w-ctr' });
  const say = h('p', { class: 'w-small', role: 'status' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: an X gate in 10 ns or less with population error below 10⁻³ and leakage into |2⟩ below 10⁻⁴.', 'Цель: вентиль X за 10 нс или быстрее с ошибкой населённости меньше 10⁻³ и утечкой в |2⟩ меньше 10⁻⁴.'));
  el.append(h('p', { class: 'w-title' }, L('A fast X gate on a transmon with three levels', 'Быстрый вентиль X на трансмоне с тремя уровнями')),
    h('label', { class: 'w-sl' }, h('span', {}, L('Gate time', 'Длительность вентиля')), ts, to),
    h('label', { class: 'w-sl' }, h('span', {}, L('DRAG coefficient β', 'Коэффициент DRAG β')), bs, bo),
    h('label', { class: 'w-sl' }, h('span', {}, L('Frequency correction', 'Поправка частоты')), ds, dso),
    h('div', { class: 'w-qrow' }, cvEnv, cvSp), bars, stats, say, goal);
  [ts, bs, ds].forEach((x) => x.addEventListener('input', draw));
  if (api.isSolved()) { ts.value = '10'; bs.value = '0.8'; ds.value = '8.5'; }
  draw();

  function sci(x) {
    if (x >= 1e-3) return `${(x * 100).toLocaleString(loc, { maximumFractionDigits: x >= 0.01 ? 1 : 2 })}%`;
    if (x < 1e-12) return '0';
    const e = Math.floor(Math.log10(x)), m = x / 10 ** e;
    return `${m.toLocaleString(loc, { maximumFractionDigits: 1, minimumFractionDigits: 1 })}·10⁻${[...String(-e)].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join('')}`;
  }
  function draw() {
    const T = Number(ts.value), beta = Number(bs.value), d = Number(ds.value);
    to.textContent = `${T} ${L('ns', 'нс')}`; bo.textContent = beta.toLocaleString(loc, { minimumFractionDigits: 2 }); dso.textContent = `${d.toLocaleString(loc)} ${L('MHz', 'МГц')}`;
    const r = sim(T, beta, d), err = Math.max(0, 1 - r.p1), leak = r.p2;
    const N = 120, toMHz = 1000 / (2 * Math.PI);
    const ix = [], qy = [];
    for (let k = 0; k <= N; k++) { const t = (k / N) * T, [x, y] = r.env(t); ix.push([t, x * toMHz]); qy.push([t, y * toMHz]); }
    const peak = (2 * Math.PI / T) * toMHz * 1.05;
    plot(cvEnv, { xmin: 0, xmax: T, ymin: -peak / 2, ymax: peak, xlabel: L('time, ns', 'время, нс'), ylabel: L('drive, MHz', 'сила, МГц'), series: [{ pts: ix, color: '#7c3aed' }, { pts: qy, color: '#db2777' }] });
    // spectrum of Ωx + iΩy: the DRAG term carves a notch; at β = 1 it sits on the 1→2 transition (α = −250 MHz)
    const sp = [];
    let mx = 0;
    const M = 200, dt = T / M;
    for (let fM = -400; fM <= 400; fM += 5) {
      let re = 0, im = 0;
      for (let k = 0; k < M; k++) { const t = (k + 0.5) * dt, [x, y] = r.env(t), ph = (2 * Math.PI * fM * t) / 1000; re += (x * Math.cos(ph) - y * Math.sin(ph)) * dt; im += (x * Math.sin(ph) + y * Math.cos(ph)) * dt; }
      const a = Math.hypot(re, im); mx = Math.max(mx, a); sp.push([fM, a]);
    }
    plot(cvSp, { xmin: -400, xmax: 400, ymin: -60, ymax: 0, xt: 4, xlabel: L('offset from the drive, MHz', 'отстройка от частоты импульса, МГц'), ylabel: L('spectrum, dB', 'спектр, дБ'),
      series: [{ pts: sp.map(([f, a]) => [f, Math.max(-60, 20 * Math.log10(a / mx + 1e-9))]), color: '#7c3aed' }],
      vlines: [{ x: 0, color: '#16a34a', label: '0→1' }, { x: -250, color: '#db2777', label: '1→2' }] });
    bars.textContent = '';
    [['|0⟩', r.p0], ['|1⟩', r.p1], ['|2⟩', r.p2]].forEach(([k, p]) => {
      const fill = h('span'); fill.style.width = `${Math.max(p > 0 ? 0.5 : 0, p * 100)}%`;
      bars.append(h('div', { class: 'w-lv' }, h('b', {}, k), h('span', { class: 'w-meter' }, fill), h('span', { class: 'w-mono' }, sci(p))));
    });
    stats.textContent = '';
    const c = (label, v, bad) => stats.append(h('span', { class: 'w-c' + (bad ? ' bad' : '') }, h('b', {}, v), ' ', label));
    c(L('population error 1 − P(1)', 'ошибка населённости 1 − P(1)'), sci(err), err >= 1e-3);
    c(L('leakage P(2)', 'утечка P(2)'), sci(leak), leak >= 1e-4);
    c(L('peak drive', 'пик силы'), `${(2 * Math.PI / T * toMHz).toLocaleString(loc, { maximumFractionDigits: 0 })} ${L('MHz', 'МГц')}`);
    const fast = T <= 10, okE = err < 1e-3, okL = leak < 1e-4;
    say.textContent = !fast ? (okE && okL ? L('Clean, but slow. Every nanosecond of a gate is a nanosecond of decoherence — go faster.', 'Утечки нет, но вентиль слишком длинный: кубит за это время теряет когерентность. Сделай его короче.') : '')
      : !okL ? L('A short pulse has a wide spectrum, and part of it hits the 1→2 transition. Turn up β to carve a notch there.', 'У короткого импульса широкий спектр, и его часть попадает на переход 1→2. Подними β, чтобы вырезать там провал.')
        : !okE ? L('Leakage is down, but |1⟩ is not reached: the drive shifts the qubit frequency while it acts. Correct the frequency.', 'Утечки больше нет, но кубит не доходит до |1⟩: импульс сам сдвигает его частоту. Поправь частоту.') : '';
    if (fast && okE && okL) {
      goal.classList.add('ok');
      goal.textContent = L(`Fast X: ${T} ns, β = ${beta}, correction ${d} MHz — error ${sci(err)}, leakage ${sci(leak)}. Without DRAG this pulse would leak ${sci(sim(T, 0, 0).p2)}.`,
        `Быстрый X: ${T} нс, β = ${beta.toLocaleString(loc)}, поправка ${d.toLocaleString(loc)} МГц — ошибка ${sci(err)}, утечка ${sci(leak)}. Без DRAG утечка была бы ${sci(sim(T, 0, 0).p2)}.`);
      if (!api.isSolved()) api.solved();
    } else if (!api.isSolved()) goal.classList.remove('ok');
  }
}
