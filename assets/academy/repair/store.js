// The archive the page is working on, and the line to the worker. Scenes listen with on(); emit() tells them what has changed.
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }), waiting = new Map(); let id = 0;
worker.onmessage = ({ data: m }) => { const w = waiting.get(m.id); if (!w) return; if (m.frame) return w.frame?.(m.frame); waiting.delete(m.id); if ('failed' in m) w.no(new Error(m.failed)); else w.yes(m.done); };
worker.onerror = (e) => { for (const w of waiting.values()) w.no(new Error(e.message || 'worker')); waiting.clear(); job.broken = true; emit('broken'); };
export const ask = (cmd, x = {}, frame, move) => new Promise((yes, no) => { waiting.set(++id, { yes, no, frame }); worker.postMessage({ id, cmd, ...x }, move); });

/** list: what the worker found in the archive. member: the damaged file in work. search, ordinary, fixed: results for that file. */
export const job = { name: '', kind: '', list: null, member: null, search: null, ordinary: null, fixed: null, broken: false };
const ears = []; export const on = (fn) => ears.push(fn), emit = (what) => ears.forEach((f) => f(what));
export function take(list, name, kind = job.kind) {
  Object.assign(job, { list, name, kind, search: null, ordinary: null, fixed: null, member: (list.members || []).find((m) => m.status === 'bad' && !m.reason) || (list.members || []).find((m) => m.status === 'bad' || m.status === 'copy') || null }); emit('archive');
}
export function choose(m) { Object.assign(job, { member: m, search: null, ordinary: null, fixed: null }); emit('archive'); }
