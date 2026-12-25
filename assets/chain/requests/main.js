// /chain/requests/ — ask the network, send, use a contract, check a proof. Every button sends a real JSON-RPC request to the
// network in the worker; what the page shows is what came back.
import * as A from './abi.js';
import * as B from '../core/bytes.js';
import * as K from '../core/block.js';
import * as L from '../core/light.js';

const RU = document.documentElement.lang === 'ru', T = (en, ru) => (RU ? ru : en), $ = (id) => document.getElementById(id);
const h = (tag, at = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(at || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else e.setAttribute(k, v === true ? '' : v); } for (const x of kids.flat()) if (x != null && x !== false) e.append(x.nodeType ? x : String(x)); return e; };
const btn = (text, on, cls = '') => h('button', { type: 'button', class: `qk-btn ${cls}`, onclick: on }, text), code = (t, cls = '') => h('pre', { class: `rq-code ${cls}` }, h('code', {}, t));
const coins = (v, unit = true) => { const s = BigInt(v), a = (s / 10n ** 18n).toString(), f = (s % 10n ** 18n).toString().padStart(18, '0').replace(/0+$/, '').slice(0, 9); return `${RU ? a.replace(/\B(?=(\d{3})+$)/g, ' ') : a.replace(/\B(?=(\d{3})+$)/g, ',')}${f ? (RU ? ',' : '.') + f : ''}${unit ? T(' test coins', ' тестовых монет') : ''}`; };
const short = (x) => `${x.slice(0, 8)}…${x.slice(-6)}`, NAMES = [T('You', 'Ты'), T('Anya', 'Аня'), T('Boris', 'Борис')], ZERO = `0x${'0'.repeat(40)}`;

// ---------- the network
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }), waiting = new Map(); let n = 0, acc = [], height = 0; const onBlock = new Set();
worker.onmessage = ({ data }) => { if (data.id) { const w = waiting.get(data.id); waiting.delete(data.id); if (data.bad) w.no(Error(data.bad)); else w.yes(data.ok); } else if (data.height !== undefined) { const fresh = data.height !== height; height = data.height; status(data.resting); if (fresh) for (const f of onBlock) f(); } };
worker.onerror = () => status(false, T('The network could not start in this browser.', 'В этом браузере сеть не запустилась.'));
const post = (m) => new Promise((yes, no) => { const id = ++n; waiting.set(id, { yes, no }); worker.postMessage({ id, ...m }); });
/** One request. Gives { request, answer } as they went over the line, and `result`; a refusal is thrown with both inside. */
async function ask(method, params = []) { const request = { jsonrpc: '2.0', id: ++n, method, params }, answer = JSON.parse(await post({ text: JSON.stringify(request) })); if (answer.error) throw Object.assign(Error(answer.error.message), { request, answer, code: answer.error.code, data: answer.error.data }); return { request, answer, result: answer.result }; }
const call = async (m, ...p) => (await ask(m, p)).result;
async function receipt(hash) { for (;;) { const r = await call('eth_getTransactionReceipt', hash); if (r) return r; await new Promise((y) => { const f = () => { onBlock.delete(f); y(); }; onBlock.add(f); setTimeout(f, 1000); }); } }
function status(resting, bad) { for (const e of document.querySelectorAll('[data-status]')) { e.classList.toggle('off', !!bad); e.textContent = bad || (height || acc.length ? (resting ? T(`Block ${height}. The network rests until somebody sends something.`, `Блок ${height}. Сеть отдыхает, пока никто ничего не отправляет.`) : T(`Block ${height}. Four validators are working.`, `Блок ${height}. Работают четыре проверяющих.`)) : T('The network is starting…', 'Сеть запускается…')); } }

const guard = async (box, fn) => { box.classList.add('busy'); const all = [...box.querySelectorAll('button')].filter((b) => !b.disabled); for (const b of all) b.disabled = true; try { return await fn(); } finally { box.classList.remove('busy'); for (const b of all) b.disabled = false; } };
const pretty = (v) => { const s = JSON.stringify(v, null, 1); return s.length > 2600 ? `${s.slice(0, 2600)}\n… ${T('and', 'и ещё')} ${s.length - 2600} ${T('more characters', 'знаков')}` : s; };
/** Request and answer side by side, exactly as they are sent. */
const wire = (x) => h('details', { class: 'rq-wire' }, h('summary', {}, T('The request and the answer as a program sees them', 'Запрос и ответ, какими их видит программа')), h('div', { class: 'rq-two' }, h('div', {}, h('h4', {}, T('Request', 'Запрос')), code(pretty(x.request))), h('div', {}, h('h4', {}, T('Answer', 'Ответ')), code(pretty(x.answer)))));

// ---------- 1. ask
const time = (s) => new Date(Number(s) * 1000).toLocaleTimeString(RU ? 'ru' : 'en-GB');
const QUESTIONS = [
  [T('How many blocks are there?', 'Сколько всего блоков?'), () => ask('eth_blockNumber'), (r) => T(`${Number(r)}. A new one comes every three seconds while something is going on.`, `${Number(r)}. Пока что-то происходит, новый появляется каждые три секунды.`)],
  [T('How much is on my account?', 'Сколько у меня на счёте?'), () => ask('eth_getBalance', [acc[0].address, 'latest']), (r) => T(`${coins(r)}. In the answer it is written in the smallest unit: one coin is a 1 with 18 zeros.`, `${coins(r)}. В ответе сумма записана самыми мелкими долями: одна монета — единица с 18 нулями.`)],
  [T('What is in the newest block?', 'Что в последнем блоке?'), () => ask('eth_getBlockByNumber', ['latest', true]), (r) => T(`Block ${Number(r.number)}, made at ${time(r.timestamp)}, payments inside: ${r.transactions.length}.`, `Блок ${Number(r.number)}, создан в ${time(r.timestamp)}, платежей внутри: ${r.transactions.length}.`)],
  [T('Who confirms the blocks?', 'Кто подтверждает блоки?'), () => ask('vq_info'), (r) => T(`${r.validators.length} validators. A block is final when ${r.needed} of them have signed it, each with two signatures at once: ${r.validators[0].scheme}. The second one is made to withstand quantum computers.`, `${r.validators.length} проверяющих. Блок окончательный, когда его подписали ${r.needed} из них, каждый сразу двумя подписями: ${r.validators[0].scheme}. Вторая рассчитана на то, чтобы выдержать квантовый компьютер.`)],
  [T('Who signed the newest block?', 'Кто подписал последний блок?'), () => ask('vq_getFinality', ['latest']), (r) => (r ? T(`Validators ${r.signers.map((i) => i + 1).join(', ')}. This block cannot be taken back any more.`, `Проверяющие ${r.signers.map((i) => i + 1).join(', ')}. Этот блок уже нельзя отменить.`) : T('There is no block yet.', 'Блоков пока нет.'))],
  [T('What does a payment cost?', 'Сколько стоит платёж?'), () => ask('eth_estimateGas', [{ from: acc[0].address, to: acc[1].address, value: '0x1' }]), (r) => T(`${Number(r).toLocaleString('en')} units of work. At the usual price that is 0.000021 test coins.`, `${Number(r).toLocaleString('ru')} единиц работы. По обычной цене это 0,000021 тестовой монеты.`)],
  [T('Something wrong on purpose', 'Спросить неправильно'), () => ask('eth_getBalance', ['0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAeD', 'latest']), () => '', T('One letter of the address is wrong. Capital and small letters of an address are a checksum, so the network notices.', 'В адресе неверна одна буква. Большие и маленькие буквы адреса — это проверка, поэтому сеть замечает опечатку.')],
];
function askStep(root) {
  const out = h('div', { class: 'rq-out', 'aria-live': 'polite' }), box = h('div', { class: 'rq-list' }, QUESTIONS.map(([text, run, say, why]) => btn(text, () => guard(box, async () => { let x; try { x = await run(); out.replaceChildren(h('p', { class: 'qk-say' }, say(x.result)), wire(x)); } catch (e) { out.replaceChildren(h('p', { class: 'qk-say rq-no' }, T('The network refuses: ', 'Сеть отказывает: '), h('q', {}, e.message)), why ? h('p', {}, why) : '', e.request ? wire(e) : ''); } }))));
  const METHODS = ['eth_blockNumber', 'eth_getBalance', 'eth_getTransactionCount', 'eth_getBlockByNumber', 'eth_getLogs', 'eth_call', 'eth_estimateGas', 'eth_feeHistory', 'eth_getCode', 'eth_getTransactionReceipt', 'debug_traceTransaction', 'vq_info', 'vq_getProof', 'evm_increaseTime', 'evm_mine'], line = h('textarea', { rows: 5, spellcheck: 'false', autocapitalize: 'off', 'aria-label': T('Your own request', 'Твой запрос') }), own = h('div', { class: 'rq-out', 'aria-live': 'polite' }), example = { eth_getBalance: () => [acc[0].address, 'latest'], eth_getTransactionCount: () => [acc[0].address, 'latest'], eth_getBlockByNumber: () => ['latest', false], eth_getLogs: () => [{ fromBlock: 'earliest', toBlock: 'latest' }], eth_call: () => [{ to: acc[1].address, data: '0x' }, 'latest'], eth_estimateGas: () => [{ from: acc[0].address, to: acc[1].address, value: '0x1' }], eth_feeHistory: () => ['0x4', 'latest', [50]], eth_getCode: () => [acc[0].address, 'latest'], eth_getTransactionReceipt: () => [lastHash || `0x${'0'.repeat(64)}`], debug_traceTransaction: () => [lastHash || `0x${'0'.repeat(64)}`, { tracer: 'callTracer' }], vq_getProof: () => [acc[0].address], evm_increaseTime: () => [86400] };
  const fill = (m) => { line.value = JSON.stringify({ jsonrpc: '2.0', id: 1, method: m, params: (example[m] || (() => []))() }, null, 1); }, pick = h('select', { 'aria-label': T('Method', 'Метод'), onchange: () => fill(pick.value) }, METHODS.map((m) => h('option', {}, m)));
  const free = h('details', { class: 'rq-free', ontoggle: () => { if (free.open && !line.value) fill('eth_getBalance'), (pick.value = 'eth_getBalance'); } }, h('summary', {}, T('Write a request of your own', 'Написать свой запрос')), h('div', { class: 'rq-own' }, pick, line, btn(T('Send', 'Отправить'), async () => { const t = await post({ text: line.value }); let v = t; try { v = pretty(JSON.parse(t)); } catch { /* shown as it is */ } own.replaceChildren(code(v || T('(no answer: a request without a number gets none)', '(ответа нет: запрос без номера его не получает)'))); }, 'go'), own)); root.replaceChildren(box, out, free);
}

// ---------- 2. send
let lastHash = null;
function sendStep(root) {
  const amount = h('input', { type: 'number', min: 0, max: 900, step: 'any', value: 5, inputmode: 'decimal' }), to = h('select', {}, [1, 2].map((i) => h('option', { value: i }, NAMES[i]))), out = h('div', { class: 'rq-out', 'aria-live': 'polite' }), have = h('p', { class: 'qk-note' });
  const show = async () => { const b = await Promise.all(acc.map((a) => call('eth_getBalance', a.address, 'latest'))); have.textContent = b.map((v, i) => `${NAMES[i]}: ${coins(v, false)}`).join(' · '); };
  const form = h('div', { class: 'rq-form' }, h('label', {}, T('To whom', 'Кому'), to), h('label', {}, T('How many test coins', 'Сколько тестовых монет'), amount), btn(T('Sign and send', 'Подписать и отправить'), () => guard(form, async () => {
    const list = h('ol', { class: 'rq-steps' }), add = (...k) => list.append(h('li', {}, k)); out.replaceChildren(list); let v; try { const [a, f = ''] = String(amount.value).split('.'); v = BigInt(a || 0) * 10n ** 18n + BigInt(f.slice(0, 18).padEnd(18, '0')); } catch { list.replaceChildren(h('li', { class: 'rq-no' }, T('Write a number.', 'Напиши число.'))); return; } const tx = { from: acc[0].address, to: acc[to.value].address, value: `0x${v.toString(16)}` };
    try {
      const s = await ask('eth_signTransaction', [tx]); add(T('Signed. The payment is now ', 'Подписано. Платёж превратился в '), h('b', {}, (s.result.raw.length - 2) / 2), T(' bytes that only your key could have made: ', ' байтов, которые мог создать только твой ключ: '), h('code', {}, `${s.result.raw.slice(0, 42)}…`)); const x = await ask('eth_sendRawTransaction', [s.result.raw]); lastHash = x.result; add(T('Sent. Its number in the network: ', 'Отправлено. Номер платежа в сети: '), h('code', {}, short(x.result)));
      const t0 = performance.now(), r = await receipt(x.result), f = await call('vq_getFinality', r.blockNumber); add(T(`In block ${Number(r.blockNumber)} after ${((performance.now() - t0) / 1000).toFixed(1)} seconds, signed by ${f.signers.length} validators. This is final: there is no way to take it back.`, `В блоке ${Number(r.blockNumber)} через ${((performance.now() - t0) / 1000).toFixed(1).replace('.', ',')} секунды, под ним подписи ${f.signers.length} проверяющих. Это окончательно: отменить уже нельзя.`)); await show(); list.after(wire({ request: x.request, answer: { ...x.answer, receipt: r } }), h('div', { class: 'qk-row' }, btn(T('Send the same bytes again', 'Отправить те же байты ещё раз'), async (e) => { e.target.disabled = true; try { await ask('eth_sendRawTransaction', [s.result.raw]); } catch (err) { e.target.after(h('p', { class: 'qk-say rq-no' }, T('Refused: ', 'Отказ: '), h('q', {}, err.message), T('. Every payment has a number, and each number counts once.', '. У каждого платежа есть номер, и каждый номер действует один раз.'))); } })));
    } catch (e) { add(h('span', { class: 'rq-no' }, T('Refused: ', 'Отказ: '), h('q', {}, e.message))); }
  }), 'go')); root.replaceChildren(form, have, out); show(); refresh.add(show);
}
const refresh = new Set();

// ---------- 3. contracts
const DEFAULTS = (id, now) => { const [me, a, b] = acc.map((x) => x.address), pass = `0x${B.hex(crypto.getRandomValues(new Uint8Array(32)))}`, coin = 10n ** 18n; return { 'file-proof@1': [pass, ZERO], 'safe-deal@1': [pass, me, a, b, ZERO, 18, 10n * coin, now + 7 * 86400, 3, 14, 50], 'pay-in-parts@1': [pass, me, a, ZERO, 18, 2n * coin, 3, now + 3600, 1, true], 'time-capsule@1': [pass, me, now + 86400, ZERO, 0], 'open-token@1': [pass, T('My token', 'Мой токен'), 'MINE', 1000000, me] }[id]; };
const TEXT = {
  'open-token@1': T('A million tokens belong to you. Send some to Anya: function transfer. The amounts are in the smallest units, with 18 zeros.', 'Миллион токенов принадлежит тебе. Отправь немного Ане: функция transfer. Суммы — в самых мелких долях, с 18 нулями.'), 'safe-deal@1': T('You order a job from Anya for 10 coins, Boris decides in a dispute. Begin with pay and give 10 coins along.', 'Ты заказываешь у Ани работу за 10 монет, спор решает Борис. Начни с pay и приложи 10 монет.'), 'pay-in-parts@1': T('Three payments of 2 coins to Anya, one a day, the first in an hour. Begin with fund and give 6 coins along.', 'Три платежа Ане по 2 монеты, по одному в день, первый через час. Начни с fund и приложи 6 монет.'),
  'time-capsule@1': T('Coins you cannot take out before tomorrow. Send some, try takeCoins, then turn the clock forward.', 'Монеты, которые нельзя достать до завтра. Положи несколько, попробуй takeCoins, потом переведи часы вперёд.'), 'file-proof@1': T('Records the fingerprint of a file with the time. Functions stamp and firstStamp.', 'Записывает отпечаток файла вместе со временем. Функции stamp и firstStamp.') };
const COINTAKERS = { 'time-capsule@1': true };
function contractStep(root, templates) {
  const list = h('div', { class: 'rq-list' }), work = h('div', { class: 'rq-work' }); const saved = () => { try { return JSON.parse(localStorage.getItem('veraqis.requests.contract') || 'null'); } catch { return null; } };
  const keep = (v) => { try { localStorage.setItem('veraqis.requests.contract', JSON.stringify(v)); } catch { /* it lasts for this visit */ } };
  for (const id of ['open-token@1', 'safe-deal@1', 'pay-in-parts@1', 'time-capsule@1', 'file-proof@1']) { const t = templates.find((x) => x.id === id); list.append(btn(t.name[RU ? 'ru' : 'en'], () => guard(list, async () => { work.replaceChildren(h('p', { class: 'qk-say' }, T('Launching…', 'Запускаю…'))); try { const now = Number((await call('eth_getBlockByNumber', 'latest', false)).timestamp), hash = await call('eth_sendTransaction', { from: acc[0].address, data: A.launchData(t, DEFAULTS(id, now)) }); lastHash = hash; const r = await receipt(hash); if (r.status !== '0x1') throw Error('status 0'); keep({ id, at: r.contractAddress }); panel(t, r.contractAddress, r); } catch (e) { work.replaceChildren(h('p', { class: 'qk-say rq-no' }, e.message)); } }))); }
  const log = h('ul', { class: 'rq-log', 'aria-live': 'polite' });
  const value = (type, v) => (type === 'address' ? (acc.findIndex((a) => a.address.toLowerCase() === v.toLowerCase()) >= 0 ? NAMES[acc.findIndex((a) => a.address.toLowerCase() === v.toLowerCase())] : v === ZERO ? T('nobody', 'никто') : v) : typeof v === 'boolean' ? (v ? T('yes', 'да') : T('no', 'нет')) : typeof v === 'bigint' ? (v > 10n ** 15n ? `${v} (= ${coins(v, false)})` : v > 1_500_000_000n && v < 4_000_000_000n ? `${v} (= ${new Date(Number(v) * 1000).toLocaleString(RU ? 'ru' : 'en-GB')})` : String(v)) : String(v));
  function panel(t, at, r) {
    const who = h('select', {}, NAMES.map((x, i) => h('option', { value: i }, x))), pay = h('input', { type: 'number', min: 0, step: 'any', value: 0, inputmode: 'decimal' }), fn = h('select', { onchange: () => fields() }), F = t.abi.filter((x) => x.type === 'function'), reads = F.filter((x) => x.stateMutability === 'view' || x.stateMutability === 'pure'), writes = F.filter((x) => !reads.includes(x)), args = h('div', { class: 'rq-args' }), extra = COINTAKERS[t.id] ? [{ name: T('(just send coins)', '(просто отправить монеты)'), send: true, inputs: [], stateMutability: 'payable' }] : [], all = [...extra, ...writes, ...reads];
    fn.append(h('optgroup', { label: T('changes something', 'что-то меняет') }, [...extra, ...writes].map((x) => h('option', { value: all.indexOf(x) }, x.name))), h('optgroup', { label: T('only answers', 'только отвечает') }, reads.map((x) => h('option', { value: all.indexOf(x) }, x.name)))); let inputs = []; const payBox = h('label', {}, T('Coins along', 'Приложить монет'), pay);
    const fields = () => { const f = all[fn.value]; inputs = f.inputs.map((i) => { const e = i.type === 'address' ? h('select', {}, acc.map((a, k) => h('option', { value: a.address, selected: k === 1 }, NAMES[k]))) : i.type === 'bool' ? h('select', {}, h('option', { value: '1' }, T('yes', 'да')), h('option', { value: '' }, T('no', 'нет'))) : h('input', { type: 'text', autocapitalize: 'off', spellcheck: 'false', value: i.type === 'bytes32' ? `0x${B.hex(new Uint8Array(32).fill(0xab))}` : /^uint/.test(i.type) ? (/amount|value/i.test(i.name) ? '5000000000000000000' : '1') : i.type.endsWith('[]') ? `0x${B.hex(new Uint8Array(32).fill(0xcd))}` : '' }); return { i, e }; }); args.replaceChildren(...inputs.map(({ i, e }) => h('label', {}, `${i.name || T('value', 'значение')} (${i.type})`, e))); const read = reads.includes(f); payBox.hidden = f.stateMutability !== 'payable'; go.textContent = read ? T('Ask', 'Спросить') : T('Send', 'Отправить'); };
    const line = (cls, ...k) => log.prepend(h('li', { class: cls }, k.flat())); const go = btn('', () => guard(box, async () => {
      const f = all[fn.value], from = acc[who.value].address, label = `${NAMES[who.value]}: ${f.name}(${inputs.map((x) => (x.i.type === 'address' ? NAMES[acc.findIndex((a) => a.address === x.e.value)] : x.e.value.length > 24 ? `${x.e.value.slice(0, 10)}…` : x.e.value)).join(', ')})`; let data; try { data = f.send ? '0x' : A.callData(f, inputs.map((x) => (x.i.type.endsWith('[]') ? x.e.value.split(/[\s,]+/).filter(Boolean) : x.i.type === 'bool' ? !!x.e.value : x.e.value.trim()))); } catch { line('rq-no', h('b', {}, label), ' — ', T('one of the values does not fit its kind.', 'одно из значений не подходит по виду.')); return; }
      try {
        if (reads.includes(f)) { const x = await ask('eth_call', [{ from, to: at, data }, 'latest']), v = A.decode(f.outputs.map((o) => o.type), B.unhex(x.result)); line('', h('b', {}, label), ' → ', v.map((y, i) => `${f.outputs[i].name ? `${f.outputs[i].name}: ` : ''}${value(f.outputs[i].type, y)}`).join(', ') || '—', wire(x)); return; }
        const [a, d = ''] = String(pay.value || 0).split('.'), v = payBox.hidden ? 0n : BigInt(a || 0) * 10n ** 18n + BigInt(d.slice(0, 18).padEnd(18, '0')); const x = await ask('eth_sendTransaction', [{ from, to: at, data, value: `0x${v.toString(16)}` }]); lastHash = x.result; const y = await receipt(x.result), ev = A.events(t.abi, y.logs); line(y.status === '0x1' ? 'rq-yes' : 'rq-no', h('b', {}, label), y.status === '0x1' ? T(` — done in block ${Number(y.blockNumber)}.`, ` — выполнено в блоке ${Number(y.blockNumber)}.`) : T(' — failed.', ' — не вышло.'), ev.map((q) => h('span', { class: 'rq-ev' }, `${q.name}: ${q.values.map((w) => `${w.name} = ${value(w.type, w.value)}`).join(', ')}`)), wire({ request: x.request, answer: { ...x.answer, receipt: y } }));
      } catch (e) { const name = typeof e.data === 'string' ? A.refusal(t.abi, e.data) : ''; line('rq-no', h('b', {}, label), T(' — the contract refuses', ' — контракт отказывает'), name ? h('span', {}, ': ', h('code', {}, name)) : `: ${e.message}`, '. ', T('Nothing was sent, nothing was paid.', 'Ничего не отправлено и не списано.'), e.request ? wire(e) : ''); } fnFocus();
    }), 'go'), fnFocus = () => {}; const box = h('div', { class: 'rq-form' }, h('label', {}, T('Who', 'Кто'), who), h('label', {}, T('Function', 'Функция'), fn), args, payBox, go), day = btn(T('Turn the clock forward by a day', 'Перевести часы на день вперёд'), () => guard(box, async () => { await call('evm_increaseTime', 86400); await call('evm_mine'); const b = await call('eth_getBlockByNumber', 'latest', false); line('', T('The network says it is now ', 'Теперь в сети '), new Date(Number(b.timestamp) * 1000).toLocaleString(RU ? 'ru' : 'en-GB'), '.'); }));
    log.replaceChildren(); work.replaceChildren(h('div', { class: 'qk-box' }, h('h3', {}, t.name[RU ? 'ru' : 'en']), h('p', {}, TEXT[t.id]), h('p', { class: 'qk-note' }, T('Address: ', 'Адрес: '), h('code', {}, at), r ? T(`. Launched in block ${Number(r.blockNumber)}, ${Number(r.gasUsed).toLocaleString('en')} units of work.`, `. Запущен в блоке ${Number(r.blockNumber)}, ${Number(r.gasUsed).toLocaleString('ru')} единиц работы.`) : ''), box, h('div', { class: 'qk-row' }, day), log, h('details', {}, h('summary', {}, T('The source of this contract', 'Исходный текст контракта')), code(t.source, 'rq-long')))); fields(); if (r) work.scrollIntoView({ block: 'nearest' });
  }
  root.replaceChildren(h('p', {}, T('Choose a contract. It is launched on your network by a real transaction.', 'Выбери контракт. Он запустится в твоей сети настоящим платежом.')), list, work); const old = saved(); if (old) call('eth_getCode', old.at, 'latest').then((c) => { const t = templates.find((x) => x.id === old.id); if (c.length > 2 && t && !work.firstChild) panel(t, old.at, null); }).catch(() => {});
}

// ---------- 4. check it yourself
function proofStep(root) {
  const who = h('select', {}, NAMES.map((x, i) => h('option', { value: i }, x))), out = h('div', { class: 'rq-out', 'aria-live': 'polite' }); let genesis = null;
  const check = (p, leafHex) => {      // everything below uses nothing but the first block and the answer itself
    const lines = [], g = K.decodeGenesis(B.unhex(genesis)), chain = K.chainId(g), hr = new B.Reader(B.unhex(p.header)), head = K.readHeader(hr); hr.end(); const cr = new B.Reader(B.unhex(p.commit)), commit = K.readCommit(cr); cr.end(); const id = K.blockId(head); K.checkCommit(commit, g.validators, chain, { height: head.height, id }); lines.push(T(`${commit.sigs.length} validators signed block ${head.height}. All their signatures fit, checked just now on your device.`, `Блок ${head.height} подписали ${commit.sigs.length} проверяющих. Все подписи подходят, это только что проверено на твоём устройстве.`));
    const a = L.verifyAccount(head.stateRoot, { leaf: B.unhex(leafHex), proof: { ...p.proof, path: p.proof.path.map(B.unhex) } }, B.unhex(p.address)); lines.push(T(`Steps from the account up to the signed block: ${p.proof.path.length}, and every one of them fits.`, `Шагов от счёта до подписанного блока: ${p.proof.path.length}, и каждый сходится.`), T(`So this account really holds ${coins(a.balance)}.`, `Значит, на этом счёте действительно ${coins(a.balance)}.`)); return lines;
  };
  const go = btn(T('Ask and check', 'Спросить и проверить'), () => guard(form, async () => {
    genesis ||= (await call('vq_info')).genesis; const x = await ask('vq_getProof', [acc[who.value].address]), p = x.result, t0 = performance.now(), ls = check(p, p.leaf), ms = performance.now() - t0, res = h('div', {});
    const bad = btn(T('Add a million coins to the answer', 'Приписать в ответ миллион монет'), () => { const b = B.unhex(p.leaf), w = b.slice(28, 60), v = BigInt(`0x${B.hex(w)}`) + 10n ** 24n; b.set(B.unhex(v.toString(16).padStart(64, '0')), 28); try { check(p, B.hex(b)); res.replaceChildren(h('p', { class: 'qk-say rq-no' }, '???')); } catch { res.replaceChildren(h('p', { class: 'qk-say rq-no' }, T('Caught. The changed account no longer leads to the block that the validators signed.', 'Поймано. Изменённый счёт больше не приводит к блоку, который подписали проверяющие.'))); } });
    out.replaceChildren(h('ol', { class: 'rq-steps rq-steps--ok' }, ls.map((s) => h('li', {}, s))), h('p', { class: 'qk-note' }, T(`The answer has ${Math.round(JSON.stringify(x.answer).length / 2048)} KB, the check took ${Math.round(ms)} ms.`, `В ответе ${Math.round(JSON.stringify(x.answer).length / 2048)} КБ, проверка заняла ${Math.round(ms)} мс.`)), h('div', { class: 'qk-row' }, bad), res, wire(x));
  }), 'go'), form = h('div', { class: 'rq-form' }, h('label', {}, T('Whose account', 'Чей счёт'), who), go); root.replaceChildren(form, out);
}

// ---------- 5. your own program
function codeStep(root) {
  const key = acc[0].key, C = {
    [T('In the terminal', 'В терминале')]: `# Node.js 20 or newer; unpack the archive first
node veraqis-test-chain/chain/node/node.mjs --data my-chain

curl http://127.0.0.1:5651 -d '{"jsonrpc":"2.0","id":1,
  "method":"eth_blockNumber","params":[]}'`,
    ethers: `import { ethers } from 'ethers';
const net = new ethers.JsonRpcProvider('http://127.0.0.1:5651');
const [a] = await net.send('vq_accounts', []);        // open test keys
const me = new ethers.Wallet(a.key, net);
const tx = await me.sendTransaction({ to: me.address, value: 1n });
console.log(await tx.wait());`,
    viem: `import { createPublicClient, defineChain, http } from 'viem';
const veraqis = defineChain({ id: 5651001, name: 'VERAQIS test',
  nativeCurrency: { name: 'test coin', symbol: 'VQT', decimals: 18 },
  rpcUrls: { default: { http: ['http://127.0.0.1:5651'] } } });
const net = createPublicClient({ chain: veraqis, transport: http() });
console.log(await net.getBlockNumber());`,
    Hardhat: `// hardhat.config.js
networks: { veraqis: { url: 'http://127.0.0.1:5651' } }

npx hardhat run scripts/deploy.js --network veraqis`,
    Foundry: `forge create src/My.sol:My --broadcast \\
  --rpc-url http://127.0.0.1:5651 --private-key <key from the start of the node>
cast block latest --rpc-url http://127.0.0.1:5651`,
    MetaMask: T(`Settings → Networks → Add a network
RPC URL   http://127.0.0.1:5651
Chain ID  5651001
Symbol    VQT
Import only the open test keys that the node shows at its start.`, `Настройки → Сети → Добавить сеть
RPC URL   http://127.0.0.1:5651
Chain ID  5651001
Символ    VQT
Импортируй только открытые тестовые ключи, которые узел показал при запуске.`),
    [T('On a web page', 'На веб-странице')]: `import { startNetwork } from 'https://veraqis.tech/assets/chain/provider.js';
const net = await startNetwork();            // a whole network in the tab
await net.request({ method: 'eth_blockNumber' });
// ethers: new ethers.BrowserProvider(net)   viem: custom(net)`,
  }; const show = code(''), tabs = h('div', { class: 'rq-tabs', role: 'group', 'aria-label': T('Program', 'Программа') }, Object.keys(C).map((k) => h('button', { type: 'button', onclick: () => pick(k) }, k))), pick = (k) => { for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.textContent === k)); show.firstChild.textContent = C[k]; copy.textContent = T('Copy', 'Скопировать'); }, copy = btn(T('Copy', 'Скопировать'), () => navigator.clipboard?.writeText(show.textContent).then(() => { copy.textContent = T('Copied', 'Скопировано'); })); root.replaceChildren(tabs, show, h('div', { class: 'qk-row' }, h('a', { class: 'qk-btn go', href: '/assets/chain/veraqis-test-chain.zip', download: true }, T('Download the network', 'Скачать сеть')), copy)); pick(Object.keys(C)[0]); void key;
}

// ---------- start
const LOAD = { ask: askStep, send: sendStep, contract: contractStep, proof: proofStep, code: codeStep };
status(false); (async () => {
  try {
    const [r, { templates }] = await Promise.all([post({ open: 'any' }), fetch('/assets/contracts/templates.json').then((x) => x.json())]); acc = await call('vq_accounts'); height = Number(await call('eth_blockNumber')); status(false); const note = $('rq-kept'); if (r.kept && note) { note.hidden = false; note.querySelector('span').textContent = T(`Your network from last time is back: ${r.kept} blocks, all checked again.`, `Твоя прошлая сеть на месте: ${r.kept} блоков, все проверены заново.`); note.querySelector('button').onclick = async () => { await post({ open: 'fresh' }); try { localStorage.removeItem('veraqis.requests.contract'); } catch { /* nothing kept */ } location.reload(); }; }
    for (const [id, f] of Object.entries(LOAD)) { const e = $(`rq-${id}`); if (e) f(e, templates); }
  } catch (e) { status(false, T('The network could not start: ', 'Сеть не запустилась: ') + e.message); }
})();
