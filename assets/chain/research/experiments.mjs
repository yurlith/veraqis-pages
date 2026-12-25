// Experiments on the VERAQIS test chain. Every number in the article comes from this file; the same seeds give the same runs.
//   node experiments.mjs cost|loss|delay|size|liar|all [runs]      writes data-<name>.json next to this file
import fs from 'node:fs';
import os from 'node:os';
import * as C from '../core/crypto.js';
import * as K from '../core/block.js';
import * as T from '../core/tx.js';
import { EVIL, VQT, makeNetwork } from '../core/net.js';
import { hex, same, utf8 } from '../core/bytes.js';

const only = process.argv[2] || 'all', RUNS = +process.argv[3] || 0, sort = (a) => [...a].sort((x, y) => x - y), at = (a, q) => { const s = sort(a), i = (s.length - 1) * q, k = Math.floor(i); return s.length ? s[k] + ((s[k + 1] ?? s[k]) - s[k]) * (i - k) : null; }, five = (a) => ({ n: a.length, low: at(a, .1), q1: at(a, .25), median: at(a, .5), q3: at(a, .75), high: at(a, .9) });
const save = (name, data) => { fs.writeFileSync(new URL(`./data-${name}.json`, import.meta.url), JSON.stringify({ measured: new Date().toISOString().slice(0, 10), node: process.version, ...data }, null, 1)); console.log(name, 'saved'); };
/** The network of all experiments: a block every 2 seconds, messages take 30 to 120 ms, votes repeat every 900 ms. Time is virtual. */
const BASE = { scheme: C.CLASSIC, blockMs: 2000 };
/** Runs a network for `ms` and notes when the first node had finished each block. pace: seconds between two finished blocks. */
async function watch(o, ms, before) {
  const done = new Map(), w = await makeNetwork({ ...BASE, ...o, log: (n, e, d) => { if (e === 'block' && !done.has(d.height)) done.set(d.height, w.net.time); } }), count = { proposal: 0, vote: 0, votes: 0, status: 0, other: 0 }; let sigs = 0, body = 0;
  w.net.watch = null; const send = w.net.send.bind(w.net); w.net.send = (from, m, to) => { const k = to ? 1 : w.net.nodes.size - 1; count[m.t in count ? m.t : 'other'] += k; if (m.t === 'proposal') { sigs += k; body += k * (m.block.length + 64); } else if (m.t === 'vote') { sigs += k; body += k * 47; } else if (m.t === 'votes') { sigs += k * m.list.length; body += k * m.list.length * 47; } send(from, m, to); };
  if (before) before(w); await w.start(); await w.net.run(ms); const hs = [...done.keys()], top = Math.max(0, ...hs), first = Math.min(...hs); return { w, done, count, sigs, body, height: top, pace: top > first ? (done.get(top) - done.get(first)) / (top - first) / 1000 : top ? ms / 1000 : null };
}
const agree = (w, skip = []) => { const n = w.nodes.filter((x) => !skip.includes(x)), top = Math.max(...n.map((x) => x.ids.length)); for (let h = 1; h < top; h++) if (new Set(n.map((x) => x.ids[h]).filter(Boolean).map(hex)).size > 1) return false; return true; };

const DO = {
  /** 1. What does the second signature cost? Sizes are exact; times are medians on this computer. */
  async cost() {
    const N = RUNS || 200, out = {}; for (const [name, scheme] of [['classic', C.CLASSIC], ['lattice', C.LATTICE], ['hybrid', C.HYBRID]]) {
      const k = C.keyFromSeed(C.hash('exp', utf8(name)), scheme), to = C.keyFromSeed(C.hash('exp', utf8('to')), scheme), sign = [], check = []; for (let i = 0; i < N; i++) { const d = C.hash('m', utf8(String(i))); let t = performance.now(); const s = C.sign(k, 'tx', d); sign.push(performance.now() - t); C.forget(); t = performance.now(); C.verify(scheme, k.pub, s, 'tx', d); check.push(performance.now() - t); }
      const w = await makeNetwork({ ...BASE, scheme, seed: 1, accounts: [{ address: k.address, balance: 1000n * VQT }] }), tip = w.nodes[0].tip, pay = (n) => T.makeTx(k, { chain: tip.chain, nonce: n, to: to.address, value: VQT, until: 50 }), size = async (n) => { const { block } = await K.buildBlock(tip, { txs: Array.from({ length: n }, (_, i) => pay(i)), proposer: 0, time: 2000 }); return K.encodeBlock(block).length; }, commit = 4 * C.SCHEME[scheme].sig;
      out[name] = { payment: T.encodeTx(pay(0)).length, key: C.SCHEME[scheme].pub, signature: C.SCHEME[scheme].sig, signMs: five(sign.slice(20)), checkMs: five(check.slice(20)), emptyBlock: await size(0), fullBlock20: await size(20), commitSignatures: commit };
    } save('cost', { runs: N, cpu: os.cpus()[0].model, cores: os.cpus().length, schemes: out });
  },
  /** 2. How many lost messages can the network take? */
  async loss() {
    const N = RUNS || 30, rows = []; for (const validators of [4, 7]) for (const loss of [0, .1, .2, .3, .4, .5, .6, .7, .8, .9]) { const per = []; let split = 0, none = 0; for (let i = 0; i < N; i++) { const r = await watch({ validators, seed: 5000 + i, loss }, 120_000); if (r.height) per.push(r.pace); else none++; if (!agree(r.w)) split++; } rows.push({ validators, loss, secondsPerBlock: five(per), stuck: none, split }); console.log(validators, loss, per.length ? at(per, .5).toFixed(2) : '-', 'stuck', none, 'split', split); } save('loss', { runs: N, seconds: 120, rows });
  },
  /** 3. How far apart may the validators be? The waiting times stay as they are: 1,000, 500 and 500 ms, growing with every round. */
  async delay() {
    const N = RUNS || 30, rows = []; for (const mean of [25, 50, 100, 200, 300, 400, 500, 750, 1000, 1500, 2000]) { const per = [], rounds = []; let split = 0; for (let i = 0; i < N; i++) { const r = await watch({ seed: 6000 + i, delay: [mean * .5, mean * 1.5] }, 120_000); if (r.height) per.push(r.pace); rounds.push(...r.w.nodes[0].commits.map((c) => c.round)); if (!agree(r.w)) split++; } rows.push({ mean, secondsPerBlock: five(per), firstRound: rounds.filter((x) => x === 0).length / Math.max(1, rounds.length), split }); console.log(mean, at(per, .5)?.toFixed(2), rows.at(-1).firstRound.toFixed(3)); } save('delay', { runs: N, seconds: 120, timeouts: (await makeNetwork({ ...BASE })).nodes[0].wait, rows });
  },
  /** 4. What do more validators cost? */
  async size() {
    const N = RUNS || 10, rows = []; for (const validators of [4, 7, 10, 13, 16]) { const per = [], msgs = [], votes = [], small = [], big = []; for (let i = 0; i < N; i++) { const r = await watch({ validators, seed: 7000 + i }, 60_000); per.push(r.pace); msgs.push(Object.values(r.count).reduce((a, b) => a + b, 0) / r.height); votes.push((r.count.vote + r.count.votes) / r.height); small.push((r.body + r.sigs * 64) / r.height); big.push((r.body + r.sigs * 3373) / r.height); } rows.push({ validators, tolerated: Math.floor((validators - 1) / 3), secondsPerBlock: five(per), messagesPerBlock: five(msgs), voteMessagesPerBlock: five(votes), bytesPerBlockClassic: five(small), bytesPerBlockHybrid: five(big) }); console.log(validators, at(per, .5).toFixed(2), Math.round(at(msgs, .5)), Math.round(at(big, .5) / 1024), 'KB'); } save('size', { runs: N, seconds: 60, rows });
  },
  /** 5. How long does a liar go unpunished? From its first pair of contradicting votes to the block that carries the evidence. */
  async liar() {
    const N = RUNS || 200, rows = []; for (const [name, o] of [['fast', {}], ['slow', { delay: [200, 600] }], ['lossy', { loss: .3 }]]) { const ms = [], blocks = []; let free = 0, split = 0; for (let i = 0; i < N; i++) { let first = null, seen = new Map(), found = null; const r = await watch({ seed: 8000 + i, ...o }, 90_000, (w) => { EVIL['two-faces'](w.nodes[1], w.net); const send = w.net.send; w.net.send = (from, m, to) => { if (from === 'V2' && m.t === 'vote' && m.index === 1 && !first) { const k = `${m.type}/${m.height}/${m.round}`, id = hex(m.id); if (seen.has(k) && seen.get(k) !== id) first = { t: w.net.time, h: m.height }; else seen.set(k, id); } send(from, m, to); }; }); for (const [h] of [...r.done].sort((a, b) => a[0] - b[0])) { const raw = r.w.nodes[0].blocks[h - 1]; if (raw && K.decodeBlock(raw).evidence.length) { found = { t: r.done.get(h), h }; break; } } if (!found || !first) free++; else { ms.push((found.t - first.t) / 1000); blocks.push(found.h - first.h); } if (!agree(r.w, [r.w.nodes[1]])) split++; } const h = {}; for (const b of blocks) h[b] = (h[b] || 0) + 1; rows.push({ name, seconds: five(ms), worst: Math.max(...ms), blocksLater: h, notCaught: free, split }); console.log(name, at(ms, .5)?.toFixed(2), h, 'free', free, 'split', split); } save('liar', { runs: N, seconds: 90, rows });
  },
};
for (const k of only === 'all' ? Object.keys(DO) : only.split(',')) { const t = performance.now(); await DO[k](); console.log(k, ((performance.now() - t) / 1000).toFixed(0), 's'); }
