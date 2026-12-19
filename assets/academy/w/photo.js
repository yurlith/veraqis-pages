// The final mission: the best photo of the season, fragmented, with no table and no chain. Pick its clusters
// in order — the header first, then the band that continues the picture (restart markers help) — until FF D9.
import { makePicture, paint, band, noise } from './pic.js';

export function mount(el, o, api) {
  const { h, L } = o;
  const W = 480, H = 300, N = 6, BH = H / N;
  const pic = makePicture('tower', W, H);
  const soup = document.createElement('canvas'); soup.width = W; soup.height = BH;
  { const s = soup.getContext('2d'); const g = s.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#7a3b12'); g.addColorStop(0.5, '#d9822b'); g.addColorStop(1, '#8a4a18'); s.fillStyle = g; s.fillRect(0, 0, W, BH);
    s.fillStyle = 'rgba(255,240,200,.5)'; for (let i = 0; i < 14; i++) { s.beginPath(); s.arc(20 + i * 34, 14 + (i % 3) * 10, 6 + (i % 4), 0, 7); s.fill(); } s.fillStyle = '#3f7d2a'; for (let i = 0; i < 9; i++) s.fillRect(40 + i * 50, 30 + (i % 2) * 6, 10, 4); }
  // the card: 6 photo bands + 3 strangers, in the order they lie on the card
  const pool = [
    { n: 2388, b: '… 9A FF D2 3C 41 …', k: 3 },
    { n: 2053, b: '… 7E FF D4 0B 2A …', k: 'soup' },
    { n: 3121, b: '… 4C 1E FF D9 00 00', k: 5 },
    { n: 2051, b: 'FF D8 FF E1 · Exif', k: 0 },
    { n: 2389, b: '54 65 6D 70 20 2D 33 31', k: 'text' },
    { n: 2387, b: '… 2B FF D1 E4 77 …', k: 2 },
    { n: 3122, b: '00 00 00 00 00 00 00 00', k: 'zero' },
    { n: 2052, b: '… C3 FF D0 51 08 …', k: 1 },
    { n: 3120, b: '… 0D FF D3 96 E2 …', k: 4 },
  ];
  const thumb = (p) => {
    const c = h('canvas', { class: 'w-thumb', width: '144', height: '18', 'aria-hidden': 'true' });
    const x = c.getContext('2d');
    if (typeof p.k === 'number') band(pic, p.k, N, x, 0, 0, 144, 18);
    else if (p.k === 'soup') x.drawImage(soup, 0, 0, 144, 18);
    else if (p.k === 'text') { x.fillStyle = '#f4f1ff'; x.fillRect(0, 0, 144, 18); x.fillStyle = '#5b4b8a'; x.font = '11px monospace'; x.fillText('Temp -31.8 C ...', 4, 13); }
    else { x.fillStyle = '#0b0a18'; x.fillRect(0, 0, 144, 18); }
    return c;
  };
  const used = [];          // indices into pool, in the order picked
  const cards = pool.map((p, i) => h('button', { type: 'button', class: 'w-pc', onclick: () => add(i), 'aria-label': `${L('cluster', 'кластер')} ${p.n}: ${p.b}` },
    h('span', { class: 'w-pc-n' }, `#${p.n}`), thumb(p), h('span', { class: 'w-pc-b' }, p.b)));
  const deck = h('div', { class: 'w-deck' }, ...cards);
  const view = h('canvas', { class: 'w-canvas w-pic', width: String(W), height: String(H), 'aria-label': L('The photo being rebuilt', 'Собираемый снимок') });
  const vx = view.getContext('2d');
  const undoB = h('button', { type: 'button', class: 'btn ghost', onclick: undo }, L('Undo', 'Отменить'));
  const clearB = h('button', { type: 'button', class: 'btn ghost', onclick: clear }, L('Start over', 'Сначала'));
  const say = h('p', { class: 'w-small', role: 'status' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: rebuild AURORA05.JPG from the top: pick its clusters in order, from the header to the piece that ends with FF D9.', 'Цель: собери AURORA05.JPG сверху вниз — выбирай его кластеры по порядку, от заголовка до куска, который заканчивается на FF D9.'));
  el.append(h('p', { class: 'w-title' }, L('Formatted card — clusters near the photo', 'Отформатированная карта — кластеры рядом со снимком')), deck,
    h('div', { class: 'w-row' }, undoB, clearB), say, view, goal);
  let done = false, raf = 0;
  if (api.isSolved()) { [3, 7, 5, 0, 8, 2].forEach((i) => used.push(i)); done = true; }
  draw();
  if (done) win(true);

  function draw() {
    vx.fillStyle = '#110b24'; vx.fillRect(0, 0, W, H);
    for (let r = 0; r < N; r++) {
      const i = used[r];
      if (i == null) { vx.strokeStyle = 'rgba(167,139,250,.35)'; vx.setLineDash([6, 6]); vx.strokeRect(6, r * BH + 4, W - 12, BH - 8); vx.setLineDash([]); continue; }
      const p = pool[i];
      if (typeof p.k === 'number') band(pic, p.k, N, vx, 0, r * BH, W, BH);
      else if (p.k === 'soup') vx.drawImage(soup, 0, r * BH, W, BH);
      else noise(vx, 0, r * BH, W, BH, p.n, p.k === 'text' ? [215, 210, 235] : [20, 18, 30]);
      if (p.k !== r) { vx.fillStyle = '#ef476f'; vx.fillRect(0, r * BH - 1.5, W, 3); }
    }
    cards.forEach((c, i) => { c.disabled = used.includes(i) || done; c.classList.toggle('used', used.includes(i)); });
    undoB.disabled = !used.length || done; clearB.disabled = !used.length || done;
  }
  function add(i) {
    if (done || used.includes(i) || used.length >= N) return;
    const p = pool[i], r = used.length;
    if (r === 0 && p.k !== 0) { say.textContent = L('A JPEG has to start with its header: FF D8 FF. Find that cluster first.', 'JPEG должен начинаться с заголовка FF D8 FF. Сначала найди этот кластер.'); shake(cards[i]); return; }
    used.push(i); draw();
    if (p.k === r) {
      say.textContent = r === 0 ? L('The header — the top of the picture. Which cluster continues it?', 'Заголовок — верх картинки. Какой кластер его продолжает?')
        : r === N - 1 ? L('FF D9 — the end marker.', 'FF D9 — маркер конца.') : L('A clean edge: the band continues the one above.', 'Чистый край: полоса продолжает ту, что выше.');
      if (used.length === N) win(false);
      return;
    }
    say.textContent = p.k === 'soup' ? L('Orange stripes? That is SOUP.JPG. It landed right after the first two pieces — exactly what a carver would have glued in here. Undo it.', 'Оранжевые полосы? Это SOUP.JPG. Он лёг сразу за первыми двумя кусками — именно его программа карвинга вклеила бы сюда. Отмени.')
      : p.k === 'text' ? L('Text in the middle of a photo? That cluster is a temperature log. Undo it.', 'Текст посреди снимка? В этом кластере журнал температуры. Отмени.')
        : p.k === 'zero' ? L('An empty cluster — nothing in it. Undo it.', 'Пустой кластер — в нём ничего нет. Отмени.')
          : r === N - 1 ? L('A seam: this band does not continue the one above. The last piece is the one that ends with FF D9. Undo it.', 'Шов: эта полоса не продолжает верхнюю. Последний кусок — тот, что заканчивается на FF D9. Отмени.')
            : L(`A seam: this band does not continue the one above. The restart markers count up — the next piece holds FF D${r - 1}. Undo it.`, `Шов: эта полоса не продолжает верхнюю. Маркеры перезапуска идут по порядку — в следующем куске стоит FF D${r - 1}. Отмени.`);
  }
  function undo() { if (!used.length || done) return; used.pop(); say.textContent = ''; draw(); }
  function clear() { if (done) return; used.length = 0; say.textContent = ''; draw(); }
  function shake(c) { c.classList.remove('w-shake'); void c.offsetWidth; c.classList.add('w-shake'); }
  function win(quiet) {
    done = true; draw();
    goal.classList.add('ok'); goal.textContent = L('AURORA05.JPG is whole again: six pieces from three places on the card. The cover of the report is saved.', 'AURORA05.JPG снова целый: шесть кусков из трёх мест на карте. Обложка отчёта спасена.');
    if (!quiet) { say.textContent = L('The aurora is moving again.', 'Сияние снова движется.'); if (!api.isSolved()) api.solved(); }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t0 = performance.now();
    const tick = (now) => {
      const t = (now - t0) / 1000;
      paint(vx, W, H, 'tower', t * 0.6);
      if (t < 8 && view.isConnected) raf = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  }
}
