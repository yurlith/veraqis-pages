// VERAQIS test chain — a network inside one program: every message takes time, may get lost, and the network can be cut in two.
// Time is virtual. The same seed gives the same run, so every failure that is found can be repeated.
import { Node } from './consensus.js';
import { PRECOMMIT, PREVOTE, applyBlock, blockId, buildBlock, decodeBlock, encodeBlock, makeVote, openChain } from './block.js';
import { HYBRID, hash, keyFromSeed, sign } from './crypto.js';
import { Writer, compare, hex, utf8 } from './bytes.js';

export function random(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class Net {
  constructor({ seed = 1, delay = [30, 120], loss = 0, start = 0 } = {}) { Object.assign(this, { rnd: random(seed), delay, loss, time: start, events: [], n: 0, nodes: new Map(), cut: null, off: new Set(), sent: 0, bytes: 0, watch: null }); }
  at(ms, fn) { this.put({ t: this.time + Math.max(0, ms), n: this.n++, fn }); }
  linked(a, b) { return !this.off.has(a) && !this.off.has(b) && (!this.cut || this.cut.has(a) === this.cut.has(b)); }
  send(from, m, to) {
    for (const [name, node] of this.nodes) {
      if (name === from || (to && to !== name)) continue; this.sent++; if (!this.linked(from, name) || this.rnd() < this.loss) continue;
      const d = this.delay[0] + this.rnd() * (this.delay[1] - this.delay[0]); if (this.watch) this.watch({ from, to: name, m, at: this.time, arrives: this.time + d }); this.at(d, () => (this.linked(from, name) ? node.do(() => node.receive(m).catch((e) => { if (e.name !== 'Reject') throw e; })) : 0));
    }
  }
  /** The world sleeps: the clock jumps, and everything that was planned happens later by the same time. */
  skip(ms) { this.time += ms; for (const e of this.events) e.t += ms; }
  /** Runs everything that happens until this moment. */
  async run(until) { while (this.events.length && this.events[0].t <= until) { const e = this.next(); this.time = Math.max(this.time, e.t); await e.fn(); } this.time = Math.max(this.time, until); }
  // the events wait in a heap: the earliest one, and among equals the one that was entered first, is always at the top
  before(a, b) { return a.t < b.t || (a.t === b.t && a.n < b.n); }
  put(e) { const h = this.events; let i = h.length; h.push(e); while (i > 0) { const p = (i - 1) >> 1; if (!this.before(e, h[p])) break; h[i] = h[p]; i = p; } h[i] = e; }
  next() { const h = this.events, top = h[0], e = h.pop(), n = h.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && this.before(h[c + 1], h[c])) c++; if (!this.before(h[c], e)) break; h[i] = h[c]; i = c; } h[i] = e; } return top; }
}

export const VQT = 10n ** 18n;      // one test coin has 18 decimals, like ether
/** A complete small network: validators, first accounts, genesis. */
export async function makeNetwork({ seed = 1, seedBytes, validators = 4, scheme = HYBRID, accounts = [], blockMs = 2000, start = 0, log, timeouts, observers = 0, rules = {}, gasLimit = 30_000_000, name = 'veraqis-test', ...net }) {
  const root = seedBytes || hash('VQ/devnet/1', utf8(String(seed))), derive = (what, i) => hash('VQ/devnet-key/1', root, utf8(`${what}/${i}`)), keys = Array.from({ length: validators }, (_, i) => keyFromSeed(derive('validator', i), scheme));
  const genesis = { name, time: start, blockMs, gasLimit, rules, validators: keys.map((k) => ({ scheme: k.scheme, pub: k.pub, power: 1 })), accounts: [...accounts].sort((a, b) => compare(a.address, b.address)) };
  const N = new Net({ seed, start, ...net }), nodes = [];
  for (let i = 0; i < validators + observers; i++) {
    const nm = i < validators ? `V${i + 1}` : `R${i - validators + 1}`, node = new Node({ name: nm, index: i < validators ? i : -1, key: i < validators ? keys[i] : null, tip: await openChain(genesis), out: (m, to) => N.send(nm, m, to), timer: (ms, fn) => N.at(ms, fn), now: () => N.time, log: (e, d) => log && log(nm, e, d), timeouts });
    nodes.push(node); N.nodes.set(nm, node);
  }
  return { net: N, nodes, keys, genesis, start: () => Promise.all(nodes.map((n) => n.start())) };
}

// ---- validators that break the rules, for tests and for the security lab
const resign = (key, chain, p) => { p.sig = sign(key, 'proposal', hash('VQ/proposal/1', new Writer().fixed(chain, 32).u64(p.height).u32(p.round).fixed(p.id, 32).u32(p.validRound + 1).done())); return p; };
export const EVIL = {
  /** Tells one half of the network one thing and the other half another: two blocks for one height, two votes for one step. */
  'two-faces'(node, net) {
    const names = [...net.nodes.keys()].filter((n) => n !== node.name), half = new Set(names.filter((_, i) => i % 2)), chain = node.tip.chain;
    node.out = async (m, to) => {
      if (to || (m.t !== 'proposal' && m.t !== 'vote')) { net.send(node.name, m, to); return; }
      if (m.t === 'proposal') { const { block } = await buildBlock(node.tip, { txs: [], proposer: node.index, time: node.tip.time + 7 + Math.floor(net.rnd() * 5) }), two = resign(node.key, chain, { ...m, id: blockId(block.header), block: encodeBlock(block) }); node.second = two.id; for (const n of names) net.send(node.name, half.has(n) ? two : m, n); return; }
      const other = [...node.proposals.values()].find((p) => hex(p.id) !== hex(m.id))?.id || node.second || null, v = makeVote(node.key, node.index, chain, { type: m.type, height: m.height, round: m.round, id: other }); for (const n of names) net.send(node.name, half.has(n) ? { t: 'vote', ...v } : m, n);
    };
  },
  /** Votes for everything it sees, in every round, and never keeps a lock. */
  'yes-man'(node, net) { const send = node.out; node.out = (m, to) => { send(m, to); if (m.t === 'proposal') for (const type of [PREVOTE, PRECOMMIT]) net.send(node.name, { t: 'vote', ...makeVote(node.key, node.index, node.tip.chain, { type, height: m.height, round: m.round, id: m.id }) }); }; const rec = node.receive.bind(node); node.receive = async (m) => { if (m && m.t === 'proposal' && m.height === node.height) for (const type of [PREVOTE, PRECOMMIT]) net.send(node.name, { t: 'vote', ...makeVote(node.key, node.index, node.tip.chain, { type, height: m.height, round: m.round, id: m.id }) }); return rec(m); }; },
  /** Proposes blocks that give somebody a million coins out of nothing. Everything else in the block is correct, and it is signed properly. */
  'minter'(node, net, thief = new Uint8Array(20).fill(7)) {
    const send = node.out; node.out = async (m, to) => {
      if (m.t !== 'proposal') { send(m, to); return; } const block = decodeBlock(m.block), next = await applyBlock(node.tip, block); await next.state.credit(thief, 1_000_000n * VQT); block.header = { ...block.header, stateRoot: next.state.root() };
      send(resign(node.key, node.tip.chain, { ...m, id: blockId(block.header), block: encodeBlock(block) }), to);
    };
  },
  /** Says nothing at all. */
  'silent'(node) { node.out = () => {}; },
};
