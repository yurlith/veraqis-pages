// VERAQIS contract check: a small world for one test. Accounts, contract code and contract memory are plain maps with one long
// undo list, so "go back to the start" costs only what has changed. Contracts run on @ethereumjs/evm, unchanged.
import { createEVM, createCustomCommon, Mainnet, Account, Address } from '../../chain/vendor/evm.js';
import { hex, keccak, toBig, unhex } from './abi.js';

const EMPTY = new Uint8Array(0), H = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));
const key = (b) => { let s = ''; for (let i = 0; i < b.length; i++) s += H[b[i]]; return s; };
const key32 = (b) => (b.length === 32 ? key(b) : key(b).padStart(64, '0'));
const strip = (b) => { let i = 0; while (i < b.length && b[i] === 0) i++; return i ? b.slice(i) : b; };
const NONE = Symbol('none');

export class Ledger {      // the part @ethereumjs calls a state manager
  accounts = new Map(); codes = new Map(); slots = new Map(); undo = []; marks = []; first = new Map(); watch = null;
  originalStorageCache = { get: async (a, k) => this.getOriginalStorageSync(a.bytes, k), clear: () => this.first.clear() };
  #set(map, k, v) { this.undo.push(map, k, map.has(k) ? map.get(k) : NONE); if (v === undefined) map.delete(k); else map.set(k, v); }
  back(to) { const u = this.undo; while (u.length > to) { const v = u.pop(), k = u.pop(), map = u.pop(); if (v === NONE) map.delete(k); else map.set(k, v); } }
  get size() { return this.undo.length; }
  async getAccount(a) { const x = this.accounts.get(key(a.bytes)); return x && new Account(x.nonce, x.balance, undefined, x.codeHash); }
  async putAccount(a, x) { this.#set(this.accounts, key(a.bytes), x && { nonce: x.nonce, balance: x.balance, codeHash: x.codeHash }); }
  async deleteAccount(a) { const k = key(a.bytes); this.#set(this.accounts, k); this.#set(this.codes, k); await this.clearStorage(a); }
  async modifyAccountFields(a, f) { const x = (await this.getAccount(a)) || new Account(); for (const k of ['nonce', 'balance', 'codeHash']) if (f[k] !== undefined) x[k] = f[k]; await this.putAccount(a, x); }
  async putCode(a, code) { this.#set(this.codes, key(a.bytes), code); const x = (await this.getAccount(a)) || new Account(); x.codeHash = keccak(code); await this.putAccount(a, x); }
  getCodeSync(b) { return this.codes.get(key(b)) || EMPTY; }
  async getCode(a) { return this.getCodeSync(a.bytes); }
  async getCodeSize(a) { return this.getCodeSync(a.bytes).length; }
  getStorageSync(a, k) { return this.slots.get(key(a) + key32(k)) || EMPTY; }
  getOriginalStorageSync(a, k) { const id = key(a) + key32(k); if (!this.first.has(id)) this.first.set(id, this.slots.get(id) || EMPTY); return this.first.get(id); }
  putStorageSync(a, k, v) { const at = key(a), id = at + key32(k); v = strip(v); if (!this.first.has(id)) this.first.set(id, this.slots.get(id) || EMPTY); this.#set(this.slots, id, v.length ? v : undefined); this.watch?.(at, v); return true; }
  async getStorage(a, k) { return this.getStorageSync(a.bytes, k); }
  async putStorage(a, k, v) { this.putStorageSync(a.bytes, k, v); }
  async clearStorage(a) { const k = key(a.bytes); for (const id of [...this.slots.keys()]) if (id.startsWith(k)) this.#set(this.slots, id); }
  async checkpoint() { this.marks.push(this.undo.length); }
  async commit() { this.marks.pop(); }
  async revert() { this.back(this.marks.pop()); }
  async getStateRoot() { return new Uint8Array(32); }
  async setStateRoot() {} async hasStateRoot() { return false; } shallowCopy() { throw Error('one world only'); }
}

const header = (w) => ({ number: w.number, timestamp: w.time, coinbase: new Address(new Uint8Array(20).fill(0xcb)), difficulty: 0n, prevRandao: keccak(`block ${w.number} ${w.time}`), gasLimit: 60_000_000n, baseFeePerGas: 0n, getBlobGasPrice: () => 1n, getNextBlobGasPrice: () => 1n });
const why = (e) => (e ? String(e.error || e.message || e) : '');
export const CHAIN = 5651001n, START = 1_800_000_000n;      // block.chainid and the first block.timestamp of every test

export class World {
  time = START; number = 1000n; ledger = new Ledger(); gas = 8_000_000n; calls = 0;
  static async open() {
    const w = new World(), common = createCustomCommon({ chainId: Number(CHAIN), name: 'veraqis-check' }, Mainnet, { hardfork: 'osaka', customCrypto: { kzg: { verifyProof: () => false } } });
    w.evm = await createEVM({ common, stateManager: w.ledger, binary: true, allowUnlimitedContractSize: true, allowUnlimitedInitCodeSize: true });
    // The second machine is slower and writes down every fork in the program (JUMPI) and every place where a call gives up (REVERT).
    const see = { jumps: null, stops: null, goes: null };
    w.slow = await createEVM({ common: common.copy(), stateManager: w.ledger, allowUnlimitedContractSize: true, allowUnlimitedInitCodeSize: true, customOpcodes: [
      { opcode: 0x57, opcodeName: 'JUMPI', baseFee: 10, logicFunction: (s) => { const [to, yes] = s.stack.popN(2); see.jumps?.(s.env, s.programCounter - 1, yes !== 0n); if (yes !== 0n) { const n = Number(to); if (s.validJumps[n] !== 1) throw Error('jump'); s.programCounter = n; } } },
      { opcode: 0x56, opcodeName: 'JUMP', baseFee: 8, logicFunction: (s) => { const to = Number(s.stack.pop()); see.goes?.(s.env, s.programCounter - 1); if (s.validJumps[to] !== 1) throw Error('jump'); s.programCounter = to; } },
      { opcode: 0xfd, opcodeName: 'REVERT', baseFee: 0, logicFunction: (s) => { const [at, n] = s.stack.popN(2), data = n > 0n && n < 100000n ? s.memory.read(Number(at), Number(n)) : EMPTY; see.stops?.(s.env, s.programCounter - 1, data); s.interpreter.revert(data); } }] });
    w.see = see; return w;
  }
  mark() { return { undo: this.ledger.size, time: this.time, number: this.number }; }
  back(m) { this.ledger.back(m.undo); this.ledger.marks.length = 0; this.time = m.time; this.number = m.number; }
  balance(a) { return this.ledger.accounts.get(a.slice(2))?.balance ?? 0n; }
  async fund(a, wei) { const at = new Address(unhex(a)), x = (await this.ledger.getAccount(at)) || new Account(); x.balance = wei; await this.ledger.putAccount(at, x); }
  hasCode(a) { return this.ledger.codes.has(a.slice(2)); }
  slot(a, slot) { return toBig(this.ledger.getStorageSync(unhex(a), slot)); }
  /** One transaction. `traced` runs it on the slow machine. A failed one leaves nothing behind. */
  async send({ from, origin = from, to, data = EMPTY, value = 0n, traced = false, isStatic = false, gas = this.gas }) {
    const evm = traced ? this.slow : this.evm, mark = this.ledger.size; this.calls++; this.ledger.first.clear();
    let r; try { r = await evm.runCall({ block: { header: header(this) }, gasPrice: 0n, origin: new Address(unhex(origin)), caller: new Address(unhex(from)), gasLimit: gas, to: to ? new Address(unhex(to)) : undefined, value, data, isStatic, skipNonceIncrement: isStatic }); }
    catch (e) { this.ledger.back(mark); this.ledger.marks.length = 0; await evm.journal.cleanup(); evm.transientStorage?.clear?.(); return { ok: false, output: EMPTY, error: 'machine', detail: why(e), gas, logs: [] }; }
    const x = r.execResult; for (const dead of (x.selfdestruct || new Map()).keys()) if (!x.exceptionError && x.createdAddresses?.has(dead)) await this.ledger.deleteAccount(new Address(unhex(dead)));
    await evm.journal.cleanup();
    return { ok: !x.exceptionError, output: x.returnValue || EMPTY, error: why(x.exceptionError), gas: x.executionGasUsed, logs: x.logs || [], created: r.createdAddress ? hex(r.createdAddress.bytes) : null };
  }
  /** Reads without changing anything. */
  async read(to, data, from = '0x' + '00'.repeat(19) + '01') { const mark = this.ledger.size, r = await this.send({ from, to, data, isStatic: true, gas: 3_000_000n }); this.calls--; this.ledger.back(mark); return r; }
  next(seconds = 12n) { this.time += seconds; this.number += 1n; }
}
