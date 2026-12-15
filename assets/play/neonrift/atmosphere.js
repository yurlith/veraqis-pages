// VERAQIS Play — NEON RIFT: atmosphere of a level (atmosphere.js).
// · Height mist: the distance fog of render.js plus a mist that thickens below the level's floor line, so deep
//   building sides, island roots and cliff feet melt into it (used by the materials of materials.js / props.js).
// · Floor contact AO: a top-down height field of the level's blocks is turned into an occlusion map (floors
//   darken where they meet walls, under ledges and around pillars) — computed once on load, one texture.
// Both cost one texture and a few shader instructions — no extra lights or passes, the same on every tier (the AO
// map is coarser on the low tier). Per-biome reflection strength lives with the materials (materials.js ENV).
import * as THREE from '../vendor/three.min.js';

// k: mist strength · d: density per metre inside the mist · f: depth (m) over which it reaches full density ·
// lift: how far below the floor line it starts · col: its colour (mixed with the theme's fog colour)
const MIST = {
  neon: { k: 0.92, d: 0.07, f: 12, lift: 1.5, col: '#4a2470', mix: 0.45 },
  crystal: { k: 0.85, d: 0.06, f: 10, lift: 1.2, col: '#1a2a6a', mix: 0.4 },
  sky: { k: 0.9, d: 0.05, f: 14, lift: 2.5, col: '#ffd9c0', mix: 0.55 },
  lava: { k: 0.8, d: 0.06, f: 8, lift: 0.6, col: '#5a1808', mix: 0.5 },
  abyss: { k: 0.9, d: 0.08, f: 9, lift: 1.0, col: '#0b2a33', mix: 0.45 },
  lab: { k: 0.9, d: 0.06, f: 12, lift: 2.0, col: '#2a5a70', mix: 0.45 },
  ice: { k: 0.88, d: 0.06, f: 12, lift: 1.5, col: '#5a86a8', mix: 0.5 },
  falls: { k: 0.9, d: 0.07, f: 10, lift: 1.2, col: '#7f97a3', mix: 0.55 },
};

function percentile(a, p) {
  if (!a.length) return 0;
  const s = a.slice().sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * (s.length - 1))))];
}

export function createAtmosphere({ R, def, scene, theme = 'neon', quality = 'high', touch = false }) {
  const cfg = MIST[theme] || MIST.neon;
  const blocks = (Array.isArray(def.blocks) ? def.blocks : []).filter((b) => b && Array.isArray(b.p) && Array.isArray(b.s) && !String(b.m || '').startsWith('glow'));
  // the floor line: low quantile of the walkable tops (big enough to stand on)
  const tops = blocks.filter((b) => b.s[0] >= 1.5 && b.s[2] >= 1.5).map((b) => b.p[1] + b.s[1] / 2);
  const floorY = tops.length ? percentile(tops, 0.12) : 0;
  const shared = {
    mist: { value: new THREE.Vector4(floorY - cfg.lift, cfg.f, cfg.d, cfg.k) },
    mistCol: { value: new THREE.Color() },
    ao: { value: null },
    aoBox: { value: new THREE.Vector4() },
    floorY,
  };
  const fogC = scene.fog ? scene.fog.color.clone() : new THREE.Color('#000000');
  shared.mistCol.value.copy(fogC).lerp(new THREE.Color(cfg.col), cfg.mix);
  const owned = [];
  const ao = floorAo(blocks, quality === 'low' ? 0.5 : 0.33);
  if (ao) {
    const t = new THREE.CanvasTexture(ao.canvas);
    t.colorSpace = THREE.NoColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    shared.ao.value = t;
    shared.aoBox.value.set(ao.x0, ao.z0, 1 / ao.w, 1 / ao.d);
    owned.push(t);
  }
  return {
    shared,
    setQuality() {},
    update() {},
    dispose() { for (const o of owned) { try { o.dispose(); } catch { /* ignore */ } } owned.length = 0; },
  };
}

// Top-down occlusion of the floors. Height field = the highest block top per cell (blocks reaching below a
// floor do not matter); for each cell the horizon toward 12 directions within `reach` metres gives how much of
// the sky a floor there sees. R = occlusion (1 open .. 0 enclosed), G/B = the floor height (16 bits) so the
// shader only darkens fragments lying on that floor.
function floorAo(blocks, cell) {
  if (!blocks.length || typeof document === 'undefined') return null;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const b of blocks) {
    x0 = Math.min(x0, b.p[0] - b.s[0] / 2); x1 = Math.max(x1, b.p[0] + b.s[0] / 2);
    z0 = Math.min(z0, b.p[2] - b.s[2] / 2); z1 = Math.max(z1, b.p[2] + b.s[2] / 2);
  }
  x0 -= 2; z0 -= 2; x1 += 2; z1 += 2;
  let nx = Math.ceil((x1 - x0) / cell); let nz = Math.ceil((z1 - z0) / cell);
  const MAX = 600;                                          // bounds the one-off cost (≈ 30 M steps at most)
  if (nx > MAX || nz > MAX) { const k = Math.max(nx, nz) / MAX; cell *= k; nx = Math.ceil((x1 - x0) / cell); nz = Math.ceil((z1 - z0) / cell); }
  const H = new Float32Array(nx * nz).fill(-1e4);
  for (const b of blocks) {
    const top = b.p[1] + b.s[1] / 2;
    const i0 = Math.max(0, Math.floor((b.p[0] - b.s[0] / 2 - x0) / cell)); const i1 = Math.min(nx - 1, Math.ceil((b.p[0] + b.s[0] / 2 - x0) / cell) - 1);
    const k0 = Math.max(0, Math.floor((b.p[2] - b.s[2] / 2 - z0) / cell)); const k1 = Math.min(nz - 1, Math.ceil((b.p[2] + b.s[2] / 2 - z0) / cell) - 1);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) { const j = k * nx + i; if (top > H[j]) H[j] = top; }
  }
  const reach = 2.4;
  const steps = 7;
  const dirs = 12;
  const offs = [];
  for (let d = 0; d < dirs; d++) {
    const a = (d / dirs) * Math.PI * 2;
    const row = [];
    for (let s = 1; s <= steps; s++) {
      const r = reach * Math.pow(s / steps, 1.5);
      row.push([Math.round(Math.cos(a) * r / cell), Math.round(Math.sin(a) * r / cell), r]);
    }
    offs.push(row);
  }
  const canvas = document.createElement('canvas');
  canvas.width = nx; canvas.height = nz;
  const g = canvas.getContext('2d');
  const img = g.createImageData(nx, nz);
  const px = img.data;
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) {
      const j = k * nx + i;
      const h = H[j];
      let occ = 0;
      if (h > -1e3) {
        for (let d = 0; d < dirs; d++) {
          let best = 0;
          for (const [ox, oz, r] of offs[d]) {
            const ii = i + ox; const kk = k + oz;
            if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue;
            const dh = H[kk * nx + ii] - h;
            if (dh > 0.05) { const t = Math.min(dh, 3) / r; if (t > best) best = t; }
          }
          occ += best / Math.sqrt(1 + best * best);
        }
      }
      const a = Math.max(0.35, 1 - 0.95 * occ / dirs);
      const enc = Math.round((Math.min(63.9, Math.max(-64, h)) + 64) / 128 * 65535);
      // the texture is uploaded with flipY (canvas row r at v = 1 − (r + ½)/nz): grid row k goes to canvas row nz − 1 − k
      const o = ((nz - 1 - k) * nx + i) * 4;
      px[o] = Math.round(a * 255); px[o + 1] = enc >> 8; px[o + 2] = enc & 255; px[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return { canvas, x0, z0, w: nx * cell, d: nz * cell };
}
