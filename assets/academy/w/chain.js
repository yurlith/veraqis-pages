// Follow a file through the FAT: click its clusters in order, hop by hop, and watch the photo build up.
// Then see what a carving program would have made of the same, fragmented file.
import { makePicture, band, noise } from './pic.js';

export function mount(el, o, api) {
  const { h, L } = o;
  const fmt = (n) => n.toLocaleString(o.lang === 'ru' ? 'ru-RU' : 'en-US');
  const FIRST = 2, EOF = -1;
  const fat = { 2: 9, 9: 3, 3: 14, 14: 6, 6: EOF, 4: 5, 5: EOF, 10: 11, 11: 12, 12: 13, 13: EOF, 15: 16, 16: 17, 17: EOF, 7: 0, 8: 0 };
  const chain = [2, 9, 3, 14, 6];
  const W = 400, H = 250, n = chain.length;
  const pic = makePicture('crew', W, H);
  const view = h('canvas', { class: 'w-canvas w-pic', width: String(W), height: String(H), 'aria-label': L('The photo, as rebuilt so far', 'Снимок: сколько уже собрано') });
  const vx = view.getContext('2d');
  const cells = {};
  const grid = h('div', { class: 'w-fatgrid', role: 'group', 'aria-label': 'FAT' });
  for (let c = 2; c <= 17; c++) {
    const v = fat[c];
    const b = h('button', { type: 'button', class: 'w-fc', onclick: () => step(c) }, h('span', { class: 'w-fc-n' }, `#${c}`), h('span', { class: 'w-fc-v' }, v === EOF ? 'EOF' : v === 0 ? L('0 free', '0 своб.') : `→ ${v}`), h('span', { class: 'w-fc-s' }, ''));
    cells[c] = b; grid.append(b);
  }
  const say = h('p', { class: 'w-small', role: 'status' });
  const carved = h('div', { class: 'w-carved', hidden: true });
  const goal = h('p', { class: 'w-goal' }, L('Goal: the folder says AURORA04.JPG starts at cluster 2. Click its clusters in the order the FAT gives, until EOF.', 'Цель: собери снимок AURORA04.JPG. В папке записано, что он начинается с кластера 2. Нажимай на кластеры в том порядке, который указан в FAT, пока не дойдёшь до EOF, то есть до конца файла.'));
  el.append(h('p', { class: 'w-title' }, L('October image — FAT, clusters 2 to 17', 'Октябрьский образ — FAT, кластеры 2–17')),
    h('p', { class: 'w-mono w-small' }, `AURORA04.JPG · ${L('first cluster', 'первый кластер')} 2 · ${fmt(18000)} ${L('bytes', 'байт')}`), grid, say, view, carved, goal);
  let at = 0;
  if (api.isSolved()) { at = n; chain.forEach((c, k) => mark(c, k)); finish(true); } else paint();

  function paint() {
    const bh = H / n;
    vx.fillStyle = '#110b24'; vx.fillRect(0, 0, W, H);
    for (let k = 0; k < n; k++) {
      if (k < at) band(pic, k, n, vx, 0, k * bh, W, bh);
      else { vx.strokeStyle = 'rgba(167,139,250,.35)'; vx.setLineDash([6, 6]); vx.strokeRect(6, k * bh + 4, W - 12, bh - 8); vx.setLineDash([]); }
    }
  }
  function mark(c, k) { cells[c].classList.add('hop'); cells[c].querySelector('.w-fc-s').textContent = String(k + 1); }
  function step(c) {
    if (at >= n) return;
    const want = chain[at];
    if (c === want) {
      mark(c, at); at++; paint();
      const nx = fat[c];
      say.textContent = at === 1 ? L(`Cluster 2 is the first piece. FAT[2] = ${nx}: the next piece is in cluster ${nx}.`, `Кластер 2 — первый кусок. FAT[2] = ${nx}: следующий кусок в кластере ${nx}.`)
        : nx === EOF ? L(`FAT[${c}] = EOF: that was the last piece.`, `FAT[${c}] = EOF: это был последний кусок.`)
          : L(`FAT[${c}] = ${nx}. On to cluster ${nx}.`, `FAT[${c}] = ${nx}. Дальше — кластер ${nx}.`);
      if (at === n) finish(false);
    } else {
      cells[c].classList.remove('w-shake'); void cells[c].offsetWidth; cells[c].classList.add('w-shake');
      say.textContent = at === 0 ? L('Start where the folder entry says: cluster 2.', 'Начни с кластера 2: он указан в записи папки.')
        : L(`Not that one. Read the FAT entry of cluster ${chain[at - 1]}: it says → ${want}.`, `Не тот. Посмотри, что записано в FAT у кластера ${chain[at - 1]}: там → ${want}.`);
    }
  }
  function finish(quiet) {
    paint();
    goal.classList.add('ok'); goal.textContent = L('The whole photo: five pieces scattered over the card, joined by the FAT.', 'Снимок собран целиком: пять его кусков лежали в разных местах карты, а порядок подсказала FAT.');
    // what a carver would do: clusters 2, 3, 4, 5, 6 in a row
    const cw = 240, chh = 150, bh = chh / n;
    const cv = h('canvas', { class: 'w-canvas w-pic small', width: String(cw), height: String(chh), 'aria-label': L('The same photo as a carving program would copy it', 'Тот же снимок, каким его собрала бы программа карвинга') });
    const cx = cv.getContext('2d');
    [2, 3, 4, 5, 6].forEach((c, k) => {
      const idx = chain.indexOf(c);
      if (idx >= 0) band(pic, idx, n, cx, 0, k * bh, cw, bh);
      else noise(cx, 0, k * bh, cw, bh, c * 31, c === 4 || c === 5 ? [150, 150, 160] : [110, 120, 140]);
    });
    carved.textContent = '';
    carved.append(h('p', { class: 'w-small' }, L('Without the FAT a carver would copy clusters 2, 3, 4, 5, 6 in a row — this is what comes out:', 'Без FAT программа карвинга скопировала бы кластеры 2, 3, 4, 5, 6 подряд. Вот что вышло бы:')), cv);
    carved.hidden = false;
    if (!quiet && !api.isSolved()) api.solved();
  }
}
