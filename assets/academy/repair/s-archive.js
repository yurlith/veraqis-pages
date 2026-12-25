// Scene 2: a sample or your own ZIP, its files and which of them do not fit their check number.
import { L, NB, num, plural, h, hex, bytes, kindOf, readable, picture } from './show.js';
import { go, alt, say, pick } from '../../chain/quantum/ui.js';
import { job, ask, on, emit, take, choose } from './store.js';
import { SAMPLES } from './texts.js';

const NAMES = [['note', L('A short note', 'Короткая записка')], ['page', L('A page of text', 'Страница текста')], ['packed', L('The same page, packed', 'Та же страница, сжатая')], ['photo', L('A photo', 'Снимок')], ['two', L('Two wrong bits', 'Два неверных бита')]];
const STUDIO = () => h('a', { href: '/studio/engine/' }, L('our recovery tools', 'наши инструменты восстановления'));
const ERRORS = {
  nozip: () => [L('This is not a ZIP archive: the marks of one are missing.', 'Это не ZIP-архив: в файле нет его меток.')],
  big: () => [L('This archive is larger than 64 MB. That is too much for this page.', 'Архив больше 64 МБ. Для этой страницы это слишком много.')],
  zip64: () => [L('This is a ZIP64 archive, the kind for very large files. This page cannot read it. Try ', 'Это архив ZIP64, вариант для очень больших файлов. Эта страница его не читает. Попробуй '), STUDIO(), '.'],
  parts: () => [L('This is one part of an archive in several parts. This page needs the whole archive in one file.', 'Это одна часть архива из нескольких частей. Странице нужен весь архив одним файлом.')],
  end: () => [L('The end of the archive is damaged or missing: the place that says where the table of contents is. There is nothing to compare without it. This page repairs contents, not structure. For that there are ', 'Конец архива повреждён или потерян — место, где записано, откуда начинается оглавление. Без него сравнивать не с чем. Эта страница чинит содержимое, а не структуру. Для неё есть '), STUDIO(), '.'],
  index: () => [L('The table of contents of the archive is damaged. This page repairs contents, not structure. For that there are ', 'Оглавление архива повреждено. Эта страница чинит содержимое, а не структуру. Для неё есть '), STUDIO(), '.'],
};
const WORD = { ok: L('fits', 'сходится'), bad: L('does not fit', 'не сходится'), copy: L('one copy of the number is wrong', 'одна копия числа неверна'), header: L('header damaged', 'заголовок повреждён'), locked: L('encrypted, not checked', 'зашифрован, не проверялся'), method: L('packed in another way, not checked', 'сжат другим способом, не проверялся'), big: L('too large, not checked', 'слишком большой, не проверялся') };
const FIELD = { name: L('name', 'имя'), method: L('kind of packing', 'способ сжатия'), flags: L('flags', 'флаги'), size: L('size', 'размер'), extra: L('length of the extra field', 'длина дополнительного поля'), place: L('address', 'адрес') };

export function archive(el) {
  const file = h('input', { type: 'file', id: 'qr-file', class: 'qr-file', onchange: () => { if (file.files[0]) load(file.files[0]); file.value = ''; } }), own = h('label', { for: 'qr-file', class: 'qk-btn' }, L('Open your own ZIP', 'Открыть свой ZIP'));
  const kinds = NAMES.filter(([k]) => k !== 'packed' || typeof CompressionStream !== 'undefined'), chooser = pick(L('Sample archive with one random bit turned over', 'Пример: архив, где перевёрнут один случайный бит'), kinds, 'note', sample), msg = say(L('One moment …', 'Секунду…')), body = h('div', { class: 'qr-list' }), facts = h('div', { class: 'qr-facts' });
  let turn = 0;
  async function sample(kind) { const mine = ++turn; chooser.set(kind); try { const list = await ask('sample', { kind, files: SAMPLES[kind] }); if (mine === turn) take(list, kind === 'page' || kind === 'two' ? 'page.zip' : `${kind}.zip`, kind); } catch { fail(); } }
  async function load(f) {
    const mine = ++turn; chooser.set(null); if (f.size > 64 << 20) { take({ error: 'big' }, f.name, 'own'); return; }
    msg.textContent = L('Reading …', 'Читаю…'); try { const b = await f.arrayBuffer(), list = await ask('load', { bytes: b }, null, [b]); if (mine === turn) take(list, f.name, 'own'); } catch { fail(); }
  }
  const fail = () => { msg.textContent = L('Something went wrong while reading. Please load the page again.', 'При чтении что-то сломалось. Обнови страницу.'); };
  for (const t of ['dragover', 'drop']) el.addEventListener(t, (e) => { e.preventDefault(); if (t === 'drop' && e.dataTransfer.files[0]) load(e.dataTransfer.files[0]); });
  on((what) => { if (what === 'archive') draw(); if (what === 'broken') fail(); });

  function draw() {
    const { list, member: m } = job; body.replaceChildren(); facts.replaceChildren();
    if (list.error) { msg.replaceChildren(...ERRORS[list.error]()); return; }
    const all = list.members, wrong = all.filter((x) => !['ok'].includes(x.status)), rows = [...wrong, ...all.filter((x) => x.status === 'ok')].slice(0, 60);
    const badOnes = all.filter((x) => x.status === 'bad' || x.status === 'copy'), n = all.length;
    msg.textContent = !n ? L('The archive is empty.', 'Архив пустой.') : badOnes.length ? L(`${num(n)} ${n === 1 ? 'file' : 'files'} in the archive, ${badOnes.length === 1 ? 'one does' : `${num(badOnes.length)} do`} not fit the check number.`, `Файлов в архиве: ${num(n)}. Не сходится с контрольным числом: ${num(badOnes.length)}.`)
      : wrong.length ? L('No contents were found damaged, but not everything could be checked. See the list.', 'Повреждённого содержимого не нашлось, но проверить удалось не всё. Смотри список.') : L(`${n === 1 ? 'The file fits its' : `All ${num(n)} files fit their`} check number. There is nothing to repair here.`, `Все файлы сходятся со своими контрольными числами (${num(n)}). Чинить здесь нечего.`);
    if (list.notes?.length) body.append(h('p', { class: 'qr-reason' }, L('The table of contents contradicts itself in one place (number of entries or its length).', 'Оглавление в одном месте противоречит само себе: не сходится число записей или его длина.')));
    if (n) body.append(h('ul', {}, rows.map((x) => h('li', { class: `is-${x.status}`, 'aria-current': x === m ? 'true' : null }, h('b', {}, x.name), h('span', { class: `qk-chip ${x.status === 'ok' ? 'safe' : x.status === 'bad' ? 'open' : 'part'}` }, WORD[x.status]), h('small', {}, line(x)),
      badOnes.length > 1 && x !== m && badOnes.includes(x) ? alt(L('Work on this one', 'Взяться за этот'), () => choose(x)) : null))));
    if (n > rows.length) body.append(h('p', { class: 'qk-note' }, L(`and ${num(n - rows.length)} more, all in order`, `и ещё ${num(n - rows.length)}, все в порядке`)));
    if (!badOnes.length && !wrong.length) { const x = all.filter((q) => q.able).sort((p, q) => q.csize - p.csize)[0]; if (x) facts.append(h('p', {}, L(`Want to see the search on this archive all the same? One random bit of “${x.name}” is turned over, only in the copy on this page.`, `Хочешь всё равно увидеть поиск на этом архиве? Перевернём один случайный бит в файле «${x.name}» — только в копии на этой странице.`)), go(L('Spoil one bit', 'Испортить один бит'), async () => take(await ask('damage', { index: x.index }), job.name))); }
    if (m) plan(m); preview(m);
  }
  const line = (x) => {
    if (x.status === 'header') return `${L('Two descriptions of this file contradict each other', 'Два описания этого файла противоречат друг другу')}${x.why.length ? ` (${[...new Set(x.why)].map((w) => FIELD[w]).join(', ')})` : ''}. ${x.intact ? L('The contents are sound: they fit the check number.', 'Само содержимое цело: оно сходится с числом.') : L('The contents could not be found or checked.', 'Найти или проверить содержимое не удалось.')} ${L('This page does not guess which description is right.', 'Какое описание верное, эта страница не угадывает.')}`;
    if (x.status === 'locked') return L('This site does not break passwords.', 'Этот сайт не взламывает пароли.'); const size = x.method === 8 ? L(`${bytes(x.usize)}, packed into ${bytes(x.csize)}`, `${bytes(x.usize)}, сжато до ${bytes(x.csize)}`) : bytes(x.usize);
    if (!x.crc.length || x.status === 'method' || x.status === 'big') return size; if (x.status === 'ok') return `${size} · ${hex(x.actual)}`;
    return `${size} · ${L('in the archive', 'в архиве')} ${[...new Set(x.crc.map((k) => k.value))].map(hex).join(L(' or ', ' или '))}, ${x.actual === null ? L('and the contents do not unpack at all', 'а содержимое вообще не распаковывается') : `${L('worked out', 'посчитано')} ${hex(x.actual)}`}`;
  };
  function plan(m) {
    if (m.status === 'copy') { facts.append(h('p', {}, L('A ZIP archive keeps the check number in more than one place. The contents fit one copy, so the other copy is wrong. No search is needed: the page writes the proven number over it.', 'ZIP хранит контрольное число не в одном месте. Содержимое сходится с одной копией, значит неверна другая. Искать ничего не надо: страница запишет поверх неё проверенное число.')), h('a', { class: 'qk-btn go', href: '#result' }, L('To the repaired archive', 'К исправленному архиву'))); return; }
    if (m.reason === 'long') { facts.append(h('p', {}, L(`The search would need ${m.n} qubits here: ${num(m.N)} numbers, all worked out again in each of ${num(m.steps)} steps. That is too long for a phone, so the page stops at 128 KB. The direct way, which this page shows after the search, has no such trouble.`, `Для поиска здесь нужно ${m.n} ${plural(m.n, 'кубит', 'кубита', 'кубитов')}: ${num(m.N)} чисел, и каждое пересчитывается на каждом из ${num(m.steps)} шагов. Телефону это слишком долго, поэтому страница останавливается на 128 КБ. Прямому способу, о котором речь после поиска, это не мешает.`)), go(L('Repair it the direct way', 'Починить прямым способом'), async (e) => { e.target.disabled = true; job.search = await ask('shortcut', { index: m.index }); emit('search'); document.getElementById('qr-to-result').click(); }), h('a', { id: 'qr-to-result', href: '#result', hidden: true }, '')); return; }
    if (m.reason === 'work') { facts.append(h('p', {}, L(`This file is packed, and it is too large for the search. After every turned bit the page would have to unpack it anew: ${num(m.candidates)} times ${bytes(m.usize)}. The page only does this for small files, up to about 8 KB when packed. The direct way, shown after the search, does not work for packed files.`, `Этот файл сжат, и для поиска он слишком большой. После каждого перевёрнутого бита его пришлось бы распаковывать заново: ${num(m.candidates)} раз по ${bytes(m.usize)}. Страница делает это только с маленькими файлами, примерно до 8 КБ в сжатом виде. Прямой способ, о котором речь после поиска, со сжатыми файлами не работает.`)), h('p', {}, L('Try ', 'Попробуй '), STUDIO(), '.')); return; }
    if (m.reason) { facts.append(h('p', {}, L('There are no contents to search in.', 'Искать не в чем: содержимого нет.'))); return; }
    const t = (v, text) => h('p', { class: 'qk-tile' }, h('b', {}, v), h('span', {}, text));
    facts.append(h('div', { class: 'qr-plan' }, t(num(m.candidates), L(`places where the wrong bit can be: ${num(m.csize)} bytes × 8`, `мест, где может сидеть неверный бит: ${num(m.csize)} байт × 8`)), t(num(m.n), L(`${m.n === 1 ? 'qubit' : 'qubits'} to number all the places, because 2 to the power of ${m.n} is ${num(m.N)}`, `${plural(m.n, 'кубит', 'кубита', 'кубитов')} хватит на все места: 2 в степени ${m.n} — это ${num(m.N)}`)), t(num(m.steps), L(`${m.steps === 1 ? 'step' : 'steps'} of the search`, `${plural(m.steps, 'шаг', 'шага', 'шагов')} поиска`))));
  }
  async function preview(m) {
    if (!m || m.status !== 'bad' || m.csize > 131072 || m.usize > 1 << 20) return; const mine = job.list, { now } = await ask('peek', { index: m.index }); if (mine !== job.list || m !== job.member || !now) return;
    const k = kindOf(now, m.name); if (k === 'bytes') return; const box = h('details', { class: 'qr-look' }, h('summary', {}, L('Look into the damaged file', 'Заглянуть в повреждённый файл'))); facts.append(box);
    if (k === 'image') box.append(h('p', { class: 'qk-note' }, L('Do you see nothing wrong? Then the bit has hit a spot where it changes only a few dots. The check number notices it all the same.', 'Не видишь ошибки? Значит, бит попал туда, где он портит всего несколько точек. Контрольное число всё равно это замечает.')));
    box.append(k === 'image' ? await picture(now, L('The damaged picture', 'Повреждённая картинка')) : h('p', { class: 'qr-page', tabindex: '0', role: 'region', 'aria-label': m.name }, readable(now.subarray(0, 6000))));
  }
  el.append(chooser, h('div', { class: 'qk-row' }, file, own, alt(L('Another random place', 'Другое случайное место'), () => { if (job.kind === 'own' || !job.kind) sample('note'); else sample(job.kind); })), msg, body, facts); sample('note');
}
