// Scene 5: new signatures, what they cost, and when to start.
import { L, num, plural, h, go, say, pick, slider, tile, stage } from './ui.js';
import { SCHEMES, BODY, paymentBytes, perBlock, holds, mosca } from './sizes.js';

const NAMES = { classic: L('Today: Ed25519', 'Сегодня: Ed25519'), pq: L('New: ML-DSA-65', 'Новая: ML-DSA-65'), both: L('Both together', 'Обе вместе') };
const bytes = (n) => `${num(n)} ${L(n === 1 ? 'byte' : 'bytes', plural(n, 'байт', 'байта', 'байт'))}`;
const times = (x) => L(`${num(x, 1)} times`, `${num(x, 1)} раза`);

export function price(el) {
  let scheme = 'classic', block = 1;
  const msg = say(L('This is a payment today. Now make it safe against a quantum computer.', 'Так выглядит платёж сегодня. Теперь защити его от квантового компьютера.'));
  const btn = go(L('Add a post-quantum signature', 'Добавить постквантовую подпись'), () => { scheme = scheme === 'both' ? 'classic' : 'both'; choose.set(scheme); show(true); });
  const choose = pick(L('Signature on the payment', 'Подпись на платеже'), Object.keys(SCHEMES).map((s) => [s, NAMES[s]]), scheme, (s) => { scheme = s; show(true); });
  const parts = ['body', 'key', 'sig'].map((c) => h('i', { class: c })), strip = h('div', { class: 'qk-strip', role: 'img' }, parts), total = h('p', { class: 'qk-sum' });
  const n = tile(L('Payments in one block', 'Платежей в одном блоке')), need = tile(L('Block for as many as today', 'Блок, чтобы влезло как сегодня'));
  const size = slider({ label: L('Block size', 'Размер блока'), min: 1, max: 8, step: 1, value: 1, format: (v) => `${num(v)} ${L('MB', 'МБ')}`, oninput: (v) => { block = v; show(); } });
  const tiles = stage((ctx, W, d) => { // every rectangle is one payment, drawn to scale
    const c = perBlock(scheme, block * 1e6), root = Math.sqrt(c); let cols = 1, waste = Infinity;
    for (let k = Math.ceil(root * 0.75); k <= root * 1.35; k++) { const x = k * Math.ceil(c / k) - c + Math.abs(k - root) / root; if (x < waste) { waste = x; cols = k; } } // nearly square pieces, little empty space
    const rows = Math.ceil(c / cols), w = W / cols, ht = W / rows, g = Math.max(0.5 * d, Math.min(2 * d, w * 0.14));
    ctx.clearRect(0, 0, W, W); ctx.fillStyle = scheme === 'classic' ? '#6238dd' : scheme === 'pq' ? '#0f9f83' : '#3b6bb0';
    for (let i = 0; i < c; i++) ctx.fillRect((i % cols) * w + g / 2, Math.floor(i / cols) * ht + g / 2, w - g, ht - g);
  });
  function show(talk) {
    const s = SCHEMES[scheme], all = paymentBytes(scheme), c = perBlock(scheme, block * 1e6), base = paymentBytes('classic'), full = paymentBytes('both');
    [BODY, s.key, s.sig].forEach((x, i) => { parts[i].style.width = `${(100 * x) / full}%`; });
    strip.setAttribute('aria-label', L(`Payment ${BODY}, public key ${s.key}, signature ${s.sig} bytes`, `Платёж ${BODY}, открытый ключ ${s.key}, подпись ${s.sig} байт`));
    total.replaceChildren(h('b', {}, bytes(all)), ` = ${BODY} + ${num(s.key)} + ${num(s.sig)}`);
    n.set(num(c)); need.set(`${num((perBlock('classic', block * 1e6) * all) / 1e6, 1)} ${L('MB', 'МБ')}`);
    tiles.setAttribute('aria-label', L(`One block drawn as a square with ${num(c)} equal pieces, one per payment.`, `Блок в виде квадрата из ${num(c)} равных частей, по одной на платёж.`)); tiles.redraw();
    btn.textContent = scheme === 'both' ? L('Back to today’s signature', 'Вернуть сегодняшнюю подпись') : L('Add a post-quantum signature', 'Добавить постквантовую подпись');
    if (talk) msg.textContent = scheme === 'classic' ? L('Small and fast, but a large quantum computer could forge this signature.', 'Маленькая и быстрая, но большой квантовый компьютер смог бы её подделать.')
      : L(`${scheme === 'both' ? 'Now a thief must break two signatures built on different mathematics.' : 'No quantum attack on this signature is known.'} The price: the payment is ${times(all / base)} larger, and a block holds ${num(c)} instead of ${num(perBlock('classic', block * 1e6))}.`, `${scheme === 'both' ? 'Теперь вору надо взломать две подписи, устроенные по-разному.' : 'Квантовая атака на эту подпись неизвестна.'} Цена: платёж больше в ${times(all / base)}, а в блок влезает ${num(c)} вместо ${num(perBlock('classic', block * 1e6))}.`);
  }
  el.append(h('div', { class: 'qk-two' }, h('figure', { class: 'qk-fig light small' }, tiles, h('figcaption', {}, L('One block. Every piece is one payment.', 'Один блок. Каждая часть — один платёж.'))),
    h('div', { class: 'qk-side' }, h('div', { class: 'qk-row' }, btn), msg, choose, strip, h('p', { class: 'qk-legend' }, h('span', { class: 'body' }, L('payment', 'сам платёж')), h('span', { class: 'key' }, L('public key', 'открытый ключ')), h('span', { class: 'sig' }, L('signature', 'подпись'))), total, h('div', { class: 'qk-tiles' }, n, need), size)));
  show();
}

export function broken(el) {
  const st = { classic: false, pq: false }, msg = say('');
  const box = (k, text) => h('label', { class: 'qk-switch' }, h('input', { type: 'checkbox', onchange: (e) => { st[k] = e.target.checked; show(); } }), h('span', {}, text));
  const rows = Object.keys(SCHEMES).map((s) => { const v = h('b', {}); return Object.assign(h('li', {}, h('span', {}, NAMES[s]), v), { s, v }); });
  function show() {
    for (const r of rows) { const good = holds(r.s, st); r.className = good ? 'yes' : 'no'; r.v.textContent = good ? L('✓ still safe', '✓ держится') : L('✗ can be forged', '✗ можно подделать'); }
    const b = st.classic + 2 * st.pq;
    msg.textContent = [L('Nothing is broken: all three hold.', 'Ничего не взломано: держатся все три.'), L('Today’s signature falls. The new one and the pair still hold.', 'Сегодняшнюю подпись взломали. Новая и пара держатся.'), L('The new scheme is young, so this can happen too. The pair still holds.', 'Новая схема молода, так что бывает и такое. Пара держится.'), L('Only when both fall does the pair fall.', 'Пару можно подделать, только когда взломаны обе подписи.')][b];
  }
  el.append(box('classic', L('A quantum computer breaks Ed25519', 'Квантовый компьютер взломал Ed25519')), box('pq', L('Somebody finds a flaw in ML\u2011DSA\u201165', 'Кто-то нашёл слабость в ML\u2011DSA\u201165')), h('ul', { class: 'qk-hold' }, rows), msg);
  show();
}

export function plan(el) {
  const val = { x: 10, y: 5, z: 10 }, msg = say(''), y = (v) => `${v} ${L(v === 1 ? 'year' : 'years', plural(v, 'год', 'года', 'лет'))}`;
  const bx = h('i', { class: 'x' }), by = h('i', { class: 'y' }), bz = h('i', { class: 'z' }), S = 50;
  const mk = (k, label, max) => slider({ label, min: 0, max, value: val[k], format: y, oninput: (v) => { val[k] = v; show(); } });
  el.append(h('div', { class: 'qk-two even' }, h('div', { class: 'qk-side' }, mk('x', L('x: how long the coins must stay safe', 'x: сколько лет монеты должны быть в безопасности'), 25), mk('y', L('y: how long the change to new signatures takes', 'y: сколько займёт переход на новые подписи'), 15), mk('z', L('z: years until the attacking machine exists', 'z: через сколько лет появится такая машина'), 40)),
    h('div', { class: 'qk-side' }, h('div', { class: 'qk-mosca' }, h('span', {}, 'x + y'), h('div', {}, bx, by), h('span', {}, 'z'), h('div', {}, bz)), msg)));
  function show() {
    const { late, gap } = mosca(val.x, val.y, val.z); bx.style.width = `${(100 * val.x) / S}%`; by.style.width = `${(100 * val.y) / S}%`; bz.style.width = `${(100 * val.z) / S}%`; el.classList.toggle('late', late);
    msg.textContent = late ? L(`${val.x} + ${val.y} is more than ${val.z}: you are ${y(gap)} late. The change should have started already.`, `${val.x} + ${val.y} больше, чем ${val.z}: опоздание на ${y(gap)}. Переходить надо было раньше.`)
      : gap === 0 ? L(`${val.x} + ${val.y} = ${val.z}: start today, there is no reserve.`, `${val.x} + ${val.y} = ${val.z}: начинать надо сегодня, запаса нет.`) : L(`${val.x} + ${val.y} is less than ${val.z}: there is a reserve of ${y(-gap)}.`, `${val.x} + ${val.y} меньше, чем ${val.z}: запас ${y(-gap)}.`);
  }
  show();
}
