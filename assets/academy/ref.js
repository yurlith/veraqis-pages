// Calculators for the qc-lab handbook page. Plain DOM, no inline styles or handlers (site CSP).
(() => {
  const root = document.getElementById('ac-ref-calc');
  if (!root) return;
  const ru = root.dataset.lang === 'ru', loc = ru ? 'ru-RU' : 'en-US';
  const L = (en, r) => (ru ? r : en);
  const h = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids); return e; };
  const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const num = (x, d = 3) => {
    if (!Number.isFinite(x)) return '—';
    const a = Math.abs(x);
    if (a !== 0 && (a < 1e-3 || a >= 1e6)) { const e = Math.floor(Math.log10(a)), m = x / 10 ** e; return `${m.toLocaleString(loc, { maximumFractionDigits: 2 })}·10${e < 0 ? '⁻' : ''}${[...String(Math.abs(e))].map((c) => SUP[c]).join('')}`; }
    return x.toLocaleString(loc, { maximumSignificantDigits: d + 1 });
  };
  const si = (w, unit) => { const p = [[1, ''], [1e-3, L('m', 'м')], [1e-6, L('µ', 'мк')], [1e-9, L('n', 'н')], [1e-12, L('p', 'п')], [1e-15, L('f', 'ф')]]; for (const [f, s] of p) if (Math.abs(w) >= f) return `${num(w / f, 2)} ${s}${unit}`; return `${num(w, 2)} ${unit}`; };
  const HK = 0.04799243;                                    // K per GHz
  const nbe = (fGHz, TK) => 1 / Math.expm1((HK * fGHz) / TK);

  function card(title, fields, compute) {
    const inputs = fields.map(([label, val, step]) => h('input', { type: 'number', step: step || 'any', value: String(val), 'aria-label': label }));
    const out = h('div', { class: 'ac-ref-out', role: 'status', 'aria-live': 'polite' });
    const box = h('div', { class: 'ac-ref-card' }, h('h3', {}, title), ...fields.map(([label], i) => h('label', {}, h('span', {}, label), inputs[i])), out);
    const run = () => {
      const v = inputs.map((i) => Number(i.value.replace(',', '.')));
      out.textContent = '';
      if (v.some((x) => !Number.isFinite(x))) { out.append(h('p', {}, L('Enter numbers.', 'Введи числа.'))); return; }
      for (const [k, val] of compute(v)) out.append(h('p', {}, h('span', {}, k + ' '), h('b', {}, val)));
    };
    inputs.forEach((i) => i.addEventListener('input', run)); run();
    root.append(box);
  }

  card(L('Thermal excitation', 'Тепловое возбуждение'), [[L('Frequency f, GHz', 'Частота f, ГГц'), 5], [L('Temperature T, mK', 'Температура T, мК'), 20]], ([f, T]) => {
    const x = (HK * f) / (T / 1000);
    return [['hf/kT =', num(x, 2)], [L('P(1), two levels:', 'P(1), два уровня:'), num(1 / (1 + Math.exp(x)))], [L('thermal photons n:', 'тепловых фотонов n:'), num(nbe(f, T / 1000))]];
  });
  card(L('Transmon', 'Трансмон'), [['E_J, ' + L('GHz', 'ГГц'), 12.5], ['E_C, ' + L('GHz', 'ГГц'), 0.25]], ([ej, ec]) => {
    const f01 = Math.sqrt(8 * ej * ec) - ec;
    return [['f₀₁ ≈', `${num(f01)} ${L('GHz', 'ГГц')}`], ['α ≈', `${num(-ec * 1000)} ${L('MHz', 'МГц')}`], ['f₁₂ ≈', `${num(f01 - ec)} ${L('GHz', 'ГГц')}`], ['E_J/E_C =', num(ej / ec)]];
  });
  card(L('Decibels and dBm', 'Децибелы и дБм'), [[L('Attenuation, dB', 'Затухание, дБ'), 60], [L('Power, dBm', 'Мощность, дБм'), -78]], ([db, dbm]) => {
    const w = 1e-3 * 10 ** (dbm / 10);
    return [[L('passes:', 'проходит:'), num(10 ** (-db / 10))], [L('power:', 'мощность:'), si(w, L('W', 'Вт'))], [L('needed before the line:', 'нужно до линии:'), `${num(dbm + db)} ${L('dBm', 'дБм')} = ${si(w * 10 ** (db / 10), L('W', 'Вт'))}`]];
  });
  card(L('Thermal photons down a line (6 GHz)', 'Тепловые фотоны в линии (6 ГГц)'), [[L('4 K plate, dB', 'Плита 4 K, дБ'), 20], [L('Cold plate, dB', 'Холодная плита, дБ'), 20], [L('Mixing chamber, dB', 'Камера смешения, дБ'), 20]], ([a4, acp, amx]) => {
    let n = nbe(6, 300);
    for (const [db, T] of [[a4, 2.85], [acp, 0.082], [amx, 0.010]]) { const A = 10 ** (-db / 10); n = A * n + (1 - A) * nbe(6, T); }
    const tphi = 2 / (n * 2 * Math.PI * 2e6);
    return [[L('photons at the qubit:', 'фотонов у кубита:'), num(n)], [L('T_φ limit (κ/2π = 2 MHz):', 'предел T_φ (κ/2π = 2 МГц):'), si(tphi, L('s', 'с'))]];
  });
  card(L('Randomized benchmarking', 'Рандомизированный бенчмаркинг'), [[L('Decay p', 'Затухание p'), 0.996], [L('Interleaved p_C', 'Со вставкой p_C'), 0.99]], ([p, pc]) => {
    const r = (1 - p) / 2;
    return [[L('error per Clifford r:', 'ошибка вентиля Клиффорда r:'), `${num(r * 100)}%`], [L('per physical gate (÷ 1.875):', 'на физический вентиль (÷ 1,875):'), `${num((r / 1.875) * 100)}%`], [L('interleaved gate error r_C:', 'ошибка вставленного вентиля r_C:'), `${num(((1 - pc / p) / 2) * 100)}%`]];
  });
  card(L('Surface code', 'Поверхностный код'), [[L('Physical error p, %', 'Физическая ошибка p, %'), 0.47], [L('Threshold p_thr, %', 'Порог p_thr, %'), 1], [L('Distance d (odd)', 'Расстояние d (нечётное)'), 7, '2']], ([p, pt, d]) => {
    const eps = (k) => 0.03 * (p / pt) ** ((k + 1) / 2);
    return [['Λ ≈ p_thr/p =', num(pt / p)], [L('ε_d per cycle:', 'ε_d за цикл:'), `${num(Math.min(1, eps(d)) * 100)}%`], [L('ε for d = 3, 5, 7, 9:', 'ε при d = 3, 5, 7, 9:'), [3, 5, 7, 9].map((k) => `${num(Math.min(1, eps(k)) * 100, 2)}%`).join(' · ')], [L('qubits 2d² − 1:', 'кубитов 2d² − 1:'), num(2 * d * d - 1)]];
  });
  root.append(h('p', { class: 'note' }, L('The surface-code card uses ε_d ≈ 0.03·(p/p_thr)^((d+1)/2), calibrated so that p/p_thr = 0.47 reproduces Willow’s d = 7 result; the line card uses the plate temperatures of the wiring stage.',
    'Карточка поверхностного кода использует ε_d ≈ 0,03·(p/p_thr)^((d+1)/2), откалиброванную так, что при p/p_thr = 0,47 получается результат Willow для d = 7; карточка линии использует температуры плит из этапа про проводку.')));
})();
