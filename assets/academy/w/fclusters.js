// Write a photo onto a tiny card: pick free clusters, watch it fill them (and its slack), then delete it
// and see that only the bookkeeping changes — the bytes stay in the clusters.
export function mount(el, o, api) {
  const { h, L } = o;
  const SIZE = o.size || 13000, CL = o.cl || 4096;
  const need = Math.ceil(SIZE / CL);
  const fmt = (n) => n.toLocaleString(o.lang === 'ru' ? 'ru-RU' : 'en-US');
  // clusters already taken by other files: [owner label, css class]
  const owners = { 0: ['LOG.TXT', 'o1'], 1: ['LOG.TXT', 'o1'], 2: ['IMG_0001', 'o2'], 3: ['IMG_0001', 'o2'], 4: ['IMG_0001', 'o2'], 9: ['IMG_0002', 'o3'], 10: ['IMG_0002', 'o3'], 15: ['IMG_0002', 'o3'], 16: ['IMG_0002', 'o3'], 21: ['NOTES', 'o1'] };
  const N = 24;
  let picked = [], written = false, deleted = false;
  const cells = [];
  const grid = h('div', { class: 'w-grid', role: 'group', 'aria-label': L('Clusters on the card', 'Кластеры на карте') });
  for (let i = 0; i < N; i++) {
    const own = owners[i];
    const c = h('button', { type: 'button', class: 'w-cl' + (own ? ' used ' + own[1] : ''), disabled: !!own, 'aria-pressed': 'false', onclick: () => toggle(i) },
      h('span', { class: 'w-cl-n' }, `#${i}`), h('span', { class: 'w-cl-l' }, own ? own[0] : L('free', 'свободен')));
    cells.push(c); grid.append(c);
  }
  const info = h('p', { class: 'w-mono w-small', role: 'status' });
  const write = h('button', { type: 'button', class: 'btn primary', onclick: doWrite }, L('Write the photo', 'Записать снимок'));
  const del = h('button', { type: 'button', class: 'btn ghost', hidden: true, onclick: doDelete }, L('Delete the photo', 'Удалить снимок'));
  const again = h('button', { type: 'button', class: 'btn ghost', hidden: true, onclick: reset }, L('Start again', 'Сначала'));
  const goal = h('p', { class: 'w-goal' }, L(`Goal: the photo AURORA01.JPG is ${fmt(SIZE)} bytes and clusters are ${fmt(CL)} bytes. Pick exactly as many free clusters as it needs, then write it.`,
    `Цель: снимок AURORA01.JPG весит ${fmt(SIZE)} байт, кластер — ${fmt(CL)} байт. Выбери ровно столько свободных кластеров, сколько ему нужно, и запиши его.`));
  const table = h('div', { class: 'w-fat w-mono w-small', 'aria-live': 'polite' });
  el.append(h('p', { class: 'w-title' }, L('Camera card — 24 clusters', 'Карта камеры — 24 кластера')), grid, info, h('div', { class: 'w-row' }, write, del, again), table, goal);

  function toggle(i) {
    if (written) return;
    const k = picked.indexOf(i);
    if (k >= 0) picked.splice(k, 1); else picked.push(i);
    draw();
  }
  function draw() {
    cells.forEach((c, i) => { if (owners[i]) return; const on = picked.includes(i); c.classList.toggle('sel', on && !written); c.setAttribute('aria-pressed', String(on)); });
    const cap = picked.length * CL;
    if (!written) info.textContent = L(`Picked: ${picked.length} × ${fmt(CL)} = ${fmt(cap)} bytes · the photo needs ${fmt(SIZE)}`, `Выбрано: ${picked.length} × ${fmt(CL)} = ${fmt(cap)} байт · снимку нужно ${fmt(SIZE)}`);
    table.textContent = written ? `AURORA01.JPG  ${fmt(SIZE)} B  →  ${L('clusters', 'кластеры')} ${picked.join(', ')}${deleted ? '   ' + L('[deleted]', '[удалён]') : ''}` : '';
  }
  function doWrite() {
    const cap = picked.length * CL;
    if (!picked.length) { info.textContent = L('Pick some free clusters first.', 'Сначала выбери свободные кластеры.'); return; }
    if (cap < SIZE) { info.textContent = L(`Not enough: ${fmt(cap)} bytes is less than ${fmt(SIZE)}. The photo would be cut off.`, `Мало: ${fmt(cap)} байт меньше, чем ${fmt(SIZE)}. Снимок обрежется.`); shake(); return; }
    if (cap - CL >= SIZE) { info.textContent = L(`One cluster too many: ${picked.length - 1} would already hold ${fmt(cap - CL)} bytes. The extra one would stay empty and nobody else could use it.`, `Один кластер лишний: ${picked.length - 1} уже вместят ${fmt(cap - CL)} байт. Лишний останется пустым, и никто другой не сможет его занять.`); shake(); return; }
    written = true; write.disabled = true;
    picked.sort((a, b) => a - b);
    const slack = picked.length * CL - SIZE;
    const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    picked.forEach((i, k) => {
      const c = cells[i]; const last = k === picked.length - 1;
      const go = () => {
        c.classList.remove('sel'); c.classList.add('data');
        c.querySelector('.w-cl-l').textContent = last ? L('end + slack', 'конец + хвост') : 'AURORA01';
        if (last) { const bar = h('span', { class: 'w-cl-fill' }); bar.style.width = `${(100 * (CL - slack)) / CL}%`; c.append(bar); }
      };
      if (motion) setTimeout(go, 180 * k); else go();
    });
    setTimeout(() => {
      info.textContent = L(`Written: ${picked.length} clusters. The last one holds ${fmt(CL - slack)} bytes of the photo and ${fmt(slack)} bytes of slack.`, `Записано: ${picked.length} кластера. В последнем ${fmt(CL - slack)} байт снимка и ${fmt(slack)} байт хвоста.`);
      goal.classList.add('ok'); goal.textContent = L('The photo is on the card. Now press Delete and watch what really changes.', 'Снимок на карте. Теперь нажми «Удалить» и посмотри, что на самом деле изменится.');
      del.hidden = false; draw();
      if (!api.isSolved()) api.solved();
    }, motion ? 180 * picked.length + 120 : 0);
  }
  function doDelete() {
    deleted = true; del.hidden = true; again.hidden = false;
    picked.forEach((i) => { const c = cells[i]; c.classList.add('ghost'); c.querySelector('.w-cl-l').textContent = L('free*', 'свободен*'); });
    info.textContent = L('Deleted. The table now says these clusters are free (*) — but every byte of the photo is still inside them, until a new file is written there.', 'Удалено. Таблица теперь считает эти кластеры свободными (*), но каждый байт снимка всё ещё в них — пока туда не запишут новый файл.');
    draw();
  }
  function reset() {
    picked = []; written = false; deleted = false; write.disabled = false; again.hidden = true; del.hidden = true;
    cells.forEach((c, i) => { if (owners[i]) return; c.className = 'w-cl'; c.querySelector('.w-cl-l').textContent = L('free', 'свободен'); const f = c.querySelector('.w-cl-fill'); if (f) f.remove(); });
    draw();
  }
  function shake() { grid.classList.remove('w-shake'); void grid.offsetWidth; grid.classList.add('w-shake'); }
  draw();
}
