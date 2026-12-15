// The final mission: a damaged ZIP header that heals as the steps are solved, the lab's tools, and the opening.
// The archive's contents are really encrypted in the page: the key is built from the learner's six answers
// (XOR stream, block i = SHA-256(K || i), K = SHA-256(answers)), so the letter cannot be read before the work is done.
const KEY = 'veraqis.academy';
const state = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
const hex2 = (b) => b.toString(16).toUpperCase().padStart(2, '0');
const sha = async (bytes) => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));

async function unseal(b64, key) {
  const data = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const K = await sha(new TextEncoder().encode(key));
  const out = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i += 32) {
    const blk = new Uint8Array(36); blk.set(K); new DataView(blk.buffer).setUint32(32, i / 32);
    const ks = await sha(blk);
    for (let j = 0; j < 32 && i + j < data.length; j++) out[i + j] = data[i + j] ^ ks[j];
  }
  const text = new TextDecoder().decode(out);
  if (!text.startsWith('AURORA1\n')) return null;
  try { return JSON.parse(text.slice(8)); } catch { return null; }
}

export function mount(el, o, api) {
  const { h, L, T } = o;
  const ids = o.ids;
  const solvedSteps = () => { const d = state().done || {}; return ids.map((id) => !!d[id]); };
  const keyString = () => { const a = state().ans || {}; return ids.every((id) => typeof a[id] === 'string') ? ids.map((id) => a[id]).join('|') : null; };

  const title = h('p', { class: 'w-title' }, 'aurora-archive.zip');
  const chips = h('ol', { class: 'v-steps' });
  const dump = h('div', { class: 'v-dump', role: 'img' });
  const legend = h('p', { class: 'note' });
  // ---- lab tools
  const num = (v, label) => h('input', { class: 'ac-input v-num', value: v, inputmode: 'numeric', 'aria-label': label });
  const pb = num('', L('base', 'основание')), pe = num(String(o.rsa.d), L('exponent', 'показатель')), pm = num(String(o.rsa.n), L('modulus', 'модуль'));
  const pout = h('output', { class: 'w-mono' }, '= …');
  const powmod = () => {
    try {
      let b = BigInt(pb.value.trim() || '0'), e = BigInt(pe.value.trim() || '0'); const m = BigInt(pm.value.trim() || '0');
      if (m <= 0n || e < 0n || b < 0n || e > 100000n) { pout.textContent = '= ?'; return; }
      let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = (r * b) % m; b = (b * b) % m; e >>= 1n; }
      pout.textContent = `= ${r}`;
    } catch { pout.textContent = '= ?'; }
  };
  for (const i of [pb, pe, pm]) i.addEventListener('input', powmod);
  const ht = h('input', { class: 'ac-input', value: 'aurora:', spellcheck: 'false', autocomplete: 'off', 'aria-label': L('Text to fingerprint', 'Текст для отпечатка') });
  const hout = h('output', { class: 'w-mono' }, '');
  const hashNow = async () => { const d = await sha(new TextEncoder().encode(ht.value)); hout.textContent = 'SHA-256: ' + [...d.slice(0, 4)].map(hex2).join('').toLowerCase() + '…'; };
  ht.addEventListener('input', hashNow); hashNow();
  const tools = h('details', { class: 'v-tools', open: true }, h('summary', {}, L('Lab tools', 'Инструменты лаборатории')),
    h('div', { class: 'v-tool' }, h('strong', {}, L('Power: ', 'Степень: ')), pb, h('span', {}, '^'), pe, h('span', {}, 'mod'), pm, pout),
    h('div', { class: 'v-tool' }, h('strong', {}, L('Fingerprint: ', 'Отпечаток: ')), ht, hout));
  // ---- the opening
  const openB = h('button', { type: 'button', class: 'btn primary v-open', disabled: true }, L('Open the archive', 'Открыть архив'));
  const bar = h('div', { class: 'v-bar', hidden: true }, h('span', {}));
  const say = h('p', { class: 'w-goal', role: 'status' });
  const inside = h('div', { class: 'v-inside', hidden: true });
  el.append(title, chips, dump, legend, tools, h('div', { class: 'w-row' }, openB), bar, say, inside);

  function draw() {
    const ok = solvedSteps(); const n = ok.filter(Boolean).length;
    chips.replaceChildren(...o.stages.map((s, i) => h('li', { class: ok[i] ? 'ok' : (i === n ? 'now' : '') }, (ok[i] ? '✓ ' : '') + T(s))));
    const cls = new Array(o.dump.length).fill(''); const shown = o.dump.map(hex2); const txt = o.dump.map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '·'));
    o.marks.forEach((m, i) => {
      for (const at of m.at || []) {
        if (ok[i]) cls[at] = 'ok';
        else if (m.kind === 'lost') { cls[at] = 'bad'; shown[at] = '??'; txt[at] = '?'; }
        else if (m.kind === 'flip') { cls[at] = 'warn'; shown[at] = hex2(m.bad); }
        else if (m.kind === 'check') cls[at] = 'dim';
      }
    });
    const rows = [];
    for (let r = 0; r < o.dump.length; r += 8) {
      rows.push(h('div', { class: 'v-row' }, h('span', { class: 'v-off' }, r.toString(16).toUpperCase().padStart(4, '0')),
        h('span', { class: 'v-hex' }, ...shown.slice(r, r + 8).map((x, j) => h('b', { class: cls[r + j] }, x))),
        h('span', { class: 'v-txt' }, ...txt.slice(r, r + 8).map((x, j) => h('i', { class: cls[r + j] }, x)))));
    }
    dump.replaceChildren(...rows);
    dump.setAttribute('aria-label', L(`First ${o.dump.length} bytes of the file; ${n} of ${ids.length} repairs done`, `Первые ${o.dump.length} байт файла; выполнено починок: ${n} из ${ids.length}`));
    legend.textContent = n < 4 ? L('Red: lost. Orange: wrong. Grey: not verified yet.', 'Красное — потеряно. Оранжевое — неверно. Серое — ещё не проверено.')
      : n < ids.length ? L('The bytes are whole. The archive is still locked: ', 'Байты целы. Архив всё ещё заперт: ') + (ok[4] ? L('key found, fingerprint not checked.', 'ключ найден, отпечаток не проверен.') : L('no key yet.', 'ключа пока нет.'))
        : L('Every repair is done.', 'Все починки выполнены.');
    const ready = n === ids.length;
    openB.disabled = !ready || !inside.hidden;
    if (!ready) say.textContent = L(`Repairs: ${n} of ${ids.length}. Solve the steps below, in order.`, `Починки: ${n} из ${ids.length}. Решай шаги ниже по порядку.`);
    else if (inside.hidden) say.textContent = L('The file is repaired and the key is verified.', 'Файл починен, ключ проверен.');
  }

  async function open(animate) {
    const key = keyString();
    const data = key ? await unseal(T(o.payload), key) : null;
    if (!data) {
      say.textContent = L('The key could not be rebuilt in this browser. Enter the six answers again on this device to open the file.', 'В этом браузере не удалось собрать ключ. Введи шесть ответов на этом устройстве ещё раз, чтобы открыть файл.');
      return;
    }
    openB.disabled = true;
    if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      bar.hidden = false;
      const lines = [L('Checking the signature…', 'Проверяем сигнатуру…'), L('Verifying CRC-32…', 'Сверяем CRC-32…'), L('Decrypting with your key…', 'Расшифровываем твоим ключом…'), L('Unpacking…', 'Распаковываем…')];
      for (let i = 0; i < lines.length; i++) { say.textContent = lines[i]; bar.style.setProperty('--p', `${(100 * (i + 1)) / lines.length}%`); await new Promise((r) => setTimeout(r, 650)); }
      bar.hidden = true;
    }
    inside.replaceChildren(
      h('p', { class: 'w-title' }, L('aurora-archive.zip — opened', 'aurora-archive.zip — открыт')),
      h('ul', { class: 'v-files' }, ...data.files.map(([name, size]) => h('li', {}, h('span', {}, '📄 ' + name), h('span', { class: 'note' }, size)))),
      h('div', { class: 'v-letter' }, h('p', { class: 'who' }, 'message.txt'), ...data.letter.map((p) => h('p', {}, p))));
    inside.hidden = false; el.classList.add('v-opened');
    say.classList.add('ok'); say.textContent = L('Archive opened. Well done, engineer.', 'Архив открыт. Отличная работа, инженер.');
    if (!api.isSolved()) api.solved();
    if (animate) inside.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  openB.addEventListener('click', () => open(true));
  addEventListener('academy:change', () => { if (inside.hidden) draw(); });
  draw();
  if (api.isSolved()) open(false);
}
