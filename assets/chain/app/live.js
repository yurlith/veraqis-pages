// VERAQIS test chain — the live network of the page: four validators, a wallet, contracts. Runs in a worker, so the page stays
// quick. Nothing leaves the browser. The same class runs in the test suite, with a clock that is moved by hand.
import * as B from '../core/bytes.js';
import * as C from '../core/crypto.js';
import * as K from '../core/block.js';
import * as T from '../core/tx.js';
import * as X from '../core/execute.js';
import * as L from '../core/light.js';
import { leafHash } from '../core/merkle.js';
import { EVIL, VQT, makeNetwork } from '../core/net.js';
import { Rpc } from '../core/rpc.js';
import { ethKey } from '../core/eth.js';
import { SCENES, callData, fingerprint, launchData, refusal } from './scenes.js';

const { hex, same } = B, PRICE = 100_000_000_000n, NAMES = ['me', 'anya', 'boris'], IDLE = 40;      // after 40 blocks without a visitor doing anything the network rests, to save the battery
export class Live {
  constructor({ emit = () => {}, templates = [] } = {}) { Object.assign(this, { emit, templates, speed: 1, running: true, idle: 0, busy: false }); }
  async open({ seedBytes, start = Date.now(), blockMs = 5000, delay = [250, 700], timeouts = { propose: 2600, vote: 1400, step: 800, repeat: 2600 }, wallets = 0, blocks = [], rest = IDLE } = {}) {
    const root = seedBytes || crypto.getRandomValues(new Uint8Array(32)), k = (n) => C.keyFromSeed(C.hash('VQ/live/1', root, B.utf8(n))); this.keys = Object.fromEntries([...NAMES, 'thief'].map((n) => [n, k(n)])); this.names = new Map(Object.entries(this.keys).map(([n, x]) => [hex(x.address), n]));
    this.w = await makeNetwork({ seedBytes: C.hash('VQ/live-net/1', root), seed: new DataView(root.buffer, root.byteOffset).getUint32(0), start, blockMs, delay, timeouts, gasLimit: 12_000_000, rules: { hybridFrom: 1, ...(wallets ? { ethereum: true } : {}) }, accounts: [...Object.values(this.keys), ...(this.wallets = Array.from({ length: wallets }, (_, i) => ethKey(C.hash('VQ/live-wallet/1', root, B.utf8(String(i))))))].map((x) => ({ address: x.address, balance: 1000n * VQT })), log: (n, e, d) => this.heard(n, e, d) });
    Object.assign(this, { root, rest, v: start, list: [], sent: new Map(), evil: {}, caught: new Set(), plays: {}, top: 0, idle: 0, running: true, changed: true });
    if (wallets) { this.rpc = new Rpc({ node: () => this.best, submit: (t) => this.submit(t), clock: () => this.w.net.time, keys: this.wallets.map((k) => k.secret), tools: this.tools() }); this.rpc.add(this.w.nodes[0].tip, null); }
    let tip = this.w.nodes[0].tip; for (const { raw, commit } of blocks) { const b = K.decodeBlock(raw), id = K.blockId(b.header); K.checkCommit(commit, tip.validators, tip.chain, { height: tip.height + 1, id }); const next = await K.applyBlock(tip, b); for (const n of this.w.nodes) n.load({ raw, commit, next }); this.top = next.height; this.list.push(this.short({ height: next.height, id, block: b, commit }, raw.length)); this.rpc?.add(next, b); tip = next; }
    if (blocks.length) { this.w.net.time = this.v = Math.max(Date.now(), tip.time + 1); } this.w.net.watch = (x) => this.seen(x); await this.w.start(); return this.about();
  }
  about() { return { chain: hex(this.w.nodes[0].tip.chain), accounts: Object.fromEntries(Object.entries(this.keys).map(([n, k]) => [n, { text: C.addressText(k.address), hex: hex(k.address) }])), number: X.CHAIN_NUMBER }; }
  get best() { return this.w.nodes.reduce((a, b) => (b.tip.height > a.tip.height ? b : a)); }

  heard(n, e, d) {
    this.changed = true; if (e === 'evidence' && !this.caught.has(d.index)) { this.caught.add(d.index); this.emit('note', { kind: 'liar', index: d.index }); } if (e === 'reject' && d.kind === 'block') this.emit('note', { kind: 'false-block', code: d.code, from: d.from, by: n });
    if (e === 'block' && d.height > this.top) { this.top = d.height; this.idle++; const at = this.w.nodes.find((x) => x.name === n), raw = at.blocks.at(-1); this.rpc?.add(at.tip, d.block); this.saved?.(raw, d.commit); if (d.receipts.length) this.idle = 0; const s = this.short(d, raw.length); this.list.push(s); this.emit('block', s); for (const r of d.receipts) { const x = this.sent.get(hex(r.id)); if (x) { x.done({ height: d.height, ok: r.ok, error: r.error, output: r.output, created: r.created, gas: r.gas, fee: r.gas * x.t.price }); this.sent.delete(hex(r.id)); } } for (const [id, x] of this.sent) if (x.t.until <= BigInt(d.height)) { x.done({ height: d.height, ok: false, error: 'expired' }); this.sent.delete(id); } if (this.idle >= this.rest && !this.sent.size) { this.running = false; this.emit('note', { kind: 'asleep' }); } }
  }
  short(d, size) { const h = d.block.header; return { height: d.height, id: hex(d.id), time: h.time, proposer: h.proposer, round: d.commit.round, txs: d.block.txs.length, evidence: d.block.evidence.map((e) => e.a.index), signers: d.commit.sigs.map((s) => s.index), gas: Number(h.gas), size }; }
  seen({ from, to, m, at, arrives }) { let kind = null; if (m.t === 'tx') kind = 'tx'; else { const i = this.w.nodes.findIndex((x) => x.name === from); if (m.t === 'proposal' && m.index === i) kind = 'proposal'; if (m.t === 'vote' && m.index === i) kind = m.type === K.PREVOTE ? 'prevote' : 'precommit'; } if (kind) this.emit('msg', { from, to, kind, nil: m.t === 'vote' && same(m.id, B.ZERO32), late: Math.max(0, at - this.v), ms: arrives - at }); }
  state() { const { net, nodes } = this.w, best = this.best; return { time: net.time, height: best.tip.height, running: this.running, speed: this.speed, cut: !!net.cut, pool: best.pool.size, waiting: Math.max(0, best.tip.time + best.wait.block - net.time), nodes: nodes.map((n, i) => ({ name: n.name, height: n.tip.height, round: n.round, step: n.step, turn: n.step !== undefined && n.proposerOf(n.round || 0) === i, power: best.tip.validators[i].power, off: net.off.has(n.name), evil: !!this.evil[i], signed: [...(n.votes?.get(`${K.PRECOMMIT}/${n.round}`)?.values() || [])].filter((l) => l.some((v) => !same(v.id, B.ZERO32))).length })) }; }
  /** The clock jumps without anything happening: the network sleeps, or a test wants to be in next week. */
  skip(ms) { this.w.net.skip(ms); this.v += ms; }
  /** Lets the time run until the next block is final, as fast as this computer can. */
  async mine() { while (this.busy) await new Promise((r) => setTimeout(r, 2)); this.busy = true; const h = this.top; try { for (let i = 0; i < 2000 && this.top === h; i++) { this.v += 100; await this.w.net.run(this.v); } } finally { this.busy = false; } B.need(this.top > h, 'message/form', 'no block became final'); this.changed = true; return this.top; }
  /** Helpers for tests, with the names other test networks use for them. */
  tools() {
    const n = (v, max) => { const b = typeof v === 'number' ? v : Number(v); B.need(Number.isSafeInteger(b) && b >= 0 && b <= max, 'message/form', 'a whole number is expected'); return b; }, h = (v) => `0x${v.toString(16)}`, year = 366 * 86400 * 100;
    return { evm_mine: async () => { await this.mine(); return '0x0'; }, hardhat_mine: async ([k = 1]) => { for (let i = n(k, 100); i > 0; i--) await this.mine(); return true; }, anvil_mine: async ([k = 1]) => { for (let i = n(k, 100); i > 0; i--) await this.mine(); return null; },
      evm_increaseTime: ([s]) => { this.skip(n(s, year) * 1000); return h(n(s, year)); }, evm_setNextBlockTimestamp: ([t]) => { const ms = n(t, 1e11) * 1000 - this.w.net.time; B.need(ms > 0, 'message/form', 'the time of the next block has to be later than now'); this.skip(ms); return null; }, vq_accounts: () => this.wallets.map((k) => ({ address: `0x${hex(k.address)}`, key: `0x${hex(k.secret)}` })) };
  }
  touch() { this.idle = 0; if (!this.running) { this.running = true; this.changed = true; } }

  /** Moves the clock. Called many times a second; a slow phone simply gets a slower network. */
  async tick(ms) { if (this.busy || !this.running || !this.w) return false; this.busy = true; try { this.v += ms * this.speed; await this.w.net.run(this.v); } finally { this.busy = false; } const c = this.changed; this.changed = false; return c; }

  // ---- wallet
  person(x) { return this.keys[x]?.address || C.parseAddress(x); }
  balance(who) { const a = this.person(who), s = this.best.tip.state; return { balance: s.balance(a).toString(), nonce: Number(s.nonce(a)), text: C.addressText(a) }; }
  balances() { return Object.fromEntries(Object.keys(this.keys).map((n) => [n, this.best.tip.state.balance(this.keys[n].address).toString()])); }
  next(k) { const b = this.best; return b.tip.state.nonce(k.address) + BigInt([...b.pool.values()].filter((t) => same(t.from, k.address)).length); }
  /** Hands a transaction to the network. The nearest node checks it at once, so a refusal comes back immediately. */
  submit(t) { this.touch(); this.best.addTx(t); const id = hex(T.txId(t)); this.w.net.send('wallet', { t: 'tx', tx: T.encodeTx(t) }); let done; const final = new Promise((r) => { done = r; }); this.sent.set(id, { t, done }); this.changed = true; return { id, size: T.encodeTx(t).length, final }; }
  make(who, o) { const k = this.keys[who]; return T.makeTx(k, { chain: this.best.tip.chain, nonce: this.next(k), until: this.best.tip.height + 60, price: PRICE, ...o }); }
  pay({ from = 'me', to, amount }) { return this.submit(this.make(from, { to: this.person(to), value: BigInt(amount) })); }

  // ---- contracts
  async play({ scene, text = '' }) {
    const s = SCENES.find((x) => x.id === scene), t = this.templates.find((x) => x.id === s.template); B.need(t, 'message/form'); const c = { ...Object.fromEntries(NAMES.map((n) => [n, this.keys[n].address])), now: Math.floor(this.w.net.time / 1000), print: await fingerprint(text) }, p = (this.plays[scene] = { s, t, c, at: null, step: 0 });
    const r = this.submit(this.make('me', { kind: T.CREATE, data: launchData(t, s.values(c)), gas: 5_000_000 })); return { ...r, final: r.final.then((f) => { p.at = f.created; return { ...f, address: f.created && C.addressText(f.created), hex: f.created && hex(f.created), held: f.created ? '0' : null }; }) };
  }
  step({ scene }) {
    const p = this.plays[scene]; B.need(p?.at, 'message/form'); const s = p.s.steps[p.step], r = this.submit(this.make(s.who, { to: p.at, value: s.value || 0n, data: s.send ? undefined : callData(p.t.abi, s.call, s.args ? s.args(p.c) : []), gas: 600_000 }));
    return { ...r, final: r.final.then(async (f) => { p.step++; const out = { ...f, refusal: f.ok ? '' : refusal(p.t.abi, f.output), held: this.best.tip.state.balance(p.at).toString() }; if (p.step === p.s.steps.length && p.s.look) { const q = p.s.look(p.c), o = await this.read(p.at, callData(p.t.abi, q.call, q.args)); out.look = q.say(o.output, (v) => new Date(Number(v) * 1000).toISOString().slice(0, 19).replace('T', ' ') + ' UTC'); } return out; }) };
  }
  read(to, data) { const t = this.best.tip; return X.readContract(t.state, { to, data, block: { height: t.height + 1, time: Math.floor(this.w.net.time), parent: t.id, gasLimit: 30_000_000 } }); }
  launch({ code }) { const r = this.submit(this.make('me', { kind: T.CREATE, data: B.unhex(code.replace(/\s/g, '')), gas: 8_000_000 })); return { ...r, final: r.final.then((f) => ({ ...f, address: f.created && C.addressText(f.created), hex: f.created && hex(f.created) })) }; }
  call({ to, data, value = '0' }) { return this.submit(this.make('me', { to: this.person(to), data: B.unhex(data.replace(/\s/g, '')), value: BigInt(value), gas: 3_000_000 })); }

  // ---- trouble
  sleep({ index, on }) { this.touch(); const n = this.w.nodes[index].name; if (on) this.w.net.off.add(n); else this.w.net.off.delete(n); this.changed = true; }
  lie({ index }) { this.touch(); if (this.evil[index]) return; this.evil[index] = true; EVIL['two-faces'](this.w.nodes[index], this.w.net); this.changed = true; }
  cut({ on }) { this.touch(); this.w.net.cut = on ? new Set(['V1', 'V2']) : null; this.changed = true; }
  /** The forger's bench: a payment in which every field can be wrong. */
  forge({ from = 'anya', to = 'thief', amount = '0', after = null, number = 'right', chain = 'this', life = 'right', signer = 'thief' }) {
    const owner = this.keys[from], n = this.best.tip.state.nonce(owner.address), base = { chain: chain === 'this' ? this.best.tip.chain : C.hash('another network'), from: owner.address, to: this.person(to), value: BigInt(amount), nonce: number === 'right' ? this.next(owner) : number === 'old' ? (n > 0n ? n - 1n : 0n) : n + 5n, until: life === 'right' ? this.best.tip.height + 60 : life === 'old' ? Math.max(0, this.best.tip.height - 1) : this.best.tip.height + 5000, price: PRICE };
    const key = signer === 'owner' ? owner : signer === 'half' ? { ...owner, secret: { ed: owner.secret.ed, ml: this.keys.thief.secret.ml } } : this.keys[signer]; let t = T.makeTx(key, base); if (after !== null && after !== '') t = { ...t, value: BigInt(after) }; return t;
  }
  forgeHex(o) { return hex(T.encodeTx(this.forge(o))); }
  raw({ data }) { return this.submit(T.decodeTx(B.unhex(data.replace(/\s/g, '')))); }

  // ---- looking and checking
  who(a) { return this.names.get(hex(a)) || null; }
  block({ height }) {
    const n = this.best, raw = n.blocks[height - 1], b = K.decodeBlock(raw), c = n.commits[height - 1], h = b.header; return { ...this.list.find((x) => x.height === height), header: { chain: hex(h.chain), parent: hex(h.parent), txRoot: hex(h.txRoot), signatureRoot: hex(h.signatureRoot), receiptRoot: hex(h.receiptRoot), stateRoot: hex(h.stateRoot), validators: hex(h.validators) }, signatures: c.sigs.map((s) => ({ index: s.index, start: hex(s.sig.slice(0, 12)), size: s.sig.length })),
      list: b.txs.map((t) => ({ id: hex(T.txId(t)), from: C.addressText(t.from), fromName: this.who(t.from), to: t.to.length ? C.addressText(t.to) : null, toName: t.to.length ? this.who(t.to) : null, value: t.value.toString(), kind: t.kind, scheme: T.schemeName(t.scheme), nonce: Number(t.nonce), size: T.encodeTx(t).length, data: t.data.length })) };
  }
  prove({ who }) { const n = this.best, a = this.person(who), p = n.tip.state.prove(a), h = n.tip.header; B.need(h, 'state/no-account'); const acc = L.verifyAccount(h.stateRoot, p, a); return { height: n.tip.height, root: hex(h.stateRoot), leaf: hex(p.leaf), leafHash: hex(leafHash(p.leaf)), index: p.proof.index, count: p.proof.count, path: p.proof.path.map(hex), balance: acc.balance.toString(), bytes: p.leaf.length + 32 * p.proof.path.length, whole: n.blocks.reduce((s, b) => s + b.length, 0) }; }
  /** Checks a proof the visitor may have changed by hand. */
  checkProof({ root, leaf, index, count, path }) { const a = L.verifyAccount(B.unhex(root), { leaf: B.unhex(leaf), proof: { index, count, path: path.map(B.unhex) } }); return a.balance.toString(); }
  file() { return L.exportChain(this.best); }
}
/** Checks a chain file from the first block to the last. */
export async function checkFile(file, onBlock = () => {}) { C.forget(); const t0 = performance.now(), tip = await L.verifyFull(file, { onBlock: (t) => onBlock(t.height) }); return { height: tip.height, id: hex(tip.id), chain: hex(tip.chain), accounts: tip.state.accounts.size, ms: performance.now() - t0, supply: tip.state.supply().toString() }; }
