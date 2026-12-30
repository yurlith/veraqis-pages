// RAID-5 in one byte: disk B dies; rebuild it from A, C and the parity P = A ⊕ B ⊕ C.
export function mount(el, o, api) {
  const { h, L } = o;
  const A = o.a, B = o.b, C = o.c, P = A ^ B ^ C;
  const mine = Array(8).fill(0);
  const bitsOf = (v) => [...v.toString(2).padStart(8, '0')].map(Number);
  const disk = (name, v, dead) => h('div', { class: 'w-disk' + (dead ? ' dead' : '') }, h('h4', {}, name), h('div', { class: 'w-mono' }, dead ? '?? ?? ??' : v.toString(2).padStart(8, '0')), h('div', { class: 'w-small' }, dead ? L('failed', 'сломан') : '0x' + v.toString(16).toUpperCase().padStart(2, '0')));
  const disks = h('div', { class: 'w-row' }, disk(L('Disk A', 'Диск A'), A), disk(L('Disk B', 'Диск B'), B, true), disk(L('Disk C', 'Диск C'), C), disk(L('Parity P', 'Чётность P'), P));
  const row = h('div', { class: 'w-row', role: 'group', 'aria-label': L('Rebuilt disk B', 'Восстановленный диск B') });
  const btns = mine.map((_, i) => h('button', { type: 'button', class: 'w-bit', 'aria-pressed': 'false', onclick: () => { mine[i] ^= 1; draw(); } }, '0'));
  row.append(...btns);
  const check = h('div', { class: 'w-mono w-small' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: set the eight bits of disk B so that A ⊕ B ⊕ C equals P again.', 'Цель: подбери восемь битов диска B так, чтобы A ⊕ B ⊕ C снова равнялось P.'));
  el.append(h('p', { class: 'w-title' }, L('Disk array — one disk failed', 'Массив дисков — один диск сломан')), disks, h('p', { class: 'w-small' }, L('Your disk B:', 'Твой диск B:')), row, check, goal);
  function draw() {
    const b = mine.reduce((a, x) => a * 2 + x, 0);
    btns.forEach((x, i) => { x.textContent = String(mine[i]); x.classList.toggle('on', !!mine[i]); x.setAttribute('aria-pressed', String(!!mine[i])); });
    const x = A ^ b ^ C;
    const ok = bitsOf(x).map((v, i) => (v === bitsOf(P)[i] ? '✓' : '✗')).join('');
    check.textContent = `A ⊕ B ⊕ C = ${x.toString(2).padStart(8, '0')}   P = ${P.toString(2).padStart(8, '0')}   ${ok}`;
    if (b === B) { goal.classList.add('ok'); goal.textContent = L('Disk B is back: every column agrees with the parity again.', 'Диск B восстановлен: каждый столбец снова сходится с чётностью P.'); if (!api.isSolved()) api.solved(); }
  }
  draw();
}
