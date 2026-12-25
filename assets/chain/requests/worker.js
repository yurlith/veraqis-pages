// The network behind /chain/requests/. It lives in this worker and is kept in the browser's own storage (IndexedDB), so that
// your contracts are still there tomorrow. Only blocks and the seed of the open test keys are kept.
import { Live } from '../app/live.js';
import { readCommit, writeCommit } from '../core/block.js';
import { Reader, Writer } from '../core/bytes.js';

const OPTIONS = { wallets: 3, blockMs: 3000, delay: [120, 380], timeouts: { propose: 2200, vote: 1100, step: 700, repeat: 2000 } }, KEEP = 250;
const ask = (r) => new Promise((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
let db = null, live = null, last = 0, count = 0; const box = (mode) => db.transaction('chain', mode).objectStore('chain');
async function stored() { try { const o = indexedDB.open('veraqis-requests', 1); o.onupgradeneeded = () => o.result.createObjectStore('chain'); db = await ask(o); const meta = await ask(box('readonly').get('meta')); if (!meta || meta.v !== 1) return null; const keys = (await ask(box('readonly').getAllKeys())).filter((k) => typeof k === 'number'); if (keys.length > KEEP || keys.some((k, i) => k !== i + 1)) return null; return { meta, blocks: (await ask(box('readonly').getAll())).slice(0, keys.length) }; } catch { db = null; return null; } }
const say = (m) => postMessage(m);
async function open(fresh) {
  const old = fresh ? null : await stored(); if (!db) await stored(); if (live) { live.running = false; while (live.busy) await new Promise((r) => setTimeout(r, 5)); } const next = new Live({}); let kept = 0;
  if (old) { try { await next.open({ ...OPTIONS, seedBytes: old.meta.seed, start: old.meta.start, blocks: old.blocks.map((b) => { const r = new Reader(b.commit); return { raw: b.raw, commit: readCommit(r) }; }) }); kept = old.blocks.length; } catch { kept = -1; } }
  if (!kept || kept < 0) { const seed = crypto.getRandomValues(new Uint8Array(32)), start = Date.now(); await next.open({ ...OPTIONS, seedBytes: seed, start }); if (db) try { await ask(box('readwrite').clear()); await ask(box('readwrite').put({ v: 1, seed, start }, 'meta')); } catch { db = null; } }
  next.saved = (raw, commit) => { const w = new Writer(); writeCommit(w, commit); if (db) try { box('readwrite').put({ raw, commit: w.done() }, next.top); } catch { /* storage full or closed: the network goes on without it */ } }; live = next; last = performance.now(); return { kept: Math.max(0, kept), broken: kept < 0 };
}
setInterval(async () => { if (!live) return; const now = performance.now(), ms = Math.min(now - last, 1000); last = now; if (live.running) await live.tick(ms); else if (!live.busy) live.skip(ms); if (live && live.top !== count) { count = live.top; say({ height: live.top, resting: !live.running }); } else if (live && !live.running) say({ height: live.top, resting: true }); }, 60);
onmessage = async ({ data }) => { try { if (data.open) { const r = await open(data.open === 'fresh'); say({ id: data.id, ok: r }); return; } say({ id: data.id, ok: await live.rpc.text(data.text, (sub, result) => say({ sub, result })) }); } catch (e) { say({ id: data.id, bad: String(e?.message || e) }); } };
