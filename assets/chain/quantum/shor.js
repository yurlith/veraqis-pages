// Shor's algorithm for the discrete logarithm Q = d·P on a toy curve, simulated exactly.
// Registers: counter a and counter b with M = 2^q values each, plus a register that holds the point a·P + b·Q.
// The full state is Σ |a⟩|b⟩|a·P + b·Q⟩ / M. We keep the point of every pair in a table, so the simulation needs M² cells:
// fine for 8-bit keys, hopeless for real ones. The secret d is never used here, only P and Q.
import { inv, same } from './curve.js';

/** One bit more than needed to count to the group order r. */
export const registerBits = (r) => Math.ceil(Math.log2(r)) + 1;

export function fft1(re, im, off, stride, n, cos, sin) { // in-place radix-2, sign e^{+2πi…}, factor 1/√n is applied by the caller
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const a = off + i * stride, b = off + j * stride;
      let t = re[a]; re[a] = re[b]; re[b] = t; t = im[a]; im[a] = im[b]; im[b] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, step = n / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < half; k++) {
      const c = cos[k * step], s = sin[k * step], a = off + (i + k) * stride, b = a + half * stride;
      const xr = re[b] * c - im[b] * s, xi = re[b] * s + im[b] * c;
      re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
    }
  }
}

export class ShorSim {
  constructor(curve, Q, q = registerBits(curve.r)) {
    Object.assign(this, { curve, Q, q, M: 2 ** q });
    const { M } = this, P = curve.G, aP = curve.chain(M, P), bQ = curve.chain(M, Q);
    this.point = new Uint16Array(M * M);     // cell (a, b) → number of the point a·P + b·Q
    this.count = new Uint32Array(curve.r);
    for (let b = 0; b < M; b++) for (let a = 0; a < M; a++) {
      const id = curve.idOf(curve.add(aP[a], bQ[b]));
      this.point[b * M + a] = id; this.count[id]++;
    }
    this.cos = new Float64Array(M / 2); this.sin = new Float64Array(M / 2);
    for (let k = 0; k < M / 2; k++) { this.cos[k] = Math.cos((2 * Math.PI * k) / M); this.sin[k] = Math.sin((2 * Math.PI * k) / M); }
  }
  /** Reading the point register: each pair (a, b) is equally likely, so point X appears with probability count[X] / M². */
  drawPoint(rnd) { return this.point[Math.min(this.M ** 2 - 1, Math.floor(rnd() * this.M ** 2))]; }
  /** State of the two counters after the point register was read as `id`. */
  collapse(id) {
    const { M, point } = this, re = new Float64Array(M * M), im = new Float64Array(M * M), amp = 1 / Math.sqrt(this.count[id]);
    for (let i = 0; i < re.length; i++) if (point[i] === id) re[i] = amp;
    return { re, im };
  }
  /** Quantum Fourier transform on both counters. */
  qft({ re, im }) {
    const { M, cos, sin } = this;
    for (let b = 0; b < M; b++) fft1(re, im, b * M, 1, M, cos, sin);
    for (let a = 0; a < M; a++) fft1(re, im, a, M, M, cos, sin);
    for (let i = 0; i < re.length; i++) { re[i] /= M; im[i] /= M; }
    return { re, im };
  }
  static probs({ re, im }) { const p = new Float64Array(re.length); for (let i = 0; i < p.length; i++) p[i] = re[i] ** 2 + im[i] ** 2; return p; }
  sample(prob, rnd) { // one shot: a pair (u, v)
    let x = rnd(), i = 0;
    for (; i < prob.length - 1; i++) { x -= prob[i]; if (x < 0) break; }
    return { u: i % this.M, v: Math.floor(i / this.M) };
  }
  /** Ordinary arithmetic after the quantum part: u ≈ s·M/r and v ≈ s·d·M/r, so d = t / s modulo r. */
  solve({ u, v }) {
    const { M, curve: { r } } = this, su = (u * r) / M, sv = (v * r) / M, s = Math.round(su) % r, t = Math.round(sv) % r;
    const d = s ? (t * inv(s, r)) % r : null;
    return { u, v, su, sv, s, t, d, ok: d !== null && same(this.curve.mul(d), this.Q) };
  }
  /** n shots for one result of the point register, about half the work of the full picture: transform and read counter a first,
   *  then only the column of counter b that is left. The order in which the counters are read does not change the odds. */
  shots(id, n, rnd) {
    const { M, cos, sin } = this, { re, im } = this.collapse(id), pu = new Float64Array(M), out = [];
    const draw = (p, sum) => { let x = rnd() * sum, i = 0; for (; i < M - 1; i++) { x -= p[i]; if (x < 0) break; } return i; };
    for (let b = 0; b < M; b++) { fft1(re, im, b * M, 1, M, cos, sin); for (let u = 0, i = b * M; u < M; u++, i++) pu[u] += (re[i] ** 2 + im[i] ** 2) / M; }
    for (let k = 0; k < n; k++) {
      const u = draw(pu, 1), cr = new Float64Array(M), ci = new Float64Array(M), pv = new Float64Array(M); let sum = 0;
      for (let b = 0; b < M; b++) { cr[b] = re[b * M + u]; ci[b] = im[b * M + u]; }
      fft1(cr, ci, 0, 1, M, cos, sin);
      for (let v = 0; v < M; v++) sum += pv[v] = cr[v] ** 2 + ci[v] ** 2;
      out.push(this.solve({ u, v: draw(pv, sum) }));
    }
    return out;
  }
  shot(rnd) { const id = this.drawPoint(rnd); return this.solve(this.sample(ShorSim.probs(this.qft(this.collapse(id))), rnd)); }
}

/** Exact chance that one run gives the key (all measurement outcomes together), from the known peak shape:
 *  P(u, v) = 1/r · Σ_s F(u − M·s/r) · F(v − M·s·d/r), with F(x) = (sin πx / (M sin(πx/M)))². */
export function theory(r, M, d) {
  const F = (x) => { const s = Math.sin((Math.PI * x) / M); return Math.abs(s) < 1e-12 ? 1 : (Math.sin(Math.PI * x) / (M * s)) ** 2; };
  const W = Array.from({ length: r }, (_, s) => { const w = new Float64Array(r); for (let u = 0; u < M; u++) w[Math.round((u * r) / M) % r] += F(u - (M * s) / r); return w; });
  let sum = 0;
  for (let s = 0; s < r; s++) { const A = W[s], B = W[(s * d) % r]; for (let k = 1; k < r; k++) sum += A[k] * B[(k * d) % r]; }
  return sum / r;
}
