// VERAQIS test chain — the state: who owns what, contract code and contract memory.
// Written as plain maps. A copy is made for every block that is only being tried, so a bad block leaves no traces.
// The state root is a Merkle root over all accounts in address order; with a short proof anyone can check one balance.
import { hash } from './crypto.js';
import { rootOf, leafHash, proofOf } from './merkle.js';
import { EMPTY, Writer, Reader, ZERO32, compare, hex, need, unhex } from './bytes.js';
import { Account, Address } from '../vendor/evm.js';

const pad32 = (b) => { if (b.length === 32) return b; const o = new Uint8Array(32); o.set(b, 32 - b.length); return o; };
const strip = (b) => { let i = 0; while (i < b.length && b[i] === 0) i++; return b.slice(i); };

export class State {
  accounts = new Map();      // address (hex) → { nonce, balance, code hash } as the contract engine keeps them
  codes = new Map();         // address → code
  slots = new Map();         // address → Map(slot → value)
  keys = new Map();          // address → 32-byte commitment to the current key (set by the first payment, changed by a key change)
  undo = [];                 // open checkpoints
  hashes = new Map();        // address → leaf hash, dropped when the account changes
  originalStorageCache = { get: async (a, k) => { const id = hex(a.bytes) + hex(k); if (!this.first.has(id)) this.first.set(id, await this.getStorage(a, k)); return this.first.get(id); }, clear: () => this.first.clear() };
  first = new Map();

  fork() {
    need(!this.undo.length, 'state/open-checkpoint'); const s = new State(); s.accounts = new Map(this.accounts); s.codes = new Map(this.codes); s.keys = new Map(this.keys); s.hashes = new Map(this.hashes);
    s.slots = new Map(this.slots); s.shared = new Set(this.slots.keys()); this.shared = new Set(this.slots.keys()); return s;      // slot maps are copied on the first write
  }
  shared = new Set();
  #touch(a) { this.hashes.delete(a); const f = this.undo.at(-1); if (f && !f.has(a)) f.set(a, [this.accounts.get(a), this.codes.get(a), this.slots.get(a) && new Map(this.slots.get(a)), this.keys.get(a)]); }

  // ---- what the contract engine asks for (StateManagerInterface of @ethereumjs)
  async getAccount(address) { const a = this.accounts.get(hex(address.bytes)); return a && new Account(a.nonce, a.balance, undefined, a.codeHash); }
  async putAccount(address, account) { const a = hex(address.bytes); this.#touch(a); if (account === undefined) this.#drop(a); else this.accounts.set(a, { nonce: account.nonce, balance: account.balance, codeHash: account.codeHash }); }
  async deleteAccount(address) { const a = hex(address.bytes); this.#touch(a); this.#drop(a); }
  #drop(a) { this.accounts.delete(a); this.codes.delete(a); this.slots.delete(a); this.keys.delete(a); }
  async modifyAccountFields(address, fields) { const x = (await this.getAccount(address)) || new Account(); for (const k of ['nonce', 'balance', 'codeHash']) if (fields[k] !== undefined) x[k] = fields[k]; await this.putAccount(address, x); }
  async putCode(address, code) { const a = hex(address.bytes); this.#touch(a); this.codes.set(a, code); const x = (await this.getAccount(address)) || new Account(), { keccak_256 } = await import('../vendor/crypto.js'); x.codeHash = keccak_256(code); await this.putAccount(address, x); }
  async getCode(address) { return this.codes.get(hex(address.bytes)) || EMPTY; }
  async getCodeSize(address) { return (await this.getCode(address)).length; }
  async getStorage(address, key) { return this.slots.get(hex(address.bytes))?.get(hex(pad32(key))) || EMPTY; }
  async putStorage(address, key, value) {
    const a = hex(address.bytes), k = hex(pad32(key)), v = strip(value); this.#touch(a); let m = this.slots.get(a); if (!m || this.shared.has(a)) { m = new Map(m || []); this.slots.set(a, m); this.shared.delete(a); }
    if (v.length) m.set(k, v); else m.delete(k); if (!m.size) this.slots.delete(a);
  }
  async clearStorage(address) { const a = hex(address.bytes); this.#touch(a); this.slots.delete(a); }
  async checkpoint() { this.undo.push(new Map()); }
  async commit() { const f = this.undo.pop(), up = this.undo.at(-1); if (up) for (const [a, old] of f) if (!up.has(a)) up.set(a, old); }
  async revert() { for (const [a, old] of this.undo.pop()) { this.hashes.delete(a); [this.accounts, this.codes, this.slots, this.keys].forEach((m, i) => { if (old[i] === undefined) m.delete(a); else m.set(a, old[i]); }); this.shared.delete(a); } }
  async getStateRoot() { return this.root(); }
  async setStateRoot() { need(false, 'state/unsupported'); }
  async hasStateRoot() { return false; }
  shallowCopy() { return this.fork(); }
  /** A picture of everything, to come back to if the machine breaks in the middle of a payment. */
  save() { return this.fork(); }
  restore(s) { this.accounts = s.accounts; this.codes = s.codes; this.keys = s.keys; this.hashes = s.hashes; this.slots = s.slots; this.shared = new Set(s.slots.keys()); this.undo = []; this.originalStorageCache?.clear?.(); }

  // ---- what the chain itself uses
  balance(address) { return this.accounts.get(hex(address))?.balance ?? 0n; }
  nonce(address) { return this.accounts.get(hex(address))?.nonce ?? 0n; }
  hasCode(address) { return (this.codes.get(hex(address)) || EMPTY).length > 0; }
  key(address) { return this.keys.get(hex(address)); }
  setKey(address, commit) { const a = hex(address); this.#touch(a); this.keys.set(a, commit); }
  async credit(address, amount) { const at = new Address(address), x = (await this.getAccount(at)) || new Account(); x.balance += amount; await this.putAccount(at, x); }
  supply() { let s = 0n; for (const a of this.accounts.values()) s += a.balance; return s; }

  /** The bytes of one account that go into the state root. */
  leaf(a) {
    const x = this.accounts.get(a), slots = [...(this.slots.get(a) || [])].sort((p, q) => (p[0] < q[0] ? -1 : 1)), code = this.codes.get(a) || EMPTY;
    return new Writer().fixed(unhex(a), 20).u64(x.nonce).u256(x.balance).fixed(this.keys.get(a) || ZERO32, 32).fixed(code.length ? hash('VQ/code/1', code) : ZERO32, 32).fixed(rootOf(slots.map(([k, v]) => leafHash(new Writer().fixed(unhex(k), 32).bytes(v).done()))), 32).done();
  }
  order() { return [...this.accounts.keys()].sort(); }
  #leaves(order) { return order.map((a) => { let h = this.hashes.get(a); if (!h) { h = leafHash(this.leaf(a)); this.hashes.set(a, h); } return h; }); }
  root() { return rootOf(this.#leaves(this.order())); }
  /** Proof that an account has this content under the current root. */
  prove(address) { const o = this.order(), a = hex(address), i = o.indexOf(a); need(i >= 0, 'state/no-account'); return { leaf: this.leaf(a), proof: proofOf(this.#leaves(o), i) }; }
}
export function readLeaf(b) { const r = new Reader(b), o = { address: r.fixed(20), nonce: r.u64(), balance: r.u256(), key: r.fixed(32), code: r.fixed(32), storage: r.fixed(32) }; r.end(); return o; }
export { compare };
