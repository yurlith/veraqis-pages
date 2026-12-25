// Scene 4: where the public key is visible, and why Grover's search is the weaker attack.
import { L, num, share, plural, h, go, alt, say, pick, slider } from './ui.js';
import { start, step, best, classicAverage, parallel } from './grover.js';

const ITEMS = [
  ['open', L('Bitcoin from 2009–2010, never moved', 'Биткоины 2009–2010 годов, которые не трогали'), L('Early coins were locked to the public key itself (P2PK). It has been readable in the chain for over 15 years.', 'Первые монеты привязывали прямо к открытому ключу (P2PK). Он лежит в сети на виду больше 15 лет.')],
  ['open', L('An address used a second time', 'Адрес, с которого уже платили'), L('The first payment out of an address shows its public key. Everything that arrives there later is guarded by a key anyone can read.', 'Первый же платёж с адреса показывает его открытый ключ. Всё, что придёт туда потом, охраняет ключ, который видит любой.')],
  ['open', L('A Bitcoin Taproot address (bc1p…)', 'Адрес Bitcoin Taproot (bc1p…)'), L('Taproot writes the public key straight into the address. BIP-360 wants to change exactly this.', 'Taproot пишет открытый ключ прямо в адрес. Именно это хочет изменить BIP-360.')],
  ['open', L('The key of a validator', 'Ключ валидатора'), L('Validators sign blocks in networks without mining. They sign all day long, so their keys are always visible.', 'Валидаторы подписывают блоки в сетях без майнинга. Они делают это весь день, поэтому их ключи всегда на виду.')],
  ['part', L('A fresh address, nothing sent yet', 'Новый адрес, с которого ещё не платили'), L('Only a hash is visible: a short fingerprint that cannot be turned back into the key. The key appears when you pay, and then the race of scene 3 begins.', 'Виден только хеш — короткий отпечаток, из которого ключ не восстановить. Ключ появится, когда ты заплатишь, и тогда начнётся гонка из сцены 3.')],
  ['safe', L('Old blocks and mining', 'Старые блоки и майнинг'), L('They rest on hashes, not on public keys. Shor’s algorithm finds nothing here; what is left is Grover’s search below.', 'Они держатся на хешах, а не на открытых ключах. Алгоритму Шора здесь не за что зацепиться; остаётся поиск Гровера — он ниже.')],
];
const VERDICT = { open: L('Key visible: at risk', 'Ключ виден: под ударом'), part: L('Hidden until you pay', 'Скрыт, пока не платишь'), safe: L('Not a target', 'Не цель') };

export function exposed(el) {
  const msg = say(L('Where could a thief start years before you notice? Press each item.', 'Где вор мог бы начать за годы до того, как ты заметишь? Нажми на каждый пункт.'));
  let seen = 0;
  const rows = ITEMS.map(([v, name, why]) => {
    const chip = h('span', { class: `qk-chip ${v}` }, VERDICT[v]), text = h('p', { hidden: true }, chip, why);
    const b = h('button', { type: 'button', 'aria-expanded': 'false', onclick: () => { const open = text.hidden; if (open && !b.dataset.seen) { b.dataset.seen = '1'; seen++; } text.hidden = !open; b.setAttribute('aria-expanded', String(open)); msg.textContent = open ? `${name}: ${VERDICT[v]}.` + (seen === ITEMS.length ? L(' That was all six: four of them show the key.', ' Это все шесть: в четырёх ключ на виду.') : '') : msg.textContent; } }, name);
    return h('li', { class: v }, b, text);
  });
  el.append(msg, h('ul', { class: 'qk-list' }, rows));
}

export function grover(el) {
  let N = 64, v, k = 0, target = 0;
  const bars = h('div', { class: 'qk-boxes', role: 'img' }), msg = say(''), one = go(L('One Grover step', 'Один шаг Гровера'), () => { step(v, target); k++; show(); }), again = alt(L('Start over', 'Сначала'), reset);
  const size = pick(L('How many boxes', 'Сколько коробок'), [16, 64, 256].map((n) => [n, String(n)]), N, (n) => { N = n; reset(); });
  const m = slider({ label: L('Machines working together', 'Сколько машин работают вместе'), min: 0, max: 40, value: 20, format: (x) => num(Math.round(10 ** (x / 10))), oninput: team });
  const ra = h('i', { class: 'plain' }), rb = h('i', { class: 'thief' }), ta = h('b'), tb = h('b');
  function reset() { v = start(N); k = 0; target = Math.floor(Math.random() * N); bars.replaceChildren(...Array.from({ length: N }, (_, i) => h('div', { class: i === target ? 'prize' : '' }, h('i')))); bars.className = `qk-boxes n${N}`; show(); }
  function show() {
    const p = v[target] ** 2, b = best(N); [...bars.children].forEach((c, i) => { c.firstChild.style.height = `${100 * Math.abs(v[i])}%`; });
    const steps = `${k} ${L(k === 1 ? 'step' : 'steps', plural(k, 'шаг', 'шага', 'шагов'))}`;
    msg.textContent = !k ? L(`One box out of ${N} holds the prize, and all are equally likely. Opening them one by one takes ${num(classicAverage(N), 1)} tries on average.`, `В одной из ${N} коробок лежит приз, и все одинаково вероятны. Если открывать по одной, нужно в среднем ${num(classicAverage(N), 1)} попытки.`)
      : k < b ? L(`After ${steps} the right box is found with a chance of ${share(p)}. Keep going.`, `После ${k} ${plural(k, 'шага', 'шагов', 'шагов')} нужная коробка найдётся с вероятностью ${share(p)}. Продолжай.`)
        : k === b ? L(`${steps} and the chance is ${share(p)}: the best moment to look. That is about three quarters of √${N}: a real gain, but no instant break.`, `${steps} — и вероятность ${share(p)}: самое время открыть. Это около трёх четвертей от √${N}: выигрыш настоящий, но не мгновенный взлом.`)
          : L(`Too far: the chance has moved to ${share(p)}. Grover’s search must stop at the right moment.`, `Перебор: теперь вероятность ${share(p)}. Поиск Гровера надо остановить вовремя.`);
    bars.setAttribute('aria-label', L(`${N} boxes; chance of the right one ${share(p)}`, `${N} коробок; вероятность нужной ${share(p)}`));
  }
  function team(x) { const q = parallel(Math.round(10 ** (x / 10))); ra.style.width = '100%'; rb.style.width = `${(100 * q.grover) / q.ordinary}%`; ta.textContent = `×${num(q.ordinary)}`; tb.textContent = `×${num(q.grover, q.grover < 10 ? 1 : 0)}`; }
  el.append(h('div', { class: 'qk-two even' }, h('div', { class: 'qk-side' }, size, bars, h('p', { class: 'qk-note' }, L('The bar in each box is the strength of its wave; the chance is its square. The machine does not know which box is framed.', 'Столбик в коробке — сила её волны, вероятность — это её квадрат. Машина не знает, какая коробка в рамке.')), h('div', { class: 'qk-row' }, one, again), msg),
    h('div', { class: 'qk-side' }, h('h4', {}, L('Adding machines helps little', 'От новых машин толку мало')), m, h('div', { class: 'qk-bar' }, h('span', {}, L('Ordinary computers get faster by', 'Обычные компьютеры ускоряются в')), h('div', {}, ra), ta), h('div', { class: 'qk-bar' }, h('span', {}, L('Grover machines get faster by', 'Машины Гровера ускоряются в')), h('div', {}, rb), tb),
      h('p', { class: 'qk-note' }, L('Grover’s steps must run one after another. Splitting the search over 10,000 machines makes it only 100 times faster, and it is proven that no trick does better.', `Шаги Гровера идут строго друг за другом. Если разделить поиск на ${num(10000)} машин, он ускорится лишь в 100 раз, и доказано, что лучше не выйдет.`)))));
  reset(); team(20);
}
