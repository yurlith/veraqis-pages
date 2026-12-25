// VERAQIS test chain — transactions.
// The id of a transaction covers everything except the signature, so nobody can change the id of somebody else's payment.
// `chain` is the hash of the first block: a payment signed for one test chain is worthless on every other one.
import { CLASSIC, HYBRID, LATTICE, SCHEME, addressOf, commitment, hash, sign, verify } from './crypto.js';
import { EMPTY, Reader, Writer, need, same } from './bytes.js';
import { decodeEth } from './eth.js';

export const CHAIN_NUMBER = 5651001;      // block.chainid inside contracts and in wallets; not registered anywhere, because this network is not public
export const CALL = 0, CREATE = 1, NEWKEY = 2, ETHEREUM = 3;      // 3: a transaction signed by an Ethereum wallet, carried unchanged (eth.js)
/** The scheme number of the Ethereum door. It is not in SCHEME on purpose: it signs payments of wallets, never votes or keys of this chain. */
export const ECDSA = 4, schemeName = (n) => (n === ECDSA ? 'secp256k1 (Ethereum)' : SCHEME[n].name);
export const isCreate = (t) => t.kind === CREATE || (t.kind === ETHEREUM && t.to.length === 0);
/** What an account is bound to after its first payment through the Ethereum door. The other door is closed for it from then on. */
export const ethBinding = (address) => hash('VQ/eth-key/1', address);
export function fromEthereum(raw, chain) { const e = decodeEth(raw, CHAIN_NUMBER); return { chain, kind: ETHEREUM, from: e.from, nonce: e.nonce, to: e.to, value: e.value, gas: e.gas, price: e.cap < e.tip ? e.cap : e.tip, cap: e.cap, until: (1n << 64n) - 1n, data: e.data, access: e.access, scheme: ECDSA, pub: EMPTY, sig: EMPTY, raw, eth: e }; }
export const LIMIT = { data: 65536, tx: 80000, gas: 16_777_216, life: 1000 };      // gas per transaction as in EIP-7825

export function writeBody(w, t) {
  if (t.kind === ETHEREUM) return w.u8(2).fixed(t.chain, 32).bytes(t.raw);
  w.u8(1).fixed(t.chain, 32).u8(t.kind).fixed(t.from, 20).u64(t.nonce).bytes(t.to || EMPTY).u128(t.value).u64(t.gas).u64(t.price).u64(t.until).bytes(t.data || EMPTY).u8(t.scheme); return w;
}
export const txId = (t) => hash('VQ/tx/1', writeBody(new Writer(), t).done());
export const writeTx = (w, t) => (t.kind === ETHEREUM ? writeBody(w, t) : writeBody(w, t).bytes(t.pub).bytes(t.sig));
export const encodeTx = (t) => writeTx(new Writer(), t).done();
export function readTx(r) {
  const v = r.u8(); if (v === 2) { const chain = r.fixed(32); return fromEthereum(r.bytes(LIMIT.data), chain); } need(v === 1, 'tx/version'); const t = { chain: r.fixed(32), kind: r.u8(), from: r.fixed(20), nonce: r.u64(), to: r.bytes(20), value: r.u128(), gas: r.u64(), price: r.u64(), until: r.u64(), data: r.bytes(LIMIT.data), scheme: r.u8(), pub: r.bytes(2048), sig: r.bytes(4096) }; return t;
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
  let g = 21000n; for (const b of t.data) g += b ? 16n : 4n; const S = SCHEME[t.scheme]; g += 16n * BigInt(S ? S.pub + S.sig : 0); for (const a of t.access || []) g += 2400n + 1900n * BigInt(a.keys.length);
  if (isCreate(t)) g += 32000n + 2n * BigInt(Math.ceil(t.data.length / 32)); return g;
}

/** Data has a minimum price (EIP-7623). */
export function floorGas(t) { let floor = 21000n; for (const b of t.data) floor += b ? 40n : 10n; return floor; }
export const minGas = (t) => { const a = baseGas(t), b = floorGas(t); return a > b ? a : b; };

/** Checks that need no state. */
export function checkForm(t, chain) {
  need(same(t.chain, chain), 'tx/other-chain'); if (t.kind === ETHEREUM) { need(!isCreate(t) || t.data.length <= 49152, 'tx/too-big', 'contract code'); need(t.gas <= BigInt(LIMIT.gas), 'tx/gas-limit'); need(t.price >= 1n, 'tx/price'); const least = minGas(t); need(t.gas >= least, 'tx/gas-low', `needs ${least}`); return; }
  need([CALL, CREATE, NEWKEY].includes(t.kind), 'tx/kind'); need(SCHEME[t.scheme], 'tx/scheme');
  need(t.kind === CALL ? t.to.length === 20 : t.to.length === 0, 'tx/to'); need(t.kind !== NEWKEY || t.value === 0n, 'tx/value');
  need(t.data.length <= LIMIT.data, 'tx/too-big'); need(t.kind !== CREATE || t.data.length <= 49152, 'tx/too-big', 'contract code'); need(t.gas <= BigInt(LIMIT.gas), 'tx/gas-limit'); need(t.price >= 1n, 'tx/price'); need(t.gas >= baseGas(t), 'tx/gas-low', `needs ${baseGas(t)}`);
}
/** Checks against the state: right key, right number, enough money. The expensive signature check comes last. */
export function checkTx(t, state, { chain, height, rules = {} }, pending = 0n) {
  const eth = t.kind === ETHEREUM; checkForm(t, chain); if (eth) need(rules.ethereum, 'tx/no-ethereum'); else { need(t.until >= BigInt(height), 'tx/expired'); need(t.until <= BigInt(height + LIMIT.life), 'tx/until-too-far'); }
  need(!(rules.hybridFrom && height >= rules.hybridFrom && t.scheme === CLASSIC), 'tx/classic-retired');      // the Ethereum door has its own switch in the first block: a network for quantum-safe payments only leaves it shut
  // the signature of an Ethereum payment was checked while it was read: its sender IS the address that the signature gives
  const commit = eth ? ethBinding(t.from) : commitment(t.scheme, t.pub), known = state.key(t.from); need(known ? same(known, commit) : eth || same(addressOf(commit), t.from), 'tx/not-owner');
  need(!state.hasCode(t.from), 'tx/from-contract'); const n = state.nonce(t.from) + pending; need(t.nonce >= n, 'tx/used-number', `next is ${n}`); need(t.nonce === n, 'tx/gap', `next is ${n}`);
  need(state.balance(t.from) >= t.value + t.gas * (t.cap ?? t.price), 'tx/balance'); need(eth || verify(t.scheme, t.pub, t.sig, 'tx', txId(t)), 'tx/signature');
}
export { CLASSIC, HYBRID, LATTICE };
