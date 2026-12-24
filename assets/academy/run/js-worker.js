// VERAQIS Code — runs one JavaScript program and ends. The page starts a fresh worker for every run, so nothing is left over.
// The scope is locked (guard.js) before the program's text arrives. The page talks to this worker through a private port that
// the program cannot reach.
import { lock, importCall } from './guard.js';
import { createSink } from './sink.js';
import { createConsole, inspect, isError } from './inspect.js';
import { unbalanced } from './highlight.js';

const FILE = 'main.js', PROBE = '__check__';
let send = () => {}, sink = null, port = null, finished = false, failure = null, offset = 0;
const { setTimeout: later, reportError: report, crypto: cryptoNative } = globalThis;

// Where in the program did it happen? Chrome: "at add (main.js:7:12)", Firefox: "add@… > Function:7:12".
const FRAME = /(?:main\.js|> Function):(\d+):(\d+)/;
function frames(stack) {
  const out = [];
  for (const l of String(stack || '').split('\n')) {
    const m = FRAME.exec(l); if (!m) continue;
    const name = (/^\s*at (?:async )?(?:new )?([\w$.<>]+) \(/.exec(l) || /^([\w$.]+)@/.exec(l) || [])[1] || '';
    out.push({ name: /^(eval|anonymous|Object\.<anonymous>|Object\.eval|Object\.anonymous)$/.test(name) ? '' : name.replace(/^Object\./, ''), line: Number(m[1]) - offset, col: Number(m[2]) });
  }
  return out;
}
const stackText = (e) => {
  const head = Error.prototype.toString.call(e), f = typeof e.stack === 'string' ? frames(e.stack) : [];
  return head + f.map((x) => `\n    at ${x.name ? `${x.name} (${FILE}:${x.line}:${x.col})` : `${FILE}:${x.line}:${x.col}`}`).join('');
};
const show = (v, more) => { const s = inspect(v, { stackOf: stackText, ...more }); return s.length > 600 ? `${s.slice(0, 600)}…` : s; };

/** An error as plain data for the page. */
function describe(e, at) {
  if (!isError(e)) return { name: '', message: show(e), trace: `Uncaught ${show(e)}`, line: at?.line || 0, col: at?.col || 0 };
  const f = frames(e.stack), line = at?.line || f[0]?.line || (e.name === 'SyntaxError' && Number(e.lineNumber ?? e.line) - offset) || 0;
  return { name: String(e.name), message: String(e.message), trace: stackText(e), line: line > 0 ? line : 0, col: at?.col || f[0]?.col || 0 };
}

// ---- before the lock: the only two events this worker listens to
let lastErrorAt = null;
addEventListener('error', (ev) => {
  ev.preventDefault(); lastErrorAt = { line: ev.lineno - offset, col: ev.colno };
  if (!quietly) { failure ??= describe(ev.error ?? ev.message, frames(ev.error?.stack).length ? null : lastErrorAt); settle(); }
});
addEventListener('unhandledrejection', (ev) => { ev.preventDefault(); failure ??= describe(ev.reason); settle(); });
let quietly = false;
// The engine knows the line of a syntax error but does not put it on the error object; the 'error' event has it.
const placeOf = (e) => { if (!report) return null; quietly = true; lastErrorAt = null; try { report(e); } catch { /* no reportError */ } quietly = false; return lastErrorAt && lastErrorAt.line > 0 ? lastErrorAt : null; };

addEventListener('message', function first(ev) {
  if (port || !ev.ports[0]) return;
  port = ev.ports[0]; send = port.postMessage.bind(port); sink = createSink(send);
  let started = false; port.onmessage = (m) => { if (!started) { started = true; start(m.data); } };
  let native; try { native = lock({ console: createConsole((s, t) => sink.write(s, t), { stackOf: stackText }) }); } catch (e) { send({ t: 'fail', why: 'sandbox', detail: e.message }); return; }
  compile = (args, body) => native.Function(...args, body); compileAsync = (args, body) => native.AsyncFunction(...args, body);
  try { compile([], `\nthrow new Error()\n//# sourceURL=${FILE}`)(); } catch (e) { const m = FRAME.exec(e.stack || ''); offset = m ? Number(m[1]) - 2 : 0; }      // lines the engine adds above the text
  track(); send({ t: 'ready' });
});
let compile, compileAsync;

// ---- a program is over when its last statement, its timers and its digests are done
let open = 0, mainDone = false, settle = () => {};
function track() {
  const timers = new Map(), { setTimeout, clearTimeout, setInterval, clearInterval } = globalThis;
  const put = (k, value) => Object.defineProperty(globalThis, k, { value, writable: true, configurable: true, enumerable: false });
  const needFunction = (f) => { if (typeof f !== 'function') throw new TypeError('The "callback" argument must be of type function'); };
  put('setTimeout', (f, ms, ...a) => { needFunction(f); const id = setTimeout(() => { timers.delete(id); try { f(...a); } finally { open--; settle(); } }, ms); timers.set(id, 1); open++; return id; });
  put('setInterval', (f, ms, ...a) => { needFunction(f); const id = setInterval(f, ms, ...a); timers.set(id, 1); open++; return id; });
  const drop = (native) => (id) => { native(id); if (timers.delete(id)) { open--; settle(); } };
  put('clearTimeout', drop(clearTimeout)); put('clearInterval', drop(clearInterval));
  if (cryptoNative) {
    const subtle = {}; if (cryptoNative.subtle) for (const k of ['digest', 'encrypt', 'decrypt', 'sign', 'verify', 'generateKey', 'importKey', 'exportKey', 'deriveBits', 'deriveKey']) {
      subtle[k] = (...a) => { open++; return cryptoNative.subtle[k](...a).finally(() => { open--; settle(); }); };
    }
    put('crypto', { subtle, getRandomValues: (a) => cryptoNative.getRandomValues(a), randomUUID: () => cryptoNative.randomUUID() });
  }
}

// ---- comparing answers: the same rule, word for word, as in tools/check_code_tasks.py
const _eq = (a, b) => Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => _eq(x, b[i])) : typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)) : typeof a === 'bigint' ? Number(a) === b : (a && b && typeof a === 'object') ? JSON.stringify(a) === JSON.stringify(b) : a === b;

function start({ code, check: raw, stdin, helpers }) {
  const check = raw ? JSON.parse(raw) : null, cases = []; let ms = 0, find = null;
  const finish = () => {
    if (finished) return; finished = true; sink.flush();
    send({ t: 'done', ms, error: failure, cases, missing, stdout: sink.text });
  };
  let missing = false;
  const t0 = performance.now(), { performance: clock } = globalThis;
  settle = () => {
    if (finished) return;
    if (failure) return finish();
    if (mainDone && open === 0) later(() => later(() => { if (failure || open === 0) finish(); }, 4));      // the browser reports a rejected promise a moment later
  };

  if (helpers) {      // the playground adds two words Python learners expect; tasks run plain JavaScript, as the checker does
    const lines = [...stdin], put = (k, value) => Object.defineProperty(globalThis, k, { value, writable: true, configurable: true, enumerable: false });
    put('print', (...a) => console.log(...a));
    put('input', (prompt = '') => {
      sink.write('out', String(prompt));
      if (!lines.length) { const e = new Error('input() found no more lines'); e.name = 'EOFError'; throw e; }
      const l = lines.shift(); sink.write('in', `${l}\n`); return l;
    });
  }

  const at = importCall(code);
  if (at) { failure = { name: 'ImportBlocked', message: 'import() is switched off here', trace: 'import() is switched off here', line: at, col: 0 }; send({ t: 'started' }); finish(); return; }
  // The function under test is looked up inside the program's own scope, as the checker does. The look-up stands on the first
  // line, so line numbers stay right. In a task something always stands before the program, as in the checker's file.
  const fn = check?.fn;
  if (fn !== undefined && !/^[\w$]+(\.[\w$]+)*$/.test(fn)) throw new Error('bad check');
  const magic = /([#@][ \t]*source)(?=(?:Mapping)?URL\s*=)/g;                              // the program must not rename itself or make developer tools fetch a source map
  const body = `${check ? (fn ? `${PROBE}(()=>${fn});` : ';') : ''}${code.replace(magic, '$1_')}\n//# sourceURL=${FILE}`;
  let program, wait = false;
  try { program = compile([PROBE], body); } catch (e) {
    let shown = e;
    if (/\bawait\b/.test(code)) try { program = compileAsync([PROBE], body); wait = true; } catch (e2) { shown = e2; }
    if (!program) {
      const place = placeOf(shown), lost = unbalanced('js', code);
      failure = describe(shown, place);
      if (lost && (!place || place.line > code.split('\n').length || /end of (input|script)|unexpected (eof|end)/i.test(shown.message))) {      // a missing bracket is noticed only behind the last line: point at its partner
        Object.assign(failure, { subject: `${lost.open ? 'unclosed' : 'extra'} ${lost.ch}`, line: lost.line, col: 0 });
        if (lost.open) { failure.message = 'Unexpected end of input'; failure.trace = 'SyntaxError: Unexpected end of input'; }
      }
      send({ t: 'started' }); finish(); return;
    }
  }

  const checks = () => {
    if (failure || fn === undefined) return;
    for (const [args, want] of check.cases) {
      const row = { call: `${fn}(${args.map((x) => show(x)).join(', ')})`, want: show(want), ok: false };
      try {
        let f; try { f = find(); } catch { missing = true; }
        if (missing || typeof f !== 'function') { missing = true; return; }
        const got = f(...JSON.parse(JSON.stringify(args))); row.got = show(got); row.ok = _eq(got, want);
      } catch (e) { row.error = describe(e); }
      cases.push(row);
    }
  };
  const ended = (e) => { if (e !== undefined) failure ??= describe(e.reason); if (!failure) checks(); mainDone = true; ms = clock.now() - t0; settle(); };
  send({ t: 'started' });
  try {
    const r = program.call({}, (f) => { find ??= f; });
    if (wait) r.then(() => ended(), (reason) => ended({ reason })); else ended();
  } catch (reason) { ended({ reason }); }
}
