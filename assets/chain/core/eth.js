// VERAQIS test chain — the Ethereum door: ordinary signed Ethereum transactions, so that ordinary wallets and tools work.
// Accepted are the types 0 (with the chain number, EIP-155), 1 (EIP-2930) and 2 (EIP-1559). The reader is strict: one
// transaction has exactly one encoding (RLP without spare zeros), and the second valid signature s' = n - s is refused (EIP-2),
// so nobody can change the bytes, and with them the hash, of somebody else's payment.
// Honest limit: secp256k1 is an elliptic curve. A large quantum computer could forge these signatures, not the hybrid ones.
import { keccak_256, secp256k1 } from '../vendor/crypto.js';
import { EMPTY, concat, hex, need, same } from './bytes.js';

const N = secp256k1.Point.CURVE().n, HALF = N >> 1n, U64 = (1n << 64n) - 1n, U128 = (1n << 128n) - 1n;
export const toBig = (b) => { let x = 0n; for (const v of b) x = (x << 8n) | BigInt(v); return x; };
export const fromBig = (n) => { need(n >= 0n, 'eth/number'); let s = n.toString(16); if (n === 0n) return EMPTY; if (s.length % 2) s = `0${s}`; return Uint8Array.from(s.match(/../g), (x) => parseInt(x, 16)); };

// ---- RLP, the encoding of Ethereum
const head = (n, at) => (n < 56 ? new Uint8Array([at + n]) : concat(new Uint8Array([at + 55 + fromBig(BigInt(n)).length]), fromBig(BigInt(n))));
export const rlp = (x) => { if (x instanceof Uint8Array) return x.length === 1 && x[0] < 128 ? x : concat(head(x.length, 128), x); const b = concat(...x.map(rlp)); return concat(head(b.length, 192), b); };
export function unrlp(b, max = 20000) {
  let i = 0, items = 0; const long = (k) => { need(k <= 4 && i + k <= b.length && b[i] !== 0, 'eth/rlp'); const n = Number(toBig(b.subarray(i, i + k))); i += k; need(n >= 56, 'eth/rlp'); return n; };
  const read = (depth) => {
    need(i < b.length && depth < 6 && ++items <= max, 'eth/rlp'); const c = b[i++]; if (c < 128) return b.slice(i - 1, i);
    if (c < 192) { const n = c < 184 ? c - 128 : long(c - 183); need(i + n <= b.length, 'eth/rlp'); const v = b.slice(i, i + n); i += n; need(!(n === 1 && v[0] < 128), 'eth/rlp'); return v; }
    const n = c < 248 ? c - 192 : long(c - 247), end = i + n, list = []; need(end <= b.length, 'eth/rlp'); while (i < end) list.push(read(depth + 1)); need(i === end, 'eth/rlp'); return list;
  };
  const v = read(0); need(i === b.length, 'eth/rlp'); return v;
}
const num = (b, max) => { need(b instanceof Uint8Array && (b.length === 0 || b[0] !== 0), 'eth/number'); const n = toBig(b); need(n <= max, 'eth/number'); return n; };
const addr = (b) => { need(b instanceof Uint8Array && (b.length === 0 || b.length === 20), 'eth/to'); return b; };
const access = (l) => { need(Array.isArray(l), 'eth/form'); return l.map((e) => { need(Array.isArray(e) && e.length === 2 && e[0] instanceof Uint8Array && e[0].length === 20 && Array.isArray(e[1]) && e[1].every((k) => k instanceof Uint8Array && k.length === 32), 'eth/access'); return { address: e[0], keys: e[1] }; }); };

export const ethAddress = (pub) => keccak_256(pub.slice(1)).slice(12);
/** Where a new contract will live: it follows from the sender and the number of his payment. */
export const createAddress = (from, nonce) => keccak_256(rlp([from, fromBig(nonce)])).slice(12);
export const ethKey = (secret) => ({ secret, address: ethAddress(secp256k1.getPublicKey(secret, false)) });
/** EIP-55: the capital letters of an Ethereum address are a checksum. */
export const checksum = (a) => { const s = hex(a), h = hex(keccak_256(new TextEncoder().encode(s))); return `0x${[...s].map((c, i) => (parseInt(h[i], 16) > 7 ? c.toUpperCase() : c)).join('')}`; };

const seen = new Map();      // the same bytes reach several validators of one program
/** Reads a signed transaction and finds out who signed it. Everything that is not exactly right throws. */
export function decodeEth(raw, chainNumber) {
  need(raw.length > 0 && raw.length <= 65536, 'eth/size'); const id = keccak_256(raw), key = hex(id) + chainNumber, old = seen.get(key); if (old) return old;
  const type = raw[0] >= 192 ? 0 : raw[0]; need(type === 0 ? raw[0] >= 192 : type === 1 || type === 2, 'eth/type', `type ${type}`); const f = unrlp(type ? raw.subarray(1) : raw); need(Array.isArray(f) && f.length === [9, 11, 12][type], 'eth/form'); let t, parity, unsigned;
  if (type === 0) {
    const v = num(f[6], U64); need(v !== 27n && v !== 28n, 'tx/other-chain', 'a payment without a chain number could be repeated on other networks'); need(v === BigInt(chainNumber) * 2n + 35n || v === BigInt(chainNumber) * 2n + 36n, 'tx/other-chain');
    parity = Number(v - BigInt(chainNumber) * 2n - 35n); unsigned = rlp([...f.slice(0, 6), fromBig(BigInt(chainNumber)), EMPTY, EMPTY]); t = { nonce: num(f[0], U64 - 1n), tip: num(f[1], U64), gas: num(f[2], U64), to: addr(f[3]), value: num(f[4], U128), data: f[5], access: [] }; t.cap = t.tip;
  } else {
    need(num(f[0], U64) === BigInt(chainNumber), 'tx/other-chain'); const k = type - 1, p = num(f.at(-3), 1n); parity = Number(p); unsigned = concat(new Uint8Array([type]), rlp(f.slice(0, -3)));
    t = { nonce: num(f[1], U64 - 1n), tip: num(f[2], U64), cap: num(f[2 + k], U64), gas: num(f[3 + k], U64), to: addr(f[4 + k]), value: num(f[5 + k], U128), data: f[6 + k], access: access(f[7 + k]) }; need(t.cap >= t.tip, 'eth/fees', 'the highest fee is below the tip');
  }
  need(t.data instanceof Uint8Array, 'eth/form'); const r = num(f.at(-2), N - 1n), s = num(f.at(-1), HALF); need(r > 0n && s > 0n, 'tx/signature'); let pub;
  try { pub = new secp256k1.Signature(r, s, parity).recoverPublicKey(keccak_256(unsigned)).toBytes(false); } catch { need(false, 'tx/signature'); }
  const out = { ...t, type, raw, id, r, s, parity, from: ethAddress(pub) }; if (seen.size > 5000) seen.clear(); seen.set(key, out); return out;
}
/** Signs like a wallet does. For the test accounts and the tests. */
export function signEth(secret, { type = 2, chainNumber, nonce, tip = 1n, cap = tip, gas, to = EMPTY, value = 0n, data = EMPTY, access: list = [] }) {
  const n = (x) => fromBig(BigInt(x)), acc = list.map((e) => [e.address, e.keys]), body = type === 0 ? [n(nonce), n(tip), n(gas), to, n(value), data] : [n(chainNumber), n(nonce), ...(type === 2 ? [n(tip), n(cap)] : [n(tip)]), n(gas), to, n(value), data, acc];
  const d = keccak_256(type ? concat(new Uint8Array([type]), rlp(body)) : rlp([...body, n(chainNumber), EMPTY, EMPTY])), g = secp256k1.Signature.fromBytes(secp256k1.sign(d, secret, { prehash: false, format: 'recovered' }), 'recovered');
  return type ? concat(new Uint8Array([type]), rlp([...body, n(g.recovery), n(g.r), n(g.s)])) : rlp([...body, n(BigInt(chainNumber) * 2n + 35n + BigInt(g.recovery)), n(g.r), n(g.s)]);
}
/** "personal_sign" of wallets (EIP-191): the text gets a prefix, so that a signed text can never be a payment. */
export function signText(secret, bytes) { const g = secp256k1.Signature.fromBytes(secp256k1.sign(keccak_256(concat(new TextEncoder().encode(`\x19Ethereum Signed Message:\n${bytes.length}`), bytes)), secret, { prehash: false, format: 'recovered' }), 'recovered'); return concat(g.toBytes('compact'), new Uint8Array([27 + g.recovery])); }
export { same };
