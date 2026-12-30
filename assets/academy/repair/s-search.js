// Scene 3: Grover's search as it runs, and the archive that comes out of it.
import { L, RU, NB, num, plural, h, hex, bytes, ms, spot, kindOf, readable, difference, marked, row, picture, about } from './show.js';
import { go, alt, say, tile, share, calm, s as svg } from '../../chain/quantum/ui.js';
import { job, ask, on, emit, take } from './store.js';

const RAMP = [[0, 27, 19, 66], [60, 96, 78, 196], [130, 96, 190, 214], [255, 236, 255, 249]], LUT = Array.from({ length: 256 }, (_, v) => { let i = 0; while (v > RAMP[i + 1][0]) i++; const [a, b] = [RAMP[i], RAMP[i + 1]], k = (v - a[0]) / (b[0] - a[0]); return [1, 2, 3].map((c) => Math.round(a[c] + k * (b[c] - a[c]))); });

/** The state as a picture: bars for few candidates, a map with one dot per group of candidates for many. */
function map() {
  const c = h('canvas', { role: 'img', class: 'qr-map' }), g = c.getContext('2d'), small = h('canvas'); let f = null, m = null, ring = null;
  const draw = () => {
    const W = Math.round(c.clientWidth * Math.min(3, devicePixelRatio || 1)); if (!W) return; const bars = f ? f.probs : m ? m.n <= 7 : false, cells = m ? Math.min(m.n, 14) : 14, w = 2 ** Math.ceil(cells / 2), hh = 2 ** Math.floor(cells / 2), H = Math.round(bars ? W * 0.62 : (W * hh) / w); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    g.fillStyle = '#130c30'; g.fillRect(0, 0, W, H); if (!m) return; const u = W / 360, N = 2 ** m.n;
    if (bars) {
      const p = f ? f.probs : new Float64Array(N).fill(1 / N), base = H - 8 * u, top = 14 * u, bw = W / N; g.strokeStyle = '#4b3f86'; g.lineWidth = u; for (const y of [0, 0.5, 1]) { g.beginPath(); g.moveTo(0, base - y * (base - top)); g.lineTo(W, base - y * (base - top)); g.stroke(); }
      g.fillStyle = '#c0b8e8'; g.font = `${12 * u}px system-ui,sans-serif`; g.textBaseline = 'top'; g.fillText(RU ? '100\u00a0%' : '100%', 4 * u, top + 3 * u); g.fillText(RU ? '50\u00a0%' : '50%', 4 * u, base - 0.5 * (base - top) + 3 * u);
      p.forEach((x, i) => { const [r, gg, b] = LUT[Math.min(255, Math.round(60 + 195 * Math.min(1, x * 1.3)))]; g.fillStyle = `rgb(${r},${gg},${b})`; const t = Math.max(u, x * (base - top)); g.fillRect(i * bw + bw * 0.12, base - t, Math.max(1, bw * 0.76), t); });
      if (ring != null) { g.strokeStyle = '#ffb37f'; g.lineWidth = 2.5 * u; g.beginPath(); g.arc((ring + 0.5) * bw, base - Math.max(u, p[ring] * (base - top)), 9 * u, 0, 7); g.stroke(); }
      return;
    }
    const lv = f ? f.levels : null, img = new ImageData(w, hh); small.width = w; small.height = hh; for (let i = 0; i < w * hh; i++) { const q = LUT[lv ? lv[i] : 60]; img.data.set([q[0], q[1], q[2], 255], 4 * i); } small.getContext('2d').putImageData(img, 0, 0); g.imageSmoothingEnabled = false; g.drawImage(small, 0, 0, W, H);
    const each = N / (w * hh), last = m.candidates / each, y = Math.floor(last / w), x = last % w, k = W / w; // the part beyond the end of the file
    if (last < w * hh) { g.fillStyle = '#0b0720b8'; g.fillRect(x * k, y * k, W - x * k, k); g.fillRect(0, (y + 1) * k, W, H); }
    const at = ring != null ? Math.floor(ring / each) : f && f.top > 0.02 && f.top * N > 8 ? f.at : null;
    if (at != null) { const X = ((at % w) + 0.5) * k, Y = (Math.floor(at / w) + 0.5) * k, r = Math.max(9 * u, k); g.fillStyle = '#ecfff9'; if (ring != null || (f && f.levels[at] > 200)) g.fillRect(X - Math.max(k, 3 * u) / 2, Y - Math.max(k, 3 * u) / 2, Math.max(k, 3 * u), Math.max(k, 3 * u)); g.strokeStyle = '#ffb37f'; g.lineWidth = 2.5 * u; g.beginPath(); g.arc(X, Y, r, 0, 7); g.stroke(); }
  };
  new ResizeObserver(draw).observe(c);
  return Object.assign(c, { set(member, frame, mark = null) { m = member; f = frame; ring = mark; draw(); } });
}
/** The chance after every step, drawn as it comes. */
function curve() {
  const line = svg('path', { class: 'l' }), dot = svg('circle', { r: 4, class: 'd' }), el = svg('svg', { viewBox: '0 0 320 96', class: 'qr-curve', role: 'img' }, svg('path', { class: 'g', d: 'M34 10H312M34 45H312M34 80H312' }), svg('text', { x: 31, y: 14 }, '100%'), svg('text', { x: 31, y: 49 }, '50%'), svg('text', { x: 31, y: 84 }, '0%'), line, dot); let pts = [];
  return Object.assign(el, { clear() { pts = []; line.setAttribute('d', ''); dot.setAttribute('cx', 34); dot.setAttribute('cy', 80); }, add(k, K, p) { const x = 34 + (278 * k) / Math.max(1, K), y = 80 - 70 * p; pts.push(`${x.toFixed(1)} ${y.toFixed(1)}`); line.setAttribute('d', `M${pts.join('L')}`); dot.setAttribute('cx', x); dot.setAttribute('cy', y); el.setAttribute('aria-label', L(`Chance after ${num(k)} steps: ${share(p)}`, `Вероятность после ${num(k)} шагов: ${share(p)}`)); } });
}

export function search(el) {
  const top = h('div'), pic = map(), cap = h('figcaption'), line = curve(), step = tile(L('step', 'шаг')), hit = tile(L('chance of finding the right place', 'вероятность попасть в нужное место')), msg = say(''), more = h('span', { class: 'qr-more' }); let running = false;
  const start = go(L('Start the search', 'Начать поиск'), () => (running ? halt() : run())), halt = () => { ask('stop'); };
  const ready = () => job.member && job.member.status === 'bad' && !job.member.reason;
  function idle() {
    const m = job.member; running = false; start.textContent = job.search ? L('Search again', 'Искать ещё раз') : L('Start the search', 'Начать поиск'); start.classList.add('go'); start.disabled = !ready(); top.replaceChildren(about(job)); more.replaceChildren(); line.clear();
    if (!ready()) { pic.set(null, null); step.set('–'); hit.set('–'); cap.textContent = ''; msg.textContent = m && m.status === 'copy' ? L('No search is needed here: only a copy of the check number is wrong.', 'Искать не нужно: неверна только копия контрольного числа.') : L('There is no file for the search. Choose an archive first.', 'Для поиска нет файла. Сначала выбери архив.'); return; }
    pic.set(m, null); pic.setAttribute('aria-label', L('All places are equally likely.', 'Все места одинаково вероятны.')); step.set(L(`0 of ${num(m.steps)}`, `0 из ${num(m.steps)}`)); hit.set(share(1 / m.N)); caption(m);
    msg.textContent = L(`One of ${num(m.candidates)} places is wrong. At the start all of them are equally likely.`, `Неверный бит находится в одном из ${num(m.candidates)} мест. Вначале все они одинаково вероятны.`);
  }
  function caption(m) {
    const each = 2 ** Math.max(0, m.n - 14), rest = m.N - m.candidates;
    cap.textContent = (m.n <= 7 ? L(`${num(m.N)} bars, one for every place. The higher the bar, the more likely the place.`, `${num(m.N)} столбиков, по одному на каждое место. Чем выше столбик, тем вероятнее место.`) : L(`The file as a square, from its first bit at the top left to its last. ${each > 1 ? `Each dot stands for ${num(each)} places.` : 'Each dot is one place.'} The brighter it is, the more likely.`, `Файл в виде прямоугольника: первый бит слева вверху, последний внизу. ${each > 1 ? `Одна точка — это ${num(each)} ${plural(each, 'место', 'места', 'мест')}.` : 'Одна точка — одно место.'} Чем ярче, тем вероятнее.`))
      + (rest && m.n > 7 ? L(' The dark strip at the bottom lies beyond the end of the file and never fits.', ' Тёмная полоса внизу — уже за концом файла, она никогда не подойдёт.') : '') + L(' The ring is there for you: the machine itself sees nothing before it looks.', ' Кружок нарисован только для тебя: сам квантовый компьютер ничего не показывает, пока его не измерят.');
  }
  async function run() {
    const m = job.member; job.search = null; job.fixed = null; emit('begin'); idle(); running = true; start.classList.add('go'); start.textContent = L('Stop', 'Остановить'); pic.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); more.replaceChildren(); let frame = null;
    msg.textContent = m.method === 8 ? L('First the simulation asks about every place once, and unpacks the file each time …', 'Сначала симуляция спрашивает о каждом месте по разу и каждый раз распаковывает файл…') : L('The search is running …', 'Поиск идёт…');
    const paint = (f) => { frame = f; pic.set(m, f); step.set(L(`${num(f.k)} of ${num(f.K)}`, `${num(f.k)} из ${num(f.K)}`)); hit.set(share(f.p)); line.add(f.k, f.K, f.p); };
    let r; try { r = await ask('search', { index: m.index, quick: calm() }, (f) => { if (m === job.member) paint(f); }); } catch { idle(); msg.textContent = L('The calculation broke off. Please load the page again.', 'Расчёт прервался. Обнови страницу.'); return; }
    if (m !== job.member) return; if (r.stopped) { idle(); return; } job.search = r; running = false; start.textContent = L('Search again', 'Искать ещё раз'); start.classList.remove('go'); const t = r.tries;
    if (r.found >= 0) {
      pic.set(m, frame, r.found); const wrong = t.length - 1;
      msg.textContent = `${wrong ? L(`The first ${wrong === 1 ? 'look' : `${wrong} looks`} gave a wrong place, and the check noticed it. `, `${wrong === 1 ? 'Первое измерение дало' : `Первые ${wrong} ${plural(wrong, 'измерение', 'измерения', 'измерений')} дали`} не то место, и проверка это заметила. `) : ''}${L(`The look showed ${spot(r)}. The ordinary check says: with this bit turned back, the number fits.`, `Измерение показало ${spot(r)}. Обычная проверка подтверждает: если вернуть этот бит, число сходится.`)}${r.fitting > 1 ? L(` ${num(r.fitting)} places fit in all${r.alike ? ', and each of them gives the same contents' : ', and their contents differ: nobody can tell which is right'}.`, ` Всего подходит мест: ${num(r.fitting)}${r.alike ? ', и содержимое каждый раз одно и то же' : ', а содержимое получается разным: какое верно, сказать нельзя'}.`) : ''}`;
      more.replaceChildren(h('a', { class: 'qk-btn go', href: '#result' }, L('See the repaired archive', 'Посмотреть исправленный архив')));
    } else {
      msg.textContent = L(`${t.length} looks, ${t.length} wrong places, and the picture has not changed from beginning to end. No single bit makes the number fit. Either several bits are wrong, or the check number itself is. This page cannot repair the file.`, `${t.length} измерений — и все мимо, а картинка за всё время не изменилась. Ни один бит не помогает числу сойтись. Значит, неверны сразу несколько битов или само контрольное число. Починить этот файл страница не может.`);
      more.replaceChildren(h('a', { class: 'qk-btn', href: '#never' }, L('Why nobody can do much here', 'Почему тут почти ничего не сделать')));
    }
    emit('search');
  }
  on((what) => { if (what === 'archive') { if (running) halt(); idle(); } });
  el.append(top, h('div', { class: 'qk-two qr-desk' }, h('div', { class: 'qk-side' }, h('div', { class: 'qk-row' }, start, more), msg, h('div', { class: 'qk-tiles' }, step, hit), line), h('figure', { class: 'qk-fig' }, pic, cap))); idle();
}

export function result(el) {
  let url = null;
  async function draw() {
    const m = job.member, r = job.search, copy = m && m.status === 'copy'; if (url) { URL.revokeObjectURL(url); url = null; }
    if (!m || (!copy && !(r && r.found >= 0))) { el.replaceChildren(...(m ? [about(job)] : []), h('p', {}, r && r.found < 0 ? L('Nothing was found for this file, so there is nothing to download. A guess is not a repair.', 'Для этого файла ничего не нашлось, поэтому и скачивать нечего. Догадка — это не ремонт.') : L('The search has not run for this file yet.', 'Для этого файла поиск ещё не запускали.')), h('a', { class: 'qk-btn go', href: r ? '#archive' : '#search' }, r ? L('Choose another file', 'Выбрать другой файл') : L('To the search', 'К поиску'))); return; }
    const x = job.fixed = await ask('mend', { index: m.index, i: copy ? -1 : r.found }); if (m !== job.member) return;
    const parts = [about(job)];
    if (copy) parts.push(h('p', {}, L(`The contents were never damaged. The wrong copy of the check number has been replaced by ${hex(m.actual)}.`, `Содержимое и не было повреждено. Неверная копия контрольного числа заменена на ${hex(m.actual)}.`))); else {
      const d = await ask('peek', { index: m.index, i: r.found, most: 1 << 20 }); if (m !== job.member) return; const kind = kindOf(d.then, m.name), side = (t, c) => h('div', {}, h('h3', { class: 'small' }, t), c); let a, b;
      if (kind === 'image') [a, b] = await Promise.all([d.now ? picture(d.now, L('The damaged picture', 'Повреждённая картинка')) : none(), picture(d.then, L('The repaired picture', 'Исправленная картинка'))]);
      else if (kind === 'text') { if (d.now) { const [p, q] = difference(readable(d.now), readable(d.then)); a = marked(p, 'bad'); b = marked(q, 'good'); } else { a = none(); b = h('p', { class: 'qr-text' }, readable(d.then).slice(0, 220), d.size > 220 ? '…' : ''); } } else if (d.now && m.method === 0) { a = row(d.now, r.byte, 'bad'); b = row(d.then, r.byte, 'good'); } else { a = none(); b = h('p', {}, L(`${bytes(d.size)} that fit the number`, `${bytes(d.size)}, число сходится`)); }
      parts.push(h('div', { class: 'qr-sides' }, side(L('Before', 'Было'), a), side(L('Now', 'Стало'), b)));
    }
    if (m !== job.member) return; url = URL.createObjectURL(new Blob([x.bytes], { type: 'application/zip' })); const name = `${job.name.replace(/\.zip$/i, '')}-repaired.zip`, rest = x.list.members.filter((q) => q.status === 'bad' || q.status === 'copy');
    parts.push(h('p', { class: `qr-verdict ${x.ok ? 'good' : 'bad'}`, role: 'status' }, x.ok ? L(`The page has read the new archive from the beginning: ${rest.length ? 'this file fits now' : 'every check number fits'}.${x.own ? ' Your browser’s own unpacker agrees.' : ''}`, `Страница прочитала новый архив заново: ${rest.length ? 'этот файл теперь сходится' : 'все контрольные числа сходятся'}.${x.own ? ' Встроенный распаковщик браузера подтверждает.' : ''}`) : L('The new archive did not pass the second check. Please do not use it.', 'Новый архив не прошёл повторную проверку. Не пользуйся им.')));
    if (!copy) parts.push(h('p', { class: 'qk-note' }, m.method === 0 ? L(`If only one bit was wrong, this is exactly the original. If more were wrong, a wrong place could fit by pure chance: about 1 case in ${num(Number((2 ** 32 / m.candidates).toPrecision(2)))} for a file of this size.`, `Если неверен был один бит, это в точности исходный файл. Если больше, могло случайно подойти и ложное место: для файла такого размера — примерно 1 случай из ${num(Number((2 ** 32 / m.candidates).toPrecision(2)))}.`) : L('If only one bit was wrong, these are the original contents. If more were wrong, a wrong place could fit by pure chance, but that is very rare.', 'Если неверен был один бит, это исходное содержимое. Если больше, ложное место могло подойти случайно, но это большая редкость.')));
    parts.push(h('div', { class: 'qk-row' }, h('a', { class: 'qk-btn go', href: url, download: name, id: 'qr-save' }, L(`Download ${name}`, `Скачать ${name}`)), rest.length ? alt(L('Go on with the next damaged file', 'Перейти к следующему повреждённому файлу'), () => ask('keep', { bytes: x.bytes }).then((list) => { take(list, job.name); location.hash = '#archive'; })) : h('a', { class: 'qk-btn', href: '#archive' }, L('Try another file', 'Попробовать другой файл'))), h('p', { class: 'qk-note' }, L('Keep the damaged archive too until you have looked at the result.', 'Повреждённый архив пока не удаляй: сначала посмотри на результат.')));
    el.replaceChildren(...parts);
  }
  const none = () => h('p', { class: 'qr-none' }, L('The damaged file does not unpack at all.', 'Повреждённый файл вообще не распаковывается.'));
  on((what) => { if (['archive', 'search', 'begin'].includes(what)) draw(); }); draw();
}
