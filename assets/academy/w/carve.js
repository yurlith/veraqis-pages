// Carving: the table is gone, only clusters are left. Read the first bytes of each and label the file headers.
export function mount(el, o, api) {
  const { h, L } = o;
  const TYPES = [['jpeg', 'JPEG'], ['png', 'PNG'], ['pdf', 'PDF'], ['zip', 'ZIP'], ['gif', 'GIF'], ['none', L('no signature', 'нет сигнатуры')]];
  const clusters = [
    { n: 1040, b: 'FF D8 FF E1 1C 45 78 69', t: 'jpeg' },
    { n: 1041, b: 'A3 1F 9C 07 E2 55 0B D4', t: 'none', why: L('Random-looking bytes: the middle of some file.', 'Байты без порядка — середина какого-то файла.') },
    { n: 1042, b: '3E 88 F1 20 6B C9 14 77', t: 'none', why: L('No known start here — this continues the cluster before it.', 'Знакомого начала нет — это продолжение предыдущего кластера.') },
    { n: 1043, b: '89 50 4E 47 0D 0A 1A 0A', t: 'png' },
    { n: 1044, b: '00 00 00 00 00 00 00 00', t: 'none', why: L('All zeros: an empty cluster, never written.', 'Сплошные нули — пустой кластер, в него ничего не писали.') },
    { n: 1045, b: '7C 0E 55 A8 FF D9 00 00', t: 'none', why: L('FF D9 is the END of a JPEG, not its start. The zeros after it are slack.', 'FF D9 — это КОНЕЦ JPEG, а не начало. Нули за ним — хвост.') },
    { n: 1046, b: '25 50 44 46 2D 31 2E 37', t: 'pdf' },
    { n: 1047, b: '50 4B 03 04 14 00 06 00', t: 'zip' },
    { n: 1048, b: 'FF D8 FF E0 00 10 4A 46', t: 'jpeg' },
    { n: 1049, b: '54 65 6D 70 20 2D 33 32', t: 'none', why: L('“Temp -32”: plain text. Text files have no signature, so carving cannot spot where they begin.', '«Temp -32» — обычный текст. У текстовых файлов нет сигнатуры, поэтому карвинг не видит, где они начинаются.') },
    { n: 1050, b: 'D9 6A 02 BB 41 E7 93 5C', t: 'none', why: L('More picture data from the middle of a photo.', 'Ещё данные картинки из середины снимка.') },
    { n: 1051, b: '47 49 46 38 39 61 40 01', t: 'gif' },
  ];
  const HEADS = clusters.filter((c) => c.t !== 'none').length;
  const hint = { jpeg: 'FF D8 FF', png: '89 50 4E 47', pdf: '25 50 44 46 (%PDF)', zip: '50 4B 03 04 (PK)', gif: '47 49 46 38 (GIF8)' };
  const ascii = (b) => b.split(' ').map((x) => { const v = parseInt(x, 16); return v >= 32 && v < 127 ? String.fromCharCode(v) : '·'; }).join('');
  const marks = {};
  let sel = null;
  const list = h('div', { class: 'w-carve' });
  const cards = clusters.map((c, i) => {
    const card = h('button', { type: 'button', class: 'w-cv', onclick: () => pick(i), 'aria-label': `${L('cluster', 'кластер')} ${c.n}: ${c.b}` },
      h('span', { class: 'w-cv-n' }, `#${c.n}`), h('span', { class: 'w-cv-t' }, ''), h('span', { class: 'w-cv-b' }, c.b), h('span', { class: 'w-cv-a' }, ascii(c.b)));
    list.append(card); return card;
  });
  const bar = h('div', { class: 'w-row w-types', hidden: true }, ...TYPES.map(([k, label]) => h('button', { type: 'button', class: 'btn ghost w-type', onclick: () => label_(k) }, label)));
  const say = h('p', { class: 'w-small', role: 'status' });
  const count = h('p', { class: 'w-mono' });
  const goal = h('p', { class: 'w-goal' }, L(`Goal: find every file header among these clusters and say what it is. Tap a cluster, then a type.`, `Цель: найди среди этих кластеров все заголовки файлов и скажи, что это. Нажми на кластер, потом на тип.`));
  el.append(h('p', { class: 'w-title' }, L('Formatted card — first 8 bytes of each cluster', 'Отформатированная карта — первые 8 байт каждого кластера')), list, bar, say, count, goal);

  function pick(i) {
    if (marks[i]) { say.textContent = marks[i] === 'none' ? (clusters[i].why || '') : L(`Cluster ${clusters[i].n}: the start of a ${marks[i].toUpperCase()} file.`, `Кластер ${clusters[i].n}: начало файла ${marks[i].toUpperCase()}.`); return; }
    sel = i; cards.forEach((c, k) => c.classList.toggle('sel', k === i)); bar.hidden = false;
    say.textContent = L(`Cluster ${clusters[i].n}: what starts here?`, `Кластер ${clusters[i].n}: что здесь начинается?`);
  }
  function label_(k) {
    if (sel == null) return;
    const c = clusters[sel], card = cards[sel];
    if (k === c.t) {
      marks[sel] = k; card.classList.remove('sel'); card.classList.add(k === 'none' ? 'nope' : 'hit');
      card.querySelector('.w-cv-t').textContent = k === 'none' ? '—' : k.toUpperCase();
      say.textContent = k === 'none' ? c.why : L(`Yes: ${hint[k]} — a ${k.toUpperCase()} starts here. A carver would copy from this cluster on.`, `Да: ${hint[k]} — здесь начинается ${k.toUpperCase()}. Программа карвинга копировала бы с этого кластера.`);
      sel = null; bar.hidden = true;
    } else {
      card.classList.remove('w-shake'); void card.offsetWidth; card.classList.add('w-shake');
      say.textContent = k === 'none' ? L('Look again: these first bytes are a known signature.', 'Посмотри ещё раз: эти первые байты — знакомая сигнатура.')
        : c.t === 'none' ? L(`Not a ${k.toUpperCase()}: that would start ${hint[k]}.`, `Не ${k.toUpperCase()}: он начинался бы с ${hint[k]}.`)
          : L(`Not a ${k.toUpperCase()} — a ${k.toUpperCase()} starts ${hint[k]}. Compare the first bytes.`, `Не ${k.toUpperCase()} — ${k.toUpperCase()} начинается с ${hint[k]}. Сравни первые байты.`);
    }
    draw();
  }
  function draw() {
    const found = Object.entries(marks).filter(([, v]) => v !== 'none').length;
    count.textContent = L(`Headers found: ${found} / ${HEADS}`, `Найдено заголовков: ${found} из ${HEADS}`);
    if (found === HEADS) { goal.classList.add('ok'); goal.textContent = L('All six files found — two photos, a PNG, a PDF, a ZIP and a GIF. No names, but the data is back.', 'Найдены все шесть файлов: два снимка, PNG, PDF, ZIP и GIF. Имён нет, но данные вернулись.'); if (!api.isSolved()) api.solved(); }
  }
  draw();
}
