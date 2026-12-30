// Shor's algorithm on N = 15 with a 16-value register: pick a, see the rhythm of aˣ mod 15, run the quantum Fourier
// transform (exact amplitudes), measure a peak y, turn y/16 into a period r, and get the factors with two gcds.
import { rng } from './qsim.js';

export function mount(el, o, api) {
  const { h, L } = o;
  const rnd = rng();
  const N = 15, Q = 16;
  const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };
  const powmod = (a, e, m) => { let r = 1; a %= m; while (e) { if (e & 1) r = (r * a) % m; a = (a * a) % m; e >>= 1; } return r; };
  const HUE = { 1: 265, 2: 200, 4: 330, 7: 150, 8: 30, 11: 180, 13: 50, 14: 0 };
  let a = null, probs = null, phase = 'pick';
  const picks = h('div', { class: 'w-row w-apick' }, ...Array.from({ length: 13 }, (_, k) => k + 2).map((v) => h('button', { type: 'button', class: 'w-gate', onclick: () => choose(v), 'aria-label': `a = ${v}` }, String(v))));
  const strip = h('div', { class: 'w-pstrip', 'aria-label': L('Powers of a modulo 15', 'Степени a по модулю 15') });
  const qft = h('div', { class: 'w-qft', hidden: true });
  const run = h('button', { type: 'button', class: 'btn', onclick: runQft, disabled: true }, L('Run the quantum part (QFT)', 'Запустить квантовую часть (QFT)'));
  const meas = h('button', { type: 'button', class: 'btn primary', onclick: measure, disabled: true }, L('Measure the register', 'Измерить регистр'));
  const steps = h('div', { class: 'w-steps' });
  const say = h('p', { class: 'w-small', role: 'status' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: factor N = 15 the way Shor does. Pick a, let the quantum part find the period, then turn it into factors.', 'Цель: разложить N = 15 так, как это делает Шор. Выбери a, пусть квантовая часть найдёт период, а потом преврати его в множители.'));
  el.append(h('p', { class: 'w-title' }, L('Shor’s algorithm, N = 15 — pick a', 'Алгоритм Шора, N = 15 — выбери a')), picks, strip, h('div', { class: 'w-row' }, run, meas), qft, steps, say, goal);
  drawStrip();

  function choose(v) {
    a = v; probs = null; phase = 'chosen'; steps.textContent = ''; qft.hidden = true;
    [...picks.children].forEach((b) => b.classList.toggle('on', Number(b.textContent) === v));
    const g = gcd(v, N);
    if (g > 1) {
      say.textContent = L(`gcd(${v}, 15) = ${g}: ${g} already divides 15 — a lucky guess. For a 617-digit number such luck practically never happens, so pick an a that shares nothing with 15.`, `НОД(${v}, 15) = ${g}: ${g} уже делит 15 — повезло. Для числа из 617 цифр так практически не везёт, поэтому выбери a без общих делителей с 15.`);
      run.disabled = true; meas.disabled = true; phase = 'pick'; drawStrip(); return;
    }
    say.textContent = L(`a = ${v}. Its powers mod 15 are below. Can you see the rhythm? A quantum computer cannot just look — for real-size numbers the row is astronomically long.`, `a = ${v}. Его степени по модулю 15 — ниже. Видишь, через сколько шагов они повторяются? Это и есть период. У чисел настоящего размера просто выписать ряд нельзя: он астрономически длинный.`);
    run.disabled = false; meas.disabled = true; drawStrip();
  }
  function drawStrip() {
    strip.textContent = '';
    for (let x = 0; x < Q; x++) {
      const v = a && gcd(a, N) === 1 ? powmod(a, x, N) : null;
      const c = h('div', { class: 'w-pc2' }, h('span', { class: 'w-small' }, `x=${x}`), h('b', { class: 'w-mono' }, v == null ? '·' : String(v)));
      if (v != null) { c.style.background = `hsl(${HUE[v] ?? 220} 80% 92%)`; c.style.borderColor = `hsl(${HUE[v] ?? 220} 60% 60%)`; c.style.animationDelay = `${x * 40}ms`; c.classList.add('in'); }
      strip.append(c);
    }
  }
  function runQft() {
    if (!a) return;
    // amplitude of (y, c) = (1/Q) Σ_{x: f(x)=c} e^{2πi xy/Q};  P(y) = Σ_c |amp|²
    const f = Array.from({ length: Q }, (_, x) => powmod(a, x, N));
    probs = Array.from({ length: Q }, (_, y) => {
      let p = 0;
      for (const c of new Set(f)) { let re = 0, im = 0; f.forEach((v, x) => { if (v === c) { const t = (2 * Math.PI * x * y) / Q; re += Math.cos(t); im += Math.sin(t); } }); p += (re * re + im * im) / (Q * Q); }
      return p < 1e-12 ? 0 : p;
    });
    qft.hidden = false; qft.textContent = '';
    probs.forEach((p, y) => {
      const f2 = h('span', { class: 'w-qft-f' }); f2.style.transitionDelay = `${y * 30}ms`;
      requestAnimationFrame(() => requestAnimationFrame(() => { f2.style.height = `${Math.min(1, p * 2) * 100}%`; }));
      qft.append(h('div', { class: 'w-qft-c', 'data-y': String(y) }, h('span', { class: 'w-qft-n' }, p ? `${Math.round(p * 100)}%` : ''), h('span', { class: 'w-qft-b' }, f2), h('b', { class: 'w-mono' }, String(y))));
    });
    const peaks = probs.map((p, y) => (p > 0 ? y : -1)).filter((y) => y >= 0);
    say.textContent = L(`Interference wiped out every y except ${peaks.join(', ')} — multiples of 16/r. Now measure: you get one of them at random.`, `Интерференция стёрла все y, кроме ${peaks.join(', ')}, — это числа, кратные 16/r. Теперь измерь: выпадет одно из них случайно.`);
    meas.disabled = false; phase = 'qft';
  }
  function measure() {
    if (phase !== 'qft' && phase !== 'again') return;
    let r = rnd(), acc = 0, y = Q - 1;
    for (let k = 0; k < Q; k++) { acc += probs[k]; if (r < acc) { y = k; break; } }
    [...qft.children].forEach((c) => c.classList.toggle('hit', Number(c.dataset.y) === y));
    const g = gcd(y, Q), num = y / g, den = Q / g;
    const lines = [L(`Measured y = ${y}.`, `Измерено: y = ${y}.`)];
    steps.textContent = '';
    if (y === 0) { lines.push(L('y = 0 says nothing about the period (0/16 = 0). Run it again.', 'y = 0 ничего не говорит о периоде (0/16 = 0). Повтори прогон.')); show(lines); phase = 'again'; return; }
    lines.push(`${y}/16 = ${num}/${den} → ${L('period guess', 'догадка о периоде')} r = ${den}`);
    const back = powmod(a, den, N);
    lines.push(`${a}^${den} mod 15 = ${back}` + (back === 1 ? ' ✓' : L(' ≠ 1 — not the period (this peak was k/r with a shared factor). Measure again.', ' ≠ 1 — это не период (у пика k/r был общий делитель). Измерь ещё раз.')));
    if (back !== 1) { show(lines); phase = 'again'; return; }
    if (den % 2) { lines.push(L('r is odd — this a will not work. Pick another.', 'r нечётный — с этим a не выйдет. Выбери другое.')); show(lines); return; }
    const h2 = powmod(a, den / 2, N);
    lines.push(`${a}^(${den}/2) mod 15 = ${h2}`);
    if (h2 === N - 1) { lines.push(L(`${h2} ≡ −1 (mod 15): the gcds give only 1 and 15. This a is unlucky — pick another.`, `${h2} ≡ −1 (mod 15): НОД дадут только 1 и 15. С этим a не вышло — выбери другое.`)); show(lines); phase = 'pick'; meas.disabled = true; return; }
    const p = gcd(h2 - 1, N), q = gcd(h2 + 1, N);
    lines.push(`${L('gcd', 'НОД')}(${h2} − 1, 15) = ${p}, ${L('gcd', 'НОД')}(${h2} + 1, 15) = ${q}`);
    lines.push(`15 = ${Math.min(p, q)} × ${Math.max(p, q)}`);
    show(lines, true);
    meas.disabled = true; phase = 'done';
    goal.classList.add('ok'); goal.textContent = L(`Factored: 15 = 3 × 5, from the period of ${a}ˣ mod 15. The qubits found r; the rest was school arithmetic.`, `Разложено: 15 = 3 × 5 — по периоду ${a}ˣ mod 15. Кубиты нашли r, остальное — школьная арифметика.`);
    if (!api.isSolved()) api.solved();
  }
  function show(lines, win) { lines.forEach((t, i) => steps.append(h('p', { class: 'w-mono' + (win && i === lines.length - 1 ? ' w-win' : '') }, t))); }
}
