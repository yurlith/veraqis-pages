// Hamming(7,4): three overlapping parity checks point at the one flipped bit.
export function mount(el, o, api) {
  const { h, L } = o;
  const start = o.word.split('').map(Number);          // received word, positions 1..7
  let w = [...start];
  const groups = { 1: [1, 3, 5, 7], 2: [2, 3, 6, 7], 4: [4, 5, 6, 7] };
  const row = h('div', { class: 'w-row', role: 'group', 'aria-label': L('Received bits', 'Принятые биты') });
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg'); svg.setAttribute('viewBox', '0 0 300 220'); svg.setAttribute('class', 'w-svg'); svg.setAttribute('role', 'img');
  const circ = {};
  [[1, 110, 90], [2, 190, 90], [4, 150, 155]].forEach(([p, cx, cy]) => {
    const c = document.createElementNS(svgNS, 'circle'); c.setAttribute('cx', cx); c.setAttribute('cy', cy); c.setAttribute('r', 70);
    c.setAttribute('fill-opacity', '0.18'); c.setAttribute('stroke-width', '2'); svg.append(c); circ[p] = c;
    const t = document.createElementNS(svgNS, 'text'); t.setAttribute('x', p === 1 ? 50 : p === 2 ? 215 : 135); t.setAttribute('y', p === 4 ? 215 : 30);
    t.setAttribute('font-family', 'monospace'); t.setAttribute('font-size', '14'); t.textContent = `p${p}`; svg.append(t);
  });
  const spots = { 1: [80, 75], 2: [220, 75], 3: [150, 60], 4: [150, 190], 5: [105, 135], 6: [195, 135], 7: [150, 115] };
  const labels = {};
  for (const [pos, [x, y]] of Object.entries(spots)) { const t = document.createElementNS(svgNS, 'text'); t.setAttribute('x', x - 6); t.setAttribute('y', y + 6); t.setAttribute('font-family', 'monospace'); t.setAttribute('font-size', '20'); t.setAttribute('font-weight', '700'); svg.append(t); labels[pos] = t; }
  const info = h('p', { class: 'w-mono' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: one bit arrived flipped. Find it with the circles and click it to fix the word.', 'Цель: один бит пришёл с ошибкой. Найди его по кругам и нажми на него, чтобы исправить.'));
  el.append(h('p', { class: 'w-title' }, L('Hamming (7,4) — each circle must hold an even number of 1s', 'Код Хэмминга (7,4): в каждом круге должно быть чётное число единиц')), row, svg, info, goal);
  function draw() {
    row.replaceChildren(...w.map((b, i) => h('button', { type: 'button', class: 'w-bit' + (b ? ' on' : ''), 'aria-label': L(`position ${i + 1}`, `позиция ${i + 1}`), onclick: () => { w[i] ^= 1; draw(); } }, String(b))), h('span', { class: 'w-small' }, L('positions 1…7', 'позиции 1…7')));
    let syn = 0;
    for (const p of [1, 2, 4]) { const odd = groups[p].reduce((a, i) => a ^ w[i - 1], 0); if (odd) syn += p; circ[p].setAttribute('fill', odd ? '#b8322c' : '#1d7f4a'); circ[p].setAttribute('stroke', odd ? '#b8322c' : '#1d7f4a'); }
    for (const [pos, t] of Object.entries(labels)) t.textContent = String(w[pos - 1]);
    info.textContent = syn ? L(`Failing circles add up to ${syn}: look at position ${syn}.`, `Сломанные круги дают в сумме ${syn}: смотри на позицию ${syn}.`) : L('All three circles are even.', 'Все три круга чётные.');
    const flips = w.reduce((a, b, i) => a + (b !== start[i]), 0);
    if (!syn && flips === 1) { goal.classList.add('ok'); goal.textContent = L('Fixed with a single flip — that is error correction, not just detection.', 'Исправлено одним нажатием. Код Хэмминга не только замечает ошибку, но и показывает, где она.'); if (!api.isSolved()) api.solved(); }
  }
  draw();
}
