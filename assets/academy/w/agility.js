// Crypto agility: steer the station's message system from 2015 to Q-day. Swap algorithms as they break, keep old
// messages readable (algorithm IDs in headers), keep swaps cheap (crypto behind one interface), and move the key
// exchange to post-quantum early — everything sent before that is being recorded ("harvest now, decrypt later").
export function mount(el, o, api) {
  const { h, L } = o;
  const EVENTS = [
    { y: '2015', t: L('The station’s message system goes live.', 'Система сообщений станции запущена.') },
    { y: '2017', t: L('SHAttered: the first real SHA-1 collision. SHA-1 can no longer be trusted.', 'SHAttered: первая настоящая коллизия SHA-1. Доверять SHA-1 больше нельзя.') },
    { y: '2024', t: L('NIST publishes the post-quantum standards: ML-KEM (FIPS 203), ML-DSA (FIPS 204), SLH-DSA (FIPS 205).', 'NIST публикует постквантовые стандарты: ML-KEM (FIPS 203), ML-DSA (FIPS 204), SLH-DSA (FIPS 205).') },
    { y: '2030', t: L('NIST deprecates RSA and elliptic-curve algorithms; after 2035 they are disallowed.', 'NIST объявляет RSA и алгоритмы на эллиптических кривых устаревшими, а после 2035 года запрещает их.') },
    { y: 'Q-day', t: L('A large quantum computer is switched on somewhere. Nobody knows the year in advance.', 'Где-то включают большой квантовый компьютер. Год заранее не знает никто.') },
  ];
  const SLOTS = [
    { k: 'hash', name: L('Hash', 'Хеш'), opts: ['SHA-1', 'MD5', 'SHA-256', 'SHA3-256'] },
    { k: 'sig', name: L('Signature', 'Подпись'), opts: ['RSA-2048', 'ECDSA P-256', 'ML-DSA-65', 'SLH-DSA'] },
    { k: 'kex', name: L('Key exchange', 'Обмен ключами'), opts: ['RSA-2048', 'X25519', 'ML-KEM-768', 'X25519 + ML-KEM-768'] },
    { k: 'enc', name: L('Encryption', 'Шифрование'), opts: ['AES-128-GCM', 'AES-256-GCM', 'ChaCha20-Poly1305'] },
  ];
  const PQ = new Set(['ML-DSA-65', 'SLH-DSA', 'ML-KEM-768', 'X25519 + ML-KEM-768']);
  const CLASSIC_PK = new Set(['RSA-2048', 'ECDSA P-256', 'X25519']);
  const START = { hash: 'SHA-1', sig: 'RSA-2048', kex: 'RSA-2048', enc: 'AES-128-GCM' };
  let st;
  const tl = h('ol', { class: 'w-tl' });
  const ev = h('p', { class: 'w-ev', role: 'status' });
  const slotsEl = h('div', { class: 'w-slots' });
  const mk = (label, note) => { const box = h('input', { type: 'checkbox' }); return { box, el: h('label', { class: 'w-tog' }, box, h('span', {}, h('b', {}, label), h('br'), h('span', { class: 'w-small' }, note))) }; };
  const tIds = mk(L('Algorithm ID in every message header', 'ID алгоритма в заголовке каждого сообщения'), L('each stored message says how it was protected', 'каждое сообщение само говорит, чем оно защищено'));
  const tIf = mk(L('Crypto behind one interface', 'Криптография за одним интерфейсом'), L('algorithms are chosen in one config, not hard-coded', 'алгоритмы выбирают в настройках, а не зашивают в код'));
  const counters = h('div', { class: 'w-ctr' });
  const say = h('p', { class: 'w-small', role: 'status' });
  const next = h('button', { type: 'button', class: 'btn primary', onclick: advance }, L('Next event →', 'Следующее событие →'));
  const again = h('button', { type: 'button', class: 'btn ghost', onclick: reset }, L('Start over', 'Начать заново'));
  const goal = h('p', { class: 'w-goal' }, L('Goal: reach Q-day with every part of the system safe and every old message still readable. Hint: make the system agile before you need it.', 'Цель: встретить Q-day (день Q) так, чтобы каждая часть системы была в безопасности, а все старые сообщения по-прежнему читались. Подсказка: сделай систему гибкой до того, как это понадобится.'));
  el.append(h('p', { class: 'w-title' }, L('The station’s message system, 2015 → Q-day', 'Система сообщений станции, 2015 → Q-day')), tl, ev,
    h('div', { class: 'w-togs' }, tIds.el, tIf.el), slotsEl, counters, h('div', { class: 'w-row' }, next, again), say, goal);
  tIds.box.addEventListener('change', () => { st.ids = tIds.box.checked; say.textContent = st.ids ? L('From now on every message carries an algorithm ID, like “alg: AES-128-GCM”. Messages already stored get one added from the system’s records.', 'Теперь каждое сообщение несёт ID алгоритма, например «alg: AES-128-GCM». Уже сохранённым сообщениям ID дописывается по записям системы.') : ''; draw(); });
  tIf.box.addEventListener('change', () => { st.iface = tIf.box.checked; say.textContent = st.iface ? L('All crypto calls now go through one module; changing an algorithm is one line of config.', 'Все вызовы криптографии теперь идут через один модуль. Чтобы сменить алгоритм, достаточно одной строки в настройках.') : ''; draw(); });
  reset();

  function status(alg, yi) {
    if (alg === 'MD5') return ['bad', L('broken since 2004', 'сломан с 2004')];
    if (alg === 'SHA-1') return yi >= 1 ? ['bad', L('broken', 'сломан')] : ['ok', 'ok'];
    if (CLASSIC_PK.has(alg)) return yi >= 4 ? ['bad', L('broken by Shor', 'взломан (Шор)')] : yi >= 3 ? ['warn', L('deprecated', 'устарел')] : yi >= 2 ? ['warn', L('quantum-vulnerable', 'квантово-уязвим')] : ['ok', 'ok'];
    if (alg === 'AES-128-GCM') return yi >= 4 ? ['bad', L('Grover: ~64-bit', 'Гровер: ~64 бита')] : ['ok', 'ok'];
    if (PQ.has(alg)) return ['pq', L('quantum-safe', 'квантово-стоек')];
    return ['ok', yi >= 2 ? L('quantum-safe', 'квантово-стоек') : 'ok'];
  }
  function reset() {
    st = { yi: 0, cfg: { ...START }, ids: false, iface: false, rewrites: 0, unreadable: 0, harvested: 0, sent: 0, done: false };
    tIds.box.checked = false; tIf.box.checked = false; tIds.box.disabled = false; tIf.box.disabled = false;
    say.textContent = ''; goal.classList.remove('ok', 'bad'); draw();
  }
  function change(k, v) {
    if (st.done || st.cfg[k] === v) return;
    const was = st.cfg[k];
    if (PQ.has(v) && st.yi < 2) { say.textContent = L('That algorithm does not exist yet — wait for 2024.', 'Этого алгоритма ещё нет — дождись 2024 года.'); draw(); return; }
    st.cfg[k] = v;
    const msgs = [];
    if (st.iface) msgs.push(L(`Changed one line of config: ${was} → ${v}.`, `Изменена одна строка в настройках: ${was} → ${v}.`));
    else { st.rewrites += 6; msgs.push(L(`${was} was hard-coded in 6 modules — rewrote and retested them all by hand.`, `${was} был зашит в 6 модулей — все переписаны и проверены вручную.`)); }
    if (st.sent && !st.ids) { st.unreadable += st.sent; msgs.push(L(`${st.sent} stored messages don’t say they used ${was} — the new code tries ${v} on them and fails. They are unreadable now.`, `${st.sent} сохранённых сообщений отправлены без пометки, что в них был ${was}, — новый код пробует ${v} и ошибается. Теперь их не прочитать.`)); }
    else if (st.sent) msgs.push(L(`Old messages are marked “alg: ${was}”, so they still open; new ones use ${v}.`, `Старые сообщения помечены «alg: ${was}», поэтому по-прежнему открываются; новые идут с ${v}.`));
    say.textContent = msgs.join(' ');
    draw();
  }
  function blocking() { return SLOTS.filter((s) => status(st.cfg[s.k], st.yi)[0] === 'bad'); }
  function advance() {
    if (st.done || st.yi >= EVENTS.length - 1) return;
    const b = blocking();
    if (b.length && st.yi < 4) { say.textContent = L(`Fix ${b.map((s) => s.name).join(', ')} first — the system is running on a broken algorithm.`, `Сначала исправь: ${b.map((s) => s.name).join(', ')} — система работает на сломанном алгоритме.`); return; }
    const kexVulnerable = !PQ.has(st.cfg.kex);
    st.sent += 100; if (kexVulnerable) st.harvested += 100;
    st.yi++;
    const notes = [L(`100 more messages sent.`, `Отправлено ещё 100 сообщений.`)];
    if (kexVulnerable) notes.push(L(`A listener recorded them all — the key exchange is ${st.cfg.kex}.`, `Подслушивающий записал их все — обмен ключами идёт через ${st.cfg.kex}.`));
    if (st.yi === 4) return finish(notes);
    say.textContent = notes.join(' ');
    draw();
  }
  function finish(notes) {
    st.done = true;
    const unsafe = SLOTS.filter((s) => status(st.cfg[s.k], 4)[0] === 'bad');
    tIds.box.disabled = true; tIf.box.disabled = true;
    if (!unsafe.length && st.unreadable === 0) {
      goal.classList.add('ok');
      goal.textContent = L(`Q-day survived: every algorithm is safe and all ${st.sent} messages still open. But the ${st.harvested} messages sent with a quantum-vulnerable key exchange were recorded and can now be read — that is why the key exchange is moved first, as early as possible.`, `Система пережила Q-day: все алгоритмы в безопасности, и все ${st.sent} сообщений открываются. Но ${st.harvested} сообщений, отправленных с квантово-уязвимым обменом ключами, были записаны и теперь читаются — поэтому обмен ключами меняют первым и как можно раньше.`);
      say.textContent = notes.join(' ');
      if (!api.isSolved()) api.solved();
    } else {
      goal.classList.add('bad');
      const why = [];
      if (unsafe.length) why.push(L(`still unsafe at Q-day: ${unsafe.map((s) => `${s.name} (${st.cfg[s.k]})`).join(', ')}`, `к Q-day всё ещё небезопасно: ${unsafe.map((s) => `${s.name} (${st.cfg[s.k]})`).join(', ')}`));
      if (st.unreadable) why.push(L(`${st.unreadable} messages were lost along the way`, `по дороге потеряно ${st.unreadable} сообщений`));
      goal.textContent = L(`Not yet: ${why.join('; ')}. Start over and try again.`, `Пока нет: ${why.join('; ')}. Начни заново и попробуй ещё раз.`);
      say.textContent = notes.join(' ');
    }
    draw();
  }
  function draw() {
    tl.textContent = '';
    EVENTS.forEach((e, i) => tl.append(h('li', { class: i < st.yi ? 'past' : i === st.yi ? 'now' : '' }, h('b', {}, e.y))));
    ev.textContent = ''; ev.append(h('b', {}, EVENTS[st.yi].y + ' · '), EVENTS[st.yi].t);
    slotsEl.textContent = '';
    for (const s of SLOTS) {
      const [cls, note] = status(st.cfg[s.k], st.yi);
      const sel = h('select', { class: 'w-sel', disabled: st.done, 'aria-label': s.name }, ...s.opts.map((v) => h('option', { value: v, disabled: PQ.has(v) && st.yi < 2 }, v + (PQ.has(v) && st.yi < 2 ? L(' (2024)', ' (2024)') : ''))));
      sel.value = st.cfg[s.k];
      sel.addEventListener('change', () => change(s.k, sel.value));
      slotsEl.append(h('div', { class: 'w-slot ' + cls }, h('span', { class: 'w-small' }, s.name), sel, h('span', { class: 'w-badge' }, note)));
    }
    counters.textContent = '';
    const c = (label, v, bad) => counters.append(h('span', { class: 'w-c' + (bad && v ? ' bad' : '') }, h('b', {}, String(v)), ' ', label));
    c(L('messages sent', 'отправлено сообщений'), st.sent);
    c(L('recorded by a listener', 'записано подслушивающим'), st.harvested, true);
    c(L('old messages unreadable', 'старых сообщений не читается'), st.unreadable, true);
    c(L('modules rewritten by hand', 'модулей переписано вручную'), st.rewrites, true);
    next.disabled = st.done;
  }
}
