// VERAQIS Studio — service worker.
//
// Allowlist caching only. This worker knows the exact list of application files
// it may cache and refuses everything else, so no user archive, report, export,
// blob URL or filename can enter the cache — by construction, not by policy.
//
// Deliberately NOT cached: anything not in PRECACHE, any cross-origin request,
// any non-GET request, blob: and data: URLs, and the APK (a 1.1 MB binary that
// belongs to the download page, not the app shell).

// v2: the six extraction modules joined the shell. The version is bumped so the
// old cache is deleted on activate rather than serving a mix of v1 and v2
// modules — a page on protocol v2 driving a v1 worker is exactly the failure the
// protocol handshake exists to catch, and there is no reason to rely on it here.
// v3: the four batch-export modules joined the shell.
// v4: and left it again. Verified batch export is not implemented in the free
// build, so its four modules are no longer deployed and must not be precached.
// A visitor still holding the v3 cache has those files installed for offline
// use; bumping the version is what deletes that cache on activate, rather than
// leaving paid implementation bytes resident on a free user's device.
// v6: online, a page and its scripts come from the server as one set; the cache is what remains when there is no
// network. Before, every file was served from the cache and renewed one by one, so scripts of two versions could
// meet. The engine has a cache of its own that outlives this number, with its files filed under their checksums.
const VERSION = 'v7';
const CACHE = `veraqis-studio-${VERSION}`;
const ENGINE_CACHE = 'veraqis-studio-engine';

// The complete application shell. Every entry is same-origin and static. The regression test of the engine page
// compares this list with what the pages really load.
const PRECACHE = [
  // pages
  '/studio/',
  '/studio/engine/',
  '/studio/new/',
  '/studio/offline/',
  '/studio/project/',
  '/studio/reports/',
  '/studio/settings/',
  // Worker entry points live inside /studio/ on purpose: a worker is matched to this service worker by its own
  // address, so one under /assets/ would never be served from the cache.
  '/studio/engine-worker.js',
  '/studio/worker.js',
  // everything these pages load
  '/assets/explore.css',
  '/assets/favicon.svg',
  '/assets/fold.js',
  '/assets/qubit.svg',
  '/assets/steps.css',
  '/assets/studio/app.js',
  '/assets/studio/capabilities.js',
  '/assets/studio/crc32.js',
  '/assets/studio/eligibility.js',
  '/assets/studio/engine.js',
  '/assets/studio/engine/app.js',
  '/assets/studio/engine/check.js',
  '/assets/studio/engine/decoders.js',
  '/assets/studio/engine/engine.css',
  '/assets/studio/engine/messages.js',
  '/assets/studio/engine/ops.js',
  '/assets/studio/engine/wal.js',
  '/assets/studio/engine/worker.js',
  '/assets/studio/engine/zip.js',
  '/assets/studio/errors.js',
  '/assets/studio/extract.js',
  '/assets/studio/filename.js',
  '/assets/studio/messages.js',
  '/assets/studio/output.js',
  '/assets/studio/policy.js',
  '/assets/studio/project.js',
  '/assets/studio/protocol.js',
  '/assets/studio/register-sw.js',
  '/assets/studio/report.js',
  '/assets/studio/store.js',
  '/assets/studio/supervisor.js',
  '/assets/studio/ui.js',
  '/assets/studio/worker.js',
  '/assets/studio/zip-family.js',
  '/assets/veraqis.css',
  '/assets/zip-checker/format-id.js',
  '/assets/zip-checker/second-look.js',
  '/assets/zip-checker/zip-core.js',
  '/manifest.webmanifest',
  '/assets/account.js',
  '/assets/academy/photo.js',
];

// The engine itself (about 2.6 MB) is not part of the shell: a Studio visitor who never opens the full engine never
// downloads it. The engine page asks for it with KEEP_ENGINE once it runs, and it then works without a network.
const ENGINE = '/assets/studio/engine/';
const SOURCE = ENGINE + 'SOURCE.json'; // names every engine file and its SHA-256
const ENGINE_FILES = { engine: ['phx_web.js', 'phx_web.wasm'], unrar: ['unrar.js', 'unrar.wasm'] };
const ENGINE_PATHS = new Set(Object.values(ENGINE_FILES).flat().map((n) => ENGINE + n));
const PATIENCE = 4000; // ms to wait for the server before the copy on this device is used

const ALLOWED = new Set(PRECACHE);

// addAll is atomic: one 404 would leave the shell empty, so entries are fetched one by one and a missing file
// cannot block the install. A later refresh is all or nothing: a half-renewed shell would mix two versions.
async function primeCache(refresh) {
  const cache = await caches.open(CACHE);
  const got = await Promise.all(PRECACHE.map(async (url) => {
    try {
      const res = await fetch(url, { cache: refresh ? 'no-cache' : 'reload', signal: AbortSignal.timeout(60000) }); if (!res.ok || res.type !== 'basic') return null;
      return [url, new Response(await res.arrayBuffer(), { headers: res.headers })]; // read at once: a waiting body would keep its connection busy
    } catch { return null; }
  }));
  if (refresh && got.some((x) => !x)) return 0;
  await Promise.all(got.filter(Boolean).map(([url, res]) => cache.put(url, res)));
  return got.filter(Boolean).length;
}

const hex = async (bytes) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (x) => x.toString(16).padStart(2, '0')).join('');
/** An engine file by its checksum: from the cache, else from the server. Kept only if the content is what the address says. */
async function engineFile(path, build, req) {
  const cache = await caches.open(ENGINE_CACHE); const key = `${path}?b=${build}`; const have = await cache.match(key); if (have) return have;
  const res = await fetch(req || key, { cache: req && req.cache !== 'default' ? req.cache : 'no-cache' });
  if (res.ok && res.type === 'basic') { const copy = res.clone(); if ((await hex(await copy.clone().arrayBuffer())).startsWith(build)) await cache.put(key, copy); }
  return res;
}
/** Keeps the present engine complete, then lets go of older builds. SOURCE.json goes in last, so it never names a file that is missing. */
async function keepEngine() {
  const res = await fetch(SOURCE, { cache: 'no-cache' }); if (!res.ok) return false; const source = await res.clone().json(); const keys = [];
  for (const [group, names] of Object.entries(ENGINE_FILES)) for (const n of names) { const build = source[group].files[n].sha256.slice(0, 16); await engineFile(ENGINE + n, build); keys.push(`${ENGINE}${n}?b=${build}`); }
  const cache = await caches.open(ENGINE_CACHE); for (const k of keys) if (!(await cache.match(k))) return false;
  await cache.put(SOURCE, res); const wanted = new Set([...keys, SOURCE].map((k) => new URL(k, self.location.origin).href));
  for (const r of await cache.keys()) if (!wanted.has(r.url)) await cache.delete(r);
  return true;
}

self.addEventListener('install', (event) => {
  // Do NOT skipWaiting: an update must not swap the app out from under a running
  // analysis. The page asks for activation when it is safe.
  event.waitUntil(primeCache(false));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('veraqis-studio-') && key !== CACHE && key !== ENGINE_CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  // The page controls activation, so an update never interrupts work in flight.
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data && event.data.type === 'VERSION') {
    event.source.postMessage({ type: 'VERSION', version: VERSION, cache: CACHE });
  }
  // The engine page asks for this once the engine runs, so that it also starts without a network.
  if (event.data && event.data.type === 'KEEP_ENGINE') {
    event.waitUntil((async () => {
      let ok = false; try { ok = await keepEngine(); } catch { /* no network or no room: nothing changes */ }
      if (event.source) event.source.postMessage({ type: 'ENGINE_KEPT', ok });
    })());
  }
  // "Delete all local data" clears every veraqis-* cache, which is right — the
  // user asked for it. But the app shell is application code, not user data, so
  // offline capability must come back rather than silently disappearing until
  // the next service-worker update.
  if (event.data && event.data.type === 'PRIME') {
    event.waitUntil((async () => {
      const n = await primeCache(false);
      if (event.source) event.source.postMessage({ type: 'PRIMED', cached: n });
    })());
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Only GET. A POST could carry a body; nothing here should ever see one.
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Same-origin only. A cross-origin response would be opaque and must never be
  // cached — and this site loads nothing cross-origin anyway.
  if (url.origin !== self.location.origin) return;

  // blob: and data: never reach here as same-origin http(s), but be explicit.
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;

  // Query strings never reach the cache of the shell, so a crafted ?x=… cannot
  // create an unbounded number of entries (cache-poisoning by growth). The one
  // exception is the build number of an engine file, and that must match its content.
  const path = url.pathname;
  if (ENGINE_PATHS.has(path)) {
    const m = /^\?b=([0-9a-f]{16})$/.exec(url.search);
    if (m) event.respondWith(engineFile(path, m[1], req).catch(() => new Response('Offline.', { status: 503 })));
    return;
  }
  if (path === SOURCE) {
    event.respondWith((async () => {
      try { const res = await fetch(req); if (res.ok) return res; } catch { /* offline */ }
      return (await (await caches.open(ENGINE_CACHE)).match(SOURCE)) || new Response('Offline.', { status: 503 });
    })());
    return;
  }
  if (!ALLOWED.has(path)) {
    // Not part of the app shell: go to the network, cache nothing. If the
    // network fails on a navigation, show the offline page instead of a
    // browser error.
    if (req.mode === 'navigate') {
      event.respondWith((async () => {
        try { return await fetch(req); }
        catch {
          const cache = await caches.open(CACHE);
          return (await cache.match('/studio/offline/')) || new Response(
            'Offline and this page is not part of the offline app.',
            { status: 503, headers: { 'Content-Type': 'text/plain' } }
          );
        }
      })());
    }
    return;
  }

  event.respondWith(shell(path, req, event));
});

// A shell file: from the server while there is one, so that all files of a page belong together; from this device
// when there is no network or it does not answer in time. After one such wait the rest of the page does not wait too.
let slowUntil = 0;
async function shell(path, req, event) {
  const cache = await caches.open(CACHE); const cached = await cache.match(path);
  const network = fetch(path, { cache: 'no-cache' }).then(async (res) => {
    if (!res.ok || res.type !== 'basic') return cached ? null : res;
    const changed = cached && path.endsWith('/') && (res.headers.get('etag') || res.headers.get('last-modified')) !== (cached.headers.get('etag') || cached.headers.get('last-modified'));
    await cache.put(path, res.clone()).catch(() => {}); if (changed) refreshSoon(event); return res;
  }).catch(() => null);
  event.waitUntil(network);
  if (!cached) return (await network) || (req.mode === 'navigate' && await cache.match('/studio/offline/')) || new Response('Offline.', { status: 503 });
  if (Date.now() < slowUntil) return cached;
  const first = await Promise.race([network, new Promise((r) => setTimeout(() => r('late'), PATIENCE))]);
  if (first === 'late') { slowUntil = Date.now() + 15000; return cached; }
  return first || cached;
}
/** A page has changed on the server: bring the other shell files up to date as well, for the next time without a network. */
let refreshing = null;
function refreshSoon(event) { if (!refreshing) refreshing = primeCache(true).catch(() => 0).finally(() => { refreshing = null; }); try { event.waitUntil(refreshing); } catch { /* it runs anyway while the worker lives */ } }
