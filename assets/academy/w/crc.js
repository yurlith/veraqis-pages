// CRC as long division in base 2: XOR the generator under every leading 1, keep the remainder.
export function mount(el, o, api) {
  const { h, L } = o;
  const g = o.gen.split('').map(Number);              // e.g. "1011" (x³+x+1)
  const k = g.length - 1;
  let msg = o.msg.split('').map(Number);
  let work, step, crc = null, sent = null;
  const pre = h('pre', { class: 'w-mono', style: 'background:#1b1233;color:#e9e4ff;padding:12px;border-radius:8px;overflow:auto' });
  const msgRow = h('div', { class: 'w-row' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: work out the CRC, send the message, then flip any one bit of it — and watch the check catch the damage.', 'Цель: посчитай CRC, отправь сообщение, потом переверни в нём любой бит и посмотри, как проверка заметит ошибку.'));
  const nextB = h('button', { type: 'button', class: 'btn', onclick: () => next() }, L('Next step', 'Следующий шаг'));
  const sendB = h('button', { type: 'button', class: 'btn ghost', onclick: () => send(), disabled: true }, L('Send with CRC', 'Отправить с CRC'));
  el.append(h('p', { class: 'w-title' }, L(`Dividing by the generator ${o.gen}`, `Делим на образующий многочлен ${o.gen}`)), msgRow, h('div', { class: 'w-row' }, nextB, sendB), pre, goal);
  function reset() { work = [...msg, ...Array(k).fill(0)]; step = 0; crc = null; log = [work.join('')]; }
  let log = [];
  function lead() { return work.indexOf(1); }
  function next() {
    const i = lead();
    if (i < 0 || i > work.length - g.length) { crc = work.slice(-k).join(''); log.push(L(`remainder = ${crc}  → CRC`, `остаток = ${crc}  → CRC`)); sendB.disabled = false; nextB.disabled = true; drawPre(); return; }
    const pad = ' '.repeat(i);
    for (let j = 0; j < g.length; j++) work[i + j] ^= g[j];
    log.push(pad + o.gen + '   XOR', pad + '-'.repeat(g.length), work.join(''));
    step++; drawPre();
  }
  function drawPre() { pre.textContent = log.join('\n'); }
  function send() {
    sent = [...msg, ...crc.split('').map(Number)];
    drawMsg(true);
  }
  function check(bits) { const w = [...bits]; for (let i = 0; i <= w.length - g.length; i++) if (w[i]) for (let j = 0; j < g.length; j++) w[i + j] ^= g[j]; return w.slice(-k).join(''); }
  function drawMsg(isSent) {
    const arr = isSent ? sent : msg;
    msgRow.replaceChildren(...arr.map((b, i) => h('button', { type: 'button', class: 'w-bit' + (b ? ' on' : ''), disabled: !isSent, 'aria-label': L(`bit ${i + 1}`, `бит ${i + 1}`), onclick: () => { sent[i] ^= 1; drawMsg(true); } }, String(b))));
    if (isSent) {
      const r = check(sent);
      const bad = r.includes('1');
      msgRow.append(h('span', { class: 'w-mono' }, L(` receiver's remainder: ${r} `, ` остаток у получателя: ${r} `), bad ? L('✗ damaged', '✗ повреждено') : L('✓ intact', '✓ цело')));
      if (bad) { goal.classList.add('ok'); goal.textContent = L('Caught it: a single flipped bit always leaves a non-zero remainder.', 'Ошибка найдена: если перевернуть один бит, остаток никогда не будет нулевым.'); if (!api.isSolved()) api.solved(); }
    }
  }
  reset(); drawMsg(false); drawPre();
}
