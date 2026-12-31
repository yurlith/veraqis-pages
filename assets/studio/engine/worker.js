// VERAQIS Studio — full engine worker.
//
// Runs the complete VERAQIS (PHX) engine — compiled to WebAssembly from the same
// Rust source as the desktop and Android apps — plus UnRAR for RAR archives, off
// the page's main thread. Files arrive as File objects and are read where they
// are (WORKERFS): nothing is uploaded, and no copy is made unless an operation
// has to write next to its input. Each job answers with the engine's JSON
// envelope plus the bytes of every file the operation wrote.
//
// One job runs at a time, so a job owns three fixed directories:
//   /in    the user's files, read in place (read-only)
//   /work  a writable copy, only for operations that write beside their input
//   /out   everything the operation writes
// Besides the engine, the worker runs the page's own check (check.js): what a file
// contains and whether its stored checksums match, found without asking the engine.
// The engine's own history lives in /phx/history and is kept in this browser's
// IndexedDB ("veraqis-engine") between visits; nothing else is kept.
import { checkFile, lookInside, goodFiles, compareRepair, rarForReading, safePath, readRar, finishRar, slim, MAX_CHECK } from './check.js';
import { joinWal } from './wal.js';

const HISTORY_DIR = '/phx/history';
const DB_NAME = 'veraqis-engine';
const STORE = 'history';
const BLOCK = 4 * 1024 * 1024; // read-ahead block for files read in place
const MAX_BLOCKS = 8;          // at most 32 MiB of read-ahead held at once
const HEAVY = 200 * 1024 * 1024; // after a job this large the engine starts afresh, so its memory is given back

let phx = null;
let unrar = null;
const quietLog = [];

const remember = (line) => { quietLog.push(String(line)); if (quietLog.length > 200) quietLog.shift(); };

// WORKERFS reads every request straight from the File. The engine reads in small
// pieces, so each piece used to cost a full round trip through FileReaderSync.
// Reading aligned 4 MiB blocks and serving small reads from them made analysis
// of a file read in place several times faster. Large reads still go direct.
function addReadAhead(M) {
  const ops = M.WORKERFS.stream_ops;
  const reader = new FileReaderSync();
  const blocks = new Map(); // "node:index" -> Uint8Array, oldest first
  const block = (node, index) => {
    const key = node.id + ':' + index;
    let bytes = blocks.get(key);
    if (bytes) { blocks.delete(key); blocks.set(key, bytes); return bytes; }
    const start = index * BLOCK;
    bytes = new Uint8Array(reader.readAsArrayBuffer(node.contents.slice(start, Math.min(node.size, start + BLOCK))));
    blocks.set(key, bytes);
    while (blocks.size > MAX_BLOCKS) blocks.delete(blocks.keys().next().value);
    return bytes;
  };
  ops.read = (stream, buffer, offset, length, position) => {
    const node = stream.node;
    if (position >= node.size) return 0;
    const want = Math.min(length, node.size - position);
    if (want >= BLOCK) {
      const ab = reader.readAsArrayBuffer(node.contents.slice(position, position + want));
      buffer.set(new Uint8Array(ab), offset);
      return want;
    }
    let done = 0;
    while (done < want) {
      const pos = position + done;
      const index = Math.floor(pos / BLOCK);
      const bytes = block(node, index);
      const from = pos - index * BLOCK;
      const n = Math.min(want - done, bytes.length - from);
      buffer.set(bytes.subarray(from, from + n), offset + done);
      done += n;
    }
    return want;
  };
  return () => blocks.clear();
}

function rmrf(FS, path) {
  let st;
  try { st = FS.lstat(path); } catch { return; }
  if (FS.isDir(st.mode)) {
    for (const n of FS.readdir(path)) if (n !== '.' && n !== '..') rmrf(FS, path + '/' + n);
    try { FS.rmdir(path); } catch { /* a mount point stays */ }
  } else {
    FS.unlink(path);
  }
}

function mkdirp(FS, path) {
  let p = '';
  for (const part of path.split('/').filter(Boolean)) {
    p += '/' + part;
    try { FS.mkdir(p); } catch { /* exists */ }
  }
}

function walk(FS, dir, out = []) {
  let names;
  try { names = FS.readdir(dir); } catch { return out; }
  for (const n of names) {
    if (n === '.' || n === '..') continue;
    const p = dir + '/' + n;
    const st = FS.lstat(p);
    if (FS.isDir(st.mode)) walk(FS, p, out);
    else if (FS.isFile(st.mode)) out.push(p); // links are never followed or returned
  }
  return out;
}

// Fresh /in, /work and /out for one job.
function prepare(M, inputs, writable) {
  const { FS } = M;
  try { FS.unmount('/in'); } catch { /* not mounted */ }
  for (const d of ['/in', '/out', '/work']) rmrf(FS, d);
  for (const d of ['/in', '/out', '/work']) mkdirp(FS, d);
  const copied = new Map(); // path -> its time stamp and size, to notice what the operation changed
  if (writable) {
    const reader = new FileReaderSync();
    for (const { name, file } of inputs) {
      const p = '/work/' + name;
      mkdirp(FS, p.slice(0, p.lastIndexOf('/')));
      FS.writeFile(p, new Uint8Array(reader.readAsArrayBuffer(file)));
      const time = file.lastModified && file.lastModified < Date.now() - 1000 ? file.lastModified : 1000;
      FS.utime(p, time, time);
      copied.set(p, { time: +FS.stat(p).mtime, size: file.size });
    }
  } else if (inputs.length) {
    FS.mount(M.WORKERFS, { blobs: inputs.map(({ name, file }) => ({ name, data: file })) }, '/in');
  }
  return copied;
}

// Every file the job wrote: all of /out, plus the files in /work that are new or were changed.
function collect(M, copied) {
  const { FS } = M;
  const files = [];
  const transfer = [];
  const add = (path, rel) => {
    const bytes = FS.readFile(path);
    files.push({ path: rel, size: bytes.length, bytes: bytes.buffer });
    transfer.push(bytes.buffer);
  };
  for (const p of walk(FS, '/out')) add(p, p.slice('/out/'.length));
  for (const p of walk(FS, '/work')) {
    const was = copied.get(p); const now = FS.stat(p);
    if (!was || +now.mtime !== was.time || now.size !== was.size) add(p, p.slice('/work/'.length));
  }
  return { files, transfer };
}

function release(M) {
  const { FS } = M;
  try { FS.unmount('/in'); } catch { /* not mounted */ }
  for (const d of ['/out', '/work']) rmrf(FS, d);
  if (M.clearReadAhead) M.clearReadAhead();
}

function openDb() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function store(db, mode, fn) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req && req.result);
    tx.onerror = () => reject(tx.error);
  });
}

async function saveHistory(M) {
  try {
    const files = {};
    for (const p of walk(M.FS, HISTORY_DIR)) files[p.slice(HISTORY_DIR.length + 1)] = M.FS.readFile(p);
    const db = await openDb();
    await store(db, 'readwrite', (s) => s.put(files, 'files'));
    db.close();
  } catch (err) {
    remember('history not saved: ' + (err && err.message));
  }
}

async function restoreHistory(M) {
  try {
    const db = await openDb();
    const files = await store(db, 'readonly', (s) => s.get('files'));
    db.close();
    if (!files) return;
    for (const [rel, bytes] of Object.entries(files)) {
      if (rel.includes('..')) continue;
      const p = HISTORY_DIR + '/' + rel;
      mkdirp(M.FS, p.slice(0, p.lastIndexOf('/')));
      M.FS.writeFile(p, bytes);
    }
  } catch (err) {
    remember('history not restored: ' + (err && err.message));
  }
}

// "Delete all local VERAQIS data" in Studio's settings also reaches a page that is already open.
if (typeof BroadcastChannel !== 'undefined') new BroadcastChannel('veraqis-engine').onmessage = (e) => { if (e.data === 'forget' && phx) { rmrf(phx.FS, HISTORY_DIR); mkdirp(phx.FS, HISTORY_DIR); } };

// SOURCE.json names the checksum of every engine file. The .js and the .wasm of one engine are asked for by that
// checksum and compared with it, so files of two different builds are never used together — whatever a browser
// cache, a server or an update in progress hands out.
const hex = async (bytes) => (globalThis.crypto && crypto.subtle ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (x) => x.toString(16).padStart(2, '0')).join('') : null);
async function pair(group, stem) {
  let why = null;
  for (let i = 0; i < 4; i++) {
    if (i) await new Promise((r) => setTimeout(r, 400 * i));
    try {
      const get = async (path, cache) => { const r = await fetch(new URL(path, import.meta.url), { cache }); if (!r.ok) throw new Error(`${path.split('?')[0].slice(2)}: ${r.status}`); return r; };
      const { files } = (await (await get('./SOURCE.json', i ? 'reload' : 'no-cache')).json())[group]; const url = (name) => `./${name}?b=${files[name].sha256.slice(0, 16)}`;
      const [js, wasm] = await Promise.all([`${stem}.js`, `${stem}.wasm`].map(async (name) => { const bytes = await (await get(url(name), i ? 'reload' : 'default')).arrayBuffer(); const sum = await hex(bytes); return { bytes, ok: sum === null || sum === files[name].sha256 }; }));
      if (js.ok && wasm.ok) return { create: (await import(url(`${stem}.js`))).default, wasmBinary: wasm.bytes };
      why = 'its files belong to two different versions, a new one has probably just been published. Reload the page in a minute';
    } catch (e) { why = (e && e.message) || String(e); }
  }
  throw new Error(why);
}

async function loadPhx() {
  if (phx) return phx;
  const { create, wasmBinary } = await pair('engine', 'phx_web');
  const M = await create({ print: remember, printErr: remember, wasmBinary });
  M.clearReadAhead = addReadAhead(M);
  mkdirp(M.FS, HISTORY_DIR);
  await restoreHistory(M);
  phx = M;
  return M;
}

async function loadUnrar() {
  if (unrar) return unrar;
  const { create, wasmBinary } = await pair('unrar', 'unrar');
  const M = await create({ print: remember, printErr: remember, wasmBinary });
  M.clearReadAhead = addReadAhead(M);
  unrar = M;
  return M;
}

async function runPhx(msg) {
  const M = await loadPhx();
  const copied = prepare(M, msg.inputs || [], !!msg.writable);
  const t0 = performance.now();
  let text;
  try {
    const p = M.stringToNewUTF8(JSON.stringify({ v: 1, request: msg.request }));
    const o = M._phx_dispatch(p);
    text = M.UTF8ToString(o);
    M._phx_free(o);
    M._free(p);
  } catch (err) {
    phx = null; // a trap can leave the module unusable; the next job starts a fresh one
    throw new Error('The engine stopped unexpectedly (' + ((err && err.message) || err) + '). It has been restarted — try again.');
  }
  const ms = performance.now() - t0;
  const envelope = JSON.parse(text);
  const out = collect(M, copied);
  release(M);
  await saveHistory(M);
  if ((msg.inputs || []).reduce((n, x) => n + x.file.size, 0) > HEAVY) phx = null;
  return { envelope, ms, ...out };
}

// SQLite with its -wal file. An engine that ignores the file is asked again with the two joined.
async function runWithWal(msg) {
  const first = await runPhx(msg); const r = first.envelope.response || {};
  const ignored = (r.warnings || []).some((w) => /WAL ignored|WAL header/i.test(w)) || !(r.summary && r.summary.wal_recovered_rows);
  if (!ignored || r.result === 'error') return { ...first, wal: { by: 'engine' } };
  const [db, wal] = msg.inputs; const j = await joinWal(db.file, wal.file); const { blob, ...info } = j;
  if (j.status !== 'joined') return { ...first, wal: { by: null, ...info } };
  const again = await runPhx({ ...msg, inputs: [{ name: db.name, file: blob }] });
  return { ...again, wal: { by: 'page', ...info } };
}

/* ------------------------------------------------------- the page's own check */
const readAll = async (blob) => new Uint8Array(await blob.arrayBuffer());
async function lookAt(name, file, volumes, deep) {
  if (file.size > MAX_CHECK) return { format: null, verdict: 'unchecked', files: [], problems: [], notes: [{ id: 'big', v: {} }], traps: [], counts: {}, tooBig: true };
  const tools = { rar: async () => { try { const x = await runRar({ mode: 'test', archive: name, inputs: volumes && volumes.length ? volumes : [{ name, file }] }); return x.envelope.response; } catch { return null; } } };
  const d = await readAll(file); const r = await checkFile(d, name, tools); if (deep) r.inner = await lookInside(d, r); return r;
}

// Repair: look first, ask the engine, then compare the two files. What the page says about a repaired file comes
// from that comparison. Where no repair is possible the engine takes the contents out one by one; then there is no
// repaired file, only what was in it, each file with what is known about it.
async function runRepair(msg) {
  const [input] = msg.inputs; const before = await lookAt(input.name, input.file);
  // A file without a fault is not repaired: rebuilding its structure can only lose something.
  if (['confirmed', 'clean'].includes(before.verdict) && !before.extra) return { envelope: { v: 1, response: { result: 'recovery', success: false } }, ms: 0, files: [], transfer: [], before: slim(before), after: null, compare: null, whole: true };
  const x = await runPhx(msg); const made = x.files.find((f) => /\.recovered$/.test(f.path)); let after = null; let compare = null;
  if (made && !before.tooBig && made.size <= MAX_CHECK) { const was = await readAll(input.file); const now = new Uint8Array(made.bytes); if (was.length === now.length && was.every((b, i) => b === now[i])) return { ...x, files: [], transfer: [], before: slim(before), after: null, compare: null, same: true }; after = await checkFile(now, input.name, {}); compare = compareRepair(before, after); }
  return { ...x, before: slim(before), after: slim(after), compare, taken: !made && x.files.length > 0 };
}

// The intact files of a ZIP or TAR: found, unpacked and compared with their checksums by the page's own reader, which
// also finds files the list of a ZIP no longer names. What is damaged comes from the engine, marked as such. For an
// Office document the engine adds its report on the parts.
async function runTake(msg) {
  const [input] = msg.inputs; const kind = msg.request.kind; const engine = async (check) => (kind === 'opc' ? { ...(await runPhx(msg)), check } : { envelope: { v: 1, response: { result: 'page' } }, ms: 0, files: [], transfer: [], check });
  if (input.file.size > MAX_CHECK) return engine(slim(await lookAt(input.name, input.file)));
  const t0 = performance.now(); const d = await readAll(input.file); const kept = []; let room = 600 * 1024 * 1024; const r = await checkFile(d, input.name, { keep: (f, b) => { room -= b.length; if (room > 0) kept.push([f, b]); } });
  if (!['zip', 'tar'].includes(r.format) || room < 0) return engine(slim(r));
  const files = []; const transfer = []; let extra = 0; let twins = 0; const take = (d, r, kept) => { for (const g of goodFiles(d, r, kept)) { if (g.old) twins++; const b = g.bytes.byteOffset || g.bytes.length !== g.bytes.buffer.byteLength ? g.bytes.slice() : g.bytes; files.push({ path: `${kind}/${g.path}`, size: b.length, bytes: b.buffer }); transfer.push(b.buffer); if (!g.listed) extra++; } }; take(d, r, kept);
  if (!files.length && kind === 'tar') {
    // The headers are out of step or damaged: read what the engine makes of the archive.
    try { const x = await runPhx({ ...msg, request: { op: 'recover', path: msg.request.path, output: '/out' } }); const made = x.files.find((f) => /\.recovered$/.test(f.path)); if (made) { const b = new Uint8Array(made.bytes); take(b, await checkFile(b, input.name, {}), []); } } catch { /* nothing more to take */ }
  }
  let count = files.length; const torn = []; const guessed = []; let byEngine = false;
  let envelope = { v: 1, response: { result: 'page' } }; if (r.format === 'zip' && r.entries.some((e) => e.name === '[Content_Types].xml')) { try { const x = await runPhx(msg); envelope = x.envelope; for (const f of x.files) if (/\/(health|missing|relationships)\.json$/.test(f.path)) { files.push({ ...f, path: 'opc/reports/' + f.path.split('/').pop() }); transfer.push(f.bytes); } } catch { /* the files are there without the engine's report */ } }
  let hurt = 0; if (kind === 'tar' && r.verdict === 'damaged' && count) {
    // A TAR has no checksums, but the engine sees where a file is torn and finds what stands behind the damage. What it
    // has put together is read here; it replaces this page's own cut when it holds at least as much.
    try {
      const x = await runPhx({ ...msg, request: { op: 'recover', path: msg.request.path, output: '/out' } }); const made = x.files.find((f) => /\.recovered$/.test(f.path)); const b = made && new Uint8Array(made.bytes); const all = b ? [...goodFiles(b, await checkFile(b, input.name, {}), [])] : []; const part = (g) => /\.partial$/.test(g.path);
      if (all.length >= files.length && all.length) {
        byEngine = true; files.length = transfer.length = 0; count = 0; for (const g of all) { if (part(g)) { hurt++; torn.push(g.name.replace(/\.partial$/, '')); } else count++; files.push({ path: `${kind}/${part(g) ? 'damaged/' : ''}${g.path}`, size: g.bytes.length, bytes: g.bytes.buffer }); transfer.push(g.bytes.buffer); }
        for (const m of (x.envelope.response || {}).members || []) if (m.state === 'header_unproven' && !/^\(member/.test(m.name)) guessed.push(m.name);
      }
    } catch { /* what this page has read is there without it */ }
  } else if (r.verdict === 'damaged') {
    // The parts that are damaged, under names that say so. The page's own list decides which files are intact.
    try { const x = await runPhx({ ...msg, request: { op: 'recover', path: msg.request.path, output: '/out' } }); const inside = x.files.flatMap((f) => (/\.contents\//.test(f.path) ? [{ path: f.path.replace(/^[^/]*\.contents\//, ''), bytes: f.bytes }] : [])); for (const f of inside) if (/\.partial(~\d+)?$/.test(f.path)) { files.push({ path: `${kind}/damaged/${f.path}`, size: f.bytes.byteLength, bytes: f.bytes }); transfer.push(f.bytes); hurt++; } } catch { /* the intact files are there without them */ }
  }
  return { envelope, ms: performance.now() - t0, files, transfer, check: slim(r), take: { files: count, hurt, torn, guessed, byEngine, twins, unlisted: extra, listLost: r.format === 'zip' && !!r.entries.length && !r.indexed } };
}

async function runRar(msg) {
  // UnRAR reads a prepared view of the archive (see rarForReading); the real names come back afterwards.
  const M = await loadUnrar(); const real = new Map(); const plain = new Map(); let known = [];
  const inputs = await Promise.all((msg.inputs || []).map(async ({ name, file }) => { const v = await rarForReading(file); for (const f of v.files) { real.set(f.plain, f.real); if (!plain.has(f.real)) plain.set(f.real, []); plain.get(f.real).push(f.plain); if (!f.dir && !known.some((x) => x.plain === f.plain)) known.push(f); } return { name, file: v.file }; }));
  const names = (list) => [...new Set(list.flatMap((n) => plain.get(n) || [n]))]; const wanted = (msg.selected || []).length ? new Set(names(msg.selected)) : null;
  prepare(M, inputs, false);
  const t0 = performance.now();
  const call = (mode, selected) => {
    const args = [mode, '/in/' + msg.archive, '/out', msg.password || '', selected.join('\n')].map((s) => M.stringToNewUTF8(s));
    try { return JSON.parse(M.UTF8ToString(M._rar_run(...args))); } catch (err) { unrar = null; throw new Error('UnRAR stopped unexpectedly (' + ((err && err.message) || err) + '). It has been restarted — try again.'); } finally { if (unrar) args.forEach((p) => M._free(p)); }
  };
  // With encrypted names the archive cannot be prepared, and UnRAR cuts a name at its first letter outside plain Latin. Each file then
  // gets a number for a name, in the order of the archive's own list, and its real name back afterwards.
  let place = null; const open = M.FS.open;
  if (msg.mode === 'extract' && !known.length) {
    const all = call('list', []).entries || [];
    if (all.some((x) => /[^\x00-\x7f]/.test(x.name))) {
      const cut = all.map((x) => (x.dir ? null : '/out/' + x.name.replace(/\\/g, '/').replace(/[^\x00-\x7f][^]*$/, ''))); let next = 0; place = (name) => { next = Math.max(0, all.findIndex((x) => x.name === name)); }; mkdirp(M.FS, '/out/_vq_');
      M.FS.open = function (path, flags, ...more) { if (typeof path === 'string' && path.startsWith('/out/') && (Number(flags) & 64)) { const k = cut.indexOf(path, next); if (k >= 0) { next = k + 1; real.set(`_vq_/${k}`, all[k].name); path = `/out/_vq_/${k}`; } } return open.call(M.FS, path, flags, ...more); };
      known = all.map((x) => ({ plain: x.name, real: x.name, dir: x.dir }));
    }
  }
  const result = call(msg.mode, wanted ? [...wanted] : []);
  // UnRAR ends at the first damaged file. The files after it are then asked for one by one.
  if (msg.mode !== 'list' && !result.need_password && !result.missing_volume && !(result.entries || []).some((x) => x.result_code === 24)) {
    const key = (x) => x.name; const seen = new Set((result.entries || []).map(key)); const rest = known.filter((f) => !seen.has(f.plain) && (!wanted || wanted.has(f.plain))); const until = performance.now() + 60000;
    for (const f of rest) {
      if (performance.now() > until || (result.archive && result.archive.volume)) break; if (place) place(f.plain); const x = call('extract', [f.plain]); const e = (x.entries || []).find((q) => q.name === f.plain); if (!e) { if (x.need_password || !(x.entries || []).length) break; continue; }
      result.entries.push(e); result.entries_processed = (result.entries_processed || 0) + 1; if (e.result_code) result.entries_failed = (result.entries_failed || 0) + 1; if (msg.mode === 'test') { rmrf(M.FS, '/out'); mkdirp(M.FS, '/out'); }
    }
  }
  const ms = performance.now() - t0; M.FS.open = open;
  if (place) for (const x of result.entries || []) if (x.result_code) for (const [k, name] of real) if (name === x.name && k.startsWith('_vq_/')) try { M.FS.unlink('/out/' + k); } catch { /* UnRAR has not written it */ }
  const out = collect(M, new Set()); for (const f of out.files) f.path = safePath(real.get(f.path) || f.path); for (const x of result.entries || []) x.name = real.get(x.name) || x.name;
  const twice = new Map(); for (const f of out.files) { const n = (twice.get(f.path) || 0) + 1; twice.set(f.path, n); if (n > 1) f.path = f.path.replace(/(\.[^./]*)?$/, (x) => ` (${n})${x}`); }
  release(M);
  let check = null; const one = msg.look && msg.mode !== 'list' && (msg.inputs || []).find((x) => x.name === msg.archive);
  if (one && one.file.size <= MAX_CHECK && !(msg.selected || []).length) { try { check = slim(finishRar(readRar(await readAll(one.file)), result)); } catch { /* UnRAR's answer stands alone */ } }
  return { envelope: { v: 1, response: { result: 'rar', ...result } }, ms, check, ...out };
}

self.onmessage = async (event) => {
  const msg = event.data || {};
  try {
    if (msg.type === 'init') {
      const t0 = performance.now();
      // The browser frees this lock when the worker ends for any reason; that is how the page notices.
      if (msg.lock && navigator.locks) navigator.locks.request(msg.lock, () => new Promise(() => {}));
      await loadPhx();
      self.postMessage({ type: 'ready', id: msg.id, ms: performance.now() - t0 });
    } else if (msg.type === 'run') {
      const r = msg.engine === 'rar' ? await runRar({ ...msg, look: true }) : msg.kind === 'repair' ? await runRepair(msg) : msg.kind === 'take' ? await runTake(msg) : msg.kind === 'wal' ? await runWithWal(msg) : await runPhx(msg);
      const { transfer, ...rest } = r;
      self.postMessage({ type: 'done', id: msg.id, ...rest }, transfer);
    } else if (msg.type === 'check') {
      const t0 = performance.now();
      const report = slim(await lookAt(msg.name, msg.file, msg.volumes, msg.deep));
      self.postMessage({ type: 'done', id: msg.id, check: report, ms: performance.now() - t0 });
    }
  } catch (err) {
    self.postMessage({ type: 'failed', id: msg.id, message: String((err && err.message) || err) });
  }
};
