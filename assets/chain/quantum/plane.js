// Draws the two-counter state as a picture: across = counter a (or u), up = counter b (or v), brightness = probability.
const LOW = [30, 20, 74], STOPS = [[0, [21, 14, 52]], [0.35, [98, 56, 221]], [0.7, [126, 226, 214]], [1, [240, 255, 250]]];
const color = (x) => { for (let i = 1; i < STOPS.length; i++) if (x <= STOPS[i][0]) { const [a, A] = STOPS[i - 1], [b, B] = STOPS[i], k = (x - a) / (b - a); return A.map((v, j) => v + (B[j] - v) * k); } return STOPS.at(-1)[1]; };
const LUT = Array.from({ length: 256 }, (_, i) => color(i / 255));

/** Prepare a picture of a probability table (max = the brightest value of the scale): a pixel map and, for large tables, discs so that single cells stay visible. */
export function picture(prob, M, max = 0) {
  if (!max) for (const p of prob) if (p > max) max = p;
  const off = document.createElement('canvas'); off.width = off.height = M;
  const g = off.getContext('2d'), im = g.createImageData(M, M), spots = [];
  for (let v = 0; v < M; v++) for (let u = 0; u < M; u++) {
    const p = prob[v * M + u], x = Math.sqrt(p / max), c = p > 0 ? LUT[Math.round(x * 255)] : LOW.map((q) => q * 0.72), o = ((M - 1 - v) * M + u) * 4;
    im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = 255;
    if (M >= 128 && p > 0.02 * max && p < max * 1.01) spots.push([u, v, x]);
  }
  g.putImageData(im, 0, 0);
  return { off, spots, M };
}
export function paint(ctx, W, pic, alpha = 1) {
  const { off, spots, M } = pic, cell = W / M;
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = cell < 1.5; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(off, 0, 0, W, W);
  if (M >= 128) {
    const R = Math.max(cell * 0.7, W / 210);
    for (const [u, v, x] of spots) { const c = LUT[Math.round(x * 255)]; ctx.fillStyle = `rgb(${c.map(Math.round).join(',')})`; ctx.globalAlpha = alpha * (0.35 + 0.65 * x); ctx.beginPath(); ctx.arc((u + 0.5) * cell, W - (v + 0.5) * cell, R * (0.35 + 0.65 * x), 0, 7); ctx.fill(); }
  } else if (cell > 5) { // thin gaps between cells
    ctx.fillStyle = '#130c30'; const g = Math.max(1, cell * 0.07);
    for (let i = 1; i < M; i++) { ctx.fillRect(i * cell - g / 2, 0, g, W); ctx.fillRect(0, i * cell - g / 2, W, g); }
  }
  ctx.globalAlpha = 1;
}
export function ring(ctx, W, M, { u, v }, d) {
  const cell = W / M, x = (u + 0.5) * cell, y = W - (v + 0.5) * cell, r = Math.max(cell, 9 * d);
  ctx.lineWidth = 1.2 * d; ctx.strokeStyle = 'rgba(255,176,120,.75)';
  ctx.beginPath(); ctx.moveTo(x, W); ctx.lineTo(x, y + r); ctx.moveTo(0, y); ctx.lineTo(x - r, y); ctx.stroke();
  ctx.lineWidth = 3 * d; ctx.strokeStyle = '#ff9a57'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
}
