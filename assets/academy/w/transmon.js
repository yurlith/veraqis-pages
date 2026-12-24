// Stage 1: design a transmon. Two sliders, EJ and EC; the energy ladder, f01, the anharmonicity and the
// sensitivity to charge noise update live. Hit all three design targets to finish.
export function mount(el, o, api) {
  const { h, L } = o;
  const lang = o.lang === 'ru' ? 'ru-RU' : 'en-US';
  const n = (v, d = 2) => v.toLocaleString(lang, { minimumFractionDigits: d, maximumFractionDigits: d });
  const slider = (min, max, step, val, label) => {
    const inp = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(val), 'aria-label': label });
    const out = h('b', { class: 'w-mono' });
    return { inp, out, row: h('label', { class: 'w-sl' }, h('span', {}, label), inp, out) };
  };
  const ej = slider(5, 40, 0.25, 20, L('Josephson energy E_J (junction), GHz', 'Джозефсоновская энергия E_J (переход), ГГц'));
  const ec = slider(0.1, 0.6, 0.01, 0.15, L('Charging energy E_C (capacitor), GHz', 'Зарядовая энергия E_C (конденсатор), ГГц'));
  const cv = h('canvas', { class: 'w-plot', width: '300', height: '260', 'aria-label': L('Energy ladder', 'Лестница уровней') });
  const checks = h('ul', { class: 'w-checks' });
  const noise = h('div', { class: 'w-meter' }, h('span', {}));
  const say = h('p', { class: 'w-small', role: 'status' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: design a qubit with f₀₁ between 4.8 and 5.2 GHz, anharmonicity between −200 and −300 MHz, and E_J/E_C of at least 50.', 'Цель: спроектируй кубит с f₀₁ от 4,8 до 5,2 ГГц, ангармонизмом от −200 до −300 МГц и E_J/E_C не меньше 50.'));
  el.append(h('p', { class: 'w-title' }, L('Chip design — one transmon', 'Проект чипа — один трансмон')),
    h('div', { class: 'w-qrow' }, cv, h('div', { class: 'w-qside' }, ej.row, ec.row, checks, h('p', { class: 'w-small' }, L('Sensitivity to stray charges (charge noise):', 'Чувствительность к случайным зарядам (зарядовый шум):')), noise, say)), goal);
  [ej, ec].forEach((s) => s.inp.addEventListener('input', draw));
  if (api.isSolved()) { ej.inp.value = '13.75'; ec.inp.value = '0.25'; }
  draw();

  function draw() {
    const EJ = Number(ej.inp.value), EC = Number(ec.inp.value);
    ej.out.textContent = n(EJ); ec.out.textContent = n(EC);
    const w = Math.sqrt(8 * EJ * EC);
    const E = [0, 1, 2, 3].map((k) => w * (k + 0.5) - (EC / 12) * (6 * k * k + 6 * k + 3));
    const f01 = E[1] - E[0], f12 = E[2] - E[1], alpha = f12 - f01, ratio = EJ / EC;
    const sens = Math.min(1, Math.exp(-Math.sqrt(8 * ratio)) / Math.exp(-Math.sqrt(8 * 5)));
    // ladder
    const ctx = cv.getContext('2d'); ctx.clearRect(0, 0, 300, 260); ctx.fillStyle = '#120d28'; ctx.fillRect(0, 0, 300, 260);
    const y = (e) => 240 - ((e - E[0]) / (E[3] - E[0])) * 200;
    ctx.font = '12px ui-monospace,monospace';
    E.forEach((e, k) => { ctx.strokeStyle = k < 2 ? '#7bffd9' : '#6b5b9a'; ctx.lineWidth = k < 2 ? 3 : 2; ctx.beginPath(); ctx.moveTo(60, y(e)); ctx.lineTo(200, y(e)); ctx.stroke(); ctx.fillStyle = '#e8e2ff'; ctx.fillText(`|${k}⟩`, 26, y(e) + 4); });
    const arrow = (a, b, x, col, txt) => { ctx.strokeStyle = ctx.fillStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y(a) - 3); ctx.lineTo(x, y(b) + 6); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - 5, y(b) + 9); ctx.lineTo(x, y(b) + 1); ctx.lineTo(x + 5, y(b) + 9); ctx.fill(); ctx.fillText(txt, x + 8, (y(a) + y(b)) / 2 + 4); };
    arrow(E[0], E[1], 110, '#7bffd9', `f₀₁ ${n(f01)}`);
    arrow(E[1], E[2], 160, '#f9a8d4', `f₁₂ ${n(f12)}`);
    ctx.fillStyle = '#a39cc0'; ctx.fillText(L('GHz', 'ГГц'), 230, 22);
    // checks
    const ok1 = f01 >= 4.8 && f01 <= 5.2, ok2 = -alpha >= 0.2 && -alpha <= 0.3, ok3 = ratio >= 50;
    checks.textContent = '';
    const c = (ok, txt) => checks.append(h('li', { class: ok ? 'ok' : '' }, (ok ? '✓ ' : '○ ') + txt));
    c(ok1, L(`f₀₁ = ${n(f01, 3)} GHz (target 4.8–5.2)`, `f₀₁ = ${n(f01, 3)} ГГц (цель 4,8–5,2)`));
    c(ok2, L(`anharmonicity α = ${Math.round(alpha * 1000)} MHz (target −200 to −300)`, `ангармонизм α = ${Math.round(alpha * 1000)} МГц (цель от −200 до −300)`));
    c(ok3, L(`E_J/E_C = ${n(ratio, 1)} (target ≥ 50)`, `E_J/E_C = ${n(ratio, 1)} (цель ≥ 50)`));
    noise.firstChild.style.width = `${Math.max(2, sens * 100)}%`; noise.classList.toggle('bad', sens > 0.05);
    say.textContent = ratio < 20 ? L('E_J/E_C is low: the frequency jumps with every stray charge on the chip. Raise E_J or lower E_C.', 'E_J/E_C маловато: частота скачет от каждого случайного заряда на чипе. Увеличь E_J или уменьши E_C.')
      : -alpha < 0.15 ? L('The rungs are almost even: a pulse meant for 0↔1 will also drive 1↔2. Raise E_C.', 'Ступеньки почти одинаковые: импульс для 0↔1 будет раскачивать и 1↔2. Увеличь E_C.')
        : f01 > 5.2 ? L('Frequency too high — lower E_J.', 'Частота слишком высокая — уменьши E_J.') : f01 < 4.8 ? L('Frequency too low — raise E_J.', 'Частота слишком низкая — увеличь E_J.') : '';
    if (ok1 && ok2 && ok3) {
      goal.classList.add('ok'); goal.textContent = L(`Design ready: f₀₁ = ${n(f01, 3)} GHz, α = ${Math.round(alpha * 1000)} MHz, E_J/E_C = ${n(ratio, 0)}. Off to the clean room.`, `Проект готов: f₀₁ = ${n(f01, 3)} ГГц, α = ${Math.round(alpha * 1000)} МГц, E_J/E_C = ${n(ratio, 0)}. В чистую комнату!`);
      if (!api.isSolved()) api.solved();
    } else if (!api.isSolved()) goal.classList.remove('ok');
  }
}
