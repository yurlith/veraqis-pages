// VERAQIS test chain — blocks, votes and the proof that a block is final.
import { hash, sign, verify, commitment } from './crypto.js';
import { rootOf, leafHash } from './merkle.js';
import { Reader, Writer, ZERO32, compare, hex, need, same } from './bytes.js';
import { encodeTx, readTx, txId, writeTx } from './tx.js';
import { receiptBytes, runBlock } from './execute.js';
import { State } from './state.js';

export const PREVOTE = 1, PRECOMMIT = 2, MAX_BLOCK = 2_000_000;

// ---- genesis: the rules, the validators and the first balances. Its hash is the name of the chain.
export const writeValidators = (w, v) => w.list(v, (q, x) => { q.u8(x.scheme).bytes(x.pub).u32(x.power); });
export const validatorsHash = (v) => hash('VQ/validators/1', writeValidators(new Writer(), v).done());
export function encodeGenesis(g) { return writeValidators((g.rules?.ethereum ? new Writer().u8(2).u8(1) : new Writer().u8(1)).bytes(new TextEncoder().encode(g.name)).u64(g.time).u32(g.blockMs).u64(g.gasLimit).u64(g.rules?.hybridFrom || 0), g.validators).list(g.accounts, (w, a) => { w.fixed(a.address, 20).u128(a.balance); }).done(); }
export function decodeGenesis(b) { const r = new Reader(b), version = r.u8(); need(version === 1 || (version === 2 && r.u8() === 1), 'genesis/version'); const g = { name: new TextDecoder().decode(r.bytes(64)), time: r.num64(), blockMs: r.u32(), gasLimit: r.num64(), rules: { hybridFrom: r.num64(), ...(version === 2 ? { ethereum: true } : {}) }, validators: r.list((q) => ({ scheme: q.u8(), pub: q.bytes(2048), power: q.u32() }), 128), accounts: r.list((q) => ({ address: q.fixed(20), balance: q.u128() }), 10000) }; r.end(); need(g.validators.length > 0, 'genesis/validators'); return g; }
export const chainId = (g) => hash('VQ/genesis/1', encodeGenesis(g));
export async function genesisState(g) { const s = new State(); for (const a of g.accounts) await s.credit(a.address, a.balance); return s; }

// ---- headers
const FIELDS = [['chain', 32], ['parent', 32], ['txRoot', 32], ['signatureRoot', 32], ['receiptRoot', 32], ['stateRoot', 32], ['validators', 32], ['nextValidators', 32], ['lastCommit', 32], ['evidence', 32]];
export function writeHeader(w, h) { w.u8(1).u64(h.height).u64(h.time).u16(h.proposer).u64(h.gas); for (const [k, n] of FIELDS) w.fixed(h[k], n); return w; }
export function readHeader(r) { need(r.u8() === 1, 'block/version'); const h = { height: r.num64(), time: r.num64(), proposer: r.u16(), gas: r.u64() }; for (const [k, n] of FIELDS) h[k] = r.fixed(n); return h; }
export const blockId = (h) => hash('VQ/block/1', writeHeader(new Writer(), h).done());

// ---- votes
const digest = (chain, v) => hash('VQ/vote/1', new Writer().fixed(chain, 32).u8(v.type).u64(v.height).u32(v.round).fixed(v.id, 32).done());
export function makeVote(key, index, chain, { type, height, round, id }) { const v = { type, height, round, id: id || ZERO32, index }; v.sig = sign(key, 'vote', digest(chain, v)); return v; }
export function checkVote(v, validators, chain) { const x = validators[v.index]; need(x && x.power > 0, 'vote/unknown-validator'); need(v.type === PREVOTE || v.type === PRECOMMIT, 'vote/type'); need(verify(x.scheme, x.pub, v.sig, 'vote', digest(chain, v)), 'vote/signature'); }
const writeVote = (w, v) => w.u8(v.type).u64(v.height).u32(v.round).fixed(v.id, 32).u16(v.index).bytes(v.sig);
const readVote = (r) => ({ type: r.u8(), height: r.num64(), round: r.u32(), id: r.fixed(32), index: r.u16(), sig: r.bytes(4096) });

/** More than two thirds of the voting power. */
export const quorum = (validators) => Math.floor((2 * validators.reduce((s, v) => s + v.power, 0)) / 3) + 1;
/** A commit: signatures of more than two thirds of the validators under one block. With it a block is final. */
export const writeCommit = (w, c) => w.u64(c.height).u32(c.round).fixed(c.id, 32).list(c.sigs, (q, s) => { q.u16(s.index).bytes(s.sig); });
export const readCommit = (r) => ({ height: r.num64(), round: r.u32(), id: r.fixed(32), sigs: r.list((q) => ({ index: q.u16(), sig: q.bytes(4096) }), 128) });
export const commitHash = (c) => (c ? hash('VQ/commit/1', writeCommit(new Writer(), c).done()) : ZERO32);
export function checkCommit(c, validators, chain, { height, id }) {
  need(c.height === height && same(c.id, id), 'commit/other-block'); let power = 0, last = -1;
  for (const s of c.sigs) { need(s.index > last, 'commit/order'); last = s.index; checkVote({ type: PRECOMMIT, height, round: c.round, id, index: s.index, sig: s.sig }, validators, chain); power += validators[s.index].power; }
  need(power >= quorum(validators), 'commit/too-few', `${power} of ${quorum(validators)}`);
}

// ---- evidence: two different signed votes of one validator for the same step. That can only be a broken or lying validator.
export function checkEvidence(e, validators, chain, height) { const { a, b } = e; need(a.index === b.index && a.type === b.type && a.height === b.height && a.round === b.round && compare(a.id, b.id) < 0, 'evidence/form'); need(a.height <= height && a.height + 1000 > height, 'evidence/height'); checkVote(a, validators, chain); checkVote(b, validators, chain); }
const writeEvidence = (w, e) => { writeVote(w, e.a); writeVote(w, e.b); }, readEvidence = (r) => ({ a: readVote(r), b: readVote(r) });
const evidenceRoot = (list) => rootOf(list.map((e) => { const w = new Writer(); writeEvidence(w, e); return leafHash(w.done()); }));

export const writeBlock = (w, b) => { writeHeader(w, b.header).list(b.txs, writeTx).list(b.evidence, writeEvidence); w.u8(b.lastCommit ? 1 : 0); if (b.lastCommit) writeCommit(w, b.lastCommit); return w; };
export const encodeBlock = (b) => writeBlock(new Writer(), b).done();
export function readBlock(r) { const b = { header: readHeader(r), txs: r.list(readTx, 5000), evidence: r.list(readEvidence, 64) }; const c = r.u8(); need(c < 2, 'encoding/number'); b.lastCommit = c ? readCommit(r) : null; return b; }
export function decodeBlock(x) { need(x.length <= MAX_BLOCK, 'block/too-big'); const r = new Reader(x), b = readBlock(r); r.end(); return b; }

const txRoots = (txs) => ({ txRoot: rootOf(txs.map((t) => leafHash(txId(t)))), signatureRoot: rootOf(txs.map((t) => leafHash(hash('VQ/signature/1', t.pub, t.sig)))) });
const after = (validators, evidence) => (evidence.length ? validators.map((v, i) => (evidence.some((e) => e.a.index === i) ? { ...v, power: 0 } : v)) : validators);      // a proven liar loses its vote

/** What a node knows after a final block. */
export async function openChain(genesis) { const state = await genesisState(genesis); return { genesis, chain: chainId(genesis), height: 0, id: chainId(genesis), time: genesis.time, state, validators: genesis.validators, commit: null }; }
const context = (tip, time) => ({ chain: tip.chain, height: tip.height + 1, time, parent: tip.id, gasLimit: tip.genesis.gasLimit, rules: tip.genesis.rules });

/** Builds the next block from waiting transactions; the ones that break a rule are left out and returned in `dropped`. */
export async function buildBlock(tip, { txs, evidence = [], proposer, time, maxBytes = 900_000 }) {
  const ctx = context(tip, time), state = tip.state.fork(), good = [], dropped = []; let gas = 0n, bytes = 0, receipts = [];
  for (const t of txs) {
    const size = encodeTx(t).length; if (gas + t.gas > BigInt(ctx.gasLimit) || bytes + size > maxBytes) continue;
    const trial = state.fork();      // a transaction that throws must not leave anything behind
    try { const r = await runBlock(trial, [t], ctx); Object.assign(state, { accounts: trial.accounts, codes: trial.codes, slots: trial.slots, keys: trial.keys, hashes: trial.hashes, shared: trial.shared }); gas += r.gas; bytes += size; good.push(t); receipts.push(r.receipts[0]); } catch (e) { dropped.push({ t, code: e.code || String(e) }); }
  }
  const next = after(tip.validators, evidence), header = { chain: tip.chain, height: tip.height + 1, time, proposer, gas, parent: tip.id, ...txRoots(good), receiptRoot: rootOf(receipts.map((r) => leafHash(receiptBytes(r.id, r)))), stateRoot: state.root(), validators: validatorsHash(tip.validators), nextValidators: validatorsHash(next), lastCommit: commitHash(tip.commit), evidence: evidenceRoot(evidence) };
  return { block: { header, txs: good, evidence, lastCommit: tip.commit }, dropped };
}

/** Checks every rule of a block by doing all the work again. Returns the next tip; throws a Reject if anything is wrong. */
export async function applyBlock(tip, block, { now = Infinity } = {}) {
  const h = block.header, height = tip.height + 1; need(same(h.chain, tip.chain), 'block/other-chain'); need(h.height === height, 'block/height', `${h.height}, expected ${height}`); need(same(h.parent, tip.id), 'block/parent');
  need(h.time > tip.time, 'block/time-back'); need(h.time <= now + 5000, 'block/time-future'); need(h.proposer < tip.validators.length && tip.validators[h.proposer].power > 0, 'block/proposer');
  need(same(h.validators, validatorsHash(tip.validators)), 'block/validators'); need(same(h.lastCommit, commitHash(block.lastCommit)), 'block/last-commit');
  if (tip.height > 0) { need(block.lastCommit, 'block/last-commit'); checkCommit(block.lastCommit, tip.previousValidators, tip.chain, { height: tip.height, id: tip.id }); } else need(!block.lastCommit, 'block/last-commit');
  const r = txRoots(block.txs); need(same(h.txRoot, r.txRoot), 'block/tx-root'); need(same(h.signatureRoot, r.signatureRoot), 'block/signature-root'); need(same(h.evidence, evidenceRoot(block.evidence)), 'block/evidence-root');
  const liars = new Set(); for (const e of block.evidence) { checkEvidence(e, tip.validators, tip.chain, height); need(!liars.has(e.a.index), 'evidence/twice'); liars.add(e.a.index); } need(block.evidence.length === 0 || after(tip.validators, block.evidence).some((v) => v.power > 0), 'evidence/last-validator');
  const next = after(tip.validators, block.evidence); need(same(h.nextValidators, validatorsHash(next)), 'block/next-validators');
  const state = tip.state.fork(), ran = await runBlock(state, block.txs, context(tip, h.time)); need(h.gas === ran.gas, 'block/gas'); need(same(h.receiptRoot, rootOf(ran.receipts.map((x) => leafHash(receiptBytes(x.id, x))))), 'block/receipt-root'); need(same(h.stateRoot, state.root()), 'block/state-root');
  return { genesis: tip.genesis, chain: tip.chain, height, id: blockId(h), time: h.time, state, validators: next, previousValidators: tip.validators, commit: null, receipts: ran.receipts, header: h };
}
export { hex, commitment };
