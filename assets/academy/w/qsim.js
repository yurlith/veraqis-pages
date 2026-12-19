// A tiny state-vector quantum simulator for the Academy: n qubits, 2^n complex amplitudes, exact gates.
// Qubit 0 is the leftmost character of a basis label, so for two qubits the order is |00>, |01>, |10>, |11>.
const R2 = Math.SQRT1_2;
export const GATES = {
  I: [[1, 0], [0, 0], [0, 0], [1, 0]],
  X: [[0, 0], [1, 0], [1, 0], [0, 0]],
  Y: [[0, 0], [0, -1], [0, 1], [0, 0]],
  Z: [[1, 0], [0, 0], [0, 0], [-1, 0]],
  H: [[R2, 0], [R2, 0], [R2, 0], [-R2, 0]],
  S: [[1, 0], [0, 0], [0, 0], [0, 1]],
  T: [[1, 0], [0, 0], [0, 0], [R2, R2]],
};
export function ry(theta) { const c = Math.cos(theta / 2), s = Math.sin(theta / 2); return [[c, 0], [-s, 0], [s, 0], [c, 0]]; }

export class QState {
  constructor(n, basis = 0) { this.n = n; this.N = 1 << n; this.re = new Float64Array(this.N); this.im = new Float64Array(this.N); this.re[basis] = 1; }
  clone() { const q = new QState(this.n); q.re.set(this.re); q.im.set(this.im); return q; }
  mask(q) { return 1 << (this.n - 1 - q); }
  // apply a 2x2 matrix [[a],[b],[c],[d]] (row-major, each [re, im]) to qubit q
  apply(M, q) {
    const m = this.mask(q), [a, b, c, d] = M, re = this.re, im = this.im;
    for (let i = 0; i < this.N; i++) {
      if (i & m) continue;
      const j = i | m;
      const r0 = re[i], i0 = im[i], r1 = re[j], i1 = im[j];
      re[i] = a[0] * r0 - a[1] * i0 + b[0] * r1 - b[1] * i1; im[i] = a[0] * i0 + a[1] * r0 + b[0] * i1 + b[1] * r1;
      re[j] = c[0] * r0 - c[1] * i0 + d[0] * r1 - d[1] * i1; im[j] = c[0] * i0 + c[1] * r0 + d[0] * i1 + d[1] * r1;
    }
    return this;
  }
  gate(name, q) { return this.apply(GATES[name], q); }
  cnot(c, t) {
    const mc = this.mask(c), mt = this.mask(t);
    for (let i = 0; i < this.N; i++) if ((i & mc) && !(i & mt)) { const j = i | mt; [this.re[i], this.re[j]] = [this.re[j], this.re[i]]; [this.im[i], this.im[j]] = [this.im[j], this.im[i]]; }
    return this;
  }
  // flip the sign of chosen basis states (an oracle that marks answers)
  phaseFlip(indices) { for (const i of indices) { this.re[i] = -this.re[i]; this.im[i] = -this.im[i]; } return this; }
  // Grover's diffusion: reflect every amplitude about the mean
  diffuse() {
    let mr = 0, mi = 0; for (let i = 0; i < this.N; i++) { mr += this.re[i]; mi += this.im[i]; }
    mr /= this.N; mi /= this.N;
    for (let i = 0; i < this.N; i++) { this.re[i] = 2 * mr - this.re[i]; this.im[i] = 2 * mi - this.im[i]; }
    return this;
  }
  probs() { const p = new Float64Array(this.N); for (let i = 0; i < this.N; i++) p[i] = this.re[i] ** 2 + this.im[i] ** 2; return p; }
  prob1(q) { const m = this.mask(q); let s = 0; const p = this.probs(); for (let i = 0; i < this.N; i++) if (i & m) s += p[i]; return s; }
  label(i) { return i.toString(2).padStart(this.n, '0'); }
  // sample a full measurement (does not change the state); rnd() in [0, 1)
  sample(rnd = Math.random) { const p = this.probs(); let r = rnd(), acc = 0; for (let i = 0; i < this.N; i++) { acc += p[i]; if (r < acc) return i; } return this.N - 1; }
  // measure one qubit and collapse the state; returns 0 or 1
  measure(q, rnd = Math.random) {
    const p1 = this.prob1(q), out = rnd() < p1 ? 1 : 0, m = this.mask(q), k = 1 / Math.sqrt(out ? p1 : 1 - p1);
    for (let i = 0; i < this.N; i++) { if (!!(i & m) === !!out) { this.re[i] *= k; this.im[i] *= k; } else { this.re[i] = 0; this.im[i] = 0; } }
    return out;
  }
  // Bloch vector of a single-qubit state
  bloch() {
    const [ar, br] = this.re, [ai, bi] = this.im;
    return { x: 2 * (ar * br + ai * bi), y: 2 * (ar * bi - ai * br), z: ar * ar + ai * ai - br * br - bi * bi };
  }
  amp(i) { return [this.re[i], this.im[i]]; }
}

export function fmtAmp(re, im, d = 3) {
  const z = (v) => (Math.abs(v) < 5e-4 ? 0 : v);
  re = z(re); im = z(im);
  const f = (v) => (Math.abs(v - Math.SQRT1_2) < 5e-4 ? '1/√2' : Math.abs(v + Math.SQRT1_2) < 5e-4 ? '−1/√2' : (v < 0 ? '−' : '') + Math.abs(v).toFixed(d).replace(/\.?0+$/, ''));
  if (!im) return f(re);
  if (!re) { const t = f(im); return t === '1/√2' ? 'i/√2' : t === '−1/√2' ? '−i/√2' : t + 'i'; }
  return `${f(re)} ${im < 0 ? '−' : '+'} ${f(Math.abs(im))}i`;
}

// a seeded random source so a demo can be repeated; seed from Date.now() for real runs
export function rng(seed = Date.now()) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// draw a Bloch sphere (2D projection) with the state's arrow
export function drawBloch(ctx, W, H, v, opts = {}) {
  const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.38, tilt = 0.32;
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  const g = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R);
  g.addColorStop(0, '#2b2463'); g.addColorStop(1, '#120d2c');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(196,181,253,.45)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(cx, cy, R, R * tilt, 0, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(cx, cy, R * tilt, R, 0, 0, 7); ctx.stroke();
  ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#e9e4ff'; ctx.font = `${Math.round(R * 0.16)}px ui-monospace,monospace`; ctx.textAlign = 'center';
  ctx.fillText('|0⟩', cx, cy - R - 8); ctx.fillText('|1⟩', cx, cy + R + R * 0.2);
  ctx.fillText('|+⟩', cx + R + R * 0.2, cy + 4); ctx.fillText('|−⟩', cx - R - R * 0.2, cy + 4);
  // projection: x to the right, z up, y into the screen (drawn as a little downward shift)
  const px = cx + R * (v.x + v.y * 0.32 * 0.6), py = cy - R * v.z + R * v.y * tilt * 0.6;
  if (opts.target) {
    const t = opts.target, tx = cx + R * (t.x + t.y * 0.19), ty = cy - R * t.z + R * t.y * tilt * 0.6;
    ctx.strokeStyle = 'rgba(249,168,212,.9)'; ctx.setLineDash([5, 4]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(tx, ty, 6, 0, 7); ctx.stroke();
  }
  ctx.strokeStyle = '#7bffd9'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(px, py); ctx.stroke();
  ctx.fillStyle = '#7bffd9'; ctx.beginPath(); ctx.arc(px, py, 6.5, 0, 7); ctx.fill();
  ctx.restore();
}
