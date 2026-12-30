// Scene 4: the ordinary ways, run and timed on the same file. Scene 5: what fewer questions are worth.
import { L, NB, num, upTo, plural, h, bytes, ms, about } from './show.js';
import { go, say, pick, tile } from '../../chain/quantum/ui.js';
import { job, ask, on, emit } from './store.js';
import { best, qubits } from './grover.js';

const checks = (n) => L(n === 1 ? 'check' : 'checks', plural(n, 'проверка', 'проверки', 'проверок')), steps = (n) => L(n === 1 ? 'step' : 'steps', plural(n, 'шаг', 'шага', 'шагов')), looks = (n) => L(n === 1 ? 'look-up' : 'look-ups', plural(n, 'взгляд', 'взгляда', 'взглядов'));
export function ordinary(el) {
  const top = h('div'), out = h('div'), msg = say(''), start = go(L('Run all of them', 'Запустить все'), run);
  const ready = () => job.member && job.member.status === 'bad' && !job.member.reason;
  function idle() { top.replaceChildren(about(job)); out.replaceChildren(); start.disabled = !ready(); msg.textContent = ready() ? L('Each way looks for the same wrong bit. The slow one is stopped after 3 seconds.', 'Каждый способ ищет один и тот же неверный бит. Медленный остановим через 3 секунды.') : L('There is no file for this. Choose an archive first.', 'Для этого нет файла. Сначала выбери архив.'); }
  async function run() {
    const m = job.member; start.disabled = true; msg.textContent = L('Running …', 'Считаю…'); let r; try { r = await ask('ordinary', { index: m.index }); } catch { idle(); return; } if (m !== job.member || r.stopped) return; start.disabled = false; start.textContent = L('Run them again', 'Запустить ещё раз'); job.ordinary = r; emit('ordinary');
    const { one, direct: d, leaps: j, grover: g } = r, mean = (r.candidates + 1) / 2, avg = (one.ms / one.checks) * mean, none = L('not possible here', 'здесь не работает'), pack = r.method === 8;
    const line = (name, what, work, time) => h('tr', {}, h('th', { scope: 'row' }, name, h('small', {}, what)), h('td', {}, work), h('td', {}, time));
    out.replaceChildren(h('table', { class: 'qk-designs qr-ways' }, h('thead', {}, h('tr', {}, [L('Way', 'Способ'), L('Work', 'Работа'), L('Time', 'Время')].map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {},
      line(L('One after another', 'Подряд'), pack ? L('turn a bit, unpack the file, compare', 'перевернуть бит, распаковать, сравнить') : L('turn a bit, read the whole file, compare', 'перевернуть бит, прочитать весь файл, сравнить'), `${num(one.checks)}${NB}${checks(one.checks)}${one.stopped ? L(', stopped', ', остановлено') : ''}`, one.stopped ? L(`over 3 s; about ${ms(avg)} on average`, `больше 3 с; в среднем около ${ms(avg)}`) : ms(one.ms)),
      line(L('The direct way', 'Прямой способ'), L('the difference of the two numbers names the place', 'разница двух чисел называет место'), d ? `${num(d.looks)}${NB}${L(d.looks === 1 ? 'look-up in a table' : 'look-ups in a table', `${looks(d.looks)} в таблицу`)}` : none, d ? ms(d.ms) : '–'),
      line(L('In leaps', 'Прыжками'), L('the same with small and large leaps through the file', 'то же, но маленькими и большими прыжками по файлу'), j ? `${num(j.steps)}${NB}${steps(j.steps)}` : none, j ? ms(j.ms) : '–'),
      line(L('Quantum computer, simulated', 'Квантовый компьютер, симуляция'), L(`every step works out ${num(g.N)} numbers`, `на каждом шаге считает ${num(g.N)} чисел`), `${num(g.questions)}${NB}${steps(g.questions)}`, ms(g.ms.ask + g.ms.steps)))));
    const sim = g.ms.ask + g.ms.steps;
    msg.textContent = g.found < 0 && one.found < 0 && !one.stopped ? L('No way finds a single bit that repairs this file. More than one is wrong.', 'Ни один способ не нашёл бита, который чинит файл. Неверен не один бит.')
      : pack ? L(`On average, checking one after another takes ${num(Math.round(mean))} checks. In a packed file one wrong bit upsets a great deal of the text, so the short cut does not work. Here fewer questions would be a real gain, but only a real quantum computer has it: the simulation has to unpack the file for every place as well.`, `В среднем проверка подряд — это ${num(Math.round(mean))} ${checks(Math.round(mean))}. В сжатом файле один неверный бит портит много текста, и короткий путь не работает. Меньше вопросов — здесь это был бы настоящий выигрыш, но только у настоящего квантового компьютера: симуляция всё равно распаковывает файл для каждого места.`)
        : d ? L(`The direct way was ${sim / d.ms < 2 ? 'the quickest' : `about ${num(Number((sim / d.ms).toPrecision(2)))} times as fast as the simulated quantum computer`}. That is why recovery programs do not need one for this. The times are from your device and change a little from run to run.`, `Прямой способ оказался ${sim / d.ms < 2 ? 'самым быстрым' : `примерно в ${num(Number((sim / d.ms).toPrecision(2)))} ${plural(Number((sim / d.ms).toPrecision(2)), 'раз', 'раза', 'раз')} быстрее симуляции квантового компьютера`}. Поэтому программам восстановления он для этого не нужен. Время измерено на твоём устройстве и от запуска к запуску немного меняется.`) : '';
  }
  on((what) => { if (what === 'archive') { start.textContent = L('Run all of them', 'Запустить все'); idle(); } });
  el.append(top, h('div', { class: 'qk-row' }, start), msg, out); idle();
}

const GATE = 1e-5; // seconds per logical step, assumed for a future machine by Hoefler, Häner, Troyer (2023)
export function real(el) {
  let size = 131072; const a = tile(L('questions one after another, on average', 'вопросов подряд, в среднем')), b = tile(L('questions with Grover’s algorithm', 'вопросов с алгоритмом Гровера')), c = tile(L('small steps in leaps, at most, on an ordinary processor', 'маленьких шагов прыжками, самое большее, на обычном процессоре')), p = h('p'), S = pick(L('Size of the file', 'Размер файла'), [16, 2048, 131072].map((x) => [x, bytes(x)]), size, (v) => { size = v; draw(); });
  function draw() {
    const M = 8 * size, k = best(2 ** qubits(M)), root = Math.ceil(Math.sqrt(M)); a.set(num(Math.round((M + 1) / 2))); b.set(num(k)); c.set(num(root + Math.ceil(M / root)));
    const d = job.ordinary?.direct, mine = d ? L(` The direct way has just taken ${ms(d.ms)} on your device for ${bytes(job.ordinary.csize)}.`, ` Прямому способу на твоём устройстве только что хватило ${ms(d.ms)} на ${bytes(job.ordinary.csize)}.`) : '';
    p.replaceChildren(L(`A published estimate assumes that a future machine needs 10 millionths of a second for one reliable step. Suppose a whole question took only one such step, which is far too kind. Then ${num(k)} questions would still take ${ms(k * GATE * 1000)}.${mine} `, `Опубликованная оценка отводит будущему квантовому компьютеру 10 миллионных долей секунды на один надёжный шаг. Пусть даже целый вопрос укладывается в один такой шаг, хотя это слишком щедро. Тогда ${num(k)} ${plural(k, 'вопрос займёт', 'вопроса займут', 'вопросов займут')} ${ms(k * GATE * 1000)}.${mine} `), h('a', { href: 'https://arxiv.org/abs/2307.00523', rel: 'noopener' }, 'Hoefler, Häner, Troyer'));
  }
  on((what) => { if (what === 'ordinary' || what === 'archive') draw(); });
  el.prepend(S, h('div', { class: 'qk-tiles qr-three' }, a, b, c)); el.append(h('h3', { class: 'small' }, L('Why fewer questions do not mean less time', 'Почему меньше вопросов — это не меньше времени')), h('div', { class: 'qr-sides' }, h('ul', { class: 'qk-tips' }, h('li', {}, L('For each question the machine has to work out the whole check number while all places are in play at once, on a circuit that can also run backwards.', 'На каждый вопрос квантовый компьютер считает контрольное число целиком, сразу для всех мест, и на схеме, которая умеет работать и в обратную сторону.')), h('li', {}, L('All the while it has to find and correct its own errors.', 'И всё это время он ищет и исправляет собственные ошибки.'))), h('div', {}, p))); draw();
}
