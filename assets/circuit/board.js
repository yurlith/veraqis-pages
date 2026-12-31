// A circuit on the table: parts, wires, joints. Knows what hangs together, lays the wires, builds the equations and measures while time runs. No drawing here.
// Text form, one thing per piece:  "bat B1 2,6 v=9; res R1 6,2 v=330; led D1 10,6 r=1 c=red; gnd G 2,10; o J1 6,10; w B1.0 R1.0; w R1.1 D1.0"
import { Sim, Fault } from './core.js';
import { PART, PREFIX, MCUPINS } from './parts.js';
export const turn = ([x, y], r) => [[x, y], [-y, x], [-x, -y], [y, -x]][((r % 4) + 4) % 4];
const val = (s) => (s === '' || Number.isNaN(Number(s)) ? s : Number(s));
export class Board {
  constructor(text = '') { this.parts = []; this.joints = []; this.wires = []; this.by = new Map(); this.t = 0; this.scale = 1; this.log = []; this.read(text); }
  // ---------------------------------------------------------------- text
  read(text) {
    this.parts = []; this.joints = []; this.wires = [];
    for (const line of text.split(/[;\n]/).map((s) => s.trim()).filter(Boolean)) {
      const w = line.split(/\s+/); if (w[0] === 'w') { this.wires.push({ a: w[1], b: w[2] }); continue; } if (w[0] === 'o') { const [x, y] = w[2].split(',').map(Number); this.joints.push({ id: w[1], x, y }); continue; }
      const K = PART[w[0]]; if (!K) continue; const [x, y] = w[2].split(',').map(Number), p = { id: w[1], k: w[0], x, y, r: K.rot || 0, p: { ...K.p } };
      for (const o of w.slice(3)) { const [k, v] = o.split('='); if (k === 'r') p.r = Number(v); else if (k === 'lock' || k === 'hide' || k === 'fix') p[k] = true; else if (k === 'name') p.name = v?.replace(/_/g, ' ') ?? ''; else p.p[k] = val(v); } this.parts.push(p);
    }
    this.index(); this.wires = this.wires.filter((w) => this.place(w.a) && this.place(w.b)); this.change(); return this;
  }
  text() { return [...this.parts.map((p) => { const K = PART[p.k], o = [`${p.k} ${p.id} ${p.x},${p.y}`]; if (p.r !== (K.rot || 0)) o.push(`r=${p.r}`); for (const [k, v] of Object.entries(p.p)) if (v !== undefined && v !== K.p[k] && k !== 'dead' && !(K.hold === k)) o.push(`${k}=${v}`); if (p.lock) o.push('lock'); return o.join(' '); }), ...this.joints.map((j) => `o ${j.id} ${j.x},${j.y}`), ...this.wires.map((w) => `w ${w.a} ${w.b}`)].join('; '); }
  index() { this.by = new Map([...this.parts, ...this.joints].map((p) => [p.id, p])); }
  fresh(k) { const c = PREFIX[k] || 'X'; if (k === 'gnd') { let i = 1; while (this.by.has(`G0${i}`)) i++; return `G0${i}`; } let i = 1; while (this.by.has(c + i)) i++; return c + i; }
  // ---------------------------------------------------------------- places. An end of a wire is "R1.0" (a pin) or "J1" (a joint)
  pin(p, i) { const [x, y] = turn(PART[p.k].pins[i], p.r); return [p.x + x, p.y + y]; }
  place(e) { const [id, i] = String(e).split('.'), p = this.by.get(id); if (!p) return null; if (i === undefined) return p.k ? null : [p.x, p.y]; return p.k && PART[p.k].pins[i] ? this.pin(p, Number(i)) : null; }
  box(p, m = 0) { const [a, b, c, d] = PART[p.k].box, r = PART[p.k].up ? 0 : p.r, [x, y] = turn([a, b], r), [X, Y] = turn([c, d], r); return [p.x + Math.min(x, X) - m, p.y + Math.min(y, Y) - m, p.x + Math.max(x, X) + m, p.y + Math.max(y, Y) + m]; }
  ends() { const o = []; for (const p of this.parts) PART[p.k].pins.forEach((_, i) => o.push({ e: `${p.id}.${i}`, at: this.pin(p, i), p, i })); for (const j of this.joints) o.push({ e: j.id, at: [j.x, j.y], j }); return o; }
  // ---------------------------------------------------------------- changes by hand
  addPart(k, x, y, r = PART[k].rot || 0, p = {}) { const q = { id: this.fresh(k), k, x, y, r, p: { ...PART[k].p, ...p } }; this.parts.push(q); this.index(); this.change(); return q; }
  joint(x, y) { let i = 1; while (this.by.has(`J${i}`)) i++; const j = { id: `J${i}`, x, y }; this.joints.push(j); this.index(); return j; }
  wire(a, b) { if (a === b || this.wires.some((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a))) return null; const w = { a, b }; this.wires.push(w); this.change(); return w; }
  /** Puts a joint into a wire and returns it. */
  split(w, x, y) { const j = this.joint(x, y); this.wires.splice(this.wires.indexOf(w), 1, { a: w.a, b: j.id }, { a: j.id, b: w.b }); this.change(); return j; }
  remove(what) {
    if (this.wires.includes(what)) this.wires.splice(this.wires.indexOf(what), 1); else { const id = what.id; this.parts = this.parts.filter((p) => p !== what); this.joints = this.joints.filter((p) => p !== what); this.wires = this.wires.filter((w) => w.a.split('.')[0] !== id && w.b.split('.')[0] !== id); }
    for (let again = true; again;) { again = false; for (const j of this.joints) { const L = this.wires.filter((w) => w.a === j.id || w.b === j.id); if (L.length > 2) continue; this.wires = this.wires.filter((w) => !L.includes(w)); this.joints = this.joints.filter((x) => x !== j); if (L.length === 2) { const o = (w) => (w.a === j.id ? w.b : w.a); if (o(L[0]) !== o(L[1])) this.wires.push({ a: o(L[0]), b: o(L[1]) }); } again = true; break; } }
    this.index(); this.change();
  }
  change() { this.stale = true; this.net(); this.lay(); }
  // ---------------------------------------------------------------- what hangs together
  net() {
    const up = new Map(), root = (e) => { while (up.has(e)) e = up.get(e); return e; }, join = (a, b) => { a = root(a); b = root(b); if (a !== b) up.set(a, b); }, E = this.ends(), at = new Map(); this.links = [];
    for (const { e, at: [x, y] } of E) { const k = `${x},${y}`; if (at.has(k)) { join(e, at.get(k)); this.links.push([e, at.get(k), null]); } else at.set(k, e); }
    for (const w of this.wires) { join(w.a, w.b); this.links.push([w.a, w.b, w]); }
    const gnd = this.parts.filter((p) => p.k === 'gnd'), src = this.parts.find((p) => ['bat', 'psu', 'gen', 'mcu'].includes(p.k)); let zero = null; if (gnd.length) { for (const g of gnd) join(`${g.id}.0`, `${gnd[0].id}.0`); zero = root(`${gnd[0].id}.0`); } else if (src) zero = root(`${src.id}.1`); else if (E.length) zero = root(E[0].e);
    const name = new Map(); let n = 1; this.node = new Map(); for (const { e } of E) { const r = root(e); if (!name.has(r)) name.set(r, r === zero ? '0' : `n${n++}`); this.node.set(e, name.get(r)); }
    // currents inside a net: every wire is taken as equally long, so the split at a junction is fixed even where wires form a ring
    const nets = new Map(); for (const { e } of E) { const k = this.node.get(e); if (!nets.has(k)) nets.set(k, []); nets.get(k).push(e); } this.groups = [];
    for (const [k, list] of nets) { const L = this.links.filter(([a]) => this.node.get(a) === k); if (!L.length) continue; const id = new Map(list.map((e, i) => [e, i])), N = list.length, A = Array.from({ length: N }, () => new Float64Array(2 * N)); for (let i = 0; i < N; i++) { A[i][N + i] = 1; A[i][i] = 1e-9; } for (const [a, b, w] of L) { const i = id.get(a), j = id.get(b), g = w ? 1 : 1e4; A[i][i] += g; A[j][j] += g; A[i][j] -= g; A[j][i] -= g; }
      for (let c = 0; c < N; c++) { let m = c; for (let i = c + 1; i < N; i++) if (Math.abs(A[i][c]) > Math.abs(A[m][c])) m = i; [A[c], A[m]] = [A[m], A[c]]; const p = A[c][c]; for (let j = c; j < 2 * N; j++) A[c][j] /= p; for (let i = 0; i < N; i++) if (i !== c && A[i][c]) { const f = A[i][c]; for (let j = c; j < 2 * N; j++) A[i][j] -= f * A[c][j]; } }
      this.groups.push({ list, inv: A.map((r) => r.slice(N)), L: L.filter((l) => l[2]).map(([a, b, w]) => [id.get(a), id.get(b), w]) }); }
  }
  linked(a, b) { return this.node.has(a) && this.node.get(a) === this.node.get(b); }
  // ---------------------------------------------------------------- the way of the wires: shortest path on the grid that turns seldom and goes round the parts
  lay(only) {
    const all = this.ends(), xs = all.map((e) => e.at[0]), ys = all.map((e) => e.at[1]); if (!all.length) return; const x0 = Math.min(...xs) - 5, y0 = Math.min(...ys) - 5, W = Math.max(...xs) + 6 - x0, H = Math.max(...ys) + 6 - y0, cost = new Float32Array(W * H).fill(1), used = new Map();
    const at = (x, y) => (y - y0) * W + x - x0; for (const p of this.parts) { const [a, b, c, d] = this.box(p); for (let y = Math.ceil(b); y <= Math.floor(d); y++) for (let x = Math.ceil(a); x <= Math.floor(c); x++) if (x >= x0 && y >= y0 && x < x0 + W && y < y0 + H) cost[at(x, y)] = 60; } const pins = new Map(all.map((e) => [at(...e.at), e])); for (const [i] of pins) cost[i] += 25;
    for (const w of this.wires) { const A = this.place(w.a), B = this.place(w.b); w.pts = this.way(A, B, x0, y0, W, H, cost, used, w); for (let i = 1; i < w.pts.length; i++) { let [x, y] = w.pts[i - 1]; const [X, Y] = w.pts[i], dx = Math.sign(X - x), dy = Math.sign(Y - y); while (x !== X || y !== Y) { const k = `${Math.min(x, x + dx)},${Math.min(y, y + dy)},${dx ? 0 : 1}`; used.set(k, this.node.get(w.a)); x += dx; y += dy; } } }
  }
  way(A, B, x0, y0, W, H, cost, used, w) {
    if (A[0] === B[0] && A[1] === B[1]) return [A, B]; const N = W * H * 4, best = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), D = [[1, 0], [0, 1], [-1, 0], [0, -1]], goal = (B[1] - y0) * W + B[0] - x0, s = (A[1] - y0) * W + A[0] - x0, net = this.node.get(w.a);
    const out = (e) => { const [id, i] = e.split('.'), p = this.by.get(id); if (i === undefined || !p.k) return -1; const [x, y] = turn(PART[p.k].pins[i], p.r), [bx0, by0, bx1, by1] = this.box(p), px = p.x + x, py = p.y + y; if (px <= bx0) return 2; if (px >= bx1) return 0; if (py <= by0) return 3; if (py >= by1) return 1; return -1; }, oa = out(w.a), ob = out(w.b);
    const heap = [], push = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k) { const u = (k - 1) >> 1; if (heap[u][0] <= heap[k][0]) break; [heap[u], heap[k]] = [heap[k], heap[u]]; k = u; } }, pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[k][0] <= heap[c][0]) break; [heap[k], heap[c]] = [heap[c], heap[k]]; k = c; } } return t; };
    const est = (i) => Math.abs((i % W) + x0 - B[0]) + Math.abs(Math.floor(i / W) + y0 - B[1]); for (let d = 0; d < 4; d++) { best[s * 4 + d] = oa >= 0 && d !== oa ? (d === (oa + 2) % 4 ? 12 : 3) : 0; push(best[s * 4 + d] + est(s), s * 4 + d); }
    let end = -1; while (heap.length) { const [, q] = pop(), i = q >> 2, d = q & 3, g = best[q]; if (i === goal) { end = q; break; } const x = i % W, y = Math.floor(i / W); for (let e = 0; e < 4; e++) { if (e === (d + 2) % 4) continue; const X = x + D[e][0], Y = y + D[e][1]; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X, u = used.get(`${Math.min(x, X) + x0},${Math.min(y, Y) + y0},${D[e][0] ? 0 : 1}`); let c = g + (e === d || i === s ? 0 : 2.5) + (j === goal ? 1 : cost[j]) + (u === undefined ? 0 : u === net ? 1.5 : 30); if (j === goal && ob >= 0 && e !== (ob + 2) % 4) c += e === ob ? 12 : 3; if (c < best[j * 4 + e]) { best[j * 4 + e] = c; from[j * 4 + e] = q; push(c + est(j), j * 4 + e); } } }
    if (end < 0) return [A, [B[0], A[1]], B]; const P = []; for (let q = end; q >= 0; q = from[q]) { const i = q >> 2; P.push([(i % W) + x0, Math.floor(i / W) + y0]); } P.reverse(); return P.filter((p, i) => !i || i === P.length - 1 || !((P[i - 1][0] === p[0] && P[i + 1][0] === p[0]) || (P[i - 1][1] === p[1] && P[i + 1][1] === p[1])));
  }
  // ---------------------------------------------------------------- equations
  devices() {
    const out = []; this.owner = new Map();
    for (const p of this.parts) for (const d of PART[p.k].net(p.p)) { const id = d.id ? `${p.id}:${d.id}` : p.id, n = d.n.map((x) => (typeof x === 'number' ? this.node.get(`${p.id}.${x}`) : x === '0' ? '0' : `${p.id}/${x}`)), e = { ...d, id, n }; if (d.sense) e.sense = `${p.id}:${d.sense}`; if (d.with) e.with = d.with.map(([o, k]) => [`${p.id}:${o}`, k]); if (e.ic === undefined) delete e.ic; if (e.k !== 'V' && n.length === 2 && n[0] === n[1]) { this.owner.set(id, { p, pins: d.n, none: true }); continue; } out.push(e); this.owner.set(id, { p, pins: d.n }); }
    return out;
  }
  /** Builds the system anew. keep: charges, fluxes, temperatures and switches stay as they were. */
  build(keep = true) {
    const old = this.sim, D = this.devices(); this.fault = null; this.stale = false; this.stat = new Map();
    if (!D.length) { this.sim = null; return this; }
    try { const s = new Sim(D, { lte: 1e-3, gmin: 1e-11 }); if (keep && old) { s.t = old.t; for (const d of s.dev) { const o = old.by.get(d.id); if (!o || o.k !== d.k) continue; if (d.s !== undefined && d.k !== 'A') s.q[d.s] = old.q[o.s] * (d.K.scale(d) / o.K.scale(o)); if (d.T === undefined && o.T !== undefined) d.T = o.T; if (d.sense || d.k === 'N' || d.k === 'J' || d.k === 'T') { d.on = o.on; d.ck = o.ck; d.m = o.m; } if (d.k === 'P') { d.g = o.g; d.u = o.u; } } for (const [n, i] of s.at) if (i >= 0) { const v = old.volts(n); if (v !== undefined) s.x[i] = v; } } this.sim = s; } catch (e) { this.sim = null; this.fault = e; }
    return this;
  }
  /** A value was turned while time runs: only the devices of this part are renewed. */
  tune(p) { if (!this.sim || this.stale) { this.build(); return; } const D = PART[p.k].net(p.p); for (const d of D) { const q = this.sim.by.get(d.id ? `${p.id}:${d.id}` : p.id); if (!q) { this.build(); return; } for (const k of Object.keys(d)) if (!['k', 'id', 'n', 'sense', 'with', 'ic'].includes(k)) { if (k === 'on' && (q.sense || ['N', 'J', 'T'].includes(q.k))) continue; if (k === 'v' && (q.k === 'C' || q.k === 'L')) { this.sim.q[q.s] *= d.v / q.v; if (q.k === 'L' && q.mut) { this.build(); return; } } q[k] = d[k]; } if (d.w === undefined && q.w) delete q.w; } if (PART[p.k].net(p.p).length !== D.length) this.build(); this.sim.touch(); this.sim.scale = this.sim.dyn.map((d) => Math.max(1e-30, d.K.scale(d))); }
  // ---------------------------------------------------------------- reading
  v(e) { return this.sim ? this.sim.volts(this.node.get(e)) ?? 0 : 0; }
  /** Current into the pins of a part. */
  pins(p) { const n = PART[p.k].pins.length, o = new Float64Array(n); if (!this.sim) return o; for (const d of PART[p.k].net(p.p)) { const id = d.id ? `${p.id}:${d.id}` : p.id, q = this.sim.by.get(id); if (!q) continue; const a = this.sim.amps(q); d.n.forEach((x, j) => { if (typeof x === 'number') o[x] += a[j]; }); } return o; }
  amps(p) { return this.pins(p)[PART[p.k].pins.length === 5 && p.k === 'opa' ? 2 : 0]; }
  power(p) { const i = this.pins(p); let s = 0; i.forEach((a, j) => { s += a * this.v(`${p.id}.${j}`); }); return s; }
  /** Current along every drawn wire, from its end a to its end b. */
  flows() { if (!this.sim) return; const into = new Map(); for (const p of this.parts) this.pins(p).forEach((i, j) => into.set(`${p.id}.${j}`, -i)); for (const g of this.groups) { const u = g.inv.map((r) => { let s = 0; g.list.forEach((e, k) => { const i = into.get(e); if (i) s += r[k] * i; }); return s; }); for (const [a, b, w] of g.L) w.i = u[a] - u[b]; } }
  /** Lets time pass and measures every part: mean, effective value, extremes over the last window. */
  run(T, budget = 9, h) {
    if (this.stale) this.build(); const s = this.sim; if (!s) return false; const t0 = s.t; let ok; try { ok = s.advance(T, h || T / 6, (q) => this.seen?.(q), budget); } catch (e) { this.fault = e; this.sim = null; this.stale = true; return false; } this.t = s.t; this.last = s.t - t0; return ok;
  }
  /** Means over windows of simulated time, one after the other: an inrush is forgotten as soon as its window has passed. dt: simulated seconds since the last call; win: length of a window; quick: for the light of an LED. */
  measure(dt, win, quick = win / 6) {
    if (!this.sim || !(dt > 0)) return; const c = 1 - Math.exp(-dt / quick), W = win / 2;
    for (const p of this.parts) {
      const i = this.amps(p), u = PART[p.k].pins.length > 1 ? this.v(`${p.id}.0`) - this.v(`${p.id}.1`) : this.v(`${p.id}.0`), w = this.power(p); let m = this.stat.get(p.id); if (!m) this.stat.set(p.id, m = { i, u, w, ii: i * i, uu: u * u, fi: i, s: [0, 0, 0, 0, 0, 0], full: 0 });
      const s = m.s; s[0] += dt; s[1] += i * dt; s[2] += u * dt; s[3] += w * dt; s[4] += i * i * dt; s[5] += u * u * dt; m.fi += c * (i - m.fi); m.ni = i; m.nu = u; m.nw = w;
      const end = s[0] >= W * 0.999; if (end || !m.full) { m.i = s[1] / s[0]; m.u = s[2] / s[0]; m.w = s[3] / s[0]; m.ii = s[4] / s[0]; m.uu = s[5] / s[0]; } if (end) { m.full++; s.fill(0); }
    }
  }
  mean(p) { const m = this.stat?.get(p.id); return m ? { i: m.i, u: m.u, p: m.w, irms: Math.sqrt(m.ii), urms: Math.sqrt(m.uu), fi: m.fi, i1: m.ni, u1: m.nu, p1: m.nw, full: m.full } : { i: 0, u: 0, p: 0, irms: 0, urms: 0, fi: 0, i1: 0, u1: 0, p1: 0, full: 0 }; }
  /** Things that go wrong by themselves: fuses and LEDs that burn, parts that get too hot. real: seconds on the wall. Returns ids that have just died. */
  wear(real) {
    const died = []; for (const p of this.parts) { const K = PART[p.k], m = this.mean(p); if (p.p.dead) continue; const lim = p.k === 'fuse' ? p.p.v : p.k === 'led' ? 0.03 : p.k === 'lamp' ? 1.35 * p.p.un : 0; if (!lim || !m.full) continue; const x = (p.k === 'lamp' ? m.urms : m.irms) / lim; p.heat = Math.max(0, (p.heat || 0) + (x > 1.05 ? (x * x - 1) * real * (p.k === 'fuse' ? 1.5 : 1) : -real)); if (p.heat > 1.2) { p.p.dead = 1; p.heat = 0; died.push(p.id); this.stale = true; } if (K.max === undefined) continue; } return died;
  }
  heal() { for (const p of this.parts) { delete p.p.dead; p.heat = 0; } this.stale = true; }
  // ---------------------------------------------------------------- what a careful friend would say. Returns [code, part or node, numbers]
  advice() {
    const o = []; if (!this.parts.length) return [['empty']]; const src = this.parts.filter((p) => ['bat', 'psu', 'gen', 'mcu'].includes(p.k)); if (this.fault) return [['fault', this.fault.code, this.fault.info]]; for (const p of this.parts) if (p.p.dead) o.push(['dead', p]); if (!src.length && !this.parts.some((p) => p.p.ic)) return [...o, ['nosource']];
    for (const p of src) { const m = this.mean(p); if (m.full < 2) continue; if (p.k !== 'gen' && Math.abs(m.i) > (p.k === 'bat' ? 3 : p.k === 'mcu' ? 0.5 : 5)) o.push(['short', p, Math.abs(m.i)]); if (p.k === 'gen' && m.irms > 5) o.push(['short', p, m.irms]); }
    for (const p of this.parts) { const K = PART[p.k], m = this.mean(p); if (p.p.dead || m.full < 2) continue; if (K.maxi && m.irms > K.maxi) o.push(['amps', p, m.irms, K.maxi]); else if (p.k === 'dio' && m.irms > 1) o.push(['amps', p, m.irms, 1]); const w = ['npn', 'pnp'].includes(p.k) ? 0.6 : K.max; if (w && Math.abs(m.p) > w) o.push(['watts', p, Math.abs(m.p), w]); if (p.k === 'ecap' && m.u < -0.5) o.push(['polar', p]); }
    const n = new Map(); for (const [e, k] of this.node) if (!this.by.get(e.split('.')[0]).x === undefined) n.set(k, 0); for (const p of this.parts) { if (['gnd', 'mcu', 'opa', 't555', 'dff', 'relay', 'pot', 'spdt'].includes(p.k)) continue; PART[p.k].pins.forEach((_, i) => { const e = `${p.id}.${i}`; if (!this.links.some(([a, b]) => a === e || b === e)) o.push(['loose', p, i]); }); }
    return o;
  }
  // ---------------------------------------------------------------- goals of a task, as short sentences: "on D1", "I R1 0.01", "U C1 > 2", "link B1.0 R1.0", "has npn", "f D1 2"
  check(goal) {
    const w = goal.trim().split(/\s+/), p = this.by.get(w[1]), near = (a, b, t = 0.05) => Math.abs(a - b) <= Math.max(1e-9, Math.abs(b) * t), cmp = (x, r) => (r[0] === '>' ? x > Number(r[1]) : r[0] === '<' ? x < Number(r[1]) : near(x, Number(r[0]), r[1] ? Number(r[1]) : 0.05)), m = p?.k ? this.mean(p) : null, r = w.slice(2);
    switch (w[0]) {
      case 'on': return !!m && !p.p.dead && (p.k === 'led' ? m.i > 0.0015 : p.k === 'lamp' ? m.irms * m.urms > 0.25 * p.p.pn : p.k === 'mot' ? Math.abs(m.i) > 0.01 && Math.abs(m.u) > 0.5 : p.k === 'relay' ? !!this.sim?.by.get(`${p.id}:o`)?.on : m.irms > 1e-3); case 'off': return !!m && !this.check(`on ${w[1]}`);
      case 'I': return cmp(Math.abs(m.i), r); case 'U': return cmp(Math.abs(m.u), r); case 'P': return cmp(Math.abs(m.p), r); case 'Irms': return cmp(m.irms, r); case 'Urms': return cmp(m.urms, r); case 'V': return cmp(this.stat ? this.level(w[1]) : 0, r);
      case 'set': return cmp(Number(p.p[w[2]]), w.slice(3)); case 'is': return String(p.p[w[2]]) === w[3]; case 'link': return this.linked(w[1], w[2]); case 'apart': return !this.linked(w[1], w[2]); case 'has': return this.parts.filter((q) => q.k === w[1]).length >= Number(w[2] || 1); case 'none': return !this.parts.some((q) => q.k === w[1]);
      case 'alive': return !this.parts.some((q) => q.p.dead); case 'safe': return !this.advice().some((a) => ['short', 'amps', 'watts', 'dead', 'polar', 'fault'].includes(a[0])); case 'dead': return !!p.p.dead; case 'f': return cmp(this.freq?.(w[1]) ?? 0, r); case 'pp': return cmp(this.swing?.(w[1]) ?? 0, r); case 'log': return (this.printed || '').includes(w.slice(1).join(' ')); case 'did': return !!this.did?.has(w.slice(1).join(' '));
      default: throw new Error(`unknown goal ${goal}`);
    }
  }
  level(e) { return this.v(e); }
}
export { Fault, MCUPINS };
