// Signature sizes in bytes: Ed25519 (RFC 8032), ML-DSA-65 (FIPS 204, table 2). "Both" carries both keys and both signatures.
export const SCHEMES = {
  classic: { key: 32, sig: 64 },
  pq: { key: 1952, sig: 3309 },
  both: { key: 32 + 1952, sig: 64 + 3309 },
};
export const BODY = 100; // model: sender, receiver, amount, fee and counter of a simple payment
export const paymentBytes = (s, body = BODY) => body + SCHEMES[s].key + SCHEMES[s].sig;
export const perBlock = (s, block, body = BODY) => Math.floor(block / paymentBytes(s, body));
/** Who can still forge a payment? "Both" demands two valid signatures, so it falls only when both schemes fall. */
export const holds = (s, broken) => (s === 'classic' ? !broken.classic : s === 'pq' ? !broken.pq : !(broken.classic && broken.pq));
/** Mosca's inequality: x years the secret must last, y years the change takes, z years until the attack machine exists. */
export const mosca = (x, y, z) => ({ late: x + y > z, gap: x + y - z });
