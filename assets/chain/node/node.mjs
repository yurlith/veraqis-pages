#!/usr/bin/env node
// VERAQIS test chain on your own computer: four validators and a small HTTP interface for tests. Node.js 20 or newer.
//   node node.mjs [--port 5651] [--speed 1] [--block 2000] [--seed any-text]
// It listens on 127.0.0.1 only. The coins are play money. Keys are made from the seed: never use them for anything real.
import http from 'node:http';
import { Live, checkFile } from '../app/live.js';
import { Reject, hex, utf8 } from '../core/bytes.js';
import { hash } from '../core/crypto.js';

const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; }, port = +opt('port', 5651), speed = +opt('speed', 1), blockMs = +opt('block', 2000), seed = opt('seed', null);
const live = new Live({ emit: (e, d) => { if (e === 'note') console.log(d.kind, d); } }), about = await live.open({ blockMs, delay: [20, 80], timeouts: { propose: 1500, vote: 700, step: 500, repeat: 900 }, ...(seed ? { seedBytes: hash('VQ/node-seed/1', utf8(seed)) } : {}) }); live.speed = speed;
let last = performance.now(); setInterval(async () => { const now = performance.now(), ms = now - last; last = now; live.idle = 0; await live.tick(Math.min(ms, 1000)); }, 25);
const HELP = `VERAQIS test chain, chain ${about.chain}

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
const quiet = async () => { while (live.busy) await new Promise((r) => setTimeout(r, 2)); }, show = (v) => JSON.stringify(v, (k, x) => (typeof x === 'bigint' ? x.toString() : x instanceof Uint8Array ? hex(x) : x), 1);
http.createServer(async (req, res) => {
  const send = (code, v, type = 'application/json') => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(v instanceof Uint8Array ? v : typeof v === 'string' ? v : show(v)); };
  try {
    if (!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(req.headers.host || '')) return send(403, { code: 'message/host' });      // a web page must not reach this node through a trick with names
    if (req.headers.origin) return send(403, { code: 'message/origin' });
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
}).listen(port, '127.0.0.1', () => console.log(`Chain ${about.chain.slice(0, 16)}… is running at http://127.0.0.1:${port}`));
process.on('unhandledRejection', (e) => { console.error('Please report this:', e); process.exit(1); });
