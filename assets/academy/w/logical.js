// Stage 10: a logical qubit. Part 1 — a bit-flip repetition code of distance d: ZZ checks between neighbours,
// a minimum-weight decoder (on a line: the error pattern or its complement, whichever is lighter).
// Part 2 — surface-code scaling ε_d ≈ 0.03·(p/p_thr)^((d+1)/2) with p_thr = 1%, calibrated to Google’s Willow
// result (Λ = 2.14, ε₇ = 0.143% per cycle; Nature 638, 920, 2025). Goal: break d = 5 with the fewest flips, then
// choose a physical error rate that gives Λ ≥ 2 and ε₇ ≤ 0.15%.
import { plot, seeded } from './plot.js';

export function mount(el, o, api) {
  const { h, L } = o;
  const loc = o.lang === 'ru' ? 'ru-RU' : 'en-US';
  const rnd = seeded((Date.now() & 0xffff) + 5);
  let d = 5, err = Array(5).fill(0), broke = api.isSolved();
  const dBtns = [3, 5, 7].map((k) => { const b = h('button', { type: 'button', class: 'btn' }, `d = ${k}`); b.addEventListener('click', () => { d = k; err = Array(k).fill(0); draw(); }); return [k, b]; });
  const chain = h('div', { class: 'w-rep', role: 'group', 'aria-label': L('Repetition code: data qubits and checks', 'Код с повторением: кубиты данных и проверки') });
  const out = h('p', { class: 'w-small', role: 'status' });
  const rand = h('button', { type: 'button', class: 'btn' }, L('Random flips, 10% each', 'Случайные перевороты, по 10%'));
  const many = h('button', { type: 'button', class: 'btn' }, L('Run 10 000 rounds', 'Прогнать 10 000 раундов'));
  const clear = h('button', { type: 'button', class: 'btn ghost' }, L('Clear', 'Очистить'));
  const mc = h('p', { class: 'w-small' });
  const ps = h('input', { type: 'range', min: '0.1', max: '2', step: '0.05', value: '1.5', 'aria-label': L('Physical error rate, %', 'Физическая ошибка, %') });
  const po = h('b', { class: 'w-mono' });
  const cv = h('canvas', { class: 'w-plot wide', width: '560', height: '220', 'aria-label': L('Logical error per cycle against code distance', 'Логическая ошибка за цикл от расстояния кода') });
  const stats = h('div', { class: 'w-ctr' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: 1) on the d = 5 code, cause a logical error with the fewest possible flips; 2) choose a physical error rate at which each step d → d + 2 cuts the logical error at least twofold (Λ ≥ 2) and d = 7 reaches 0.15% per cycle or better.',
    'Цель: 1) на коде d = 5 вызови логическую ошибку минимальным числом переворотов; 2) подбери физическую ошибку, при которой каждый шаг d → d + 2 снижает логическую ошибку хотя бы вдвое (Λ ≥ 2), а d = 7 даёт 0,15% за цикл или лучше.'));
  el.append(h('p', { class: 'w-title' }, L('Part 1 · repetition code: click a qubit to flip it', 'Часть 1 · код с повторением: нажми на кубит, чтобы перевернуть его')),
    h('div', { class: 'w-togs' }, ...dBtns.map(([, b]) => b)), chain, out, h('div', { class: 'w-togs' }, rand, many, clear), mc,
    h('p', { class: 'w-title' }, L('Part 2 · surface code: how big must the code be?', 'Часть 2 · поверхностный код: насколько большим должен быть код?')),
    h('label', { class: 'w-sl' }, h('span', {}, L('Physical error p (threshold 1%)', 'Физическая ошибка p (порог 1%)')), ps, po), cv, stats, goal);
  rand.addEventListener('click', () => { err = err.map(() => (rnd() < 0.1 ? 1 : 0)); draw(); });
  many.addEventListener('click', () => {
    const p = 0.1; let fails = 0;
    for (let k = 0; k < 10000; k++) { let w = 0; for (let j = 0; j < d; j++) if (rnd() < p) w++; if (w > d / 2) fails++; }
    let th = 0; for (let k = Math.ceil((d + 1) / 2); k <= d; k++) th += comb(d, k) * p ** k * (1 - p) ** (d - k);
    mc.textContent = L(`d = ${d}, each qubit flips with 10% per round: ${fails} logical errors in 10 000 rounds (theory ${(th * 1e4).toFixed(0)}). One bare qubit would fail about 1000 times.`,
      `d = ${d}, каждый кубит переворачивается с вероятностью 10% за раунд: ${fails} логических ошибок за 10 000 раундов (теория ${(th * 1e4).toFixed(0)}). Один незащищённый кубит ошибся бы около 1000 раз.`);
  });
  clear.addEventListener('click', () => { err = Array(d).fill(0); draw(); });
  ps.addEventListener('input', draw);
  if (api.isSolved()) ps.value = '0.45';
  draw();

  function comb(n, k) { let c = 1; for (let i = 1; i <= k; i++) c = (c * (n - i + 1)) / i; return c; }
  function draw() {
    dBtns.forEach(([k, b]) => b.classList.toggle('on', k === d));
    // part 1
    const syn = err.slice(1).map((e, i) => e ^ err[i]);
    const w = err.reduce((a, b) => a + b, 0), fix = w > d / 2 ? err.map((e) => 1 - e) : err.slice();   // the lighter pattern consistent with the syndrome
    const logical = w > d / 2;
    chain.textContent = '';
    err.forEach((e, i) => {
      const q = h('button', { type: 'button', class: 'w-rq' + (e ? ' x' : ''), 'aria-pressed': String(!!e), 'aria-label': `q${i}${e ? ' X' : ''}` }, `q${i}`);
      q.addEventListener('click', () => { err[i] ^= 1; draw(); });
      chain.append(q);
      if (i < d - 1) chain.append(h('span', { class: 'w-ra' + (syn[i] ? ' on' : ''), title: `Z${i}Z${i + 1}` }, h('i', {}, syn[i] ? '1' : '0')));
    });
    const fixed = fix.map((f, i) => (f ? `q${i}` : null)).filter(Boolean);
    out.textContent = w === 0 ? L('No errors: every check reads 0.', 'Ошибок нет: все проверки показывают 0.')
      : L(`Checks that fired: ${syn.reduce((a, b) => a + b, 0)}. The decoder flips back ${fixed.join(', ')} — `, `Сработало проверок: ${syn.reduce((a, b) => a + b, 0)}. Декодер переворачивает обратно ${fixed.join(', ')} — `)
        + (logical ? L(`but that is the wrong guess: ${w} of ${d} were flipped, so the logical bit is now wrong.`, `но догадка неверная: перевёрнуто ${w} из ${d}, и логический бит теперь неверен.`)
          : L('the logical bit survives.', 'логический бит сохранён.'));
    out.classList.toggle('w-bad', logical);
    if (logical && d === 5 && w === 3) broke = true;
    // part 2
    const p = Number(ps.value), lam = 1 / p, eps = (k) => 0.03 * (p / 1) ** ((k + 1) / 2);
    po.textContent = `${p.toLocaleString(loc, { minimumFractionDigits: 2 })}%`;
    const ds = [3, 5, 7, 9, 11];
    const pts = ds.map((k) => [k, Math.log10(Math.min(1, eps(k)))]);
    plot(cv, { xmin: 3, xmax: 11, ymin: -5, ymax: 0, xt: 4, yt: 5, xlabel: L('code distance d', 'расстояние кода d'), ylabel: L('logical error per cycle', 'логическая ошибка за цикл'),
      yfmt: (t) => (t === 0 ? '100%' : `10${['⁰', '⁻¹', '⁻²', '⁻³', '⁻⁴', '⁻⁵'][-Math.round(t)]}`),
      series: [{ pts, color: '#7c3aed' }, { pts, kind: 'dots', color: '#7c3aed', r: 5 }, { pts: [[7, Math.log10(0.00143)]], kind: 'dots', color: '#db2777', r: 6 }],
      hlines: [{ y: Math.log10(p / 100), color: '#94a3b8' }] });
    stats.textContent = '';
    const c = (label, v, bad) => stats.append(h('span', { class: 'w-c' + (bad ? ' bad' : '') }, h('b', {}, v), ' ', label));
    c('Λ = p_thr / p', lam.toLocaleString(loc, { maximumFractionDigits: 2 }), lam < 2);
    c(L('d = 7, per cycle', 'd = 7, за цикл'), `${(eps(7) * 100).toLocaleString(loc, { maximumFractionDigits: 3 })}%`, eps(7) > 0.0015);
    c(L('qubits for d = 7 (2d² − 1)', 'кубитов для d = 7 (2d² − 1)'), '97');
    c(L('pink dot: Google Willow, d = 7', 'розовая точка: Google Willow, d = 7'), o.lang === 'ru' ? '0,143%' : '0.143%');
    c(L('grey dashed line: one bare qubit', 'серая пунктирная линия: один незащищённый кубит'), `${p.toLocaleString(loc)}%`);
    const okScale = lam >= 2 && eps(7) <= 0.0015;
    if (broke && okScale) {
      goal.classList.add('ok');
      goal.textContent = L(`Logical qubit planned: 3 flips break d = 5 (it corrects 2), and at p = ${p}% every step in distance divides the error by ${lam.toFixed(2)}. Below threshold, bigger is better.`,
        `Логический кубит спланирован: d = 5 ломают 3 переворота (2 он исправляет), а при p = ${p.toLocaleString(loc)}% каждый шаг расстояния делит ошибку на ${lam.toLocaleString(loc, { maximumFractionDigits: 2 })}. Ниже порога чем больше код, тем он надёжнее.`);
      if (!api.isSolved()) api.solved();
    } else if (!api.isSolved()) {
      goal.classList.remove('ok');
      if (broke) goal.textContent = L('Part 1 done: three flips are the fewest that break d = 5. Now part 2.', 'Часть 1 готова: чтобы сломать код с d = 5, нужно не меньше трёх переворотов. Теперь часть 2.');
    }
  }
}
