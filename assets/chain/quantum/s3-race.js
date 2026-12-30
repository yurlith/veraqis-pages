// Scene 3: the public key is visible from the moment a payment is sent. Who is first, the thief or the block?
import { L, num, share, time, h, go, alt, say, pick, slider, animate, rnd } from './ui.js';
import { CHAINS, DESIGNS, pAttack, drawWait, agrees } from './race.js';

const T_MAX = 3600, B_MIN = 0.2, B_MAX = 1200;
const nice = (x) => Number(x.toPrecision(2));
const toT = (v) => nice(T_MAX ** (v / 100)), fromT = (t) => (100 * Math.log(t)) / Math.log(T_MAX);
const toB = (v) => nice(B_MIN * (B_MAX / B_MIN) ** (v / 100)), fromB = (b) => (100 * Math.log(b / B_MIN)) / Math.log(B_MAX / B_MIN);

export function mount(el) {
  let t = DESIGNS.spring.t, design = 'spring', chain = CHAINS[0], T = chain.T, stop = () => {};
  const nameOf = (c) => c.name || L('Our test chain', 'Наша тестовая сеть');
  const msg = say(L('Send a payment and watch who is first.', 'Отправь платёж и посмотри, кто успеет первым.'));
  const lane = (name, cls) => { const fill = h('i'), flag = h('b'), el2 = h('div', { class: `qk-lane ${cls}` }, h('span', {}, name), h('div', {}, fill, flag)); return Object.assign(el2, { fill, flag }); };
  const thief = lane(L('Thief’s quantum computer', 'Квантовый компьютер вора'), 'thief'), block = lane(L('Next block of the chain', 'Следующий блок сети'), 'safe'), axis = h('div', { class: 'qk-axis', 'aria-hidden': 'true' });
  thief.firstChild.dataset.w = block.firstChild.dataset.w = L('first', 'первый');
  const one = go(L('Send a payment', 'Отправить платёж'), race), many = alt(L('Send 1,000 payments', `Отправить ${num(1000)} платежей`), crowd);
  const big = h('b', {}), bigNote = h('span', {}), formula = h('p', { class: 'qk-formula' }), hist = h('div', { class: 'qk-hist', role: 'img' }), histBox = h('figure', { class: 'qk-histbox', hidden: true }, h('figcaption', {}), hist, h('p', { class: 'qk-legend' }, h('span', { class: 'safe' }, L('block was first', 'блок успел первым')), h('span', { class: 'thief' }, L('thief was first', 'вор успел первым'))));
  const table = h('div', { class: 'qk-check' });
  const sT = slider({ label: L('Time the attack takes', 'Сколько длится атака'), min: 0, max: 100, step: 0.5, value: fromT(t), format: (v) => time(exact(toT(v), t)), oninput: (v) => { t = toT(v); design = Object.keys(DESIGNS).find((k) => DESIGNS[k].t === t) || null; pD.set(design); update(); } });
  const sB = slider({ label: L('Time between blocks', 'Время между блоками'), min: 0, max: 100, step: 0.5, value: fromB(T), format: (v) => time(exact(toB(v), T)), oninput: (v) => { T = toB(v); chain = { ...chain, id: 'own' }; pC.set('own'); update(); } });
  function exact(x, want) { return Math.abs(x / want - 1) < 0.06 ? want : x; } // the slider snaps to the value that was picked by name
  const pD = pick(L('Published attack design', 'Опубликованный расчёт атаки'), [['spring', L('9 min · spring 2026', '9 мин · весна 2026')], ['dec', L('21 s · December 2026', '21 с · декабрь 2026')]], design, (k) => { design = k; t = DESIGNS[k].t; sT.set(fromT(t)); update(); });
  const pC = pick(L('Blockchain', 'Блокчейн'), CHAINS.map((c) => [c.id, nameOf(c)]), chain.id, (id) => { chain = CHAINS.find((c) => c.id === id); T = chain.T; sB.set(fromB(T)); update(); });
  el.append(pD, pC, h('div', { class: 'qk-racebox' }, thief, block, axis), h('div', { class: 'qk-row' }, one, many), msg,
    h('div', { class: 'qk-two even' }, h('div', { class: 'qk-side' }, h('div', { class: 'qk-big' }, big, bigNote), formula, sT, sB), h('div', { class: 'qk-side' }, histBox, table)));

  function scale(max) {
    const raw = max / 4, p = 10 ** Math.floor(Math.log10(raw)), units = raw >= 60 ? [60, 120, 180, 300, 600, 900, 1200, 1800, 3600, 7200] : [1, 2, 5, 10].map((k) => k * p).concat(raw > 9 ? [15, 30, 60] : []);
    const st = units.filter((x) => x >= raw * 0.8).sort((a, b) => a - b)[0] || raw;
    axis.replaceChildren(...Array.from({ length: Math.floor(max / st) + 1 }, (_, i) => { const e = h('span', {}, i ? time(i * st) : '0'); e.style.left = `${(100 * i * st) / max}%`; return e; }).filter((_, i) => (i * st) / max < 0.86));
  }
  function race() {
    stop(); const wait = drawWait(T, chain.kind, rnd), max = Math.max(1.25 * t, 1.25 * wait, 1.6 * T); scale(max);
    for (const x of [thief, block]) { x.flag.hidden = true; x.classList.remove('won'); }
    one.disabled = true;
    const end = Math.max(t, wait);
    stop = animate(2400, (k) => {
      const now = k * end;
      for (const [x, z, txt] of [[thief, t, L('has the key', 'ключ найден')], [block, wait, L('payment is in', 'платёж записан')]]) { x.fill.style.width = `${(100 * Math.min(now, z)) / max}%`; if (now >= z && x.flag.hidden) { x.flag.hidden = false; x.flag.textContent = txt; x.flag.style.left = `${(100 * z) / max}%`; x.flag.classList.toggle('left', z / max > 0.6); } }
    }, () => {
      one.disabled = false; const lost = wait > t; (lost ? thief : block).classList.add('won');
      msg.textContent = lost ? L(`No block for ${time(wait)}. The thief had the key after ${time(t)} and could send the money to himself.`, `Блока не было ${time(wait)}. Вор получил ключ через ${time(t)} и мог перевести деньги себе.`)
        : L(`The block came after ${time(wait)}. The thief needed ${time(t)}, so he was too late.`, `Блок вышел через ${time(wait)}. Вору нужно было ${time(t)} — он опоздал.`);
    });
  }
  function crowd() {
    const N = 1000, span = Math.max(1.15 * t, (chain.kind === 'random' ? 4 : 1.15) * T), bins = 24, w = span / bins, a = Array.from({ length: bins }, () => [0, 0]); let lost = 0;
    for (let i = 0; i < N; i++) { const x = drawWait(T, chain.kind, rnd), l = x > t; if (l) lost++; a[Math.min(bins - 1, Math.floor(x / w))][l ? 1 : 0]++; }
    const top = Math.max(...a.map(([p, q]) => p + q));
    hist.replaceChildren(...a.map(([p, q], i) => { const c = h('div', { title: `${time(i * w)} – ${i === bins - 1 ? '∞' : time((i + 1) * w)}: ${p + q}` }, q ? h('i', { class: 'thief' }) : null, p ? h('i', { class: 'safe' }) : null); if (q) c.firstChild.style.height = `${(100 * q) / top}%`; if (p) c.lastChild.style.height = `${(100 * p) / top}%`; return c; }));
    const line = h('span', { class: 'ref' }, h('b', {}, L(`thief ready: ${time(t)}`, `вор готов: ${time(t)}`))); line.style.left = `${(100 * t) / span}%`; if (t / span > 0.55) line.classList.add('left'); hist.append(line);
    histBox.firstChild.textContent = L(`When the block came, ${num(N)} payments, from 0 to ${time(span)}${chain.kind === 'random' ? ' or later' : ''}`, `Когда вышел блок: ${num(N)} платежей, от 0 до ${time(span)}${chain.kind === 'random' ? ' и позже' : ''}`);
    const text = L(`${num(lost)} of ${num(N)} payments were still open when the thief had the key. The formula says ${share(pAttack(t, T, chain.kind))}.`, `${num(lost)} из ${num(N)} платежей ещё ждали блока, когда вор получил ключ. По формуле — ${share(pAttack(t, T, chain.kind))}.`);
    hist.setAttribute('aria-label', text); histBox.hidden = false; msg.textContent = text;
  }
  function update() {
    stop(); one.disabled = false; histBox.hidden = true;
    const p = pAttack(t, T, chain.kind), fixed = chain.kind === 'fixed';
    big.textContent = share(p); bigNote.textContent = L('of attacks would be fast enough', 'атак успели бы');
    formula.replaceChildren(...(fixed ? [h('span', {}, L('Blocks come in a fixed rhythm. A payment waits for one block at most, if there is room in it.', 'Блоки выходят через равные промежутки времени. Платёж ждёт не дольше одного блока, если в нём есть место.'))]
      : [h('span', { class: 'm' }, `P = e^(−t/T) = e^(−${time(t)} / ${time(T)})`), h('span', {}, L('Blocks come at random moments. T is the average gap, t the length of the attack.', 'Блоки выходят в случайные моменты. T — средний промежуток, t — время атаки.'))]));
    for (const x of [thief, block]) { x.fill.style.width = '0'; x.flag.hidden = true; x.classList.remove('won'); }
    scale(Math.max(1.25 * t, 1.6 * T)); sT.set(fromT(t)); sB.set(fromB(T));
    msg.textContent = L('Send a payment and watch who is first.', 'Отправь платёж и посмотри, кто успеет первым.');
    checks();
  }
  function checks() {
    const pub = (c) => c.pub[design], rows = CHAINS.filter((c) => (design ? pub(c) : c.kind === 'random'));
    const parts = [h('h3', { class: 'small' }, design ? L('Does the formula match the published numbers?', 'Сходится ли формула с опубликованным?') : L('The same attack on other chains', 'Та же атака на другие сети')),
      h('table', {}, h('thead', {}, h('tr', {}, [L('Chain', 'Сеть'), L('Formula', 'Формула'), design && L('Paper', 'Статья')].filter(Boolean).map((x) => h('th', { scope: 'col' }, x)))),
        h('tbody', {}, rows.map((c) => { const q = pAttack(t, c.T, c.kind), v = design && pub(c), good = v && !v.measured && agrees(q, v);
          return h('tr', {}, h('th', { scope: 'row' }, nameOf(c), h('small', {}, time(c.T))), h('td', {}, share(q)), design ? h('td', {}, v.lt ? L('under ', 'меньше ') : '', v.lt > 0.02 ? `${num(v.lt * 100)}${L('%', '\u00a0%')}` : share(v.lt || v.eq), good ? h('span', { class: 'ok', title: L('matches', 'совпадает') }, '\u00a0✓') : v.measured ? ' *' : '') : null); }))),
      design === 'dec' ? h('p', { class: 'qk-note' }, L('* Not a formula: over a year, 9.8% of Ethereum payments waited 21 s or longer to get into a block.', '* Это не формула: за год 9,8\u00a0% платежей в Ethereum ждали места в блоке 21\u00a0с или дольше.')) : null];
    table.replaceChildren(...parts.filter(Boolean));
  }
  update();
}
