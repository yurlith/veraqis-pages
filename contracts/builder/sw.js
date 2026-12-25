// Offline copy of the contract builder. Scope: /contracts/builder/ only.
// It keeps a fixed list of this page's own files and nothing else: no form values, no files of the visitor.
// Fresh files win: the network is asked first, the copy answers only when there is no connection.
const CACHE = 'veraqis-builder-v1';
const FILES = ['/contracts/builder/', '/contracts/builder/ru/', '/assets/veraqis.css', '/assets/explore.css', '/assets/favicon.svg', '/assets/contracts/builder.css', '/assets/contracts/noscript.css', '/assets/contracts/app.js', '/assets/contracts/core.js', '/assets/contracts/templates.json', '/assets/contracts/ton.json', '/assets/contracts/check.py',
  ...['FileProof', 'SafeDeal', 'PayInParts', 'TimeCapsule', 'OpenToken'].map(n => `/assets/contracts/verify/${n}.json`)];
const ours = new Set(FILES);
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(async f => { try { const r = await fetch(f, { cache: 'reload' }); if (r.ok) await c.put(f, r); } catch { /* the next visit fills it */ } }))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('veraqis-builder-') && k !== CACHE) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || !ours.has(u.pathname)) return;
  e.respondWith((async () => { const c = await caches.open(CACHE); try { const r = await fetch(e.request); if (r.ok) c.put(u.pathname, r.clone()); return r; } catch { return (await c.match(u.pathname)) ?? Response.error(); } })());
});
