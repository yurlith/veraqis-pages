// VERAQIS Code — Python: CPython compiled to WebAssembly (Pyodide), loaded from this site into a module worker.
// Why it may run although the page forbids WebAssembly: a worker loaded from its own address does not inherit the page's
// Content-Security-Policy, it gets the one its own response carries, and the server sends none. In exchange the worker is
// closed from the inside (guard.js) as soon as Python has started, before any code of the learner arrives.
import { lock } from './guard.js';
import { createSink } from './sink.js';
import { PYTHON } from './python.js';

const BASE = new URL(PYTHON.base, import.meta.url).href;
let port = null, send = () => {}, sink = null, py = null, program = null, watch = null;
let lines = [], rest = null;      // what input() reads
const fail = (why, detail) => { send({ t: 'fail', why, detail: String(detail?.message ?? detail ?? '') }); };

// ---- loading, with progress in bytes
let done = 0, told = 0;
function progress(n) {
  done += n; const now = performance.now();
  if (now - told > 80 || done >= PYTHON.total) { told = now; send({ t: 'load', done: Math.min(done, PYTHON.total), total: PYTHON.total }); }
}
async function count(body) { const r = body.getReader(); for (;;) { const { done: end, value } = await r.read(); if (end) return; progress(value.length); } }

async function load() {
  const { fetch, WebAssembly } = globalThis, stream = WebAssembly.instantiateStreaming;
  // The addresses carry the version, so a stored copy never goes stale: 'force-cache' takes it without asking the server.
  globalThis.fetch = async (url, options) => {
    let r; try { r = await fetch(url, { ...options, cache: 'force-cache' }); } catch (e) { fail('network', e); throw e; }
    if (!r.ok) { fail('network', `${r.status} ${url}`); throw new Error(`HTTP ${r.status}`); }
    count(r.clone().body).catch((e) => fail('network', e));
    return r;
  };
  WebAssembly.instantiateStreaming = async (source, imports) => {
    const r = await source, spare = r.clone();
    try { return await stream.call(WebAssembly, r, imports); } catch (e) {
      if (!(e instanceof TypeError)) { fail('wasm', e); throw e; }
      try { return await WebAssembly.instantiate(await spare.arrayBuffer(), imports); } catch (e2) { fail('wasm', e2); throw e2; }      // a server that sends the wrong content type
    }
  };
  const module = (name) => import(BASE + name).then((m) => { progress(PYTHON.files[name]); return m; }, (e) => { fail('network', e); throw e; });
  const asm = module('pyodide.asm.mjs'); asm.catch(() => {});
  const harness = fetch(new URL('./harness.py', import.meta.url)).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); }); harness.catch((e) => fail('network', e));
  const { loadPyodide } = await module('pyodide.mjs');
  py = await loadPyodide({
    indexURL: BASE, packageBaseUrl: BASE, stdLibURL: `${BASE}python_stdlib.zip?${PYTHON.stdlib}`, createPyodideModule: async (settings) => (await asm).default(settings),
    jsglobals: {},                                                        // what Python's `import js` would see: nothing
    lockFileContents: { info: { abi_version: '2026_0', arch: 'wasm32', platform: 'emscripten_5_0_3', version: PYTHON.pyodide, python: PYTHON.version }, packages: {} },      // no packages are hosted
    env: { HOME: '/home/user', LANG: 'en_US.UTF-8' }, fullStdLib: false,
  });
  const decoder = () => new TextDecoder('utf-8'), out = decoder(), err = decoder(), utf8 = new TextEncoder();
  py.setStdout({ write: (b) => { sink.write('out', out.decode(b, { stream: true })); return b.length; }, fsync: () => sink.flush() });
  py.setStderr({ write: (b) => { sink.write('err', err.decode(b, { stream: true })); return b.length; }, fsync: () => sink.flush() });
  py.setStdin({ read: (b) => {      // one line per call, echoed the moment the program reads it
    if (!rest) { if (!lines.length) return 0; const l = `${lines.shift()}\n`; sink.write('in', l); rest = utf8.encode(l); }
    const n = Math.min(b.length, rest.length); b.set(rest.subarray(0, n)); rest = n < rest.length ? rest.subarray(n) : null; return n;
  } });
  const { FS } = py, pause = FS.makedev(90, 0), cell = new Int32Array(new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true }).buffer);
  FS.registerDevice(pause, { open: (s) => { s.seekable = false; }, close() {}, write(_, data, from, length) {      // time.sleep() without keeping the processor busy
    sink.flush(); Atomics.wait(cell, 0, 0, 1000 * Number(new TextDecoder().decode(data.slice(from, from + length)))); return length;
  } });
  FS.mkdev('/dev/pause', pause);
  const ns = py.toPy({ __name__: 'runner' });
  py.runPython(await harness, { globals: ns, filename: 'runner.py' });
  py.unregisterJsModule('js'); py.unregisterJsModule('pyodide_js');
  ns.get('prepare')(); program = ns.get('run'); watch = ns.get('watch');
}

addEventListener('message', async function first(ev) {
  if (port || !ev.ports[0]) return;
  port = ev.ports[0]; send = port.postMessage.bind(port); sink = createSink(send);
  try { await load(); } catch (e) { fail('start', e); return; }
  const native = console, quiet = (k) => (...a) => native[k]('%s', a.map(String).join(' '));      // Pyodide's own diagnostics, as plain text
  const heap = () => py._module.HEAPU8.length;
  try { lock({ console: { log: quiet('log'), info: quiet('info'), debug: quiet('debug'), warn: quiet('warn'), error: quiet('error') } }); } catch (e) { fail('sandbox', e); return; }
  port.onmessage = ({ data: { code, check, stdin, steps } }) => {
    sink.reset(); lines = [...stdin]; rest = null;
    send({ t: 'started' }); const t0 = performance.now();
    let result; try { result = JSON.parse(steps ? watch(code, check, steps.at) : program(code, check)); } catch (e) { sink.flush(); fail('crash', e); return; }
    sink.flush();
    send({ t: 'done', ms: performance.now() - t0, ...result, stdout: sink.text, heavy: heap() > 400e6 });      // memory never shrinks: the page replaces a heavy worker
  };
  send({ t: 'ready' });
});
