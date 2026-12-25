// VERAQIS test chain — agreement between validators. This is the Tendermint algorithm (Buchman, Kwon, Milosevic: "The latest
// gossip on BFT consensus", arXiv:1807.04938, Algorithm 1). Line numbers in the comments refer to it.
// With n = 3f + 1 equal validators, up to f of them may lie, sleep or attack: two different blocks of one height can never
// both become final. If more than f are missing, the chain stops instead of splitting, and goes on when they are back.
import { PRECOMMIT, PREVOTE, applyBlock, blockId, buildBlock, checkCommit, checkVote, commitHash, decodeBlock, encodeBlock, makeVote, quorum } from './block.js';
import { hash, sign, verify } from './crypto.js';
import { Reject, Writer, ZERO32, compare, hex, need, same } from './bytes.js';
import { checkForm, checkTx, encodeTx, decodeTx, txId } from './tx.js';

const NIL = hex(ZERO32), proposalDigest = (chain, p) => hash('VQ/proposal/1', new Writer().fixed(chain, 32).u64(p.height).u32(p.round).fixed(p.id, 32).u32(p.validRound + 1).done());
export const POOL = { max: 5000, perSender: 64 };

export class Node {
  /** `out(message, to?)` sends to everybody (or one node); `timer(ms, fn)` calls back later; `now()` is the clock in milliseconds. */
  constructor({ name, index = -1, key = null, tip, out, timer, now, log = () => {}, timeouts = {} }) {
    Object.assign(this, { name, index, key, tip, out, timer, now, log }); this.wait = { propose: 1500, vote: 700, step: 500, block: tip.genesis.blockMs, repeat: 900, ...timeouts };
    this.blocks = []; this.commits = []; this.ids = [tip.id]; this.oldVotes = new Map(); this.pool = new Map(); this.evidence = []; this.queue = Promise.resolve(); this.alive = true; this.rejected = [];
  }
  get height() { return this.tip.height + 1; }
  proposerOf(round) { const v = this.tip.validators, on = v.map((x, i) => (x.power > 0 ? i : -1)).filter((i) => i >= 0); return on[(this.height + round) % on.length]; }

  /** Everything runs one after the other, in the order it arrives. */
  do(fn) { const p = this.queue.then(() => (this.alive ? fn() : undefined)); this.queue = p.catch((e) => { if (!(e instanceof Reject)) { this.log('broken', { message: String(e?.stack || e) }); console.error(this.name, e); } }); return p; }      // one bad message must not silence the node
  start() { return this.do(() => { this.reset(); return this.round0(); }); }
  stop() { this.alive = false; }
  reset() { Object.assign(this, { round: 0, step: 'new', locked: null, lockedRound: -1, valid: null, validRound: -1, proposals: new Map(), votes: new Map(), checked: new Map(), fired: new Set(), spoke: [], ahead: this.ahead || [] }); }
  async round0() { this.log('height', { height: this.height }); const h = this.height, pause = Math.max(0, this.tip.time + this.wait.block - this.now()); this.timer(pause, () => this.do(() => (this.height === h && this.step === 'new' ? this.startRound(0) : 0))); this.repeat(h); const early = this.ahead; this.ahead = []; for (const m of early) if (m.height === h) await this.receive(m).catch(() => {}); }
  repeat(h) { this.timer(this.wait.repeat, () => this.do(() => { if (this.height !== h) return; for (const m of this.spoke.filter((x) => x.t === 'proposal').slice(-1)) this.out(m); this.out({ t: 'votes', height: h, round: 0, list: this.known() }); this.out({ t: 'status', height: this.tip.height, name: this.name }); this.repeat(h); })); }      // messages may get lost
  /** The votes others may have missed: this round, the one before, and the round of the value that must not be forgotten. */
  known() { const rounds = new Set([this.round, this.round - 1, this.validRound]), out = []; for (const [k, box] of this.votes) if (rounds.has(+k.split('/')[1])) for (const list of box.values()) out.push(...list); return out.slice(0, 600); }
  say(m) { this.spoke.push(m); this.out(m); return this.receive(m); }

  async startRound(r) {                                                                                                  // line 11
    this.round = r; this.step = 'propose'; const h = this.height; this.log('round', { height: h, round: r, proposer: this.proposerOf(r) });
    if (this.key && this.proposerOf(r) === this.index) {
      const block = this.valid || (await buildBlock(this.tip, { txs: this.waiting(), evidence: this.fresh(), proposer: this.index, time: Math.max(this.tip.time + 1, Math.floor(this.now())) })).block;
      const p = { t: 'proposal', height: h, round: r, id: blockId(block.header), validRound: this.validRound, index: this.index, block: encodeBlock(block) }; p.sig = sign(this.key, 'proposal', proposalDigest(this.tip.chain, p)); await this.say(p);      // line 19
    } else this.timer(this.wait.propose + r * this.wait.step, () => this.do(() => (this.height === h && this.round === r && this.step === 'propose' ? this.vote(PREVOTE, null) : 0)));      // lines 21, 57
    await this.think();
  }
  vote(type, id) { this.step = type === PREVOTE ? 'prevote' : 'precommit'; if (!this.key || !this.tip.validators[this.index]?.power) return this.think(); const v = makeVote(this.key, this.index, this.tip.chain, { type, height: this.height, round: this.round, id }); return this.say({ t: 'vote', height: v.height, ...v }); }

  /** Entry for everything that comes from the network. Unknown, broken or unsigned messages end here. */
  async receive(m) {
    try {
      need(m && typeof m === 'object', 'message/form');
      if (m.t === 'tx') return this.addTx(m.tx instanceof Uint8Array ? decodeTx(m.tx) : m.tx);
      if (m.t === 'status') { if (m.height < this.tip.height && m.name !== this.name) this.out({ t: 'blocks', from: m.height + 1, list: this.blocks.slice(m.height, m.height + 20).map((b, i) => ({ block: b, commit: this.commits[m.height + i] })) }, m.name); return; }
      if (m.t === 'blocks') return await this.catchUp(m);
      need(m.t === 'proposal' || m.t === 'vote' || (m.t === 'votes' && Array.isArray(m.list) && m.list.length <= 600), 'message/form'); need(Number.isSafeInteger(m.height) && Number.isSafeInteger(m.round) && m.round >= 0, 'message/form');
      if (m.height === this.height + 1 || (m.height === this.height && this.step === undefined)) { if (this.ahead.length < 400) this.ahead.push(m); return; } if (m.t === 'vote' && m.height === this.height - 1 && this.tip.previousValidators) { this.addVote(m, this.oldVotes, this.tip.previousValidators); return; } if (m.height !== this.height) return;      // a late vote cannot change a final block, but it can expose a liar
      if (m.t === 'proposal') await this.addProposal(m); else if (m.t === 'vote') this.addVote(m); else for (const v of m.list) { need(v && v.height === this.height && Number.isSafeInteger(v.round) && v.round >= 0, 'vote/form'); this.addVote(v, this.votes, this.tip.validators, true); }
      await this.think();
    } catch (x) { const e = x instanceof Reject ? x : new Reject('block/unreadable', String(x)); this.rejected.push({ at: this.now(), code: e.code, detail: e.detail, kind: m && m.t, index: m && m.index }); if (this.rejected.length > 200) this.rejected.shift(); this.log('reject', { code: e.code, detail: e.detail, kind: m && m.t }); throw e; }
  }
  async addProposal(p) {
    need(p.round <= this.round + 50, 'proposal/round'); need(p.index === this.proposerOf(p.round), 'proposal/not-your-turn'); if (this.proposals.has(p.round)) return; const v = this.tip.validators[p.index];
    need(p.id instanceof Uint8Array && p.id.length === 32 && Number.isSafeInteger(p.validRound) && p.validRound >= -1 && p.validRound < p.round, 'proposal/form'); need(verify(v.scheme, v.pub, p.sig, 'proposal', proposalDigest(this.tip.chain, p)), 'proposal/signature');
    const block = decodeBlock(p.block); need(same(blockId(block.header), p.id), 'proposal/id'); this.proposals.set(p.round, { ...p, decoded: block });
  }
  /** Votes are kept per validator and per value. A liar has several for one step; each of them counts for its own value, as in the paper:
      if they were thrown away, one honest node could hold a majority the others would never accept, and the chain would stand still. */
  addVote(m, votes = this.votes, validators = this.tip.validators, bundled = false) {
    const { type, height, round, id, index, sig } = m, v = { type, height, round, id, index, sig }; need(id instanceof Uint8Array && id.length === 32 && sig instanceof Uint8Array, 'vote/form'); need(round <= this.round + 50, 'vote/round');
    const slot = `${type}/${round}`, box = votes.get(slot) || votes.set(slot, new Map()).get(slot), list = box.get(index) || [];
    if (list.some((x) => same(x.id, id))) return; if (list.length > 1 && !same(id, ZERO32) && ![...this.proposals.values()].some((p) => same(p.id, id))) return;      // no room for invented values
    checkVote(v, validators, this.tip.chain); box.set(index, [...list, v]);
    if (list.length && !this.evidence.some((e) => e.a.index === index)) { const [a, b] = compare(list[0].id, id) < 0 ? [list[0], v] : [v, list[0]]; this.evidence.push({ a, b }); this.log('evidence', { index, height, round }); this.out({ t: 'vote', ...v }); return; }      // caught lying
    if (index !== this.index && !bundled) this.out({ t: 'vote', ...v });      // passed on once, so that nobody can tell two groups two different things unnoticed
  }
  power(type, round, id) { let s = 0; for (const [i, list] of this.votes.get(`${type}/${round}`) || []) if (id === undefined || list.some((v) => hex(v.id) === id)) s += this.tip.validators[i].power; return s; }
  /** Is the proposed block correct? The answer is remembered, the work is done once. */
  async ok(p) { const k = hex(p.id); if (!this.checked.has(k)) { try { this.checked.set(k, await applyBlock(this.tip, p.decoded, { now: this.now() })); } catch (x) { const e = x instanceof Reject ? x : new Reject('block/unreadable', String(x)); this.rejected.push({ at: this.now(), code: e.code, detail: e.detail, kind: 'block', index: p.index }); this.log('reject', { code: e.code, detail: e.detail, kind: 'block', from: p.index }); this.checked.set(k, null); } } return this.checked.get(k); }
  once(name, fn) { if (this.fired.has(name)) return false; this.fired.add(name); fn(); return true; }

  /** Applies the rules of the algorithm until none of them fires. */
  async think() {
    if (this.busy) { this.again = true; return; } this.busy = true;
    try { do { this.again = false; while (await this.rule()); } while (this.again); } finally { this.busy = false; }
  }
  async rule() {
    const q = quorum(this.tip.validators), total = this.tip.validators.reduce((s, v) => s + v.power, 0), third = Math.floor(total / 3) + 1, h = this.height;
    for (const p of this.proposals.values()) if (this.power(PRECOMMIT, p.round, hex(p.id)) >= q) { const next = await this.ok(p); if (next) { await this.finish(p, next); return false; } }      // line 49: decided
    if (this.step === 'new') return false; const r = this.round, p = this.proposals.get(r);
    if (this.step === 'propose' && p) {
      if (p.validRound === -1) { const good = await this.ok(p); await this.vote(PREVOTE, good && (this.lockedRound === -1 || same(this.locked.id, p.id)) ? p.id : null); return true; }      // line 22
      if (this.power(PREVOTE, p.validRound, hex(p.id)) >= q) { const good = await this.ok(p); await this.vote(PREVOTE, good && (this.lockedRound <= p.validRound || same(this.locked.id, p.id)) ? p.id : null); return true; }      // line 28
    }
    if (this.step === 'prevote' && this.power(PREVOTE, r) >= q && this.once(`prevote/${r}`, () => this.timer(this.wait.vote + r * this.wait.step, () => this.do(() => (this.height === h && this.round === r && this.step === 'prevote' ? this.vote(PRECOMMIT, null) : 0))))) return true;      // lines 34, 61
    if (p && (this.step === 'prevote' || this.step === 'precommit') && this.power(PREVOTE, r, hex(p.id)) >= q && !this.fired.has(`lock/${r}`) && (await this.ok(p))) {      // line 36
      this.fired.add(`lock/${r}`); this.valid = p.decoded; this.validRound = r; if (this.step === 'prevote') { this.locked = { id: p.id }; this.lockedRound = r; await this.vote(PRECOMMIT, p.id); } return true;
    }
    if (this.step === 'prevote' && this.power(PREVOTE, r, NIL) >= q) { await this.vote(PRECOMMIT, null); return true; }      // line 44
    if (this.power(PRECOMMIT, r) >= q && this.once(`precommit/${r}`, () => this.timer(this.wait.vote + r * this.wait.step, () => this.do(() => (this.height === h && this.round === r ? this.startRound(r + 1) : 0))))) return true;      // lines 47, 65
    const later = new Map(); for (const [k, box] of this.votes) { const n = +k.split('/')[1]; if (n > r) { const s = later.get(n) || new Set(); for (const i of box.keys()) s.add(i); later.set(n, s); } }
    for (const [n, who] of [...later].sort((a, b) => b[0] - a[0])) if ([...who].reduce((s, i) => s + this.tip.validators[i].power, 0) >= third) { await this.startRound(n); return true; }      // line 55
    return false;
  }
  async finish(p, next) {
    const id = hex(p.id), sigs = [...(this.votes.get(`${PRECOMMIT}/${p.round}`) || [])].map(([index, list]) => ({ index, sig: list.find((v) => hex(v.id) === id)?.sig })).filter((x) => x.sig).sort((a, b) => a.index - b.index), commit = { height: this.height, round: p.round, id: p.id, sigs };
    await this.accept(p.block, p.decoded, commit, next);
  }
  async accept(raw, block, commit, next) {
    next.commit = commit; this.tip = next; this.blocks.push(raw); this.commits.push(commit); this.ids.push(next.id); const done = new Set(next.receipts.map((r) => hex(r.id)));
    for (const [id, t] of this.pool) if (done.has(id) || t.nonce < next.state.nonce(t.from) || t.until <= BigInt(next.height)) this.pool.delete(id);
    this.evidence = this.evidence.filter((e) => next.validators[e.a.index].power > 0); this.log('block', { height: next.height, id: next.id, block, commit, receipts: next.receipts }); this.oldVotes = this.votes; this.reset(); await this.round0();
  }
  /** Takes over final blocks that were already checked, for example from the disk. Before start(). */
  load({ raw, commit, next }) { next.commit = commit; this.tip = next; this.blocks.push(raw); this.commits.push(commit); this.ids.push(next.id); }
  /** Blocks this node has missed. Each one is checked like a new one, and its commit must carry enough signatures. */
  async catchUp(m) { need(Array.isArray(m.list) && m.list.length <= 50, 'message/form'); for (const { block: raw, commit } of m.list) { const b = decodeBlock(raw), id = blockId(b.header); if (b.header.height !== this.height) continue; checkCommit(commit, this.tip.validators, this.tip.chain, { height: this.height, id }); await this.accept(raw, b, commit, await applyBlock(this.tip, b)); } }

  // ---- waiting transactions
  addTx(t) {
    const id = hex(txId(t)); if (this.pool.has(id)) return id; checkForm(t, this.tip.chain); const mine = [...this.pool.values()].filter((x) => same(x.from, t.from)), twin = mine.find((x) => x.nonce === t.nonce);
    need(mine.length < POOL.perSender, 'pool/per-sender'); need(this.pool.size < POOL.max || twin, 'pool/full'); need(t.gas <= BigInt(this.tip.genesis.gasLimit), 'tx/gas-limit'); if (twin) need(t.price * 10n >= twin.price * 11n, 'pool/same-number', 'a replacement has to pay 10% more');
    const ahead = BigInt(mine.filter((x) => x.nonce < t.nonce).length); checkTx(t, this.tip.state, { chain: this.tip.chain, height: this.height, rules: this.tip.genesis.rules }, ahead);
    const spend = mine.filter((x) => x !== twin).reduce((s, x) => s + x.value + x.gas * x.price, 0n); need(this.tip.state.balance(t.from) >= spend + t.value + t.gas * t.price, 'tx/balance');
    if (twin) this.pool.delete(hex(txId(twin))); this.pool.set(id, t); this.log('tx', { id }); return id;
  }
  /** Best price first, but the payments of one sender in their order. */
  waiting() { const by = new Map(); for (const t of this.pool.values()) { const k = hex(t.from); (by.get(k) || by.set(k, []).get(k)).push(t); } for (const l of by.values()) l.sort((a, b) => (a.nonce < b.nonce ? -1 : 1)); const out = []; while (by.size && out.length < 1000) { let best = null; for (const [k, l] of by) if (!best || l[0].price > by.get(best)[0].price) best = k; const l = by.get(best); out.push(l.shift()); if (!l.length) by.delete(best); } return out; }
  fresh() { const seen = new Set(); return this.evidence.filter((e) => this.tip.validators[e.a.index].power > 0 && e.a.height <= this.height && !seen.has(e.a.index) && seen.add(e.a.index)).slice(0, 8); }
}
export { applyBlock, commitHash, encodeTx };
