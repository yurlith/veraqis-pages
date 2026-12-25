// VERAQIS test chain — four contracts played through step by step. The contracts are the templates of the VERAQIS contract
// builder; every step is a real transaction on the live test network of the page.
import { concat, hex, unhex, utf8, Writer } from '../core/bytes.js';
import { hash } from '../core/crypto.js';
import { keccak_256 } from '../vendor/crypto.js';
import { VQT } from '../core/net.js';

const word = (v) => new Writer().u256(BigInt(v)).done(), arg = (a) => concat(new Uint8Array(12), a), bytesArg = (b) => concat(word(b.length), b, new Uint8Array((32 - (b.length % 32)) % 32));
/** ABI encoding for the few types that appear here: numbers, addresses, 32 bytes, truth values and text. */
export function encode(types, values) { const head = [], tail = []; let at = 32 * types.length; types.forEach((t, i) => { const v = values[i]; if (t === 'string') { head.push(word(at)); const b = bytesArg(utf8(v)); tail.push(b); at += b.length; } else head.push(t === 'address' ? arg(v) : t === 'bytes32' ? v : word(v === true ? 1 : v || 0)); }); return concat(...head, ...tail); }
export const selector = (name, types) => keccak_256(utf8(`${name}(${types.join(',')})`)).slice(0, 4);
export function callData(abi, name, values = []) { const f = abi.find((x) => x.type === 'function' && x.name === name), types = f.inputs.map((i) => i.type); return concat(selector(name, types), encode(types, values)); }
export function launchData(t, values) { return concat(unhex(t.bytecode), encode(t.abi.find((x) => x.type === 'constructor').inputs.map((i) => i.type), values)); }
/** The name of the refusal a contract gave. */
export function refusal(abi, output) { if (!output || output.length < 4) return ''; const s = hex(output.slice(0, 4)); return abi.find((x) => x.type === 'error' && hex(selector(x.name, x.inputs.map((i) => i.type))) === s)?.name || ''; }
export const REFUSALS = {
  NothingToWithdraw: ['Забирать пока нечего.', 'There is nothing to withdraw yet.'], StillLocked: ['Ещё рано: дата не наступила.', 'Too early: the date has not come.'], ERC20InsufficientBalance: ['Столько токенов на счёте нет.', 'The account does not hold that many tokens.'], AlreadyStamped: ['Этот отпечаток уже отмечен.', 'This fingerprint is already stamped.'], OnlyFor: ['Это может только тот, кого назвали при запуске контракта.', 'Only the person named when the contract was launched may do this.'], WrongStage: ['Сейчас этот шаг невозможен.', 'This step is not possible now.'], WrongAmount: ['Неверная сумма.', 'Wrong amount.'], TooEarly: ['Слишком рано.', 'Too early.'], TooLate: ['Слишком поздно.', 'Too late.'],
};
export const fingerprint = async (text) => new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(text)));
const NONE = new Uint8Array(20), DAY = 86400, passport = (x) => hash('VQ/scene/1', utf8(x)), num = (b) => { let v = 0n; for (const x of b) v = (v << 8n) | BigInt(x); return v; };

/** who: 'me', 'anya', 'boris'. `refuse` marks the steps that must fail. ctx = { who: address, now (seconds), text }. */
export const SCENES = [
  { id: 'deal', template: 'safe-deal@1', ru: ['Безопасная сделка', 'Ты заказываешь у Ани логотип за 10 монет. Деньги лежат в контракте, пока ты не примешь работу. Борис — арбитр на случай спора.'], en: ['Safe deal', 'You order a logo from Anya for 10 coins. The money waits in the contract until you accept the work. Boris is the arbiter if you argue.'],
    values: (c) => [passport('deal'), c.me, c.anya, c.boris, NONE, 18, 10n * VQT, c.now + 7 * DAY, 3, 14, 50], steps: [
      { who: 'me', call: 'pay', value: 10n * VQT, ru: ['Внести 10 монет', 'Монеты ушли с твоего счёта, но к Ане ещё не попали. Они в контракте.'], en: ['Pay in 10 coins', 'The coins have left your account but have not reached Anya. The contract holds them.'] },
      { who: 'anya', call: 'withdraw', refuse: true, ru: ['Аня пробует забрать сразу', 'Контракт отказал: работа ещё не принята.'], en: ['Anya tries to take them at once', 'The contract refused: the work has not been accepted.'] },
      { who: 'anya', call: 'deliver', args: () => [passport('logo.svg')], ru: ['Аня сдаёт работу', 'В контракт записан отпечаток файла. Теперь нельзя сказать, что сдавали что-то другое.'], en: ['Anya hands in the work', 'The fingerprint of the file is in the contract. Nobody can claim later that it was a different file.'] },
      { who: 'me', call: 'accept', ru: ['Принять работу', 'Теперь монеты Анины, но лежат ещё в контракте.'], en: ['Accept the work', 'Now the coins belong to Anya, though the contract still holds them.'] },
      { who: 'anya', call: 'withdraw', ru: ['Аня забирает деньги', 'Готово. Никому из вас не пришлось верить другому на слово.'], en: ['Anya withdraws the money', 'Done. Neither of you had to take the other’s word for it.'] }] },
  { id: 'proof', template: 'file-proof@1', text: true, ru: ['Доказательство файла', 'Напиши что угодно. В сеть попадёт только отпечаток, 64 знака: по нему нельзя прочитать текст, но можно доказать, что он уже был.'], en: ['File proof', 'Write anything. Only a fingerprint of 64 characters goes into the network: nobody can read the text from it, but it proves the text already existed.'],
    values: () => [passport('proof'), NONE], steps: [
      { who: 'me', call: 'stamp', args: (c) => [c.print], ru: ['Записать отпечаток', 'Отпечаток записан вместе со временем блока.'], en: ['Record the fingerprint', 'The fingerprint is recorded with the time of the block.'] },
      { who: 'anya', call: 'stamp', args: (c) => [c.print], ru: ['Аня записывает тот же текст позже', 'Можно, но у её записи время позже. Первый — ты.'], en: ['Anya records the same text later', 'She may, but her entry has a later time. You were first.'] },
      { who: 'me', call: 'stamp', refuse: true, args: (c) => [c.print], ru: ['Переписать свою дату', 'Контракт отказал: дату нельзя изменить даже автору.'], en: ['Change your own date', 'The contract refused: not even the author can change the date.'] }],
    look: (c) => ({ call: 'firstStamp', args: [c.print], say: (o, date) => ({ ru: `Первым этот текст записал ${hex(o.slice(12, 32)) === hex(c.me) ? 'ты' : 'кто-то другой'}, ${date(num(o.slice(32, 64)))}.`, en: `${hex(o.slice(12, 32)) === hex(c.me) ? 'You were' : 'Somebody else was'} the first to record this text, ${date(num(o.slice(32, 64)))}.` }) }) },
  { id: 'capsule', template: 'time-capsule@1', ru: ['Капсула времени', 'Отложи 5 монет на 30 дней так, чтобы не достать раньше даже самому.'], en: ['Time capsule', 'Put 5 coins aside for 30 days so that not even you can take them earlier.'],
    values: (c) => [passport('capsule'), c.me, c.now + 30 * DAY, NONE, 0], steps: [
      { who: 'me', send: true, value: 5n * VQT, ru: ['Положить 5 монет', 'Просто платёж на адрес контракта.'], en: ['Put in 5 coins', 'An ordinary payment to the address of the contract.'] },
      { who: 'me', call: 'takeCoins', refuse: true, ru: ['Достать прямо сейчас', 'Контракт отказал и назвал дату. Монеты остались внутри.'], en: ['Take them out now', 'The contract refused and named the date. The coins stay inside.'] },
      { who: 'anya', call: 'takeCoins', refuse: true, ru: ['Аня пробует достать', 'Ей нельзя ни сейчас, ни потом: она не хозяйка капсулы.'], en: ['Anya tries to take them', 'She may not, neither now nor later: the capsule is not hers.'] }] },
  { id: 'token', template: 'open-token@1', ru: ['Токен без хозяина', 'Выпусти 1000 клубных баллов. После запуска никто не сможет допечатать ещё, даже ты.'], en: ['Token without an owner', 'Issue 1,000 club points. After the launch nobody can print more, not even you.'],
    values: (c) => [passport('token'), 'Club Points', 'CLUB', 1000, c.me], steps: [
      { who: 'me', call: 'transfer', args: (c) => [c.anya, 100n * VQT], ru: ['Подарить Ане 100 баллов', 'Баллы — это просто запись в памяти контракта: у тебя 900, у Ани 100.'], en: ['Give Anya 100 points', 'Points are just an entry in the memory of the contract: you have 900, Anya has 100.'] },
      { who: 'anya', call: 'transfer', refuse: true, args: (c) => [c.boris, 5000n * VQT], ru: ['Аня отправляет Борису 5000', 'Контракт отказал: у неё только 100.'], en: ['Anya sends Boris 5,000', 'The contract refused: she only has 100.'] },
      { who: 'anya', call: 'transfer', args: (c) => [c.boris, 40n * VQT], ru: ['Аня отправляет Борису 40', 'Теперь у Ани 60, у Бориса 40, у тебя 900. Всего по-прежнему 1000.'], en: ['Anya sends Boris 40', 'Now Anya has 60, Boris 40 and you 900. Still 1,000 in total.'] }] },
];
