// VERAQIS contract check: reads the syntax tree of the compiler and follows every function that can be called from outside,
// through its modifiers and through the inner functions it uses, in the order in which things happen. The result is a list of
// effects (reads, writes, calls, events …), each with the conditions that must hold to get there. The rules in rules.js look at
// these lists, not at the text. Values are kept as small formulas: { k: 'bin', op: '==', a: { k: 'sender' }, b: { k: 'state', … } }.
const NONE = { k: '?', parts: [] }, SENDER = { k: 'sender' }, THIS = { k: 'this' };
const lit = (v) => ({ k: 'lit', v }), any = (list) => { const l = [...new Set(list.filter(Boolean))]; return l.length === 1 ? l[0] : l.length ? { k: 'any', parts: l } : NONE; };
const LIMIT = 30000, DEPTH = 14;
const isOz = (f) => /openzeppelin/i.test(f);

/** All formulas directly inside a formula. */
export const inside = (v) => { switch (v.k) { case 'bin': return [v.a, v.b]; case 'not': case 'cast': case 'bal': case 'len': return [v.a]; case 'state': return v.keys; case 'elem': return [v.a, v.i]; case 'ext': return [v.target, ...v.args]; default: return v.parts || []; } };
/** Is there a part with this property? `open(v)` may add more parts to look at. */
export function some(v, test, open) { const seen = new Set(); let left = 4000; const go = (x) => { if (!x || seen.has(x) || left-- < 0) return false; seen.add(x); if (test(x)) return true; for (const p of inside(x)) if (go(p)) return true; if (open) for (const p of open(x) || []) if (go(p)) return true; return false; }; return go(v); }
export const bare = (v) => { while (v.k === 'cast') v = v.a; return v; };
export const same = (a, b) => { a = bare(a); b = bare(b); if (a === b) return true; if (a.k !== b.k) return false; switch (a.k) { case 'lit': return a.v === b.v; case 'sender': case 'origin': case 'value': case 'this': return true; case 'param': return a.id === b.id; case 'block': return a.f === b.f; case 'state': return a.id === b.id && a.keys.length === b.keys.length && a.fields.join() === b.fields.join() && a.keys.every((k, i) => same(k, b.keys[i])); case 'bin': return a.op === b.op && same(a.a, b.a) && same(a.b, b.b); case 'bal': case 'len': return same(a.a, b.a); default: return false; } };

export class Program {
  constructor(output, sources, own) {
    this.sources = sources; this.own = new Set(own); this.nodes = new Map(); this.up = new Map(); this.contracts = []; this.pragmas = []; this.files = []; this.bytes = {}; this.output = output;
    for (const [file, s] of Object.entries(output.sources || {})) { this.files[s.id] = file; if (s.ast) this.#index(s.ast, null, file); }
  }
  #index(n, up, file) {
    if (Array.isArray(n)) { for (const x of n) if (x && typeof x === 'object') this.#index(x, up, file); return; }
    if (n.nodeType) { if (n.id !== undefined) this.nodes.set(n.id, n); this.up.set(n, up); if (n.nodeType === 'ContractDefinition') { n.file = file; this.contracts.push(n); } if (n.nodeType === 'PragmaDirective') { n.file = file; this.pragmas.push(n); } up = n; }
    for (const [k, v] of Object.entries(n)) if (v && typeof v === 'object' && k !== 'typeDescriptions' && k !== 'documentation') this.#index(v, up, file);
  }
  file(n) { const id = Number((n.src || n.nativeSrc || '0:0:0').split(':')[2]); return this.files[id]; }
  mine(n) { return this.own.has(this.file(n)); }
  /** { file, line, column, end } — the compiler counts bytes, people count lines */
  place(n) {
    const [at, len] = (n.src || n.nativeSrc).split(':').map(Number), file = this.file(n); this.bytes[file] ||= new TextEncoder().encode(this.sources[file]?.content || '');
    const b = this.bytes[file]; let line = 1, start = 0; for (let i = 0; i < at; i++) if (b[i] === 10) { line++; start = i + 1; } let end = line; for (let i = at; i < at + len; i++) if (b[i] === 10) end++;
    return { file, line, end, column: at - start + 1 };
  }
  text(n) { const [at, len] = (n.src || n.nativeSrc).split(':').map(Number), file = this.file(n); this.bytes[file] ||= new TextEncoder().encode(this.sources[file]?.content || ''); return new TextDecoder().decode(this.bytes[file].subarray(at, at + len)); }
  parent(n, type) { let p = this.up.get(n); while (p && type && p.nodeType !== type) p = this.up.get(p); return p; }
  line(c) { return c.linearizedBaseContracts.map((id) => this.nodes.get(id)).filter(Boolean); }
  /** Contracts of the visitor that can really be launched. */
  launchable() { return this.contracts.filter((c) => this.own.has(c.file) && c.contractKind === 'contract' && !c.abstract && c.fullyImplemented !== false); }
}
const paramKey = (f) => f.name + '(' + (f.parameters?.parameters || []).map((p) => (p.typeDescriptions?.typeIdentifier || '').replace(/_(storage|memory|calldata)(_ptr)?/g, '')).join() + ')';

export class Flow {
  constructor(program, contract) {
    this.p = program; this.c = contract; this.bases = program.line(contract); this.entries = []; this.defs = new Map(); this.calls = 0; this.forks = 0; this.used = new Set(); this.vars = new Map(); this.cut = false;
    for (const b of this.bases) for (const n of b.nodes) if (n.nodeType === 'VariableDeclaration') this.vars.set(n.id, n);
  }
  define(ref, val, entry, conds, node) { const id = ref.id + (ref.fields.length ? '.' + ref.fields.join('.') : ''); if (!this.defs.has(id)) this.defs.set(id, []); this.defs.get(id).push({ ref, val, entry, conds, node }); }
  defsOf(ref) { return this.defs.get(ref.id + (ref.fields.length ? '.' + ref.fields.join('.') : '')) || []; }

  run() {
    const made = this.#entry({ name: 'constructor', kind: 'constructor' });
    for (const b of [...this.bases].reverse()) for (const n of b.nodes) if (n.nodeType === 'VariableDeclaration' && n.stateVariable && n.value && !n.constant) { const w = this.#walker(made, { ctor: true }), v = w.expr(n.value); this.define({ id: n.id, fields: [], keys: [] }, v, made, null, n); }
    const ctors = [...this.bases].reverse().map((b) => b.nodes.find((n) => n.nodeType === 'FunctionDefinition' && n.kind === 'constructor')).filter(Boolean), given = new Map();
    // values handed to the constructors of the base contracts: Ownable(msg.sender)
    for (const b of this.bases) { const own = b.nodes.find((n) => n.nodeType === 'FunctionDefinition' && n.kind === 'constructor'), w = this.#walker(made, { ctor: true }); if (own && given.has(own.id)) given.get(own.id).forEach((v, i) => { const p = own.parameters.parameters[i]; if (p) w.env.set(p.id, v); }); for (const [name, args] of [...(b.baseContracts || []).filter((x) => x.arguments?.length).map((x) => [x.baseName, x.arguments]), ...(own?.modifiers || []).filter((m) => m.kind === 'baseConstructorSpecifier' && m.arguments?.length).map((m) => [m.modifierName, m.arguments])]) { const base = this.p.nodes.get(name.referencedDeclaration), f = base?.nodes?.find((n) => n.kind === 'constructor'); if (f) given.set(f.id, args.map((x) => w.expr(x))); } }
    for (const f of ctors) { const w = this.#walker(made, { ctor: true }); w.inline(f, given.get(f.id) || f.parameters.parameters.map((q) => ({ k: 'param', id: q.id, name: q.name, ctor: true, type: q.typeDescriptions?.typeString })), { ctor: true }); }
    this.ctor = made; const seen = new Set();
    for (const b of this.bases) for (const f of b.nodes) {
      if (f.nodeType !== 'FunctionDefinition' || !f.implemented || f.kind === 'constructor' || !['public', 'external'].includes(f.visibility)) continue;
      const key = f.kind === 'function' ? paramKey(f) : f.kind; if (seen.has(key)) continue; seen.add(key);
      const e = this.#entry(f), w = this.#walker(e, {}); w.inline(f, f.parameters.parameters.map((q) => ({ k: 'param', id: q.id, name: q.name, type: q.typeDescriptions?.typeString })), { top: true });
      e.returns = w.last; this.entries.push(e);
    }
    return this;
  }
  #entry(f) { return { fn: f, name: f.kind === 'function' ? f.name : f.kind, ctor: f.kind === 'constructor', view: ['view', 'pure'].includes(f.stateMutability), payable: f.stateMutability === 'payable', effects: [], conds: [] }; }
  #walker(entry, opts) { return new Walker(this, entry, opts); }
  resolve(decl, after) {      // which version of a function runs in this contract
    if (decl.nodeType === 'FunctionDefinition' && (decl.kind === 'freeFunction' || !decl.scope)) return decl;
    const home = this.p.nodes.get(decl.scope); if (!home || home.contractKind === 'library' || !this.bases.includes(home)) return decl;
    const key = paramKey(decl), list = after ? this.bases.slice(this.bases.indexOf(after) + 1) : this.bases;
    for (const b of list) for (const f of b.nodes) if (f.nodeType === decl.nodeType && f.name === decl.name && (decl.nodeType === 'ModifierDefinition' ? f.body : f.implemented && paramKey(f) === key)) return f;
    return decl;
  }
}

class Walker {
  constructor(flow, entry, { ctor = false } = {}) { this.sites = []; this.f = flow; this.p = flow.p; this.e = entry; this.env = new Map(); this.conds = null; this.stack = []; this.loops = []; this.unchecked = false; this.steps = 0; this.sender = SENDER; this.ctor = ctor; this.dead = false; this.last = NONE; }
  // ---- notes
  note(t, node, more) { const site = node && this.p.mine(node) ? node : this.sites.at(-1) || null, e = { t, node, site, i: this.e.effects.length, conds: this.conds, loop: this.loops.at(-1) || null, unchecked: this.unchecked, stack: this.stack, entry: this.e, ...more }; this.e.effects.push(e); return e; }
  must(cond, yes, node, how = 'must', fork = 0) { this.conds = { cond, yes, node, how, fork, up: this.conds, at: this.e.effects.length }; this.e.conds.push(this.conds); for (const c of this.#callsIn(cond)) this.f.used.add(c); }
  #callsIn(v) { const out = []; some(v, (x) => { if (x.k === 'ext' || x.k === 'recover') out.push(x.call); return false; }); return out; }

  // ---- functions
  inline(f, args, { top = false, ctor = false } = {}) {
    if (!f?.body || this.stack.length > DEPTH || this.stack.filter((x) => x === f).length > 0) return { k: '?', parts: args };
    const before = this.conds, rets = [], outer = { ret: this.rets, un: this.unchecked, stack: this.stack, dead: this.dead };
    this.rets = rets; this.unchecked = false; this.stack = [...this.stack, f]; f.parameters.parameters.forEach((q, i) => this.env.set(q.id, args[i] || NONE)); const outs = f.returnParameters?.parameters || []; for (const q of outs) this.env.delete(q.id);
    const mods = (f.modifiers || []).filter((m) => m.kind !== 'baseConstructorSpecifier' && this.p.nodes.get(m.modifierName.referencedDeclaration)?.nodeType === 'ModifierDefinition');
    const go = (i) => {
      if (i === mods.length) { const s = this.block(f.body); return s === 'return' ? 'next' : s; }
      const m = this.f.resolve(this.p.nodes.get(mods[i].modifierName.referencedDeclaration)), oz = isOz(this.p.file(m)), values = (mods[i].arguments || []).map((a) => this.expr(a));
      if (oz && m.name === 'nonReentrant') { this.must({ k: 'lock', parts: [] }, true, mods[i], 'lock'); return go(i + 1); }
      if (oz && /^(initializer|reinitializer|onlyInitializing)$/.test(m.name)) { this.must({ k: 'once', name: m.name, parts: [] }, true, mods[i]); this.note('once', mods[i], { name: m.name }); return go(i + 1); }
      if (oz && /^(restricted|onlyAuthorized)$/.test(m.name)) { this.must({ k: '?', parts: [this.sender] }, true, mods[i]); return go(i + 1); }
      m.parameters.parameters.forEach((q, k) => this.env.set(q.id, values[k] || NONE)); const hold = this.place; this.place = () => go(i + 1); const s = this.block(m.body); this.place = hold; return s === 'return' ? 'next' : s;
    };
    const s = go(0); let out;
    if (outs.length) { const named = outs.map((q) => this.env.get(q.id)); if (outs.length === 1) out = any([...rets, ...(s !== 'revert' && outs[0].name && (named[0] || !rets.length) ? [named[0] || this.blank(outs[0])] : [])]); else out = { k: 'tuple', parts: outs.map((q, i) => any([...rets.map((r) => (r.k === 'tuple' ? r.parts[i] : r)), named[i]])) }; } else out = NONE;
    // what every normal end of this function has passed still holds for the caller
    const fresh = []; for (let c = this.conds; c !== before && c; c = c.up) fresh.unshift(c); this.conds = before; for (const c of fresh) { if (c.how === 'path') break; this.conds = { ...c, up: this.conds }; }
    this.rets = outer.ret; this.unchecked = outer.un; this.stack = outer.stack; this.dead = s === 'revert' ? true : outer.dead; if (top) this.last = out; return out;
  }
  enter(node, f, a) { const mine = this.p.mine(node); if (mine) this.sites.push(node); const v = this.inline(f, a); if (mine) this.sites.pop(); return v; }
  blank(q) { return /storage/.test(q.storageLocation || '') ? { k: 'state', id: 'ns:' + q.typeDescriptions.typeIdentifier, name: q.name, keys: [], fields: [] } : lit(0n); }

  // ---- statements: every one says how it ends: next, return, revert, loop
  block(b) { const hold = this.unchecked; if (b.nodeType === 'UncheckedBlock') this.unchecked = true; let s = 'next'; for (const x of b.statements || [b]) { s = this.statement(x); if (s !== 'next') break; } this.unchecked = hold; return s; }
  /** true or false if the condition is already decided here, else null */
  truth(v) {
    v = bare(v); if (v.k === 'lit') return typeof v.v === 'boolean' ? v.v : null; if (v.k === 'not') { const t = this.truth(v.a); return t === null ? null : !t; }
    if (v.k === 'bin' && (v.op === '&&' || v.op === '||')) { const a = this.truth(v.a), b = this.truth(v.b), stop = v.op === '||'; return a === stop || b === stop ? stop : a === null || b === null ? null : !stop; }
    if (v.k === 'bin' && ['==', '!=', '<', '>', '<=', '>='].includes(v.op)) { const a = bare(v.a), b = bare(v.b), eq = v.op === '=='; if (a.k === 'lit' && b.k === 'lit' && typeof a.v === typeof b.v && a.v !== '') { const r = { '==': a.v === b.v, '!=': a.v !== b.v, '<': a.v < b.v, '>': a.v > b.v, '<=': a.v <= b.v, '>=': a.v >= b.v }[v.op]; return r; } if (['==', '!='].includes(v.op)) { if ((a.k === 'sender' && b.k === 'lit' && b.v === 0n) || (b.k === 'sender' && a.k === 'lit' && a.v === 0n)) return !eq; } }
    let left = 60; for (let c = this.conds; c && left--; c = c.up) { let q = bare(c.cond), yes = c.yes; while (q.k === 'not') { q = bare(q.a); yes = !yes; } if (q.k !== 'bin' || v.k !== 'bin' || some(q, (x) => x.k === 'state' || x.k === 'ext' || x.k === 'bal')) continue; if (same(q, v)) return yes; if (['==', '!='].includes(q.op) && ['==', '!='].includes(v.op) && q.op !== v.op && same(q.a, v.a) && same(q.b, v.b)) return !yes; } return null;
  }
  branch(cond, yes, node, fork, run) { if (this.truth(cond) === !yes) return { env: this.env, conds: this.conds, s: 'revert' }; const env = this.env, c = this.conds, dead = this.dead; this.env = new Map(env); this.dead = false; this.must(cond, yes, node, 'path', fork); const s = run(), out = { env: this.env, conds: this.conds, s: this.dead && s === 'next' ? 'revert' : s }; this.env = env; this.conds = c; this.dead = dead; return out; }
  merge(list) { const live = list.filter((x) => x.s === 'next' || x.s === 'loop'); if (!live.length) return; if (live.length === 1) { this.env = live[0].env; return; } const keys = new Set(live.flatMap((x) => [...x.env.keys()])), env = new Map(); for (const k of keys) env.set(k, any(live.map((x) => x.env.get(k)))); this.env = env; }
  statement(n) {
    if (this.steps++ > LIMIT) { this.f.cut = true; return 'next'; } this.dead = false;
    switch (n.nodeType) {
      case 'Block': case 'UncheckedBlock': return this.block(n);
      case 'PlaceholderStatement': return this.place ? this.place() : 'next';
      case 'ExpressionStatement': this.expr(n.expression, true); return this.dead ? 'revert' : 'next';
      case 'VariableDeclarationStatement': { const v = n.initialValue ? this.expr(n.initialValue) : null; if (n.declarations.length === 1) { const d = n.declarations[0]; this.env.set(d.id, v || this.blank(d)); } else n.declarations.forEach((d, i) => d && this.env.set(d.id, v?.k === 'tuple' ? v.parts[i] || NONE : v?.k === 'ext' || v?.k === 'recover' ? { ...v, ret: i } : v || NONE)); return this.dead ? 'revert' : 'next'; }
      case 'Return': { const v = n.expression ? this.expr(n.expression) : null; if (v) this.rets?.push(v); return 'return'; }
      case 'RevertStatement': (n.errorCall?.arguments || []).forEach((a) => this.expr(a)); return 'revert';
      case 'Throw': return 'revert';
      case 'Break': case 'Continue': return 'loop';
      case 'EmitStatement': { const args = n.eventCall.arguments.map((a) => this.expr(a)); this.note('emit', n, { name: n.eventCall.expression.name || n.eventCall.expression.memberName, args }); return 'next'; }
      case 'IfStatement': {
        const c = this.expr(n.condition), fork = ++this.f.forks, a = this.branch(c, true, n, fork, () => this.statement(n.trueBody)), b = this.branch(c, false, n, fork, () => (n.falseBody ? this.statement(n.falseBody) : 'next')); this.dead = false;
        const whole = (x, yes) => { const l = []; for (let q = x.conds; q && q !== this.conds; q = q.up) if (q.how !== 'path' || q.fork === fork) l.unshift(q.yes ? q.cond : { k: 'not', a: q.cond }); return l.reduce((p, q) => (p ? { k: 'bin', op: '&&', a: p, b: q } : q), null); };
        const says = (x) => some(x, (q) => q.k === 'sender' || q.k === 'origin'), either = a.s === 'next' && b.s === 'next' && a.conds !== b.conds ? [whole(a), whole(b)] : null;
        this.merge([a, b]); const stop = (x) => x.s !== 'next';
        if (stop(a) && stop(b)) return a.s === 'revert' && b.s === 'revert' ? 'revert' : a.s === 'revert' ? b.s : b.s === 'revert' ? a.s : a.s === 'return' || b.s === 'return' ? 'return' : 'loop';
        for (const [x, y, yes] of [[a, b, false], [b, a, true]]) if (stop(x)) { this.must(c, yes, n, x.s === 'revert' ? 'must' : 'path', fork); const more = []; for (let q = y.conds; q && q.up !== this.conds.up && q.fork !== fork; q = q.up) more.unshift(q); for (const q of more) this.conds = { ...q, up: this.conds }; }
        if (either && either[0] && either[1] && either.some((x) => x.k === 'bin' && x.op === '&&' && x !== c) && says(either[0]) && says(either[1])) this.must({ k: 'bin', op: '||', a: either[0], b: either[1] }, true, n);      // two ways that both ask who is calling
        return 'next';
      }
      case 'ForStatement': case 'WhileStatement': case 'DoWhileStatement': {
        if (n.initializationExpression) this.statement(n.initializationExpression); const conds = this.conds, start = this.env, info = { node: n, cond: null, up: this.loops.at(-1) || null, first: this.e.effects.length }; this.loops.push(info); let s = 'next';
        for (let pass = 0; pass < 2; pass++) { const c = n.condition && n.nodeType !== 'DoWhileStatement' ? this.expr(n.condition) : null; if (c) { info.cond = c; this.must(c, true, n, 'path', ++this.f.forks); } s = this.statement(n.body); if (n.loopExpression) this.statement(n.loopExpression); if (n.nodeType === 'DoWhileStatement') { const d = this.expr(n.condition); info.cond = d; this.must(d, true, n, 'path', ++this.f.forks); } this.conds = conds; }
        info.last = this.e.effects.length; this.loops.pop(); this.note('loop', n, { cond: info.cond, info }); this.merge([{ s: 'next', env: start }, { s: 'next', env: this.env }]); this.dead = false; return 'next';
      }
      case 'TryStatement': {
        const v = this.expr(n.externalCall); if (v.call) this.f.used.add(v.call); const fork = ++this.f.forks, all = n.clauses.map((q, i) => this.branch({ k: 'ext', call: v.call, target: NONE, args: [], name: 'try' }, i === 0, q, fork + i / 100, () => { (q.parameters?.parameters || []).forEach((d) => this.env.set(d.id, i ? NONE : v)); return this.block(q.block); }));
        this.merge(all); this.dead = false; if (all.every((x) => x.s !== 'next')) return all.every((x) => x.s === 'revert') ? 'revert' : 'return'; return 'next';
      }
      case 'InlineAssembly': return this.assembly(n);
      default: return 'next';
    }
  }

  // ---- expressions
  read(v, node) { if (v.k === 'state') this.note('read', node, { ref: v }); return v; }
  expr(n, alone = false) { const v = this.value(n, alone); return v.k === 'state' && !v.pointer && /^t_(uint|int|bool|address|bytes\d|enum|contract|userDefined|string|bytes_)/.test(n.typeDescriptions?.typeIdentifier || '') && n.nodeType !== 'FunctionCall' ? this.read(v, n) : v; }
  value(n, alone = false) {
    if (this.steps++ > LIMIT) { this.f.cut = true; return NONE; }
    switch (n.nodeType) {
      case 'Literal': { const t = n.kind; if (t === 'bool') return lit(n.value === 'true'); if (t === 'number') { const id = n.typeDescriptions.typeString || '', m = /^(?:int_const|address) ?(-?\d+)$/.exec(id); if (m) return { ...lit(BigInt(m[1])), unit: n.subdenomination }; try { return { ...lit(BigInt(n.value.replace(/_/g, ''))), unit: n.subdenomination }; } catch { return { ...lit(n.value), unit: n.subdenomination }; } } return lit(n.value ?? n.hexValue ?? ''); }
      case 'Identifier': return this.identifier(n);
      case 'TupleExpression': if (n.components.length === 1 && !n.isInlineArray) return this.value(n.components[0]); return { k: 'tuple', parts: n.components.map((c) => (c ? this.expr(c) : NONE)) };
      case 'UnaryOperation': {
        if (n.operator === '!') return { k: 'not', a: this.expr(n.subExpression) };
        if (n.operator === 'delete') { this.assign(n.subExpression, lit(0n), n, 'delete'); return NONE; }
        if (n.operator === '++' || n.operator === '--') { const old = this.expr(n.subExpression), now = { k: 'bin', op: n.operator[0], a: old, b: lit(1n), node: n, unchecked: this.unchecked }; this.note('arith', n, { op: n.operator[0], a: old, b: lit(1n), step: true }); this.assign(n.subExpression, now, n, n.operator); return n.prefix ? now : old; }
        const a = this.expr(n.subExpression); return n.operator === '-' && a.k === 'lit' && typeof a.v === 'bigint' ? lit(-a.v) : { k: 'bin', op: n.operator, a: lit(0n), b: a, node: n };
      }
      case 'BinaryOperation': {
        const a = this.expr(n.leftExpression); let b; if (n.operator === '&&' || n.operator === '||') { b = this.branched(a, n.operator === '&&', n, () => this.expr(n.rightExpression)); } else b = this.expr(n.rightExpression);
        if (n.function) { const f = this.p.nodes.get(n.function); return this.inline(f, [a, b]); }
        const m = /^int_const (-?\d+)$/.exec(n.typeDescriptions.typeString || ''); if (m) return { ...lit(BigInt(m[1])), unit: a.unit || b.unit };
        const v = { k: 'bin', op: n.operator, a, b, node: n, unchecked: this.unchecked, signed: /^t_int/.test(n.typeDescriptions.typeIdentifier || '') }; if (['+', '-', '*', '/', '%', '**', '<<', '&'].includes(n.operator)) this.note('arith', n, { op: n.operator, a, b, v }); return v;
      }
      case 'Assignment': {
        let v = this.expr(n.rightHandSide); const op = n.operator.slice(0, -1); if (op) { const old = this.expr(n.leftHandSide); this.note('arith', n, { op, a: old, b: v, target: n.leftHandSide }); v = { k: 'bin', op, a: old, b: v, node: n, unchecked: this.unchecked }; }
        this.assign(n.leftHandSide, v, n, n.operator); return v;
      }
      case 'Conditional': { const c = this.expr(n.condition), fork = ++this.f.forks; const a = this.branched(c, true, n, () => this.expr(n.trueExpression), fork), b = this.branched(c, false, n, () => this.expr(n.falseExpression), fork); return { k: 'any', parts: [a, b], cond: c }; }
      case 'IndexAccess': { const a = this.value(n.baseExpression); if (!n.indexExpression) return { k: 'type', parts: [] }; const i = this.expr(n.indexExpression); if (a.k === 'state') return { ...a, keys: [...a.keys, i], fields: [...a.fields, '[]'] }; return { k: 'elem', a, i }; }
      case 'IndexRangeAccess': { const a = this.value(n.baseExpression); n.startExpression && this.expr(n.startExpression); n.endExpression && this.expr(n.endExpression); return a; }
      case 'MemberAccess': return this.member(n);
      case 'FunctionCallOptions': return this.value(n.expression);
      case 'FunctionCall': return this.call(n, alone);
      default: return NONE;
    }
  }
  branched(c, yes, n, run, fork = ++this.f.forks) { if (this.truth(c) === !yes) return NONE; const conds = this.conds, env = this.env; this.env = new Map(env); this.must(c, yes, n, 'path', fork); const v = run(); this.conds = conds; const now = this.env; this.env = env; this.merge([{ s: 'next', env }, { s: 'next', env: now }]); return v; }
  identifier(n) {
    const d = this.p.nodes.get(n.referencedDeclaration);
    if (!d) { if (n.name === 'this') return THIS; if (n.name === 'now') return { k: 'block', f: 'timestamp' }; if (n.name === 'super') return { k: 'super', parts: [] }; return { k: 'magic', name: n.name, parts: [] }; }
    if (d.nodeType === 'VariableDeclaration') {
      if (d.constant && d.value) return this.constant(d);
      if (d.stateVariable) return { k: 'state', id: d.id, name: d.name, keys: [], fields: [], fixed: d.mutability === 'immutable' };
      let v = this.env.get(d.id); if (!v) { v = this.blank(d); this.env.set(d.id, v); } return v;
    }
    if (/^(Function|Modifier)Definition$/.test(d.nodeType)) return { k: 'fn', d, parts: [] }; return { k: 'type', d, parts: [] };
  }
  constant(d) { if (this.f.constants?.has(d.id)) return this.f.constants.get(d.id); this.f.constants ||= new Map(); this.f.constants.set(d.id, NONE); const w = new Walker(this.f, { effects: [], conds: [] }), v = w.expr(d.value); const c = v.k === 'lit' ? { ...v, name: d.name } : { k: 'state', id: d.id, name: d.name, keys: [], fields: [], fixed: true, constant: true }; if (v.k !== 'lit') this.f.define({ id: d.id, fields: [], keys: [] }, v, null, null, d); this.f.constants.set(d.id, c); return c; }
  member(n) {
    const t = n.expression.typeDescriptions?.typeIdentifier || '', m = n.memberName, d = this.p.nodes.get(n.referencedDeclaration);
    if (t.startsWith('t_magic_message')) { if (m === 'value') this.note('value', n, {}); return m === 'sender' ? this.sender : m === 'value' ? { k: 'value' } : { k: 'msgdata', parts: [] }; }
    if (t.startsWith('t_magic_block')) return { k: 'block', f: m }; if (t.startsWith('t_magic_transaction')) return m === 'origin' ? { k: 'origin' } : { k: 'block', f: 'gasprice' };
    if (t.startsWith('t_magic_meta_type')) return /^(max|min)$/.test(m) ? { k: 'limit', name: m, type: n.typeDescriptions.typeString, parts: [] } : lit(m);
    const a = this.value(n.expression);
    if (d?.nodeType === 'EnumValue') return lit(m);
    if (d?.nodeType === 'VariableDeclaration' && d.constant) return this.constant(d);
    if (d?.nodeType === 'VariableDeclaration' && d.stateVariable && (a.k === 'type')) return { k: 'state', id: d.id, name: d.name, keys: [], fields: [] };
    if (a.k === 'super') return { k: 'fn', d, parts: [], after: this.p.parent(this.stack.at(-1), 'ContractDefinition') };
    if (t.startsWith('t_type') && d) return { k: 'fn', d, parts: [], exact: true };
    if (/^t_address/.test(t) || (/^t_contract/.test(t) && m === 'balance')) { if (m === 'balance') return { k: 'bal', a }; if (m === 'code' || m === 'codehash') return { k: 'code', parts: [a] }; if (d) return { k: 'fn', d, self: a, parts: [a] }; return { k: 'member', name: m, base: a, parts: [a] }; }
    if (m === 'length' && /^t_(array|bytes)/.test(t)) { const v = { k: 'len', a }; if (a.k === 'state') this.note('read', n, { ref: a }); return v; }
    if (d?.nodeType === 'FunctionDefinition') { const type = n.typeDescriptions?.typeIdentifier || ''; if (/^t_function_external/.test(type)) return { k: 'member', name: m, d, base: a, parts: [a] }; return { k: 'fn', d, self: /(bound|attached)_to/.test(type) ? a : undefined, parts: [a] }; }
    if (/^t_contract/.test(t)) return { k: 'member', name: m, d, base: a, parts: [a] };
    if (m === 'selector') return lit('selector'); if (m === 'push' || m === 'pop') return { k: 'member', name: m, base: a, parts: [a] };
    if (a.k === 'state') return { ...a, fields: [...a.fields, m] };
    if (a.k === 'struct') return a.byName?.[m] || any(a.parts);
    if (a.k === 'any') { const l = a.parts.map((x) => (x.k === 'state' ? { ...x, fields: [...x.fields, m] } : x.k === 'struct' ? x.byName?.[m] || any(x.parts) : x)); return any(l); }
    if (a.k === 'param') return { ...a, id: `${a.id}.${m}`, name: m }; return { k: 'elem', a, i: lit(m) };
  }
  assign(target, v, node, op) {
    if (target.nodeType === 'TupleExpression') { target.components.forEach((c, i) => c && this.assign(c, v.k === 'tuple' ? v.parts[i] || NONE : v.k === 'ext' ? { ...v, ret: i } : v, node, op)); return; }
    if (target.nodeType === 'Identifier') { const d = this.p.nodes.get(target.referencedDeclaration); if (d && !d.stateVariable) { if (d.storageLocation === 'storage' || !/storage/.test(d.typeDescriptions?.typeString || '')) this.env.set(d.id, v); return; } }
    const ref = this.value(target);
    if (ref.k === 'state' || (ref.k === 'any' && ref.parts.some((x) => x.k === 'state'))) { for (const r of ref.k === 'state' ? [ref] : ref.parts.filter((x) => x.k === 'state')) { this.note('write', node, { ref: r, val: v, op }); this.f.define(r, v, this.e, this.conds, node); } for (const c of this.#callsIn(v)) this.f.used.add(c); return; }
    let base = target; const path = []; while (base.nodeType === 'MemberAccess' || base.nodeType === 'IndexAccess') { path.push(base.memberName); base = base.expression || base.baseExpression; }      // a field of something in memory
    if (base.nodeType === 'Identifier') { const id = base.referencedDeclaration, old = this.env.get(id); if (old?.k === 'struct' && path.length === 1 && path[0]) this.env.set(id, { ...old, byName: { ...old.byName, [path[0]]: v }, parts: [...old.parts, v] }); else this.env.set(id, any([old, v])); }
  }

  // ---- calls
  call(n, alone) {
    let e = n.expression, value = null, gas = null; while (e.nodeType === 'FunctionCallOptions') { e.names.forEach((name, i) => { const v = this.expr(e.options[i]); if (name === 'value') value = v; if (name === 'gas') gas = v; }); e = e.expression; }
    if (n.kind === 'typeConversion') { const a = this.expr(n.arguments[0]), to = n.typeDescriptions.typeString; const from = n.arguments[0].typeDescriptions?.typeString || ''; const w = (s) => Number(/^u?int(\d+)$/.exec(s)?.[1] || 0); if (w(to) && w(from) && w(to) < w(from) && a.k !== 'lit') this.note('narrow', n, { to, from, a }); return { k: 'cast', to, a }; }
    if (n.kind === 'structConstructorCall') { const parts = n.arguments.map((a) => this.expr(a)), d = this.p.nodes.get(e.referencedDeclaration), names = n.names?.length ? n.names : (d?.members || []).map((m) => m.name); return { k: 'struct', parts, byName: Object.fromEntries(names.map((x, i) => [x, parts[i]])) }; }
    const type = (e.typeDescriptions?.typeIdentifier || '').replace(/^t_function_/, ''), is = (s) => type.startsWith(s), args = () => n.arguments.map((a) => this.expr(a));
    if (is('require') || is('assert')) { const c = this.expr(n.arguments[0]); n.arguments.slice(1).forEach((a) => this.expr(a)); if (is('assert')) this.note('assert', n, { cond: c }); this.must(c, true, n); if (c.k === 'lit' && c.v === false) this.dead = true; return NONE; }
    if (is('revert')) { args(); this.dead = true; return NONE; }
    if (is('barecall') || is('baredelegatecall') || is('barestaticcall') || is('barecallcode') || is('transfer') || is('send')) {
      const f = this.value(e), a = args(), kind = is('transfer') ? 'transfer' : is('send') ? 'send' : is('baredelegatecall') || is('barecallcode') ? 'delegatecall' : is('barestaticcall') ? 'staticcall' : 'call', id = ++this.f.calls;
      const sum = kind === 'transfer' || kind === 'send' ? a[0] : value; this.note('call', n, { kind, id, target: f.base || NONE, value: sum, args: a, gas, alone, limited: kind === 'transfer' || kind === 'send' || (gas?.k === 'lit' && gas.v <= 5000n), checked: kind === 'transfer' }); if (kind === 'transfer') this.f.used.add(id); return kind === 'transfer' ? NONE : { k: 'ext', call: id, target: f.base || NONE, args: a, name: kind, ret: 0 };
    }
    if (is('selfdestruct')) { const a = args(); this.note('destroy', n, { to: a[0] }); return NONE; }
    if (is('ecrecover')) { const id = ++this.f.calls, a = args(); this.note('recover', n, { id, raw: true, hash: a[0], sig: a.slice(1) }); return { k: 'recover', call: id, raw: true, parts: a }; }
    if (is('keccak256') || is('sha256') || is('ripemd160')) { const a = args(); return { k: 'hash', parts: a, node: n }; }
    if (is('abiencode') || is('abidecode') || is('bytesconcat') || is('stringconcat')) { const a = args(), v = { k: 'enc', packed: is('abiencodepacked') || /concat/.test(type), parts: a, node: n }; if (v.packed) v.loose = n.arguments.filter((x) => /^t_(string|bytes)_(memory|calldata|storage)|^t_array.*dyn/.test(x.typeDescriptions?.typeIdentifier || '') || /^t_stringliteral/.test('')).length; return v; }
    if (is('blockhash') || is('blobhash')) { const a = args(); return { k: 'block', f: 'blockhash', parts: a }; }
    if (is('arraypush') || is('arraypop')) { const f = this.value(e), a = args(); if (f.base?.k === 'state') { const ref = { ...f.base, keys: [...f.base.keys, NONE], fields: [...f.base.fields, '[]'] }, v = is('arraypop') ? lit(0n) : a[0] || lit(0n); this.note('write', n, { ref, val: v, op: is('arraypush') ? 'push' : 'pop' }); this.f.define(ref, v, this.e, this.conds, n); return ref; } return NONE; }
    if (is('creation')) { const a = args(); this.note('create', n, { args: a, value }); return { k: 'made', parts: a, node: n }; }
    if (is('event') || is('error')) return { k: '?', parts: args() }; if (is('gasleft')) return { k: 'block', f: 'gas' };
    const f = this.value(e);
    if (f.k === 'fn') {
      const a = [...(f.self ? [f.self] : []), ...args()], special = this.special(f.d, a, n, alone, value); if (special) return special;
      if (/^(delegatecall|external)/.test(type) && this.p.nodes.get(f.d.scope)?.contractKind !== 'library' && f.self) return this.outside(n, { base: f.self, d: f.d, name: f.d.name }, a.slice(1), value, gas, alone);
      const target = f.exact ? f.d : this.f.resolve(f.d, f.after); if (!target.body) return { k: '?', parts: a }; return this.enter(n, target, a);
    }
    if (f.k === 'member') { const a = args(); if (f.base.k === 'this' && f.d?.nodeType === 'FunctionDefinition') { const hold = this.sender; this.sender = THIS; const v = this.enter(n, this.f.resolve(f.d), a); this.sender = hold; return v; } return this.outside(n, f, a, value, gas, alone); }
    return { k: '?', parts: args() };
  }
  outside(n, f, args, value, gas, alone) {      // a call to another contract through its interface
    const id = ++this.f.calls, d = f.d, view = ['view', 'pure'].includes(d?.stateMutability) || d?.nodeType === 'VariableDeclaration', outs = d?.returnParameters?.parameters || [], home = d && this.p.nodes.get(d.scope);
    this.note('call', n, { kind: view ? 'view' : 'high', id, target: f.base, name: f.name, d, home, value, args, gas, alone, checked: !outs.length || view, bool: outs.length === 1 && outs[0].typeDescriptions?.typeString === 'bool', outs: outs.length });
    const v = { k: 'ext', call: id, target: f.base, args, name: f.name, d, ret: 0 }; return outs.length > 1 ? { k: 'tuple', parts: outs.map((_, i) => ({ ...v, ret: i })) } : v;
  }
  special(d, a, n, alone, value) {      // well-known helpers of OpenZeppelin, by what they promise instead of by how they are written
    const file = this.p.file(d); if (!isOz(file)) return null; const home = this.p.nodes.get(d.scope)?.name, name = d.name, id = () => ++this.f.calls;
    if (home === 'SafeERC20') { const w = /TransferFrom/i.test(name) ? 'transferFrom' : /Transfer/i.test(name) ? 'transfer' : /approve|allowance/i.test(name) ? 'approve' : null; if (!w) return null; const i = id(); this.f.used.add(i); this.note('call', n, { kind: 'high', id: i, target: a[0], name: w, args: a.slice(1), checked: true, bool: true, oz: true }); return NONE; }
    if (home === 'Address' && /^(sendValue|function)/.test(name)) { const i = id(), kind = /Delegate/.test(name) ? 'delegatecall' : /Static/.test(name) ? 'staticcall' : 'call'; this.f.used.add(i); this.note('call', n, { kind, id: i, target: a[0], value: name === 'sendValue' ? a[1] : /WithValue/.test(name) ? a[2] : null, args: a.slice(1), checked: true, oz: true }); return { k: 'ext', call: i, target: a[0], args: a.slice(1), name: kind, ret: 0 }; }
    if (home === 'ECDSA' && /recover/i.test(name)) { const i = id(); this.note('recover', n, { id: i, raw: false, hash: a[0], sig: a.slice(1), soft: /^try/.test(name) }); const v = { k: 'recover', call: i, raw: false, parts: a }; return /^try/.test(name) ? { k: 'tuple', parts: [v, { k: '?', parts: [v] }, NONE] } : v; }
    if (home === 'SignatureChecker') { const i = id(); this.note('recover', n, { id: i, raw: false, hash: a[1], sig: a.slice(2), signer: a[0] }); return { k: 'sigok', parts: a, signer: a[0] }; }
    if (/^MerkleProof/.test(home) && /^(verify|multiProofVerify)/.test(name)) return { k: 'merkle', parts: a };
    if (/^EIP712/.test(home || '') && name === '_hashTypedDataV4') return { k: 'hash', parts: [a[0], { k: 'block', f: 'chainid' }, THIS], typed: true, node: n };
    if (/^EIP712/.test(home || '') && name === '_domainSeparatorV4') return { k: 'hash', parts: [{ k: 'block', f: 'chainid' }, THIS], node: n };
    if (home === 'Math' && name === 'mulDiv') return { k: 'bin', op: '/', a: { k: 'bin', op: '*', a: a[0], b: a[1], node: n }, b: a[2], node: n, full: true };
    if (home === 'SafeCast') return { k: 'cast', to: 'checked', a: a[0] };
    if (home === 'ReentrancyGuard' || home === 'ReentrancyGuardTransient') return null;
    if (/^Initializable/.test(home) && name === '_disableInitializers') { this.note('sealed', n, {}); return NONE; }
    if (/^ERC1967Utils$/.test(home) && /^upgrade/.test(name)) { this.note('upgrade', n, { to: a[0] }); return NONE; }
    if (/^(Strings|Panic|Errors|StorageSlot|Arrays|Checkpoints|Bytes)$/.test(home)) return { k: '?', parts: a };
    return null;
  }

  // ---- assembly
  assembly(n) {
    const ext = new Map((n.externalReferences || []).map((r) => [r.src, r])), vars = new Map(), out = (y) => ext.get(y.src) || ext.get(y.nativeSrc); let left = 3000;
    const place = { node: n };
    const ev = (y) => {
      if (left-- < 0) return NONE;
      if (y.nodeType === 'YulLiteral') { try { return lit(BigInt(y.value)); } catch { return lit(y.value); } }
      if (y.nodeType === 'YulIdentifier') { const r = out(y); if (r) { const d = this.p.nodes.get(r.declaration); if (!d) return NONE; if (d.constant && d.value) return this.constant(d); if (d.stateVariable) return { k: 'slot', of: d.id, name: d.name, parts: [] }; const v = this.env.get(d.id) || this.blank(d); return r.suffix === 'slot' ? { k: 'slot', of: v.id, state: v, parts: [] } : v; } return vars.get(y.name) || NONE; }
      if (y.nodeType !== 'YulFunctionCall') return NONE; const f = y.functionName.name, a = y.arguments.map(ev), id = () => ++this.f.calls;
      switch (f) {
        case 'caller': return this.sender; case 'origin': return { k: 'origin' }; case 'callvalue': return { k: 'value' }; case 'address': return THIS; case 'selfbalance': return { k: 'bal', a: THIS }; case 'balance': return { k: 'bal', a: a[0] };
        case 'timestamp': case 'number': case 'chainid': case 'prevrandao': case 'difficulty': case 'coinbase': case 'gaslimit': case 'blockhash': return { k: 'block', f };
        case 'calldataload': case 'calldatasize': return { k: 'msgdata', parts: a };
        case 'eq': return { k: 'bin', op: '==', a: a[0], b: a[1] }; case 'lt': case 'slt': return { k: 'bin', op: '<', a: a[0], b: a[1] }; case 'gt': case 'sgt': return { k: 'bin', op: '>', a: a[0], b: a[1] }; case 'iszero': return { k: 'not', a: a[0] };
        case 'and': return { k: 'bin', op: '&', a: a[0], b: a[1] }; case 'or': return { k: 'bin', op: '|', a: a[0], b: a[1] }; case 'add': case 'sub': case 'mul': case 'div': case 'mod': return { k: 'bin', op: { add: '+', sub: '-', mul: '*', div: '/', mod: '%' }[f], a: a[0], b: a[1] };
        case 'keccak256': return { k: 'hash', parts: a, node: n };
        case 'sload': case 'tload': { const v = a[0]?.k === 'slot' ? (a[0].state || { k: 'state', id: a[0].of, name: a[0].name, keys: [], fields: [] }) : { k: 'state', id: 'slot:' + slotName(a[0]), name: 'slot', keys: [], fields: [] }; this.note('read', n, { ref: v }); return v; }
        case 'sstore': case 'tstore': { const r = a[0]?.k === 'slot' ? (a[0].state || { k: 'state', id: a[0].of, name: a[0].name, keys: [], fields: [] }) : { k: 'state', id: 'slot:' + slotName(a[0]), name: 'slot', keys: [], fields: [] }; this.note('write', n, { ref: r, val: a[1] || NONE, op: '=', asm: true }); this.f.define(r, a[1] || NONE, this.e, this.conds, n); return NONE; }
        case 'call': case 'callcode': { const i = id(); this.note('call', n, { kind: f === 'call' ? 'call' : 'delegatecall', id: i, target: a[1], value: a[2]?.k === 'lit' && a[2].v === 0n ? null : a[2], args: [], asm: true }); return { k: 'ext', call: i, target: a[1], args: [], name: 'call', ret: 0 }; }
        case 'delegatecall': case 'staticcall': { const i = id(); this.note('call', n, { kind: f, id: i, target: a[1], value: null, args: [], asm: true }); return { k: 'ext', call: i, target: a[1], args: [], name: f, ret: 0 }; }
        case 'create': case 'create2': this.note('create', n, { args: a, value: a[0] }); return { k: 'made', parts: [] }; case 'selfdestruct': this.note('destroy', n, { to: a[0] }); return NONE;
        default: return { k: '?', parts: a };
      }
    };
    const set = (y, v) => { const r = out(y); if (r) { const d = this.p.nodes.get(r.declaration); if (d && !d.stateVariable) { if (r.suffix === 'slot') this.env.set(d.id, v.k === 'state' ? v : { k: 'state', id: d.typeDescriptions ? 'ns:' + d.typeDescriptions.typeIdentifier : 'ns', name: d.name, keys: [], fields: [] }); else this.env.set(d.id, any([v])); } } else vars.set(y.name, v); };
    const run = (list) => { for (const y of list || []) { const s = step(y); if (s !== 'next') return s; } return 'next'; };
    const step = (y) => {
      if (left-- < 0) return 'next';
      switch (y.nodeType) {
        case 'YulBlock': return run(y.statements);
        case 'YulVariableDeclaration': { const v = y.value ? ev(y.value) : lit(0n); y.variables.forEach((x) => vars.set(x.name, v)); return 'next'; }
        case 'YulAssignment': { const v = ev(y.value); y.variableNames.forEach((x) => set(x, v)); return 'next'; }
        case 'YulExpressionStatement': { const f = y.expression.functionName?.name; if (f === 'revert' || f === 'invalid') return 'revert'; ev(y.expression); return f === 'return' || f === 'stop' ? 'return' : 'next'; }
        case 'YulIf': { const c = ev(y.condition), b = this.branch(c, true, n, ++this.f.forks, () => step(y.body)); if (b.s === 'revert') this.must(c, false, n); return 'next'; }
        case 'YulSwitch': { const c = ev(y.expression); for (const q of y.cases) { const yes = q.value !== 'default' && q.value?.value !== '0' && q.value?.value !== '0x00'; const b = this.branch(c, yes, n, ++this.f.forks, () => step(q.body)); if (b.s === 'revert') this.must(c, !yes, n); } return 'next'; }
        case 'YulForLoop': step(y.pre); ev(y.condition); step(y.body); step(y.post); return 'next';
        default: return 'next';
      }
    };
    this.f.assembly ||= []; if (this.p.mine(n)) this.f.assembly.push(place); return step(n.AST);
  }
}
const slotName = (v) => (v?.k === 'lit' ? String(v.v) : v?.k === 'state' ? String(v.id) : '?');
/** The conditions that hold at an effect, newest first. */
export function* holds(conds) { for (let c = conds; c; c = c.up) yield c; }
/** Can both happen in one run? No, if they stand in the two halves of the same if. */
export function together(a, b) { const forks = new Map(); for (const c of holds(a.conds)) if (c.fork) forks.set(c.fork, c.yes); for (const c of holds(b.conds)) if (c.fork && forks.has(c.fork) && forks.get(c.fork) !== c.yes) return false; return true; }
export { isOz, lit, paramKey };
