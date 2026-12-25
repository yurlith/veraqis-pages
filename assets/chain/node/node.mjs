#!/usr/bin/env node
// VERAQIS test chain on your own computer: four validators, requests in the language of Ethereum (JSON-RPC over HTTP and
// WebSocket) and a few plain addresses for a look by hand. Node.js 20 or newer, nothing to install.
//   node node.mjs [--port 5651] [--block 2000] [--seed any-text] [--data folder] [--wallets 10] [--allow https://remix.ethereum.org] [--awake] [--speed 1]
// It listens on 127.0.0.1 only. The coins are play money. Keys are made from the seed: never use them for anything real.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Live, checkFile } from '../app/live.js';
import { Reject, hex, utf8 } from '../core/bytes.js';
import { hash } from '../core/crypto.js';
import { readCommit, writeCommit } from '../core/block.js';
import { Reader, Writer, same, unhex } from '../core/bytes.js';
import { checksum } from '../core/eth.js';
import { CLIENT, LIMITS } from '../core/rpc.js';
import { serve } from './socket.mjs';

const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; }, port = +opt('port', 5651), speed = +opt('speed', 1), blockMs = +opt('block', 2000), seed = opt('seed', null);
const has = (n) => process.argv.includes(`--${n}`), dir = opt('data', null), allowed = opt('allow', '').split(',').map((x) => x.trim().replace(/\/$/, '')).filter(Boolean), wallets = Math.min(100, Math.max(1, +opt('wallets', 10))), wait = { blockMs, delay: [20, 80], timeouts: { propose: 1500, vote: 700, step: 500, repeat: 900 }, wallets, rest: has('awake') ? Infinity : 40 };
const live = new Live({ emit: (e, d) => { if (e === 'note' && d.kind !== 'asleep') console.log(d.kind, d); } });

// ---- the chain on the disk: settings in network.json, final blocks one after the other in blocks.log. A block that was being
// written when the computer went off is cut away; everything before it is checked again from the first block on.
async function open() {
  const fresh = { seedBytes: seed ? hash('VQ/node-seed/1', utf8(seed)) : new Uint8Array(crypto.randomBytes(32)), start: Date.now(), blockMs, wallets }; if (!dir) { live.running = false; return live.open({ ...wait, ...fresh }); }
  fs.mkdirSync(dir, { recursive: true }); const conf = path.join(dir, 'network.json'), log = path.join(dir, 'blocks.log'), blocks = [];
  if (!fs.existsSync(conf)) fs.writeFileSync(conf, JSON.stringify({ note: 'Keys of a test network. Never use them for anything real.', seed: hex(fresh.seedBytes), start: fresh.start, blockMs, wallets }, null, 1), { mode: 0o600 });
  const c = JSON.parse(fs.readFileSync(conf, 'utf8')), kept = { seedBytes: unhex(c.seed), start: c.start, blockMs: c.blockMs, wallets: c.wallets }, all = fs.existsSync(log) ? new Uint8Array(fs.readFileSync(log)) : new Uint8Array(); let at = 0;
  while (at + 8 <= all.length) { const n = new DataView(all.buffer, all.byteOffset + at).getUint32(0), body = all.subarray(at + 4, at + 4 + n); if (at + 8 + n > all.length || !same(hash('VQ/log/1', body).slice(0, 4), all.subarray(at + 4 + n, at + 8 + n))) break; const r = new Reader(body), raw = r.bytes(2_000_000), commit = readCommit(r); r.end(); blocks.push({ raw, commit }); at += 8 + n; }
  if (at < all.length) { console.log(`The last ${all.length - at} bytes on the disk were incomplete and are left out.`); fs.truncateSync(log, at); } if (blocks.length) console.log(`Checking ${blocks.length} blocks from the disk…`);
  const about = await live.open({ ...wait, ...kept, blocks }), fd = fs.openSync(log, 'a'); live.saved = (raw, commit) => { const w = new Writer().bytes(raw); writeCommit(w, commit); const body = w.done(), n = new Uint8Array(4); new DataView(n.buffer).setUint32(0, body.length); fs.writeSync(fd, Buffer.concat([n, body, hash('VQ/log/1', body).slice(0, 4)])); fs.fsyncSync(fd); }; return about;
}
const about = await open(); live.running = true; live.speed = speed;
let last = performance.now(); setInterval(async () => { const now = performance.now(), ms = Math.min(now - last, 1000); last = now; if (live.running) await live.tick(ms); else if (!live.busy) live.skip(ms); }, 25);      // without payments the network rests after 40 empty blocks, and the clock goes on
const HELP = `VERAQIS test chain, chain ${about.chain}

POST /                       JSON-RPC 2.0, the methods of Ethereum and vq_… (chain number ${live.rpc ? 5651001 : ''}); the same address with ws:// for subscriptions

GET  /status                 height, validators, waiting payments
GET  /accounts               the test accounts me, anya, boris, thief
GET  /account/<name|vqt1..>  balance and payment number
GET  /proof/<name|vqt1..>    a Merkle proof of one account
GET  /block/<n>              one block
GET  /chain                  the whole chain as a file; POST /check checks such a file
POST /pay                    {"from":"me","to":"anya","amount":"5000000000000000000"}   one coin = 10^18
POST /forge                  {"from":"anya","signer":"thief|owner|half","amount":"1","after":"2","number":"right|old|future","chain":"this|other","life":"right|old|long"} -> the bytes of a payment, nothing is sent
POST /tx                     raw bytes of a payment, or their hex text; add ?wait=1 to wait for the block
POST /call, /launch          {"to":"vqt1..","data":"0x..","value":"0"} and {"code":"0x.."}
POST /trouble                {"sleep":1} {"wake":1} {"lie":2} {"cut":true} {"cut":false}   validators are numbered 1 to 4
A refused request answers 400 with a code such as "tx/signature".
`;
const body = (req, max) => new Promise((yes, no) => { const parts = []; let n = 0; req.on('data', (c) => { n += c.length; if (n > max) { no(new Reject('message/too-big')); req.destroy(); } else parts.push(c); }); req.on('end', () => yes(new Uint8Array(Buffer.concat(parts)))); req.on('error', no); });
// A web page must not reach this node behind the visitor's back. Browsers name the page in "Origin": wallet extensions may come in, web pages only if they were allowed at the start.
const welcome = (origin) => !origin || allowed.includes(origin) || /^(chrome|moz|safari-web)-extension:\/\/[\w-]+$/.test(origin), local = (host) => /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host || '');
const quiet = async () => { while (live.busy) await new Promise((r) => setTimeout(r, 2)); }, show = (v) => JSON.stringify(v, (k, x) => (typeof x === 'bigint' ? x.toString() : x instanceof Uint8Array ? hex(x) : x), 1);
const server = http.createServer(async (req, res) => {
  const send = (code, v, type = 'application/json') => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...(req.headers.origin && welcome(req.headers.origin) ? { 'access-control-allow-origin': req.headers.origin, vary: 'Origin' } : {}) }); res.end(v instanceof Uint8Array ? v : typeof v === 'string' ? v : show(v)); };
  try {
    if (!local(req.headers.host)) return send(403, { code: 'message/host' });      // no tricks with names that point to this computer
    if (!welcome(req.headers.origin)) return send(403, { code: 'message/origin', detail: 'start the node with --allow and the address of this page' });
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-origin': req.headers.origin || 'null', 'access-control-allow-methods': 'POST, GET', 'access-control-allow-headers': 'content-type', 'access-control-allow-private-network': 'true', vary: 'Origin' }); return res.end(); }
    if (req.method === 'POST' && (req.url === '/' || req.url.startsWith('/?'))) { const text = await live.rpc.text(new TextDecoder().decode(await body(req, 2 * LIMITS.input))); return text ? send(200, text) : (res.writeHead(204), res.end()); }
    const url = new URL(req.url, 'http://localhost'), [, what, arg] = url.pathname.split('/').map(decodeURIComponent), key = `${req.method} ${what}`; const raw = req.method === 'POST' ? await body(req, what === 'check' ? 60e6 : 200e3) : null, json = () => { try { return JSON.parse(new TextDecoder().decode(raw)); } catch { throw new Reject('message/form'); } }; await quiet();
    const wait = async (r) => { if (url.searchParams.get('wait') === '1') { const f = await r.final; return { id: r.id, ...f }; } return { id: r.id, size: r.size }; };
    switch (key) {
      case 'GET ': return send(200, HELP, 'text/plain; charset=utf-8'); case 'GET status': return send(200, { chain: about.chain, ...live.state() }); case 'GET accounts': return send(200, { ...about.accounts, balances: live.balances() });
      case 'GET account': return send(200, live.balance(arg)); case 'GET proof': return send(200, live.prove({ who: arg })); case 'GET chain': return send(200, live.file(), 'application/octet-stream');
      case 'GET block': { const n = Number(arg); if (!Number.isInteger(n) || n < 1 || n > live.best.tip.height) throw new Reject('block/height'); return send(200, live.block({ height: n })); }
      case 'POST pay': return send(200, await wait(live.pay(json()))); case 'POST forge': return send(200, { data: live.forgeHex(json()) }); case 'POST call': return send(200, await wait(live.call(json()))); case 'POST launch': return send(200, await wait(live.launch(json())));
      case 'POST tx': { const text = new TextDecoder().decode(raw).trim(), data = /^(0x)?[0-9a-fA-F\s]+$/.test(text) ? text : hex(raw); return send(200, await wait(live.raw({ data }))); } case 'POST check': return send(200, await checkFile(raw));
      case 'POST trouble': { const t = json(), i = (n) => { if (![1, 2, 3, 4].includes(n)) throw new Reject('message/form'); return n - 1; }; if ('sleep' in t) live.sleep({ index: i(t.sleep), on: true }); if ('wake' in t) live.sleep({ index: i(t.wake), on: false }); if ('lie' in t) live.lie({ index: i(t.lie) }); if ('cut' in t) live.cut({ on: !!t.cut }); return send(200, live.state()); }
      default: return send(404, { code: 'message/unknown' });
    }
  } catch (e) { if (e instanceof Reject) return send(400, { code: e.code, detail: e.detail || '', height: e.height }); if (e instanceof TypeError || e instanceof SyntaxError || e instanceof RangeError || e instanceof URIError) return send(400, { code: 'message/form', detail: e.message }); console.error('Please report this:', e); return send(500, { code: 'node/error', detail: String(e.message || e) }); }
});
serve(server, { welcome: (req) => local(req.headers.host) && welcome(req.headers.origin), max: 2 * LIMITS.input, open: (send) => { const subs = new Set(), push = (id, result) => send(JSON.stringify({ jsonrpc: '2.0', method: 'eth_subscription', params: { subscription: id, result } })); return { text: async (t) => { const before = new Set(live.rpc.subs.keys()), a = await live.rpc.text(t, push); for (const id of live.rpc.subs.keys()) if (!before.has(id)) subs.add(id); if (a) send(a); }, close: () => { for (const id of subs) live.rpc.unsubscribe(id); } }; } });
server.listen(port, '127.0.0.1', () => { console.log(`${CLIENT}, chain ${about.chain.slice(0, 16)}…, number 5651001, block ${live.top}\nRequests: http://127.0.0.1:${port}  and  ws://127.0.0.1:${port}\n\nOpen test accounts, 1000 test coins each. The keys are public: never use them for anything real.`); for (const k of live.wallets) console.log(`  ${checksum(k.address)}  0x${hex(k.secret)}`); });
process.on('unhandledRejection', (e) => { console.error('Please report this:', e); process.exit(1); });
