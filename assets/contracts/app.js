// Page logic of the contract builder. All rules live in core.js; nothing here talks to any other site.
import * as C from './core.js';
const lang = document.documentElement.lang === 'ru' ? 'ru' : 'en', RU = lang === 'ru', $ = id => document.getElementById(id);
const S = {
  en: { forFile: 'File:', fileFirst: 'Choose a file in the first step, then come back here.', copied: 'Copied', copy: 'Copy', optional: 'optional', yes: 'Yes', no: 'No', coin: 'the network’s own coin', token: 'a token (USDC, EURC …)', payWith: 'Pay with', more: 'More settings', moreTerms: 'Periods and other terms', titleLab: 'What is it for?', titleHint: 'Goes into the description file, not into the network. Up to 120 characters.', titleEx: { FileProof: 'Family archive', SafeDeal: 'Logo for a bakery', PayInParts: 'Website in six stages', TimeCapsule: 'Driving licence', OpenToken: 'Points for the reading club' },
    pract: 'Practice addresses: never send real money here.', practWhy: 'Their secret keys are public, anybody can empty such a contract. You can read the passport and rehearse steps 1 and 2. To launch, go back to the terms and put in your own addresses.',
    empty: 'Fill in the fields. The passport appears here and changes as you type.', kick: 'Contract passport', left: n => `${n} field${n > 1 ? 's' : ''} left to fill in or fix.`, done: 'All filled in. Next comes the passport.', wrongAddr: 'An address is 0x and 40 characters.', loadFail: 'The templates did not load. Reload the page.',
    err: { ADDRESS: 'This must be an address: 0x and 40 letters or digits.', ADDRESS_TYPO: 'There is a typo in this address. An address carries its own check, and this one does not fit.', ADDRESS_ZERO: 'This is the empty address. Money sent there is lost.', SAME_ADDRESS: 'This address is already used above. Everyone needs their own.', AMOUNT: 'Write a number, for example 0.5.', AMOUNT_ZERO: 'The amount must be more than zero.', AMOUNT_FINE: 'Too many digits after the point.', AMOUNT_BIG: 'This number is too large.', INT: 'Write a whole number.', RANGE: 'This number is outside the limits.', DATE: 'Choose a date.', DATE_PAST: 'This date is already here. Choose a later one.', DATE_FAR: 'This date is too far away.', TEXT: 'Too long, or there are invisible characters.', TEXT_EMPTY: 'This field is needed.', SYMBOL: 'From 2 to 11 capital Latin letters or digits, a letter first.', SYMBOL_TAKEN: 'A well-known coin already uses this name. Pick your own.' },
    limits: (a, b) => `From ${a} to ${b}.`, addrT: 'Address of your contract', addrSame: 'The same on every EVM network with the standard launch factory. Your device computed it from your terms and the code.', addrToken: 'Your device computed this address from your terms and the code. The token has its own address on each network, so this contract is meant for the network of your token.',
    gasT: 'Network fee units (gas) we measured', gasA: { launch: 'launch', 'put in': 'putting coins in' }, fits: 'Match. This address belongs to exactly this passport: same code, same terms.', fitsNot: 'No match. This address does not belong to the terms in the file. Do not send money there until you know why.', fileOk: 'The description file is intact.', fileBad: { JSON: 'This is not a description file.', FORMAT: 'This is not a description file of version 1.', TEMPLATE: 'This template is unknown here.', VALUES: 'Some values in the file are impossible.', CHANGED: 'The file was altered: it promises something the code does not do.' }, still: 'Still to check online: open the address in the network’s explorer. If there is code at it, the contract is launched.',
    hashing: 'Reading …', fp: 'Fingerprint (SHA-256)', proofOk: 'Match. This is exactly the file from the proof.', proofNo: 'No match. The file or the proof was changed.', proofBad: 'This is not a proof file, or it is damaged.', where: 'Where to look for the entry', anchorBad: 'The network and the reference do not fit together.', none: 'No network entry in this proof yet. It shows that the file is unchanged, but not since when.',
    see: { evm: (h, a) => `${a.chain}: open transaction ${a.ref} in the network’s explorer. Its log must contain 0x${h}.`, ton: (h, a) => `TON (${a.chain}): open transaction ${a.ref} in a TON explorer. Its message must contain ${h}.`, solana: (h, a) => `Solana: open transaction ${a.ref} in an explorer. Its memo must contain ${h}.`, bitcoin: (h, a) => `Bitcoin: block ${a.ref}. Check with the .ots file of OpenTimestamps for the same fingerprint.` } },
  ru: { forFile: 'Файл:', fileFirst: 'Сначала выбери файл на первом шаге, потом вернись сюда.', copied: 'Скопировано', copy: 'Скопировать', optional: 'можно не заполнять', yes: 'Да', no: 'Нет', coin: 'монета самой сети', token: 'токен (USDC, EURC …)', payWith: 'Чем платить', more: 'Ещё настройки', moreTerms: 'Сроки и другие условия', titleLab: 'Для чего это?', titleHint: 'Попадёт в файл описания, а не в сеть. До 120 знаков.', titleEx: { FileProof: 'Семейный архив', SafeDeal: 'Логотип для пекарни', PayInParts: 'Сайт в шесть этапов', TimeCapsule: 'На права', OpenToken: 'Баллы книжного клуба' },
    pract: 'Учебные адреса: настоящие деньги сюда отправлять нельзя.', practWhy: 'Их секретные ключи известны всем, и любой заберёт всё, что лежит в таком контракте. Паспорт можно прочитать, а шаги 1 и 2 отрепетировать. Чтобы запустить, вернись к условиям и впиши свои адреса.',
    empty: 'Заполни поля. Паспорт появится здесь и будет меняться, пока ты печатаешь.', kick: 'Паспорт контракта', left: n => `Осталось заполнить или исправить: ${n} ${C.plural(n, 'поле', 'поля', 'полей')}.`, done: 'Всё заполнено. Дальше паспорт.', wrongAddr: 'Адрес — это 0x и 40 знаков.', loadFail: 'Шаблоны не загрузились. Обнови страницу.',
    err: { ADDRESS: 'Здесь нужен адрес: 0x и ещё 40 букв или цифр.', ADDRESS_TYPO: 'В адресе опечатка. В каждый адрес встроена проверка, и этот её не проходит.', ADDRESS_ZERO: 'Это пустой адрес. Деньги, отправленные туда, пропадут.', SAME_ADDRESS: 'Этот адрес уже есть выше. У каждого должен быть свой.', AMOUNT: 'Напиши число, например 0,5.', AMOUNT_ZERO: 'Сумма должна быть больше нуля.', AMOUNT_FINE: 'Слишком много знаков после запятой.', AMOUNT_BIG: 'Число слишком большое.', INT: 'Напиши целое число.', RANGE: 'Число выходит за границы.', DATE: 'Выбери дату.', DATE_PAST: 'Эта дата уже наступила. Выбери более позднюю.', DATE_FAR: 'Эта дата слишком далеко.', TEXT: 'Слишком длинно, или есть невидимые знаки.', TEXT_EMPTY: 'Это поле нужно заполнить.', SYMBOL: 'От 2 до 11 заглавных латинских букв или цифр, первая буква.', SYMBOL_TAKEN: 'Так уже называется известная монета. Придумай своё имя.' },
    limits: (a, b) => `От ${a} до ${b}.`, addrT: 'Адрес твоего контракта', addrSame: 'Один и тот же во всех сетях EVM, где есть стандартная фабрика запуска. Его вычислило твоё устройство из условий и кода.', addrToken: 'Этот адрес вычислило твоё устройство из условий и кода. У токена в каждой сети свой адрес, поэтому контракт рассчитан на сеть твоего токена.',
    gasT: 'Сколько единиц комиссии (газа) мы намерили', gasA: { launch: 'запуск', 'put in': 'положить монеты' }, fits: 'Совпало. Этот адрес принадлежит именно этому паспорту: тот же код, те же условия.', fitsNot: 'Не совпало. Этот адрес не принадлежит условиям из файла. Не отправляй туда деньги, пока не выяснишь почему.', fileOk: 'Файл описания цел.', fileBad: { JSON: 'Это не файл описания.', FORMAT: 'Это не файл описания версии 1.', TEMPLATE: 'Такого шаблона здесь нет.', VALUES: 'В файле есть невозможные значения.', CHANGED: 'Файл изменён: он обещает то, чего код не делает.' }, still: 'Осталось проверить в сети: открой адрес в обозревателе сети. Если там есть код, контракт запущен.',
    hashing: 'Читаю …', fp: 'Отпечаток (SHA-256)', proofOk: 'Совпало. Это в точности тот файл, о котором говорит доказательство.', proofNo: 'Не совпало. Файл или доказательство изменены.', proofBad: 'Это не файл доказательства, или он повреждён.', where: 'Где искать запись', anchorBad: 'Сеть и ссылка на запись не подходят друг другу.', none: 'Записи в сети пока нет. Доказательство показывает, что файл не изменился, но не показывает, с какого времени.',
    see: { evm: (h, a) => `${a.chain}: открой транзакцию ${a.ref} в обозревателе сети. В её журнале должно быть 0x${h}.`, ton: (h, a) => `TON (${a.chain}): открой транзакцию ${a.ref} в обозревателе TON. В её сообщении должно быть ${h}.`, solana: (h, a) => `Solana: открой транзакцию ${a.ref} в обозревателе. В её заметке (memo) должно быть ${h}.`, bitcoin: (h, a) => `Bitcoin: блок ${a.ref}. Проверяется файлом .ots из OpenTimestamps для того же отпечатка.` } }
}[lang];
const ICON = { FileProof: 'M7 3h8l4 4v14H7z M15 3v4h4 M10 14l2 2 4-4', SafeDeal: 'M4 10h16v10H4z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3', PayInParts: 'M4 5h16v15H4z M4 10h16 M9 3v4 M15 3v4 M8 14h2 M14 14h2', TimeCapsule: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5l3 3', OpenToken: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M8 12h8 M12 8v8' };
// First accounts of the Remix practice network (Remix VM). Good for practice only: their keys are public.
const PRACTICE = ['0x5B38Da6a701c568545dCfcB03FcB875f56beddC4', '0xAb8483F64d9C6d1EcF9b849Ae677dD3315835cb2', '0x4B20993Bc481177ec7E8f571ceCaE8A9e22C02db'];
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (k === 'class') e.className = v; else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v); e.append(...kids.filter(x => x !== null)); return e; };
const svg = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: 32, height: 32, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', d); s.append(p); return s; };
const now = () => Math.floor(Date.now() / 1000), nonce = () => C.toHex(crypto.getRandomValues(new Uint8Array(8)));

let toastTimer; function toast(text) { const t = $('cb-toast'); t.textContent = text; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 1800); }
async function copy(text) { try { await navigator.clipboard.writeText(text); } catch { const a = el('textarea', { readonly: '', class: 'zc-visually-hidden' }); a.value = text; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); } toast(S.copied); }
const copyButton = (get, label = S.copy) => { const b = el('button', { type: 'button', class: 'btn ghost' }, label); b.onclick = () => copy(get()); return b; };
function download(name, data, type = 'text/plain;charset=utf-8') { const u = URL.createObjectURL(new Blob([data], { type })), a = el('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); }

let data, ton = null, t, token = false, theNonce, touched = new Set(), current = null;
const slug = () => t.contract.toLowerCase() + '-' + current.p.id.slice(0, 8);

function cards() {
  const box = $('cb-cards');
  for (const x of data.templates) { const i = el('input', { type: 'radio', name: 'cb-template', value: x.id }); i.onchange = () => { pick(x); $('cb-next-1').disabled = false; }; box.append(el('label', { class: 'cb-card' }, i, svg(ICON[x.contract]), el('strong', {}, x.name[lang]), el('span', {}, x.short[lang]))); }
}
const dateText = days => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
function control(f) {
  const id = 'f-' + f.id, hint = f.hint?.[lang] ?? (f.input === 'int' ? S.limits(f.min, f.max) : ''); let c, lab = el('label', { for: id }, f.label[lang]);
  if (f.optional && f.id !== 'token') lab.append(' ', el('small', {}, S.optional));
  if (f.input === 'choice' || f.input === 'bool') { c = el('select', { id }); for (const o of f.input === 'bool' ? [{ value: true, label: { [lang]: S.yes } }, { value: false, label: { [lang]: S.no } }] : f.choices) c.append(el('option', { value: String(o.value) }, o.label[lang])); c.value = String(f.default); }
  else c = el('input', { id, type: f.input === 'date' ? 'date' : 'text', autocomplete: 'off', spellcheck: 'false', ...(f.input === 'int' ? { inputmode: 'numeric' } : f.input === 'amount' ? { inputmode: 'decimal' } : {}), ...(f.input === 'address' ? { class: 'addr', placeholder: '0x…', maxlength: '42' } : {}) });
  if (c.tagName === 'INPUT') { if (f.input === 'date') { c.value = dateText(f.default.daysFromNow); c.min = dateText(1); } else if (f.default !== null) c.value = RU && f.input === 'amount' ? String(f.default).replace('.', ',') : f.default; }
  c.dataset.field = f.id; const d = [hint && id + '-h', id + '-e'].filter(Boolean).join(' '); c.setAttribute('aria-describedby', d);
  c.addEventListener('input', () => { if (c.value) touched.add(f.id); refresh(); }); c.addEventListener('blur', () => { touched.add(f.id); refresh(); });
  return el('div', { class: 'cb-field', 'data-box': f.id }, lab, c, hint ? el('p', { class: 'hint', id: id + '-h' }, hint) : null, el('p', { class: 'err', id: id + '-e', hidden: true }));
}
function pick(x) {
  t = x; token = false; touched = new Set(); theNonce = nonce(); current = null; const box = $('cb-fields'); box.textContent = '';
  const title = el('input', { id: 'f-title', type: 'text', maxlength: '120', placeholder: S.titleEx[t.contract] }); title.oninput = refresh;
  const more = el('div', {}, el('div', { class: 'cb-field' }, el('label', { for: 'f-title' }, S.titleLab, ' ', el('small', {}, S.optional)), title, el('p', { class: 'hint' }, S.titleHint))), extra = el('details', {}, el('summary', {}, S.more), more);
  for (const f of C.userFields(t)) {
    if (f.id === 'token') { const s = el('select', { id: 'f-currency' }, el('option', { value: '' }, S.coin), el('option', { value: '1' }, S.token)); s.onchange = () => { token = !!s.value; refresh(); }; box.append(el('div', { class: 'cb-field' }, el('label', { for: 'f-currency' }, S.payWith), s)); }
    (f.extra ? more : box).append(control(f));
  }
  box.append(extra);
  $('cb-wish').textContent = `${t.name[lang]}. ${t.wish[lang]}`; $('cb-practice').hidden = !C.userFields(t).some(f => f.input === 'address'); refresh();
}
function rawValues() { const raw = {}; for (const c of $('cb-fields').querySelectorAll('[data-field]')) raw[c.dataset.field] = c.value; if (!token && 'token' in raw) raw.token = ''; return raw; }
function refresh() {
  const raw = rawValues(), r = C.check(t, raw, now()); if (token && !raw.token.trim()) { r.errors.token = 'ADDRESS'; r.ok = false; }
  for (const f of C.userFields(t)) {
    const box = $('cb-fields').querySelector(`[data-box="${f.id}"]`), c = box.querySelector('[data-field]'), e = box.querySelector('.err'); box.hidden = f.id === 'token' || f.id === 'tokenDecimals' ? !token : f.when ? !C.holds(f.when, { ...r.values, backup: raw.backup?.trim() }) : false;
    const code = !box.hidden && touched.has(f.id) ? r.errors[f.id] : null; e.hidden = !code; e.textContent = code ? S.err[code] ?? code : ''; if (code) c.setAttribute('aria-invalid', 'true'); else c.removeAttribute('aria-invalid'); if (code && box.closest('details')) box.closest('details').open = true;
  }
  let title = ''; try { title = C.readTitle($('f-title').value); } catch { r.ok = false; r.errors.title = 'TEXT'; }
  const n = Object.keys(r.errors).length; $('cb-left').textContent = n ? S.left(n) : S.done; $('cb-left').className = n ? 'note' : 'cb-ok';
  current = null; if (r.ok) { const d = C.describe(t, r.values, title, theNonce); current = { d, p: C.plan(t, d), values: r.values }; }
  if (current) { drawPassport($('cb-passport'), { t, d: current.d }); drawResult(); } stepLinks(); return r;
}
// The secret keys of the practice addresses are public (they come with every test tool): whoever pays into such a contract loses the money.
const PUBLIC = new Set(PRACTICE.map(a => a.toLowerCase())), onlyPractice = d => JSON.stringify(d).toLowerCase().match(/0x[0-9a-f]{40}/g)?.some(a => PUBLIC.has(a)) ?? false;
const practiceNote = () => el('div', { class: 'cb-stop', role: 'note' }, el('b', {}, S.pract), ' ' + S.practWhy);
function drawPassport(box, x) {
  const { values } = C.readDescription(C.canonical(x.d), data.templates), dl = el('dl', { class: 'cb-terms' }), group = box.id + '-lines'; box.textContent = ''; if (onlyPractice(x.d)) box.append(practiceNote());
  const more = el('dl', { class: 'cb-terms' });
  for (const r of C.terms(x.t, values, lang)) (r.extra ? more : dl).append(el('dt', { class: r.mono ? 'wide' : '' }, r.label), el('dd', { class: r.mono ? 'mono wide' : '' }, r.value));
  box.append(el('p', { class: 'kick' }, S.kick), el('h3', {}, x.t.name[lang] + (x.d.title ? ` · ${x.d.title}` : '')), dl);
  C.passport(x.t, x.d, data.sections, lang).forEach((s, n) => { const ul = el('ul', s.id === 'never' ? { class: 'never' } : {}); for (const i of s.items) ul.append(el('li', {}, i)); const d = el('details', { name: group }, el('summary', {}, s.title), el('div', {}, ul)); d.open = !n; box.append(d); });
  if (more.children.length) box.append(el('details', { name: group }, el('summary', {}, S.moreTerms), el('div', {}, more)));
}
const b64 = s => btoa(unescape(encodeURIComponent(s)));
function drawResult() {
  const { p, d } = current, practice = onlyPractice(d), launch = [...document.querySelectorAll('details[name=launch]')]; $('cb-addr').textContent = p.address;
  $('cb-practice-note')?.remove(); if (practice && launch[0]) { const n = practiceNote(); n.id = 'cb-practice-note'; launch[0].before(n); } launch.forEach((x, i) => { if (i < 2) return; x.inert = practice; x.classList.toggle('cb-shut', practice); if (practice) x.open = false; }); $('cb-addr-why').textContent = p.sameEverywhere ? S.addrSame : S.addrToken; $('cb-code').textContent = t.source; $('cb-tests').textContent = C.testFile(t, d); $('cb-args').textContent = p.remixArgs; $('cb-calldata').textContent = p.callData; $('cb-factory').textContent = C.FACTORY;
  const c = t.compiler; $('cb-remix').href = `https://app.remix.live/?#activate=solidity,udapp&autoCompile=true&optimize=true&runs=${c.settings.optimizer.runs}&evmVersion=${t.evmVersion}&version=soljson-v${c.longVersion}.js&code=${encodeURIComponent(b64(t.source))}`;
  $('cb-settings').textContent = `Solidity ${c.longVersion} · EVM ${t.evmVersion} · optimization ${c.settings.optimizer.runs} · OpenZeppelin Contracts ${c.openzeppelin}`;
  const onTon = !!ton && t.contract === 'FileProof' && !current.values.keeper; $('tab-ton').hidden = !onTon; if (!onTon && $('tab-ton').getAttribute('aria-selected') === 'true') $('tab-go').click(); if (onTon) drawTon();
  const g = $('cb-gas'); g.textContent = ''; for (const [k, v] of Object.entries(t.gas ?? {})) g.append(el('tr', {}, el('th', { scope: 'row' }, S.gasA[k] ?? k + (/\(|^launch/.test(k) ? '' : '()')), el('td', { class: 'num' }, C.sayNumber(v, lang))));
}
function drawTon() {
  const x = C.tonPlan(ton, current.p.id), print = $('ton-print').value.trim().toLowerCase().replace(/^0x/, ''), good = /^[0-9a-f]{64}$/.test(print) && !/^0+$/.test(print);
  $('ton-addr').textContent = x.main; $('ton-addr-test').textContent = x.test; $('ton-code').textContent = ton.source;
  for (const [id, a] of [['ton-go-test', x.test], ['ton-go', x.main]]) { if (good) { $(id).href = C.tonLink(a, x.init, print, ton.amount); $(id).removeAttribute('aria-disabled'); } else { $(id).removeAttribute('href'); $(id).setAttribute('aria-disabled', 'true'); } }
  $('ton-err').hidden = good || !print;
}
function tabs() {
  const all = [...document.querySelectorAll('.cb-tabs [role=tab]')], show = b => { for (const x of all) { const on = x === b; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; $(x.getAttribute('aria-controls')).hidden = !on; } };
  for (const b of all) { b.onclick = () => show(b); b.onkeydown = e => { const seen = all.filter(x => !x.hidden), i = seen.indexOf(b), n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: seen.length - 1 }[e.key]; if (n === undefined) return; e.preventDefault(); const x = seen[(n + seen.length) % seen.length]; show(x); x.focus(); }; }
}
function wireBuilder() {
  $('cb-next-1').disabled = true; $('cb-next-1').onclick = () => go('terms');
  $('cb-next-2').onclick = () => { for (const f of C.userFields(t)) touched.add(f.id); const r = refresh(); if (current) return go('passport'); const bad = C.userFields(t).find(f => r.errors[f.id]); (bad ? $('f-' + bad.id) : $('f-title')).focus(); };
  $('cb-practice').onclick = () => { let i = 0; for (const f of C.userFields(t)) if (f.input === 'address' && f.id !== 'token') { $('f-' + f.id).value = PRACTICE[i++]; touched.add(f.id); } refresh(); };
  $('cb-copy-addr').onclick = () => copy(current.p.address); $('cb-copy-code').onclick = () => copy(t.source); $('cb-copy-tests').onclick = () => copy($('cb-tests').textContent); $('cb-copy-args').onclick = () => copy(current.p.remixArgs); $('cb-copy-data').onclick = () => copy(current.p.callData);
  $('ton-print').oninput = drawTon; $('ton-copy').onclick = () => copy($('ton-addr').textContent); $('ton-dl').onclick = () => download('FileProof.tolk', ton.source);
  $('cb-dl-code').onclick = () => download(t.contract + '.sol', t.source); $('cb-dl-tests').onclick = () => download(t.contract + '.t.sol', $('cb-tests').textContent); $('cb-dl-json').onclick = () => download(slug() + '.json', C.canonical(current.d), 'application/json'); $('cb-dl-pass').onclick = () => download(slug() + '-passport.txt', C.passportText(t, current.d, data.sections, lang));
  $('cb-dl-zip').onclick = async () => { let v = null; try { const r = await fetch(t.compiler.verifyInput); if (r.ok) v = await r.text(); } catch { /* offline: the kit comes without the explorer file */ } download(slug() + '.zip', C.zip(C.kit(t, current.d, data.sections, lang, v)), 'application/zip'); };
  $('cb-dl-verify').onclick = async () => { const r = await fetch(t.compiler.verifyInput); download(t.contract + '-verify.json', await r.text(), 'application/json'); };
}
/* ---------- check a contract ---------- */
function verdict(box, good, ...lines) { box.textContent = ''; box.className = 'cb-verdict ' + (good === null ? '' : good ? 'good' : 'bad'); lines.forEach((l, i) => box.append(el('p', { class: i ? 'mt-8' : 'mt-0 ' + (good === null ? '' : good ? 'cb-ok' : 'cb-bad') }, (i || good === null ? '' : good ? '✓ ' : '✕ ') + l))); box.hidden = false; }
function wireCheck() {
  const file = $('ck-file'), text = $('ck-text'); file.onchange = async () => { if (file.files[0]) { text.value = await file.files[0].slice(0, 100000).text(); run(); } };
  const run = () => { const out = $('ck-out'), pass = $('ck-pass'); pass.hidden = true; $('ck-help').hidden = false; let x; try { x = C.readDescription(text.value, data.templates); } catch (e) { return verdict(out, false, S.fileBad[e.message] ?? S.fileBad.JSON); } drawPassport(pass, x); pass.hidden = false; $('ck-help').hidden = true; const p = C.plan(x.t, x.d); let a; try { a = C.readAddress($('ck-addr').value); } catch (e) { return verdict(out, false, S.err[e.message] ?? S.wrongAddr, S.fileOk); } a === p.address ? verdict(out, true, S.fits, S.still) : verdict(out, false, S.fitsNot); };
  $('ck-run').onclick = run;
}
/* ---------- file fingerprint and proof file ---------- */
const CHAINS = [['Ethereum', 'eip155:1'], ['Base', 'eip155:8453'], ['Arbitrum One', 'eip155:42161'], ['OP Mainnet', 'eip155:10'], ['Polygon', 'eip155:137'], ['BNB Smart Chain', 'eip155:56'], ['Sepolia (test)', 'eip155:11155111'], ['TON', 'tvm:-239'], ['TON testnet', 'tvm:-3'], ['Solana', 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp'], ['Bitcoin (OpenTimestamps)', 'bip122:000000000019d6689c085ae165831e93']];
async function hashFile(file, progress) { if (file.size <= 64 * 2 ** 20 && crypto.subtle) return C.toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))); const h = new C.Sha256(), step = 8 * 2 ** 20; for (let i = 0; i < file.size; i += step) { h.update(new Uint8Array(await file.slice(i, i + step).arrayBuffer())); progress(Math.min(1, (i + step) / file.size)); await new Promise(r => setTimeout(r)); } return h.hex(); }
function dropZone(button, input, done) { button.onclick = () => input.click(); input.onchange = () => { if (input.files[0]) done(input.files[0]); input.value = ''; }; for (const [ev, on] of [['dragover', true], ['dragleave', false], ['drop', false]]) button.addEventListener(ev, e => { e.preventDefault(); button.classList.toggle('over', on); if (ev === 'drop' && e.dataTransfer.files[0]) done(e.dataTransfer.files[0]); }); }
function wireProof() {
  let mine = null; const sel = $('pf-chain'); sel.append(el('option', { value: '' }, '—')); for (const [n, v] of CHAINS) sel.append(el('option', { value: v }, n));
  dropZone($('pf-drop'), $('pf-file'), async f => { $('pf-result').hidden = false; $('pf-name').textContent = f.name; $('pf-hash').textContent = S.hashing; mine = null; const sha = await hashFile(f, x => { $('pf-hash').textContent = `${S.hashing} ${Math.round(x * 100)} %`; }); mine = { sha, size: f.size }; $('pf-hash').textContent = sha; whichFile(f.name); $('ton-print').value = sha; if (current && !$('tab-ton').hidden) drawTon(); });
  const whichFile = name => { $('pf-which').textContent = name ? `${S.forFile} ${name} · ${mine.sha.slice(0, 12)}…` : S.fileFirst; $('pf-save').disabled = !name; }; whichFile('');
  $('pf-copy').onclick = () => mine && copy('0x' + mine.sha);
  $('pf-save').onclick = () => { if (!mine) return; const e = $('pf-err'); e.hidden = true; try { const ref = $('pf-ref').value.trim(), chain = sel.value, kind = C.chainKind(chain); const p = C.makeProof(mine.sha, mine.size, chain || ref ? [{ chain, ref: kind === 'evm' ? ref.toLowerCase() : ref }] : []); download(`proof-${mine.sha.slice(0, 8)}.json`, C.canonical(p), 'application/json'); } catch { e.textContent = S.anchorBad; e.hidden = false; } };
  let proof = null, sum = null; const out = $('pc-out'), show = () => { if (!proof || !sum) return; if (!C.matches(proof, sum.sha, sum.size)) return verdict(out, false, S.proofNo); const at = proof.anchors.map(a => S.see[C.chainKind(a.chain)](proof.sha256, a)); verdict(out, true, S.proofOk, ...(at.length ? [S.where + ':', ...at] : [S.none])); };
  $('pc-proof').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { proof = C.readProof(await f.slice(0, 200000).text()); out.hidden = true; } catch { proof = null; return verdict(out, false, S.proofBad); } show(); };
  $('pc-file').onchange = async e => { const f = e.target.files[0]; if (!f) return; sum = { sha: await hashFile(f, () => {}), size: f.size }; show(); };
}
/* ---------- steps: one screen at a time, named in the address after # ---------- */
const views = new Map([...document.querySelectorAll('.cb-view')].map(v => [v.dataset.view, v])), FLOW = { check: 'check', file: 'file', proof: 'file', verify: 'file', formula: 'how', example: 'how', costs: 'how', networks: 'how', tested: 'how', questions: 'how' };
const allowed = v => v === 'terms' ? !!t : v === 'passport' || v === 'result' ? !!current : views.has(v), go = v => { if (location.hash === '#' + v) show(v, true); else location.hash = v; };
function stepLinks() { for (const a of document.querySelectorAll('[data-step]')) if (allowed(a.dataset.step)) a.removeAttribute('aria-disabled'); else a.setAttribute('aria-disabled', 'true'); }
function show(v, move) {
  if (!allowed(v)) { v = v === 'terms' || !t ? 'choose' : 'terms'; history.replaceState(null, '', '#' + v); }
  for (const [name, x] of views) x.classList.toggle('on', name === v); $('content').classList.toggle('later', v !== 'choose');
  for (const a of document.querySelectorAll('.cb-nav a')) if (a.dataset.flow === (FLOW[v] ?? 'build')) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
  stepLinks(); if (move) { const top = () => window.scrollTo({ top: 0, behavior: 'instant' }); top(); $('h-' + v).focus({ preventScroll: true }); requestAnimationFrame(top); }
}
function wireSteps() {
  for (const l of document.querySelectorAll('.cb-line')) l.classList.toggle('many', l.children.length > 4);
  document.addEventListener('click', e => { if (e.target.closest?.('a[aria-disabled=true]')) e.preventDefault(); });
  // an unknown name after # (for example the skip link) leaves the step as it is
  addEventListener('hashchange', () => { const v = location.hash.slice(1); if (!v) show('choose', true); else if (views.has(v)) show(v, true); });
  const first = location.hash.slice(1); show(views.has(first) ? first : 'choose', views.has(first) && first !== 'choose');
}
/* ---------- start ---------- */
(async () => {
  try { data = await (await fetch('/assets/contracts/templates.json')).json(); } catch { $('cb-loading').textContent = S.loadFail; wireSteps(); return; }
  try { ton = await (await fetch('/assets/contracts/ton.json')).json(); } catch { /* the page works without the TON part */ }
  $('cb-loading').hidden = true; cards(); tabs(); wireBuilder(); wireCheck(); wireProof(); wireSteps();
  document.documentElement.dataset.ready = '1';
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/contracts/builder/sw.js').catch(() => {});
})();
