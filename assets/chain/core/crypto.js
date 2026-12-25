// VERAQIS test chain — hashes, keys, signatures, addresses.
//
// Hash: SHA3-256 (FIPS 202). Every use has its own tag, so a transaction can never be mistaken for a block or a vote.
// Signatures: 1 = Ed25519 (RFC 8032) alone, 2 = ML-DSA-65 (FIPS 204) alone, 3 = both at once. With 3 a forger has to break an
// elliptic curve AND a lattice problem. The signed message names the scheme and the full key, so half of a double signature
// is not a valid single one.
import { ed25519, ml_dsa65, sha3_256 } from '../vendor/crypto.js';
import { Writer, concat, need, same, utf8 } from './bytes.js';

/** Tagged hash: SHA3-256(length of tag ‖ tag ‖ data). */
export function hash(tag, ...data) { const t = utf8(tag); return sha3_256(concat(new Uint8Array([t.length]), t, ...data)); }

export const CLASSIC = 1, LATTICE = 2, HYBRID = 3;
export const SCHEME = {
  1: { name: 'Ed25519', pub: 32, sig: 64 },
  2: { name: 'ML-DSA-65', pub: 1952, sig: 3309 },
  3: { name: 'Ed25519 + ML-DSA-65', pub: 1984, sig: 3373 },
};
const CTX = { context: utf8('VERAQIS test chain') };

/** 32-byte commitment to a scheme and its public key. */
export const commitment = (scheme, pub) => hash('VQ/key/1', new Writer().u8(scheme).bytes(pub).done());
/** Accounts have 20-byte names, because contracts expect them; the state also remembers the full 32-byte commitment (see state.js). */
export const addressOf = (commit) => commit.slice(12);

/** Everything about a key follows from 32 random bytes. */
export function keyFromSeed(seed, scheme = HYBRID) {
  need(seed instanceof Uint8Array && seed.length === 32, 'key/seed'); need(SCHEME[scheme], 'key/scheme');
  const ed = scheme & 1 ? hash('VQ/seed/ed25519/1', seed) : null, ml = scheme & 2 ? ml_dsa65.keygen(hash('VQ/seed/ml-dsa-65/1', seed)) : null;
  const pub = concat(...(ed ? [ed25519.getPublicKey(ed)] : []), ...(ml ? [ml.publicKey] : [])), commit = commitment(scheme, pub);
  return { scheme, seed, pub, commit, address: addressOf(commit), secret: { ed, ml: ml && ml.secretKey } };
}
export const newKey = (scheme = HYBRID) => keyFromSeed(crypto.getRandomValues(new Uint8Array(32)), scheme);

/** What is really signed: purpose, scheme, key and the hash of the content. */
const message = (purpose, scheme, commit, digest) => hash('VQ/sig/1', new Writer().bytes(utf8(purpose)).u8(scheme).fixed(commit, 32).fixed(digest, 32).done());

export function sign(key, purpose, digest) {
  const m = message(purpose, key.scheme, key.commit, digest);
  return concat(...(key.secret.ed ? [ed25519.sign(m, key.secret.ed)] : []), ...(key.secret.ml ? [ml_dsa65.sign(m, key.secret.ml, CTX)] : []));
}

const seen = new Map();      // answers of checks already made in this process: a vote reaches several validators of one tab
export const stats = { checks: 0, cached: 0 };
/** Forgets which signatures were already checked, so that a check really starts from nothing. */
export const forget = () => seen.clear();
/** True only if every part of the signature is valid. Strict RFC 8032 rules, no small-order keys. */
export function verify(scheme, pub, sig, purpose, digest) {
  const S = SCHEME[scheme]; if (!S || pub.length !== S.pub || sig.length !== S.sig) return false;
  const m = message(purpose, scheme, commitment(scheme, pub), digest), id = String.fromCharCode(...hash('VQ/cache', pub, sig, m));
  if (seen.has(id)) { stats.cached++; return seen.get(id); }
  stats.checks++; let ok = true;
  try {
    if (scheme & 1) { const p = pub.slice(0, 32); ok = !ed25519.Point.fromBytes(p).isSmallOrder() && ed25519.verify(sig.slice(0, 64), m, p, { zip215: false }); }
    if (ok && scheme & 2) { const o = scheme & 1; ok = ml_dsa65.verify(sig.slice(o ? 64 : 0), m, pub.slice(o ? 32 : 0), CTX); }
  } catch { ok = false; }
  if (seen.size > 20000) seen.clear(); seen.set(id, ok === true); return ok === true;
}

// ---- addresses as text: bech32m (BIP-350) with the prefix "vqt" (VERAQIS test). It carries a checksum, and no wallet of a
// real network accepts it, so nobody can send real money to a test address by mistake.
const ABC = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l', HRP = 'vqt', GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3], M = 0x2bc830a3;
const polymod = (v) => { let c = 1; for (const x of v) { const t = c >>> 25; c = ((c & 0x1ffffff) << 5) ^ x; for (let i = 0; i < 5; i++) if ((t >>> i) & 1) c ^= GEN[i]; } return c >>> 0; };
const expand = (h) => [...h].map((c) => c.charCodeAt(0) >> 5).concat(0, [...h].map((c) => c.charCodeAt(0) & 31)), EXP = expand(HRP);
/** Checksum test for any prefix; the published examples of BIP-350 run through it in the tests. */
export const bech32mValid = (s) => { const t = s.toLowerCase(), i = t.lastIndexOf('1'), d = [...t.slice(i + 1)].map((c) => ABC.indexOf(c)); return i > 0 && d.length >= 6 && !d.includes(-1) && polymod([...expand(t.slice(0, i)), ...d]) === M; };
const regroup = (data, from, to, pad) => { let acc = 0, bits = 0; const out = [], max = (1 << to) - 1; for (const v of data) { acc = (acc << from) | v; bits += from; while (bits >= to) { bits -= to; out.push((acc >> bits) & max); } acc &= (1 << bits) - 1; } if (pad) { if (bits) out.push((acc << (to - bits)) & max); } else need(bits < from && acc === 0, 'address/padding'); return out; };
export function addressText(a) { need(a.length === 20, 'address/length'); const d = regroup(a, 8, 5, true), p = polymod([...EXP, ...d, 0, 0, 0, 0, 0, 0]) ^ M; return `${HRP}1${[...d, ...Array.from({ length: 6 }, (_, i) => (p >>> (5 * (5 - i))) & 31)].map((x) => ABC[x]).join('')}`; }
export function parseAddress(s) {
  need(typeof s === 'string', 'address/text'); s = s.trim(); need(s === s.toLowerCase() || s === s.toUpperCase(), 'address/case'); s = s.toLowerCase();
  if (/^0x[0-9a-f]{40}$/.test(s)) need(false, 'address/foreign', 'this looks like an Ethereum address; test addresses begin with vqt1');
  need(s.startsWith(HRP + '1'), 'address/prefix'); const d = [...s.slice(4)].map((c) => ABC.indexOf(c)); need(d.length === 38 && !d.includes(-1), 'address/text'); need(polymod([...EXP, ...d]) === M, 'address/checksum');
  return new Uint8Array(regroup(d.slice(0, -6), 5, 8, false));
}
export { same };
