// VERAQIS Code — starts programs in a worker and stops them. One worker for Python (kept between runs, it takes a second to
// start), a fresh one for every JavaScript run. A program is stopped by ending its worker: that always works, also for
// `while True`. Everything a worker sends is treated as text from a stranger.
import { LIMIT } from './sink.js';

const FILES = { py: './py-worker.js', js: './js-worker.js' };
const text = (v, max = 8000) => (typeof v === 'string' ? v.slice(0, max) : '');
const error = (e) => (e && typeof e === 'object' ? { name: text(e.name, 80), kinds: Array.isArray(e.kinds) ? e.kinds.slice(0, 12).map((k) => text(k, 80)) : [text(e.name, 80)], subject: text(e.subject, 200), message: text(e.message, 2000), trace: text(e.trace), line: Number.isInteger(e.line) ? e.line : 0, col: Number.isInteger(e.col) ? e.col : 0 } : null);

/**
 * onStatus(state, info): 'loading' {done, total} | 'starting' | 'running' | 'idle'
 * onOutput(parts): [[stream, text], …], stream is 'out', 'err' or 'in' (a line read by input()); both can also be given to run()
 * run(code, { stdin: [lines], check: JSON text of a task's check, timeoutMs, helpers }) resolves to { status, ms, error, cases, missing, exit, stdout, why }, status is one of
 *   'ok' | 'error' | 'timeout' | 'limit' (printed too much) | 'stopped' | 'failed' (the language could not start; see why)
 */
export function createRunner({ lang, timeoutMs = 10_000, onStatus = () => {}, onOutput = () => {} }) {
  let live = null;            // { worker, port, ready: Promise }
  let job = null, queue = Promise.resolve(), gone = false, wasReady = false;

  function open() {
    const worker = new Worker(new URL(FILES[lang], import.meta.url), { type: 'module' }), { port1: port, port2 } = new MessageChannel();
    const w = { worker, port, up: false };
    w.ready = new Promise((resolve, reject) => {
      const no = (why, detail) => { const e = new Error(detail || why); e.why = why; reject(e); if (live === w) close(); if (job && job.w === w) job.end({ status: 'failed', why, detail }); };
      worker.onerror = (e) => { e.preventDefault?.(); no('script', e.message); };
      port.onmessage = ({ data: m }) => {
        if (!m || typeof m !== 'object') return;
        if (m.t === 'ready') { w.up = true; wasReady = true; resolve(w); } else if (m.t === 'fail') no(text(m.why, 40), text(m.detail, 500));
        else if (m.t === 'load') { if (job && !w.up && Number.isFinite(m.done) && Number.isFinite(m.total)) job.say(m.done >= m.total ? 'starting' : 'loading', { done: m.done, total: m.total }); }
        else if (job && job.w === w) job.receive(m);
      };
    });
    w.ready.catch(() => {});
    worker.postMessage(null, [port2]);
    return w;
  }
  function close() { if (live) { live.port.onmessage = null; live.port.close(); live.worker.terminate(); live = null; } }

  async function start(code, { stdin = [], check = null, timeoutMs: limit = timeoutMs, helpers = false, steps = null, onStatus: say = onStatus, onOutput: print = onOutput } = {}) {
    if (gone) return { status: 'stopped' };
    let timer = 0, chars = 0;
    const result = new Promise((resolve) => {
      job = {
        w: null, say,
        end(r) {
          clearTimeout(timer); const w = job.w; job = null;
          const keep = lang === 'py' && (r.status === 'ok' || r.status === 'error') && !r.heavy;
          if (!keep && live && (live === w || !w)) close();
          if (!keep && lang === 'py' && wasReady && !gone && r.status !== 'failed' && document.visibilityState !== 'hidden') live = open();      // be ready again by the time the code is fixed
          delete r.heavy; say('idle'); resolve(r);
        },
        receive(m) {
          if (m.t === 'started') { say('running'); timer = setTimeout(() => job?.end({ status: 'timeout', limit }), limit); }
          else if (m.t === 'out' && Array.isArray(m.parts)) {
            const parts = m.parts.filter((p) => Array.isArray(p) && typeof p[1] === 'string' && ['out', 'err', 'in'].includes(p[0]));
            for (const p of parts) chars += p[1].length;
            if (chars > LIMIT * 1.1) { this.end({ status: 'limit' }); return; }
            print(parts);
          } else if (m.t === 'limit') this.end({ status: 'limit' });
          else if (m.t === 'done') {
            const cases = Array.isArray(m.cases) ? m.cases.slice(0, 200).map((c) => ({ call: text(c?.call), want: text(c?.want), got: typeof c?.got === 'string' ? text(c.got) : null, ok: c?.ok === true, error: error(c?.error) })) : [];
            const e = error(m.error), exit = typeof m.exit === 'string' ? text(m.exit) : null;
            const seen = steps && Array.isArray(m.steps) ? { steps: JSON.parse(JSON.stringify(m.steps)).slice(0, 400), more: m.more === true, call: text(m.call, 300) } : {};
            this.end({ ...seen, status: e || exit !== null ? 'error' : 'ok', ms: Number(m.ms) || 0, error: e, exit, missing: m.missing === true, cases, stdout: text(m.stdout, LIMIT), heavy: m.heavy === true });
          }
        },
      };
    });
    const me = job; say('starting');
    try { live ??= open(); } catch (e) { me.end({ status: 'failed', why: 'script', detail: e.message }); return result; }
    me.w = live;      // not awaited: a worker that is stopped while it starts never answers
    live.ready.then((w) => { if (job === me) w.port.postMessage({ code: String(code), check, stdin: stdin.map(String), helpers, steps }); }, () => { /* reported through job.end */ });
    return result;
  }

  return {
    lang,
    get busy() { return !!job; },
    /** Python is in memory: the next run starts at once. */
    get warm() { return !!live && live.up; },
    run(code, options) { const r = queue.then(() => start(code, options)); queue = r.catch(() => {}); return r; },
    stop() { job?.end({ status: 'stopped' }); },
    dispose() { gone = true; job?.end({ status: 'stopped' }); close(); },
  };
}
