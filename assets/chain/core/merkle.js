// VERAQIS test chain — Merkle trees as in RFC 6962 (Certificate Transparency), with SHA3-256.
// Leaves and inner nodes are hashed with different tags, so nobody can present an inner node as a leaf.
import { hash } from './crypto.js';
import { ZERO32, need, same } from './bytes.js';

export const leafHash = (data) => hash('VQ/leaf/1', data);
const node = (l, r) => hash('VQ/node/1', l, r), split = (n) => { let k = 1; while (k * 2 < n) k *= 2; return k; };
export function rootOf(leaves) { const f = (a, n) => { if (n === 1) return leaves[a]; const k = split(n); return node(f(a, k), f(a + k, n - k)); }; return leaves.length ? f(0, leaves.length) : ZERO32; }
/** The sibling hashes from a leaf up to the root. */
export function proofOf(leaves, index) { const path = []; const f = (a, n, i) => { if (n === 1) return; const k = split(n); if (i < k) { f(a, k, i); path.push(rootOf(leaves.slice(a + k, a + n))); } else { f(a + k, n - k, i - k); path.push(rootOf(leaves.slice(a, a + k))); } }; need(index >= 0 && index < leaves.length, 'proof/index'); f(0, leaves.length, index); return { index, count: leaves.length, path }; }
/** Checks a proof with nothing but the root. */
export function checkProof(root, leaf, { index, count, path }) {
  if (!(Number.isSafeInteger(index) && Number.isSafeInteger(count) && index >= 0 && index < count && Array.isArray(path) && path.length <= 64)) return false;
  let used = path.length; const f = (n, i) => { if (n === 1) return leaf; const k = split(n); if (used <= 0) return null; const s = path[--used], below = i < k ? f(k, i) : f(n - k, i - k); return below && (i < k ? node(below, s) : node(s, below)); };
  const got = f(count, index); return !!got && used === 0 && same(got, root);
}
