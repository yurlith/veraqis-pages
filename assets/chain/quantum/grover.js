// Grover search on N boxes, simulated with the exact state vector (all amplitudes are real numbers).
export const start = (N) => new Float64Array(N).fill(1 / Math.sqrt(N));
export function step(v, target) {
  v[target] = -v[target];                              // the check flips the sign of the right box
  let m = 0; for (const x of v) m += x; m /= v.length;
  for (let i = 0; i < v.length; i++) v[i] = 2 * m - v[i]; // every amplitude is mirrored at the average
  return v;
}
export const best = (N) => Math.max(1, Math.round(Math.PI / (4 * Math.asin(1 / Math.sqrt(N))) - 0.5));
export const chance = (N, k) => Math.sin((2 * k + 1) * Math.asin(1 / Math.sqrt(N))) ** 2; // closed form, used as a cross-check
export const classicAverage = (N) => (N + 1) / 2;
/** Speed-up from m machines that share the search: ordinary search m times, Grover only √m times (Zalka 1999). */
export const parallel = (m) => ({ ordinary: m, grover: Math.sqrt(m) });
// Babbush et al. 2026, section III.D
export const MINING = { quantum: 0.25, asic: 110 };
