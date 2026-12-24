// A small canvas plotter for the lab widgets: axes, ticks, lines, dots and markers. No libraries, CSP-safe.
export function plot(cv, o) {
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
  const m = { l: 46, r: 12, t: 12, b: 34 };
  const X = (x) => m.l + ((x - o.xmin) / (o.xmax - o.xmin)) * (W - m.l - m.r);
  const Y = (y) => H - m.b - ((y - o.ymin) / (o.ymax - o.ymin)) * (H - m.t - m.b);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#fbfaff'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#e6e1f5'; ctx.lineWidth = 1; ctx.font = '11px ui-monospace,monospace'; ctx.fillStyle = '#6b6488';
  const ticks = (a, b, n = 5) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
  const f = (v) => { const s = Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(o.dec ?? 2); return s.includes('.') ? s.replace(/\.?0+$/, '') : s; };
  for (const t of ticks(o.xmin, o.xmax, o.xt ?? 5)) { ctx.beginPath(); ctx.moveTo(X(t), m.t); ctx.lineTo(X(t), H - m.b); ctx.stroke(); ctx.textAlign = 'center'; ctx.fillText(o.xfmt ? o.xfmt(t) : f(t), X(t), H - m.b + 14); }
  for (const t of ticks(o.ymin, o.ymax, o.yt ?? 4)) { ctx.beginPath(); ctx.moveTo(m.l, Y(t)); ctx.lineTo(W - m.r, Y(t)); ctx.stroke(); ctx.textAlign = 'right'; ctx.fillText(o.yfmt ? o.yfmt(t) : f(t), m.l - 5, Y(t) + 4); }
  ctx.fillStyle = '#3b3358'; ctx.textAlign = 'center'; if (o.xlabel) ctx.fillText(o.xlabel, (m.l + W - m.r) / 2, H - 4);
  if (o.ylabel) { ctx.save(); ctx.translate(11, (m.t + H - m.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(o.ylabel, 0, 0); ctx.restore(); }
  ctx.save(); ctx.beginPath(); ctx.rect(m.l, m.t, W - m.l - m.r, H - m.t - m.b); ctx.clip();
  for (const s of o.series || []) {
    ctx.strokeStyle = ctx.fillStyle = s.color || '#7c3aed'; ctx.lineWidth = s.width || 2;
    if (s.dash) ctx.setLineDash(s.dash);
    if (s.kind === 'dots') { for (const [x, y] of s.pts) { ctx.beginPath(); ctx.arc(X(x), Y(y), s.r || 2.6, 0, 7); ctx.fill(); } }
    else { ctx.beginPath(); s.pts.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)))); ctx.stroke(); }
    ctx.setLineDash([]);
  }
  for (const v of o.vlines || []) { ctx.strokeStyle = v.color || '#db2777'; ctx.lineWidth = v.width || 2; if (v.dash) ctx.setLineDash(v.dash); ctx.beginPath(); ctx.moveTo(X(v.x), m.t); ctx.lineTo(X(v.x), H - m.b); ctx.stroke(); ctx.setLineDash([]); if (v.label) { ctx.fillStyle = v.color || '#db2777'; ctx.textAlign = 'left'; ctx.fillText(v.label, X(v.x) + 4, m.t + 12); } }
  for (const v of o.hlines || []) { ctx.strokeStyle = v.color || '#94a3b8'; ctx.lineWidth = 1.5; ctx.setLineDash(v.dash || [5, 4]); ctx.beginPath(); ctx.moveTo(m.l, Y(v.y)); ctx.lineTo(W - m.r, Y(v.y)); ctx.stroke(); ctx.setLineDash([]); }
  ctx.restore();
  return { X, Y, m };
}
// Gaussian random numbers from a uniform source
export function gauss(rnd) { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
export function seeded(seed = Date.now()) { let s = seed >>> 0 || 7; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
export const fmt = (v, d = 2) => Number(v).toFixed(d);
