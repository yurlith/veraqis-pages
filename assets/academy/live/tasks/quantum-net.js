// What stands under the questions of the course "Quantum networks".
import * as Q from '../tools-qnet.js';
import { digits } from '../kit.js';
const { h, cards, counter, bars, bulb, say, stack, btn, btns, times, live, num } = Q;
const el = (e) => ({ el: e.el || e });
/* Scenes under a Run button: what goes in stands on the left, what the program gave back works on the right. */
const show = (v) => (Array.isArray(v) ? h('span', { class: 'w0-mini' }, v.map((x) => h('span', { class: x === 1 || x === true ? 'on' : '' }, Array.isArray(x) ? x.join(' · ') : x === true ? '✓' : x === false ? '·' : String(x)))) : v && v.el ? v.el : h('b', { translate: 'no' }, typeof v === 'boolean' ? (v ? '✓' : '—') : String(v)));
const OUT = {
  num: () => { const d = digits(); return { el: d.el, set: (v) => d.set(v, { count: true }) }; },
  lamp: (L, w) => { const b = bulb(), t = h('small', {}); return { el: h('span', { class: 'b0-ans' }, b.el, t), set(v) { b.set(v === true); t.textContent = v == null ? '' : v === true ? w?.[0] || L('yes', 'да') : v === false ? w?.[1] || L('no', 'нет') : String(v); } }; },
  list: () => { const e = h('span', { class: 'w0-mini' }); return { el: e, async set(v) { e.replaceChildren(); if (v == null) return; for (const x of Array.isArray(v) ? v : [v]) { e.append(h('span', { class: x === 1 ? 'on' : '' }, Array.isArray(x) ? x.join(' · ') : String(x))); await Q.wait(110); } } }; },
};
const io = (kind, rows, w) => (L) => { const box = h('span', { class: 'b0-in' }), o = OUT[kind](L, w?.(L)); return { in: box, out: o.el, before(a) { box.replaceChildren(...rows(a, L).map(([k, v]) => h('p', {}, k ? h('small', {}, k) : null, show(v)))); return o.set(null); }, after: (got) => o.set(got) }; };
/** A number that goes on by a press. next(v, k) → new value or null at the end. */
const walk = (L, hint, start, next, view, label) => { let v = start, k = 0; const out = h('output', { class: 'lv-sum' }), put = () => { out.textContent = view(v, k); }, go = btn(label || L('one more', 'ещё'), () => { const n = next(v, k); if (n == null) return; v = n; k++; put(); go.disabled = next(v, k) == null; }, 'pri'); put(); return el(stack(say(hint), out, btns(go, btn(L('start again', 'сначала'), () => { v = start; k = 0; go.disabled = false; put(); })))); };
const halving = (L, hint, from, max, km = 15) => walk(L, hint, from, (v, k) => (k < max ? v / 2 : null), (v, k) => L(`${k * km} km: ${num(v, L)}`, `${k * km} км: ${num(v, L)}`), L(`+ ${km} km`, `+ ${km} км`));
const doubling = (L, hint, max, km = 15) => walk(L, hint, 1, (v, k) => (k < max ? v * 2 : null), (v, k) => L(`${k * km} km: 1 of ${num(v, L)}`, `${k * km} км: 1 из ${num(v, L)}`), L(`+ ${km} km`, `+ ${km} км`));
const lamps = (L, hint, a, b) => el(Q.xorset(L, { a, b, names: [L('first', 'первый'), L('second', 'второй'), L('try it', 'попробуй')], hint }));
/** Squares of a hundred cases: a of the first kind, and of those b of the second. */
const square = (L, hint, a, b) => { let k = 0; const T = times(100, () => h('i')), box = h('div', { class: 'w0-pairs', 'aria-hidden': 'true' }, T), out = live(), put = () => { T.forEach((t, i) => { const x = i % 10 < a / 10, y = Math.floor(i / 10) < b / 10; t.className = k === 0 ? 'g' : k === 1 ? (x ? 'g' : '') : x && y ? 'g' : ''; }); out.textContent = k === 0 ? L('100 cases', '100 случаев') : k === 1 ? L(`The first is good: ${a}.`, `Хорошая первая: ${a}.`) : L('And of these the second one as well: count.', 'А из них и вторая тоже: посчитай.'); }; box.style.gridTemplateColumns = 'repeat(10,1fr)'; box.style.maxWidth = '230px'; put(); return el(stack(say(hint), box, out, btns(btn(L('next step', 'следующий шаг'), () => { k = (k + 1) % 3; put(); }, 'pri')))); };

export const tasks = {}, code = {}; const T = (o) => Object.assign(tasks, o), C = (o) => Object.assign(code, o);
/* ---------------------------------------------------------------- 1 two colleagues */
T({
  'two-colleagues/t1': (L) => el(cards(L, L('Press each of them. What does it still know?', 'Нажми на каждого. Что он помнит?'), [[L('chip', 'чип'), L('The last answer? Already gone.', 'Прошлый ответ? Уже забыл.')], [L('computer', 'компьютер'), L('All 1,000 answers, in order.', 'Все 1000 ответов, по порядку.')]])),
  'two-colleagues/t2': (L) => walk(L, L('200 tries, 82 ones. Halve both.', '200 попыток, 82 единицы. Раздели и то и другое пополам.'), [200, 82], ([n], k) => (k ? null : [100, '?']), ([n, o]) => L(`${n} tries: ${o} ones`, `Попыток: ${n}, единиц: ${o}`), L('halve', 'пополам')),
  'two-colleagues/t3': (L) => walk(L, L('Fill a second with tries of 200 millionths.', 'Заполняй секунду попытками по 200 миллионных.'), 0, (v) => (v < 1e6 ? v + 100000 : null), (v) => L(`${num(v, L)} millionths: ${num(v / 200, L)} tries`, `${num(v, L)} миллионных: ${num(v / 200, L)} попыток`), L('+ 500 tries', '+ 500 попыток')),
  'two-colleagues/t4': (L) => el(bars(L, [[L('one photograph', 'одна фотография'), 24000000, L('24,000,000 bits', '24 000 000 битов')], [L('one try with 100 qubits', 'одна попытка на 100 кубитах'), 100, L('100 bits', '100 битов')]], { hint: L('How much is that? Press the lines.', 'Сколько это? Нажимай на строки.') })),
});
C({ 'two-colleagues/t5': io('num', ([a], L) => [[L('answers', 'ответы'), a]]), 'two-colleagues/t6': io('num', ([a], L) => [[L('answers', 'ответы'), a]]) });
/* ---------------------------------------------------------------- 2 warmer, colder */
T({
  'warmer-colder/t1': (L) => el(cards(L, L('Ask both: “What did you say before?”', 'Спроси обоих: «Что ты говорил раньше?»'), [[L('chip', 'чип'), L('Before? There was no before.', 'Раньше? Не было никакого раньше.')], [L('computer', 'компьютер'), L('Knob 3: 14. Knob 4: 9. Knob 5: 11.', 'Ручка 3: 14. Ручка 4: 9. Ручка 5: 11.')]])),
  'warmer-colder/t2': (L) => el(Q.valley(L, { f: (i) => [14, 9, 11, 6, 8][i], n: 5, hint: L('Here the knobs are counted from 0. Measure all five.', 'Здесь ручки считаются с 0. Измерь все пять.') })),
  'warmer-colder/t3': (L) => walk(L, L('Each round adds 2,000 tries.', 'Каждый круг добавляет 2000 попыток.'), 0, (v) => (v < 80000 ? v + 8000 : null), (v) => L(`${v / 2000} rounds: ${num(v, L)} tries`, `Кругов: ${v / 2000}, попыток: ${num(v, L)}`), L('4 rounds', '4 круга')),
  'warmer-colder/t4': (L) => el(Q.valley(L, { f: (i) => [9, 5, 3, 6, 10, 11, 8, 4, 1, 2, 7][i], n: 11, value: 2, hint: L('You stand at knob 2. Look at the left, at the right, and then a little further.', 'Ты у ручки 2. Посмотри слева, справа, а потом подальше.') })),
});
C({ 'warmer-colder/t5': io('num', ([a], L) => [[L('heights', 'высоты'), a]]), 'warmer-colder/t6': io('num', ([a, b, c], L) => [[L('left', 'слева'), a], [L('here', 'здесь'), b], [L('right', 'справа'), c]]) });
/* ---------------------------------------------------------------- 3 race with the clock */
T({
  'race-with-the-clock/t1': (L) => { let n = 0; const B = Q.belt(L, { hint: L('Let a minute pass, and another one.', 'Пусть пройдёт минута, потом ещё одна.') }); B.set(0, L('The table is empty.', 'Стол пуст.')); return el(stack(B.el, btns(btn(L('one minute', 'минута'), () => { if (n > 11) return; n++; B.set(n, L(`Minute ${n}: 6 crates came, 5 were unpacked. Waiting: ${n}.`, `Минута ${n}: пришло 6 ящиков, разобрано 5. Ждут: ${n}.`)); }, 'pri')))); },
  'race-with-the-clock/t2': (L) => walk(L, L('With each crate you fall back a little.', 'С каждым ящиком ты чуть отстаёшь.'), 0, (v, k) => (k < 6 ? v + 1 : null), (v) => L(`${v * 5} crates: ${v * 5 * 12} s of work in ${v * 5 * 10} s`, `Ящиков: ${v * 5}. Работы на ${v * 5 * 12} с, а прошло ${v * 5 * 10} с`), L('5 crates', '5 ящиков')),
  'race-with-the-clock/t3': (L) => walk(L, L('Ten rounds at a time.', 'По десять кругов.'), 0, (v) => (v < 60 ? v + 10 : null), (v) => L(`${v} rounds = ${num((v * 11) / 10, L)} millionths`, `Кругов: ${v}, это ${num((v * 11) / 10, L)} миллионных`), L('10 rounds', '10 кругов')),
  'race-with-the-clock/t4': (L) => { let m = 0; const o = h('dl', { class: 'b0-sheet' }), put = () => { const q = (p) => Math.max(0, Math.round((m * (1 / 1.1 - 1 / p)) * 1000) / 1000); o.replaceChildren(h('dt', {}, 'A'), h('dd', {}, L(`${num(q(1.0), L)} million rounds waiting`, `ждут ${num(q(1.0), L)} млн кругов`)), h('dt', {}, L('B', 'Б')), h('dd', {}, L(`${num(q(1.3), L)} million rounds waiting`, `ждут ${num(q(1.3), L)} млн кругов`))); }; put(); return el(stack(say(L('Let the seconds pass.', 'Пусть идут секунды.')), o, btns(btn(L('one second', 'секунда'), () => { m = Math.min(30, m + 1); put(); }, 'pri')))); },
});
C({ 'race-with-the-clock/t5': io('num', ([a, b, c], L) => [[L('crates', 'ящиков'), a], [L('one every', 'каждые'), b], [L('work', 'на разбор'), c]]), 'race-with-the-clock/t6': io('num', ([a, s], L) => [[L('arrive', 'приходят'), a.map(String)], [L('speed', 'темп'), s]]) });
/* ---------------------------------------------------------------- 4 light in a fibre */
T({
  'light-in-a-fibre/t1': (L) => halving(L, L('Let the 800 run.', 'Пусть эти 800 бегут.'), 800, 2),
  'light-in-a-fibre/t2': (L) => el(cards(L, L('Put something under the photocopier.', 'Положи что-нибудь под ксерокс.'), [[L('a printed page', 'печатная страница'), L('Two pages, both alike.', 'Две страницы, обе одинаковые.')], [L('a thousand photons “1”', 'тысяча фотонов «1»'), L('A strong flash again. It was only a 1.', 'Снова сильная вспышка. Это ведь просто 1.')], [L('a spinning coin', 'крутящаяся монета'), L('The light of the copier stops it. Two pictures of a coin that lies still.', 'Свет ксерокса её останавливает. Две картинки монеты, которая уже лежит.')]])),
  'light-in-a-fibre/t3': (L) => doubling(L, L('Double for every 15 kilometres.', 'Удваивай на каждые 15 километров.'), 6),
  'light-in-a-fibre/t4': (L) => halving(L, L('Hollow thread: half every 33 kilometres.', 'Полая нитка: половина каждые 33 километра.'), 800, 3, 33),
});
C({ 'light-in-a-fibre/t5': io('num', ([a, b], L) => [[L('photons', 'фотоны'), a], [L('stretches', 'отрезки'), b]]), 'light-in-a-fibre/t6': io('num', ([a], L) => [[L('photons', 'фотоны'), a]]) });
/* ---------------------------------------------------------------- 5 houses */
T({
  'houses-you-must-trust/t1': (L) => el(cards(L, L('Ask everybody: “What did you see?”', 'Спроси каждого: «Что ты видел?»'), [[L('Anna', 'Анна'), L('I made the key.', 'Я сделала ключ.')], [L('the house', 'домик'), L('I unlocked it and locked it again. Of course I have seen it.', 'Я его отпер и снова запер. Конечно, видел.')], [L('Ben', 'Бен'), L('I use it.', 'Я им пользуюсь.')], [L('the glass', 'нитка'), L('Only the locked row went through me.', 'Через меня шла только запертая строчка.')]])),
  'houses-you-must-trust/t2': (L) => lamps(L, L('Set the third row, lamp by lamp.', 'Поставь третью строчку, лампочку за лампочкой.'), [1, 0, 1, 0], [0, 1, 1, 0]),
  'houses-you-must-trust/t3': (L) => walk(L, L('Go along the line, 80 kilometres at a time.', 'Иди вдоль линии по 80 километров.'), 0, (v) => (v < 480 ? v + 80 : null), (v) => (v === 480 ? L('480 km: Ben is here.', '480 км: здесь Бен.') : v ? L(`${v} km: a house`, `${v} км: домик`) : L('0 km: Anna', '0 км: Анна')), '+ 80'),
  'houses-you-must-trust/t4': (L) => el(cards(L, L('The thief tries two places.', 'Вор пробует два места.'), [[L('at the glass', 'у нитки'), L('A quarter of the lamps is wrong. Anna and Ben throw the key away.', 'Четверть лампочек неверна. Анна и Бен выбрасывают ключ.')], [L('in the house', 'в домике'), L('The key lies on the table. No lamp is wrong.', 'Ключ лежит на столе. Все лампочки верные.')]])),
});
C({ 'houses-you-must-trust/t5': io('list', ([a, b], L) => [[L('secret', 'секрет'), a], [L('small key', 'малый ключ'), b]]), 'houses-you-must-trust/t6': io('num', ([a, b], L) => [[L('Anna', 'Анна'), a], [L('Ben', 'Бен'), b]]) });
/* ---------------------------------------------------------------- 6 teleportation */
const dials = (L, hint, bar) => { const you = Q.dial(L('you', 'ты')), him = Q.dial(L('your friend', 'друг')), l = h('b', { translate: 'no' }, '··'), v = [0.8, 0.6]; let r = null; const reset = () => { you.set(...v); him.gone(); l.textContent = '··'; r = null; }; reset(); return el(stack(say(hint), h('div', { class: 'w0-tele' }, you.el, h('div', { class: 'w0-call' }, l), him.el), btns(btn(L('measure', 'измерить'), () => { if (r) return; r = Q.teleport(...v); you.gone(); him.set(...r.got); l.textContent = `${r.sign} ${r.flip}`; }, 'pri'), bar ? btn(L('correct', 'поправить'), () => { if (!r) return; let g = r.got; if (r.flip) g = Q.flip(g); if (r.sign) g = Q.sign(g); him.set(...g); }) : null, btn(L('start again', 'сначала'), reset)))); };
T({
  'the-original-vanishes/t1': (L) => dials(L, L('Measure, and look at your own dial.', 'Измерь и посмотри на свой циферблат.'), true),
  'the-original-vanishes/t2': (L) => el(counter(L, { hint: L('Each qubit costs two lamps on the telephone.', 'Каждый кубит стоит двух лампочек по телефону.'), moves: [[L('one qubit', 'один кубит'), 2]], times: 7 })),
  'the-original-vanishes/t3': (L) => dials(L, L('Measure several times. Does your friend always get the same arrow?', 'Измерь несколько раз. Всегда ли у друга одна и та же стрелка?')),
  'the-original-vanishes/t4': (L) => el(counter(L, { hint: L('10 kilometres of glass cost 50 millionths.', '10 километров стекла — это 50 миллионных.'), moves: [[L('10 km', '10 км'), 50]], times: 10 })),
});
C({ 'the-original-vanishes/t5': io('list', ([u, s, a, b], L) => [[L('arrow', 'стрелка'), [String(u), String(s)]], ['sign', a], ['flip', b]]), 'the-original-vanishes/t6': io('list', ([a, b]) => [['sign', a], ['flip', b]]) });
/* ---------------------------------------------------------------- 7 hand-over */
const abc = (L, n) => [[L('Anna', 'Анна'), 'pc'], ...times(n, (i) => [n === 1 ? L('Clara', 'Клара') : String(i + 1), 'jar1']), [L('Ben', 'Бен'), 'pc']], all = (n) => times(n + 1, (i) => [i, i + 1]);
const redo = (L, n, hint, words) => { const S = Q.line(L, { nodes: abc(L, n), links: all(n), hint, words }); return el(stack(S.el, btns(btn(L('start again', 'сначала'), () => S.set(all(n)))))); };
T({
  'hand-over/t1': (L) => redo(L, 1, L('Press Clara.', 'Нажми на Клару.')),
  'hand-over/t2': (L) => redo(L, 3, L('Press the stations and count.', 'Нажимай на станции и считай.'), (S) => L(`Links: ${S.length}`, `Связей: ${S.length}`)),
  'hand-over/t3': (L) => walk(L, L('Take shorter and shorter times.', 'Бери всё меньше времени.'), 0, (v) => (v < 3 ? v + 1 : null), (v) => [L('60 minutes: 5,400 pairs', '60 минут: 5400 пар'), L('30 minutes: 2,700 pairs', '30 минут: 2700 пар'), L('10 minutes: 900 pairs', '10 минут: 900 пар'), L('5 minutes: 450 pairs', '5 минут: 450 пар')][v], L('less time', 'меньше времени')),
  'hand-over/t4': (L) => { let k = 0; const Z = times(64, () => h('i')), box = h('div', { class: 'w0-pairs', 'aria-hidden': 'true' }, Z), out = live(), put = () => { Z.forEach((t, i) => { t.className = (k > 0 && i % 8 === 0 && (k < 2 || i < 8)) || k === 0 ? 'g' : ''; }); out.textContent = [L('Many tries.', 'Много попыток.'), L('The left half has come: one in every row.', 'Дошла левая: по одной в каждом ряду.'), L('And the right one as well.', 'И правая тоже.')][k]; }; box.style.gridTemplateColumns = 'repeat(8,1fr)'; box.style.maxWidth = '200px'; put(); return el(stack(say(L('Eight rows with eight tries.', 'Восемь рядов по восемь попыток.')), box, out, btns(btn(L('next step', 'следующий шаг'), () => { k = (k + 1) % 3; put(); }, 'pri')))); },
});
C({ 'hand-over/t5': io('list', ([a, b], L) => [[L('first', 'первая'), a], [L('second', 'вторая'), b]]), 'hand-over/t6': io('num', ([a, b], L) => [[L('pairs', 'пары'), a], [L('swaps', 'обмены'), b]]) });
/* ---------------------------------------------------------------- 8 waiting room */
T({
  'waiting-room/t1': (L) => el(Q.duo(L, { p: 0.1, hint: L('One of 10 each, no bench. Let it run a few times.', 'По одной из 10, без скамейки. Запусти несколько раз.') })),
  'waiting-room/t2': (L) => el(Q.duo(L, { p: 0.25, memory: true, hint: L('Look at the half that is there first.', 'Следи за той половинкой, что пришла первой.') })),
  'waiting-room/t3': (L) => walk(L, L('Walk with the light, 10 kilometres at a time.', 'Иди вместе со светом по 10 километров.'), 0, (v) => (v < 4 ? v + 1 : null), (v) => [L('at the start', 'в начале'), L('10 km: 50 millionths', '10 км: 50 миллионных'), L('20 km: it has arrived. Now back!', '20 км: дошло. Теперь обратно!'), L('10 km from home', '10 км до дома'), L('home again', 'снова дома')][v], L('10 km', '10 км')),
  'waiting-room/t4': (L) => { const out = live(), J = h('span', {}, Q.img('jar1', 'w0-tool')); let t = 0; const put = () => { J.replaceChildren(Q.img(t > 2 ? 'jar0' : 'jar1', 'w0-tool')); out.textContent = [L('The first half is there. It waits.', 'Первая половинка пришла. Ждёт.'), L('half a thousandth: it still glows', 'полтысячной: ещё светится'), L('one thousandth: last moment', 'одна тысячная: последний миг'), L('two thousandths: dark', 'две тысячных: темно'), L('three thousandths: the second one comes. Too late.', 'три тысячных: пришла вторая. Поздно.')][t]; }; put(); return el(stack(say(L('Let the time pass.', 'Пусть идёт время.')), J, out, btns(btn(L('wait', 'ждать'), () => { t = (t + 1) % 5; put(); }, 'pri')))); },
});
C({ 'waiting-room/t5': io('num', ([a, b], L) => [[L('left', 'левая'), a], [L('right', 'правая'), b]]), 'waiting-room/t6': io('lamp', ([a, b, c], L) => [[L('left', 'левая'), a], [L('right', 'правая'), b], [L('holds', 'держит'), c]], (L) => [L('still good', 'цела'), L('melted', 'растаяла')]) });
/* ---------------------------------------------------------------- 9 laundry */
T({
  'two-dull-one-bright/t1': (L) => el(cards(L, L('Two slips with a telephone number. Press each case.', 'Две записки с номером телефона. Нажми на каждый случай.'), [[L('both say 415', 'на обеих 415'), L('Then it is probably right. One slip is enough now.', 'Значит, скорее всего, верно. Теперь хватит и одной записки.')], [L('415 and 475', '415 и 475'), L('One of them is wrong. Which one? Nobody knows.', 'Одна неверная. Какая? Неизвестно.')]])),
  'two-dull-one-bright/t2': (L) => square(L, L('A hundred comparisons as a field.', 'Сто сравнений — это поле.'), 90, 90),
  'two-dull-one-bright/t3': (L) => el(bars(L, [[L('both good', 'обе хорошие'), 81, '81'], [L('both bad', 'обе плохие'), 1, '1'], [L('bin', 'корзина'), 18, L('18, they no longer count', '18, они уже не в счёт')]], { hint: L('Open the three piles.', 'Открой три кучки.') })),
  'two-dull-one-bright/t4': (L) => el(Q.pairs(L, { good: 50, hint: L('Wash as often as you like.', 'Стирай сколько хочешь.') })),
});
C({ 'two-dull-one-bright/t5': io('num', ([a], L) => [[L('good of 100', 'хороших из 100'), a]]), 'two-dull-one-bright/t6': io('num', ([a], L) => [[L('comparisons', 'сравнения'), a]]) });
/* ---------------------------------------------------------------- 10 two small ones */
T({
  'two-small-one-big/t1': (L) => { let n = 3; const box = h('div', { class: 'w0-pairs' }), out = live(), put = () => { box.replaceChildren(...times(n, () => h('i', { class: 'g' }))); out.textContent = n ? L(`Linked pairs in store: ${n}.`, `Связанных пар в запасе: ${n}.`) : L('None left. New ones have to be made first.', 'Больше нет. Сначала нужно сделать новые.'); }; Object.assign(box.style, { minHeight: '22px', gridTemplateColumns: 'repeat(3,18px)', justifyContent: 'center' }); put(); return el(stack(say(L('Take joint steps.', 'Делай общие шаги.')), h('div', { class: 'lv-btns' }, Q.img('module', 'w0-tool'), Q.img('module', 'w0-tool')), box, out, btns(btn(L('joint step', 'общий шаг'), () => { if (n) n--; put(); }, 'pri'), btn(L('new pairs', 'новые пары'), () => { n = 3; put(); })))); },
  'two-small-one-big/t2': (L) => el(Q.halves(L, { n: 6, side: [0, 0, 0, 1, 1, 1], links: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]], words: (c, a, b) => L(`A: ${a}, B: ${b}. Count the orange lines.`, `А: ${a}, Б: ${b}. Посчитай оранжевые линии.`), hint: L('Exactly the division from the question. You may also try others.', 'Ровно то деление, что в вопросе. Можно попробовать и другие.') })),
  'two-small-one-big/t3': (L) => walk(L, L('Set up the machines one after the other.', 'Ставь машины одну за другой.'), 0, (v) => (v < 4 ? v + 1 : null), (v) => L(`Machines: ${v}. Qubits: ${v * 25}, postmen among them: ${v * 5}.`, `Машин: ${v}. Кубитов: ${v * 25}, из них почтальонов: ${v * 5}.`), L('one machine', 'ещё машина')),
  'two-small-one-big/t4': (L) => square(L, L('100 runs, two steps in a row.', '100 запусков, два шага подряд.'), 90, 90),
});
C({ 'two-small-one-big/t5': io('num', ([a, b], L) => [[L('jobs', 'работы'), a.map((x) => x.join('–'))], [L('machine', 'машина'), b.map(String)]]), 'two-small-one-big/t6': io('num', ([a, b], L) => [[L('one step', 'один шаг'), a], [L('steps', 'шагов'), b]]) });
/* ---------------------------------------------------------------- 11 from above */
T({
  'from-above/t1': (L) => walk(L, L('Fly down with the light, station by station.', 'Лети вниз вместе со светом.'), 0, (v) => (v < 4 ? v + 1 : null), (v) => [L('500 km: at the satellite', '500 км: у спутника'), L('300 km: empty', '300 км: пусто'), L('100 km: still empty', '100 км: всё ещё пусто'), L('10 km: here the thick air begins', '10 км: здесь начинается густой воздух'), L('0 km: at the telescope', '0 км: у телескопа')][v], L('lower', 'ниже')),
  'from-above/t2': (L) => el(Q.spot(L, { max: 5, hint: L('Set × 4 and count the tiles.', 'Поставь × 4 и посчитай плитки.') })),
  'from-above/t3': (L) => walk(L, L('Four halvings at a time.', 'По четыре деления сразу.'), 0, (v) => (v < 600 ? v + 60 : null), (v) => L(`${v} km`, `${v} км`), L('4 × half', '4 раза пополам')),
  'from-above/t4': (L) => el(cards(L, L('Look into the memory of each satellite.', 'Загляни в память каждого спутника.'), [[L('hands out pairs', 'раздаёт пары'), L('Empty. Both halves have gone down.', 'Пусто. Обе половинки ушли вниз.')], [L('passes keys on', 'передаёт ключи'), L('There they are, one key beside the other.', 'Вот они, ключи, один к одному.')], [L('flies highest', 'летает выше всех'), L('Height says nothing about what it remembers.', 'Высота не говорит о том, что он помнит.')]])),
});
C({ 'from-above/t5': io('num', ([a, b], L) => [[L('light', 'свет'), a], [L('distance ×', 'расстояние ×'), b]]), 'from-above/t6': io('list', ([a, b, c], L) => [[L('km', 'км'), a], [L('night', 'ночь'), b], [L('clear', 'ясно'), c]]) });
/* ---------------------------------------------------------------- 12 advice */
T({
  'do-you-need-it/t1': (L) => el(cards(L, L('Try each offer on a telephone in the school yard.', 'Примерь каждое предложение к телефону на школьном дворе.'), [[L('new lock', 'новый замок'), L('Update loaded. Done.', 'Обновление загружено. Готово.')], [L('quantum line', 'квантовая линия'), L('Where is one to plug in the fibre?', 'А куда втыкать нитку?')], [L('say nothing', 'молчать'), L('Safe. And lonely.', 'Безопасно. И одиноко.')]])),
  'do-you-need-it/t2': (L) => el(cards(L, L('What does it carry?', 'Что он переносит?'), [[L('password', 'пароль'), L('Nothing. It only lets somebody in.', 'Ничего. Он только впускает.')], [L('ordinary cable', 'обычный кабель'), L('Zeros and ones. A spinning coin stops in it.', 'Нули и единицы. Крутящаяся монета в нём остановится.')], [L('linked pair', 'связанная пара'), L('A joint step, if somebody also calls.', 'Общий шаг, если ещё и позвонить.')]])),
  'do-you-need-it/t3': (L) => walk(L, L('Walk along the 900 kilometres.', 'Пройди вдоль этих 900 километров.'), 0, (v) => (v < 12 ? v + 1 : null), (v) => (v === 12 ? L('900 km: arrived.', '900 км: пришли.') : v ? L(`${v * 75} km: station ${v}. Inside the key lies open.`, `${v * 75} км: станция ${v}. Внутри ключ лежит открытым.`) : L('0 km', '0 км')), L('next', 'дальше')),
  'do-you-need-it/t4': (L) => walk(L, L('Put up the stations.', 'Ставь станции.'), 0, (v) => (v < 320 ? v + 80 : null), (v) => L(`${v} km: a station`, `${v} км: станция`), '+ 80'),
});
C({ 'do-you-need-it/t5': io('list', ([a, b], L) => [[L('new lock', 'новый замок'), a], [L('light', 'свет'), b]]), 'do-you-need-it/t6': io('list', ([a, b, c], L) => [[L('link machines', 'связать машины'), a], [L('own fibre', 'своя нитка'), b], [L('twice', 'дважды'), c]]) });
/* ---------------------------------------------------------------- final mission */
T({
  'final-mission/t1': (L) => halving(L, L('Along one stretch.', 'По одному отрезку.'), 1000, 2),
  'final-mission/t2': (L) => el(Q.line(L, { nodes: [[L('north', 'север'), 'house'], ['·', 'jar1'], ['·', 'jar1'], ['·', 'jar1'], [L('south', 'юг'), 'house']], links: all(3), press: false, hint: L('Four stretches. Count what stands in between.', 'Четыре отрезка. Посчитай, что стоит между ними.') })),
  'final-mission/t3': (L) => el(cards(L, L('The thief opens the drawers.', 'Вор открывает ящики.'), [[L('station 1', 'станция 1'), '0 1'], [L('station 2', 'станция 2'), '1 1'], [L('station 3', 'станция 3'), L('1 0. And tomorrow quite different ones.', '1 0. А завтра совсем другие.')]])),
  'final-mission/t4': (L) => el(cards(L, L('What happens if it gets lost?', 'Что будет, если это потеряется?'), [[L('a linked pair', 'связанная пара'), L('Make a new one. Takes a moment.', 'Сделаем новую. Минутное дело.')], [L('the qubit', 'кубит'), L('Half a night of calculating is gone.', 'Пропало полночи вычислений.')]])),
  'final-mission/t5': (L) => el(counter(L, { hint: L('20 kilometres are 100 millionths.', '20 километров — это 100 миллионных.'), moves: [[L('20 km', '20 км'), 100]], times: 6 })),
});
C({ 'final-mission/t6': io('lamp', ([a], L) => [[L('links', 'связи'), a]], (L) => [L('off it goes', 'в путь'), L('wait', 'ждём')]) });
