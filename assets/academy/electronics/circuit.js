// One circuit on the bench. A short text says what stands where; every reading comes from solve() of the Electronics Engine.
//   "B bat 0,0-0,2 4.5; S sw 0,0-1,0 0; L lamp 1,0-2,0 15 p=1; w 2,0-2,2-0,2"
// id, kind, from-to (points of a grid), value, options. bat and psu: the first end is plus. The current of a part counts from its first end to its second.
// Simplified on purpose: lamps keep their resistance, diodes open at a fixed voltage, thermal times of fuses are nominal.
import { solve, fieldAt } from './engine.js';
export const VF = { led: 2, dio: 0.7 }, EARTH = 20e-6;                               // volts of an open diode; horizontal part of the Earth's field, tesla
export const RODS = { copper: 0.001, iron: 0.005, graphite: 10, wood: null, plastic: null, glass: null };
export const RHO = { cu: 0.0172, al: 0.0265, fe: 0.098, nc: 1.1 };                    // ohm·mm²/m at 20 °C: copper, aluminium, iron, nichrome
const WIRE = 1e-4, LEAK = 1e9, METER = 1e7, near = (a, b) => Math.abs(a - b) <= Math.max(1e-6, Math.abs(b) * 0.016);
const value = (kind, v) => (v === undefined ? { sw: 0, fuse: 1, wire: 1, rod: 'copper' }[kind] ?? 0 : /^-?[\d.]+(e-?\d+)?$/.test(v) ? Number(v) : v);

export function part(words) {                                                          // "res 100 vals=50|100" → { kind, v, ... }
  const [kind, ...rest] = words.trim().split(/\s+/), o = { kind }; let got = false;
  for (const w of rest) { const m = /^(\w+)=(.*)$/.exec(w); if (m) o[m[1]] = m[2].includes('|') ? m[2].split('|').map((x) => value(kind, x)) : value(kind, m[2]); else if (/^(turn|flip|fix|dead|cut|hide|lock)$/.test(w)) o[w] = true; else { o.v = value(kind, w); got = true; } }
  if (!got) o.v = value(kind); if (o.vals && !Array.isArray(o.vals)) o.vals = [o.vals]; return o;
}
export function parse(text) {
  const parts = [], wires = [];
  for (const line of text.split(';').map((s) => s.trim()).filter(Boolean)) {
    const [id, a, b, ...rest] = line.split(/\s+/);
    if (id === 'w') { const p = a.split('-').map((s) => s.split(',').map(Number)); for (let i = 1; i < p.length; i++) { let [x, y] = p[i - 1]; const [X, Y] = p[i]; while (x !== X || y !== Y) { const n = [x + Math.sign(X - x), y + (x === X ? Math.sign(Y - y) : 0)]; wires.push([`${x},${y}`, `${n[0]},${n[1]}`]); [x, y] = n; } } continue; }
    const [from, to = from] = b.split('-'); parts.push({ id, from, to, ...part([a, ...rest].join(' ')) });
  }
  return { parts, wires };
}
export class Circuit {
  constructor(text) { const { parts, wires } = parse(text); this.parts = parts; this.wires = wires; this.by = new Map(parts.map((p) => [p.id, p])); this.mem = new Map(); this.on = new Map(); this.t = 0; this.E = {}; this.Q = {}; this.heat = {}; this.probe = null; this.log = []; this.plan(); this.solve(); }
  /** Which points hang together, and along which paths the current is drawn. */
  plan() {
    const at = new Map(), add = (p, e) => { if (!at.has(p)) at.set(p, []); at.get(p).push(e); };
    this.wires.forEach(([a, b], i) => { add(a, { w: i, to: b }); add(b, { w: i, to: a }); });
    for (const p of this.parts) if (p.kind !== 'comp') { add(p.from, { t: p, end: 0 }); add(p.to, { t: p, end: 1 }); }
    const used = new Set(), chains = [], knot = (p) => at.get(p).length !== 2, up = new Map(), root = (p) => { while (up.has(p)) p = up.get(p); return p; };
    const walk = (p, e, start) => { const c = { pts: [p], a: start, b: null }; let cur = p, out = e; for (;;) { if (out.t) { c.b = { t: out.t, end: out.end }; break; } used.add(out.w); cur = out.to; c.pts.push(cur); if (knot(cur)) { c.b = { p: cur }; break; } out = at.get(cur).find((x) => x !== out && x.w !== out.w); if (!out) { c.b = { p: cur }; break; } } chains.push(c); };
    const done = new Set();
    for (const p of this.parts) if (p.kind !== 'comp') for (const end of [0, 1]) { const key = `${p.id}${end}`; if (done.has(key)) continue; done.add(key); const g = end ? p.to : p.from; if (knot(g)) { chains.push({ pts: [g], a: { t: p, end }, b: { p: g } }); continue; } const next = at.get(g).find((x) => !(x.t === p && x.end === end)); walk(g, next, { t: p, end }); const z = chains.at(-1).b; if (z.t) done.add(`${z.t.id}${z.end}`); }
    for (const [p, L] of at) if (knot(p)) for (const e of L) if (e.w !== undefined && !used.has(e.w)) walk(p, e, { p });
    for (const c of chains) { const own = !c.a.t && !c.b.t; c.own = own; const last = own ? c.pts.length - 1 : c.pts.length; for (let i = 1; i < last; i++) { const x = root(c.pts[i]), y = root(c.pts[0]); if (x !== y) up.set(x, y); } }
    this.at = at; this.chains = chains; this.root = root; const s = this.parts.find((p) => p.kind === 'bat' || p.kind === 'psu'); this.ref = root(s ? s.to : at.keys().next().value ?? '0,0');
  }
  node(p) { const r = this.root(p); return r === this.ref ? '0' : r; }
  /** Resistance of a part that is nothing but a resistance; null: no way through. */
  ohms(p) {
    if (p.dead || p.cut) return null;                                                  // dead: burnt out, everybody can see it; cut: broken inside, nobody can
    switch (p.kind) {
      case 'res': case 'lamp': case 'mot': case 'heat': case 'pot': case 'coil': return Math.max(1e-3, p.v);
      case 'nic': return Math.max(1e-3, (RHO[p.m || 'nc'] * p.l) / p.s);                // a stretched wire: material m, length l in metres, cross-section s in mm²
      case 'sw': case 'wire': return p.v ? 1e-3 : null;
      case 'fuse': return 1e-3; case 'am': return 1e-3; case 'vm': return METER;
      case 'rod': return RODS[p.v]; default: return null;
    }
  }
  elements(ohm) {
    const E = [], nodes = new Set();
    for (const p of this.parts) {
      if (p.kind === 'comp') continue; const a = this.node(p.from), b = this.node(p.to); nodes.add(a); nodes.add(b); const q = p.fill || p, id = p.id;
      if (q.kind === 'bat' || q.kind === 'psu') { if (ohm) continue; if (!q.v) { E.push([id, 'R', a, b, 1e-3]); continue; } E.push([id, 'V', a, `${id}#`, q.flip ? -q.v : q.v], [`${id}~`, 'R', `${id}#`, b, q.r || 1e-3]); }
      else if (q.kind === 'led' || q.kind === 'dio') { if (q.dead) continue; const [x, y] = q.flip ? [b, a] : [a, b]; if (this.on.get(id)) E.push([id, 'V', x, `${id}#`, VF[q.kind]], [`${id}~`, 'R', `${id}#`, y, 0.2]); }
      else if (q.kind === 'cap') { if (!ohm) E.push([id, 'C', a, b, q.v * 1e-6]); }
      else { const r = this.ohms(q); if (r != null) E.push([id, 'R', a, b, r]); }
    }
    this.chains.forEach((c, i) => { if (c.own) { const a = this.node(c.pts[0]), b = this.node(c.pts.at(-1)); nodes.add(a); nodes.add(b); if (a !== b) E.push([`w${i}`, 'R', a, b, WIRE * (c.pts.length - 1)]); } });
    if (this.probe && !ohm) { const [a, b] = this.probe.map((p) => this.node(p)); if (a !== b) E.push(['probe', 'R', a, b, METER]); }
    for (const n of nodes) if (n !== '0') E.push([`leak ${n}`, 'R', n, '0', LEAK]);
    return E;
  }
  solve(dt) {
    const timed = this.parts.some((p) => (p.fill || p).kind === 'cap'), diodes = this.parts.filter((p) => ['led', 'dio'].includes((p.fill || p).kind)); let s = null;
    for (let k = 0; k < 14; k++) {
      const E = this.elements(); if (!E.length) { s = null; break; }
      try { s = solve(E, timed ? { dt: dt || 1e-9, state: this.mem } : undefined); } catch (e) { s = null; this.fault = e; break; }
      let change = false; for (const p of diodes) { const q = p.fill || p, on = !!this.on.get(p.id), i = on ? s.branches.get(p.id)?.i : 0, u = s.potential.get(this.node(p.from)) - s.potential.get(this.node(p.to)), f = (q.flip ? -1 : 1) * u; if (on ? i < -1e-9 : f > VF[q.kind] + 1e-6) { this.on.set(p.id, !on); change = true; if (k < 9) break; } } if (!change) break;
    }
    this.s = s; if (timed && dt && s) this.mem = s.state; return this;
  }
  /** Lets time pass: charge, energy, capacitors, fuses, things that burn out. Returns true when something has changed by itself. */
  pass(dt) {
    this.solve(dt); this.t += dt; let news = false;
    for (const p of this.parts) { const q = p.fill || p, i = Math.abs(this.i(p.id)); this.Q[p.id] = (this.Q[p.id] || 0) + i * dt; this.E[p.id] = (this.E[p.id] || 0) + this.p(p.id) * dt; const max = q.kind === 'fuse' ? q.v : q.kind === 'led' ? q.max ?? 0.05 : q.max; if (!max || q.dead) continue; const x = (i / max) ** 2; if (x > 1.0001) { this.heat[p.id] = (this.heat[p.id] || 0) + (x - 1) * dt / 0.5; if (this.heat[p.id] > 1) { q.dead = true; news = true; } } else this.heat[p.id] = 0; }
    if (news) this.solve(); return news;
  }
  /** True while time changes something. */
  get alive() { return this.parts.some((p) => { const q = p.fill || p; return q.kind === 'cap' ? Math.abs(this.i(p.id)) > 1e-7 : !q.dead && (q.kind === 'fuse' || q.kind === 'led' || q.max) && Math.abs(this.i(p.id)) > (q.kind === 'led' ? q.max ?? 0.05 : q.max || q.v); }); }
  get(id) { const p = this.by.get(id); return p?.fill || p; }
  i(id) { const p = this.by.get(id), q = p.fill || p, b = this.s?.branches.get(id); if (!b) return 0; const d = (q.kind === 'led' || q.kind === 'dio') && q.flip ? -b.i : b.i; return Math.abs(d) < 2e-8 ? 0 : d; }
  pot(point) { return this.s?.potential.get(this.node(point)) ?? 0; }
  v(a, b) { const d = this.pot(a) - this.pot(b); return Math.abs(d) < 5e-4 ? 0 : d; }
  u(id) { const p = this.by.get(id); return this.v(p.from, p.to); }
  p(id) { return Math.abs((this.pot(this.by.get(id).from) - this.pot(this.by.get(id).to)) * this.i(id)); }
  light(id) { const q = this.get(id); return q.dead ? 0 : q.kind === 'led' ? Math.min(1.2, Math.max(0, this.i(id) * (q.flip ? -1 : 1)) / 0.02) ** 0.6 : (() => { const x = this.p(id) / (q.p || 1); return x < 0.03 ? 0 : Math.min(1.35, x ** 0.7); })(); }
  /** Current of a drawn path, counted from its first point to its last. */
  flow(k) { const c = this.chains[k]; if (c.own) return this.s?.branches.get(`w${k}`)?.i || 0; if (c.a.t) return (c.a.end ? 1 : -1) * this.i(c.a.t.id); return (c.b.end ? -1 : 1) * this.i(c.b.t.id); }
  get short() { return this.parts.some((p) => ['bat', 'psu'].includes((p.fill || p).kind) && Math.abs(this.i(p.id)) > 60); }
  /** The ohmmeter: sends its own small current. 'live': there is voltage on the part, null: no way through. */
  resistance(a, b) { if (Math.abs(this.v(a, b)) > 0.02) return 'live'; const x = this.node(a), y = this.node(b); if (x === y) return 0; try { const s = solve([...this.elements(true), ['test', 'I', y, x, 1e-3]]), r = (s.potential.get(x) - s.potential.get(y)) / 1e-3; return r > 5e7 ? null : r; } catch { return null; } }
  /** Angle of a compass needle under a straight wire (or in front of a coil), degrees. */
  compass(id) { const q = this.by.get(id), i = q.of ? this.i(q.of) : 0, n = q.n || 0, B = i ? (n ? fieldAt('loop', q.d || 0.03, [i * n]) : fieldAt('wire', q.d || 0.01, [i])) : 0; return Math.atan(B / EARTH) * 180 / Math.PI; }
  // ---------------------------------------------------------------- goals, written as short sentences: "on L", "I L 0.3", "U R2 > 2", "V 1.5", "has G res 100"
  check(goal) {
    const w = goal.trim().split(/\s+/), id = w[1], q = id && this.by.has(id) ? this.get(id) : null, cmp = (x, r) => (r[0] === '>' ? x > Number(r[1]) : r[0] === '<' ? x < Number(r[1]) : near(x, Number(r[0])));
    switch (w[0]) {
      case 'on': return q.kind === 'mot' || q.kind === 'heat' ? Math.abs(this.i(id)) > 0.02 : this.light(id) > 0.2; case 'off': return !this.check(`on ${id}`);
      case 'closed': return !!q.v; case 'open': return !q.v; case 'blown': return !!q.dead; case 'whole': return !q.dead; case 'short': return this.short; case 'safe': return !this.short; case 'flip': return !!q.flip;
      case 'I': return cmp(Math.abs(this.i(id)), w.slice(2)); case 'U': return cmp(Math.abs(this.u(id)), w.slice(2)); case 'P': return cmp(this.p(id), w.slice(2)); case 'E': return cmp(this.E[id] || 0, w.slice(2)); case 'Q': return cmp(this.Q[id] || 0, w.slice(2));
      case 'R': return q.kind === 'nic' ? cmp(this.ohms(q), w.slice(2)) : cmp(q.v, w.slice(2)); case 'is': return String(q[w[2]]) === w[3];
      case 'V': return !!this.probe && cmp(this.v(...this.probe), w.slice(1)); case 'O': { const r = this.probe && this.resistance(...this.probe); return typeof r === 'number' && cmp(r, w.slice(1)); }
      case 'has': return this.by.get(id).fill?.kind === w[2] && (w[3] === undefined || String(this.by.get(id).fill.v) === w[3]); case 'empty': return !this.by.get(id).fill;
      case 'lit': return this.parts.filter((p) => ['lamp', 'led'].includes((p.fill || p).kind) && this.light(p.id) > 0.2).length === Number(id);
      case 't': return cmp(this.t, w.slice(1)); case 'log': return this.log.length >= Number(id); case 'turn': return cmp(Math.abs(this.compass(id)), w.slice(2)); case 'ang': return cmp(this.compass(id), w.slice(2));
      default: throw new Error(`unknown goal ${goal}`);
    }
  }
}
