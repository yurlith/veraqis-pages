// VERAQIS Code — the sandbox. Called once inside a worker, after the language is loaded and before any code of the
// learner runs. It takes away every way out of the worker: network, storage, other contexts, and turning text into code.
//
// An allowlist, not a list of bad names: whatever is not named here goes, including interfaces browsers add later. And it
// is applied to every object on the prototype chain: in Chrome `fetch`, `caches`, `indexedDB`, `navigator`, `importScripts`
// and the timers sit on WorkerGlobalScope.prototype, so deleting them from the global object alone would leave them one
// Object.getPrototypeOf() away.
//
// `import()` is syntax and cannot be removed. What can be removed is every way to compile new code: eval, Function, the
// constructors hidden behind async and generator functions, and setTimeout with a string. js-worker.js also refuses source
// text that contains an import call before it compiles it.

const words = (s) => s.trim().split(/\s+/);
const LANGUAGE = words(`AggregateError Array ArrayBuffer AsyncDisposableStack Atomics BigInt BigInt64Array BigUint64Array Boolean DataView Date
  DisposableStack Error EvalError FinalizationRegistry Float16Array Float32Array Float64Array Infinity Int16Array Int32Array Int8Array Intl Iterator
  JSON Map Math NaN Number Object Promise Proxy RangeError ReferenceError Reflect RegExp Set SharedArrayBuffer String SuppressedError Symbol
  SyntaxError Temporal TypeError URIError Uint16Array Uint32Array Uint8Array Uint8ClampedArray WeakMap WeakRef WeakSet WebAssembly decodeURI
  decodeURIComponent encodeURI encodeURIComponent escape globalThis isFinite isNaN parseFloat parseInt undefined unescape`);
// Helpers that reach nothing outside the worker: `crypto` computes digests and random numbers, `URL` only parses.
const HELPERS = words(`AbortController AbortSignal DOMException TextDecoder TextEncoder URL URLSearchParams atob btoa clearInterval clearTimeout
  crypto queueMicrotask structuredClone`);
// Replaced by safe versions, so the native ones have to go from every level as well.
const REPLACED = ['Function', 'eval', 'setTimeout', 'setInterval', 'performance', 'console'];

// Must be gone. If a browser does not let one of them go, no code runs at all.
export const FORBIDDEN = words(`fetch XMLHttpRequest WebSocket WebSocketStream EventSource WebTransport importScripts Worker SharedWorker indexedDB
  caches BroadcastChannel MessageChannel MessagePort navigator postMessage FontFace fonts Notification RTCPeerConnection Request Response Blob File
  FileReaderSync webkitRequestFileSystem webkitRequestFileSystemSync webkitResolveLocalFileSystemURL webkitResolveLocalFileSystemSyncURL OffscreenCanvas
  ShadowRealm cookieStore localStorage sessionStorage location self close`);

function levels() {      // the global object and the prototypes that carry its functions; EventTarget and Object are shared and harmless
  const out = [globalThis];
  for (let o = Object.getPrototypeOf(globalThis); o && o !== Object.prototype && !Object.prototype.hasOwnProperty.call(o, 'addEventListener'); o = Object.getPrototypeOf(o)) out.push(o);
  return out;
}
const refuse = () => { throw new EvalError('Turning text into code is switched off in this sandbox'); };
const FUNCTIONS = [['Function', function () {}], ['AsyncFunction', async () => {}], ['GeneratorFunction', function* () {}], ['AsyncGeneratorFunction', async function* () {}]];

/** Locks the global scope for good. Returns the native compilers, which from now on exist only in the caller's closure. */
export function lock({ console: ownConsole }) {
  const native = { Function, AsyncFunction: (async () => {}).constructor, setTimeout, setInterval, performance };
  const allowed = new Set([...LANGUAGE, ...HELPERS]);
  for (const o of levels()) for (const k of Reflect.ownKeys(o)) if (!allowed.has(k)) Reflect.deleteProperty(o, k);
  for (const k of FORBIDDEN) if (k in globalThis) Reflect.defineProperty(globalThis, k, { value: undefined, writable: false, configurable: false });      // a browser may bring a deleted name back

  const define = (k, value) => Object.defineProperty(globalThis, k, { value, writable: true, configurable: true, enumerable: false });
  for (const [name, sample] of FUNCTIONS) {
    const proto = Object.getPrototypeOf(sample);
    const Fake = function () { refuse(); };
    Object.defineProperty(Fake, 'name', { value: name });
    Object.defineProperty(Fake, 'prototype', { value: proto, writable: false });         // `f instanceof Function` keeps working
    Object.defineProperty(proto, 'constructor', { value: Fake, writable: false, configurable: false, enumerable: false });
    if (name === 'Function') define('Function', Fake);
  }
  const fakeEval = () => refuse(); Object.defineProperty(fakeEval, 'name', { value: 'eval' }); define('eval', fakeEval);
  const timer = (start) => (f, ms, ...args) => { if (typeof f !== 'function') refuse(); return start(f, ms, ...args); };
  define('setTimeout', timer(native.setTimeout)); define('setInterval', timer(native.setInterval));
  const clock = native.performance; define('performance', Object.freeze({ now: () => clock.now(), timeOrigin: clock.timeOrigin }));
  define('console', ownConsole);
  // A blob: address made here belongs to this site: pasted into the address bar it would open as a page of ours.
  delete URL.createObjectURL; delete URL.revokeObjectURL;

  const left = leaks();
  if (left.length) throw new Error('The sandbox could not be closed: ' + left.join(', '));
  return { Function: native.Function, AsyncFunction: native.AsyncFunction };
}

/** What is still reachable that must not be. An empty list means the sandbox is closed. */
export function leaks() {
  const bad = [];
  for (const k of FORBIDDEN) { let v; try { v = globalThis[k]; } catch { v = true; } if (v !== undefined) bad.push(k); }
  levels().forEach((o, i) => { if (i) for (const k of REPLACED) if (Object.prototype.hasOwnProperty.call(o, k)) bad.push(`native ${k}`); });
  if (URL.createObjectURL) bad.push('URL.createObjectURL');
  const works = (f) => { try { f(); return true; } catch { return false; } };
  if (works(() => (0, globalThis.eval)('1'))) bad.push('eval');
  for (const [name, f] of [...FUNCTIONS, ['class', class {}]]) if (works(() => f.constructor('return 1')) || works(() => Reflect.construct(f.constructor, ['return 1']))) bad.push(name);
  return bad;
}

/** The line of an import call in JavaScript source, 0 if there is none. `import` cannot be written with escapes, so looking at the
 *  text is enough; to stay on the safe side the search does not skip strings and comments. */
export function importCall(code) {
  const m = /(^|[^\w$])import\b\s*(?:[(.]|\/[/*]|<!--|-->)/.exec(code);
  return m ? code.slice(0, m.index + m[1].length).split('\n').length : 0;
}
