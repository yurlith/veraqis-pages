// VERAQIS Studio — the full engine page.
//
// Four steps, each with its own address, so the back button works:
//   #files  your files        #do, #do-<group>  what to do
//   #fn-<function>  options    #result-<n>  the result
// The engine runs in a worker (engine-worker.js); files are handed over as File
// objects and read in place — never uploaded. What the page says about a file
// comes first of all from its own check (check.js in the worker), not from the
// engine's word for it. Every text is in messages.js and ops.js.
import { GROUPS, OPS } from './ops.js';
import { t, has, formatName } from './messages.js';
import { renamed } from './check.js';
import { buildZip } from './zip.js';

// ------------------------------------------------------------------ helpers
const $ = (sel, root = document) => root.querySelector(sel);
// Marks that reverse or hide letters are shown as what they are: a name must look like what it is.
const plain = (s) => String(s).replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, (c) => `[U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}]`);
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : plain(v));
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) e.append(kid instanceof Node ? kid : plain(kid));
  return e;
}
const p = (text, cls) => (text ? el('p', cls ? { class: cls } : {}, text) : null);
const button = (text, onclick, cls = 'btn ghost ex-sm', type = 'button') => el('button', { type, class: cls, onclick }, text);
const fmtBytes = (n) => {
  if (n == null || Number.isNaN(n)) return '';
  if (n < 1024) return `${n} B`;
  const u = ['KB', 'MB', 'GB', 'TB']; let i = -1; let x = n;
  do { x /= 1024; i++; } while (x >= 1024 && i < u.length - 1);
  return `${x.toFixed(x < 10 ? 2 : 1)} ${u[i]}`;
};
const secs = (ms) => (ms < 1000 ? `${Math.max(1, Math.round(ms))} ms` : `${(ms / 1000).toFixed(ms < 10000 ? 2 : 1)} s`);
const human = (k) => { const x = String(k).replace(/_/g, ' '); return x.charAt(0).toUpperCase() + x.slice(1); };
const base = (x) => String(x).split('/').pop();
const label = (k) => (has('f.' + k) ? t('f.' + k) : human(k));
const listNames = (a, n = 5) => a.slice(0, n).map((x) => `“${x}”`).join(', ') + (a.length > n ? ` … (${a.length})` : '');

function download(name, data, type = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url }); a.download = String(name || 'download').replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\\/:*?"<>|]/g, '_');
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
const say = (text) => { $('#ex-live').textContent = text; };

// ------------------------------------------------------------- the engine
class Engine {
  constructor(onState) { this.onState = onState; this.seq = 0; this.pending = new Map(); this.start(); }
  start() {
    const worker = new Worker('/studio/engine-worker.js', { type: 'module', name: 'veraqis-engine' }); this.worker = worker; const lock = `veraqis-engine-${Math.random().toString(36).slice(2)}`;
    worker.onmessage = (e) => { const m = e.data || {}; const w = this.pending.get(m.id); if (!w) return; this.pending.delete(m.id); if (m.type === 'failed') w.reject(new Error(m.message)); else w.resolve(m); };
    worker.onerror = (e) => { e.preventDefault(); const err = new Error(e.message || t('state.noScript')); this.reject(err); this.onState('failed', err.message); };
    this.onState('loading');
    this.ready = this.call({ type: 'init', lock }).then((m) => {
      this.onState('ready', m.ms);
      // The worker holds this lock while it lives. Getting it means the browser has ended the worker.
      if (navigator.locks) navigator.locks.request(lock, () => { if (this.worker === worker) { this.reject(new Error(t('run.died'))); this.start(); } }).catch(() => {});
      return m;
    }, (err) => { if (this.worker === worker) this.onState('failed', err.message); throw err; });
    this.ready.catch(() => {});
  }
  reject(err) { for (const w of this.pending.values()) w.reject(err); this.pending.clear(); }
  call(msg) { const id = ++this.seq; return new Promise((resolve, reject) => { this.pending.set(id, { resolve, reject }); this.worker.postMessage({ ...msg, id }); }); }
  stop() { const old = this.worker; this.worker = null; old.terminate(); this.reject(new Error(t('run.stopped'))); this.start(); }
}
let engine;

// ------------------------------------------------------------- your files
const pool = []; let nextId = 1; const listeners = new Set();
const poolChanged = () => { renderPool(); for (const fn of listeners) fn(); };
function uniqueName(name) {
  const taken = new Set(pool.map((x) => x.name)); if (!taken.has(name)) return name;
  const dot = name.lastIndexOf('.'); const stem = dot > 0 ? name.slice(0, dot) : name; const ext = dot > 0 ? name.slice(dot) : '';
  for (let i = 2; ; i++) { const n = `${stem} (${i})${ext}`; if (!taken.has(n)) return n; }
}
function addFile(file) { const item = { id: nextId++, kind: 'file', name: uniqueName(file.name), file, size: file.size }; pool.push(item); return item; }
// entries: [{ rel: 'Folder/sub/a.txt', file }]
function addFolderEntries(entries) {
  const groups = new Map();
  for (const { rel, file } of entries) { const parts = rel.split('/').filter(Boolean); if (parts.length < 2) { addFile(file); continue; } const top = parts.shift(); if (!groups.has(top)) groups.set(top, []); groups.get(top).push({ rel: parts.join('/'), file }); }
  for (const [name, files] of groups) pool.push({ id: nextId++, kind: 'folder', name: uniqueName(name), files, size: files.reduce((n, f) => n + f.file.size, 0) });
}
function readEntry(entry, prefix, out) {
  return new Promise((resolve) => {
    if (entry.isFile) entry.file((file) => { out.push({ rel: prefix + file.name, file }); resolve(); }, () => resolve());
    else if (entry.isDirectory) {
      const reader = entry.createReader(); const all = [];
      const next = () => reader.readEntries(async (batch) => { if (batch.length) { all.push(...batch); next(); return; } for (const child of all) await readEntry(child, prefix + entry.name + '/', out); resolve(); }, () => resolve());
      next();
    } else resolve();
  });
}
async function addDropped(dt) {
  const entries = Array.from(dt.items || []).filter((i) => i.kind === 'file').map((i) => (i.webkitGetAsEntry ? i.webkitGetAsEntry() : null)); const files = Array.from(dt.files);
  if (entries.length && entries.every(Boolean)) { for (const entry of entries) { if (entry.isDirectory) { const out = []; await readEntry(entry, '', out); addFolderEntries(out); } else await new Promise((r) => entry.file((f) => { addFile(f); r(); }, () => r())); } } else for (const f of files) addFile(f);
  poolChanged();
}
function renderPool() {
  const list = $('#ex-pool'); list.replaceChildren(...real()); if (!pool.length) list.append(el('li', { class: 'ex-pool-empty' }, t('files.empty')));
  for (const item of pool) {
    list.append(el('li', { class: 'ex-pool-item' }, el('span', { class: 'ex-pool-icon', 'aria-hidden': 'true' }, item.kind === 'folder' ? '▣' : '▤'), el('span', { class: 'ex-pool-name' }, item.name),
      el('span', { class: 'ex-pool-meta' }, item.kind === 'folder' ? t('files.folder', { n: item.files.length, size: fmtBytes(item.size) }) : fmtBytes(item.size)),
      el('button', { type: 'button', class: 'ex-x', 'aria-label': t('files.remove', { name: item.name }), onclick: () => { pool.splice(pool.indexOf(item), 1); poolChanged(); } }, '×')));
  }
  $('#ex-pool-clear').hidden = !pool.length; if (at) bar(at);
}
const picked = {}; // what the visitor chose last, so the next function starts with the same file
/** All parts of a RAR set that a file belongs to. */
function volumesOf(f) {
  const m = /^(.*?)(\.part\d+\.rar|\.rar|\.r\d\d)$/i.exec(f.name); if (!m) return [{ name: f.name, file: f.file }]; const old = !/part\d+/i.test(m[2]);
  return pool.filter((x) => { if (x.kind !== 'file') return false; if (x.id === f.id || x.name === f.name) return true; const q = /^(.*?)(\.part\d+\.rar|\.rar|\.r\d\d)$/i.exec(x.name); return q && q[1] === m[1] && !/part\d+/i.test(q[2]) === old; }).map((x) => ({ name: x.name, file: x.file }));
}
const helpers = {
  file(id) { const x = pool.find((q) => String(q.id) === String(id) && q.kind === 'file'); if (!x) throw new Error(t('err.file')); return { id: x.id, name: x.name, file: x.file, size: x.size }; },
  optFile(id) { return id ? helpers.file(id) : null; },
  named(name) { const x = pool.find((q) => q.kind === 'file' && q.name === name); return x ? helpers.file(x.id) : null; },
  folder(id) { const x = pool.find((q) => String(q.id) === String(id) && q.kind === 'folder'); if (!x) throw new Error(t('err.folder')); return { name: x.name, files: x.files }; },
  everything: () => pool.flatMap((x) => (x.kind === 'file' ? [{ name: x.name, file: x.file }] : x.files.map((y) => ({ name: x.name + '/' + y.rel, file: y.file })))),
  experimental: () => $('#ex-experimental').checked,
  rarJob: (f, mode, password, selected) => ({ engine: 'rar', mode, archive: f.name, password, selected, inputs: volumesOf(f), name: f.name, zipName: base(f.name).replace(/\.rar$/i, '') + '-unpacked.zip', f }),
};

// ------------------------------------------------------------------- steps
const results = []; let at = null;
const parse = () => { const h = decodeURIComponent(location.hash.slice(1)); let m; if ((m = /^fn-(\w+)$/.exec(h)) && OPS.some((o) => o.id === m[1])) return { step: 'fn', id: m[1] }; if ((m = /^(?:do|group)-(\w+)$/.exec(h)) && GROUPS.includes(m[1])) return { step: 'do', id: m[1] }; if ((m = /^result-(\d+)$/.exec(h))) return { step: 'result', id: Number(m[1]) }; return { step: h === 'do' ? 'do' : 'files', id: null }; };
const go = (hash) => { if (location.hash === '#' + hash) route(true); else location.hash = hash; };
const opOf = (id) => OPS.find((o) => o.id === id);
function route(move) {
  at = parse(); for (const s of document.querySelectorAll('[data-step]')) s.hidden = s.dataset.step !== at.step; document.body.dataset.exStep = at.step;
  if (at.step === 'do') renderDo(at.id); if (at.step === 'fn') renderFn(opOf(at.id)); if (at.step === 'result') renderResult(at.id); bar(at);
  if (move) { const h = $(`[data-step="${at.step}"] h2`); $('#tool').scrollIntoView({ block: 'start' }); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
}
function bar(where) {
  const steps = ['files', 'do', 'fn', 'result']; const i = steps.indexOf(where.step); const back = $('#ex-back'); const next = $('#ex-next'); $('#ex-count').textContent = t('step.count', { i: i + 1 }); const last = results.filter(Boolean).slice(-1)[0];
  const op = where.step === 'fn' ? where.id : where.step === 'result' && results[where.id] ? results[where.id].op.id : null; const group = where.step === 'do' ? where.id : op ? opOf(op).group : null;
  const to = { files: 'files', do: group && where.step !== 'do' ? `do-${group}` : 'do', fn: op ? `fn-${op}` : null, result: last ? `result-${last.n}` : null };
  $('#ex-steps').replaceChildren(...real(...steps.map((s, k) => el('li', { 'aria-current': k === i ? 'step' : null, class: k < i ? 'ex-past' : '' }, k !== i && to[s] && (k < i || s === 'result') ? el('a', { href: '#' + to[s] }, t('step.' + s)) : el('span', {}, t('step.' + s))))));
  back.hidden = i === 0; back.onclick = () => go(where.step === 'result' ? to.fn || 'do' : where.step === 'fn' ? to.do : where.id ? 'do' : 'files');
  next.hidden = where.step === 'do'; next.disabled = false; next.type = 'button'; next.onclick = null;
  if (where.step === 'files') { next.disabled = !pool.length; next.textContent = t(pool.length ? 'step.next.do' : 'step.next.addFirst'); next.onclick = () => go('do'); } else if (where.step === 'fn') { next.textContent = t('step.next.run'); next.onclick = () => $('#ex-fn form').requestSubmit(); } else if (where.step === 'result') { next.textContent = t('step.next.again'); next.onclick = () => go('do'); }
}
const card = (title, desc, href, extra = null, tag = null) => el('a', { class: 'ex-card' + (extra ? ' ' + extra : ''), href }, el('strong', {}, title, tag ? el('span', { class: 'tag ex-exp' }, tag) : null), el('span', {}, desc));
function renderDo(group) {
  const box = $('#ex-do'); const first = pool.find((x) => x.kind === 'file'); const list = el('div', { class: 'ex-cards' }); box.replaceChildren(...real(el('h2', {}, group ? t('group.' + group) : t('do.title')), group ? p(t(`group.${group}.desc`), 'ex-lead') : null, list));
  if (!group) { if (first) { const cur = helpersFile(); const q = card(t('do.quick'), t('do.quick.desc', { name: `“${cur.name}”` }), '#fn-analyze', 'ex-quick'); q.addEventListener('click', (e) => { e.preventDefault(); quickCheck(cur); }); list.append(q); } for (const g of GROUPS) list.append(card(t('group.' + g), t(`group.${g}.desc`), '#do-' + g)); $('#ex-toggles').hidden = true; return; }
  const all = OPS.filter((o) => o.group === group); for (const o of all) if ((!o.experimental || $('#ex-experimental').checked) && (!o.advanced || $('#ex-advanced').checked)) list.append(card(t('op.' + o.id), t(`op.${o.id}.desc`), '#fn-' + o.id, null, o.experimental ? t('do.exp') : null));
  const exp = all.some((o) => o.experimental); const adv = all.some((o) => o.advanced); $('#ex-toggles').hidden = !exp && !adv; $('#ex-experimental').closest('label').hidden = !exp; $('#ex-advanced').closest('label').hidden = !adv;
}
const helpersFile = () => { const x = pool.find((q) => String(q.id) === picked.file) || pool.find((q) => q.kind === 'file'); return x && helpers.file(x.id); };
function quickCheck(f) { const op = opOf('analyze'); const v = { file: String(f.id), recursive: false, strict: false, hash: 'sha256' }; execute(op, op.build(v, helpers), v); }

// ------------------------------------------------------------------- forms
function control(op, f) {
  const id = `ex-${op.id}-${f.key}`; const text = has(`op.${op.id}.${f.key}`) ? t(`op.${op.id}.${f.key}`) : t('fld.' + f.key); let input;
  if (f.type === 'file' || f.type === 'folder') {
    input = el('select', { id, name: f.key });
    const fill = () => {
      const prev = input.value; const items = pool.filter((x) => x.kind === f.type && (!f.only || f.only.test(x.name))); input.replaceChildren(...real());
      if (f.optional || !items.length) input.append(el('option', { value: '' }, f.optional ? t('fn.none') : t(f.type === 'folder' ? 'fn.noFolder' : 'fn.noFile'))); for (const x of items) input.append(el('option', { value: String(x.id) }, x.name));
      const want = [prev, !f.optional && !f.prefer && picked[f.type]].find((x) => x && items.some((y) => String(y.id) === x)); if (want) input.value = want; else if (!f.optional) { const hit = f.prefer && (items.find((x) => f.prefer.test(x.name) && String(x.id) === picked.file) || items.find((x) => f.prefer.test(x.name))); if (hit) input.value = String(hit.id); else if (items.length && f.prefer && f.key !== 'file') input.value = ''; } else input.value = '';
    };
    fill(); listeners.add(fill); input.addEventListener('change', () => { if (f.key === 'file' || f.type === 'folder') picked[f.type] = input.value; });
    return el('div', { class: 'ex-field' }, el('label', { for: id }, text), el('div', { class: 'ex-pick' }, input, button(t(f.type === 'folder' ? 'fn.addFolder' : 'fn.add'), () => $(f.type === 'folder' ? '#ex-add-folder' : '#ex-add-files').click())));
  }
  if (f.type === 'check') return el('p', { class: 'ex-field ex-check' }, el('label', {}, el('input', { type: 'checkbox', id, name: f.key, checked: !!f.value }), ' ', text));
  if (f.type === 'select') input = el('select', { id, name: f.key }, f.options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o === '' ? t(op.id === 'recover' ? 'opt.auto' : 'opt.detect') : t('opt.' + o)]; return el('option', { value: v }, l); }));
  else if (f.type === 'area') { input = el('textarea', { id, name: f.key, rows: '6', spellcheck: 'false' }); input.value = f.value; } else input = el('input', { type: f.type, id, name: f.key, value: f.value, min: f.min, max: f.max, step: f.step, autocomplete: f.type === 'password' ? 'new-password' : 'off', spellcheck: 'false' });
  return el('p', { class: 'ex-field' }, el('label', { for: id }, text), input);
}
const readValues = (op, form) => Object.fromEntries(op.fields.map((f) => { const i = form.elements[f.key]; return [f.key, f.type === 'check' ? i.checked : i.value]; }));
const WARN = 250e6; const SLOW = 1e9; const MAX = 1.9e9;
function renderFn(op) {
  listeners.clear(); const box = $('#ex-fn'); const msg = el('div', { class: 'ex-msg', 'aria-live': 'polite' }); const form = el('form', { class: 'ex-form' }, op.fields.map((f) => control(op, f)), msg, el('p', { class: 'ex-buttons ex-run' }, el('button', { type: 'submit', class: 'btn primary' }, t('step.next.run'))));
  let sure = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); msg.replaceChildren(...real()); const v = readValues(op, form); let job; try { job = await op.build(v, helpers); } catch (err) { msg.append(el('div', { class: 'callout warn' }, err.message)); return; }
    const size = (job.inputs || []).reduce((n, x) => n + x.file.size, 0); if ((op.heavy || job.writable) && size > MAX) { msg.append(el('div', { class: 'callout warn' }, t('size.max', { size: fmtBytes(size), max: '1.9 GB' }))); return; }
    if (!sure && size > (op.heavy || job.writable ? WARN : SLOW)) { msg.append(el('div', { class: 'callout warn' }, p(t('size.big', { size: fmtBytes(size) })), button(t('size.anyway'), () => { sure = true; form.requestSubmit(); }, 'btn primary ex-sm'))); return; }
    if (busy) { msg.append(el('div', { class: 'callout info' }, t('run.busy'), ' ', el('a', { href: `#result-${busy.n}` }, t('run.show')))); return; }
    const f = v.file && pool.find((x) => String(x.id) === v.file); if (f) picked.file = v.file; for (const i of form.querySelectorAll('input[type=password]')) i.value = ''; execute(op, job, v);
  });
  box.replaceChildren(...real(el('h2', {}, t('op.' + op.id)), p(t(`op.${op.id}.desc`), 'ex-lead'), form)); if (op.custom === 'keygen') keygen(form); if (op.custom === 'history') clearButton(form); if (op.id === 'rar') box.append(p(t('rar.about'), 'note'));
}
function keygen(form) {
  const box = el('div', { class: 'ex-keygen' }); const make = button(t('key.make'), async () => {
    try {
      const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']); const seed = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey)).slice(-32); const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)); const stamp = new Date().toISOString().slice(0, 10);
      const a = addFile(new File([seed], `signing-${stamp}.ed25519`)); const b = addFile(new File([pub], `signing-${stamp}.ed25519.pub`)); poolChanged(); form.elements.key.value = String(a.id);
      box.replaceChildren(...real(el('div', { class: 'callout ok' }, el('strong', {}, t('key.made')), ' ', t('key.keep'), ' ', button(t('key.priv'), () => download(a.name, seed)), ' ', button(t('key.pub'), () => download(b.name, pub)))));
    } catch { box.replaceChildren(...real(el('div', { class: 'callout warn' }, t('key.old')))); }
  }); form.querySelector('.ex-msg').before(el('p', { class: 'note' }, t('key.none'), ' ', make), box);
}
function clearButton(form) {
  let armed = false; const b = button(t('his.clear'), async () => { if (!armed) { armed = true; b.textContent = t('his.sure'); setTimeout(() => { armed = false; b.textContent = t('his.clear'); }, 4000); return; } armed = false; b.textContent = t('his.clear'); if (busy) return; await engine.call({ type: 'run', request: { op: 'history_clear' }, inputs: [] }); form.querySelector('.ex-msg').replaceChildren(...real(el('div', { class: 'callout ok' }, t('his.cleared')))); }); form.querySelector('.ex-run').append(b);
}

// ----------------------------------------------------------------- running
let busy = null;
async function execute(op, job, values) {
  if (busy) { go(`result-${busy.n}`); return; }
  const rec = { n: results.length, op, job, node: el('div', { class: 'ex-result-body' }), started: performance.now() }; results.push(rec); for (let i = 0; i < results.length - 8; i++) results[i] = null; busy = rec; document.body.classList.add('ex-busy'); $('#studio-busy').hidden = false; const timer = el('span', {}, '0 s'); const tick = setInterval(() => { timer.textContent = secs(performance.now() - rec.started); }, 250);
  rec.node.append(el('div', { class: 'ex-running', role: 'status' }, el('span', { class: 'ex-spin', 'aria-hidden': 'true' }), t('run.working'), ' ', timer, ' ', button(t('run.stop'), () => engine.stop()))); go(`result-${rec.n}`);
  try {
    await engine.ready; const c = { op, job, values, rec, name: job.name || '' }; const look = op.look && job.kind !== 'take' && job.inputs[0];
    if (look) c.chk = (await engine.call({ type: 'check', name: look.name, file: look.file, volumes: /\.r(ar|\d\d)$/i.test(look.name) ? volumesOf(helpers.named(look.name) || look) : null, deep: ['analyze', 'score'].includes(op.id) })).check;
    if (op.view === 'report') { const a = await engine.call({ type: 'run', request: { op: 'analyze', path: job.request.path }, inputs: job.inputs }); c.analysis = a.envelope.response; }
    const refuse = op.view === 'contents' && job.content === 'pdf' && c.chk && (c.chk.locked || c.chk.verdict === 'locked');
    c.res = refuse ? { envelope: null, files: [], ms: 0, refused: true } : await engine.call({ type: 'run', engine: job.engine, kind: job.kind, request: job.request, inputs: job.inputs || [], writable: !!job.writable, mode: job.mode, archive: job.archive, password: job.password, selected: job.selected });
    c.r = (c.res.envelope && c.res.envelope.response) || {}; if (!c.chk && c.res.check) c.chk = c.res.check; rec.last = c; const nodes = isError(c.r) && !SOFT.has(op.view) ? failure(c) : VIEWS[op.view](c); rec.node.replaceChildren(...real(...[nodes].flat(Infinity).filter((x) => x), foot(c))); say(t('run.done'));
  } catch (err) { rec.node.replaceChildren(...real(banner('warn', t('run.failed'), err.message))); say(err.message); } finally { clearInterval(tick); busy = null; document.body.classList.remove('ex-busy'); $('#studio-busy').hidden = true; }
}
const SOFT = new Set(['analyze', 'report', 'repair', 'contents', 'safety', 'hub', 'plan', 'inspect']); // these say more than the engine's error
function renderResult(n) {
  const box = $('#ex-result'); const rec = results[n]; if (!rec) { box.replaceChildren(...real(el('h2', {}, t('step.result')), p(t('gone')), el('p', {}, el('a', { class: 'btn primary', href: '#files' }, t('gone.start'))))); return; }
  box.replaceChildren(...real(el('h2', {}, t('op.' + rec.op.id)), ...(rec.job.name ? [p(rec.job.name, 'ex-of')] : []), rec.node));
}

// ----------------------------------------------------------- result pieces
const ICON = { ok: '✓', info: 'i', warn: '!', bad: '✕' };
/** Leaves out what is not there: replaceChildren would print the word “null”. */
function real(...kids) { return kids.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false); }
const banner = (level, title, ...subs) => el('div', { class: `ex-verdict ex-v-${level}` }, el('span', { class: 'ex-v-icon', 'aria-hidden': 'true' }, ICON[level]), el('div', {}, el('strong', {}, title), subs.flat(Infinity).filter(Boolean).map((x) => el('p', {}, x))));
const isError = (r) => !r || r.result === 'error' || (!!r.error && typeof r.error === 'object');
const failure = (c, ...more) => [banner('bad', t('run.failed'), c.r.message || (c.r.error && (c.r.error.message || c.r.error.kind)) || '?', ...more), c.op.look && c.chk ? checkBlock(c.chk, c.name, true) : null];
const bullets = (items) => (items.length ? el('ul', { class: 'ex-list' }, items.map((x) => el('li', {}, x))) : null);
const heading = (text) => el('h3', {}, text);
function table(cols, rows, extra) {
  const shown = rows.slice(0, 300); return el('div', { class: 'ex-table' }, el('div', { class: 'table-scroll' }, el('table', {}, el('thead', {}, el('tr', {}, cols.map((x) => el('th', { scope: 'col' }, x)), extra ? el('th', { scope: 'col' }, '') : null)), el('tbody', {}, shown.map((r, i) => el('tr', {}, r.map((x) => el('td', {}, x)), extra ? el('td', {}, extra(i)) : null))))), rows.length > shown.length ? p(t('r.first', { n: shown.length, all: rows.length }), 'note') : null);
}
const chip = (state, text) => el('span', { class: `ex-chip ex-c-${state}` }, text);
function filesBlock(files, zipName, title) {
  if (!files || !files.length) return null; const items = files.map((f) => ({ name: f.name || f.path, bytes: f.bytes instanceof Uint8Array || f.bytes instanceof Blob ? f.bytes : new Uint8Array(f.bytes), note: f.note })); const size = (x) => (x.bytes instanceof Blob ? x.bytes.size : x.bytes.length); const total = items.reduce((n, f) => n + size(f), 0); const err = el('p', { class: 'note' }); const list = el('ul', {}, items.slice(0, 200).map((f) => el('li', {}, el('span', { class: 'mono' }, f.name), ' ', el('span', { class: 'note' }, [fmtBytes(size(f)), f.note].filter(Boolean).join(' · ')), ' ', button(t('r.download'), () => download(base(f.name), f.bytes)))));
  const zip = items.filter((x) => !(x.bytes instanceof Blob)); const all = items.length > 1 && zip.length ? el('p', {}, button(t('r.all'), () => { try { download(zipName || 'veraqis-results.zip', buildZip(zip)); } catch (x) { err.textContent = x.message; } }, 'btn primary ex-sm'), err) : null;
  return el('div', { class: 'ex-files' }, heading(title || t('r.files', { n: items.length, size: fmtBytes(total) })), all, items.length > 8 ? el('details', { class: 'ex-more' }, el('summary', {}, t('r.items', { n: items.length })), list) : list);
}
const scalar = (k, v) => (typeof v === 'boolean' ? t(v ? 'r.yes' : 'r.no') : typeof v === 'number' && /(bytes|size)$/.test(k) && v > 1023 ? `${fmtBytes(v)} (${v.toLocaleString('en')} bytes)` : k === 'created_unix' || k === 'date_unix' ? new Date(v * 1000).toLocaleString() : String(v));
const HIDE = new Set(['result', 'listing', 'schema_version', 'operation_id', 'content', 'analysis_duration_ms', 'output_dir', 'output_directory', 'report_files', 'tier', 'license_tier']);
/** Every value of an answer, whatever its shape: simple values as rows, lists of records as tables, at any depth. */
function everything(r) {
  const rows = []; const tables = []; const walk = (path, o, depth) => {
    for (const [k, v] of Object.entries(o || {})) {
      if (HIDE.has(k) || v == null || v === '' || depth > 7) continue; const name = path ? `${path} · ${label(k)}` : label(k);
      if (Array.isArray(v)) { if (!v.length) continue; if (v.every((x) => x === null || typeof x !== 'object')) rows.push([name, v.slice(0, 30).join(', ') + (v.length > 30 ? ` … (${v.length})` : '')]); else { const cols = []; for (const x of v.slice(0, 50)) for (const [q, y] of Object.entries(x || {})) if (!cols.includes(q) && (y === null || typeof y !== 'object' || Array.isArray(y)) && cols.length < 12) cols.push(q); if (cols.length) tables.push([`${name} (${v.length})`, cols, v]); v.slice(0, 50).forEach((x, i) => { for (const [q, y] of Object.entries(x || {})) if (y && typeof y === 'object' && !(Array.isArray(y) && cols.includes(q) && y.every((z) => typeof z !== 'object'))) walk(`${name} ${i + 1}`, { [q]: y }, depth + 1); }); } } else if (typeof v === 'object') walk(name, v, depth + 1); else rows.push([name, scalar(k, v)]);
    }
  }; walk('', r, 0);
  return [rows.length ? el('div', { class: 'table-scroll' }, el('table', { class: 'ex-facts' }, el('tbody', {}, rows.slice(0, 400).map(([k, v]) => el('tr', {}, el('th', { scope: 'row' }, k), el('td', {}, v)))))) : null, tables.slice(0, 60).map(([name, cols, v]) => [el('h4', {}, name), table(cols.map(label), v.map((x) => cols.map((q) => { const y = x && x[q]; return y == null ? '' : Array.isArray(y) ? y.map((z) => (typeof z === 'object' ? JSON.stringify(z) : z)).join(', ') : scalar(q, y); })))])];
}
function foot(c) {
  const raw = c.res.envelope; if (!raw) return p(t('run.took', { time: secs(performance.now() - c.rec.started) }), 'note'); const json = JSON.stringify(raw, null, 2);
  return el('div', { class: 'ex-foot' }, c.op.view === 'plain' ? null : el('details', { class: 'ex-raw' }, el('summary', {}, t('r.engine')), c.op.view === 'repair' && c.res.compare ? p(t('r.engineNote'), 'note') : null, everything(c.r)), el('details', { class: 'ex-raw ex-json' }, el('summary', {}, t('r.json')), el('pre', {}, json.length > 400000 ? json.slice(0, 400000) + '\n…' : json), button(t('r.jsonSave'), () => download('veraqis-response.json', json, 'application/json'))), p(t('run.took', { time: secs(performance.now() - c.rec.started) }), 'note'));
}
// What the engine tried and gave up again is its own business; what it did and found out is shown.
const warnings = (r) => { const x = (r.warnings || []).filter((w) => !/^rolled back |abstaining \(/.test(w)).map((w) => (/^[a-z]+ /.test(w) ? w[0].toUpperCase() + w.slice(1) : w)); return x.length ? [heading(t('r.warnings')), bullets(x)] : null; };

// ----------------------------------------------- the page's check, in words
const STREAM = new Set(['gzip', 'bzip2', 'xz']);
/** level and words for a check report, with the engine's opinion only where it can make things worse. */
function verdict(k, engineBad) {
  if (k.empty) return ['bad', t('v.empty')]; const c = k.counts || {}; const n = k.notes.map((x) => x.id); const f = formatName(k.format);
  if (k.verdict === 'damaged') return ['bad', t('v.damaged'), c.files > 1 ? t('v.count', c) : null]; const doubt = engineBad && ['confirmed', 'clean'].includes(k.verdict) ? t('v.engineDoubts') : null; if (engineBad && !doubt) return ['bad', t('v.engineOnly')];
  if (k.extra && k.verdict === 'confirmed') return [k.extra.program && !k.extra.behind ? 'info' : 'warn', t('v.foreign', { files: c.files }), doubt, t(k.extra.program ? 'v.foreign.program' : 'v.foreign.note', { front: k.extra.front, behind: k.extra.behind })];
  if (k.verdict === 'confirmed') return ['ok', STREAM.has(k.format) ? t('v.confirmed.stream') : t('v.confirmed', { files: c.files }), k.format === 'zip' ? t('v.confirmed.note') : null, doubt]; if (k.verdict === 'clean') { const s = n.find((x) => x.startsWith('sums.')); return ['info', t('v.clean', { format: f }), s ? t(s) : null, doubt]; }
  if (k.verdict === 'locked') return ['warn', t('v.locked'), t('v.locked.note')]; if (k.verdict === 'partial') return ['warn', t('v.partial', { ok: c.ok, open: c.open })];
  const why = n.includes('big') ? t('v.unchecked.big') : n.includes('format.lost') ? t('v.unchecked.lost', { format: k.notes.find((x) => x.id === 'format.lost').v.by }) : n.includes('format.text') ? t('v.unchecked.text') : n.includes('format.notRead') ? t('v.unchecked.kind', { format: f }) : k.format ? t('v.unchecked.method') : t('v.unchecked.unknown'); return ['info', t('v.unchecked', { why })];
}
const stateRow = (f) => [f.name || '—', f.size == null ? '' : fmtBytes(f.size), chip(f.state, t('st.' + f.state)), f.why ? t(f.why.id, f.why.v) : ''];
function problemsOf(k) { const files = k.files.filter((f) => !f.dir); const f = files.length === 1 && !files[0].name ? files[0] : null; return [...k.problems.map((x) => t(x.id, x.v)), ...(f && f.why && f.state !== 'open' ? [human(t(f.why.id, f.why.v)) + '.'] : [])]; }
function checkBlock(k, name, quiet, engineBad) {
  const [level, title, ...subs] = verdict(k, engineBad); const files = k.files.filter((f) => !f.dir); const hurt = files.filter((f) => !['ok', 'open'].includes(f.state)); const single = files.length === 1 && !files[0].name;
  const notes = k.notes.filter((x) => !['big', 'pdf.sloppy'].includes(x.id) && !x.id.startsWith('format.') && !(k.verdict === 'clean' && x.id.startsWith('sums.')) || x.id === 'format.other').map((x) => t(x.id, x.v)).filter(Boolean);
  const problems = problemsOf(k);
  const list = files.length && !single ? [heading(t('r.inside')), files.length > 12 && !hurt.length ? el('details', { class: 'ex-more' }, el('summary', {}, t('r.items', { n: files.length })), table([t('col.name'), t('col.size'), t('col.state'), t('col.why')], files.map(stateRow))) : table([t('col.name'), t('col.size'), t('col.state'), t('col.why')], files.map(stateRow))] : null;
  return [banner(level, title, subs), problems.length ? [heading(t('v.problems')), bullets(problems), k.more ? p(t('v.more', { n: k.more }), 'note') : null] : null, quiet ? null : list, notes.length && !quiet ? [heading(t('v.notes')), bullets([...new Set(notes)])] : null];
}
const NEXT = { zip: ['recover', 'recover_semantic'], tar: ['recover', 'recover_semantic'], gzip: ['recover', 'recover_semantic'], bzip2: ['recover', 'recover_salvage'], xz: ['recover', 'recover_salvage'], '7z': ['recover', 'recover_semantic'], rar: ['recover', 'rar'], sqlite: ['recover', 'recover_semantic'], pdf: ['recover', 'recover_semantic'], iso9660: ['recover', 'recover_semantic'], zstd: ['recover_semantic'], lz4: ['recover_semantic'] };
const OFFICE = /\.(docx|xlsx|pptx|docm|xlsm|pptm)$/i;
function suggest(k, name) { if (k.verdict !== 'damaged' || k.empty) return ['confirmed', 'clean'].includes(k.verdict) ? ['protect_shield'] : []; const x = [...(NEXT[k.format] || [])]; if (OFFICE.test(name)) x.splice(1, 0, 'recover_semantic'); if (helpers.named(name + '.phxs')) x.unshift('recover_shield'); return [...new Set(x)]; }
const nextCards = (ids) => (ids.length ? [heading(t('r.next')), el('div', { class: 'ex-cards' }, ids.map((id) => card(t('op.' + id), t(`op.${id}.desc`), '#fn-' + id)))] : null);

// ------------------------------------------------------------------- views
// The engine tells “damaged” from “not checked” (an encrypted file, a kind it does not know): only the first is a finding.
const engineSaysBad = (r) => !isError(r) && (r.verdict ? r.verdict === 'damaged' : r.clean === false || r.has_issues === true || (r.corruptions || []).length > 0);
const engineScore = (c) => { const r = c.r.result === 'container_tree' ? (c.r.tree && c.r.tree.root && c.r.tree.root.analysis) || {} : c.r; return !isError(c.r) && r.health && r.archive_format !== 'raw' && (r.clean === false || ['confirmed', 'clean'].includes(c.chk.verdict)) ? r.health.overall : null; };
/** Archives inside the archive, from the engine's tree, with their problems. */
function nested(tree, path = '', out = []) { if (!tree) return out; const a = tree.root && tree.root.analysis; const name = (tree.root && (tree.root.path_in_tree || tree.root.path || tree.root.name)) || ''; if (path) out.push([name || path, a ? (a.corruptions || []).map((x) => x.description || (x.chain && x.chain.primary && x.chain.primary.field_description) || x.category) : []]); (tree.children || []).forEach((x, i) => nested(x, `${path || ''}${path ? ' › ' : ''}#${i + 1}`, out)); return out; }
const repairedName = (name, level) => renamed(base(name), level === 'damaged' ? '-DAMAGED' : '.repaired');

/** Files the engine took out one by one: what is known about each, and the files themselves. */
const LOSS = ['damaged', 'shortened', 'missing'];
function taken(c, items, files, ...more) {
  const lost = items.filter((x) => LOSS.includes(x.state)); const ok = items.filter((x) => !LOSS.includes(x.state) && x.state !== 'not_tested'); const parts = lost.filter((x) => x.state !== 'missing').length; const proven = ok.every((x) => x.state === 'verified'); const all = items.length;
  const head = !ok.length ? banner('bad', t('tk.head.none'), more, parts ? t('tk.parts', { n: parts }) : null) : lost.length ? banner('warn', t('tk.head.some', { ok: ok.length, all, lost: lost.length }), more, parts ? t('tk.parts', { n: parts }) : null) : banner(proven && ok.length === all && c.r.outcome === 'whole' ? 'ok' : 'warn', proven && ok.length === all && c.r.outcome === 'whole' ? t('tk.head.whole', { n: all }) : t('tk.head.open', { ok: ok.length }), more);
  const sorted = [...lost, ...items.filter((x) => !lost.includes(x))]; const mark = (x) => chip(LOSS.includes(x.state) ? 'bad' : ['verified'].includes(x.state) ? 'ok' : 'open', t('tk.' + x.state));
  return [head, filesBlock(files, base(c.name) + '-contents.zip'), sorted.length ? [heading(t('tk.what')), table([t('col.name'), t('col.state'), t('col.why')], sorted.map((x) => [x.name, mark(x), x.detail || '']))] : null];
}
const listed = (rows, id) => (rows.length ? t(id, { names: listNames(rows.map((x) => x.name || '?')), n: rows.length }) : null);

/** Tables that are in the database but of which the engine returned nothing it could name: found by the page's own reader. */
function unread(c) {
  const f = c.res.files.find((x) => /(^|\/)tables\.json$/.test(x.path)); let got = []; try { got = JSON.parse(new TextDecoder().decode(f.bytes)); } catch { /* no list */ } const has = new Map(got.map((x) => [x.name, (x.verified_rows || 0) + (x.wal_recovered_rows || 0) + ((x.rows || []).length)]));
  return (c.chk.tableList || []).filter((x) => !x.virtual && (!has.has(x.name) || (x.noRowid && !has.get(x.name)))).map((x) => x.name);
}

const VIEWS = {
  analyze(c) {
    const deep = c.r.result === 'container_tree' ? nested(c.r.tree) : []; const inner = c.chk.inner || []; const known = new Set(inner.map((x) => base(x.name))); const hurt = [...inner.filter((x) => x.verdict === 'damaged').map((x) => [x.name, [...x.problems.map((y) => t(y.id, y.v)), x.hurt.filter(Boolean).length ? `${t('st.bad')}: ${listNames(x.hurt.filter(Boolean))}` : null].filter(Boolean)]), ...deep.filter((x) => x[1].length && !known.has(base(x[0])))]; const own = c.r.result === 'container_tree' ? ((c.r.tree && c.r.tree.root && c.r.tree.root.analysis && c.r.tree.root.analysis.corruptions) || []).length > 0 : engineSaysBad(c.r); const n = engineScore(c); const bad = own && !['damaged'].includes(c.chk.verdict); const hash = c.r.integrity && c.r.integrity.actual_hash; const block = checkBlock(c.chk, c.name, c.op.id === 'score', bad);
    if (hurt.length && c.chk.verdict !== 'damaged') block[0] = banner('bad', t('v.inner', { n: hurt.length, names: listNames(hurt.map((x) => x[0])) }), c.chk.verdict === 'confirmed' ? t('v.inner.note') : null);
    return [block, hurt.length ? [heading(t('v.nested')), table([t('col.name'), t('v.problems')], hurt.map(([a, b]) => [a, b.join(' ') || t('v.damaged')]))] : inner.length ? p(t('v.inner.ok', { n: inner.filter((x) => ['confirmed', 'clean'].includes(x.verdict)).length, all: inner.length }), 'note') : null, bad ? bullets((c.r.corruptions || []).map((x) => x.description)) : null, bad && ['confirmed', 'clean'].includes(c.chk.verdict) ? null : p(n === null || (hurt.length && !own) ? t('v.noScore') : t('v.score', { n }), 'note'), hash ? el('p', { class: 'note ex-hash' }, t('v.hash', { hash: c.r.integrity.hash_type }), ': ', el('code', {}, hash)) : null, nextCards(suggest(c.chk, c.name))];
  },
  verify(c) {
    const l = c.job.list; const sum = c.r.actual_hash; const show = el('p', { class: 'ex-hash' }, c.r.hash_type, ': ', el('code', {}, sum)); if (!l) return [banner('info', t('verify.only')), show]; if (!l.sum) return [banner('warn', t(l.missing ? 'verify.missing' : 'verify.unknown', { list: l.name, name: c.name })), show];
    const ok = l.sum === sum && c.r.matches !== false; return [banner(ok ? 'ok' : 'bad', t(ok ? 'verify.match' : 'verify.differ', { list: l.name })), show, ok ? null : el('p', { class: 'ex-hash' }, t('f.expected_hash'), ': ', el('code', {}, l.sum))];
  },
  report(c) {
    const f = c.op.format(c.values); const text = compose(f, c); const name = `${base(c.name)}.report.${f === 'console' ? 'txt' : f}`; const type = { html: 'text/html', json: 'application/json' }[f] || 'text/plain'; const [level, title, ...subs] = verdict(c.chk, engineSaysBad(c.analysis) && c.chk.verdict !== 'damaged');
    return [banner(level, title, subs), el('p', {}, button(t('r.download') + ': ' + name, () => download(name, text, type), 'btn primary ex-sm')), c.op.save ? null : el('pre', { class: 'ex-pre' }, text)];
  },
  safety(c) {
    const e = isError(c.r) ? { status: 'error', risks: [] } : c.r; const traps = c.chk.traps.map((x) => t(x.id, x.v)); const risks = (e.risks || []).filter((x) => x.blocked).map((x) => [x.message, x.entry_name && `“${x.entry_name}”`].filter(Boolean).join(': ')); const known = ['zip', 'tar'].includes(c.chk.format); const care = c.chk.traps.every((x) => ['trap.case', 'trap.twin'].includes(x.id));
    const [level, title] = !known ? ['info', t('safe.kind')] : e.status === 'blocked' || (traps.length && !care) ? ['bad', t('safe.no')] : traps.length ? ['warn', t('safe.care')] : e.status === 'error' || e.status === 'unsupported' ? ['warn', t('safe.unreadable')] : e.status === 'encrypted' ? ['warn', t('v.locked')] : ['ok', t('safe.yes')];
    return [banner(level, title, known && e.entry_count ? t('safe.facts', { n: e.entry_count, size: fmtBytes(e.estimated_unpacked_size) }) : null), bullets([...new Set([...risks, ...traps])]), p(t('safe.note'), 'note'), known && level !== 'bad' ? nextCards(['safe_extract']) : null];
  },
  hub(c) {
    const map = (id) => (id === 'automatic_structural_repair' ? 'recover' : id.startsWith('semantic_') ? 'recover_semantic' : id.startsWith('salvage_') ? 'recover_salvage' : id.startsWith('reconcile_') ? 'recover_reconcile' : id === 'shield_restore' ? 'recover_shield' : id === 'safe_archive_extract' ? 'safe_extract' : 'recover_xcr'); const caps = isError(c.r) ? [] : c.r.available_capabilities || []; const best = caps.find((x) => x.id === c.r.recommended_capability); const rows = new Map(); const own = suggest(c.chk, c.name).filter((x) => x !== 'protect_shield');
    if (own.includes('recover_shield')) rows.set('recover_shield', { ok: true, why: t('hub.shield'), best: true }); const locked = c.chk.verdict === 'locked' && c.chk.format === 'pdf'; const lost = !caps.some((x) => x.available && !x.experimental && !/^xcr/.test(x.id)) && own.length > 0 && !locked;
    if (!lost) for (const x of caps) { const id = map(x.id); if (id === 'recover_xcr' && !helpers.experimental()) continue; const q = rows.get(id); if (!q || (!q.ok && x.available)) rows.set(id, { ok: x.available, why: x.available ? x.limitation : t('hub.off', { why: x.reason_unavailable || '' }), best: x === best && c.chk.format !== 'zip' && !rows.has('recover_shield') }); }
    for (const id of own) if (!rows.has(id) || (!rows.get(id).ok && !locked && lost)) rows.set(id, { ok: true });
    if (c.chk.format === 'zip' && c.chk.verdict === 'damaged' && !rows.has('recover_shield')) rows.set('recover_semantic', { ok: true, best: true });
    const [level, title, ...subs] = verdict(c.chk); return [banner(level, title, subs, lost ? t('hub.head') : null, ['confirmed', 'clean'].includes(c.chk.verdict) ? t('hub.fine') : null, (c.r.warnings || []).filter((x) => /encrypt/i.test(x))), rows.size ? [heading(t('hub.title')), el('div', { class: 'ex-cards' }, [...rows].sort((a, b) => (b[1].ok - a[1].ok) || (!!b[1].best - !!a[1].best)).map(([id, x]) => (x.ok ? card(t('op.' + id), [t(`op.${id}.desc`), x.why].filter(Boolean).join(' '), '#fn-' + id, null, x.best ? t('hub.best') : null) : el('div', { class: 'ex-card ex-off' }, el('strong', {}, t('op.' + id)), el('span', {}, x.why)))))] : p(t('hub.none'))];
  },
  plan(c) {
    const s = isError(c.r) ? [] : c.r.steps || []; const crc = s.some((x) => /CrcAnnotate/i.test(x.technique)); const seen = c.chk && ['zip', 'tar', 'gzip', 'sqlite', '7z', 'iso9660'].includes(c.chk.format); const [level, title, ...subs] = verdict(c.chk);
    return [banner(level, title, subs), isError(c.r) ? p(c.r.message) : p(s.length ? t('plan.some', { n: s.length }) : seen ? t('plan.none') : t('plan.unchecked')), crc ? el('div', { class: 'callout warn' }, t('plan.crc')) : null, s.length ? table([t('plan.technique'), t('plan.risk')], s.map((x) => [x.predicted_outcome || x.summary, x.risk])) : null, nextCards(suggest(c.chk, c.name).filter((x) => x !== 'protect_shield'))];
  },
  repair(c) {
    const { before, after, compare: m, files } = c.res; const r = c.r; const fixed = (r.members || []).filter((x) => x.state === 'corrected'); const next = () => nextCards(suggest(before, c.name).filter((x) => !['recover', 'protect_shield'].includes(x)));
    if (c.res.whole) { const [level, title, ...subs] = verdict(before); return [banner(level, title, t('rep.whole'), subs), nextCards(['protect_shield'])]; } if (c.res.same) return [banner(before.verdict === 'damaged' ? 'bad' : 'warn', t('rep.same')), checkBlock(before, c.name), next()]; if (c.res.taken) { const items = r.members || []; const inside = files.filter((f) => !/\.phxr\.json$/.test(f.path)).map((f) => ({ ...f, path: f.path.replace(/^[^/]*\.contents\//, '') })); return [taken(c, items, inside, t('tk.repair')), warnings({ warnings: (r.warnings || []).filter((x) => !/^the file itself could not/.test(x) && !items.some((m) => x.startsWith(`${m.name} — `))) }), before.format === 'rar' ? nextCards(['rar']) : null]; } const dry = c.job.request.dry_run; if (isError(r)) return [failure({ ...c, op: {} }), checkBlock(before, c.name), next()];
    const out = files.find((f) => /\.recovered$/.test(f.path)); if (!out) { const none = before.verdict === 'confirmed' || before.verdict === 'clean'; return [banner(none ? 'info' : 'warn', t(dry && (r.strategies_applied || []).length ? 'rep.dry' : 'rep.no'), none ? t('rep.no.healthy') : before.verdict === 'unchecked' ? t('rep.no.unchecked') : null), checkBlock(before, c.name), warnings(r), next()]; }
    if (!m) return [banner('warn', t('rep.big')), filesBlock([{ name: repairedName(c.name, 'unproven'), bytes: out.bytes }]), warnings(r)];
    const gone = m.rows.filter((x) => ['dropped', 'gone', 'cutOff', 'partial', 'rewritten', 'wrong', 'header'].includes(x.state)); const name = repairedName(c.name, m.level); const archive = ['zip', 'tar', '7z', 'rar'].includes(before.format || after.format); const lost = m.rows.filter((x) => x.state === 'dropped'); if (lost.length) return [banner('bad', t('rep.worse', { n: lost.length }), listNames(lost.map((x) => x.name))), checkBlock(before, c.name).slice(1), next()]; const rows = m.rows.length && !(m.rows.length === 1 && /^(\?|#1|null)?$/.test(m.rows[0].name || '')) ? [heading(t('rep.table')), table([t('col.name'), t('col.size'), t('col.state')], [...m.rows].sort((a, b) => gone.includes(b) - gone.includes(a)).map((x) => [x.name || '—', x.size == null ? '' : fmtBytes(x.size), chip(gone.includes(x) ? 'bad' : x.state === 'intact' ? 'ok' : 'open', t('c.' + x.state, x))]))] : null; const lines = m.lines.map((x) => t(x.id, x.v));
    const list = [{ name, bytes: out.bytes }]; const record = files.find((f) => f !== out && /\.phxr\.json$/.test(f.path)); const claims = r.manifest && r.manifest.guarantees && r.manifest.guarantees.lost_bytes === 0; if (record && !(m.level === 'damaged' && claims)) list.push({ name: name + '.phxr.json', bytes: record.bytes });
    if (m.level === 'damaged') list.push({ name: renamed(base(c.name), '-DAMAGED').replace(/\.[^.]*$/, '') + '.what-is-missing.txt', bytes: new TextEncoder().encode([t('rep.txt', { name: base(c.name) }), ...gone.map((x) => `${plain(x.name)}: ${t('c.' + x.state, x)}`), '', ...lines.map(plain)].join('\n') + '\n') });
    const head = m.level === 'good' ? banner('ok', t('rep.good', { n: m.rows.length })) : m.level === 'unproven' ? (fixed.length && m.rows.every((x) => ['intact', 'corrected'].includes(x.state)) ? banner('warn', t('rep.corrected', { n: fixed.length, all: m.rows.length }), lines) : banner('warn', t('rep.unproven'), lines)) : banner('bad', t(archive ? 'rep.damaged' : 'rep.damagedFile'), gone.length && archive ? [listed(gone.filter((x) => x.state !== 'header'), 'rep.lost'), listed(gone.filter((x) => x.state === 'header'), 'rep.header')] : null, lines);
    return [head, filesBlock(list, name.replace(/\.[^.]*$/, '') + '-all.zip'), rows, fixed.length ? [heading(t('rep.fixed')), bullets(fixed.map((x) => `${x.name}: ${x.detail}`))] : null, record && m.level === 'damaged' && claims ? p(t('rep.record'), 'note') : null, warnings(r), m.level === 'damaged' ? next() : null];
  },
  contents(c) {
    const rank = (f) => (k === 'pdf' ? (f.path.includes('/') ? 1 : 0) : k === 'sqlite' ? (/\.csv$/.test(f.path) ? 0 : 1) : 0); const r = c.r; const k = c.job.content; if (c.res.refused) return banner('warn', t('con.nothing', { why: t('con.pdf.locked') })); if (isError(r)) return failure(c); const s = r.summary || {}; const files = filesBlock(c.res.files.map((f) => ({ ...f, path: f.path.replace(k === 'sqlite' ? /^sqlite\/(semantic\/)?/ : new RegExp(`^${k}/`), '').replace(/\.verified\.csv$/, '.csv') })).sort((a, b) => rank(a) - rank(b)), base(c.name) + '-recovered.zip'); if (r.abstained) return [banner('warn', t('con.nothing', { why: r.abstained })), checkBlock(c.chk, c.name), files, warnings(r)];
    const hurt = c.chk.verdict === 'damaged'; let head;
    if (k === 'sqlite') { const w = c.res.wal; const n = (s.verified_rows || 0) + (s.wal_recovered_rows || 0); const lines = [hurt ? t('con.sqlite.hurt') : null, !w ? t('con.wal.absent') : w.by === 'engine' ? t('con.wal.engine') : w.by === 'page' ? t('con.wal.page', { n: w.transactions }) : t(w.status === 'empty' || w.status === 'nothing' ? 'con.wal.empty' : 'con.wal.no'), w && w.broken ? t('con.wal.broken') : null, t('con.sqlite.valid')]; const none = unread(c); if (none.length) lines.unshift(t('con.sqlite.unread', { names: listNames(none), n: none.length })); head = n ? banner(hurt || none.length || (w && !w.by && !['empty', 'nothing'].includes(w.status)) ? 'warn' : 'info', t('con.sqlite', { rows: n.toLocaleString('en'), tables: s.tables_recovered || 0 }), lines) : banner('bad', t('con.sqlite.none'), lines); } else if (k === 'opc' || k === 'tar' || c.res.take) {
      const w = c.res.take; const bad = w && w.byEngine ? w.torn : c.chk.files.filter((f) => !f.dir && ['bad', 'cut', 'lost'].includes(f.state)).map((f) => f.name).filter((x) => x && x !== '?'); const shut = k === 'tar' ? 0 : c.chk.files.filter((f) => ['locked', 'open'].includes(f.state)).length; const all = w ? (w.byEngine ? w.files + w.torn.length : c.chk.files.filter((f) => !f.dir).length) : Math.max(s.total_entries || 0, c.chk.files.length); const ok = w ? w.files : s.verified_parts || 0;
      head = banner(ok && ok >= all && !hurt ? (k === 'tar' || (w && w.twins) ? 'info' : 'ok') : ok ? 'warn' : 'bad', ok ? t(k === 'tar' ? 'con.tar' : 'con.opc', { ok, all: Math.max(ok, all) }) : t('con.opc.none'), bad.length ? t('con.opc.bad', { names: listNames(bad) }) : null, shut ? t('con.opc.shut', { n: shut }) : null, w && w.listLost ? t('cmp.listLost') : null, w && w.unlisted ? t('con.opc.unlisted', { n: w.unlisted }) : null, w && w.hurt ? t('con.damaged', { n: w.hurt }) : null, w && w.twins ? t('con.twins') : null, w && w.guessed && w.guessed.length ? t('rep.header', { names: listNames(w.guessed) }) : null, OFFICE.test(c.name) ? t('con.opc.text') : null);
    } else if (k === 'pdf') { const packed = !s.pages && c.chk.notes.some((x) => x.id === 'pdf.packed'); head = banner(s.verified_objects ? (hurt || packed ? 'warn' : 'info') : 'bad', t('con.pdf', { n: s.verified_objects || 0, pages: s.pages || 0 }), s.document_rebuilt ? t(files && c.res.files.length > 1 ? 'con.pdf.rebuilt' : 'con.pdf.only') : null, packed ? t('con.pdf.packed') : null, t(s.document_rebuilt ? 'con.pdf.parts' : 'con.pdf.text')); } else {
      const mine = c.res.files.filter((f) => !/inventory\.json$/.test(f.path)).map((f) => ({ ...f, path: f.path.replace(new RegExp(`^${k}/(files/)?`), '') })); const items = s.files || []; const packed = k === 'rar' && items.some((x) => x.state === 'not_tested');
      return [taken(c, items, mine, packed ? t('con.rar.hint') : null), warnings(r), packed ? nextCards(['rar']) : null];
    }
    return [head, files, hurt ? checkBlock(c.chk, c.name, k === '7z' || k === 'rar' ? true : k !== 'opc').slice(1) : null, warnings(r)];
  },
  salvage(c) {
    const r = c.r; const s = (r.summary && r.summary.summary) || {}; const n = s.blocks_recovered || 0; const lost = s.blocks_abstained || 0; if (r.abstained || !n) return [banner('bad', t('sal.none', { why: r.abstained || t('v.damaged') })), warnings(r)]; const blocks = c.res.files.filter((f) => /block_\d+\.bin$/.test(f.path)).sort((a, b) => (a.path < b.path ? -1 : 1)); const whole = !lost && s.contiguous_cover === true; const inner = base(c.name).replace(/\.(bz2|xz)$/i, '').replace(/\.t(bz2|xz)$/i, '.tar'); const joined = { name: whole ? inner : renamed(inner, '-DAMAGED'), bytes: new Blob(blocks.map((f) => f.bytes)), note: t('sal.joined') };
    return [whole ? banner('ok', t('sal.all', { n })) : lost ? banner('warn', t('sal.some', { n, lost }), t('sal.gap')) : banner('warn', t('sal.unknown', { n })), filesBlock([joined]), filesBlock(c.res.files.map((f) => ({ ...f, path: f.path.replace(/^salvage\//, '') })), base(c.name) + '-blocks.zip'), warnings(r)];
  },
  reconcile(c) {
    const r = c.r; const s = r.summary || {}; if (/iso/.test(r.kind || '') && !s.descriptors) return banner('info', t('rec.wrong')); const all = [...(s.fields || []).map((f) => ['', f]), ...(s.members || []).flatMap((m) => (m.fields || []).map((f) => [m.name || '', f]))]; const wrong = all.filter(([, f]) => f.status === 'recovered' || (f.damaged || []).length); const open = all.filter(([, f]) => ['ambiguous', 'abstain', 'disagreement'].includes(f.status)); if (!all.length && !r.abstained) return banner('info', t('rec.wrong'));
    return [r.abstained ? banner('warn', r.abstained) : wrong.length ? banner('warn', t('rec.some', { n: wrong.length }), open.length ? t('rec.open', { n: open.length }) : null) : open.length ? banner('warn', t('rec.open', { n: open.length })) : banner('ok', t('rec.none')), wrong.length || open.length ? table([t('col.name'), label('name'), label('status'), label('value'), label('evidence_bits')], [...wrong, ...open].map(([m, f]) => [m, f.name, f.status, f.value ?? '', f.evidence_bits ?? ''])) : null, filesBlock(c.res.files), warnings(r)];
  },
  restored(c) { return [banner('ok', t('shi.done')), filesBlock(c.res.files), warnings(c.r)]; },
  xcr(c) { const r = c.r; const n = r.recovered || 0; return [banner(n && n === r.regions_total ? 'ok' : n ? 'warn' : 'bad', n ? t('xcr.done', { n, all: r.regions_total }) : t('xcr.none')), bullets(r.notes || []), filesBlock(c.res.files)]; },
  shield(c) { const hurt = c.chk.verdict === 'damaged'; return [banner(hurt ? 'warn' : 'ok', t(hurt ? 'pro.hurt' : 'pro.done'), hurt ? null : c.r.message), filesBlock(c.res.files)]; },
  folder(c) {
    const r = c.r; const failed = r.failed || []; const up = c.job.request.update; const top = c.job.inputs.length ? c.job.inputs[0].name.split('/')[0] : ''; if (up && !c.res.files.length && !failed.length) return banner('ok', t('fol.nothing')); const n = up ? (r.protected || 0) + (r.updated || 0) : r.protected || 0;
    return [banner(failed.length ? 'warn' : 'ok', t('fol.done', { n }), up ? t('fol.update', { added: r.protected || 0, updated: r.updated || 0, same: r.unchanged || 0 }) : null, failed.length ? t('fol.failed') : null, t('fol.unpack', { name: top })), failed.length ? table([t('col.name'), t('col.why')], failed.map((x) => [x.rel_path || x.path || '', x.error || ''])) : null, filesBlock(c.res.files, c.job.zipName)];
  },
  folderCheck(c) { const r = c.r; const bad = (r.entries || []).filter((x) => x.state !== 'clean'); return [bad.length ? banner('bad', t('chk.bad', { n: bad.length, all: r.total }), t('chk.own')) : banner(r.healthy === false ? 'warn' : 'ok', t('chk.ok', { n: r.total })), bad.length ? table([t('f.rel_path'), t('f.state'), t('f.repairable')], bad.map((x) => [x.rel_path, x.state, x.repairable == null ? '' : t(x.repairable ? 'r.yes' : 'r.no')])) : null, bad.length ? nextCards(['protect_repair', 'protect_batch']) : null]; },
  folderRepair(c) { const r = c.r; const a = r.repaired || []; const f = r.failed || []; return [banner(f.length ? (a.length ? 'warn' : 'bad') : a.length ? 'ok' : 'info', a.length ? t('fre.done', { n: a.length }) : t(f.length ? 'fre.failed' : 'fre.none', { n: f.length }), a.length && f.length ? t('fre.failed', { n: f.length }) : null, a.length ? t('fre.old') : null), filesBlock(c.res.files.map((x) => ({ ...x, path: x.path.replace(/^repaired\//, '') })), c.job.zipName), f.length ? [heading(t('fre.not')), table([t('col.name'), t('col.why')], f.map((x) => [x.rel_path, x.error]))] : null]; },
  locked(c) { return [banner('ok', t('enc.done'), c.job.keyName ? t('enc.keep.key', { name: c.job.keyName }) : t('enc.keep.pw'), t('enc.test'), t('enc.name')), filesBlock(c.res.files)]; },
  opened(c) { return [banner('ok', t('dec.done')), filesBlock(c.res.files)]; },
  signed(c) { return [banner('ok', t('sig.made')), filesBlock(c.res.files)]; },
  signature(c) { const ok = c.r.signature_valid === true; return banner(ok ? 'ok' : 'bad', t(ok ? 'sig.ok' : 'sig.bad')); },
  inspect(c) {
    if (isError(c.r)) return failure(c); const r = c.r; const nodes = r.nodes || []; const extra = c.job.request.password ? { password: c.job.request.password } : {}; const rows = nodes.filter((n) => n.id !== r.root); const pw = { password_accepted: ['ok', 'ins.pwOk'], wrong_password_or_auth_failed: ['bad', 'ins.pwBad'], password_required: ['warn', 'ins.pwNeed'], unsupported_encryption: ['warn', 'ins.pwNo'] }[r.credential_state]; const traps = c.chk.traps.map((x) => t(x.id, x.v)); const head = r.blocked || traps.length ? banner('bad', t('ins.blocked'), traps) : pw ? banner(pw[0], t(pw[1])) : c.chk.format === 'pdf' ? banner('warn', t('ins.pdf')) : rows.length ? banner('ok', t('ins.ok')) : banner('info', t('ins.none')); const out = el('div', { class: 'ex-preview', 'aria-live': 'polite' }); const more = (r.findings || []).filter((x) => !/^(safe_for|unsafe_path|password_req)/.test(x.state)).map((x) => x.message).concat(nodes.flatMap((n) => (n.findings || []).map((x) => `${n.virtual_path || n.name}: ${x}`))); delete c.job.request.password;
    const show = (n) => button(t('ins.preview'), async () => { if (busy) return; out.replaceChildren(...real(p(t('run.working')))); try { const x = await engine.call({ type: 'run', request: { op: 'inspect_preview', path: c.job.request.path, node_id: n.id, ...extra }, inputs: c.job.inputs }); const q = x.envelope.response; out.replaceChildren(...real(heading(t('ins.previewOf', { name: n.virtual_path || n.name })), isError(q) ? p(q.message) : el('pre', { class: 'ex-pre' }, q.content || ''))); } catch (e) { out.replaceChildren(...real(p(e.message))); } out.scrollIntoView({ block: 'nearest' }); });
    return [head, bullets([...new Set(more)]), rows.length ? [heading(t('ins.title')), table([t('col.name'), t('col.size'), t('col.state')], rows.map((n) => [(n.virtual_path || n.name) + (n.kind === 'directory' && !/\/$/.test(n.virtual_path || '') ? '/' : ''), n.declared_size == null ? '' : fmtBytes(n.declared_size), n.kind === 'directory' ? '' : human(n.status)]), (i) => (rows[i].kind === 'file' && rows[i].status !== 'locked' ? show(rows[i]) : null)), out] : null];
  },
  safeList(c) {
    const r = c.r; const list = r.entries || []; const traps = c.chk.traps.map((x) => t(x.id, x.v)); if (!list.length) return [banner('bad', t('ext.refused'), r.status === 'encrypted' ? t(c.job.request.password ? 'ins.pwNo' : 'ins.pwNeed') : r.message), bullets(traps), c.chk.verdict === 'damaged' ? checkBlock(c.chk, c.name) : null]; const links = new Set(c.chk.files.filter((f) => f.link).map((f) => f.name)); const items = list.filter((x) => !links.has(x.name)).map((x) => ({ name: x.name, size: x.size })); const request = c.job.request; const damage = c.chk.verdict === 'damaged' ? c.chk.problems.map((x) => t(x.id, x.v)) : [];
    return [banner(traps.length || damage.length ? 'warn' : 'info', t('ext.pick')), damage.length ? [p(t('ext.damaged')), bullets(damage.slice(0, 20))] : null, links.size ? p(`${t('ext.link')} ${listNames([...links])}`) : null, bullets(traps.slice(0, 20)), picker(items, (names) => execute({ id: 'safe_extract', view: 'extracted', group: 'inspect' }, { request: { op: 'extract_safe_entries', path: request.path, output_dir: '/out/x', entries: names, ...(request.password ? { password: request.password } : {}) }, inputs: c.job.inputs, name: c.name, zipName: base(c.name) + '-unpacked.zip', tar: c.chk.format === 'tar', damage }, {}))];
  },
  extracted(c) { const r = c.r; const bad = (r.entries || []).filter((x) => x.status !== 'extracted'); const n = c.res.files.length; const twins = (r.extracted_count || 0) > n; const pw = c.job.request.password && !n; const damage = c.job.damage || []; return [banner(!n ? 'bad' : bad.length || twins || damage.length ? 'warn' : 'ok', pw ? t('ext.pwBad') : !n ? t('ext.nothing') : bad.length ? t('ext.some', { n, bad: bad.length }) : t(c.job.tar ? 'ext.doneTar' : 'ext.done', { n }), twins ? t('ext.twin') : null), damage.length && n ? [p(t('ext.damaged')), bullets(damage.slice(0, 20))] : null, bad.length ? table([t('col.name'), t('col.why')], bad.map((x) => [x.name, x.message || x.status])) : null, filesBlock(c.res.files.map((f) => ({ ...f, path: f.path.replace(/^x\//, '') })), c.job.zipName)]; },
  rar(c) {
    const r = c.r; const k = c.res.check; const mode = c.job.mode; const all = (r.entries || []).filter((x) => !x.dir); const ran = all.filter((x) => mode === 'list' || x.processed); const wrong = r.error_code === 24 || ran.some((x) => x.result_code === 24); const bad = ran.filter((x) => mode !== 'list' && x.result_code); let head;
    if (r.need_password) head = banner('warn', t('rar.need')); else if (wrong) head = banner('bad', t('rar.wrong')); else if (r.missing_volume) head = banner('warn', t('rar.gap', { name: base(r.missing_volume) })); else if (r.large_dictionary_refused) head = banner('warn', t('rar.dict')); else if (!all.length) head = banner('bad', r.error_code ? t('rar.stop', { why: r.error }) : t('rar.empty')); else if (bad.length) head = banner('bad', t('rar.some', { bad: bad.length, n: ran.length }), mode === 'extract' ? t('rar.kept') : null); else if (mode === 'list') head = banner('info', t('rar.list')); else head = banner('ok', t(mode === 'test' ? 'rar.tested' : 'rar.done', { n: ran.length }));
    const hurt = k && k.verdict === 'damaged' && !wrong && !r.need_password ? k.problems.map((x) => t(x.id, x.v)) : []; if (hurt.length && !bad.length && all.length) head = banner('bad', t('rar.cut'), hurt); const later = r.archive && r.archive.volume && !r.archive.first_volume; const rows = all.map((x) => [x.name, fmtBytes(x.size), fmtBytes(x.packed), mode === 'list' ? (x.encrypted ? chip('locked', t('st.locked')) : '') : !x.processed ? t('rar.skip') : chip(x.result_code ? 'bad' : 'ok', x.result_code ? (x.result_code === 24 ? t('rar.wrong') : x.result) : t('rar.good'))]);
    const f = c.job.f; const pwd = c.job.password; return [head, hurt.length && bad.length ? bullets(hurt) : null, later ? p(t('rar.notFirst'), 'note') : null, filesBlock(c.res.files, c.job.zipName), rows.length ? [heading(t('r.inside')), table([t('col.name'), t('col.size'), t('col.packed'), t('col.state')], rows)] : null, mode === 'list' && all.length && !r.need_password ? picker(all.map((x) => ({ name: x.name, size: x.size })), (names) => execute(c.op, helpers.rarJob(f, 'extract', pwd, names), {})) : null];
  },
  capabilities(c) { return [heading(t('cap.title')), (c.r.capabilities || []).map((x) => el('details', { class: 'ex-more' }, el('summary', {}, el('strong', {}, x.title), ' ', el('span', { class: 'tag' }, x.lifecycle)), p(x.description), x.limitation ? p(x.limitation, 'note') : null, p(`${t('cap.proof')}: ${human(x.evidence_level || '')}. ${t('cap.formats')}: ${(x.supported_formats || []).join(', ')}.`, 'note')))]; },
  selftest(c) { const a = c.r.tests || []; const n = (s) => a.filter((x) => x.status === s); const fail = a.filter((x) => !['pass', 'not_executed', 'not_supported'].includes(x.status)); const skip = a.length - n('pass').length - fail.length; return [banner(fail.length ? 'bad' : 'ok', fail.length ? t('self.bad', { fail: fail.length }) : t('self.ok', { pass: n('pass').length }), skip ? t('self.skip', { n: skip }) : null, `${t('f.app_version')}: ${c.r.app_version}`), table([label('title'), label('status'), t('col.why')], a.map((x) => [x.title, chip(x.status === 'pass' ? 'ok' : fail.includes(x) ? 'bad' : 'open', human(x.status)), x.failure_reason || (x.evidence || []).join('; ')]))]; },
  history(c) { const r = c.r; return r.total_analyses ? [banner('info', t('his.some', { n: r.total_analyses }), t('his.note')), heading(t('his.recent')), table([t('col.name'), t('col.size'), label('health'), label('date')], (r.recent || []).map((x) => [x.name, fmtBytes(x.size_bytes), x.format === 'raw' ? '—' : x.health, new Date(x.date_unix * 1000).toLocaleString()]))] : banner('info', t('his.empty')); },
  plain(c) { return [banner('info', t('plain.done')), typeof c.r.content === 'string' ? el('pre', { class: 'ex-pre' }, c.r.content) : null, everything(c.r), filesBlock(c.res.files)]; },
};
function picker(items, run) {
  const max = 1000; const shown = items.slice(0, max); const boxes = shown.map((x) => el('input', { type: 'checkbox', checked: true })); const all = el('input', { type: 'checkbox', checked: true, onchange: () => { for (const b of boxes) b.checked = all.checked; } }); for (const b of boxes) b.addEventListener('change', () => { all.checked = boxes.every((x) => x.checked); });
  return el('div', { class: 'ex-entries' }, el('p', { class: 'ex-check' }, el('label', {}, all, ' ', t('ext.all'))), el('ul', {}, shown.map((x, i) => el('li', {}, el('label', {}, boxes[i], ' ', el('span', { class: 'mono' }, x.name), ' ', el('span', { class: 'note' }, fmtBytes(x.size)))))), items.length > max ? p(t('ext.more', { n: max }), 'note') : null, el('p', {}, button(t('ext.go'), () => { const names = shown.filter((_, i) => boxes[i].checked).map((x) => x.name).concat(all.checked ? items.slice(max).map((x) => x.name) : []); if (names.length) run([...new Set(names)]); }, 'btn primary')));
}

// ----------------------------------------------------------------- reports
const esc = (s) => plain(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** The engine's report with the page's check on top. Where the engine calls a file healthy that is not, its text is left out. */
function compose(f, c) {
  const k = c.chk; const doubt = c.analysis && engineSaysBad(c.analysis) && ['confirmed', 'clean'].includes(k.verdict); const engineOk = !doubt && !isError(c.r) && !(c.analysis && (c.analysis.archive_format === 'raw' || (c.analysis.clean === true && !['confirmed', 'clean'].includes(k.verdict)))); const own = isError(c.r) ? '' : String(c.r.content || ''); const [, title, ...subs] = verdict(k, engineSaysBad(c.analysis || {}) && k.verdict !== 'damaged'); const problems = problemsOf(k); const notes = k.notes.map((x) => t(x.id, x.v)).filter(Boolean); const files = k.files.filter((x) => !x.dir && x.name); const hash = c.analysis && c.analysis.integrity && c.analysis.integrity.actual_hash; const when = new Date().toISOString();
  if (f === 'json') { let e = null; if (engineOk) try { e = JSON.parse(own); } catch { e = own; } return JSON.stringify({ page_check: { tool: 'veraqis.tech/studio/engine', checked_at: when, file: c.name, sha256: hash || null, verdict: k.verdict, summary: title, format: k.format, problems: k.problems.map((x) => ({ id: x.id, text: t(x.id, x.v) })), notes, files: files.map((x) => ({ name: x.name, size: x.size, state: x.state, why: x.why ? t(x.why.id, x.why.v) : null })) }, engine_report: e, engine_report_left_out: engineOk ? undefined : t(doubt ? 'rpt.engineFalse' : 'rpt.engineOut') }, null, 2); }
  const lines = [...subs.flat().filter(Boolean), ...problems, ...notes]; const row = (x) => `${x.name}${x.size == null ? '' : ` (${fmtBytes(x.size)})`}: ${t('st.' + x.state)}${x.why ? `, ${t(x.why.id, x.why.v)}` : ''}`;
  if (f === 'html') { const block = `<section style="border:2px solid currentColor;border-radius:8px;padding:12px 16px;margin:0 0 20px"><h2 style="margin-top:0">${esc(t('rpt.check'))}</h2><p><b>${esc(title)}</b></p><p>${esc(c.name)}<br>${esc(when)}${hash ? `<br>SHA-256 <code>${esc(hash)}</code>` : ''}</p>${lines.length ? `<ul>${lines.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${files.length ? `<ul>${files.slice(0, 2000).map((x) => `<li>${esc(row(x))}</li>`).join('')}</ul>` : ''}${engineOk ? '' : `<p>${esc(t(doubt ? 'rpt.engineFalse' : 'rpt.engineOut'))}</p>`}</section>`; if (engineOk && /<main[^>]*>/.test(own)) return own.replace(/<main[^>]*>/, (m) => m + block); return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(c.name)}</title></head><body style="font:16px/1.5 system-ui,sans-serif;max-width:820px;margin:0 auto;padding:20px;overflow-wrap:anywhere">${block}</body></html>`; }
  const md = f === 'md'; const head = [md ? `# ${t('rpt.check')}` : t('rpt.check'), '', md ? `**${title}**` : title, '', `${plain(c.name)}`, when, hash ? `SHA-256 ${hash}` : null, '', ...lines.map((x) => `- ${plain(x)}`), files.length ? '' : null, ...files.slice(0, 2000).map((x) => `- ${plain(row(x))}`), '', engineOk ? null : t(doubt ? 'rpt.engineFalse' : 'rpt.engineOut')].filter((x) => x !== null).join('\n'); return engineOk ? `${head}\n\n${md ? '---\n\n' : '----------------------------------------\n'}${own}` : head + '\n';
}

// ---------------------------------------------------------------- the page
function setState(state, detail) { const s = $('#ex-status'); s.className = 'ex-status ex-status--' + state; s.textContent = state === 'failed' ? t('state.failed', { why: detail || '' }) : t('state.' + state); }
function keepOffline() { if (!('serviceWorker' in navigator)) return; navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'ENGINE_KEPT' && e.data.ok) $('#ex-status').textContent = `${t('state.ready')} ${t('state.offline')}`; }); navigator.serviceWorker.ready.then((reg) => reg.active && reg.active.postMessage({ type: 'KEEP_ENGINE' })).catch(() => {}); }
function init() {
  if (!('Worker' in window) || typeof WebAssembly !== 'object') { setState('failed', t('state.noWasm')); return; }
  $('#ex-steps').setAttribute('aria-label', t('step.nav')); $('#ex-back').textContent = '← ' + t('step.back'); $('#tool').classList.add('ex-on'); renderPool(); engine = new Engine(setState); engine.ready.then(keepOffline, () => {}); const files = $('#ex-add-files'); const folder = $('#ex-add-folder');
  $('#ex-pick-files').addEventListener('click', () => files.click()); $('#ex-pick-folder').addEventListener('click', () => folder.click());
  files.addEventListener('change', () => { let x; for (const f of files.files) x = addFile(f); if (x && !picked.file) picked.file = String(pool.find((q) => q.kind === 'file').id); files.value = ''; poolChanged(); }); folder.addEventListener('change', () => { addFolderEntries(Array.from(folder.files).map((f) => ({ rel: f.webkitRelativePath || f.name, file: f }))); folder.value = ''; poolChanged(); }); $('#ex-pool-clear').addEventListener('click', () => { pool.length = 0; poolChanged(); });
  const tool = $('#tool'); tool.addEventListener('dragover', (e) => { e.preventDefault(); tool.classList.add('ex-over'); }); tool.addEventListener('dragleave', (e) => { if (!tool.contains(e.relatedTarget)) tool.classList.remove('ex-over'); }); tool.addEventListener('drop', (e) => { e.preventDefault(); tool.classList.remove('ex-over'); addDropped(e.dataTransfer); });
  for (const id of ['#ex-experimental', '#ex-advanced']) $(id).addEventListener('change', () => route(false)); addEventListener('hashchange', () => route(true)); route(false);
  // For automated checks of this page: the same code path the buttons use.
  window.__veraqisEngine = { addFiles: (list) => { for (const f of list) addFile(f); poolChanged(); }, addFolder: (entries) => { addFolderEntries(entries); poolChanged(); }, pool: () => pool.map(({ id, kind, name, size }) => ({ id, kind, name, size })), ready: () => engine.ready, busy: () => !!busy, lastFiles: () => { const r = results.filter(Boolean).slice(-1)[0]; return r && r.last ? r.last.res.files.map((f) => [f.path, f.bytes]) : []; }, last: () => { const r = results.filter(Boolean).slice(-1)[0]; const c = r && r.last; return c ? { n: r.n, op: r.op.id, r: c.r, check: c.chk || c.res.check || c.res.before || null, compare: c.res.compare || null, files: c.res.files.map((f) => f.path), wal: c.res.wal || null, skipped: !!c.res.skipped } : null; } };
}
init();
