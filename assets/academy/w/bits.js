// Bits → byte → hex → character. Goal: set the eight bits to opts.target.
export function mount(el, o, api) {
  const { h, L } = o;
  const bits = Array(8).fill(0);
  const out = h('div', { class: 'w-row w-mono' });
  const goal = h('p', { class: 'w-goal' }, L(`Goal: make the byte ${hex(o.target)} — the second letter of every ZIP file.`, `Цель: собери байт ${hex(o.target)} — вторую букву любого ZIP-файла.`));
  const row = h('div', { class: 'w-row', role: 'group', 'aria-label': L('Eight bits', 'Восемь битов') });
  const btns = bits.map((_, i) => h('button', { type: 'button', class: 'w-bit', 'aria-label': L(`bit worth ${2 ** (7 - i)}`, `бит со значением ${2 ** (7 - i)}`), 'aria-pressed': 'false', onclick: () => { bits[i] ^= 1; draw(); } }, '0'));
  row.append(...btns);
  const weights = h('div', { class: 'w-row w-small' }, bits.map((_, i) => h('span', { style: 'width:42px;text-align:center' }, String(2 ** (7 - i)))));
  const dump = h('p', { class: 'w-hex' });
  el.append(h('p', { class: 'w-title' }, L('Bit workbench', 'Битовый верстак')), row, weights, out, goal, h('p', { class: 'w-small' }, L('The first bytes of a ZIP file:', 'Первые байты ZIP-файла:')), dump);
  function hex(v) { return '0x' + v.toString(16).toUpperCase().padStart(2, '0'); }
  function draw() {
    const v = bits.reduce((a, b) => a * 2 + b, 0);
    btns.forEach((b, i) => { b.textContent = String(bits[i]); b.classList.toggle('on', !!bits[i]); b.setAttribute('aria-pressed', String(!!bits[i])); });
    const ch = v >= 32 && v < 127 ? `'${String.fromCharCode(v)}'` : '·';
    out.replaceChildren(h('span', { class: 'w-big' }, bits.join('')), ' = ', h('span', { class: 'w-big' }, String(v)), ' = ', h('span', { class: 'w-big' }, hex(v)), ' = ', h('span', { class: 'w-big' }, ch));
    const sig = [0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00];
    dump.replaceChildren(...sig.map((b, i) => h('span', { class: i < 4 ? 'hl' : '' }, b.toString(16).toUpperCase().padStart(2, '0') + ' ')), h('span', {}, '  "PK.."'));
    if (v === o.target) { goal.classList.add('ok'); goal.textContent = L(`${hex(v)} is 'K' — you just wrote the K of "PK".`, `${hex(v)} — это 'K': ты только что записал K из «PK».`); if (!api.isSolved()) api.solved(); }
  }
  draw();
}
