// VERAQIS contract check: known weak places. Every rule asks a question about the effects collected in flow.js.
// A finding: { id, level: 'high' | 'medium' | 'low' | 'note', contract, fn, place: { file, line, end }, vars }. The words are in texts.js.
import { Flow, bare, holds, inside, isOz, same, some, together } from './flow.js';

const ROLE = /owner|admin|govern|operator|manager|controller|authorit|minter|pauser|guardian|treasur|keeper|boss|master|deployer|creator|^dev$|multisig|dao/i;
const isCaller = (v) => { v = bare(v); return v.k === 'sender' || v.k === 'origin' || (v.k === 'any' && v.parts.length > 0 && v.parts.every(isCaller)); };
const hasCaller = (v) => some(v, (x) => x.k === 'sender' || x.k === 'origin');
const outside = (v) => some(v, (x) => (x.k === 'param' && !x.ctor) || x.k === 'value' || x.k === 'msgdata');
const param = (v) => { v = bare(v); return v.k === 'param' && !v.ctor ? v : null; };
const flip = (op) => ({ '==': '!=', '!=': '==', '<': '>=', '>=': '<', '>': '<=', '<=': '>' })[op];
const zero = (v) => { v = bare(v); return v.k === 'lit' && (v.v === 0n || v.v === false || v.v === ''); };

export class Look {
  constructor(program, contract) { this.p = program; this.c = contract; this.flow = new Flow(program, contract).run(); this.open = new Map(); this.found = []; this.facts = []; this.roles = new Map(); this.#collectRoles(); }
  key(ref) { return ref.id + '/' + ref.fields.join('.'); }
  writes(ref, from = this.flow.entries) { const k = this.key(ref), out = []; for (const e of from) for (const x of e.effects) if (x.t === 'write' && this.key(x.ref) === k) out.push(x); return out; }
  openDefs = (x) => (x.k === 'state' ? this.flow.defsOf(x).map((d) => d.val) : null);

  /** What a condition says about the caller: { kind: 'role', name, ref } if somebody chosen beforehand must call, else null. */
  authority(v, yes) {
    v = bare(v);
    if (v.k === 'not') return this.authority(v.a, !yes);
    if (v.k === 'any') { const l = v.parts.map((x) => this.authority(x, yes)); if (v.cond) { const c = this.authority(v.cond, true); if (c) { const [a, b] = v.parts.map(bare); if (yes && zero(b)) return c; if (!yes && a.k === 'lit' && a.v === true) return null; } } return l.length && l.every(Boolean) ? l[0] : null; }
    if (v.k === 'bin' && (v.op === '&&' || v.op === '||')) { const a = this.authority(v.a, yes), b = this.authority(v.b, yes); return (v.op === '&&') === yes ? a || b : a && b ? a : null; }
    if (v.k === 'bin' && (v.op === '==' || v.op === '!=')) {
      if ((v.op === '==') !== yes) return null; const [a, b] = [bare(v.a), bare(v.b)];
      if (a.k === 'lit' && typeof a.v === 'boolean') return this.authority(b, a.v); if (b.k === 'lit' && typeof b.v === 'boolean') return this.authority(a, b.v);
      for (const [x, y] of [[a, b], [b, a]]) {
        if (isCaller(x)) { if (y.k === 'state') return { kind: y.keys.length ? 'record' : 'role', name: y.fields.filter((q) => q !== '[]').at(-1) || y.name, ref: y, origin: x.k === 'origin' }; if (y.k === 'any' && y.parts.length && y.parts.every((q) => bare(q).k === 'state')) return { kind: 'role', name: bare(y.parts[0]).name, ref: bare(y.parts[0]) }; if (y.k === 'lit' && !zero(y)) return { kind: 'role', name: y.name || 'fixed', ref: null }; if (y.k === 'ext') return { kind: 'asked', name: y.name, ref: null }; if (y.k === 'this') return { kind: 'self', name: 'this', ref: null }; if (y.k === 'recover') return null; }
        if (x.k === 'recover' || (x.k === 'elem' && some(x, (q) => q.k === 'recover'))) { if (y.k === 'state' || (y.k === 'lit' && !zero(y))) return { kind: 'signed', name: y.name, ref: y.k === 'state' ? y : null }; }
      }
      return null;
    }
    if (v.k === 'sigok') return yes && bare(v.signer).k === 'state' ? { kind: 'signed', name: bare(v.signer).name, ref: bare(v.signer) } : null;
    if (v.k === 'state' && yes && v.keys.some((k) => isCaller(k) || some(k, (q) => q.k === 'recover'))) { if (!ROLE.test(v.name + v.fields.join()) && !this.flow.defsOf(v).some((d) => d.entry?.ctor) && this.selfMade(v)) return null; return { kind: 'list', name: this.roleName(v), ref: v }; }
    if (v.k === 'ext' && yes && v.args.some(hasCaller)) return { kind: 'asked', name: v.name, ref: null };
    if (v.k === '?' && yes && v.parts?.some((q) => isCaller(q))) return { kind: 'asked', name: '', ref: null };
    return null;
  }
  roleName(v) { const k = v.keys.map(bare).find((x) => x.name && x.k !== 'param'); return k?.name || (v.fields.filter((q) => q !== '[]').at(-1) === 'hasRole' ? 'role admin' : v.name); }
  /** Can everybody put himself on this list? */
  selfMade(ref) { const k = 'self' + this.key(ref); if (this.open.has(k)) return this.open.get(k); this.open.set(k, false); const r = this.writes(ref).some((w) => !zero(w.val) && w.ref.keys.some((q) => isCaller(q) || param(q)) && !this.guard(w) && !this.once(w)); this.open.set(k, r); return r; }
  guard(e, kinds = null) { for (const c of holds(e.conds)) { const a = this.authority(c.cond, c.yes); if (a && (!kinds || kinds.includes(a.kind))) return a; } return null; }
  /** "Only the first time": a condition on a value that the same function changes, or the initializer of OpenZeppelin. */
  once(e) { for (const c of holds(e.conds)) { if (c.cond.k === 'once') return { oz: true, ref: null }; const hit = this.#single(c.cond, c.yes, e); if (hit) return { ref: hit }; } return null; }
  #single(v, yes, e) {
    v = bare(v); if (v.k === 'not') return this.#single(v.a, !yes, e); if (v.k === 'bin' && (v.op === '&&' || v.op === '||')) { const a = this.#single(v.a, yes, e), b = this.#single(v.b, yes, e); return (v.op === '&&') === yes ? a || b : a && b; }
    const x = v.k === 'state' ? v : v.k === 'bin' ? [v.a, v.b].map(bare).find((q) => q.k === 'state') : null; if (!x || !x.keys.every((k) => !outside(k) && !hasCaller(k))) return null; if (v.k === 'bin') { const other = same(v.a, x) ? bare(v.b) : bare(v.a); if (!(other.k === 'lit' || (other.k === 'param' && ['<', '>'].includes(v.op)))) return null; }
    return e.entry.effects.some((w) => w.t === 'write' && this.key(w.ref) === this.key(x) && together(w, e) && this.#breaks({ cond: v, yes }, x, w.val)) ? x : null;
  }
  #breaks(c, x, val) {      // does writing `val` make the condition false?
    let v = bare(c.cond), yes = c.yes; while (v.k === 'not') { v = bare(v.a); yes = !yes; } const now = bare(val);
    if (v.k === 'state') return now.k === 'lit' ? (now.v === true || (typeof now.v === 'bigint' && now.v !== 0n)) !== yes : true;
    if (v.k === 'bin' && ['==', '!='].includes(v.op)) { const other = same(v.a, x) ? v.b : v.a, eq = (v.op === '==') === yes; if (now.k === 'lit' && bare(other).k === 'lit') return eq ? now.v !== bare(other).v : now.v === bare(other).v; return eq; }
    return true;
  }
  /** Can anybody change this value? */
  anybody(ref) { const k = this.key(ref); if (this.open.has(k)) return this.open.get(k); this.open.set(k, false); const r = this.writes(ref).some((w) => !this.guard(w) && !this.once(w) && !this.owned(w)); this.open.set(k, r); return r; }
  /** Does the place written to belong to the caller (his own line in a table)? */
  owned(w) { return w.ref.keys.some(isCaller); }
  /** Is the amount, or a condition, tied to something this caller has: his balance, a payment, a signature, a secret? */
  linked(e, amount, to) {
    const mine = (x) => (x.k === 'state' && x.keys.some((k) => hasCaller(k) || (to && param(to) && same(k, to)))) || x.k === 'value' || x.k === 'recover' || x.k === 'sigok' || x.k === 'merkle' || x.k === 'lockless';
    if (amount && some(amount, mine)) return true; for (const c of holds(e.conds)) if (some(c.cond, (x) => mine(x) || (x.k === 'ext' && x.name !== 'try' && x.args.some(hasCaller)) || (x.k === 'hash' && outside(x)))) return true;
    return e.entry.effects.some((x) => x.i < e.i && together(x, e) && ((x.t === 'call' && /^transferFrom$/.test(x.name || '') && hasCaller(x.args[0])) || (x.t === 'write' && (x.op === '-=' || x.op === '--') && this.owned(x)) || (x.t === 'call' && /burn/i.test(x.name || '') && x.args.some(hasCaller)) || (x.t === 'write' && x.op !== '+=' && this.owned(x) && x.val.k === 'bin' && x.val.op === '-')));
  }
  #collectRoles() {
    const add = (a) => { if (!a?.ref || !['role', 'list'].includes(a.kind)) return; const k = this.key(a.ref); if (!this.roles.has(k)) this.roles.set(k, { ref: a.ref, name: a.name, kind: a.kind, first: false }); };
    for (const e of this.flow.entries) for (const c of e.conds) add(this.authority(c.cond, c.yes)); for (const r of this.roles.values()) r.first = this.flow.defsOf(r.ref).some((d) => d.entry?.ctor || (d.node && d.conds && [...holds(d.conds)].some((c) => c.cond.k === 'once')));
  }
  isRole(ref) { const r = this.roles.get(this.key(ref)); return !!r && (r.first || ROLE.test(ref.name) || ref.fields.some((f) => ROLE.test(f))); }
  add(id, level, e, vars = {}, node = null) { const n = node || e?.site || e?.node; if (!n || !this.p.mine(n)) return; const place = this.p.place(n), f = e?.entry?.fn; const fn = e?.entry?.ctor ? 'constructor' : e?.entry?.name || this.p.parent(n, 'FunctionDefinition')?.name || ''; if (this.found.some((x) => x.id === id && x.place.line === place.line && x.place.file === place.file)) return; this.found.push({ id, level, contract: this.c.name, fn, place, vars: { fn: f && f.kind !== 'function' ? f.kind : fn, ...vars } }); }
  each(t, run) { for (const e of this.flow.entries) for (const x of e.effects) if (x.t === t) run(x, e); }

  run() {
    this.reentrancy(); this.access(); this.calls(); this.signatures(); this.numbers(); this.loops(); this.money(); this.shape(); this.rights(); return { found: this.found, facts: this.facts };
  }

  // ---- 1. a call to the outside before the notes are changed
  free(v, seen = new Set()) { v = bare(v); if (v.k === 'sender' || v.k === 'origin') return true; if (v.k === 'param') return !v.ctor; if (v.k === 'elem') return this.free(v.a); if (v.k === 'any') return v.parts.some((x) => this.free(x, seen)); if (v.k === 'state') { if (v.fixed || seen.has(v)) return false; seen.add(v); if (v.keys.length) return true; return this.anybody(v); } return false; }
  locked(e) { for (const c of holds(e.conds)) if (c.cond.k === 'lock') return 'oz'; return null; }
  /** Notes that were checked and already changed before the call: a second visit fails on them. */
  blockers(e) {
    const asked = new Set(), sent = new Set(), see = (v, into) => { if (!v) return; if (v.k === 'state') { into.add(this.key(v)); return; } for (const q of inside(v)) see(q, into); }; for (const c of holds(e.conds)) see(c.cond, asked); for (const v of [e.value, ...e.args]) see(v, sent);
    const out = new Set(), before = e.entry.effects.filter((w) => w.t === 'write' && w.i < e.i && together(w, e)), up = (w) => ['+=', '++'].includes(w.op);
    for (const w of before) { const k = this.key(w.ref); if (!(asked.has(k) || (sent.has(k) && !up(w)) || (['-=', '--'].includes(w.op) && !w.unchecked)) || this.#useless(w, e)) continue; if (w.ref.keys.some((q) => some(q, (x) => x.k === 'state' && before.some((y) => this.key(y.ref) === this.key(x))))) continue; if (before.some((q) => q !== w && q.i < w.i && this.key(q.ref) === k && up(q))) continue; out.add(k); } return out;
  }
  #useless(w, e) { for (const c of holds(e.conds)) { const v = bare(c.cond); if (some(v, (x) => x.k === 'state' && this.key(x) === this.key(w.ref)) && bare(w.val).k === 'lit' && !this.#breaks(c, w.ref, w.val)) return true; } return false; }
  reentrancy() {
    const lockOf = (e, call) => { if (this.locked(call)) return 'oz'; for (const k of this.blockers(call)) { const w = e.effects.filter((x) => x.t === 'write' && this.key(x.ref) === k && together(x, call)); if (w.some((x) => x.i > call.i) && !w[0].ref.keys.length && bare(w.at(-1).val).k === 'lit') return k; } return null; };
    const guardedBy = (g, lock, x) => (lock === 'oz' ? this.locked(x) === 'oz' : [...holds(x.conds)].some((c) => some(c.cond, (q) => q.k === 'state' && this.key(q) === lock)));
    this.each('call', (call, e) => {
      if (e.view || !['call', 'high', 'delegatecall'].includes(call.kind) || call.limited || bare(call.target).k === 'this' || bare(call.target).k === 'made') return;
      if (this.guard(call, ['role']) && !this.guard(call).origin && this.free(call.target) === false) return;
      const free = this.free(call.target) || (call.kind === 'call' && call.args.length > 0 && !call.target.fixed && call.value && this.free(call.target)), lock = lockOf(e, call), block = this.blockers(call), done = new Set(); for (const w of e.effects) if (w.t === 'write' && w.i < call.i && together(w, call) && !this.#useless(w, call)) done.add(this.key(w.ref));
      const seen = new Set(); for (const c of holds(call.conds)) some(c.cond, (x) => { if (x.k === 'state') seen.add(this.key(x)); return false; }); for (const v of [call.value, ...call.args]) if (v) some(v, (x) => { if (x.k === 'state') seen.add(this.key(x)); return false; });
      for (const w of e.effects) {
        if (w.t !== 'write' || w.i < call.i || !together(w, call) || w.op === 'push') continue; const k = this.key(w.ref); if ((done.has(k) && !(call.loop && seen.has(k) && ['+=', '++'].includes(w.op) && w.ref.keys.some(isCaller))) || k === lock || (!free && ['+=', '++'].includes(w.op))) continue;
        const less = ['-=', '--', 'delete'].includes(w.op) || zero(w.val) || (w.val.k === 'bin' && w.val.op === '-') || (seen.has(k) && !['+=', '++'].includes(w.op)) || (seen.has(k) && w.ref.keys.length > 0);
        if (seen.has(k) && !lock && !block.size) { this.add('reentrancy', free ? 'high' : 'low', call, { name: w.ref.name, line: this.p.place(w.site || w.node).line, kind: free ? 'same' : 'token' }); return; }
        if (!less || (!free && !lock && !seen.has(k))) continue;
        const down = (g) => (g.effects.some((x) => x.t === 'write' && this.key(x.ref) === k && ['-=', '--', 'delete'].includes(x.op)) ? 0 : 1), other = [...this.flow.entries].sort((a, b) => down(a) - down(b)).find((g) => g !== e && !g.view && g.effects.some((x) => x.t === 'read' && this.key(x.ref) === k && !(lock && guardedBy(g, lock, x)) && !this.guard(x, ['role', 'list']) && g.effects.some((y) => ['write', 'call'].includes(y.t) && y.i >= x.i && (y.t === 'call' ? y.kind !== 'view' : true))));
        if (other && free) { this.add('reentrancy', w.ref.keys.length ? 'high' : 'medium', call, { name: w.ref.name, line: this.p.place(w.site || w.node).line, kind: 'cross', other: other.name }); return; }
      }
    });
  }

  // ---- 2. doors without a lock
  access() {
    for (const v of this.flow.vars.values()) if (v.stateVariable && !v.constant && v.mutability === 'mutable' && /^address/.test(v.typeDescriptions.typeString) && /^_?(owner|admin|governor|governance)$/i.test(v.name)) { const ref = { k: 'state', id: v.id, name: v.name, keys: [], fields: [] }, k = this.key(ref); if (!this.roles.has(k) && this.flow.defsOf(ref).some((d) => d.entry?.ctor)) this.roles.set(k, { ref, name: v.name, kind: 'role', first: true }); }
    const upgrades = new Set(); this.each('call', (c) => { if (c.kind === 'delegatecall') some(c.target, (x) => { if (x.k === 'state') upgrades.add(this.key(x)); return false; }); });
    const someRole = [...this.roles.values()].some((r) => this.isRole(r.ref));
    this.each('write', (w, e) => {
      if (e.view || this.guard(w)) return; const k = this.key(w.ref), role = this.isRole(w.ref), up = upgrades.has(k); if (!role && !up) return; if (w.op === 'delete' && this.owned(w)) return; if (w.ref.keys.length && zero(w.val) && this.owned(w)) return;
      const once = this.once(w); if (once) { this.fact('first-caller', e, w, { name: w.ref.name }); return; }
      if (role && !w.ref.keys.length && [...holds(w.conds)].some((c) => some(c.cond, (x) => x.k === 'value' || x.k === 'sigok' || x.k === 'recover'))) return;
      const init = /^(init|initialize|setup|__)|initialize/i.test(e.name); this.add(up && !role ? 'open-upgrade' : init ? 'init-again' : 'open-owner', 'high', w, { name: w.ref.name });
    });
    this.each('destroy', (d, e) => { if (this.guard(d)) this.fact('owner-destroy', e, d); else this.add('open-destroy', 'high', d); });
    this.each('upgrade', (u, e) => { if (this.guard(u)) return this.fact('owner-upgrade', e, u); const f = this.flow.bases.flatMap((b) => b.nodes).find((n) => n.nodeType === 'FunctionDefinition' && n.name === '_authorizeUpgrade'); this.add('open-upgrade', 'high', u, { name: '_authorizeUpgrade' }, f && this.p.mine(f) ? f : null); });
    // money that goes to whoever asks
    this.each('call', (c, e) => {
      if (this.guard(c) || e.view) return; const token = c.kind === 'high' && /^(transfer|safeTransfer)$/.test(c.name || '') && c.args.length >= 2; if (!c.value && !token) return; if (c.value && zero(c.value)) return;
      const to = token ? c.args[0] : c.target, amount = token ? c.args[1] : c.value; if (!(isCaller(to) || param(to)) || this.linked(c, amount, to) || this.once(c)) return;
      if ([...holds(c.conds)].some((q) => some(q.cond, (x) => x.k === 'block' && (x.f === 'timestamp' || x.f === 'number')) && !some(q.cond, (x) => x.k === 'hash')) && bare(amount).k === 'lit') return;
      this.add('open-money', bare(amount).k === 'lit' ? 'medium' : 'high', c, { what: token ? 'token' : 'coin' });
    });
    // paid out, but nothing is crossed off: the same money can be asked for again
    this.each('call', (c, e) => {
      if (e.view || this.guard(c) || this.once(c)) return; const token = c.kind === 'high' && c.name === 'transfer' && c.args.length >= 2, to = token ? c.args[0] : c.target, amount = token ? c.args[1] : c.value; if (!amount || zero(amount) || !isCaller(to)) return;
      const notes = new Map(), see = (v) => v && some(v, (x) => { if (x.k === 'state' && x.keys.some(isCaller)) notes.set(this.key(x), x); return false; }); see(amount); for (const q of holds(c.conds)) see(q.cond); if (!notes.size) return;
      const used = new Set(); for (const v of [amount, ...[...holds(c.conds)].map((q) => q.cond)]) some(v, (x) => { if (x.k === 'state') used.add(this.key(x)); return false; }); if (e.effects.some((w) => w.t === 'write' && (used.has(this.key(w.ref)) || this.owned(w)) && together(w, c))) return; this.add('still-owed', 'high', c, { name: [...notes.values()][0].name });
    });
    // somebody else's line in a table goes down
    this.each('write', (w, e) => {
      if (e.view || !w.ref.keys.length || !(['-=', '--', 'delete'].includes(w.op) || (w.val.k === 'bin' && w.val.op === '-' && same(w.val.a, w.ref)))) return; const who = w.ref.keys.map(param).find((x) => x && /^address/.test(x.type || '')); if (!who || w.ref.keys.some(isCaller) || this.guard(w)) return;
      const said = [...holds(w.conds)].some((c) => some(c.cond, (x) => (x.k === 'state' && x.keys.some((k) => same(k, who)) && x.keys.some(isCaller)) || ((x.k === 'recover' || x.k === 'sigok') ) || (x.k === 'bin' && (x.op === '==' || (x.op === '!=' && !c.yes)) && [x.a, x.b].some(isCaller) && [x.a, x.b].some((q) => same(q, who))) || x.k === 'once')); if (said) return;
      const always = (x) => { const mine = new Set([...holds(w.conds)].map((c) => c.fork)); for (const c of holds(x.conds)) if (c.how === 'path' && !mine.has(c.fork) && some(c.cond, (q) => q.k === 'bin' && ['==', '!='].includes(q.op) && (q.op === '==') === c.yes && [q.a, q.b].some(isCaller) && [q.a, q.b].some((y) => same(y, who)))) return false; return true; };
      if (e.effects.some((x) => together(x, w) && ((x.t === 'write' && x !== w && x.ref.keys.some((k) => same(k, who)) && x.ref.keys.some(isCaller) && always(x)) || (x.t === 'call' && (same(x.target, who) || x.args.some((a) => same(a, who)) || x.args.some((a) => a.k === 'state' && a.keys.some((k) => same(k, who))))) || (x.t === 'write' && x.ref.id !== w.ref.id && !['-=', '--'].includes(x.op) && x.ref.keys.some((k) => same(k, who)) && x.i !== w.i && some(x.val, (q) => q.k === 'state' && q.id === w.ref.id))))) return;
      this.add('moves-others', 'high', w, { name: w.ref.name, who: who.name });
    });
    // a picture or ticket (ERC-721) that changes its owner although nobody asked him
    this.each('write', (w, e) => { if (e.view || w.ref.keys.length !== 1 || w.ref.fields.join() !== '[]' || !/^_?owners?(of)?$/i.test(w.ref.name) || zero(w.val) || this.guard(w)) return; let from = null; for (const c of e.conds) { if (some(c.cond, (x) => x.k === 'sender' || x.k === 'recover' || x.k === 'sigok')) return; some(c.cond, (x) => { if (x.k === 'bin' && ['==', '!='].includes(x.op)) for (const [a, b] of [[x.a, x.b], [x.b, x.a]]) if (bare(a).k === 'state' && this.key(bare(a)) === this.key(w.ref) && param(b)) from = param(b); return false; }); } if (from) this.add('moves-others', 'high', w, { name: w.ref.name, who: from.name }); });
    // any call to anywhere, in the name of the contract
    this.each('call', (c, e) => { if (e.view || c.kind !== 'call' || !param(c.target) || this.guard(c) || this.once(c) || !c.args.some((a) => some(a, (x) => (param(x) && /^bytes/.test(x.type || '')) || x.k === 'msgdata'))) return; if ([...holds(c.conds)].some((q) => some(q.cond, (x) => x.k === 'recover' || x.k === 'sigok' || (x.k === 'state' && x.keys.some((k) => same(k, c.target)))))) return; this.add('any-call', 'high', c, { who: param(c.target).name }); });
    this.each('call', (c, e) => { if (c.name !== 'transferFrom' || !c.args.length || c.kind !== 'high' || this.guard(c)) return; const from = bare(c.args[0]); if (!param(from) && !(from.k === 'elem' && outside(from))) return; if ([...holds(c.conds)].some((q) => some(q.cond, (x) => x.k === 'recover' || x.k === 'sigok' || (x.k === 'state' && x.keys.some((k) => same(k, from))) || (x.k === 'bin' && [x.a, x.b].some(isCaller) && [x.a, x.b].some((y) => same(y, from)))))) return; this.add('any-from', 'high', c, { who: from.name || '' }); });
    // new coins for everybody
    this.each('write', (w, e) => { if (e.view || w.ref.keys.length || !/supply/i.test(w.ref.name + w.ref.fields.join()) || !(w.op === '+=' || (w.val.k === 'bin' && w.val.op === '+')) || this.guard(w) || this.once(w)) return; const amount = w.val.b; if (!amount || !outside(amount) || some(amount, (x) => x.k === 'value') || this.linked(w, amount) || e.effects.some((x) => x.t === 'call' && x.kind !== 'view' && /transferFrom/.test(x.name || '')) ) return; this.add('open-mint', 'high', w); });
    // settings that anybody may change, in a contract that does have an owner
    if (someRole) this.each('write', (w, e) => { if (e.view || w.ref.keys.length || w.ref.fields.length || this.isRole(w.ref) || upgrades.has(this.key(w.ref)) || !w.site || !this.p.mine(w.site) || !['=', undefined].includes(w.op) || this.guard(w) || this.once(w) || !param(w.val) || this.linked(w, w.val)) return; const used = this.flow.entries.some((g) => g !== e && g.effects.some((x) => x.t === 'read' && x.ref.id === w.ref.id && !g.view)); if (!used || e.effects.some((x) => x.i < w.i && x.t === 'call' && x.kind !== 'view')) return; this.add('open-setting', 'medium', w, { name: w.ref.name }); });
    for (const e of [...this.flow.entries, this.flow.ctor]) for (const c of e.conds) some(c.cond, (x) => { if (x.k === 'bin' && ['==', '!='].includes(x.op)) for (const [a, b] of [[x.a, x.b], [x.b, x.a]]) if (bare(a).k === 'origin' && !['sender', 'origin'].includes(bare(b).k) && !zero(b)) this.add('tx-origin', 'high', { site: this.p.mine(c.node) ? c.node : null, entry: e }); if (x.k === 'state' && x.keys.some((k) => bare(k).k === 'origin') && this.authority(x, true)) this.add('tx-origin', 'high', { site: this.p.mine(c.node) ? c.node : null, entry: e }); return false; });
    const up = this.flow.bases.some((b) => /^Initializable/.test(b.name) && isOz(b.file)); if (up && this.flow.entries.some((e) => e.effects.some((x) => x.t === 'once')) && !this.flow.ctor.effects.some((x) => x.t === 'sealed' || x.t === 'once') && (this.flow.bases.some((b) => /^UUPSUpgradeable/.test(b.name)) || this.flow.entries.some((e) => e.effects.some((x) => x.t === 'upgrade' || (x.t === 'call' && x.kind === 'delegatecall'))))) this.add('init-unlocked', 'medium', null, {}, this.c);
  }

  // ---- 3. calls whose answer is not read, and calls to anywhere
  calls() {
    for (const e of [...this.flow.entries, this.flow.ctor]) {
      const back = new Set(); if (e.returns) some(e.returns, (x) => { if (x.k === 'ext') back.add(x.call); return false; });
      for (const c of e.effects) {
        if (c.t !== 'call') continue;
        if (c.kind === 'delegatecall') { const t = bare(c.target), given = some(t, (x) => (x.k === 'param' && !x.ctor) || x.k === 'msgdata'), open = !given && some(t, (x) => x.k === 'state' && !x.fixed && this.anybody(x)); if (given && !(c.site && !this.p.mine(c.site))) { if (this.guard(c)) this.fact('owner-any-code', e, c); else if (![...holds(c.conds)].some((q) => some(q.cond, (x) => x.k === 'state' && x.keys.some((k) => same(k, t))))) this.add('delegatecall-outside', 'high', c); } else if (open) this.add('delegatecall-outside', 'high', c); }
        if (c.checked || this.flow.used.has(c.id) || back.has(c.id)) continue;
        if (['call', 'send', 'delegatecall', 'staticcall'].includes(c.kind) && !c.asm) this.add('unchecked-call', c.kind === 'staticcall' ? 'low' : 'medium', c, { kind: c.kind });
        if (c.kind === 'high' && c.bool && /^(transfer|transferFrom|approve)$/.test(c.name || '')) { const known = c.home && c.home.contractKind === 'contract' && this.p.line(c.home).some((b) => isOz(b.file) && b.name === 'ERC20'); if (!known) this.add('unchecked-token', 'medium', c, { name: c.name }); }
      }
    }
  }

  // ---- 4. signatures
  signatures() {
    for (const e of this.flow.entries) for (const r of e.effects) {
      if (r.t !== 'recover' || !r.site) continue; const acts = e.effects.some((x) => x.i > r.i && (x.t === 'write' || (x.t === 'call' && x.kind !== 'view') || x.t === 'upgrade' || x.t === 'destroy')); if (!acts || e.view) continue;
      const h = r.hash, within = (test) => some(h, test, this.openDefs), known = (v) => within((x) => x === v || same(x, v)), missing = [];
      const sig = r.sig || [], isSig = (k) => some(k, (x) => sig.some((s) => some(s, (q) => q === x || (q.k === x.k && x.k === 'param' && q.id === x.id)) ) && x.k === 'param');
      const spent = e.effects.some((w) => { if (w.t !== 'write') return false; const checked = e.effects.some((x) => x.t === 'read' && this.key(x.ref) === this.key(w.ref) && x.i <= w.i) && ([...holds(w.conds), ...e.conds].some((c) => some(c.cond, (x) => x.k === 'state' && this.key(x) === this.key(w.ref)))); const inHash = within((x) => x.k === 'state' && this.key(x) === this.key(w.ref)); if (inHash) return true; if (!checked) return false; return w.ref.keys.length ? w.ref.keys.some((k) => (bare(k).k !== 'lit' && (known(k) || isSig(k) || some(k, (x) => x === h || x.k === 'hash')))) : true; });
      if (!spent) missing.push('nonce'); if (!within((x) => x.k === 'block' && x.f === 'chainid')) missing.push('chain'); if (!within((x) => x.k === 'this')) missing.push('contract');
      const late = e.conds.some((c) => some(c.cond, (x) => x.k === 'block' && x.f === 'timestamp') && some(c.cond, (x) => (x.k === 'param' || (x.k === 'state' && x.keys.length > 0)) && known(x))); if (!late) missing.push('deadline');
      if (missing.length) this.add('sig-replay', missing.includes('nonce') ? 'high' : missing.some((m) => m !== 'deadline') ? 'medium' : 'low', r, { missing: missing.join() });
      if (r.raw || r.soft) {
        const isR = (x) => x.k === 'recover' && x.call === r.id, tested = e.conds.some((c) => some(c.cond, (x) => x.k === 'bin' && ['==', '!='].includes(x.op) && ((some(x.a, isR) && zero(x.b)) || (some(x.b, isR) && zero(x.a))))); let against = null;
        for (const c of e.conds) some(c.cond, (x) => { if (x.k === 'bin' && ['==', '!='].includes(x.op)) for (const [a, b] of [[x.a, x.b], [x.b, x.a]]) if (some(a, isR) && !zero(b)) against ||= bare(b); if (x.k === 'state' && x.keys.some((k) => some(k, isR))) against ||= x; return false; });
        if (!tested && against) { const set = against.k === 'state' && !against.keys.length && this.flow.defsOf(against).filter((d) => d.entry).every((d) => bare(d.val).k === 'sender' || [...holds(d.conds)].some((c) => some(c.cond, (x) => x.k === 'bin' && ((same(x.a, d.val) && zero(x.b)) || (same(x.b, d.val) && zero(x.a)))))) && this.flow.defsOf(against).length > 0; if (!set && !(against.k === 'lit')) { const otherZero = e.conds.some((c) => some(c.cond, (x) => x.k === 'bin' && ['==', '!='].includes(x.op) && ((same(x.a, against) && zero(x.b)) || (same(x.b, against) && zero(x.a))))); if (!otherZero) this.add('sig-zero', against.k === 'param' || (against.k === 'state' && !against.keys.some((k) => some(k, isR))) ? 'high' : 'medium', r, { name: against.name || '' }); } }
      }
      if (r.raw) { const s = sig.at(-1), bound = e.conds.some((c) => some(c.cond, (x) => x.k === 'bin' && ['<', '>', '<=', '>='].includes(x.op) && ((s && some(x.a, (q) => same(q, s))) || (s && some(x.b, (q) => same(q, s)))))); const bySig = e.effects.find((w) => w.t === 'write' && w.ref.keys.some((k) => isSig(k) && !some(k, (x) => x === h))); if (!bound && bySig) this.add('sig-malleable', 'medium', r, { name: bySig.ref.name }); }
    }
  }

  // ---- 5. numbers
  numbers() {
    const CHANCE = ['timestamp', 'number', 'difficulty', 'prevrandao', 'coinbase', 'gaslimit', 'blockhash', 'gas'], direct = (x) => x.k === 'block' && ['blockhash', 'prevrandao', 'difficulty'].includes(x.f), mixed = (x) => x.k === 'hash' && some(x, (q) => q.k === 'block' && CHANCE.includes(q.f), this.openDefs), luck = (v) => some(v, (x) => direct(x) || mixed(x), (x) => (x.k === 'state' && !x.keys.length ? this.openDefs(x) : null));
    const SPOT = /^(getReserves|slot0|getAmountOut|getAmountsOut|getAmountIn|quote|get_dy|get_virtual_price|getSpotPrice|spotPrice|consult0)$/, balanceOf = (x, own) => (x.k === 'ext' && x.name === 'balanceOf' && x.args.length === 1 && (own ? bare(x.args[0]).k === 'this' : !['this', 'sender', 'param'].includes(bare(x.args[0]).k) && !hasCaller(x.args[0]))) || (own && x.k === 'bal' && bare(x.a).k === 'this');
    const spot = (v) => some(v, (x) => (x.k === 'ext' && SPOT.test(x.name || '')) || balanceOf(x, false), (x) => (x.k === 'state' && !x.keys.length && !x.fixed ? this.openDefs(x) : null)), pot = (v) => some(v, (x) => balanceOf(x, true));
    for (const e of [...this.flow.entries, this.flow.ctor]) {
      for (const a of e.effects) {
        if (a.t === 'arith' && a.node && this.p.mine(a.node)) {
          if ((a.op === '%' || a.op === '&') && luck(a.a)) this.add('weak-random', 'high', a);
          else if (a.op === '%' && some(a.a, (x) => x.k === 'block' && ['timestamp', 'number'].includes(x.f)) && !(a.b.unit) && !(bare(a.b).k === 'lit' && bare(a.b).v % 60n === 0n && bare(a.b).v > 0n) && e.conds.some((c) => some(c.cond, (x) => x === a.v || (x.k === 'bin' && x.node === a.node)))) this.add('weak-random', 'high', a);
          if (a.op === '/' && !e.ctor) { if (e.view && pot(a.a) && pot(a.b)) this.add('spot-price', 'medium', a); if (spot(a.b) || (spot(a.a) && spot(a.b))) this.add('spot-price', e.view ? 'medium' : 'high', a); else if (!e.view && (pot(a.b) || (pot(a.a) && some(a.b, (x) => x.k === 'state' && /supply|shares/i.test(x.name + x.fields.join())))) && !this.#offset(a.b) && !this.#offset(a.a, true) && !e.effects.some((x) => x.t === 'write' && x.ref.keys.some((k) => { const q = bare(k); return q.k === 'lit' && q.v !== undefined; }))) this.add('share-price', 'medium', a); }
          if (a.op === '*' && !e.ctor) { const cut = [a.a, a.b].findIndex((x) => this.#rounded(x)); if (cut >= 0) { const d = this.#rounded([a.a, a.b][cut]), other = [a.a, a.b][1 - cut]; if (!same(d.b, other) && !(bare(d.b).k === 'lit' && bare(other).k === 'lit' && bare(d.b).v === bare(other).v) && !some(d.a, (x) => x.k === 'block' && ['timestamp', 'number'].includes(x.f))) this.add('divide-first', 'medium', a); } }
          if (a.unchecked && ['+', '-', '*'].includes(a.op) && !a.step) this.#loose(a, e);
        }
        if (a.t === 'narrow' && this.p.mine(a.node)) { const to = Number(/\d+$/.exec(a.to)?.[0] || 256); if (/^address/.test(this.p.parent(a.node)?.typeDescriptions?.typeString || '') && to === 160) continue; if (!outside(a.a) || some(a.a, (x) => x.k === 'hash' || x.k === 'recover') || (some(a.a, (x) => x.k === 'value') && !some(a.a, (x) => param(x)) && to >= 96) || (bare(a.a).k === 'bin' && ['%', '&', '>>'].includes(bare(a.a).op))) continue; const p = []; some(a.a, (x) => { if (param(x) || x.k === 'value') p.push(x); return false; }); if (p.every((x) => this.#compared(a, x))) continue; this.add('narrow-cast', 'medium', a, { to: a.to }); }
      }
      for (const c of e.conds) { if (!this.p.mine(c.node)) continue; some(c.cond, (x) => {
        if (x.k !== 'bin') return false; const cmp = ['==', '!=', '<', '>', '<=', '>='].includes(x.op); if (!cmp) return false;
        for (const [a, b] of [[x.a, x.b], [x.b, x.a]]) { const u = bare(a); if ((mixed(u) || (u.k === 'bin' && ['>>', '/'].includes(u.op) && luck(u)) || direct(u)) && !some(b, (q) => q.k === 'hash') && !zero(b) && !['ext'].includes(bare(b).k) && !(bare(b).k === 'state' && u.k === 'hash' && x.op === '==' && !some(u, (q) => q.k === 'param'))) this.add('weak-random', 'high', { site: x.node || c.node, entry: e }); if (['==', '!='].includes(x.op) && balanceOf(u, true) && !zero(b) && !(b.k === 'bin' && some(b, (q) => q.k === 'ext' && q.name === 'balanceOf')) && !(bare(b).k === 'ext' || bare(b).k === 'bal')) this.add('strict-balance', 'medium', { site: x.node || c.node, entry: e }); } return false; }); }
    }
    this.packed();
  }
  #offset(v, deep) { v = bare(v); if (v.k !== 'bin') return false; if (v.op === '+' && [v.a, v.b].some((x) => bare(x).k === 'lit' && bare(x).v > 0n)) return true; if (v.op === '+' && [v.a, v.b].some((x) => bare(x).k === 'state' && bare(x).fixed)) return true; return deep && v.op === '*' ? this.#offset(v.a, true) || this.#offset(v.b, true) : false; }
  #rounded(v) { v = bare(v); if (v.k === 'bin') { if (v.op === '/' && !v.full && !(bare(v.a).k === 'lit' && bare(v.b).k === 'lit')) return v; if (['+', '-'].includes(v.op)) return this.#rounded(v.a) || this.#rounded(v.b); if (v.op === '*') return this.#rounded(v.a) || this.#rounded(v.b); } return null; }
  #compared(a, x) { return [...holds(a.conds)].some((c) => some(c.cond, (q) => q.k === 'bin' && ['<', '>', '<=', '>=', '=='].includes(q.op) && (some(q.a, (y) => same(y, x)) || some(q.b, (y) => same(y, x))))); }
  #loose(a, e) {
    if (!outside(a.b) && !outside(a.a)) return; const from = [], see = (v) => { if (param(v) || v.k === 'value') from.push(v); if (v.k !== 'state') for (const q of inside(v)) see(q); }; see(a.a); see(a.b); if (!from.length) return;
    if (a.op === '-') { const pair = [...holds(a.conds)].some((c) => some(c.cond, (q) => q.k === 'bin' && ['<', '>', '<=', '>=', '=='].includes(q.op) && ((some(q.a, (y) => same(y, a.a)) && some(q.b, (y) => same(y, a.b))) || (some(q.b, (y) => same(y, a.a)) && some(q.a, (y) => same(y, a.b)))))); if (!pair) this.add('unchecked-math', 'high', a, { op: '−' }); return; }
    if (a.op === '+' && from.every((x) => x.k === 'value')) return; if (from.filter((x) => x.k !== 'value').every((x) => this.#compared(a, x))) return;
    if (a.op === '+' && e.effects.some((q) => q.t === 'arith' && !q.unchecked && q.i < a.i && ['+', '-'].includes(q.op) && same(q.b, a.b))) return; this.add('unchecked-math', a.op === '*' ? 'high' : 'medium', a, { op: a.op === '*' ? '×' : '+' });
  }
  packed() { for (const e of this.flow.entries) { const see = (v, node) => v && some(v, (x) => { if (x.k === 'hash') for (const q of x.parts) if (q.k === 'enc' && q.packed && q.loose >= 2 && outside(q)) this.add('packed-hash', 'medium', { site: this.p.mine(q.node) ? q.node : node, entry: e }); return false; }); for (const x of e.effects) { if (x.t === 'write') { see(x.val, x.site); x.ref.keys.forEach((k) => see(k, x.site)); } if (x.t === 'recover') see(x.hash, x.site); if (x.t === 'read') x.ref.keys.forEach((k) => see(k, x.site)); } for (const c of e.conds) see(c.cond, c.node); } }

  // ---- 6. loops
  loops() {
    for (const e of this.flow.entries) {
      if (e.view) continue;
      for (const c of e.effects) {
        if (c.t === 'call' && c.loop && c.site) {
          if (c.kind === 'delegatecall' && bare(c.target).k === 'this' && e.payable) { if (this.flow.entries.some((g) => g !== e && g.payable && g.effects.some((x) => x.t === 'value'))) this.add('value-in-loop', 'high', c, { kind: 'many' }); }
          const pays = (c.value && !zero(c.value)) || c.kind === 'transfer' || c.kind === 'send', token = c.kind === 'high' && /^(transfer|safeTransfer)$/.test(c.name || ''); if (!pays && !token) continue; const to = bare(token ? c.args[0] : c.target); if (to.k !== 'state' || !to.keys.length) continue;
          const all = c.checked || e.conds.some((q) => q.how === 'must' && some(q.cond, (x) => x.k === 'ext' && x.call === c.id)); if (all) this.add('push-loop', token ? 'low' : 'medium', c, { what: token ? 'token' : 'coin' });
        }
        if (c.t === 'value' && c.loop && this.p.mine(c.node)) { const up = this.p.up.get(c.node); if (up && !(up.nodeType === 'FunctionCallOptions')) this.add('value-in-loop', 'high', c, { kind: 'value' }); else this.add('value-in-loop', 'high', c, { kind: 'value' }); }
        if (c.t === 'loop' && c.cond && this.p.mine(c.node)) { let bound = null; some(c.cond, (x) => { if (x.k === 'len' && x.a.k === 'state') bound = { ref: { ...x.a, fields: [...x.a.fields, '[]'], keys: [] }, name: x.a.name, list: true }; else if (x.k === 'state' && !x.keys.length && !x.fixed) bound ||= { ref: x, name: x.name }; return false; }); if (!bound || some(c.cond, (x) => param(x)) || some(c.cond, (x) => x.k === 'len' && x.a.k === 'state' && x.a.keys.some(isCaller))) continue; const grows = this.flow.entries.some((g) => g.effects.some((w) => w.t === 'write' && this.key(w.ref) === this.key(bound.ref) && (bound.list ? w.op === 'push' : ['+=', '++'].includes(w.op)) && !this.guard(w, ['role', 'list', 'signed']) && !this.#capped(w, bound))); const early = c.info.first !== undefined && e.effects.slice(c.info.first, c.info.last).some((x) => x.t === 'left'); if (grows && !early) this.add('endless-loop', 'medium', c, { name: bound.name }); }
      }
    }
  }
  #capped(w, bound) { return [...holds(w.conds)].some((c) => some(c.cond, (x) => x.k === 'bin' && ['<', '<=', '>', '>='].includes(x.op) && [x.a, x.b].some((q) => some(q, (y) => (y.k === 'len' && y.a.k === 'state' && y.a.id === bound.ref.id) || (!bound.list && y.k === 'state' && y.id === bound.ref.id))) && [x.a, x.b].some((q) => ['lit', 'state', 'limit'].includes(bare(q).k)))); }

  // ---- 7. money that cannot leave
  money() {
    const takes = this.flow.entries.filter((e) => e.payable && this.p.mine(e.fn)), out = (e) => e.effects.some((x) => (x.t === 'call' && ((x.value && !zero(x.value)) || ['transfer', 'send', 'delegatecall'].includes(x.kind))) || x.t === 'destroy' || (x.t === 'create' && x.value));
    if (takes.length && !this.flow.entries.some(out)) this.add('locked-money', 'high', { entry: takes[0] }, { what: 'coin' }, takes.map((e) => e.fn).find((f) => this.p.mine(f)) || this.c);
    const inn = []; this.each('call', (c) => { if (c.kind === 'high' && c.name === 'transferFrom' && c.args.length >= 3 && bare(c.args[1]).k === 'this') inn.push(c); }); if (inn.length && !this.flow.entries.some((e) => e.effects.some((x) => (x.t === 'call' && x.kind !== 'view' && !(x.name === 'transferFrom' && bare(x.args[1] || {}).k === 'this')) || x.t === 'upgrade'))) this.add('locked-money', 'high', inn[0], { what: 'token' });
    this.each('call', (c) => { if ((c.kind === 'transfer' || c.kind === 'send') && !c.oz) this.add('stipend', 'note', c, { kind: c.kind }); });
  }

  // ---- 8. form
  shape() {
    const up = (c) => this.p.line(c).some((b) => isOz(b.file) && /^(Initializable|UUPSUpgradeable)$/.test(b.name));
    for (const b of this.flow.bases) { if (!this.p.mine(b) || b === this.c || !up(b) || b.contractKind !== 'contract') continue; const vars = b.nodes.filter((n) => n.nodeType === 'VariableDeclaration' && n.stateVariable && !n.constant && n.mutability !== 'immutable'); if (vars.length && !vars.some((v) => /gap/i.test(v.name) && /\[/.test(v.typeDescriptions.typeString))) this.add('storage-gap', 'low', null, { name: b.name }, b); }
    for (const e of this.flow.entries) { if (e.view || e.effects.some((x) => x.t === 'emit')) continue; const w = e.effects.find((x) => x.t === 'write' && x.site && this.p.mine(x.node) && !x.ref.keys.length && this.guard(x, ['role', 'list']) && (this.isRole(x.ref) || some(x.val, (q) => param(q)))); if (w) this.add('no-event', 'note', w, { name: w.ref.name }); }
  }

  // ---- 9. what the owner may do
  fact(id, e, x, vars = {}) { const a = x && this.guard(x), node = x?.site || e.fn; if (!node) return; const by = a?.name || ''; if (this.facts.some((f) => f.id === id && f.fn === e.name && f.vars.name === (vars.name || ''))) return; this.facts.push({ id, contract: this.c.name, fn: e.name, by, place: this.p.mine(node) ? this.p.place(node) : null, vars: { fn: e.name, by, name: '', ...vars } }); }
  rights() {
    const ROLES = ['role', 'list', 'asked', 'signed'];
    for (const e of this.flow.entries) {
      if (e.view) continue;
      for (const x of e.effects) {
        const a = this.guard(x, ROLES); if (!a) continue; const by = a.kind === 'role' && a.ref && !this.isRole(a.ref) && !ROLE.test(a.name || ''); if (by) continue;
        if (x.t === 'write') {
          const n = x.ref.name + x.ref.fields.join(), plus = x.op === '+=' || (x.val.k === 'bin' && x.val.op === '+'), readers = this.flow.entries.filter((g) => g !== e && !g.view && g.conds.some((c) => some(c.cond, (q) => q.k === 'state' && this.key(q) === this.key(x.ref)) && !this.authority(c.cond, c.yes)));
          if (!x.ref.keys.length && /supply/i.test(n) && plus) this.fact('owner-mint', e, x, { limit: [...holds(x.conds)].some((c) => some(c.cond, (q) => q.k === 'state' && /cap|max|limit/i.test(q.name)) || some(c.cond, (q) => q.k === 'lit' && /cap|max|limit/i.test(q.name || ''))) });
          else if (this.isRole(x.ref)) this.fact('owner-roles', e, x, { name: x.ref.name });
          else if (!x.ref.keys.length && readers.length && ['lit', 'param'].includes(bare(x.val).k) && this.#bool(x.ref) && !(bare(x.val).v === false && this.writes(x.ref).some((y) => bare(y.val).v === true))) this.fact('owner-pause', e, x, { name: x.ref.name, stops: readers.map((g) => g.name).slice(0, 4).join(', ') });
          else if (x.ref.keys.length === 1 && param(x.ref.keys[0]) && readers.length && this.#bool(x.ref)) this.fact('owner-block', e, x, { name: x.ref.name });
          else if (!x.ref.keys.length && x.site && this.p.mine(x.node) && some(x.val, (q) => param(q)) && this.flow.entries.some((g) => g !== e && !g.view && g.effects.some((q) => q.t === 'read' && this.key(q.ref) === this.key(x.ref)))) { const p = []; some(x.val, (q) => { if (param(q)) p.push(q); return false; }); this.fact('owner-setting', e, x, { name: x.ref.name, limit: p.some((q) => this.#compared(x, q)) }); }
          else if (x.ref.keys.length && x.ref.keys.some((k) => param(k)) && ['-=', 'delete'].includes(x.op) && /balance/i.test(n)) this.fact('owner-take', e, x, { name: x.ref.name });
        }
        if (x.t === 'call' && ((x.value && !zero(x.value)) || ['transfer', 'send'].includes(x.kind) || (x.kind === 'high' && /^(transfer|safeTransfer)$/.test(x.name || '')))) { const amount = x.value || (x.kind === 'high' ? x.args[1] : null); this.fact('owner-withdraw', e, x, { all: amount ? some(amount, (q) => q.k === 'bal' || (q.k === 'ext' && q.name === 'balanceOf')) || !!param(amount) : false }); }
        else if (x.t === 'call' && x.kind === 'call' && param(x.target)) this.fact('owner-any-call', e, x);
      }
    }
  }
  #bool(ref) { const v = this.flow.vars.get(ref.id), t = v?.typeDescriptions?.typeString || ''; if (t === 'bool' || /=> bool\)$/.test(t)) return true; const w = this.writes(ref); return w.length > 0 && w.every((x) => bare(x.val).k === 'lit' && typeof bare(x.val).v === 'boolean'); }

  // ---- 10. what the attack needs to know
  /** Tables that say how much coin or token the contract owes to whom; and addresses that hold rights. */
  hints() {
    const ledgers = new Map(), pays = []; const table = (r) => r.keys.length === 1 && this.flow.vars.has(r.id) && r.fields.join() === '[]';
    this.each('write', (w, e) => {
      if (!table(w.ref) || !isCaller(w.ref.keys[0])) return; const v = bare(w.op === '+=' ? (w.val.b) : w.val);
      if (w.op === '+=' && v.k === 'value') ledgers.set(w.ref.id, { id: w.ref.id, name: w.ref.name, asset: 'coin' });
      const pull = e.effects.find((c) => c.t === 'call' && c.kind === 'high' && c.name === 'transferFrom' && c.args.length >= 3 && bare(c.args[1]).k === 'this' && isCaller(c.args[0]) && same(c.args[2], v) && together(c, w)); if (w.op === '+=' && pull && bare(pull.target).k === 'state' && !bare(pull.target).keys.length) ledgers.set(w.ref.id, { id: w.ref.id, name: w.ref.name, asset: 'token', token: bare(pull.target).id });
    });
    this.each('call', (c) => { if (!c.value) return; const v = bare(c.value); if (v.k === 'state' && table(v) && isCaller(v.keys[0]) && isCaller(c.target) && !ledgers.has(v.id)) ledgers.set(v.id, { id: v.id, name: v.name, asset: 'coin' }); });
    for (const g of [...ledgers.values()]) if (this.flow.entries.some((e) => e.effects.some((w) => w.t === 'write' && w.ref.id === g.id && w.op === '+=' && !some(w.val.b, (x) => x.k === 'value') && false))) ledgers.delete(g.id);
    // which starting values are moments in time, which are spans
    const clock = (v) => some(v, (x) => x.k === 'block' && x.f === 'timestamp'), times = {}; for (const e of this.flow.entries) for (const c of e.conds) some(c.cond, (x) => { if (x.k === 'bin' && ['<', '>', '<=', '>='].includes(x.op)) for (const [a, b] of [[x.a, x.b], [x.b, x.a]]) if (clock(a)) some(b, (y) => { if (y.k === 'state' && !y.keys.length) for (const d of this.flow.defsOf(y)) if (d.entry?.ctor) some(d.val, (q) => { if (q.k === 'param') times[q.name] = clock(d.val) || !same(b, y) ? 'span' : 'moment'; return false; }); return false; }); return false; });
    const wide = this.flow.entries.some((e) => e.effects.some((x) => (x.t === 'arith' && x.unchecked && !x.step) || x.t === 'narrow'));      // calculates without protection somewhere: then very large numbers are worth more tries
    return { times, wide, ledgers: [...ledgers.values()], roles: [...this.roles.values()].filter((r) => this.isRole(r.ref)).map((r) => ({ id: r.ref.id, name: r.name, var: r.ref.name, kind: r.kind, simple: r.ref.keys.length === 0 && r.ref.fields.length === 0 && this.flow.vars.has(r.ref.id), table: table(r.ref) })), tokenOut: this.flow.entries.filter((e) => e.effects.some((x) => (x.t === 'call' && x.kind !== 'view' && !(x.name === 'transferFrom' && bare(x.args[1] || {}).k === 'this')) || x.t === 'upgrade')).map((e) => e.name), wayOut: this.flow.entries.filter((e) => e.effects.some((x) => (x.t === 'call' && ((x.value && !zero(x.value)) || ['transfer', 'send', 'delegatecall'].includes(x.kind))) || x.t === 'destroy')).map((e) => e.name), pays };
  }
}

/** Looks at all contracts of the visitor. Same place and same rule are reported once. */
export function look(program) {
  const found = [], facts = [], looks = new Map(); const seen = new Set(), list = program.launchable(), inherited = new Set(list.flatMap((c) => program.line(c).slice(1).map((b) => b.id)));
  const rest = program.contracts.filter((c) => program.own.has(c.file) && c.contractKind !== 'interface' && !list.includes(c) && !inherited.has(c.id));
  for (const c of [...list, ...rest]) { const l = new Look(program, c); looks.set(c.name, l); const r = l.run(); for (const f of r.found) { const k = `${f.id}|${f.place.file}|${f.place.line}`; if (!seen.has(k)) { seen.add(k); found.push(f); } } for (const f of r.facts) { const k = `${f.id}|${f.fn}|${f.vars.name}|${f.place?.line}`; if (!seen.has(k)) { seen.add(k); facts.push(f); } } }
  for (const d of program.pragmas) { if (!program.own.has(d.file) || d.literals[0] !== 'solidity') continue; const range = d.literals.slice(1).join(''); if (/[\^>~<|-]|\.x|\*/.test(range)) found.push({ id: 'pragma-open', level: 'note', contract: '', fn: '', place: program.place(d), vars: { range } }); }
  const order = { high: 0, medium: 1, low: 2, note: 3 }; found.sort((a, b) => order[a.level] - order[b.level] || (a.place.file < b.place.file ? -1 : a.place.file > b.place.file ? 1 : a.place.line - b.place.line)); return { found, facts, looks };
}
export { inside };
