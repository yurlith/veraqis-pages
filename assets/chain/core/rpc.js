// VERAQIS test chain — requests. JSON-RPC 2.0 with the method names of Ethereum (execution-apis), so that ethers, viem, Hardhat,
// Foundry, Remix and MetaMask can ask this network without knowing it. The network behind it stays our own: a block is final at
// once ("latest", "safe" and "finalized" are the same), hashes and state proofs are those of this chain, and vq_… methods give
// what Ethereum does not have: a balance with a Merkle proof and the validators' signatures, checkable without trusting us.
// The module needs no server. It runs in a page, in a worker, and in node.mjs on a developer's own computer.
import { keccak_256 } from '../vendor/crypto.js';
import { EMPTY, Reject, Writer, ZERO32, hex, need, same, unhex } from './bytes.js';
import { addressText, hash } from './crypto.js';
import { encodeGenesis, quorum, writeCommit, writeHeader } from './block.js';
import { CHAIN_NUMBER, ETHEREUM, LIMIT, decodeTx, encodeTx, fromEthereum, isCreate, minGas, schemeName, txId } from './tx.js';
import { runTx } from './execute.js';
import { checksum, createAddress, ethKey, signEth, signText } from './eth.js';

export const CLIENT = 'VERAQIS-test-chain/2', PRICE = 1_000_000_000n;      // the price wallets are told: 1 gwei, 0.000021 test coins for a payment
export const LIMITS = { batch: 100, logs: 10_000, filters: 100, idle: 300_000, states: 128, input: 1_000_000, call: 16_777_216n };
const NOBODY = new Uint8Array(20), NO_UNCLES = '0x1dcc4de8dec75d7aab85b567b6ccd41ad312451b948a7413f0a142fd40d49347';

/** An answer that is an error, with the numbers other tools expect. */
export class RpcError extends Error { constructor(code, message, data) { super(message); this.name = 'RpcError'; this.code = code; if (data !== undefined) this.data = data; } }
const bad = (message) => { throw new RpcError(-32602, message); };

// ---- numbers and bytes as Ethereum writes them
export const q = (n) => `0x${BigInt(n).toString(16)}`, x = (b) => `0x${hex(b)}`;
const hexOf = (v, what, length) => { if (typeof v !== 'string' || !/^0x([0-9a-fA-F]{2})*$/.test(v)) bad(`${what} has to be 0x and an even number of hexadecimal digits`); const b = unhex(v); if (length !== undefined && b.length !== length) bad(`${what} has to be ${length} bytes long, it has ${b.length}`); return b; };
const addressOf = (v, what = 'the address') => { const b = hexOf(v, what, 20); if (/[a-f]/.test(v.slice(2)) && /[A-F]/.test(v.slice(2)) && checksum(b) !== v) bad(`${what} has a typing error: its checksum (EIP-55) does not match`); return b; };
const number = (v, what, max = (1n << 256n) - 1n) => { let n; if (typeof v === 'number' && Number.isSafeInteger(v)) n = BigInt(v); else if (typeof v === 'string' && /^0x[0-9a-fA-F]{1,64}$/.test(v)) n = BigInt(v); else bad(`${what} has to be a number like "0x10"`); if (n < 0n || n > max) bad(`${what} is out of range`); return n; };
const slot = (v) => { if (typeof v !== 'string' || !/^0x[0-9a-fA-F]{1,64}$/.test(v)) bad('the storage slot has to be a number like "0x0"'); return unhex(v.slice(2).padStart(64, '0')); };

// ---- the 2048-bit filter that tells quickly whether a block may contain an event
export function bloom(logs) { const b = new Uint8Array(256); for (const l of logs) for (const part of [l.address, ...l.topics]) { const h = keccak_256(part); for (const i of [0, 2, 4]) { const bit = ((h[i] << 8) | h[i + 1]) & 2047; b[255 - (bit >> 3)] |= 1 << (bit & 7); } } return b; }

/** The text a contract gives when it refuses: Error(string) or a panic number. */
export function reason(out) {
  if (out.length >= 68 && hex(out.slice(0, 4)) === '08c379a0') { const n = Number(BigInt(x(out.slice(36, 68)))); if (n <= out.length - 68) return new TextDecoder().decode(out.slice(68, 68 + n)); }
  if (out.length === 36 && hex(out.slice(0, 4)) === '4e487b71') return `panic code ${q(BigInt(x(out.slice(4))))}`; return '';
}
const reverted = (out, error) => (error === 'revert' ? new RpcError(3, `execution reverted${reason(out) ? `: ${reason(out)}` : ''}`, x(out)) : new RpcError(-32000, error || 'execution failed', x(out)));

const PLAIN = { 'tx/used-number': 'nonce too low', 'tx/gap': 'nonce too high: earlier payments of this account are missing', 'tx/balance': 'insufficient funds for gas * price + value', 'tx/gas-low': 'intrinsic gas too low', 'tx/gas-limit': 'exceeds the gas limit of one transaction (16777216, EIP-7825)', 'tx/other-chain': `invalid chain id: this network is ${CHAIN_NUMBER}, and payments without a chain number are not accepted`, 'tx/price': 'transaction underpriced: the price is zero', 'pool/same-number': 'replacement transaction underpriced', 'tx/signature': 'invalid sender: the signature is wrong', 'tx/from-contract': 'sender not an eoa', 'tx/too-big': 'oversized data', 'pool/full': 'txpool is full', 'pool/per-sender': 'too many waiting transactions of this account', 'tx/no-ethereum': 'this network does not accept signatures of Ethereum wallets', 'tx/not-owner': 'this account belongs to a key of the other kind' };
const refused = (e) => (e instanceof Reject ? new RpcError(-32000, PLAIN[e.code] || (e.code.startsWith('eth/') ? `invalid transaction: ${e.detail || e.code.slice(4)}` : e.code), { code: e.code, detail: e.detail || '' }) : e);

export class Rpc {
  /** `node()` gives the validator to ask, `submit(t)` hands a transaction to the network, `clock()` is its time in milliseconds, `keys` are open test keys. */
  constructor({ node, submit, clock, keys = [], tools = {} }) { Object.assign(this, { node, submit, clock, tools }); this.keys = new Map(keys.map((s) => { const k = ethKey(s); return [hex(k.address), k]; })); this.records = []; this.found = new Map(); this.filters = new Map(); this.subs = new Map(); this.pending = []; this.n = 0; }

  /** Every final block passes through here once, in order; with it the index grows. */
  add(tip, block) {
    const height = this.records.length; need(tip.height === height, 'message/form', `block ${tip.height} after ${height - 1}`); let used = 0n, logs = 0;
    const r = { height, id: tip.id, time: tip.time, header: block?.header || null, state: tip.state, size: block ? 0 : encodeGenesis(tip.genesis).length, all: [], txs: (block?.txs || []).map((t, i) => { const y = tip.receipts[i]; used += y.gas; const e = { t, i, height, hash: t.kind === ETHEREUM ? t.eth.id : txId(t), receipt: y, used, logs: y.logs.map((l, k) => ({ ...l, n: logs + k })) }; logs += y.logs.length; return e; }) };
    for (const e of r.txs) { this.found.set(hex(e.hash), e); for (const l of e.logs) r.all.push({ ...l, e }); } r.bloom = bloom(r.all); this.records.push(r); const old = this.records[height - LIMITS.states]; if (old && old.height) old.state = null;      // the first state and the last 128 are kept
    for (const [id, s] of this.subs) { if (s.kind === 'newHeads') s.push(id, this.showBlock(r, false, true)); if (s.kind === 'logs') for (const l of this.pick(r, s.want)) s.push(id, this.showLog(r, l)); }
    for (const f of [...this.filters]) if (this.clock() - f[1].asked > LIMITS.idle) this.filters.delete(f[0]); return r;
  }
  heardTx(hashHex) { this.pending.push(hashHex); if (this.pending.length > 5000) { this.pending.splice(0, 1000); for (const f of this.filters.values()) if (f.kind === 'pending') f.at = Math.max(0, f.at - 1000); } for (const [id, s] of this.subs) if (s.kind === 'newPendingTransactions') s.push(id, hashHex); }

  // ---- which block is meant
  get top() { return this.records.length - 1; }
  record(tag) {
    if (tag && typeof tag === 'object') { if (tag.blockHash !== undefined) { const h = hexOf(tag.blockHash, 'the block hash', 32); return this.records.findLast((r) => same(r.id, h)) || null; } tag = tag.blockNumber; }
    if (tag === undefined || tag === null || tag === 'latest' || tag === 'pending' || tag === 'safe' || tag === 'finalized') return this.records.at(-1); if (tag === 'earliest') return this.records[0]; const n = number(tag, 'the block'); return n <= BigInt(this.top) ? this.records[Number(n)] : null;
  }
  at(tag) { const r = this.record(tag); if (!r) throw new RpcError(-32000, 'header not found'); if (!r.state) throw new RpcError(-32000, `the state of block ${r.height} is not kept any more; the last ${LIMITS.states} are`); return r; }
  /** The surroundings a call sees: those of the block after `r`. */
  ctx(r) { return { height: r.height + 1, time: Math.max(r.time + 1, r.height === this.top ? Math.floor(this.clock()) : r.time + 1), parent: r.id, gasLimit: this.node().tip.genesis.gasLimit }; }

  // ---- how things are shown
  showBlock(r, full = false, headOnly = false) {
    const h = r.header, g = this.node().tip.genesis, out = { number: q(r.height), hash: x(r.id), parentHash: x(h ? h.parent : ZERO32), nonce: '0x0000000000000000', sha3Uncles: NO_UNCLES, logsBloom: x(r.bloom), transactionsRoot: x(h ? h.txRoot : ZERO32), stateRoot: x(h ? h.stateRoot : this.records[0].root ||= this.records[0].state.root()), receiptsRoot: x(h ? h.receiptRoot : ZERO32), miner: x(NOBODY), difficulty: '0x0', totalDifficulty: '0x0', extraData: '0x', gasLimit: q(g.gasLimit), gasUsed: q(h ? h.gas : 0n), timestamp: q(Math.floor(r.time / 1000)), baseFeePerGas: '0x0', mixHash: x(h ? hash('VQ/random/1', h.parent) : ZERO32) };
    if (headOnly) return out; const raw = r.height ? this.node().blocks[r.height - 1] : null; return { ...out, size: q(raw ? raw.length : r.size), uncles: [], transactions: r.txs.map((e) => (full ? this.showTx(e) : x(e.hash))) };
  }
  showTx(e, waiting = null) {
    const t = waiting || e.t, eth = t.eth, r = e && this.records[e.height], out = { hash: x(eth ? eth.id : txId(t)), type: q(eth ? eth.type : 0), chainId: q(CHAIN_NUMBER), nonce: q(t.nonce), from: x(t.from), to: t.to.length ? x(t.to) : null, value: q(t.value), gas: q(t.gas), gasPrice: q(t.price), input: x(t.data), blockHash: r ? x(r.id) : null, blockNumber: r ? q(r.height) : null, transactionIndex: e ? q(e.i) : null };
    if (!eth) return { ...out, v: '0x0', r: '0x0', s: '0x0', vqScheme: schemeName(t.scheme) };      // a payment through our own door: no Ethereum signature exists
    if (eth.type) Object.assign(out, { accessList: t.access.map((a) => ({ address: x(a.address), storageKeys: a.keys.map(x) })), yParity: q(eth.parity) }); if (eth.type === 2) Object.assign(out, { maxFeePerGas: q(eth.cap), maxPriorityFeePerGas: q(eth.tip) });
    return { ...out, v: q(eth.type ? eth.parity : BigInt(CHAIN_NUMBER) * 2n + 35n + BigInt(eth.parity)), r: q(eth.r), s: q(eth.s), vqScheme: schemeName(t.scheme) };
  }
  showLog(r, l) { return { address: x(l.address), topics: l.topics.map(x), data: x(l.data), blockNumber: q(r.height), blockHash: x(r.id), blockTimestamp: q(Math.floor(r.time / 1000)), transactionHash: x(l.e.hash), transactionIndex: q(l.e.i), logIndex: q(l.n), removed: false }; }
  showReceipt(e) { const r = this.records[e.height], { t, receipt: y } = e; return { transactionHash: x(e.hash), transactionIndex: q(e.i), blockHash: x(r.id), blockNumber: q(r.height), from: x(t.from), to: t.to.length ? x(t.to) : null, cumulativeGasUsed: q(e.used), gasUsed: q(y.gas), effectiveGasPrice: q(t.price), contractAddress: isCreate(t) ? x(y.created || createAddress(t.from, t.nonce)) : null, logs: e.logs.map((l) => this.showLog(r, { ...l, e })), logsBloom: x(bloom(y.logs)), type: q(t.eth ? t.eth.type : 0), status: y.ok ? '0x1' : '0x0' }; }

  // ---- events
  wanted(f = {}) {
    if (!f || typeof f !== 'object') bad('the filter has to be an object'); const list = f.address === undefined || f.address === null ? null : (Array.isArray(f.address) ? f.address : [f.address]).map((a) => hex(addressOf(a))); if (list && list.length > 1000) bad('too many addresses');
    if (f.topics !== undefined && (!Array.isArray(f.topics) || f.topics.length > 4)) bad('topics has to be a list of at most four'); return { list, topics: (f.topics || []).map((t) => (t === null || t === undefined ? null : (Array.isArray(t) ? t : [t]).map((y) => hex(hexOf(y, 'a topic', 32))))) };
  }
  pick(r, { list, topics }) { return r.all.filter((l) => (!list || list.includes(hex(l.address))) && topics.every((t, i) => !t || !t.length || (l.topics[i] && t.includes(hex(l.topics[i]))))); }
  logs(f, from = null) {
    const want = this.wanted(f), rs = f.blockHash !== undefined ? [this.record({ blockHash: f.blockHash }) || (() => { throw new RpcError(-32000, 'unknown block'); })()] : (() => { const a = from ?? (this.record(f.fromBlock ?? 'latest') || { height: this.top + 1 }).height, b = (this.record(f.toBlock ?? 'latest') || { height: this.top }).height; return this.records.slice(a, b + 1); })(), out = [];
    for (const r of rs) for (const l of this.pick(r, want)) { out.push(this.showLog(r, l)); if (out.length > LIMITS.logs) throw new RpcError(-32005, `more than ${LIMITS.logs} events; ask for fewer blocks`); } return out;
  }

  // ---- trying something out without sending it
  request(o, r) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) bad('the call has to be an object with "to", "data" …'); if (o.data !== undefined && o.input !== undefined && o.data !== o.input) bad('"data" and "input" differ'); const from = o.from ? addressOf(o.from, '"from"') : NOBODY, to = o.to ? addressOf(o.to, '"to"') : EMPTY, data = o.input ?? o.data ? hexOf(o.input ?? o.data, '"data"') : EMPTY; if (data.length > LIMIT.data) bad('the data is too long');
    const price = o.maxFeePerGas !== undefined ? number(o.maxFeePerGas, 'maxFeePerGas', (1n << 64n) - 1n) : o.gasPrice !== undefined ? number(o.gasPrice, 'gasPrice', (1n << 64n) - 1n) : 0n, access = (o.accessList || []).map((a) => ({ address: addressOf(a.address), keys: (a.storageKeys || []).map((k) => hexOf(k, 'a storage key', 32)) }));
    return { chain: ZERO32, kind: ETHEREUM, from, to, data, access, value: o.value !== undefined ? number(o.value, 'value', (1n << 128n) - 1n) : 0n, nonce: r.state.nonce(from), price, cap: price, gas: o.gas !== undefined ? number(o.gas, 'gas') : null, scheme: 4, pub: EMPTY, sig: EMPTY };
  }
  /** Runs a call on a copy of the state. A call without a price needs no money for its gas. */
  async try(t, r, gas, watch) {
    const s = r.state.fork(); if (t.price === 0n && s.balance(t.from) < t.value && !t.value) await s.credit(t.from, 0n); if (s.balance(t.from) < t.value + gas * t.price) throw new RpcError(-32000, 'insufficient funds for gas * price + value'); return runTx(s, { ...t, gas }, r.ctx || this.ctx(r), watch);
  }
  async call(o, tag) { const r = this.at(tag), t = this.request(o, r), least = minGas({ ...t, kind: ETHEREUM }); let gas = t.gas === null || t.gas > LIMITS.call ? LIMITS.call : t.gas; if (gas < least) throw new RpcError(-32000, `intrinsic gas too low: at least ${least}`); const y = await this.try(t, r, gas); if (!y.ok) throw reverted(y.output, y.error); return x(y.output); }
  /** The smallest amount of gas with which the call succeeds, found by halving. */
  async estimate(o, tag) {
    const r = this.at(tag), t = this.request(o, r), least = minGas({ ...t, kind: ETHEREUM }); let hi = t.gas === null || t.gas > LIMITS.call ? LIMITS.call : t.gas; if (t.price > 0n) { const can = (r.state.balance(t.from) - t.value) / t.price; if (can < hi) hi = can > 0n ? can : 0n; } if (hi < least) throw new RpcError(-32000, t.price > 0n && r.state.balance(t.from) < t.value + least * t.price ? 'insufficient funds for gas * price + value' : `intrinsic gas too low: at least ${least}`);
    const first = await this.try(t, r, hi); if (!first.ok) throw reverted(first.output, first.error); let lo = first.gas - 1n; if (lo < least - 1n) lo = least - 1n; const ok = async (g) => (await this.try(t, r, g)).ok; let guess = first.gas < least ? least : first.gas; if (await ok(guess)) return q(guess);
    guess = (first.gas * 65n) / 64n + 3000n; if (guess < hi && (await ok(guess))) hi = guess; while (hi - lo > 1n && hi - lo > hi / 200n) { const m = (hi + lo) / 2n; if (await ok(m)) hi = m; else lo = m; } return q(hi);
  }
  /** Every call inside one transaction as a tree: who called whom with what, what came back, where it broke ("callTracer"). */
  async trace(t, r, gas, price) {
    const stack = [], root = { calls: [] }; stack.push(root); const y = await this.try({ ...t, price, cap: price }, r, gas, (evm) => {
      evm.events.on('beforeMessage', (m, next) => { const c = { type: !m.to ? (m.salt ? 'CREATE2' : 'CREATE') : m.delegatecall ? 'DELEGATECALL' : m.isStatic && stack.length > 1 ? 'STATICCALL' : 'CALL', from: x(m.caller.bytes), to: m.to ? x((m.delegatecall && m._codeAddress ? m._codeAddress : m.to).bytes) : null, value: q(m.value || 0n), gas: q(m.gasLimit), input: x(m.data || EMPTY), calls: [] }; stack.at(-1).calls.push(c); stack.push(c); next?.(); });
      evm.events.on('afterMessage', (z, next) => { const c = stack.pop(), e = z.execResult; c.gasUsed = q(e.executionGasUsed); c.output = x(e.returnValue || EMPTY); if (z.createdAddress && !c.to) c.to = x(z.createdAddress.bytes); if (e.exceptionError) { c.error = e.exceptionError.error === 'revert' ? 'execution reverted' : String(e.exceptionError.error); const w = reason(e.returnValue || EMPTY); if (w) c.revertReason = w; } if (!c.calls.length) delete c.calls; next?.(); });
    }); const top = root.calls[0] || { type: 'CALL', from: x(t.from), to: x(t.to), value: q(t.value), input: x(t.data), output: '0x' }; return { ...top, gas: q(gas), gasUsed: q(y.gas) };
  }
  async retrace(e, o) { if (o && o.tracer !== undefined && o.tracer !== 'callTracer') bad('only the tracer "callTracer" exists here'); const before = this.records[e.height - 1], r = this.records[e.height]; if (!before.state) throw new RpcError(-32000, 'the state before this block is not kept any more'); const s = before.state.fork(), ctx = { height: r.height, time: r.time, parent: before.id, gasLimit: this.node().tip.genesis.gasLimit }; for (const p of r.txs.slice(0, e.i)) await runTx(s, p.t, ctx); return this.trace(e.t, { state: s, ctx }, e.t.gas, e.t.price); }

  // ---- sending
  send(t) { try { const id = t.eth ? x(t.eth.id) : x(txId(t)); if (this.found.has(id.slice(2))) throw new RpcError(-32000, 'already known'); const had = this.waiting(id); this.submit(t); if (!had) this.heardTx(id); return id; } catch (e) { throw refused(e); } }
  waiting(id) { for (const t of this.node().pool.values()) if ((t.eth ? x(t.eth.id) : x(txId(t))) === id) return t; return null; }
  key(a) { const k = this.keys.get(hex(a)); if (!k) throw new RpcError(4100, `the network holds no key for ${checksum(a)}; sign with your own wallet and use eth_sendRawTransaction`); return k; }
  next(a) { const b = this.node(); return b.tip.state.nonce(a) + BigInt([...b.pool.values()].filter((t) => same(t.from, a)).length); }
  async signed(o) {
    const r = this.records.at(-1), t = this.request(o, r), k = this.key(t.from), type = o.type !== undefined ? Number(number(o.type, 'type', 2n)) : o.gasPrice !== undefined ? (t.access.length ? 1 : 0) : 2, tip = type === 2 ? (o.maxPriorityFeePerGas !== undefined ? number(o.maxPriorityFeePerGas, 'maxPriorityFeePerGas', (1n << 64n) - 1n) : t.price || PRICE) : t.price || PRICE, cap = type === 2 && o.maxFeePerGas !== undefined ? t.price : tip;
    if (cap < tip) bad('maxFeePerGas is below maxPriorityFeePerGas'); return signEth(k.secret, { type, chainNumber: CHAIN_NUMBER, nonce: o.nonce !== undefined ? number(o.nonce, 'nonce') : this.next(t.from), tip, cap, gas: t.gas ?? BigInt(await this.estimate({ ...o, gasPrice: undefined, maxFeePerGas: undefined })), to: t.to, value: t.value, data: t.data, access: t.access });
  }

  // ---- the methods
  METHODS = {
    web3_clientVersion: () => CLIENT, web3_sha3: ([d]) => x(keccak_256(hexOf(d, 'the data'))), net_version: () => String(CHAIN_NUMBER), net_listening: () => true, net_peerCount: () => q(this.node().tip.validators.length - 1), rpc_modules: () => ({ eth: '1.0', net: '1.0', web3: '1.0', debug: '1.0', vq: '1.0' }),
    eth_chainId: () => q(CHAIN_NUMBER), eth_blockNumber: () => q(this.top), eth_syncing: () => false, eth_mining: () => false, eth_hashrate: () => '0x0', eth_coinbase: () => x(NOBODY), eth_protocolVersion: () => '0x44', eth_gasPrice: () => q(PRICE), eth_maxPriorityFeePerGas: () => q(PRICE), eth_blobBaseFee: () => '0x1',
    eth_feeHistory: ([count, newest, percent]) => { const r = this.record(newest) || bad('unknown block'), n = Math.min(Number(number(count, 'the number of blocks', 1024n)), r.height + 1), rs = this.records.slice(r.height + 1 - n, r.height + 1), g = this.node().tip.genesis.gasLimit; if (percent !== undefined && percent !== null && (!Array.isArray(percent) || percent.length > 100 || percent.some((p, i) => typeof p !== 'number' || p < 0 || p > 100 || (i && p < percent[i - 1])))) bad('reward percentiles have to be growing numbers from 0 to 100'); return { oldestBlock: q(r.height + 1 - n), baseFeePerGas: Array(n + 1).fill('0x0'), gasUsedRatio: rs.map((b) => Number(b.header?.gas || 0n) / g), ...(percent?.length ? { reward: rs.map((b) => percent.map(() => q(b.txs.length ? b.txs.reduce((m, e) => (e.t.price < m ? e.t.price : m), b.txs[0].t.price) : PRICE))) } : {}) }; },
    eth_accounts: () => [...this.keys.values()].map((k) => x(k.address)), eth_requestAccounts: () => this.METHODS.eth_accounts(),
    eth_getBalance: ([a, tag]) => { const r = this.at(tag); return q(r.state.balance(addressOf(a))); }, eth_getTransactionCount: ([a, tag]) => { const b = addressOf(a); return q(tag === 'pending' ? this.next(b) : this.at(tag).state.nonce(b)); },
    eth_getCode: async ([a, tag]) => x(await this.at(tag).state.getCode({ bytes: addressOf(a) })), eth_getStorageAt: async ([a, s, tag]) => { const k = slot(s), v = await this.at(tag).state.getStorage({ bytes: addressOf(a) }, k); return `0x${hex(v).padStart(64, '0')}`; },
    eth_getProof: () => { throw new RpcError(-32004, 'the state of this chain is not a Merkle-Patricia tree; use vq_getProof, it also carries the signatures of the validators'); },
    eth_call: ([o, tag, over]) => { if (over && Object.keys(over).length) bad('changing the state for a call is not supported'); return this.call(o, tag); }, eth_estimateGas: ([o, tag]) => this.estimate(o, tag),
    eth_getBlockByNumber: ([tag, full]) => { const r = this.record(tag); return r && this.showBlock(r, !!full); }, eth_getBlockByHash: ([h, full]) => { const r = this.record({ blockHash: h }); return r && this.showBlock(r, !!full); },
    eth_getBlockTransactionCountByNumber: ([tag]) => { const r = this.record(tag); return r && q(r.txs.length); }, eth_getBlockTransactionCountByHash: ([h]) => { const r = this.record({ blockHash: h }); return r && q(r.txs.length); }, eth_getUncleCountByBlockNumber: ([tag]) => (this.record(tag) ? '0x0' : null), eth_getUncleCountByBlockHash: ([h]) => (this.record({ blockHash: h }) ? '0x0' : null),
    eth_getTransactionByHash: ([h]) => { const id = hexOf(h, 'the hash', 32), e = this.found.get(hex(id)); if (e) return this.showTx(e); const t = this.waiting(x(id)); return t ? this.showTx(null, t) : null; }, eth_getTransactionReceipt: ([h]) => { const e = this.found.get(hex(hexOf(h, 'the hash', 32))); return e ? this.showReceipt(e) : null; },
    eth_getTransactionByBlockNumberAndIndex: ([tag, i]) => { const e = this.record(tag)?.txs[Number(number(i, 'the index', 100000n))]; return e ? this.showTx(e) : null; }, eth_getTransactionByBlockHashAndIndex: ([h, i]) => { const e = this.record({ blockHash: h })?.txs[Number(number(i, 'the index', 100000n))]; return e ? this.showTx(e) : null; },
    eth_getRawTransactionByHash: ([h]) => { const e = this.found.get(hex(hexOf(h, 'the hash', 32))); return e ? x(e.t.raw || encodeTx(e.t)) : null; }, eth_getBlockReceipts: ([tag]) => { const r = this.record(typeof tag === 'string' && tag.length === 66 ? { blockHash: tag } : tag); return r && r.txs.map((e) => this.showReceipt(e)); },
    eth_getLogs: ([f]) => this.logs(f || {}),
    eth_newFilter: ([f]) => { this.wanted(f || {}); return this.filter({ kind: 'logs', f: f || {}, at: f?.fromBlock !== undefined ? (this.record(f.fromBlock) || { height: this.top + 1 }).height : this.top + 1 }); }, eth_newBlockFilter: () => this.filter({ kind: 'blocks', at: this.top + 1 }), eth_newPendingTransactionFilter: () => this.filter({ kind: 'pending', at: this.pending.length }), eth_uninstallFilter: ([id]) => this.filters.delete(String(id)),
    eth_getFilterChanges: ([id]) => { const f = this.filterOf(id), from = f.at; if (f.kind === 'pending') { f.at = this.pending.length; return this.pending.slice(from); } f.at = this.top + 1; if (f.kind === 'blocks') return this.records.slice(from).map((r) => x(r.id)); return this.logs({ ...f.f, blockHash: undefined }, from); }, eth_getFilterLogs: ([id]) => { const f = this.filterOf(id); if (f.kind !== 'logs') bad('this is not a filter for events'); return this.logs(f.f); },
    eth_sendRawTransaction: ([d]) => { const raw = hexOf(d, 'the transaction'); let t; try { t = fromEthereum(raw, this.node().tip.chain); } catch (e) { throw refused(e instanceof Reject ? e : new Reject('eth/form')); } return this.send(t); },
    eth_sendTransaction: async ([o]) => this.METHODS.eth_sendRawTransaction([x(await this.signed(o))]), eth_signTransaction: async ([o]) => { const raw = await this.signed(o); return { raw: x(raw), tx: this.showTx(null, fromEthereum(raw, this.node().tip.chain)) }; },
    personal_sign: ([d, a]) => x(signText(this.key(addressOf(a)).secret, /^0x([0-9a-fA-F]{2})*$/.test(d) ? unhex(d) : new TextEncoder().encode(String(d)))), eth_sign: ([a, d]) => this.METHODS.personal_sign([d, a]),
    debug_traceTransaction: ([h, o]) => { const e = this.found.get(hex(hexOf(h, 'the hash', 32))); if (!e) throw new RpcError(-32000, 'transaction not found'); return this.retrace(e, o); }, debug_traceCall: ([o, tag, how]) => { if (how && how.tracer !== undefined && how.tracer !== 'callTracer') bad('only the tracer "callTracer" exists here'); const r = this.at(tag), t = this.request(o, r); return this.trace(t, r, t.gas === null || t.gas > LIMITS.call ? LIMITS.call : t.gas, t.price); },
    evm_snapshot: () => { throw new RpcError(-32004, 'a final block of this network stays final, there is no way back; start a new network with the same seed instead'); }, evm_revert: () => this.METHODS.evm_snapshot(),

    // what Ethereum does not have
    vq_info: () => { const t = this.node().tip; return { chain: x(t.chain), number: CHAIN_NUMBER, height: t.height, blockMs: t.genesis.blockMs, gasLimit: q(t.genesis.gasLimit), needed: quorum(t.validators), validators: t.validators.map((v, i) => ({ index: i, scheme: schemeName(v.scheme), power: v.power, key: x(hash('VQ/key-short/1', v.pub)) })), doors: { hybrid: true, ethereum: !!t.genesis.rules.ethereum }, genesis: x(encodeGenesis(t.genesis)) }; },
    vq_getFinality: ([tag]) => { const r = this.record(tag); if (!r || !r.height) return null; const c = this.node().commits[r.height - 1]; return { height: r.height, hash: x(r.id), round: c.round, signers: c.sigs.map((s) => s.index), header: x(writeHeader(new Writer(), r.header).done()), commit: x(writeCommit(new Writer(), c).done()) }; },
    vq_getProof: ([a]) => { const r = this.records.at(-1); if (!r.height) throw new RpcError(-32000, 'there is no final block yet'); let p; try { p = r.state.prove(addressOf(a)); } catch (e) { throw refused(e); } return { ...this.METHODS.vq_getFinality([q(r.height)]), address: a, stateRoot: x(r.header.stateRoot), leaf: x(p.leaf), proof: { index: p.proof.index, count: p.proof.count, path: p.proof.path.map(x) } }; },
    vq_sendRawTransaction: ([d]) => { let t; try { t = decodeTx(hexOf(d, 'the transaction')); need(t.kind !== ETHEREUM, 'tx/version'); } catch (e) { throw refused(e); } return this.send(t); }, vq_address: ([a]) => { const b = addressOf(a); return { ethereum: checksum(b), text: addressText(b), bound: this.node().tip.state.key(b) ? x(this.node().tip.state.key(b)) : null }; },
  };
  filter(f) { if (this.filters.size >= LIMITS.filters) throw new RpcError(-32005, 'too many filters'); const id = q(++this.n); this.filters.set(id, { ...f, asked: this.clock() }); return id; }
  filterOf(id) { const f = this.filters.get(String(id)); if (!f) throw new RpcError(-32000, 'filter not found'); f.asked = this.clock(); return f; }
  subscribe(kind, f, push) { if (!['newHeads', 'logs', 'newPendingTransactions'].includes(kind)) bad(`there is no subscription "${kind}"`); if (this.subs.size >= LIMITS.filters) throw new RpcError(-32005, 'too many subscriptions'); const id = q(++this.n); this.subs.set(id, { kind, want: kind === 'logs' ? this.wanted(f) : null, push }); return id; }
  unsubscribe(id) { return this.subs.delete(String(id)); }

  /** One question, one answer. Throws RpcError. */
  async ask(method, params = [], push = null) {
    if (typeof method !== 'string') throw new RpcError(-32600, 'the method has to be a text'); if (!Array.isArray(params)) bad('params has to be a list'); if (params.length > 10) bad('too many parameters');
    if (method === 'eth_subscribe') { if (!push) throw new RpcError(-32004, 'subscriptions need a connection that stays open (WebSocket)'); return this.subscribe(params[0], params[1], push); } if (method === 'eth_unsubscribe') return this.unsubscribe(params[0]);
    const f = Object.hasOwn(this.METHODS, method) ? this.METHODS[method] : Object.hasOwn(this.tools, method) ? this.tools[method] : null; if (!f) throw new RpcError(-32601, `the method ${method.slice(0, 60)} does not exist`); if (!this.records.length) throw new RpcError(-32000, 'the network is just starting');
    try { return (await f(params)) ?? null; } catch (e) { if (e instanceof RpcError) throw e; if (e instanceof Reject) throw refused(e); throw new RpcError(-32603, 'internal error', String(e?.message || e).slice(0, 200)); }
  }
  /** JSON-RPC 2.0: text in, text out; several questions at once are allowed. Never throws. */
  async text(body, push = null) {
    const one = async (m) => { const id = m && typeof m === 'object' && (typeof m.id === 'string' || typeof m.id === 'number') ? m.id : null; try { if (!m || typeof m !== 'object' || Array.isArray(m) || m.jsonrpc !== '2.0' || typeof m.method !== 'string') throw new RpcError(-32600, 'this is not a JSON-RPC 2.0 request'); const r = await this.ask(m.method, m.params ?? [], push); return m.id === undefined ? null : { jsonrpc: '2.0', id, result: r }; } catch (e) { return m && typeof m === 'object' && !Array.isArray(m) && m.id === undefined && m.jsonrpc === '2.0' ? null : { jsonrpc: '2.0', id, error: { code: e.code || -32603, message: e.message, ...(e.data !== undefined ? { data: e.data } : {}) } }; } };
    const fail = (code, message) => JSON.stringify({ jsonrpc: '2.0', id: null, error: { code, message } }); if (body.length > 2 * LIMITS.input) return fail(-32600, 'the request is too long'); let m; try { m = JSON.parse(body); } catch { return fail(-32700, 'this is not JSON'); }
    if (!Array.isArray(m)) { const a = await one(m); return a ? JSON.stringify(a) : ''; } if (!m.length) return fail(-32600, 'an empty list of requests'); if (m.length > LIMITS.batch) return fail(-32600, `more than ${LIMITS.batch} requests at once`); const out = []; for (const y of m) { const a = await one(y); if (a) out.push(a); } return out.length ? JSON.stringify(out) : '';
  }
}
