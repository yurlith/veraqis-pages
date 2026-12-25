// Grover's search with the complete state vector: one number for each of the N = 2ⁿ candidates, and every one of them is worked out in
// every step. Real numbers are enough here, because no step of the algorithm makes a complex one.
export const qubits = (candidates) => Math.max(1, Math.ceil(Math.log2(candidates)));
/** The best number of steps when m of N candidates fit: about π/4 · √(N/m). */
export const best = (N, m = 1) => Math.max(0, Math.round(Math.PI / (4 * Math.asin(Math.sqrt(m / N))) - 0.5));
/** The formula from the textbook, for the tests: the chance of finding a fitting candidate after k steps. */
export const chance = (N, k, m = 1) => Math.sin((2 * k + 1) * Math.asin(Math.sqrt(m / N))) ** 2;

export class Search {
  /** marked: the candidates for which the check said "fits". Places beyond the end of the file never fit, so they are never in the list. */
  constructor(n, marked) { this.n = n; this.N = 2 ** n; this.marked = marked; this.v = new Float64Array(this.N).fill(1 / Math.sqrt(this.N)); this.sum = this.v[0] * this.N; this.k = 0; }
  step() {
    const { v, marked, N } = this; let s = this.sum;
    for (const i of marked) { s -= 2 * v[i]; v[i] = -v[i]; }                                       // 1. the check turns the sign of the candidate that fits
    const twice = (2 * s) / N; let next = 0;
    for (let i = 0; i < N; i++) { const x = twice - v[i]; v[i] = x; next += x; }                    // 2. every number is mirrored at the average of all
    this.sum = next; this.k++;
  }
  run(steps) { for (let i = 0; i < steps; i++) this.step(); return this; }
  probability(i) { return this.v[i] * this.v[i]; }
  get success() { let p = 0; for (const i of this.marked) p += this.v[i] * this.v[i]; return p; }
  /** A measurement: one candidate, drawn with its probability. r is a random number from 0 to 1. */
  measure(r) { const { v, N } = this; let c = 0; for (let i = 0; i < N; i++) { c += v[i] * v[i]; if (r < c) return i; } return N - 1; }
}

/** The state as a picture: at most 2¹⁴ cells, each shows the likeliest of its candidates. 0 = ruled out, 60 = as at the start, 255 = certain. */
export function cells(search, most = 14) {
  const { v, n, N } = search, c = Math.min(n, most), out = new Uint8Array(2 ** c), each = N / out.length; let top = 0, at = 0;
  for (let i = 0, a = 0; i < out.length; i++) {
    let m = 0; for (let j = 0; j < each; j++, a++) { const p = v[a] * v[a]; if (p > m) m = p; }
    if (m > top) { top = m; at = i; }
    const r = m * N; out[i] = r <= 1 ? Math.round(60 * r) : Math.min(255, Math.round(60 + (195 * Math.log2(r)) / n));
  }
  return { levels: out, each, top, at };
}
