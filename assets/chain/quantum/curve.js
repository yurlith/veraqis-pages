// Toy elliptic curves y² = x³ + 7 over a small prime field: Bitcoin's equation on a grid small enough to draw.
// The fields are chosen so that the number of points is prime; then every point except "zero" generates the whole group.
// Nothing here is meant for real sizes: all points are listed one by one.

export const CURVES = [
  { id: 'c3', p: 13, r: 7, bits: 3 },
  { id: 'c5', p: 43, r: 31, bits: 5 },
  { id: 'c7', p: 67, r: 79, bits: 7 },
  { id: 'c8', p: 211, r: 199, bits: 8 },
];

export const mod = (a, m) => ((a % m) + m) % m;
export function inv(a, m) { // extended Euclid
  let [r0, r1, s0, s1] = [mod(a, m), m, 1, 0];
  while (r1) { const q = Math.floor(r0 / r1); [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; }
  if (r0 !== 1) throw new RangeError('no inverse');
  return mod(s0, m);
}

export class Curve {
  constructor({ p, r, bits, id }) {
    Object.assign(this, { p, bits, id });
    this.pts = [null];                       // id 0 is the point at infinity, the "zero" of the group
    this.ids = new Map();
    for (let x = 0; x < p; x++) for (let y = 0; y < p; y++) {
      if ((y * y - x * x * x - 7) % p === 0) { this.ids.set(x * p + y, this.pts.length); this.pts.push([x, y]); }
    }
    this.r = this.pts.length;                // counted, not assumed
    if (this.r !== r) throw new Error(`curve order ${this.r}, expected ${r}`);
    this.inverse = new Int32Array(p);
    for (let a = 1; a < p; a++) this.inverse[a] = inv(a, p);
    this.G = this.pts[1];                    // the first point found (smallest x, then smallest y)
  }
  idOf(P) { return P ? this.ids.get(P[0] * this.p + P[1]) : 0; }
  add(A, B) { // the chord-and-tangent rule
    if (!A) return B; if (!B) return A;
    const { p, inverse } = this, [x1, y1] = A, [x2, y2] = B;
    if (x1 === x2 && (y1 + y2) % p === 0) return null;
    const k = x1 === x2 ? mod(3 * x1 * x1 * inverse[mod(2 * y1, p)], p) : mod(mod(y2 - y1, p) * inverse[mod(x2 - x1, p)], p);
    const x3 = mod(k * k - x1 - x2, p);
    return [x3, mod(k * (x1 - x3) - y1, p)];
  }
  neg(A) { return A && [A[0], mod(-A[1], this.p)]; }
  mul(k, A = this.G) { // double-and-add, as real wallets do (they use a constant-time variant)
    let R = null, B = A;
    for (; k > 0; k = Math.floor(k / 2)) { if (k & 1) R = this.add(R, B); B = this.add(B, B); }
    return R;
  }
  chain(n, A = this.G) { // 0·A, 1·A, 2·A … n − 1 terms by single jumps
    const out = [null];
    for (let i = 1; i < n; i++) out.push(this.add(out[i - 1], A));
    return out;
  }
}
/** Group operations that double-and-add needs for k: doublings plus additions. */
export const forwardSteps = (k) => { let d = 0, a = 0; for (let x = k; x > 1; x = Math.floor(x / 2)) d++; for (let x = k; x; x = Math.floor(x / 2)) a += x & 1; return d + a - 1; };
export const same = (A, B) => (!A && !B) || (!!A && !!B && A[0] === B[0] && A[1] === B[1]);
