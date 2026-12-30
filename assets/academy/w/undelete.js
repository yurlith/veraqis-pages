// A FAT folder with deleted entries (first byte E5) and the cluster map under it. Select a deleted entry,
// put its first letter back and undelete it — unless a newer file has landed on its clusters.
export function mount(el, o, api) {
  const { h, L } = o;
  const hex = (s) => [...s].map((c) => c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')).join(' ');
  const files = [
    { id: 'log', name: 'LOG', ext: 'TXT', cl: [1, 2], col: 'o1' },
    { id: 'a2', name: 'AURORA02', ext: 'JPG', cl: [3, 4, 5], col: 'o2', del: true },
    { id: 'a3', name: 'AURORA03', ext: 'JPG', cl: [6, 7, 8], col: 'o3', del: true, lost: [8] },
    { id: 'msg', name: 'MESSAGE', ext: 'TXT', cl: [10], col: 'o4', del: true },
    { id: 'soup', name: 'SOUP', ext: 'JPG', cl: [8, 9], col: 'o5', newest: true },
  ];
  const state = {}; files.forEach((f) => { state[f.id] = f.del ? 'deleted' : 'live'; });
  let sel = null;
  const tbody = h('tbody');
  const table = h('table', { class: 'w-dir' }, h('thead', {}, h('tr', {}, h('th', {}, L('first byte', 'первый байт')), h('th', {}, L('name', 'имя')), h('th', {}, L('first cluster', 'первый кластер')), h('th', {}, L('clusters', 'кластеры')))), tbody);
  const map = h('div', { class: 'w-map', 'aria-label': L('Cluster map', 'Карта кластеров') });
  const cells = {};
  for (let i = 1; i <= 12; i++) { const c = h('div', { class: 'w-cl small' }, h('span', { class: 'w-cl-n' }, `#${i}`), h('span', { class: 'w-cl-l' }, '')); cells[i] = c; map.append(c); }
  const letter = h('input', { class: 'ac-input w-letter', maxlength: '1', autocomplete: 'off', spellcheck: 'false', 'aria-label': L('First letter', 'Первая буква') });
  const undo = h('button', { type: 'button', class: 'btn primary', onclick: undelete }, L('Undelete', 'Восстановить'));
  const tools = h('div', { class: 'w-row', hidden: true }, h('span', {}, L('First letter:', 'Первая буква:')), letter, undo);
  letter.addEventListener('keydown', (e) => { if (e.key === 'Enter') undelete(); });
  const say = h('p', { class: 'w-small', role: 'status' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: deal with all three deleted entries — bring back what can be brought back.', 'Цель: разберись со всеми тремя удалёнными записями — верни то, что можно вернуть.'));
  el.append(h('p', { class: 'w-title' }, L('Laptop copy of the card — folder DCIM', 'Копия карты на ноутбуке — папка DCIM')), h('div', { class: 'w-scroll' }, table), tools, say,
    h('p', { class: 'w-small' }, L('Clusters:', 'Кластеры:')), map, goal);

  function owner(i) {
    // who the cluster belongs to right now, per the table, and whose bytes are physically inside
    const live = files.find((f) => f.cl.includes(i) && (state[f.id] === 'live' || state[f.id] === 'back' || (state[f.id] === 'partial' && !(f.lost || []).includes(i))));
    const ghost = files.find((f) => f.del && f.cl.includes(i) && !(f.lost || []).includes(i) && state[f.id] === 'deleted');
    return { live, ghost };
  }
  function draw() {
    tbody.textContent = '';
    for (const f of files) {
      const st = state[f.id];
      const shown = st === 'deleted' ? '?' + f.name.slice(1) : f.name;
      const raw = st === 'deleted' ? 'E5' : hex(f.name[0]);
      const tr = h('tr', { class: (sel === f.id ? 'sel ' : '') + (st === 'deleted' ? 'gone' : st === 'partial' ? 'part' : st === 'back' ? 'back' : ''), tabindex: '0', onclick: () => pick(f.id), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(f.id); } } },
        h('td', { class: 'w-mono' + (st === 'deleted' ? ' w-e5' : '') }, raw),
        h('td', { class: 'w-mono' }, `${shown}.${f.ext}`, st === 'back' ? h('span', { class: 'w-tag ok' }, L('recovered', 'восстановлен')) : st === 'partial' ? h('span', { class: 'w-tag bad' }, L('end lost', 'конец потерян')) : f.newest ? h('span', { class: 'w-tag' }, L('newest', 'новый')) : ''),
        h('td', { class: 'w-mono' }, String(f.cl[0])), h('td', { class: 'w-mono' }, f.cl.join(', ')));
      tbody.append(tr);
    }
    for (let i = 1; i <= 12; i++) {
      const { live, ghost } = owner(i); const c = cells[i];
      c.className = 'w-cl small' + (live ? ' used ' + live.col : ghost ? ' ghost ' + ghost.col : '');
      const sf = sel && files.find((f) => f.id === sel);
      if (sf && sf.cl.includes(i)) c.classList.add('sel');
      c.querySelector('.w-cl-l').textContent = live ? live.name.slice(0, 5) : ghost ? L('free*', 'своб.*') : L('free', 'своб.');
    }
    const left = files.filter((f) => f.del && state[f.id] === 'deleted').length;
    if (!left) { goal.classList.add('ok'); goal.textContent = L('Done: two files are back whole, and you know exactly why the third lost its end.', 'Готово: два файла вернулись целиком, и ты знаешь, почему у третьего пропал конец.'); if (!api.isSolved()) api.solved(); }
  }
  function pick(id) {
    sel = id; const f = files.find((x) => x.id === id);
    tools.hidden = !(f.del && state[id] === 'deleted');
    if (f.del && state[id] === 'deleted') { say.textContent = L(`Deleted entry: “?${f.name.slice(1)}.${f.ext}”. Its clusters (${f.cl.join(', ')}) are marked free — the bytes marked * are still there. Which letter did E5 replace?`, `Удалённая запись: «?${f.name.slice(1)}.${f.ext}». Её кластеры (${f.cl.join(', ')}) помечены свободными — байты со звёздочкой ещё на месте. Какую букву заменил E5?`); letter.value = ''; letter.focus(); }
    else if (!f.del) say.textContent = f.newest ? L('SOUP.JPG was written after the delete. It took the first free clusters it found: 8 and 9.', 'SOUP.JPG записан после удаления. Он занял первые свободные кластеры, какие нашёл: 8 и 9.') : L('A normal, living file.', 'Обычный файл, его не удаляли.');
    else say.textContent = '';
    draw();
  }
  function undelete() {
    const f = files.find((x) => x.id === sel); if (!f || state[f.id] !== 'deleted') return;
    if (letter.value.trim().toUpperCase() !== f.name[0]) { say.textContent = L('That does not make a word. Read the rest of the name.', 'Так слово не получается. Прочитай остальную часть имени.'); letter.classList.remove('w-shake'); void letter.offsetWidth; letter.classList.add('w-shake'); return; }
    if (f.lost) {
      state[f.id] = 'partial';
      say.textContent = L(`Name fixed: ${f.name}.${f.ext}. But cluster ${f.lost.join(', ')} now holds SOUP.JPG — the end of this photo was overwritten. Only its first part comes back.`, `Имя исправлено: ${f.name}.${f.ext}. Но в кластере ${f.lost.join(', ')} теперь SOUP.JPG — конец снимка перезаписан. Вернётся только его начало.`);
    } else {
      state[f.id] = 'back';
      say.textContent = L(`${f.name}.${f.ext} is back: the entry has its letter again and all its clusters were untouched.`, `${f.name}.${f.ext} вернулся: в записи снова есть буква, а все кластеры остались нетронутыми.`);
    }
    tools.hidden = true; draw();
  }
  draw();
}
