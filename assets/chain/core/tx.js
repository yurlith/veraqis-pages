// VERAQIS test chain — transactions.
// The id of a transaction covers everything except the signature, so nobody can change the id of somebody else's payment.
// `chain` is the hash of the first block: a payment signed for one test chain is worthless on every other one.
import { CLASSIC, HYBRID, LATTICE, SCHEME, addressOf, commitment, hash, sign, verify } from './crypto.js';
import { EMPTY, Reader, Writer, need, same } from './bytes.js';

export const CALL = 0, CREATE = 1, NEWKEY = 2;
export const LIMIT = { data: 65536, tx: 80000, gas: 16_777_216, life: 1000 };      // gas per transaction as in EIP-7825

export function writeBody(w, t) {
  w.u8(1).fixed(t.chain, 32).u8(t.kind).fixed(t.from, 20).u64(t.nonce).bytes(t.to || EMPTY).u128(t.value).u64(t.gas).u64(t.price).u64(t.until).bytes(t.data || EMPTY).u8(t.scheme); return w;
}
export const txId = (t) => hash('VQ/tx/1', writeBody(new Writer(), t).done());
export const writeTx = (w, t) => writeBody(w, t).bytes(t.pub).bytes(t.sig);
export const encodeTx = (t) => writeTx(new Writer(), t).done();
export function readTx(r) {
  need(r.u8() === 1, 'tx/version'); const t = { chain: r.fixed(32), kind: r.u8(), from: r.fixed(20), nonce: r.u64(), to: r.bytes(20), value: r.u128(), gas: r.u64(), price: r.u64(), until: r.u64(), data: r.bytes(LIMIT.data), scheme: r.u8(), pub: r.bytes(2048), sig: r.bytes(4096) }; return t;
}
export function decodeTx(b) { need(b.length <= LIMIT.tx, 'tx/too-big'); const r = new Reader(b), t = readTx(r); r.end(); return t; }

/** Builds and signs. Everything not given gets a sensible value. */
export function makeTx(key, { chain, nonce, to = EMPTY, value = 0n, data = EMPTY, gas, price = 1n, until, kind = CALL, from = key.address }) {
  const t = { chain, kind, from, nonce: BigInt(nonce), to, value: BigInt(value), gas: 0n, price: BigInt(price), until: BigInt(until), data, scheme: key.scheme };
  t.gas = BigInt(gas ?? baseGas(t)); t.pub = key.pub; t.sig = sign(key, 'tx', txId(t)); return t;
}
/** A key change carries the new public key and its signature: nobody can lock himself out with a typing error. */
export function newKeyData(from, nonce, next) { return new Writer().u8(next.scheme).bytes(next.pub).bytes(sign(next, 'new-key', hash('VQ/new-key/1', from, new Writer().u64(BigInt(nonce)).done()))).done(); }

/** Work every transaction pays for before anything runs: 21,000 + data + the size of its keys and signatures. */
export function baseGas(t) {
  let g = 21000n; for (const b of t.data) g += b ? 16n : 4n; const S = SCHEME[t.scheme]; g += 16n * BigInt(S ? S.pub + S.sig : 0);
  if (t.kind === CREATE) g += 32000n + 2n * BigInt(Math.ceil(t.data.length / 32)); return g;
}

/** Checks that need no state. */
export function checkForm(t, chain) {
  need(same(t.chain, chain), 'tx/other-chain'); need([CALL, CREATE, NEWKEY].includes(t.kind), 'tx/kind'); need(SCHEME[t.scheme], 'tx/scheme');
  need(t.kind === CALL ? t.to.length === 20 : t.to.length === 0, 'tx/to'); need(t.kind !== NEWKEY || t.value === 0n, 'tx/value');
  need(t.data.length <= LIMIT.data, 'tx/too-big'); need(t.kind !== CREATE || t.data.length <= 49152, 'tx/too-big', 'contract code'); need(t.gas <= BigInt(LIMIT.gas), 'tx/gas-limit'); need(t.price >= 1n, 'tx/price'); need(t.gas >= baseGas(t), 'tx/gas-low', `needs ${baseGas(t)}`);
}
/** Checks against the state: right key, right number, enough money. The expensive signature check comes last. */
export function checkTx(t, state, { chain, height, rules = {} }, pending = 0n) {
  checkForm(t, chain); need(t.until >= BigInt(height), 'tx/expired'); need(t.until <= BigInt(height + LIMIT.life), 'tx/until-too-far');
  need(!(rules.hybridFrom && height >= rules.hybridFrom && t.scheme === CLASSIC), 'tx/classic-retired');
  const commit = commitment(t.scheme, t.pub), known = state.key(t.from); need(known ? same(known, commit) : same(addressOf(commit), t.from), 'tx/not-owner');
  need(!state.hasCode(t.from), 'tx/from-contract'); const n = state.nonce(t.from) + pending; need(t.nonce >= n, 'tx/used-number', `next is ${n}`); need(t.nonce === n, 'tx/gap', `next is ${n}`);
  need(state.balance(t.from) >= t.value + t.gas * t.price, 'tx/balance'); need(verify(t.scheme, t.pub, t.sig, 'tx', txId(t)), 'tx/signature');
}
export { CLASSIC, HYBRID, LATTICE };
