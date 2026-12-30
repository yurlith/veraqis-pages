// Stage 9: frequencies on the chip. A 3 × 3 lattice of fixed-frequency transmons (α/2π = −330 MHz) coupled to
// nearest neighbours for cross-resonance gates. Simplified collision rules in the spirit of IBM’s collision table
// (Hertzberg et al., npj Quantum Inf. 7, 129, 2021): neighbours not degenerate, closer than |α|, no 0→1 on a
// neighbour’s 1→2; two qubits with a shared neighbour not degenerate. Fabrication spread σ = 132.3 MHz as made,
// 14.0 MHz after laser annealing (same paper). Goal: a clean plan and ≥ 60% collision-free chips after tuning.
import { seeded } from './plot.js';

export const PAL = [4.85, 4.92, 4.99, 5.06, 5.13, 5.20];
const N = 3, ALPHA = 330, DEG = 20, AL = 25;
const nb = Array.from({ length: N * N }, (_, i) => { const r = Math.floor(i / N), c = i % N; return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [r + a, c + b]).filter(([y, x]) => y >= 0 && y < N && x >= 0 && x < N).map(([y, x]) => y * N + x); });
export const EDGES = [...new Set(nb.flatMap((js, i) => js.map((j) => [Math.min(i, j), Math.max(i, j)].join(','))))].map((s) => s.split(',').map(Number));
export const SPECT = [...new Set(nb.flatMap((js) => js.flatMap((a) => js.filter((b) => b > a).map((b) => `${a},${b}`))))].map((s) => s.split(',').map(Number));
export function collisions(f) {                              // f in GHz; returns list of [kind, i, j]
  const out = [];
  for (const [i, j] of EDGES) {
    const d = Math.abs(f[i] - f[j]) * 1000;
    if (d < DEG) out.push(['deg', i, j]);
    if (Math.abs(d - ALPHA) < AL) out.push(['alpha', i, j]); else if (d > ALPHA) out.push(['far', i, j]);
  }
  for (const [i, j] of SPECT) if (Math.abs(f[i] - f[j]) * 1000 < DEG) out.push(['spec', i, j]);
  return out;
}

export function mount(el, o, api) {
  const { h, L } = o;
  const loc = o.lang === 'ru' ? 'ru-RU' : 'en-US';
  const rnd = seeded((Date.now() & 0xffff) + 3);
  const plan = api.isSolved() ? [0, 1, 4, 3, 2, 5, 5, 4, 3] : Array(N * N).fill(2);
  let ranRaw = api.isSolved(), lastYield = api.isSolved() ? 1 : null, laser = true;
  const fmtG = (g) => g.toLocaleString(loc, { minimumFractionDigits: 2 });
  const grid = h('div', { class: 'w-fq', role: 'group', 'aria-label': L('Qubit lattice: press a qubit to change its frequency', 'Решётка кубитов: нажми на кубит, чтобы сменить его частоту') });
  const cells = [], hEdge = {}, vEdge = {};
  for (let r = 0; r < 2 * N - 1; r++) for (let c = 0; c < 2 * N - 1; c++) {
    if (r % 2 === 0 && c % 2 === 0) {
      const i = (r / 2) * N + c / 2;
      const b = h('button', { type: 'button', class: 'w-fq-q' });
      b.addEventListener('click', () => { plan[i] = (plan[i] + 1) % PAL.length; lastYield = null; draw(); });
      cells[i] = b; grid.append(b);
    } else if (r % 2 === 0) { const e = h('span', { class: 'w-fq-e h' }); hEdge[`${(r / 2) * N + (c - 1) / 2},${(r / 2) * N + (c + 1) / 2}`] = e; grid.append(e); }
    else if (c % 2 === 0) { const e = h('span', { class: 'w-fq-e v' }); vEdge[`${((r - 1) / 2) * N + c / 2},${((r + 1) / 2) * N + c / 2}`] = e; grid.append(e); }
    else grid.append(h('span'));
  }
  const rules = h('ul', { class: 'w-fq-rules' });
  const tog = h('button', { type: 'button', class: 'btn' });
  const build = h('button', { type: 'button', class: 'btn primary' }, L('Make 1000 chips', 'Изготовить 1000 чипов'));
  const fab = h('p', { class: 'w-small', role: 'status' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: a frequency plan with no collisions, then a batch of 1000 chips as fabricated and a batch after laser tuning — with at least 60% of the tuned chips collision-free.',
    'Цель: план частот без столкновений, потом партия из 1000 чипов как есть и партия после лазерной подстройки — и хотя бы 60% подстроенных чипов без столкновений.'));
  el.append(h('p', { class: 'w-title' }, L('A 3 × 3 chip of fixed-frequency transmons', 'Чип 3 × 3 из трансмонов с фиксированной частотой')),
    h('div', { class: 'w-qrow' }, grid, h('div', { class: 'w-qside' }, h('p', { class: 'w-small' }, L('Anharmonicity α = −330 MHz. Press a qubit to step its planned frequency: ', 'Ангармонизм α = −330 МГц. Нажимай на кубит, чтобы менять его плановую частоту: ') + PAL.map(fmtG).join(' · ') + L(' GHz.', ' ГГц.')), rules)),
    h('div', { class: 'w-togs' }, tog, build), fab, goal);
  tog.addEventListener('click', () => { laser = !laser; draw(); });
  build.addEventListener('click', () => {
    const sigma = laser ? 14.0 : 132.3, f0 = plan.map((k) => PAL[k]); let ok = 0; const why = { deg: 0, alpha: 0, far: 0, spec: 0 };
    for (let n = 0; n < 1000; n++) {
      const f = f0.map((x) => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return x + (sigma / 1000) * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); });
      const c = collisions(f); if (!c.length) ok++; else for (const [k] of c) why[k]++;
    }
    const top = Object.entries(why).sort((a, b) => b[1] - a[1])[0];
    const names = { deg: L('neighbours on one frequency', 'соседи на одной частоте'), alpha: L('a 1→2 transition on a neighbour', 'переход 1→2 попал на соседа'), far: L('neighbours too far apart', 'частоты соседей слишком далеки'), spec: L('spectators on one frequency', 'одна частота у кубитов с общим соседом') };
    if (laser) lastYield = ok / 1000; else ranRaw = true;
    fab.textContent = L(`σ = ${sigma} MHz: ${ok} of 1000 chips have no collision (${(ok / 10).toFixed(1)}%).`, `σ = ${String(sigma).replace('.', ',')} МГц: без столкновений ${ok} чипов из 1000 (${(ok / 10).toLocaleString(loc, { maximumFractionDigits: 1 })}%).`)
      + (ok < 1000 && top[1] ? L(` Most common failure: ${names[top[0]]}.`, ` Чаще всего мешает: ${names[top[0]]}.`) : '');
    draw();
  });
  draw();

  function draw() {
    const f = plan.map((k) => PAL[k]), col = collisions(f);
    const badEdge = new Set(col.filter(([k]) => k !== 'spec').map(([, i, j]) => `${i},${j}`)), specQ = new Set(col.filter(([k]) => k === 'spec').flatMap(([, i, j]) => [i, j]));
    cells.forEach((b, i) => {
      b.textContent = ''; b.append(h('span', { class: 'w-small' }, `q${i}`), h('b', {}, fmtG(f[i])));
      b.style.background = `hsl(${260 - plan[i] * 40} 70% ${88 - plan[i] * 3}%)`;
      b.classList.toggle('spec', specQ.has(i));
      b.setAttribute('aria-label', `q${i}: ${fmtG(f[i])} ${L('GHz', 'ГГц')}${specQ.has(i) ? L(', spectator collision', ', столкновение с кубитом через одного') : ''}`);
    });
    Object.entries({ ...hEdge, ...vEdge }).forEach(([k, e]) => e.classList.toggle('bad', badEdge.has(k)));
    const count = (k) => col.filter(([x]) => x === k).length;
    rules.textContent = '';
    [[L('Neighbours at least 20 MHz apart', 'Соседи разнесены хотя бы на 20 МГц'), count('deg')],
     [L('Neighbours closer than |α| = 330 MHz, so the gate works', 'Соседи ближе |α| = 330 МГц, чтобы вентиль работал'), count('far')],
     [L('No neighbour’s 1→2 within 25 MHz of my 0→1', 'Переход 1→2 соседа не ближе 25 МГц к моему 0→1'), count('alpha')],
     [L('Two qubits sharing a neighbour at least 20 MHz apart', 'Два кубита с общим соседом разнесены хотя бы на 20 МГц'), count('spec')]].forEach(([t, n]) =>
      rules.append(h('li', { class: n ? 'bad' : 'ok' }, `${n ? '✗' : '✓'} ${t}${n ? ` — ${n}` : ''}`)));
    tog.textContent = laser ? L('Laser tuning: on (σ = 14 MHz)', 'Лазерная подстройка: вкл. (σ = 14 МГц)') : L('Laser tuning: off (σ = 132 MHz)', 'Лазерная подстройка: выкл. (σ = 132 МГц)');
    tog.classList.toggle('on', laser);
    const clean = col.length === 0;
    if (clean && ranRaw && lastYield !== null && lastYield >= 0.6) {
      goal.classList.add('ok');
      goal.textContent = L(`Plan accepted: no collisions on paper, and ${(lastYield * 100).toFixed(1)}% of tuned chips come out clean. Without tuning almost none would.`,
        `План принят: на бумаге столкновений нет, и ${(lastYield * 100).toLocaleString(loc, { maximumFractionDigits: 1 })}% подстроенных чипов выходят без столкновений. Без подстройки — почти ни одного.`);
      if (!api.isSolved()) api.solved();
    } else if (!api.isSolved()) {
      goal.classList.remove('ok');
      goal.classList.toggle('bad', clean && lastYield !== null && lastYield < 0.6);
    }
  }
}
