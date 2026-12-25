// VERAQIS test chain — checking somebody else's copy. Works without a network and without trust in the sender.
import { blockId, chainId, checkCommit, decodeBlock, decodeGenesis, encodeGenesis, openChain, applyBlock, readCommit, validatorsHash, writeCommit } from './block.js';
import { checkProof, leafHash } from './merkle.js';
import { readLeaf } from './state.js';
import { Reader, Reject, Writer, concat, hex, need, same, utf8 } from './bytes.js';

const MAGIC = utf8('VQCHAIN1');
/** The whole chain as one file: genesis, blocks and the signatures that made them final. */
export function exportChain(node) { return concat(MAGIC, new Writer().bytes(encodeGenesis(node.tip.genesis)).list(node.blocks.map((b, i) => [b, node.commits[i]]), (w, [b, c]) => { w.bytes(b); writeCommit(w, c); }).done()); }
export function importChain(file) { need(same(file.slice(0, 8), MAGIC), 'file/not-a-chain'); const r = new Reader(file.slice(8)), g = r.bytes(1 << 20), blocks = r.list((q) => ({ raw: q.bytes(2_000_000), commit: readCommit(q) }), 100000); r.end(); return { genesis: decodeGenesis(g), blocks }; }

/** Full check: every signature, every payment, every contract is run again. Returns the final tip or throws with the height. */
export async function verifyFull(file, { onBlock = () => {} } = {}) {
  const { genesis, blocks } = importChain(file); let tip = await openChain(genesis);
  for (const { raw, commit } of blocks) { try { const b = decodeBlock(raw), id = blockId(b.header); need(b.header.height === tip.height + 1, 'block/height'); checkCommit(commit, tip.validators, tip.chain, { height: tip.height + 1, id }); const next = await applyBlock(tip, b); next.commit = commit; tip = next; onBlock(tip); } catch (x) { const e = x instanceof Reject ? x : new Reject('block/unreadable', String(x)); e.height = tip.height + 1; throw e; } }
  return tip;
}
/** Light check: only headers and the signatures of the validators. Enough to trust a state root. */
export function verifyLight(genesis, headers) {
  const chain = chainId(genesis); let known = genesis.validators, parent = chain, height = 0;
  for (const { header: h, commit, validators } of headers) {
    need(same(h.chain, chain), 'block/other-chain'); need(h.height === height + 1, 'block/height'); need(same(h.parent, parent), 'block/parent');
    need(same(h.validators, validatorsHash(known)), 'block/validators'); const id = blockId(h); checkCommit(commit, known, chain, { height: h.height, id });
    if (!same(h.nextValidators, h.validators)) { need(validators && same(validatorsHash(validators), h.nextValidators), 'block/next-validators'); known = validators; } parent = id; height++;
  }
  return { height, id: parent };
}
/** One account, checked against a state root from a header. */
export function verifyAccount(stateRoot, { leaf, proof }, address) { need(checkProof(stateRoot, leafHash(leaf), proof), 'proof/wrong'); const a = readLeaf(leaf); need(!address || same(a.address, address), 'proof/other-account'); return a; }
export { hex };
