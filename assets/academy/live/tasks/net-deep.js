// What stands under the questions of the course "Networks in depth": mostly a small terminal with commands to tap, and lists that a gatekeeper goes through.
import { h, wait, digits, bulb, calm } from '../kit.js';
import { cards, bars, counter, css as own } from '../tools-qnet.js';
import { css as base } from '../tools-chain.js';
base(); own();
const el = (e) => ({ el: e.el || e }), say = (t) => h('p', { class: 'lv-hint' }, t), box = (...k) => h('div', { class: 'lv-tool d0' }, k);
/** A small terminal: commands to tap, answers on the screen. */
const term = (L, hint, list) => { const scr = h('pre', { class: 'd0-scr', 'aria-live': 'polite', translate: 'no' }, h('i', {}, '$ ')); const B = list.map(([c, out]) => h('button', { type: 'button', class: 'd0-cmd', translate: 'no', onclick: async () => { B.forEach((x) => { x.disabled = true; }); scr.replaceChildren(h('i', {}, '$ '), h('b', {}, c), '\n'); for (const x of out.split('\n')) { scr.append(`${x}\n`); await wait(calm() ? 0 : 90); } B.forEach((x) => { x.disabled = false; }); } }, c)); return el(box(say(hint), scr, h('div', { class: 'd0-row' }, B))); };
/** Two halves of an address: move the border. */
const border = (L, ip, hint, start = 24) => { let p = start; const row = h('div', { class: 'd0-ip', translate: 'no' }), out = h('output', { class: 'lv-sum' }), r = h('input', { type: 'range', min: 24, max: 28, value: p, 'aria-label': L('border', 'граница'), oninput: () => { p = Number(r.value); put(); } }); function put() { row.replaceChildren(h('b', {}, ip.split('.').slice(0, 3).join('.')), h('span', {}, `.${ip.split('.')[3]}`), h('em', {}, `/${p}`)); out.textContent = L(p > 24 ? `/${p}: half as many numbers as /${p - 1}` : `/${p}: the first three numbers are the street`, p > 24 ? `/${p}: вдвое меньше номеров, чем у /${p - 1}` : `/${p}: улица — первые три числа`); } put(); return el(box(say(hint), row, r, out)); };
/** A gatekeeper goes through his list. */
const keeper = (L, hint, rules, guests) => { const O = rules.map((r, i) => h('li', {}, h('b', {}, `${i + 1}. `), r[0])), out = h('output', { class: 'lv-sum' }), B = guests.map(([name, fits]) => h('button', { type: 'button', class: 'd0-cmd', onclick: async () => { B.forEach((x) => { x.disabled = true; }); O.forEach((x) => { x.className = ''; }); out.textContent = name; for (let i = 0; i < rules.length; i++) { O[i].className = 'look'; await wait(420); if (fits.includes(i)) { O[i].className = rules[i][1] ? 'yes' : 'no'; out.textContent = L(`${name}: line ${i + 1} fits. He reads no further.`, `${name}: подошла строка ${i + 1}. Дальше он не читает.`); break; } O[i].className = ''; if (i === rules.length - 1) out.textContent = L(`${name}: nothing fits.`, `${name}: не подошло ничего.`); } B.forEach((x) => { x.disabled = false; }); } }, name)); return el(box(say(hint), h('ol', { class: 'd0-list' }, O), h('div', { class: 'd0-row' }, B), out)); };
/** Things one can tick off: helps with counting, does not judge. */
const tick = (L, hint, list) => { const out = h('output', { class: 'lv-sum' }), B = list.map((t) => h('button', { type: 'button', class: 'd0-tick', 'aria-pressed': 'false', translate: 'no', onclick: (e) => { const b = e.currentTarget, on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); put(); } }, t)), put = () => { out.textContent = L(`crossed out: ${B.filter((b) => b.getAttribute('aria-pressed') === 'true').length}`, `вычеркнуто: ${B.filter((b) => b.getAttribute('aria-pressed') === 'true').length}`); }; put(); return el(box(say(hint), h('div', { class: 'd0-row' }, B), out)); };
/** The signs of a card address under a magnifying glass. */
const glass = (L, hint, macs) => el(box(say(hint), ...macs.map((m) => { const s = h('span', { class: 'd0-mac', translate: 'no' }, [...m].map((c) => h('i', {}, c))), b = h('button', { type: 'button', class: 'd0-cmd', onclick: () => { [...s.children].forEach((x, i) => x.classList.toggle('on', i === 1)); b.disabled = true; } }, L('second sign', 'второй знак')); return h('div', { class: 'd0-pair' }, s, b); })));
const more = (L, hint, moves, times, unit = '') => el(counter(L, { hint, moves, times, unit }));

export const tasks = {}, code = {}; const T = (s, o) => { for (const [k, v] of Object.entries(o)) tasks[`${s}/${k}`] = v; }, C = (s, f) => { code[`${s}/t5`] = f; };
const show = (v, L) => { if (Array.isArray(v)) return h('span', { class: 'd0-vals' }, v.map((x) => (Array.isArray(x) ? h('code', {}, x.map((y) => (y === true ? '✓' : y === false ? '—' : String(y))).join(' · ')) : h('code', {}, String(x))))); if (v && typeof v === 'object') return h('span', { class: 'd0-vals' }, Object.entries(v).map(([k, x]) => h('code', {}, `${k} ${x === true ? '✓' : x === false ? '✕' : x}`))); return h('code', {}, String(v)); };
const io = (rows, kind = 'text') => (L) => { const box_ = h('span', { class: 'b0-in d0-in' }), d = kind === 'num' ? digits() : null, b = kind === 'lamp' ? bulb() : null, t = h('span', { class: 'd0-vals' }), out = d ? d.el : b ? b.el : t; return { in: box_, out, before(a) { box_.replaceChildren(...rows(a, L).map(([k, v]) => h('p', {}, h('small', {}, k), show(v, L)))); if (d) return d.set(null); if (b) b.set(false); t.replaceChildren(); }, after(got) { if (d) return d.set(got, { count: true }); if (b) { b.set(got === true); return; } t.replaceChildren(...(Array.isArray(got) ? got : [got === '' || got == null ? L('(empty)', '(пусто)') : got]).map((x) => h('code', { class: 'on' }, String(x)))); } }; };

/* 1 */
T('your-terminal', {
  t1: (L) => term(L, L('Ask twice and compare.', 'Спроси дважды и сравни.'), [['ip addr', '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536\n    inet 127.0.0.1/8 scope host lo\n2: eth0: <BROADCAST,UP,LOWER_UP> mtu 1500\n    link/ether 0c:8b:52:11:40:9e\n    inet 192.168.1.23/24 scope global eth0'], ['ip -br addr', 'lo      UNKNOWN   127.0.0.1/8\neth0    UP        192.168.1.23/24']]),
  t2: (L) => term(L, L('Greet yourself and then a neighbour.', 'Поздоровайся с собой, а потом с соседом.'), [['ping 127.0.0.1', '64 bytes from 127.0.0.1: time=0.03 ms\n(lo: +1   eth0: +0)'], ['ping 192.168.1.1', '64 bytes from 192.168.1.1: time=1.24 ms\n(lo: +0   eth0: +1)']]),
  t3: (L) => tick(L, L('Cross out the lines without the word.', 'Вычеркни строки без нужного слова.'), ['lo', 'inet 1', 'link', 'eth0', 'link', 'inet 2', 'wlan0', 'inet 3', 'link']),
  t4: (L) => term(L, L('Try both.', 'Попробуй оба.'), [['netstat -tln', 'netstat: command not found'], ['ss -tln', 'State   Local Address:Port\nLISTEN  0.0.0.0:22\nLISTEN  0.0.0.0:443']]) });
C('your-terminal', io(([a, w], L) => [[L('lines', 'строки'), a], [L('word', 'слово'), w]]));
/* 2 */
T('same-street', {
  t1: (L) => border(L, '10.0.4.17', L('Left the street, right the house. Compare the left part with the answers.', 'Слева улица, справа дом. Сравни левую часть с ответами.')),
  t2: (L) => el(cards(L, L('Two numbers are not for living. Turn them over.', 'В двух номерах не живут. Переверни их.'), [['.0', L('The name of the street itself.', 'Имя самой улицы.')], ['.255', L('“To all in this street.”', '«Всем на этой улице».')], ['.23', L('An ordinary house.', 'Обычный дом.')]])),
  t3: (L) => border(L, '192.168.1.40', L('Move the border one step at a time.', 'Двигай границу по одному шагу.')),
  t4: (L) => term(L, L('You sit at a neighbour of the printer: 192.168.1.23.', 'Ты сидишь у соседа принтера: 192.168.1.23.'), [['ping 192.168.1.1', '64 bytes from 192.168.1.1: time=1.1 ms'], ['ping 192.168.2.40', '3 packets transmitted, 0 received, 100% packet loss']]) });
C('same-street', io(([a, b], L) => [[L('first', 'первый'), a], [L('second', 'второй'), b]], 'lamp'));
/* 3 */
T('card-and-neighbours', {
  t1: (L) => el(cards(L, L('Ask each of them: “Did you hear the call?”', 'Спроси каждого: «Ты слышал крик?»'), [[L('printer', 'принтер'), L('“Yes. But it was not about me.”', '«Да. Но искали не меня».')], [L('camera', 'камера'), L('“Yes, loud and clear.”', '«Да, хорошо слышно».')], [L('server in Sweden', 'сервер в Швеции'), L('“What call?”', '«Какой крик?»')]])),
  t2: (L) => term(L, L('From near to far.', 'От ближнего к дальнему.'), [['ip neigh', '192.168.1.1 dev eth0 FAILED\n192.168.1.40 dev eth0 FAILED'], ['ip -br link', 'eth0   DOWN   0c:8b:52:11:40:9e']]),
  t3: (L) => { let n = 0; const out = h('pre', { class: 'd0-scr', translate: 'no' }, h('i', {}, '$ ')), b = h('button', { type: 'button', class: 'd0-cmd', onclick: () => { n++; out.append(n === 1 ? '\nwho-has 192.168.1.40?\n192.168.1.40 is-at 9c:1d:…\nping → pong' : '\nping → pong'); if (n === 5) b.disabled = true; } }, 'ping 192.168.1.40'); return el(box(say(L('Greet five times.', 'Поздоровайся пять раз.')), out, h('div', { class: 'd0-row' }, b))); },
  t4: (L) => el(cards(L, L('Three letters have come in. Read the senders.', 'Пришли три письма. Прочитай отправителей.'), [[L('from socket 4', 'из гнезда 4'), 'from: 9c:1d:33…'], [L('from socket 1', 'из гнезда 1'), 'from: 0c:8b:52…'], [L('from socket 4 again', 'снова из гнезда 4'), 'from: 9c:1d:33…']])) });
C('card-and-neighbours', io(([a], L) => [[L('socket · sender', 'гнездо · отправитель'), a]]));
/* 4 */
T('a-new-face', {
  t1: (L) => glass(L, L('Put the glass on the second sign.', 'Наведи лупу на второй знак.'), ['3c:22:fb:01:9a:77', 'd6:41:0e:5b:c2:18', 'a4:83:e7:2c:55:90']),
  t2: (L) => el(cards(L, L('How does the laptop appear? Home, home, café.', 'Кем покажется ноутбук? Дом, дом, кафе.'), [['permanent', '0c:8b… · 0c:8b… · 0c:8b…'], ['random', '76:0d… · 2a:91… · ee:4f…'], ['stable-ssid', '5e:3c… · 5e:3c… · 9a:70…']])),
  t3: (L) => more(L, L('Every connection adds a line to the book.', 'Каждое подключение добавляет строчку в книгу.'), [[L('factory address', 'заводской адрес'), 1], [L('random', 'random'), 1]], 9),
  t4: (L) => term(L, L('Ask the shop what it sees.', 'Спроси у магазина, что он видит.'), [['tcpdump -e', L('203.0.113.77 > 198.51.100.84.443\n(card address: that of the last router)', '203.0.113.77 > 198.51.100.84.443\n(адрес карты — последнего роутера)')]]) });
C('a-new-face', io(([a], L) => [[L('card address', 'адрес карты'), a]], 'lamp'));
/* 5 */
T('a-rented-number', {
  t1: (L) => el(cards(L, L('Turn over: who says what?', 'Переверни: кто что говорит?'), [['Offer', L('“Take the 34.”', '«Возьми 34-й».')], ['ACK', L('“It is yours.”', '«Он твой».')], ['Discover', L('“Is there anybody?”', '«Есть тут кто?»')], ['Request', L('“I take it.”', '«Беру».')]])),
  t2: (L) => more(L, L('Let the hours go by.', 'Пусть идут часы.'), [[L('+1 hour', '+1 час'), 1]], 12, L(' h', ' ч')),
  t3: (L) => term(L, L('Look at what was handed out.', 'Посмотри, что выдали.'), [['ip -br addr', 'wlan0  UP  192.168.1.34/24'], ['ip route', 'default via 192.168.1.254\n192.168.1.0/24 dev wlan0'], ['ping 192.168.1.254', 'Destination Host Unreachable'], ['ping 192.168.1.1', '64 bytes from 192.168.1.1: time=1.2 ms']]),
  t4: (L) => more(L, L('Count: .100 is the first guest already.', 'Считай: .100 — это уже первый гость.'), [['.100', 1], ['+10', 10], ['+50', 50]], 12) });
C('a-rented-number', io(([a, b, t], L) => [[L('from, to', 'от и до'), [a, b]], [L('taken', 'заняты'), t]], 'num'));
/* 6 */
T('the-crossroads', {
  t1: (L) => term(L, L('Ask for two ways.', 'Спроси про две дороги.'), [['ip route get 192.168.1.40', '192.168.1.40 dev eth0'], ['ip route get 198.51.100.84', '198.51.100.84 via 192.168.1.1 dev eth0']]),
  t2: (L) => more(L, L('Start at 64. Let the letter pass one crossroads.', 'Начни с 64. Проводи письмо через перекрёсток.'), [[L('set out: 64', 'в путь: 64'), 64], [L('one crossroads', 'перекрёсток'), -1]], 8),
  t3: (L) => el(cards(L, L('The notebook of the site.', 'Блокнот сайта.'), [[L('visitor 1', 'гость 1'), '203.0.113.77 : 40001'], [L('visitor 2', 'гость 2'), '203.0.113.77 : 40002'], [L('visitor 3', 'гость 3'), '203.0.113.77 : 40003']])),
  t4: (L) => term(L, L('Walk it.', 'Пройди путь.'), [['tracepath shop.example', ' 1:  192.168.1.1      0.8ms\n 2:  203.0.113.1      6.1ms\n 3:  192.0.2.44      11.9ms\n 4:  198.51.100.84   12.7ms reached']]) });
C('the-crossroads', io(([a, d], L) => [[L('notebook', 'блокнот'), a], [L('answer comes to', 'ответ пришёл на'), d]]));
/* 7 */
T('names', {
  t1: (L) => term(L, L('Compare three answers.', 'Сравни три ответа.'), [['dig shop.example', 'status: NOERROR\nshop.example.  A  198.51.100.84'], ['dig shop.exampel', 'status: NXDOMAIN'], ['dig @192.168.1.99 shop.example', 'timed out; no servers could be reached']]),
  t2: (L) => term(L, L('By number and by name.', 'По номеру и по имени.'), [['curl -I https://198.51.100.84', 'HTTP/2 200'], ['curl -I https://shop.example', 'curl: (6) Could not resolve host']]),
  t3: (L) => more(L, L('Fill it up with minutes.', 'Набери минутами.'), [[L('+1 minute', '+1 минута'), 60]], 8, L(' s', ' с')),
  t4: (L) => term(L, L('Ask three.', 'Спроси троих.'), [['dig +short shop.example', '198.51.100.250'], ['dig +short @203.0.113.1 shop.example', '198.51.100.84'], ['dig +short @192.0.2.53 shop.example', '198.51.100.84']]) });
C('names', io(([a, u, n], L) => [[L('number', 'номер'), a], [L('valid until', 'действует до'), u], [L('now', 'сейчас'), n]]));
/* 8 */
T('doors', {
  t1: (L) => el(cards(L, L('Knock at 5432.', 'Постучи в 5432.'), [[L('from the same machine', 'с этой же машины'), L('“Come in!”', '«Войдите!»')], [L('from the neighbour', 'от соседа'), 'Connection refused'], [L('from the street', 'с улицы'), 'timed out']])),
  t2: (L) => term(L, L('Compare the times.', 'Сравни время.'), [['curl http://10.0.0.8:8001', 'Connection refused      (0.002 s)'], ['curl http://10.0.0.99:8001', 'timed out               (75 s)']]),
  t3: (L) => tick(L, L('Cross out the doors to the cellar.', 'Вычеркни двери в подвал.'), ['0.0.0.0:22', '0.0.0.0:443', '127.0.0.1:6379', '127.0.0.1:631', '0.0.0.0:8000']),
  t4: (L) => term(L, L('Look at the word in brackets.', 'Посмотри на слово в скобках.'), [['systemctl status demo', 'Loaded: loaded (enabled)\nActive: inactive (dead)'], ['systemctl status old', 'Loaded: loaded (disabled)\nActive: inactive (dead)']]) });
C('doors', io(([a], L) => [[L('lines', 'строки'), a]]));
/* 9 */
T('on-the-wire', {
  t1: (L) => term(L, L('Listen to both doors of your own server.', 'Послушай обе двери своего сервера.'), [['tcpdump -A port 80', '10.0.0.5 > 10.0.0.8.80: GET /login?pin=8080'], ['tcpdump -A port 443', '10.0.0.5 > 10.0.0.8.443: ....k.3..Zq....']]),
  t2: (L) => el(cards(L, L('Whose network is it?', 'Чья это сеть?'), [[L('my flat', 'моя квартира'), L('Mine.', 'Моя.')], [L('café', 'кафе'), L('Belongs to the owner. The letters belong to the guests.', 'Хозяина. А письма — гостей.')], [L('neighbours', 'соседи'), L('Not mine, even without a lock.', 'Не моя, даже без замка.')]])),
  t3: (L) => tick(L, L('Cross out whoever has an envelope.', 'Вычеркни тех, у кого есть конверт.'), ['http', 'https', 'http', 'ssh']),
  t4: (L) => el(cards(L, L('The switch reads its table.', 'Коммутатор смотрит в таблицу.'), [[L('letter for the server', 'письмо серверу'), L('Socket 3. Only there.', 'Гнездо 3. Только туда.')], [L('call to everybody', 'крик для всех'), L('All sockets.', 'Во все гнёзда.')]])) });
C('on-the-wire', io(([a], L) => [[L('door · envelope', 'дверь · конверт'), a]]));
/* 10 */
T('the-wall', {
  t1: (L) => keeper(L, L('Send two other guests through the list first.', 'Сначала пропусти через список двух других гостей.'), [['allow 443 · all', true], ['deny · 198.51.100.7', false]], [['192.0.2.8 → 443', [0]], ['198.51.100.7 → 22', [1]]]),
  t2: (L) => el(cards(L, L('What happens if this one comes first?', 'Что будет, если эта команда первая?'), [['enable', L('The door slams. You are outside.', 'Дверь захлопнулась. Ты снаружи.')], ['allow … port 22', L('Nothing yet: the list waits.', 'Пока ничего: список ждёт.')], ['default deny', L('Nothing yet: he is not standing there.', 'Пока ничего: привратника ещё нет.')]])),
  t3: (L) => keeper(L, L('Four guests knock at door 22.', 'Четыре гостя стучатся в дверь 22.'), [['deny · A', false], ['allow 22 · all', true], ['deny · B', false], ['deny · C', false]], [['A', [0]], ['B', [1, 2]], ['C', [1, 3]], ['D', [1]]]),
  t4: (L) => el(bars(L, [[L('a password of 8 small letters', 'пароль из 8 маленьких букв'), 38, L('38 bits', '38 бит')], [L('a key (Ed25519)', 'ключ (Ed25519)'), 128, L('128 bits', '128 бит')]], { hint: L('How much is there to guess? Each bit doubles the work.', 'Сколько угадывать? Каждый бит удваивает работу.') })) });
C('the-wall', io(([a, g], L) => [[L('list', 'список'), a], [L('guest', 'гость'), g]]));
/* 11 */
T('rooms', {
  t1: (L) => el(cards(L, L('The till calls. Who hears it?', 'Касса кричит. Кто слышит?'), [[L('server, room 1', 'сервер, комната 1'), L('“I hear you!”', '«Слышу!»')], [L('laptop, room 1', 'ноутбук, комната 1'), L('“Me too!”', '«И я!»')], [L('guest, room 20', 'гость, комната 20'), L('(silence)', '(тишина)')]])),
  t2: (L) => term(L, L('You sit in the camera.', 'Ты сидишь в камере.'), [['ip -br addr', 'eth0  UP  10.88.0.20/24'], ['tracepath 192.168.1.11', ' 1:  10.88.0.1      0.4ms\n 2:  192.168.1.11   0.9ms reached']]),
  t3: (L) => el(cards(L, L('Turn over: which group?', 'Переверни: какая группа?'), [[L('till, server', 'касса, сервер'), L('own', 'свои')], [L('phones of visitors', 'телефоны посетителей'), L('guests', 'гости')], [L('camera, television', 'камера, телевизор'), L('things', 'вещи')]])),
  t4: (L) => keeper(L, L('The gatekeeper has a line for conversations already begun.', 'У привратника есть строка для уже начатых разговоров.'), [[L('answers to questions from inside: let in', 'ответы на вопросы изнутри — впустить'), true], [L('things → own network: no', 'вещи → своя сеть — нет'), false]], [[L('a question from the camera', 'вопрос от камеры'), [1]], [L('an answer of the camera', 'ответ камеры'), [0, 1]]]) });
C('rooms', io(([a, c], L) => [[L('machine · room', 'машина · комната'), a], [L('calls', 'кричит'), c]]));
/* 12 */
T('radio', {
  t1: (L) => el(bars(L, [[L('2.4 GHz: what is left behind two walls', '2,4 ГГц: что осталось за двумя стенами'), 60, '60'], [L('5 GHz', '5 ГГц'), 25, '25'], [L('6 GHz', '6 ГГц'), 12, '12']], { hint: L('A rough comparison: 100 before the walls. Press the lines.', 'Грубое сравнение: перед стенами было 100. Нажимай на строки.') })),
  t2: (L) => el(cards(L, L('Try the locks on 6 GHz.', 'Примерь замки на 6 ГГц.'), [['WEP', L('From 1997. Broken in minutes.', 'Из 1997 года. Открывается за минуты.')], ['WPA2', L('“Not allowed here.”', '«Сюда нельзя».')], ['WPA3', L('Clicks.', 'Щёлкнул.')]])),
  t3: (L) => term(L, L('Look around.', 'Оглядись.'), [['nmcli device wifi', 'SSID    BAND      SIGNAL  SECURITY\ncafe    5 GHz     61      WPA3\ncafe    2.4 GHz   93      --']]),
  t4: (L) => more(L, L('Let the years go by, beginning in 2026.', 'Пусть идут годы, начиная с 2026-го.'), [[L('+1 year', '+1 год'), 1]], 6, L(' y.', ' г.')) });
C('radio', io(([a, m], L) => [[L('name · lock', 'имя · замок'), a], [L('mine', 'моя'), m]], 'num'));
/* 13 */
T('long-numbers', {
  t1: (L) => el(cards(L, L('Try to write the zeros back.', 'Попробуй вернуть нули.'), [['fe80::1', 'fe80:0:0:0:0:0:0:1'], ['2001:db8::5:1', '2001:db8:0:0:0:0:5:1'], ['a::b::c', L('How many zeros where? Nobody knows.', 'Сколько нулей где? Никто не знает.')]])),
  t2: (L) => tick(L, L('Eight places. Cross out those that are visible.', 'Восемь мест. Вычеркни те, что видны.'), ['2001', 'db8', '·', '·', '·', '·', '·', '7']),
  t3: (L) => term(L, L('Look at the word behind scope.', 'Посмотри на слово после scope.'), [['ip -6 addr', '2: eth0:\n    inet6 2001:db8:20:1::7/64 scope global\n    inet6 fe80::c0c1:e065:caba:edbd/64 scope link']]),
  t4: (L) => keeper(L, L('The list in a good router.', 'Список в хорошем роутере.'), [[L('answers to questions from inside: let in', 'ответы на вопросы изнутри — впустить'), true], [L('everything else from outside: no', 'всё остальное снаружи — нет'), false]], [[L('the page you have opened', 'страница, которую ты открыл'), [0, 1]], [L('a stranger who knows your number', 'чужой, который знает твой номер'), [1]]]) });
C('long-numbers', io(([a], L) => [[L('address', 'адрес'), a]]));
/* final */
T('final-mission', {
  t1: (L) => term(L, L('From near to far.', 'От ближнего к дальнему.'), [['resolvectl query shop.example', 'shop.example: 198.51.100.84\n-- Data from: cache'], ['ping 192.168.1.1', 'Destination Host Unreachable'], ['ip -br link', 'eth0  DOWN']]),
  t2: (L) => tick(L, L('Cross out what is not in the room “own”.', 'Вычеркни тех, кто не в комнате «свои».'), [L('laptop', 'ноутбук'), L('till', 'касса'), L('camera', 'камера'), L('server', 'сервер'), L('phone', 'телефон'), L('database', 'база'), L('phone', 'телефон')]),
  t3: (L) => term(L, L('You stand in the street.', 'Ты стоишь на улице.'), [['curl -I http://shop.example:8081', 'curl: (28) Connection timed out'], ['curl -I https://shop.example', 'HTTP/2 200']]),
  t4: (L) => el(cards(L, L('Ask about the last update.', 'Спроси про последнее обновление.'), [[L('laptop', 'ноутбук'), L('Last Tuesday.', 'В прошлый вторник.')], [L('server', 'сервер'), L('Tonight, by itself.', 'Сегодня ночью, сам.')], [L('television', 'телевизор'), L('In the year it was bought.', 'В тот год, когда его купили.')]])) });
C('final-mission', io(([a], L) => [[L('checks', 'проверки'), a]]));
