// From one lamp to a byte in hex, one small action at a time. Every step has its own goal; the last one solves the widget.
export function mount(el, o, api) {
  const { h, L } = o, HEX = '0123456789ABCDEF';
  const STEPS = [
    { n: 1, goal: 1, say: L('One lamp. On means <b>1</b>, off means <b>0</b>. Press it.', 'Одна лампочка. Горит — это <b>1</b>, не горит — <b>0</b>. Нажми на неё.'), done: L('That is a <b>bit</b>: one lamp, 0 or 1. Nothing more.', 'Это и есть <b>бит</b>: одна лампочка, 0 или 1. Больше ничего.') },
    { n: 2, goal: 3, say: L('Two lamps. Each has a price: the left one is worth <b>2</b>, the right one <b>1</b>. Light up the number <b>3</b>.', 'Две лампочки. У каждой своя цена: левая стоит <b>2</b>, правая — <b>1</b>. Зажги число <b>3</b>.'), done: L('2 + 1 = 3. You add the prices of the lamps that are on.', '2 + 1 = 3. Складываем цены тех лампочек, что горят.') },
    { n: 4, goal: 5, say: L('Four lamps: <b>8, 4, 2, 1</b>. Each is worth twice its right neighbour. Light up <b>5</b>.', 'Четыре лампочки: <b>8, 4, 2, 1</b>. Каждая вдвое дороже соседки справа. Зажги <b>5</b>.'), done: L('4 + 1 = 5. Written as lamps: <b>0101</b>.', '4 + 1 = 5. Записываем лампочками: <b>0101</b>.') },
    { n: 4, goal: 11, hex: true, say: L('Four lamps can make any number from 0 to 15, but there are only ten digits, 0 to 9. So we borrow letters: <b>A = 10, B = 11, C = 12, D = 13, E = 14, F = 15</b>. That is <b>hex</b>: one sign for four lamps. Light up <b>B</b>.', 'Четыре лампочки дают любое число от 0 до 15, а цифр всего десять: от 0 до 9. Поэтому дальше берём буквы: <b>A = 10, B = 11, C = 12, D = 13, E = 14, F = 15</b>. Это и есть <b>hex</b>: один знак на четыре лампочки. Зажги <b>B</b>.'), done: L('8 + 2 + 1 = 11, and 11 is written <b>B</b>.', '8 + 2 + 1 = 11, а 11 пишется буквой <b>B</b>.') },
    { n: 8, goal: 0x4b, hex: true, say: L('Eight lamps are a <b>byte</b>: two groups of four, so two signs. Do each group on its own. Light up <b>4B</b>: a <b>4</b> on the left, a <b>B</b> on the right.', 'Восемь лампочек — это <b>байт</b>: две четвёрки, значит, два знака. Собирай каждую четвёрку отдельно. Зажги <b>4B</b>: слева <b>4</b>, справа <b>B</b>.'), done: L('Done! A computer stores letters as numbers, and <b>4B</b> is the letter <b>K</b>. Every ZIP file starts with 50 4B, the letters “PK”.', 'Готово! Буквы компьютер хранит числами, и <b>4B</b> — это буква <b>K</b>. С 50 4B, то есть с букв «PK», начинается любой ZIP-файл.') },
  ];
  let k = 0, bits = [0], ok = false;
  const dots = h('div', { class: 'w-steps', 'aria-hidden': 'true' }, STEPS.map(() => h('b'))), say = h('p', { class: 'w-say' }), row = h('div', { class: 'w-lamps', role: 'group', 'aria-label': L('Lamps', 'Лампочки') }), sum = h('p', { class: 'w-sum', 'aria-live': 'polite' }), out = h('p', { class: 'w-goal', 'aria-live': 'polite' });
  const next = h('button', { type: 'button', class: 'btn primary', onclick: () => go(k + 1) }, L('Next step →', 'Дальше →')), prev = h('button', { type: 'button', class: 'btn ghost', onclick: () => go(k - 1) }, L('← Back', '← Назад'));
  // bonus: the learner's own name, letter by letter (nothing is sent or stored)
  const name = h('input', { class: 'ac-input', type: 'text', maxlength: '14', autocomplete: 'off', spellcheck: 'false', placeholder: L('your name', 'твоё имя'), 'aria-label': L('Your name', 'Твоё имя'), oninput: () => spell() }), card = h('div', { class: 'w-name', 'aria-live': 'polite' }), hexline = h('p', { class: 'w-sum' });
  const copy = h('button', { type: 'button', class: 'btn ghost', onclick: () => navigator.clipboard?.writeText(hexline.textContent).then(() => { copy.textContent = L('Copied ✓', 'Скопировано ✓'); setTimeout(() => { copy.textContent = L('Copy my name in hex', 'Скопировать моё имя в hex'); }, 1500); }) }, L('Copy my name in hex', 'Скопировать моё имя в hex'));
  const bonus = h('div', { class: 'w-bonus', hidden: true }, h('p', { class: 'w-say' }, h('b', {}, L('Yours to keep. ', 'Забирай с собой. ')), L('Type your name and see how your phone stores it: one letter, one byte.', 'Напиши своё имя и посмотри, как его хранит твой телефон. Латинская буква занимает один байт, русская — два.')), name, card, hexline, copy);
  function spell() {
    const enc = new TextEncoder(); let line = [];
    card.replaceChildren(...[...name.value].slice(0, 14).map((ch) => { const by = [...enc.encode(ch)]; line.push(...by); return h('div', { class: 'w-nm' }, h('b', {}, ch), by.map((v) => h('span', {}, h('i', { class: 'w-mini', 'aria-hidden': 'true' }, [...v.toString(2).padStart(8, '0')].map((x) => h('u', { class: x === '1' ? 'on' : '' }))), h('code', {}, v.toString(16).toUpperCase().padStart(2, '0'))))); }));
    hexline.textContent = line.map((v) => v.toString(16).toUpperCase().padStart(2, '0')).join(' '); copy.hidden = !line.length;
  }
  spell();
  el.append(h('p', { class: 'w-title' }, L('From one lamp to a byte', 'От одной лампочки до байта')), dots, say, row, sum, out, h('div', { class: 'w-row' }, prev, next), bonus);
  function go(i) {
    k = Math.max(0, Math.min(STEPS.length - 1, i)); const s = STEPS[k]; bits = Array(s.n).fill(0); ok = false; say.innerHTML = `<b>${k + 1} / ${STEPS.length}.</b> ${s.say}`; row.classList.toggle('q', s.n === 8);
    row.replaceChildren(...bits.flatMap((_, j) => { const w = s.n === 8 ? 2 ** (3 - (j % 4)) : 2 ** (s.n - 1 - j); const b = h('button', { type: 'button', class: 'w-lamp', 'aria-pressed': 'false', 'aria-label': L(`lamp worth ${w}`, `лампочка ценой ${w}`), onclick: () => { bits[j] ^= 1; draw(); } }, h('i'), h('span', {}, '0'), h('small', {}, s.n === 1 ? '' : String(w))); return s.n === 8 && j === 4 ? [h('span', { class: 'gap', 'aria-hidden': 'true' }), b] : [b]; }));
    prev.disabled = k === 0; dots.childNodes.forEach((d, j) => d.classList.toggle('on', j < k)); draw();
  }
  const terms = (b) => { const t = b.map((x, i) => (x ? 2 ** (b.length - 1 - i) : 0)).filter(Boolean); return t.length ? t.join(' + ') : '0'; };
  function draw() {
    const s = STEPS[k], v = bits.reduce((a, x) => a * 2 + x, 0);
    row.querySelectorAll('.w-lamp').forEach((b, j) => { b.classList.toggle('on', !!bits[j]); b.setAttribute('aria-pressed', String(!!bits[j])); b.children[1].textContent = String(bits[j]); });
    if (s.n === 8) { const a = bits.slice(0, 4), b = bits.slice(4), x = a.reduce((p, q) => p * 2 + q, 0), y = b.reduce((p, q) => p * 2 + q, 0); const eq = (t, v) => (t.includes('+') ? `${t} = ${v}` : `${v}`); sum.textContent = `${L('left', 'слева')}: ${eq(terms(a), x)} → ${HEX[x]}\n${L('right', 'справа')}: ${eq(terms(b), y)} → ${HEX[y]}\n${L('byte', 'байт')}: ${HEX[x]}${HEX[y]}`; }
    else sum.textContent = s.n === 1 ? `${v}` : `${terms(bits)}${terms(bits).includes('+') || v ? ` = ${v}` : ''}${s.hex ? ` → ${HEX[v]}` : ''}`;
    if (v === s.goal) ok = true;
    out.classList.toggle('ok', ok); out.innerHTML = ok ? s.done : ''; next.hidden = k === STEPS.length - 1; next.disabled = !ok; dots.childNodes[k].classList.toggle('on', ok);
    if (ok && k === STEPS.length - 1) { bonus.hidden = false; if (!api.isSolved()) api.solved(); }
  }
  go(0);
}
