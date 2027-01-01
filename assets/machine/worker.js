// One computer in a thread of its own, so that the page stays quick. Messages in: boot, type, frame, link. Messages out: up, text, frame, fault.
import { unpack, wake } from './image.js';
let M = null, timer = 0, queued = false; const ch = new MessageChannel(), W = globalThis;
const turn = () => { queued = false; try { const z = M.work(10); if (z === 0) soon(); else if (z !== Infinity) timer = setTimeout(soon, z); } catch (e) { W.postMessage({ k: 'fault', why: String(e?.message || e) }); } }, soon = () => { clearTimeout(timer); if (!queued) { queued = true; ch.port2.postMessage(0); } }; ch.port1.onmessage = turn;
W.onmessage = async ({ data: d }) => { try {
  if (d.k === 'boot') { const raw = await unpack(d.file); M = wake(raw, { out: (line, bytes) => W.postMessage({ k: 'text', line, bytes }, [bytes.buffer]), frame: (card, f) => W.postMessage({ k: 'frame', card, f }, [f.buffer]) }); d.cards.forEach((c, i) => M.card(i, c.mac, c.up)); W.postMessage({ k: 'up' }); }
  else if (!M) return; else if (d.k === 'type') M.type(d.line, d.bytes); else if (d.k === 'frame') M.receive(d.card, d.f); else if (d.k === 'link') M.link(d.card, d.up); soon();
} catch (e) { W.postMessage({ k: 'fault', why: String(e?.message || e) }); } };
