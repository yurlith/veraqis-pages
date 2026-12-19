// The station's photos, painted on a canvas (the Academy pages allow no outside images or blob: URLs).
// paint(ctx, W, H, kind, t): kind 'tower' = the aurora over the antenna tower, 'crew' = the crew on the ice.
// t (seconds) only moves the aurora curtains a little; the picture is otherwise fixed, so bands line up exactly.
function rnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function sky(ctx, W, H) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#060a1f'); g.addColorStop(0.55, '#112048'); g.addColorStop(1, '#1d3561');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const r = rnd(7);
  ctx.fillStyle = '#e8ecff';
  for (let i = 0; i < 90; i++) { const x = r() * W, y = r() * H * 0.62, s = r() < 0.1 ? 1.6 : 0.9; ctx.globalAlpha = 0.35 + r() * 0.65; ctx.fillRect(x, y, s, s); }
  ctx.globalAlpha = 1;
}

function curtain(ctx, W, H, base, amp, col, t, ph) {
  // a ribbon of vertical strokes whose top follows a slow wave
  for (let x = -10; x < W + 10; x += 2) {
    const k = x / W;
    const y = H * base + Math.sin(k * 5.2 + ph + t * 0.6) * H * amp + Math.sin(k * 13 + ph * 2) * H * amp * 0.25;
    const len = H * (0.16 + 0.07 * Math.sin(k * 7 + ph + t * 0.4));
    const g = ctx.createLinearGradient(0, y - len, 0, y + 6);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.7, col); g.addColorStop(1, 'rgba(255,255,255,0.55)');
    ctx.fillStyle = g; ctx.fillRect(x, y - len, 2.2, len + 6);
  }
}

function tower(ctx, W, H) {
  const bx = W * 0.7, by = H * 0.8, top = H * 0.24;
  ctx.strokeStyle = '#0a0e1c'; ctx.lineWidth = Math.max(2, W / 160);
  ctx.beginPath(); ctx.moveTo(bx - W * 0.035, by); ctx.lineTo(bx, top); ctx.lineTo(bx + W * 0.035, by); ctx.stroke();
  ctx.lineWidth = Math.max(1, W / 320);
  for (let i = 1; i < 7; i++) {
    const y = by - (by - top) * (i / 7), w = W * 0.035 * (1 - i / 7);
    ctx.beginPath(); ctx.moveTo(bx - w, y); ctx.lineTo(bx + w, y - (by - top) / 14); ctx.moveTo(bx + w, y); ctx.lineTo(bx - w, y - (by - top) / 14); ctx.stroke();
  }
  ctx.fillStyle = '#ff5a5a'; ctx.beginPath(); ctx.arc(bx, top - 2, Math.max(2, W / 150), 0, 7); ctx.fill();
}

function hut(ctx, W, H) {
  const x = W * 0.16, y = H * 0.72, w = W * 0.2, h = H * 0.1;
  ctx.fillStyle = '#0b1020'; ctx.fillRect(x, y, w, h);
  ctx.beginPath(); ctx.moveTo(x - w * 0.06, y); ctx.lineTo(x + w * 0.5, y - h * 0.7); ctx.lineTo(x + w * 1.06, y); ctx.fill();
  ctx.fillStyle = '#ffc95c'; ctx.fillRect(x + w * 0.18, y + h * 0.3, w * 0.16, h * 0.36); ctx.fillRect(x + w * 0.62, y + h * 0.3, w * 0.16, h * 0.36);
  ctx.fillStyle = 'rgba(255,201,92,0.18)'; ctx.beginPath(); ctx.ellipse(x + w * 0.5, y + h * 1.15, w * 0.8, h * 0.35, 0, 0, 7); ctx.fill();
}

function ground(ctx, W, H, y0) {
  ctx.fillStyle = '#1a2440';
  ctx.beginPath(); ctx.moveTo(0, H * (y0 - 0.06));
  for (let x = 0; x <= W; x += W / 12) ctx.lineTo(x, H * (y0 - 0.06) - Math.sin(x / W * 9) * H * 0.03 - Math.sin(x / W * 23) * H * 0.012);
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
  const g = ctx.createLinearGradient(0, H * y0, 0, H);
  g.addColorStop(0, '#9fb4d8'); g.addColorStop(1, '#e9f1ff');
  ctx.fillStyle = g; ctx.fillRect(0, H * y0, W, H * (1 - y0));
  ctx.fillStyle = 'rgba(80,110,170,0.25)';
  for (let i = 0; i < 5; i++) ctx.fillRect(0, H * (y0 + 0.03 + i * 0.035), W, 1);
}

function person(ctx, x, y, s, coat) {
  ctx.fillStyle = coat; ctx.beginPath(); ctx.moveTo(x - 7 * s, y); ctx.lineTo(x - 5 * s, y - 20 * s); ctx.lineTo(x + 5 * s, y - 20 * s); ctx.lineTo(x + 7 * s, y); ctx.fill();
  ctx.fillStyle = '#f2c9a0'; ctx.beginPath(); ctx.arc(x, y - 24 * s, 4.2 * s, 0, 7); ctx.fill();
  ctx.fillStyle = coat; ctx.beginPath(); ctx.arc(x, y - 25.5 * s, 5 * s, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#1c1830'; ctx.fillRect(x - 5 * s, y, 3.5 * s, 4 * s); ctx.fillRect(x + 1.5 * s, y, 3.5 * s, 4 * s);
}

export function paint(ctx, W, H, kind = 'tower', t = 0) {
  ctx.save();
  sky(ctx, W, H);
  if (kind === 'tower') {
    ctx.globalCompositeOperation = 'lighter';
    curtain(ctx, W, H, 0.42, 0.09, 'rgba(70,255,170,0.20)', t, 0.3);
    curtain(ctx, W, H, 0.3, 0.07, 'rgba(160,110,255,0.15)', t, 2.1);
    curtain(ctx, W, H, 0.5, 0.05, 'rgba(60,220,255,0.12)', t, 4.4);
    ctx.globalCompositeOperation = 'source-over';
    ground(ctx, W, H, 0.8);
    tower(ctx, W, H); hut(ctx, W, H);
  } else {
    ctx.globalCompositeOperation = 'lighter';
    curtain(ctx, W, H, 0.34, 0.06, 'rgba(70,255,170,0.14)', t, 1.2);
    ctx.globalCompositeOperation = 'source-over';
    ground(ctx, W, H, 0.62);
    const s = H / 140;
    [['#e0475b', 0.26], ['#3b82f6', 0.42], ['#f59e0b', 0.58], ['#7c3aed', 0.74]].forEach(([c, k], i) => person(ctx, W * k, H * (0.86 + (i % 2) * 0.02), s * (i === 1 ? 1.15 : 1), c));
    ctx.fillStyle = '#c0392b'; ctx.fillRect(W * 0.86, H * 0.5, 2, H * 0.32);
    ctx.beginPath(); ctx.moveTo(W * 0.86 + 2, H * 0.5); ctx.lineTo(W * 0.86 + 22 * s, H * 0.53); ctx.lineTo(W * 0.86 + 2, H * 0.56); ctx.fill();
  }
  ctx.restore();
}

// draw band i of n (a horizontal strip) of the picture into a target rectangle
export function band(src, i, n, ctx, x, y, w, h) {
  const bh = src.height / n;
  ctx.drawImage(src, 0, i * bh, src.width, bh, x, y, w, h);
}

// noise for clusters that hold something else
export function noise(ctx, x, y, w, h, seed, tint = [120, 120, 130]) {
  const r = rnd(seed);
  for (let yy = 0; yy < h; yy += 3) for (let xx = 0; xx < w; xx += 6) {
    const v = r() * 60 - 30;
    ctx.fillStyle = `rgb(${tint[0] + v | 0},${tint[1] + v | 0},${tint[2] + v | 0})`; ctx.fillRect(x + xx, y + yy, 6, 3);
  }
}

export function makePicture(kind, W, H, t = 0) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  paint(c.getContext('2d'), W, H, kind, t);
  return c;
}
