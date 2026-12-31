// VERAQIS circuit engine: modified nodal analysis with Newton iterations. No DOM, no dependencies; runs in a page, a worker or Node.
// Units are SI. A device: { k: kind, id, n: [node names], ...values }. '0' is the reference node.
// Every state (a charge, a flux, a speed) obeys  d(state)/dt = rate.  Time is integrated with TR-BDF2: second order, damps the ringing of switches,
// and the difference between its two halves tells the error of every step. Same device equations as SPICE level 1, checked against ngspice in check.mjs.
export const VT = 8.617333262e-5 * 300.15;                               // thermal voltage at 27 °C, the temperature SPICE takes when nobody says otherwise
const GAM = 2 - Math.SQRT2, C1 = 1 / (GAM * (2 - GAM)), C2 = (1 - GAM) ** 2 / (GAM * (2 - GAM)), KG = (-3 * GAM * GAM + 4 * GAM - 2) / (12 * (2 - GAM));
const EXPMAX = 80, lexp = (x) => (x > EXPMAX ? Math.exp(EXPMAX) * (1 + x - EXPMAX) : Math.exp(x));
export class Fault extends Error { constructor(code, info) { super(code); this.code = code; this.info = info; } }

// ------------------------------------------------------------------ what a source gives at the time t
export function wave(d, t) {
  const w = d.w; if (!w) return d.v ?? 0;
  switch (w.k) {
    case 'sin': { const s = t - (w.td || 0), ph = (w.ph || 0) * Math.PI / 180; return s < 0 ? (w.o || 0) + w.a * Math.sin(ph) : (w.o || 0) + w.a * Math.sin(2 * Math.PI * w.f * s + ph) * (w.th ? Math.exp(-s * w.th) : 1); }
    case 'pulse': { let s = t - (w.td || 0); if (s < 0) return w.v1; if (w.per) s %= w.per; if (s < w.tr) return w.v1 + (w.v2 - w.v1) * s / w.tr; s -= w.tr; if (s < w.pw) return w.v2; s -= w.pw; if (s < w.tf) return w.v2 + (w.v1 - w.v2) * s / w.tf; return w.v1; }
    case 'tri': { const s = ((t * w.f + (w.ph || 0) / 360) % 1 + 1) % 1; return (w.o || 0) + w.a * (s < 0.25 ? 4 * s : s < 0.75 ? 2 - 4 * s : 4 * s - 4); }
    case 'pwl': { const p = w.p; if (t <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (t < p[i][0]) return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * (t - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); return p[p.length - 1][1]; }
    default: return d.v ?? 0;
  }
}
function corner(d, t) {                                                 // the next moment at which a source bends
  const w = d.w, e = 1e-12 + Math.abs(t) * 1e-12; if (!w) return Infinity;
  if (w.k === 'pulse') { const s = t - (w.td || 0); if (s < -e) return w.td; const per = w.per || Infinity, k = per === Infinity ? 0 : Math.floor((s + e) / per), base = (w.td || 0) + (k ? k * per : 0); for (const x of [w.tr, w.tr + w.pw, w.tr + w.pw + w.tf, per]) if (base + x > t + e) return base + x; return Infinity; }
  if (w.k === 'tri') { const s = t * w.f + (w.ph || 0) / 360, n = [0.25, 0.75, 1.25].map((x) => (Math.floor(s) + x - (w.ph || 0) / 360) / w.f).find((x) => x > t + e); return n ?? Infinity; }
  if (w.k === 'pwl') return w.p.find((p) => p[0] > t + e)?.[0] ?? Infinity;
  if (w.k === 'sin' && w.td > t + e) return w.td; return Infinity;
}
function slope(d, t) {                                                  // on a slope of a source the steps are short enough to see what the circuit makes of it
  const w = d.w; if (w.k === 'pulse') { let s = t - (w.td || 0); if (s < 0) return Infinity; if (w.per) s = (s + w.per * 1e-9) % w.per; return s < w.tr ? w.tr / 12 : s >= w.tr + w.pw * (1 - 1e-9) && s < w.tr + w.pw + w.tf ? w.tf / 12 : Infinity; }
  if (w.k === 'pwl') { const i = w.p.findIndex((p) => p[0] > t * (1 + 1e-9)); return i > 0 && w.p[i][1] !== w.p[i - 1][1] ? (w.p[i][0] - w.p[i - 1][0]) / 60 : Infinity; } return Infinity;
}
const span = (d) => { const w = d.w; return w?.k === 'sin' || w?.k === 'tri' ? 1 / w.f / 40 : w?.k === 'pulse' && w.per ? w.per / 20 : Infinity; };

// ------------------------------------------------------------------ devices. S: the system being filled; d: the device; x: the present guess
// SPICE junction limiting: an exponential may not jump, or Newton gets lost
function pn(v, old, vt, crit) { if (v > crit && Math.abs(v - old) > 2 * vt) { if (old > 0) { const a = 1 + (v - old) / vt; return a > 0 ? old + vt * Math.log(a) : crit; } return vt * Math.log(v / vt); } return v; }
const junction = (S, d, key, v, is, nvt) => { const crit = nvt * Math.log(nvt / (Math.SQRT2 * is)), o = d[key] ?? 0, u = pn(v, o, nvt, crit); if (Math.abs(u - v) > 1e-9) S.limited = true; d[key] = u; return u; };
const V = (x, i) => (i < 0 ? 0 : x[i]), used = (d) => d.used ?? d.on;       // used: the state a switching part had while the last step was solved
export const KIND = {
  R: { stamp(S, d) { S.g(d.p[0], d.p[1], 1 / Math.max(d.v, 1e-6)); }, amps: (S, d, x) => { const i = (V(x, d.p[0]) - V(x, d.p[1])) / Math.max(d.v, 1e-6); return [i, -i]; } },
  C: { states: 1, stamp(S, d) { S.g(d.p[0], d.p[1], S.a * d.v); S.i(d.p[0], d.p[1], -S.H[d.s]); }, state: (S, d, x, q) => { q[d.s] = d.v * (V(x, d.p[0]) - V(x, d.p[1])); }, scale: (d) => d.v, amps: (S, d) => [S.f[d.s], -S.f[d.s]], start: (d) => d.v * (d.ic ?? 0) },
  L: { states: 1, branches: 1, stamp(S, d) { const j = d.b, k = S.plain ? 1 : 1 / (1 + S.a * d.v); S.add(d.p[0], j, 1); S.add(d.p[1], j, -1); S.add(j, d.p[0], k); S.add(j, d.p[1], -k); S.add(j, j, -k * S.a * d.v - (S.a ? 0 : 1e-6)); for (const [o, m] of d.mut || []) S.add(j, o.b, -k * S.a * m); S.rhs(j, -k * S.H[d.s]); }, state: (S, d, x, q) => { let f = d.v * x[d.b]; for (const [o, m] of d.mut || []) f += m * x[o.b]; q[d.s] = f; }, scale: (d) => d.v, amps: (S, d, x) => [x[d.b], -x[d.b]], start: (d) => d.v * (d.ic ?? 0) },
  V: { branches: 1, stamp(S, d) { S.branch(d.p[0], d.p[1], d.b); S.rhs(d.b, S.src * (S.dc ? d.v ?? wave(d, 0) : wave(d, S.t))); if (d.r) S.add(d.b, d.b, -d.r); }, ac: (S, d) => { S.rhs(d.b, d.ac || 0); }, amps: (S, d, x) => [x[d.b], -x[d.b]] },
  I: { stamp(S, d) { S.i(d.p[0], d.p[1], S.src * (S.dc ? d.v ?? wave(d, 0) : wave(d, S.t))); }, ac: (S, d) => { S.i(d.p[0], d.p[1], d.ac || 0); }, amps: (S, d) => { const i = S.dc ? d.v ?? wave(d, 0) : wave(d, S.t); return [i, -i]; } },
  P: { u: (S, d) => (d.w ? wave(d, S.t) : d.u), stamp(S, d) { S.g(d.p[0], d.p[1], d.g); S.i(d.p[1], d.p[0], d.g * this.u(S, d)); }, amps(S, d, x) { const i = d.g * (V(x, d.p[0]) - V(x, d.p[1]) - this.u(S, d)); return [i, -i]; } },   // the pin of a controller: a voltage u behind a conductance g, both set by its program
  E: { branches: 1, stamp(S, d) { S.branch(d.p[0], d.p[1], d.b); S.add(d.b, d.p[2], -d.v); S.add(d.b, d.p[3], d.v); }, amps: (S, d, x) => [x[d.b], -x[d.b], 0, 0] },
  G: { stamp(S, d) { const [a, b, c, e] = d.p; S.add(a, c, d.v); S.add(a, e, -d.v); S.add(b, c, -d.v); S.add(b, e, d.v); }, amps: (S, d, x) => { const i = d.v * (V(x, d.p[2]) - V(x, d.p[3])); return [i, -i, 0, 0]; } },
  F: { stamp(S, d) { S.add(d.p[0], d.of.b, d.v); S.add(d.p[1], d.of.b, -d.v); }, amps: (S, d, x) => { const i = d.v * x[d.of.b]; return [i, -i]; } },
  H: { branches: 1, stamp(S, d) { S.branch(d.p[0], d.p[1], d.b); S.add(d.b, d.of.b, -d.v); }, amps: (S, d, x) => [x[d.b], -x[d.b]] },
  // a contact: on, hand-operated or moved by a voltage (c: threshold vt ± vh) or by the current of another device
  S: { stamp(S, d) { S.g(d.p[0], d.p[1], 1 / (d.on ? d.ron ?? 1e-3 : d.roff ?? 1e9)); }, wants: (S, d, x) => { const u = d.of ? Math.abs(x[d.of.b]) : d.p.length > 2 ? V(x, d.p[2]) - V(x, d.p[3]) : null; if (u === null) return d.on; const was = d.inv ? !d.on : d.on, now = was ? u > d.vt - (d.vh || 0) : u > d.vt + (d.vh || 0); return d.inv ? !now : now; }, amps: (S, d, x) => { const i = (V(x, d.p[0]) - V(x, d.p[1])) / (used(d) ? d.ron ?? 1e-3 : d.roff ?? 1e9); return d.p.length > 2 ? [i, -i, 0, 0] : [i, -i]; } },
  D: {
    nonlinear: true,
    look(S, d, v) { const nvt = (d.nf || 1) * VT, is = d.is; const e = lexp(v / nvt); let i = is * (e - 1), g = is * (v / nvt > EXPMAX ? Math.exp(EXPMAX) : e) / nvt; if (d.bv) { const z = -(v + d.bv) / (d.nz || 1) / VT; if (z > -60) { const e = lexp(z) * (d.ibv || 1e-3); i -= e; g += e / (d.nz || 1) / VT; } } return [i + S.gmin * v, g + S.gmin]; },
    stamp(S, d, x) { let v = V(x, d.p[0]) - V(x, d.p[1]); const nvt = (d.nf || 1) * VT; if (d.bv && v < Math.min(0, -d.bv + 10 * nvt)) { const nz = (d.nz || 1) * VT, w = junction(S, d, 'oz', -(v + d.bv), d.ibv || 1e-3, nz); v = -(w + d.bv); d.o = v; } else { v = junction(S, d, 'o', v, d.is, nvt); d.oz = -(v + (d.bv || 0)); } const [i, g] = this.look(S, d, v); S.g(d.p[0], d.p[1], g); S.i(d.p[0], d.p[1], i - g * v); },
    amps(S, d, x) { const i = this.look(S, d, V(x, d.p[0]) - V(x, d.p[1]))[0]; return [i, -i]; },
  },
  // bipolar transistor: collector, base, emitter; pnp when s = −1. Gummel–Poon without high injection and without resistances
  Q: {
    nonlinear: true,
    look(S, d, be, bc) { const e = lexp(be / VT / (d.nf || 1)), c = lexp(bc / VT / (d.nr || 1)), ib = d.is * (e - 1), ic = d.is * (c - 1), ge = d.is * e / VT / (d.nf || 1) + S.gmin, gc = d.is * c / VT / (d.nr || 1) + S.gmin, k = d.va ? 1 - bc / d.va : 1, br = d.br || 1; const I = ib + S.gmin * be, J = ic + S.gmin * bc; return { c: (I - J) * k - J / br, b: I / d.bf + J / br, cbe: ge * k, cbc: -gc * k - (d.va ? (I - J) / d.va : 0) - gc / br, bbe: ge / d.bf, bbc: gc / br }; },
    stamp(S, d, x) { const s = d.s || 1, [c, b, e] = d.p, is = d.is, be = junction(S, d, 'o1', s * (V(x, b) - V(x, e)), is, VT * (d.nf || 1)), bc = junction(S, d, 'o2', s * (V(x, b) - V(x, c)), is, VT * (d.nr || 1)), q = this.look(S, d, be, bc);
      S.dep(c, e, b, e, q.cbe); S.dep(c, e, b, c, q.cbc); S.dep(b, e, b, e, q.bbe); S.dep(b, e, b, c, q.bbc); S.i(c, e, s * (q.c - q.cbe * be - q.cbc * bc)); S.i(b, e, s * (q.b - q.bbe * be - q.bbc * bc)); },
    amps(S, d, x) { const s = d.s || 1, [c, b, e] = d.p, q = this.look(S, d, s * (V(x, b) - V(x, e)), s * (V(x, b) - V(x, c))); return [s * q.c, s * q.b, -s * (q.c + q.b)]; },
  },
  // field-effect transistor: drain, gate, source; p-channel when s = −1. Shichman–Hodges (level 1)
  M: {
    nonlinear: true,
    look(S, d, gs, ds) { const k = d.kp, o = gs - d.vt, l = 1 + (d.la || 0) * ds; if (o <= 0) return [S.gmin * ds, 0, S.gmin]; if (ds < o) return [k * (o - ds / 2) * ds * l + S.gmin * ds, k * ds * l, k * (o - ds) * l + k * (o - ds / 2) * ds * (d.la || 0) + S.gmin]; return [k / 2 * o * o * l + S.gmin * ds, k * o * l, k / 2 * o * o * (d.la || 0) + S.gmin]; },
    stamp(S, d, x) { const s = d.s || 1; let [D, G, Q] = d.p, ds = s * (V(x, D) - V(x, Q)); if (ds < 0) { [D, Q] = [Q, D]; ds = -ds; } let gs = s * (V(x, G) - V(x, Q)); const lim = (v, key, m) => { const o = d[key] ?? 0; if (Math.abs(v - o) > m) { v = o + Math.sign(v - o) * m; S.limited = true; } d[key] = v; return v; }; gs = lim(gs, 'o1', 3); ds = Math.max(0, lim(ds, 'o2', 6)); const [i, gm, gd] = this.look(S, d, gs, ds); S.dep(D, Q, G, Q, gm); S.g(D, Q, gd); S.i(D, Q, s * (i - gm * gs - gd * ds)); },
    amps(S, d, x) { const s = d.s || 1; let [D, G, Q] = d.p, ds = s * (V(x, D) - V(x, Q)), f = 1; if (ds < 0) { [D, Q] = [Q, D]; ds = -ds; f = -1; } const i = s * f * this.look(S, d, s * (V(x, G) - V(x, Q)), ds)[0]; return [i, 0, -i]; },
  },
  // operational amplifier: in+, in−, out, supply +, supply −. One pole (gbw), a largest slope (sr), an output that cannot pass the supplies (drop)
  A: {
    nonlinear: true, inner: ['p'], states: 1,
    k: (d) => { const C = 1e-9, gm = 2 * Math.PI * (d.gbw ?? 1e6) * C, im = (d.sr ?? 5e5) * C; return { C, gm, im, r: (d.gain ?? 2e5) / gm }; },
    stamp(S, d, x) { const { C, gm, im, r } = this.k(d), [a, b, o, vp, vn, p] = d.p, u = V(x, a) - V(x, b), th = Math.tanh(gm * u / im), i = im * th, g = gm * (1 - th * th);
      S.g(a, b, 1 / (d.rin ?? 2e6)); S.dep(-1, p, a, b, g); S.i(-1, p, i - g * u); S.g(p, -1, 1 / r); S.g(p, -1, S.a * C); S.i(p, -1, -S.H[d.s]);
      const y = V(x, p); for (const [lim, sg] of [[V(x, vp) - (d.dh ?? d.drop ?? 1), 1], [V(x, vn) + (d.dl ?? d.drop ?? 1), -1]]) { const z = sg * (y - lim), G = 0.02; if (z > 0) { S.g(p, sg > 0 ? vp : vn, G); S.i(p, sg > 0 ? vp : vn, sg * G * ((sg > 0 ? d.dh : d.dl) ?? d.drop ?? 1)); d.sat = sg; } else if (d.sat === sg) d.sat = 0; }
      const go = 1 / (d.rout ?? 75); S.add(o, o, go); S.add(o, p, -go); const s = V(x, p) >= V(x, o) ? vp : vn; S.add(s, o, -go); S.add(s, p, go); S.g(vp, vn, 1 / (d.rq ?? 1e4)); },
    state(S, d, x, q) { q[d.s] = this.k(d).C * V(x, d.p[5]); }, scale: () => 1e-9,
    amps(S, d, x) { const [a, b, o, vp, vn, p] = d.p, i = (V(x, o) - V(x, p)) / (d.rout ?? 75), q = (V(x, vp) - V(x, vn)) / (d.rq ?? 1e4), e = (V(x, a) - V(x, b)) / (d.rin ?? 2e6), up = V(x, p) >= V(x, o), hi = Math.max(0, V(x, p) - V(x, vp) + (d.dh ?? d.drop ?? 1)) * 0.02, lo = Math.max(0, V(x, vn) + (d.dl ?? d.drop ?? 1) - V(x, p)) * 0.02; return [e, -e, i, q + (up ? -i : 0) - hi, -q + (up ? 0 : -i) + lo]; },
  },
  // a logic gate with its own hidden supply of vdd volts against the reference; inputs first, output last. Decides at half of the supply
  N: {
    stamp(S, d) { const o = d.p[d.p.length - 1], g = 1 / (d.rout ?? 50); S.g(o, -1, g); S.i(-1, o, g * (d.on ? d.vdd ?? 5 : 0)); for (let i = 0; i < d.p.length - 1; i++) S.g(d.p[i], -1, 1e-8); },
    wants(S, d, x) { const vdd = d.vdd ?? 5, h = 0.1 * vdd, bit = d.p.slice(0, -1).map((p, i) => { d.m ??= []; const v = V(x, p); return (d.m2 ??= [])[i] = v > vdd / 2 + (d.m[i] ? -h : h); }); return logic(d.f, bit); },
    settle(S, d) { if (d.m2) d.m = d.m2.slice(); },
    amps(S, d, x) { const o = d.p.length - 1, r = d.p.map((p, i) => (i === o ? (V(x, p) - (used(d) ? d.vdd ?? 5 : 0)) / (d.rout ?? 50) : V(x, p) * 1e-8)); return r; },
  },
  // D flip-flop: data, clock, output, inverted output. Takes the data over when the clock rises; in the first microsecond the levels only find their places
  J: {
    stamp(S, d) { const g = 1 / (d.rout ?? 50), v = d.vdd ?? 5; for (const [o, u] of [[d.p[2], d.on], [d.p[3], !d.on]]) { S.g(o, -1, g); S.i(-1, o, g * (u ? v : 0)); } S.g(d.p[0], -1, 1e-8); S.g(d.p[1], -1, 1e-8); },
    wants(S, d, x) { const v = d.vdd ?? 5, c = V(x, d.p[1]) > v * (d.ck ? 0.4 : 0.6), rise = c && !d.ck && S.t > 1e-6; d.ck2 = c;  return rise ? V(x, d.p[0]) > v / 2 : d.on; }, watch: (d) => d.ck2 !== !!d.ck,
    settle(S, d) { d.ck = d.ck2; },
    amps(S, d, x) { const v = d.vdd ?? 5, r = d.rout ?? 50; return [V(x, d.p[0]) * 1e-8, V(x, d.p[1]) * 1e-8, (V(x, d.p[2]) - (used(d) ? v : 0)) / r, (V(x, d.p[3]) - (used(d) ? 0 : v)) / r]; },
  },
  // timer 555: ground, trigger, output, reset, control, threshold, discharge, supply (the numbers printed beside the pins, 1 to 8)
  T: {
    stamp(S, d) { const [g, , o, , c, , dis, v] = d.p; S.g(v, c, 1 / 5e3); S.g(c, g, 1 / 1e4); const go = 1 / (d.rout ?? 10); S.g(o, d.on ? v : g, go); S.g(dis, g, d.on ? 1e-9 : 1 / (d.rdis ?? 10)); for (const p of [d.p[1], d.p[3], d.p[5]]) S.g(p, g, 1e-9); },
    wants(S, d, x) { const [g, tr, , rs, c, th] = d.p, G = V(x, g), vc = V(x, c) - G; if (V(x, rs) - G < 0.7) return false; if (V(x, tr) - G < vc / 2) return true; if (V(x, th) - G > vc) return false; return d.on; },
    amps(S, d, x) { const [g, t, o, r, c, h, dis, v] = d.p.map((p) => V(x, p)), a = (v - c) / 5e3, b = (c - g) / 1e4, k = (o - (used(d) ? v : g)) / (d.rout ?? 10), q = (dis - g) * (used(d) ? 1e-9 : 1 / (d.rdis ?? 10)); return [-b - q - (used(d) ? 0 : k), 0, k, 0, b - a, 0, q, a - (used(d) ? k : 0)]; },
  },
  // a lamp: the filament heats up and its resistance grows with the temperature (R ~ T^1.2, light and heat leave with T^4). un, pn: volts and watts printed on it
  B: {
    slow: true, pace(S, d, x) { const { T, R } = this.th(d), u = V(x, d.p[0]) - V(x, d.p[1]), w = Math.abs(u * u / R - d.pn * ((T / 2700) ** 4 - (300 / 2700) ** 4)) / (d.pn * (d.tau ?? 0.05) / 2700 * 4); return Math.max((d.tau ?? 0.05) / 5e3, 0.02 * T / (w + 1e-9)); }, th: (d) => { const T = d.T ?? 300, Rh = d.un * d.un / d.pn; return { T, R: Rh * (T / 2700) ** 1.2 }; },
    stamp(S, d) { S.g(d.p[0], d.p[1], 1 / this.th(d).R); },
    settle(S, d, x, h) { d.Ru = this.th(d).R; const u = V(x, d.p[0]) - V(x, d.p[1]); let n = Math.max(1, Math.min(40, Math.ceil(h / (d.tau ?? 0.05) * 20))); if (!h) n = 0; const cap = d.pn * (d.tau ?? 0.05) / 2700 * 4; for (let i = 0; i < n; i++) { const { T, R } = this.th(d); d.T = Math.max(300, Math.min(3600, T + h / n * (u * u / R - d.pn * ((T / 2700) ** 4 - (300 / 2700) ** 4)) / cap)); } },
    rest(S, d, x) { const u = V(x, d.p[0]) - V(x, d.p[1]); let lo = 300, hi = 3600; for (let i = 0; i < 60; i++) { const T = (lo + hi) / 2, R = d.un * d.un / d.pn * (T / 2700) ** 1.2; if (u * u / R > d.pn * ((T / 2700) ** 4 - (300 / 2700) ** 4)) lo = T; else hi = T; } const T = (lo + hi) / 2, was = d.T ?? 300; d.T = T; d.Ru = undefined; return Math.abs(T - was) > 0.01; },
    amps(S, d, x) { const i = (V(x, d.p[0]) - V(x, d.p[1])) / (d.Ru ?? this.th(d).R); return [i, -i]; },
  },
};
export function logic(f, b) { const n = b.filter(Boolean).length; switch (f) { case 'not': return !b[0]; case 'and': return n === b.length; case 'nand': return n < b.length; case 'or': return n > 0; case 'nor': return n === 0; case 'xor': return n % 2 === 1; case 'xnor': return n % 2 === 0; default: return b[0]; } }

// ------------------------------------------------------------------ the system
export class Sim {
  constructor(devices, { gmin = 1e-12, reltol = 1e-6, lte = 1e-4 } = {}) {
    this.dev = devices.map((d) => ({ ...d })); this.gmin = gmin; this.reltol = reltol; this.lte = lte; this.src = 1; this.t = 0; this.names = []; this.at = new Map([['0', -1]]);
    const node = (n) => { if (!this.at.has(n)) { this.at.set(n, this.names.length); this.names.push(n); } return this.at.get(n); };
    for (const d of this.dev) { const K = KIND[d.k]; if (!K) throw new Fault('UNKNOWN', d.k); d.K = K; d.p = d.n.map(node); for (const x of K.inner || []) d.p.push(node(`${d.id}#${x}`)); }
    this.nn = this.names.length; let n = this.nn, s = 0; const by = this.by = new Map(this.dev.map((d) => [d.id, d]));
    for (const d of this.dev) { if (d.K.branches) d.b = n++; if (d.K.states) d.s = s++; }
    for (const d of this.dev) { if (d.sense) { d.of = by.get(d.sense); if (!d.of || d.of.b === undefined) throw new Fault('SENSE', d.id); } if (d.k === 'L' && d.with) for (const [id, k] of d.with) { const o = by.get(id), m = k * Math.sqrt(d.v * o.v); (d.mut ??= []).push([o, m]); (o.mut ??= []).push([d, m]); } }
    this.n = n; this.A = new Float64Array(n * n); this.B = new Float64Array(n); this.x = new Float64Array(n); this.q = new Float64Array(s); this.f = new Float64Array(s); this.H = new Float64Array(s); this.a = 0; this.nonlinear = this.dev.some((d) => d.K.nonlinear);
    this.perm = new Int32Array(n); this.fresh = true; this.stats = { steps: 0, solves: 0, thrown: 0, events: 0 }; this.touch();
    this.ev = this.dev.filter((d) => d.K.wants); this.dyn = this.dev.filter((d) => d.K.states); this.slow = this.dev.filter((d) => d.K.slow); this.hs = Math.min(...this.dev.map(span)); this.scale = this.dyn.map((d) => Math.max(1e-30, d.K.scale(d)));
    for (const d of this.dyn) this.q[d.s] = d.K.start ? d.K.start(d) : 0; this.soft = 3;
  }
  /** Tell the system that a value has been changed from outside: the stored factorisation is no longer valid and the next steps are careful ones. */
  touch() { this.key = null; this.soft = 3; this.hs = Math.min(...this.dev.map(span)); }
  // ---- filling the equations
  add(i, j, v) { if (i >= 0 && j >= 0) this.A[i * this.n + j] += v; }
  rhs(i, v) { if (i >= 0) this.B[i] += v; }
  g(a, b, g) { this.add(a, a, g); this.add(b, b, g); this.add(a, b, -g); this.add(b, a, -g); }
  i(a, b, i) { this.rhs(a, -i); this.rhs(b, i); }                        // a current that leaves a and enters b through the device
  dep(a, b, c, d, g) { this.add(a, c, g); this.add(a, d, -g); this.add(b, c, -g); this.add(b, d, g); }
  branch(a, b, j) { this.add(a, j, 1); this.add(b, j, -1); this.add(j, a, 1); this.add(j, b, -1); }
  fill(x) { this.A.fill(0); this.B.fill(0); this.limited = false; for (const d of this.dev) d.K.stamp(this, d, x); for (let i = 0; i < this.nn; i++) this.A[i * this.n + i] += this.gshunt || this.gmin; }
  factor() {
    const { A, n, perm } = this; this.stats.solves++;
    for (let k = 0; k < n; k++) {
      let m = Math.abs(A[k * n + k]), r = k; for (let i = k + 1; i < n; i++) { const v = Math.abs(A[i * n + k]); if (v > m) { m = v; r = i; } }
      if (!(m > 1e-15)) throw new Fault('SINGULAR', k < this.nn ? this.names[k] : this.dev.find((d) => d.b === k)?.id);
      perm[k] = r; if (r !== k) for (let j = 0; j < n; j++) { const t = A[k * n + j]; A[k * n + j] = A[r * n + j]; A[r * n + j] = t; }
      const p = 1 / A[k * n + k]; for (let i = k + 1; i < n; i++) { const w = A[i * n + k]; if (w !== 0) { const l = w * p; A[i * n + k] = l; for (let j = k + 1; j < n; j++) { const u = A[k * n + j]; if (u !== 0) A[i * n + j] -= l * u; } } }
    }
  }
  back(b) { const { A, n, perm } = this; for (let k = 0; k < n; k++) { const r = perm[k]; if (r !== k) { const t = b[k]; b[k] = b[r]; b[r] = t; } } for (let i = 1; i < n; i++) { let s = b[i]; for (let j = 0; j < i; j++) s -= A[i * n + j] * b[j]; b[i] = s; } for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < n; j++) s -= A[i * n + j] * b[j]; b[i] = s / A[i * n + i]; } return b; }
  /** Newton: guess, straighten the curves around the guess, solve, compare. Returns the solution or null. */
  newton(x0, rounds = 100) {
    let x = Float64Array.from(x0);
    for (let k = 0; k < rounds; k++) {
      this.fill(x); try { this.factor(); } catch (e) { if (e instanceof Fault) { this.trouble = e; return null; } throw e; } const y = this.back(Float64Array.from(this.B)); let ok = !this.limited, top = 0, most = 0;
      for (let i = 0; i < this.nn; i++) top = Math.max(top, Math.abs(y[i])); for (let i = this.nn; i < this.n; i++) most = Math.max(most, Math.abs(y[i]));
      for (let i = 0; i < this.n; i++) { if (!Number.isFinite(y[i])) return null; const d = Math.abs(y[i] - x[i]); if (k > 24 && !ok) { const w = k > 60 ? 0.2 : 0.5; if (i < this.nn) y[i] = x[i] + w * (y[i] - x[i]); } if (d > (k < 8 ? this.reltol : k < 14 ? Math.max(this.reltol, 3e-5) : 1e-3) * Math.max(Math.abs(y[i]), Math.abs(x[i]), 0.1 * (i < this.nn ? top : most)) + (i < this.nn ? 1e-9 : 1e-12)) ok = false; }
      x = y; if (!this.nonlinear || (ok && k)) return x;
    }
    return null;
  }
  /** Direct current: capacitors are gaps, coils are plain wire. */
  op() {
    this.dc = true; this.a = 0; this.H.fill(0); this.trouble = null; let x = null;
    for (let round = 0; round < 60; round++) {
      x = this.newton(round ? this.x : new Float64Array(this.n));
      if (!x) { let y = new Float64Array(this.n), ok = true; for (let g = 1e-2; g > 1e-13; g /= 10) { this.gshunt = g; const z = this.newton(y, 120); if (!z) { ok = false; break; } y = z; } this.gshunt = 0; if (ok) x = this.newton(y, 200); }
      if (!x) { let y = new Float64Array(this.n), ok = true; for (let s = 0.02; s < 1.0001 && ok; s += 0.02) { this.src = Math.min(1, s); const z = this.newton(y, 120); if (z) y = z; else ok = false; } this.src = 1; if (ok) x = this.newton(y, 200); }
      if (!x) { this.dc = false; throw this.trouble || new Fault('NOANSWER'); } this.x = x; let again = false;
      for (const d of this.ev) { const w = !!d.K.wants(this, d, x); if (w !== !!d.on) { d.on = w; again = true; } d.K.settle?.(this, d, x, 0); }
      for (const d of this.slow) if (d.K.rest?.(this, d, x)) again = true; if (!again) break;
    }
    for (const d of this.ev) d.used = !!d.on; for (const d of this.dyn) d.K.state(this, d, x, this.q); this.f.fill(0); this.dc = false; this.fresh = false; this.soft = 1; this.h = 0; return this;
  }
  /** One solve at the time t with the integration rule  rate = a·state − H. */
  stage(a, t, x) { this.a = a; this.t = t; return this.newton(x); }
  /** One step of at most hmax seconds. Returns the length of the step that was accepted. */
  step(hmax) {
    const t0 = this.t, q0 = this.q, f0 = this.f, x0 = this.x, S = this, m = q0.length; let bend = Infinity; let ramp = Infinity; for (const d of this.dev) if (d.w) { bend = Math.min(bend, corner(d, t0) - t0); ramp = Math.min(ramp, slope(d, t0)); }
    for (const d of this.slow) ramp = Math.min(ramp, d.K.pace(this, d, x0));
    let h = Math.min(hmax, this.hs, bend, ramp, this.h || (this.soft ? Math.min(hmax, this.hs, bend, ramp) / 1000 : hmax)); const least = Math.max(1e-15, hmax * 1e-9), gentle = this.soft > 0; let lo = 0, hi = null;
    for (let k = 0; k < 90; k++) {
      let x, q = new Float64Array(m), f = new Float64Array(m), err = 0, good = true;
      if (gentle) { const a = 1 / h; for (let i = 0; i < m; i++) this.H[i] = a * q0[i]; x = this.stage(a, t0 + h, x0); if (x) { for (const d of this.dyn) d.K.state(S, d, x, q); for (let i = 0; i < m; i++) f[i] = a * q[i] - this.H[i]; } }
      else {
        const a = 2 / (GAM * h), qg = new Float64Array(m), fg = new Float64Array(m); for (let i = 0; i < m; i++) this.H[i] = a * q0[i] + f0[i]; const xg = this.stage(a, t0 + GAM * h, x0);
        if (xg) { for (const d of this.dyn) d.K.state(S, d, xg, qg); for (let i = 0; i < m; i++) { fg[i] = a * qg[i] - this.H[i]; this.H[i] = a * (C1 * qg[i] - C2 * q0[i]); } x = this.stage(a, t0 + h, xg); }
        if (x) { for (const d of this.dyn) d.K.state(S, d, x, q); for (let i = 0; i < m; i++) { f[i] = a * q[i] - this.H[i]; const e = Math.abs(2 * KG * h * (f0[i] / GAM - fg[i] / (GAM * (1 - GAM)) + f[i] / (1 - GAM))) / this.scale[i], big = Math.max(Math.abs(q[i]), Math.abs(q0[i])) / this.scale[i]; err = Math.max(err, e / (this.lte * (big + 1e-3))); } }
      }
      if (!x) { this.stats.thrown++; h /= 8; hi = null; if (h < least) { this.t = t0; if (!this.eased) { this.eased = true; this.gshunt = 1e-9; h = Math.min(hmax, this.hs, bend, ramp) / 1e4; continue; } this.gshunt = 0; this.eased = false; throw this.trouble || new Fault('NOANSWER'); } continue; }
      if (this.eased) { this.eased = false; this.gshunt = 0; }
      if (err > 1 && h > least) { this.stats.thrown++; h *= Math.max(0.15, 0.9 * err ** (-1 / 3)); hi = null; continue; }
      let turn = false; const rest = Math.max(1e-8, hmax / 100); for (const d of this.ev) { const w = !!d.K.wants(S, d, x); d.go = (w !== !!d.on || !!d.K.watch?.(d)) && t0 + h >= (d.since ?? -1) + rest; if (d.go) turn = true; }
      if (turn) { const fine = Math.max(least, hmax * 1e-5); hi = h; if (hi - lo > fine) { h = lo + (hi - lo) / 2; continue; } } else if (hi !== null && good) { lo = h; const fine = Math.max(least, hmax * 1e-5); if (hi - lo > fine) { h = lo + (hi - lo) / 2; continue; } h = hi; lo = hi; continue; }
      this.t = t0 + h; this.x = x; this.q = q; this.f = f; this.stats.steps++; if (this.soft) this.soft--;
      for (const d of this.ev) d.used = !!d.on; if (turn) { for (const d of this.ev) d.on2 = d.go ? !!d.K.wants(S, d, x) : !!d.on; for (const d of this.ev) { if (d.on2 !== !!d.on) { this.stats.events++; d.since = this.t; } d.on = d.on2; if (d.go) d.K.settle?.(S, d, x, h); } this.soft = 2; this.h = Math.max(least * 10, hmax * 1e-5); } else { this.h = bend <= h * 1.0000001 ? (this.soft = 2, hmax * 1e-5) : h * (gentle ? 4 : Math.min(4, 0.9 * Math.max(err, 1e-4) ** (-1 / 3))); }
      for (const d of this.slow) d.K.settle(S, d, x, h); return h;
    }
    throw new Fault('STEP');
  }
  /** Lets time pass. seen(sim) is called after every accepted step. */
  advance(T, hmax = T / 4, seen, budget = Infinity) { const end = this.t + T, until = budget === Infinity ? 0 : performance.now() + budget; while (end - this.t > T * 1e-9) { this.step(Math.min(hmax, end - this.t)); seen?.(this); if (until && performance.now() > until) return false; } return true; }
  // ---- reading the result
  volts(n) { const i = this.at.get(n); return i === undefined ? undefined : i < 0 ? 0 : this.x[i]; }
  amps(id) { const d = typeof id === 'string' ? this.by.get(id) : id; return d.K.amps(this, d, this.x); }
  /** Small alternating signals around the resting point: complex potentials for one frequency. */
  ac(freqs, read) {
    const n = this.n, N = 2 * n; this.dc = true; this.plain = true; this.H.fill(0); this.a = 0; this.fill(this.x); const G = this.A.slice(); this.a = 1; this.fill(this.x); const C = this.A.slice(); for (let i = 0; i < C.length; i++) C[i] -= G[i]; this.dc = this.plain = false; this.B.fill(0); for (const d of this.dev) d.K.ac?.(this, d); const b0 = this.B.slice(), out = [];
    const big = new Solver(N); for (const f of freqs) { const w = 2 * Math.PI * f, A = big.A; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const g = G[i * n + j], c = w * C[i * n + j]; A[i * N + j] = g; A[i * N + j + n] = -c; A[(i + n) * N + j] = c; A[(i + n) * N + j + n] = g; } big.factor(); const b = new Float64Array(N); b.set(b0); const x = big.back(b); out.push(read((name) => { const i = this.at.get(name); return i < 0 ? [0, 0] : [x[i], x[i + n]]; }, f, (id) => { const j = this.by.get(id).b; return [x[j], x[j + n]]; })); }
    return out;
  }
}
class Solver { constructor(n) { this.n = this.nn = n; this.A = new Float64Array(n * n); this.perm = new Int32Array(n); this.names = []; this.stats = { solves: 0 }; } }
Solver.prototype.factor = Sim.prototype.factor; Solver.prototype.back = Sim.prototype.back;
export const freqs = (a, b, per = 20) => { const n = Math.round(Math.log10(b / a) * per); return Array.from({ length: n + 1 }, (_, i) => a * (b / a) ** (i / n)); };
