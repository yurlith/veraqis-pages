// What stands under the questions of the course "The mathematics of recovery".
import * as R from '../tools-rescue.js';
import { tray, nibbles, hooks, gate } from '../tools.js';
import { clock, mult } from '../tools-crypto.js';
const el = (e) => ({ el: e.el || e }), B = (t) => t.split(' ').map((x) => parseInt(x, 16));
export const tasks = {}, code = {}; const T = (o) => Object.assign(tasks, o);

/* ---------------------------------------------------------------- 1 bits and bytes */
const lit = (bits, hint) => (L) => el(tray(L, { prices: [8, 4, 2, 1], given: [...bits], lamps: true, hint: hint(L) }));
T({
  'bits-and-bytes/t7': lit('0011', (L) => L('Turn on the lamps that have a 1 above them. Their prices stand below.', 'Зажги лампочки, над которыми стоит 1. Цена каждой написана под ней.')),
  'bits-and-bytes/t8': lit('0110', (L) => L('Turn on the lamps that have a 1 above them. The prices are added up.', 'Зажги лампочки, над которыми стоит 1. Цены сложатся.')),
  'bits-and-bytes/t9': (L) => el(hooks(L, { from: 10, letters: 'ABCDEF', names: false, hint: L('After 9 every number gets a letter. Turn over the plate you need.', 'После 9 у каждого числа своя буква. Переверни нужную табличку.') })),
  'bits-and-bytes/t1': (L) => el(nibbles(L, '01010000', L('Press the lamps that are on. Each group of four is counted on its own.', 'Нажми на горящие лампочки. Каждая четвёрка считается отдельно.'))),
  'bits-and-bytes/t2': (L) => el(R.hexWheels(L, 2, L('Set the wheels to 4B. The price of each place stands above it.', 'Набери на колёсиках 4B. Над каждым знаком написана цена его места.'))),
  'bits-and-bytes/t6': (L) => el(tray(L, { prices: [128, 64, 32, 16, 8, 4, 2, 1], lamps: true, hint: L('Turn on all eight lamps and watch the sum.', 'Зажги все восемь лампочек и следи за суммой.') })),
  'bits-and-bytes/t3': (L) => el(R.dump(L, [[L('file 1', 'файл 1'), B('50 4B 03 04')], [L('file 2', 'файл 2'), B('25 50 44 46')], [L('file 3', 'файл 3'), B('89 50 4E 47')], [L('file 4', 'файл 4'), B('FF D8 FF E0')]], L('Press the bytes to read them as characters. Phil Katz invented ZIP and put his initials at the start.', 'Нажимай на байты и читай их как символы. ZIP придумал Фил Кац (Phil Katz), и в начало он поставил свои инициалы.'))),
  'bits-and-bytes/t4': (L) => el(R.ascii(L, B('41 55 52 4F 52 41'), { hint: L('The first digit of a code chooses the line, the second chooses the letter. Read the label byte by byte.', 'Первая цифра кода выбирает строку, вторая выбирает букву. Прочитай бирку байт за байтом.') })),
  'bits-and-bytes/t5': (L) => el(R.hexWheels(L, 4, L('Set the wheels to 0100. The price of each place stands above it.', 'Набери на колёсиках 0100. Над каждым знаком написана цена его места.'))),
});
/* ---------------------------------------------------------------- 2 XOR and parity */
const odd = (L) => L('Press each column. An odd number of lamps lights the lamp below, an even number leaves it dark.', 'Нажми на каждый столбик. Если в нём горит нечётное число ламп, нижняя загорится, если чётное — нет.');
const disks = (rows, names, result, hint = odd) => (L) => el(R.stripe(L, rows, { names: names(L), result: result(L), hint: hint(L) }));
const disk = (L, n) => L(`disk ${n}`, `диск ${n}`), par = (L) => L('parity', 'чётность');
/** One equation, two lost disks: every guess for B has its own C that fits. */
const twoLost = (L) => { const a = 0x5, p = 0x9, out = R.live(), shelf = R.h('div', { class: 'rs-tape', translate: 'no' }), seen = new Set(), s = R.knob(L, L('guess for disk B', 'догадка о диске B'), { min: 0, max: 15, value: 0, fmt: (v) => R.hx(v, 1) }); return el(R.stack(R.say(L('Disk A and the parity survived: 5 ⊕ B ⊕ C = 9. Choose any B and let the machine look for a C that fits.', 'Уцелели диск A и чётность: 5 ⊕ B ⊕ C = 9. Выбери любой B, а машина поищет подходящий C.')), R.h('p', { class: 'rs-top', translate: 'no' }, 'A = 5   B = ?   C = ?   P = 9'), s.el, R.btns(R.btn(L('find C for this B', 'найти C для этого B'), () => { const b = s.value, c = R.times(16, (x) => x).filter((x) => (a ^ b ^ x) === p)[0]; seen.add(`${R.hx(b, 1)} ${R.hx(c, 1)}`); shelf.replaceChildren(...[...seen].sort().map((x) => R.h('span', {}, `B C: ${x}`))); out.textContent = L(`With B = ${R.hx(b, 1)} the value C = ${R.hx(c, 1)} fits. Pairs that fit: ${seen.size}. Try another B.`, `Для B = ${R.hx(b, 1)} подходит C = ${R.hx(c, 1)}. Подходящих пар: ${seen.size}. Попробуй другой B.`); }, 'pri')), out, shelf)); };
T({
  'xor-and-parity/t1': (L) => el(gate(L, { names: ['A', 'B'], fn: (a, b) => a ^ b, hint: L('This lamp follows XOR. Try all four cases, the last one is 1 and 1.', 'Эта лампа работает по правилу XOR. Попробуй все четыре случая, в том числе 1 и 1.') })),
  'xor-and-parity/t2': disks([0xa5, 0x0f], (L) => [disk(L, 1), disk(L, 2)], par),
  'xor-and-parity/t3': disks([0x12, 0x34, 0xe1], (L) => [disk(L, 1), disk(L, 2), par(L)], (L) => disk(L, 3)),
  'xor-and-parity/t4': disks([0x11, 0x22, 0x44], (L) => [disk(L, 1), disk(L, 2), disk(L, 3)], par),
  'xor-and-parity/t5': twoLost,
  'xor-and-parity/t6': disks([0x3c, 0x3c], (L) => [L('disk', 'диск'), L('same disk', 'он же')], (L) => L('result', 'итог')),
});
/* ---------------------------------------------------------------- 3 checksums and CRC */
const G = '1011', slide = (L) => L('The divisor 1011 slides under the word. Is there a 1 at its left end? Press XOR. Is there a 0? Move on.', 'Делитель 1011 ползёт под словом. Если над его левым краем 1, нажми XOR, если 0 — сдвинь.');
/** Pair up the ones; does any stay alone? */
const pairUp = (L, bits) => { const w = [...bits].map(Number), out = R.live(), used = []; let extra = null; const cells = w.map((b, i) => R.h('button', { type: 'button', class: `rs-bit${b ? ' on' : ''}`, 'aria-label': L(`bit ${i + 1}`, `бит ${i + 1}`), onclick: () => { if (!w[i]) { out.textContent = L('A zero does not count.', 'Ноль не считается.'); return; } const k = used.indexOf(i); if (k < 0) used.push(i); else used.splice(k, 1); put(); } }, String(b))), last = R.h('button', { type: 'button', class: 'rs-bit tail', 'aria-label': L('parity bit', 'бит чётности'), onclick: () => { extra = extra ? 0 : extra === 0 ? 1 : 0; put(); } }), put = () => { cells.forEach((c, i) => c.classList.toggle('look', used.includes(i))); last.textContent = extra == null ? '?' : String(extra); last.classList.toggle('on', extra === 1); const n = used.length; out.textContent = extra == null ? L(`Ones counted: ${n}. Pairs: ${n >> 1}${n % 2 ? ', and one is alone' : ''}.`, `Посчитано единиц: ${n}. Пар: ${n >> 1}${n % 2 ? ', и одна без пары' : ''}.`) : L(`Now there are ${w.reduce((a, b) => a + b, 0) + extra} ones in all.`, `Теперь единиц всего ${w.reduce((a, b) => a + b, 0) + extra}.`); }; put(); return el(R.stack(R.say(L('Press the ones to count them in pairs. Then press the last cell and try 0 or 1.', 'Нажимай на единицы, чтобы посчитать их парами. Потом нажми на последнюю клетку и попробуй 0 или 1.')), R.h('div', { class: 'rs-bits', translate: 'no' }, cells, last), out)); };
T({
  'checksums-and-crc/t1': (L) => pairUp(L, '1011001'),
  'checksums-and-crc/t2': (L) => el(R.divide(L, '1001', G, { zeros: 3, hint: slide(L) })),
  'checksums-and-crc/t3': (L) => el(R.crcCases(L, '1001110', G, L('This word is whole, its remainder is 000. Flip bits yourself. The buttons try every way to flip 1, 2, 3 or 4 bits.', 'Это слово цело, его остаток 000. Переворачивай биты сам. Кнопки перебирают все случаи, где перевёрнуты 1, 2, 3 или 4 бита.'))),
  'checksums-and-crc/t4': (L) => el(R.divide(L, '1111001', G, { hint: slide(L) })),
  'checksums-and-crc/t5': (L) => el(R.damaged(L, '1111001', G, '1101001', L('The damaged line. Flip bits until the remainder is 000. How many such lines are there?', 'Это повреждённая строка. Переворачивай биты, пока остаток не станет 000. Сколько таких строк найдётся?'))),
  'checksums-and-crc/t6': (L) => el(R.divide(L, '1110', G, { zeros: 3, hint: slide(L) })),
});
/* ---------------------------------------------------------------- 4 Hamming codes */
/** Seven places; each says which checks look at it. */
const places = (L) => { const out = R.live(), P = R.times(7, (i) => { const p = i + 1, g = [1, 2, 4].filter((c) => p & c), par = g.length === 1, b = R.h('button', { type: 'button', class: 'rs-bit', 'aria-label': L(`position ${p}`, `позиция ${p}`), onclick: () => { b.textContent = par ? L('p', 'ч') : L('d', 'д'); b.classList.toggle('on', par); out.textContent = par ? L(`Position ${p} is a parity bit: it keeps check ${p} even.`, `Позиция ${p}: бит чётности. Он делает чётной проверку ${p}.`) : L(`Position ${p} is a data bit: checks ${g.join(', ').replace(/, (\d)$/, ' and $1')} look at it.`, `Позиция ${p}: бит данных. За ним следят проверки ${g.join(', ').replace(/, (\d)$/, ' и $1')}.`); } }, String(p)); return b; }); return el(R.stack(R.say(L('The code sends seven bits. Press each position: is it data or parity?', 'Код передаёт семь битов. Нажми на каждую позицию: это данные или чётность?')), R.h('div', { class: 'rs-bits' }, P), out)); };
T({
  'hamming-codes/t1': places,
  'hamming-codes/t2': (L) => el(R.rings(L, '1100010', { hint: L('Run the three checks. Add up the numbers of the odd ones: that is the position. Press the lamp there to see if it helps.', 'Запусти три проверки. Сложи номера тех, где вышло нечётно: это и есть позиция. Нажми на лампу и проверь себя.') })),
  'hamming-codes/t3': (L) => el(R.overload(L, '0110011', L('Flip two bits of the received word. Then let the code repair it.', 'Переверни два бита в полученном слове, а потом дай коду его исправить.'))),
  'hamming-codes/t4': (L) => el(R.rings(L, '0010010', { edit: [1, 2, 4], open: true, data: true, hint: L('The data 1010 stands in positions 3, 5, 6 and 7. Set lamps 1, 2 and 4 so that every check is even.', 'Данные 1010 уже стоят в позициях 3, 5, 6 и 7. Поставь лампы 1, 2 и 4 так, чтобы все проверки стали чётными.') })),
  'hamming-codes/t5': (L) => el(R.rings(L, '1000101', { data: true, hint: L('Run the checks, find the flipped lamp and press it. The data bits stand on blue.', 'Запусти проверки, найди перевёрнутую лампу и нажми на неё. Биты данных стоят на синем фоне.') })),
  'hamming-codes/t6': (L) => el(R.rings(L, '1011010', { hint: L('This is the next word. Run the three checks. Then flip any lamp and compare.', 'Это следующее слово. Запусти три проверки. Потом переверни любую лампу и сравни.') })),
});
/* ---------------------------------------------------------------- 5 hashes */
const page = (L) => L('The storm began at 23:10. The mast is still standing. ', 'Буря началась в 23:10. Мачта ещё стоит. ').repeat(6).trim();
const lengths = (L) => [L('storm', 'буря'), [L('one letter', 'одна буква'), L('s', 'б')], [L('a long text', 'длинный текст'), page(L)]];
T({
  'hashes/t1': (L) => el(R.pieces(L, 'bits', L('Every square is one bit. Change the text: does the print get longer? Press the pieces to count, 32 bits in each.', 'Каждый квадратик — один бит. Меняй текст: станет ли отпечаток длиннее? Нажимай на части, в каждой 32 бита.'), lengths(L))),
  'hashes/t2': (L) => { const f = L('packer 2.1: opens archives', 'архиватор 2.1: открывает архивы'); return el(R.twins(L, [L('the author’s file', 'файл автора'), L('your download', 'твоя загрузка')], { text: f }, { text: f }, [
    [L('author adds a virus', 'автор вложил вирус'), (s) => { s.a.text = s.b.text = L('packer 2.1 + virus', 'архиватор 2.1 + вирус'); }], [L('author took someone’s file', 'автор взял чужой файл'), (s) => { s.a.text = s.b.text = L('someone else’s packer', 'чужой архиватор'); }], [L('a byte breaks', 'байт испортился'), (s) => { s.b.text = s.b.text.slice(0, -1) + (s.b.text.endsWith('#') ? '%' : '#'); }],
  ], L('Change what happened before the download. When do the prints agree?', 'Меняй то, что случилось до загрузки. Когда отпечатки совпадают?'))); },
  'hashes/t3': (L) => el(R.manifest(L, L('manifest: 2ee0d037…', 'манифест: 2ee0d037…'), ['aurora-1', 'aurora-2', 'aurora-3'], L('Take the print of each copy and compare it with the manifest.', 'Посчитай хеш каждой копии и сравни его с манифестом.'))),
  'hashes/t4': (L) => el(R.pieces(L, 'hex', L('The same print in hex. Press the pieces to count, 8 digits in each.', 'Тот же отпечаток в hex. Нажимай на части, чтобы посчитать цифры, в каждой их 8.'), lengths(L))),
  'hashes/t5': (L) => { const t = L('core 17: −31.8 −31.6 −32.4', 'керн 17: −31,8 −31,6 −32,4'), n = (d) => L(`saved on ${d} Dec`, `записан ${d} дек.`); return el(R.twins(L, [L('copy A', 'копия А'), L('copy B', 'копия Б')], { text: t, note: n(27) }, { text: t, note: n(27) }, [
    [L('change a digit', 'изменить цифру'), (s) => { s.b.text = s.b.text.replace(/\d(?=\D*$)/, (x) => String((Number(x) + 1) % 10)); }], [L('swap two digits', 'переставить две цифры'), (s) => { s.b.text = s.b.text.replace(/17/, '71'); }], [L('save it on another day', 'записать в другой день'), (s) => { s.b.note = n(29); }],
  ], L('Change copy B and watch the prints. The size often stays the same.', 'Меняй копию Б и следи за отпечатками. Размер при этом часто остаётся прежним.'))); },
  'hashes/t6': (L) => el(R.avalanche(L, L('the mast is standing', 'мачта ещё стоит'), L('Press a letter: it becomes the next one. Yellow squares are the bits that changed.', 'Нажми на букву, и она сменится следующей. Жёлтые квадратики — биты, которые изменились.'))),
});
/* ---------------------------------------------------------------- 6 cryptography: remainders and a tiny RSA */
T({
  'crypto-basics/t1': (L) => el(clock(L, { hours: 5, moves: [[L('5 steps', '5 шагов'), 5], [L('1 step', '1 шаг'), 1]], hint: L('This clock has 5 hours. Walk 17 steps and see where the hand stops.', 'На этом циферблате 5 часов. Пройди 17 шагов и посмотри, где остановится стрелка.'), count: (n, p, s) => L(`steps: ${s}, the hand is at ${p}`, `пройдено шагов: ${s}, стрелка на ${p}`) })),
  'crypto-basics/t2': (L) => el(clock(L, { hours: 7, at: 1, moves: [['× 3', mult(3, 7)]], hint: L('3⁴ means multiplying by 3 four times. The clock has 7 hours, the hand starts at 1.', '3⁴ значит умножить на 3 четыре раза. На циферблате 7 часов, стрелка начинает с 1.'), count: (n, p) => L(`multiplied by 3: ${n} times, the hand is at ${p}`, `умножено на 3: ${n} ${R.pl(n, 'раз', 'раза', 'раз')}, стрелка на ${p}`) })),
  'crypto-basics/t3': (L) => el(R.keyMap(L, { n: 143, e: 7, c: 20 }, L('Each dot is one m with its encrypted value. Look for the m whose dot lies on the line: 20 comes out.', 'Каждая точка — это число m и то, во что его превращает шифр. Найди m, точка которого лежит на линии: там выходит 20.'))),
  'crypto-basics/t4': (L) => el(clock(L, { hours: 143, at: 1, moves: [['× 2', mult(2, 143)]], hint: L('Encrypting 2 means multiplying by 2 seven times. This clock has 143 hours.', 'Зашифровать 2 значит семь раз умножить на 2. На этом циферблате 143 часа.'), count: (n, p) => L(`multiplied by 2: ${n} times, the hand is at ${p}`, `умножено на 2: ${n} ${R.pl(n, 'раз', 'раза', 'раз')}, стрелка на ${p}`) })),
  'crypto-basics/t5': disks([0x2b, 0x6a], (L) => [L('note', 'записка'), L('key', 'ключ')], (L) => L('before', 'было'), (L) => L('XOR with the same key undoes the encryption. Press each column.', 'XOR с тем же ключом снимает шифр. Нажми на каждый столбик.')),
  'crypto-basics/t6': (L) => el(R.coprime(L, 11, 13, L('All 143 numbers from 0 to 142. Take away those that share a factor with 143 and count the rest.', 'Все 143 числа от 0 до 142. Убери те, у которых есть общий делитель со 143, и посчитай остальные.'))),
});
/* ---------------------------------------------------------------- 7 quantization */
T({
  'quantization/t1': (L) => el(R.stairs(L, 'levels', { max: 8, hint: L('The yellow staircase has to follow the smooth curve. Add bits until there are 8.', 'Жёлтая лесенка повторяет плавную кривую. Добавляй биты, пока их не станет 8.') })),
  'quantization/t2': (L) => el(R.stairs(L, 'error', { bits: 2, goal: 2, hint: L('Below is the gap between curve and staircase. The dashed lines mark 2%. When does the gap stay between them?', 'Внизу показан зазор между кривой и лесенкой. Пунктир отмечает 2%. Когда зазор перестанет за него выходить?') })),
  'quantization/t3': (L) => el(R.stairs(L, 'snr', { bits: 4, max: 18, hint: L('The page rounds a sine wave and measures the noise. Set the number of bits.', 'Страница округляет синусоиду и измеряет, сколько получилось шума. Выбери число битов.') })),
  'quantization/t4': (L) => el(R.thermo(L, { max: 6 }, L('The scale is 80 degrees long. Every bit cuts each piece in two. The thermometer sends 4 bits.', 'Длина шкалы 80 градусов. Каждый бит режет все куски пополам. Термометр передаёт 4 бита.'))),
  'quantization/t5': (L) => el(R.thermo(L, { bits: 4, walk: true }, L('The station sends only the middle of a step. Move the real temperature and look for the largest gap.', 'Станция передаёт только середину шага. Двигай настоящую температуру и найди самую большую разницу.'))),
  'quantization/t6': (L) => el(R.thermo(L, { max: 10, goal: 0.5 }, L('The same 80 degrees. Cut until a step is small enough, and count the bits.', 'Те же 80 градусов. Режь, пока шаг не станет достаточно мелким, и следи за числом битов.'))),
});
/* ---------------------------------------------------------------- 8 the last mission */
T({
  'open-the-archive/s1': (L) => el(R.shelf(L, L('These files from the lab are whole. Read how they begin and find the ones that look like ours.', 'Эти файлы лаборатории целы. Посмотри, с чего они начинаются, и найди похожие на наш.'), [['weather-2025.zip', '50 4B 03 04'], ['mast.jpg', 'FF D8 FF E1'], ['cores.zip', '50 4B 03 04'], ['report.pdf', '25 50 44 46']], '?? 4B 03 04')),
  'open-the-archive/s2': disks([0x4c, 0x9a, 0xbb], (L) => [L('block 1', 'блок 1'), L('block 3', 'блок 3'), par(L)], (L) => L('block 2', 'блок 2')),
  'open-the-archive/s3': (L) => el(R.rings(L, '0100011', { data: true, hint: L('Run the checks and find the flipped lamp. After the repair the blue lamps must read 1011, that is 11.', 'Запусти проверки и найди перевёрнутую лампу. После починки на синем должно стоять 1011, то есть 11.') })),
  'open-the-archive/s4': (L) => el(R.divide(L, '10100', G, { zeros: 3, hint: slide(L) })),
  'open-the-archive/s5': (L) => el(R.powers(L, { base: 81, exp: 103, n: 143 }, L('The key needs 81 to the power 103. Each card is the square of the next one to the right. Choose cards whose exponents add up to 103.', 'Нужно возвести 81 в степень 103. Каждая карточка — квадрат соседней справа. Выбери те, у которых степени в сумме дают 103.'))),
  'open-the-archive/s6': (L) => el(R.keyPrint(L, 'aurora:', ['e51d26ab…', '2ed7c6e3…', '226d4fe9…'], L('Set the key number from step 5 and compare the print with the manifest.', 'Поставь число-ключ из шага 5 и сравни отпечаток с манифестом.'))),
});
