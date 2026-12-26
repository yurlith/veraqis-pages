// Runs the unchanged Solidity compiler (GPL-3.0, see /assets/contracts/check/solc/). It is loaded only when the visitor asks for it
// and then kept in the browser's own store, so that the page also works without a connection.
const URL_ = '/assets/contracts/check/solc/soljson-0.8.39.js', SIZE = 10925760, SHA = '90e9187293b8beac835a1e4809dd1d0b4d504965f3a6a84402d71ca7aed2b8c3', STORE = 'veraqis-check-compiler-1'; let ready = null;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function bytes() {
  let store = null; try { store = await caches.open(STORE); const old = await store.match(URL_); if (old) { postMessage({ ev: 'have' }); return new Uint8Array(await old.arrayBuffer()); } } catch { store = null; }
  const r = await fetch(URL_); if (!r.ok) throw Error('download ' + r.status); const parts = [], reader = r.body.getReader(); let got = 0, said = 0; for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; if (got - said > 200000) { said = got; postMessage({ ev: 'load', got, size: SIZE }); } }
  const all = new Uint8Array(got); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } if (self.crypto?.subtle && hex(await crypto.subtle.digest('SHA-256', all)) !== SHA) throw Error('download damaged');
  try { await store?.put(URL_, new Response(all, { headers: { 'Content-Type': 'text/javascript' } })); } catch { /* no room: it works, only not without a connection */ } return all;
}
async function open() { const b = await bytes(); postMessage({ ev: 'start' }); const u = URL.createObjectURL(new Blob([b], { type: 'text/javascript' })); importScripts(u); URL.revokeObjectURL(u); const M = self.Module; if (!M.calledRun && !M._solidity_compile) await new Promise((ok) => { M.onRuntimeInitialized = ok; }); return { compile: M.cwrap('solidity_compile', 'string', ['string', 'number', 'number']), reset: M.cwrap('solidity_reset', null, []) }; }
onmessage = async ({ data: { id, text } }) => { try { ready ||= open(); const m = await ready, out = m.compile(text, 0, 0); m.reset(); postMessage({ id, out }); } catch (e) { ready = null; postMessage({ id, error: String(e.message || e) }); } };
