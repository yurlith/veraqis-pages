// VERAQIS Play — NEON RIFT: what is left when something breaks.
// Recipes on top of physfx.js (the physics). Each enemy breaks up according to what it is: creatures (crawlers and
// their swift and brute kin, the Maw, the Frost Wyrm) spill blood — a spray thrown along the shot with the bullet's
// momentum, drops that leave splats stretched by the angle they hit at, a pool spreading under the body, a pink
// mist — plus chips of shell; machines (drones, turrets, the Warden, the Architect) burst into metal plates, bolts,
// lens glass, sparks, and drip oil and glowing coolant; the Null Queen shatters into crystal. A hit that does not
// kill throws a little; a kill a lot, shaped by the weapon (a rail shot punches a narrow jet through, the scatter
// gun sprays wide, a nova blows everything outward, frost shatters a frozen body into ice, the arc caster chars).
// Bosses come apart in stages. Brick's ground-pound throws stone from cracked blocks; anything entering water or a
// waterfall splashes by its mass and speed; landings kick up dust, snow or puddle water; blasts kick settled debris.
// Settings: blood on/off (off: creatures burst into sparks and dust) and the effects quality (low on phones).
import * as THREE from '../vendor/three.min.js';
import { createPhysFx, QUALITY, SOLID, LIQUID, SPARK, WATER } from './physfx.js';
import { tr } from './i18n.js';

// ---------- settings (saved next to the graphics quality) ----------
const BLOOD_KEY = 'veraqis.neonrift.blood';
const FXQ_KEY = 'veraqis.neonrift.fx';
export const FX_LEVELS = ['auto', 'high', 'medium', 'low'];
export function readFxPrefs() {
  let blood = true; let fx = 'auto';
  try { blood = window.localStorage.getItem(BLOOD_KEY) !== '0'; } catch { /* storage blocked */ }
  try { const v = window.localStorage.getItem(FXQ_KEY); if (FX_LEVELS.includes(v)) fx = v; } catch { /* storage blocked */ }
  return { blood, fx };
}
function savePref(k, v) { try { window.localStorage.setItem(k, v); } catch { /* storage blocked */ } }
// 'auto': low on touch devices (phones), otherwise the renderer's tier
export function resolveFx(pref, tier, touch) {
  if (pref !== 'auto') return pref;
  if (touch) return 'low';
  return tier === 'low' ? 'low' : tier === 'medium' ? 'medium' : 'high';
}

// ---------- colours ----------
const CC = new Map();
const lin = (hex) => { let v = CC.get(hex); if (!v) { const c = new THREE.Color(hex); v = [c.r, c.g, c.b]; CC.set(hex, v); } return v; };

// solid materials: batch, colours, density (g/cm³), restitution, friction, impact sound, glow
const MAT = {
  metal: { batch: 'chunk', cols: ['#8a93a3', '#5b6472', '#c9d1dc'], density: 7.8, e: 0.38, mu: 0.4, sound: 1, thick: 0.3 },
  bolt: { batch: 'chunk', cols: ['#3f4652', '#6b7280'], density: 7.8, e: 0.45, mu: 0.35, sound: 1, thick: 0.9 },
  brass: { batch: 'chunk', cols: ['#d4a24a'], density: 8.5, e: 0.5, mu: 0.3, sound: 2 },
  glass: { batch: 'glass', cols: ['#d6f1ff', '#eef9ff'], density: 2.5, e: 0.3, mu: 0.25, sound: 3, glow: 0.04 },
  ice: { batch: 'glass', cols: ['#cdeffd', '#a5dcf5', '#eaf8ff'], density: 0.92, e: 0.22, mu: 0.05, sound: 3, glow: 0.12 },
  crystal: { batch: 'glass', cols: ['#c084fc', '#22d3ee', '#ff4fd8'], density: 2.6, e: 0.3, mu: 0.2, sound: 3, glow: 0.9 },
  stone: { batch: 'chunk', cols: ['#b8b2ac', '#8f8a85', '#6f6a66'], density: 2.6, e: 0.22, mu: 0.75, sound: 4 },
  rock: { batch: 'chunk', cols: ['#7c7670', '#5f5a55', '#9a948c'], density: 2.7, e: 0.2, mu: 0.8, sound: 4 },
  wood: { batch: 'chunk', cols: ['#8b5a2b', '#6e4420', '#a8743f'], density: 0.7, e: 0.3, mu: 0.6, sound: 4 },
  snow: { batch: 'chunk', cols: ['#f2f8ff', '#e3eef8'], density: 0.4, e: 0.04, mu: 0.95, sound: 0 },
  ash: { batch: 'chunk', cols: ['#3a3a40', '#55555d', '#2a2a30'], density: 1.2, e: 0.15, mu: 0.8, sound: 0 },
};
// liquids: drop colour, splat colour, how much a splat darkens as it dries, glow
const LIQ = {
  blood: { col: '#8a0b10', splat: '#6a070b', dark: 0.55, glow: 0, density: 1.05 },
  oil: { col: '#101015', splat: '#0b0b0e', dark: 0, glow: 0, density: 0.9 },
  coolant: { col: '#2ee6c8', splat: '#1aa894', dark: 0.3, glow: 0.9, density: 1 },
  ichor: { col: '#c084fc', splat: '#7c3aed', dark: 0.3, glow: 0.8, density: 1 },
};
// what each enemy is made of
const LOOK = {
  crawler: { organic: true, shell: ['#3b3348', '#2b2236', '#5b4a6e'], liq: 'blood', blood: '#8a0b10', chunks: 9, drops: 34, pool: 0.85, size: 0.12, h: 0.4, mass: 25 },
  swift: { organic: true, shell: ['#5a1748', '#3a0f30', '#7a2a66'], liq: 'blood', blood: '#9a0d18', chunks: 6, drops: 26, pool: 0.7, size: 0.1, h: 0.35, mass: 15 },
  brute: { organic: true, shell: ['#5a2a16', '#3a1a0e', '#7a3c1c'], liq: 'blood', blood: '#760808', chunks: 14, drops: 50, pool: 1.35, size: 0.17, h: 0.6, mass: 60 },
  sentry: { organic: false, plates: ['#8a93a3', '#5b6472', '#c9d1dc'], lens: '#ff2d55', chunks: 10, glass: 6, sparks: 26, oil: 10, size: 0.13, h: 0, mass: 30 },
  turret: { organic: false, plates: ['#6b7280', '#3f4652', '#a3acb9'], lens: '#ff6b8a', chunks: 14, glass: 5, sparks: 32, oil: 12, size: 0.16, h: 0.6, mass: 80, smoulder: 3 },
  warden: { organic: false, boss: true, plates: ['#c9d8e4', '#334155', '#7dd3fc'], lens: '#7dd3fc', coolant: '#5ee7ff', chunks: 46, glass: 26, sparks: 70, oil: 30, size: 0.3, r: 1.8, mass: 900 },
  architect: { organic: false, boss: true, plates: ['#e8eef5', '#c9d1dc', '#38bdf8'], lens: '#3cffd0', coolant: '#3cffd0', chunks: 46, glass: 22, sparks: 70, oil: 26, size: 0.3, r: 1.8, mass: 900 },
  maw: { organic: true, boss: true, shell: ['#ff7a1a', '#3a1a0e', '#ffd23f'], liq: 'blood', blood: '#760808', chunks: 40, drops: 110, pool: 2.6, size: 0.3, r: 2.2, mass: 1500 },
  wyrm: { organic: true, boss: true, ice: true, shell: ['#7dd3fc', '#e0f2fe', '#a78bfa'], liq: 'blood', blood: '#5a0a2e', chunks: 30, drops: 80, pool: 2.2, size: 0.3, r: 2.2, mass: 1200 },
  queen: { organic: false, boss: true, crystal: true, plates: ['#3b2f5a', '#241c38'], lens: '#c084fc', liq: 'ichor', chunks: 20, glass: 60, sparks: 50, oil: 0, size: 0.3, r: 1.8, mass: 700 },
};
// how a weapon (or whatever killed it) shapes the spray: count ×, cone half-angle, speed ×
const HOW = {
  blaster: { power: 1, cone: 0.5, speed: 1 },
  zap: { power: 0.9, cone: 0.6, speed: 0.9, burn: 0.3 },
  scatter: { power: 1.35, cone: 1.05, speed: 1.05 },
  rail: { power: 1.6, cone: 0.2, speed: 1.65 },
  frost: { power: 0.85, cone: 0.6, speed: 0.75, frozen: true },
  nova: { power: 2, cone: 3.2, speed: 1.4, radial: true, burn: 0.7 },
  arc: { power: 1, cone: 0.9, speed: 0.95, burn: 1 },
  pound: { power: 1.5, cone: 3.2, speed: 1.1, radial: true, flat: true },
  stomp: { power: 1.1, cone: 3.2, speed: 0.9, radial: true, flat: true },
  crate: { power: 1.3, cone: 3.2, speed: 0.9, radial: true, flat: true },
  boss: { power: 0.6, cone: 3.2, speed: 0.8, radial: true },
  blast: { power: 2, cone: 3.2, speed: 1.4, radial: true, burn: 0.6 },
  kick: { power: 1.1, cone: 0.5, speed: 1.25 },               // Vera's kick: a short, hard jet the way the foot went
  slide: { power: 1, cone: 0.8, speed: 0.95 },                // a slide tackle: low, along the slide
};
const HERO_MASS = { vera: 1.4, pix: 0.6, brick: 3.4 };

export function createDebris({ scene, fx = {}, raycast, world = null, camera = null, sfx = null, def = {}, falls = null, tier = 'high',
  touch = false, dust = null, wind = null, heroes = null } = {}) {
  const prefs = readFxPrefs();
  let pref = prefs.fx;
  let blood = prefs.blood;
  let level = resolveFx(pref, tier, touch);
  const core = createPhysFx({ scene, raycast, killY: Number.isFinite(world && world.killY) ? world.killY - 10 : -60, quality: level, seed: 1337 + (def.par | 0), onImpact: clink });
  const rnd = core.rnd;
  const theme = def.theme || 'neon';
  const rainy = theme === 'falls' || !!def.storm;
  const dustCol = dust && dust.isColor ? [dust.r, dust.g, dust.b] : lin('#b8a6ee');

  // ---- water: the level's water surfaces, the pools at the waterfalls' feet, the falling sheets ----
  try {
    const surf = world && world.debug && Array.isArray(world.debug.surfaces) ? world.debug.surfaces : [];
    for (const s of surf) if (s && s.kind === 'water') core.waters.push({ top: s.top, minX: s.minX, maxX: s.maxX, minZ: s.minZ, maxZ: s.maxZ });
  } catch { /* no surfaces */ }
  for (const f of (falls && falls.falls) || []) {
    core.sheets.push(f);
    core.waters.push({ top: f.y + 0.12, cx: f.x + f.nx * 0.8, cz: f.z + f.nz * 0.8, r: f.w * 0.75, pool: true });
  }

  // ---- small helpers ----
  const S = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0.1 };   // a reused spawn spec
  const resetS = () => { for (const k of Object.keys(S)) delete S[k]; S.x = S.y = S.z = S.vx = S.vy = S.vz = 0; S.size = 0.1; return S; };
  const pick = (a) => a[Math.floor(rnd() * a.length) % a.length];
  const V = { x: 0, y: 0, z: 0 };
  // a random unit vector within `cone` radians of (dx, dy, dz); a cone ≥ π is the whole upper hemisphere-ish
  function dirIn(dx, dy, dz, cone, upBias = 0.35) {
    if (cone >= 3) {
      const a = rnd() * 6.2832; const u = rnd() * 0.9 + 0.1 * upBias;
      const s = Math.sqrt(1 - u * u);
      V.x = Math.cos(a) * s; V.y = u; V.z = Math.sin(a) * s;
      return V;
    }
    let l = Math.hypot(dx, dy, dz); if (l < 1e-6) { dx = 0; dy = 1; dz = 0; l = 1; }
    dx /= l; dy /= l; dz /= l;
    // two axes across the direction
    let ax = 0; let ay = 1; let az = 0;
    if (Math.abs(dy) > 0.9) { ax = 1; ay = 0; }
    let t1x = dy * az - dz * ay; let t1y = dz * ax - dx * az; let t1z = dx * ay - dy * ax;
    const tl = Math.hypot(t1x, t1y, t1z); t1x /= tl; t1y /= tl; t1z /= tl;
    const t2x = dy * t1z - dz * t1y; const t2y = dz * t1x - dx * t1z; const t2z = dx * t1y - dy * t1x;
    const th = cone * Math.sqrt(rnd()); const ph = rnd() * 6.2832;
    const c = Math.cos(th); const s = Math.sin(th);
    V.x = dx * c + (t1x * Math.cos(ph) + t2x * Math.sin(ph)) * s;
    V.y = dy * c + (t1y * Math.cos(ph) + t2y * Math.sin(ph)) * s + upBias * 0.5;
    V.z = dz * c + (t1z * Math.cos(ph) + t2z * Math.sin(ph)) * s;
    const vl = Math.hypot(V.x, V.y, V.z); V.x /= vl; V.y /= vl; V.z /= vl;
    return V;
  }
  // how much of an effect, given the quality and how far the camera is
  function amount(x, y, z) {
    const d = core.camDist(x, y, z);
    if (d > 90) return 0;
    return core.quality.k * (d > 50 ? 0.3 : d > 30 ? 0.65 : 1);
  }
  const N = (n, k) => { const v = n * k; const f = Math.floor(v); return f + (rnd() < v - f ? 1 : 0); };

  // a solid piece of `mat` at (x, y, z) thrown with velocity (vx, vy, vz)
  function piece(matName, x, y, z, vx, vy, vz, size, o = null) {
    const M = MAT[matName] || MAT.stone;
    resetS();
    const col = lin((o && o.col) || pick(M.cols));
    const sh = 0.82 + rnd() * 0.3;
    S.x = x; S.y = y; S.z = z; S.vx = vx; S.vy = vy; S.vz = vz; S.size = size;
    S.r = col[0] * sh; S.g = col[1] * sh; S.b = col[2] * sh;
    S.density = M.density; S.e = M.e; S.mu = M.mu; S.sound = M.sound;
    S.glow = (o && o.glow !== undefined) ? o.glow : M.glow || 0; S.cool = (o && o.cool) || 0;
    if (M.thick !== undefined) S.thick = M.thick * (0.8 + rnd() * 0.4);
    S.life = (o && o.life) || (5 + rnd() * 3) * (level === 'low' ? 0.55 : level === 'medium' ? 0.8 : 1);
    S.fade = 0.8; S.floor = (o && o.floor !== undefined) ? o.floor : -1e9;
    if (o && o.spin !== undefined) S.spin = o.spin;
    if (o && o.gen) S.gen = o.gen;
    return core.body(M.batch, S);
  }
  // a drop of liquid (a LIQUID body leaves a splat where it lands)
  function drop(liqName, hex, x, y, z, vx, vy, vz, size, o = null) {
    const L = LIQ[liqName] || LIQ.blood;
    resetS();
    const col = lin(hex || L.col); const sp = lin((o && o.splat) || L.splat);
    const sh = 0.85 + rnd() * 0.3;
    S.x = x; S.y = y; S.z = z; S.vx = vx; S.vy = vy; S.vz = vz; S.size = size;
    S.r = col[0] * sh; S.g = col[1] * sh; S.b = col[2] * sh; S.splat = sp;
    S.density = L.density; S.beh = LIQUID; S.glow = L.glow; S.life = 4; S.fade = 0.3;
    S.floor = (o && o.floor !== undefined) ? o.floor : -1e9;
    return core.body('drop', S);
  }
  function spark(x, y, z, vx, vy, vz, hex = '#ffc46b', o = null) {
    resetS();
    const col = lin(hex);
    S.x = x; S.y = y; S.z = z; S.vx = vx; S.vy = vy; S.vz = vz; S.size = (o && o.size) || 0.016 + rnd() * 0.01;
    S.r = col[0]; S.g = col[1]; S.b = col[2]; S.glow = (o && o.glow) || 3.5 + rnd() * 2.5; S.cool = (o && o.cool) || 2 + rnd() * 1.5;
    S.beh = SPARK; S.e = 0.45; S.mu = 0.25; S.density = 2.5; S.life = 1.2 + rnd() * 0.6; S.fade = 0.2;
    S.floor = (o && o.floor !== undefined) ? o.floor : -1e9;
    return core.body('drop', S);
  }
  // a bead of water (radius `size`, m): clear, small, gone when it lands
  function waterDrop(x, y, z, vx, vy, vz, size = 0.012) {
    resetS();
    const col = lin('#e4f6ff');
    S.x = x; S.y = y; S.z = z; S.vx = vx; S.vy = vy; S.vz = vz; S.size = Math.min(0.03, size);
    S.r = col[0]; S.g = col[1]; S.b = col[2]; S.glow = 0.06; S.beh = WATER; S.density = 1; S.life = 1.6; S.fade = 0.2;   // lit, not glowing: no bloom halo
    return core.body('spray', S);
  }
  function puffs(n, x, y, z, hexOrRgb, o = {}) {
    const col = Array.isArray(hexOrRgb) ? hexOrRgb : lin(hexOrRgb);
    const spd = o.speed ?? 1.2; const up = o.up ?? 0.5;
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.2832; const sp = spd * (0.4 + rnd() * 0.8);
      let dx = Math.cos(a); let dz = Math.sin(a);
      if (o.dir) { const d = dirIn(o.dir.x, o.dir.y, o.dir.z, o.cone ?? 0.6, 0); dx = d.x; dz = d.z; }
      const sh = 0.85 + rnd() * 0.3;
      core.puff(x + dx * (o.r ?? 0.15), y + rnd() * (o.h ?? 0.2), z + dz * (o.r ?? 0.15), dx * sp, up * (0.5 + rnd()), dz * sp,
        (o.s0 ?? 0.15) * (0.7 + rnd() * 0.6), (o.s1 ?? 0.6) * (0.7 + rnd() * 0.6), (o.life ?? 1.1) * (0.7 + rnd() * 0.6),
        col[0] * sh, col[1] * sh, col[2] * sh, o.alpha ?? 0.5, o.drag ?? 2.5, o.buoy ?? 0, o.wind ?? 1, o.floor ?? -1e9);
    }
  }
  function floorHit(x, y, z, depth = 10) { return core.cast(x, y + 0.3, z, 0, -1, 0, depth + 0.3); }

  // ---- what a drop does when it lands: a splat stretched along its slide; water leaves a wet mark ----
  core.onDrop = (B, i, hit, impact, vx, vy, vz) => {
    const i3 = i * 3;
    const nx = hit.normal.x; const ny = hit.normal.y; const nz = hit.normal.z;
    if (B.beh[i] === WATER) {
      // now and then a faint wet spot that dries within a couple of seconds
      if (ny > 0.5 && rnd() < 0.15 && level !== 'low') core.decal(hit.point.x, hit.point.y, hit.point.z, nx, ny, nz, 0, 0, 0, 0.04 + rnd() * 0.05, 1, 0.08, 0.1, 0.13, { alpha: 0.16, life: 2.5, ref: hit.ref, grow: 0.1 });
      return;
    }
    if (B.sc[i3] < 0 || ny < -0.5) return;        // nothing sticks to a ceiling
    const r = B.s[i3];
    const v = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
    if (rnd() > Math.min(1, 0.35 + r / 0.05)) return;
    const along = impact / v;                     // 1 = straight on, 0 = grazing
    const stretch = Math.min(3.4, 1 / Math.max(0.3, along));
    const size = Math.min(0.24, r * (2 + impact * 0.22) * (0.8 + rnd() * 0.4));
    const wall = Math.abs(ny) < 0.5;
    const dk = B.glow[i] > 0.1 ? 0.3 : (B.c[i3] < 0.05 && B.c[i3 + 1] < 0.05 ? 0 : 0.55);
    core.decal(hit.point.x, hit.point.y, hit.point.z, nx, ny, nz, vx, vy, vz, size, stretch, B.sc[i3], B.sc[i3 + 1], B.sc[i3 + 2],
      { ref: hit.ref, run: wall ? 0.6 + rnd() * 0.9 : 0, dark: dk, glow: B.glow[i] * 0.7, alpha: 0.96, grow: 0.12 });
    // a hard landing throws a couple of finer drops back up
    if (impact > 6 && rnd() < 0.35) {
      for (let k = 0; k < 2; k++) {
        const d = dirIn(nx, ny, nz, 1.1, 0);
        const sp = impact * 0.18;
        const j = drop('blood', null, hit.point.x + nx * 0.03, hit.point.y + ny * 0.03, hit.point.z + nz * 0.03, d.x * sp + vx * 0.2, d.y * sp, d.z * sp + vz * 0.2, r * 0.45);
        if (j >= 0) { B.c[j * 3] = B.c[i3]; B.c[j * 3 + 1] = B.c[i3 + 1]; B.c[j * 3 + 2] = B.c[i3 + 2]; B.sc[j * 3] = B.sc[i3]; B.sc[j * 3 + 1] = B.sc[i3 + 1]; B.sc[j * 3 + 2] = B.sc[i3 + 2]; B.glow[j] = B.glow[i]; }
      }
    }
  };
  // glass hit hard breaks into smaller slivers
  core.onShatter = (B, i, impact, nx, ny, nz) => {
    const i3 = i * 3;
    const n = 2 + (rnd() < 0.5 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const d = dirIn(nx, ny, nz, 1.2, 0);
      const sp = impact * (0.15 + rnd() * 0.2);
      resetS();
      S.x = B.p[i3] + nx * 0.02; S.y = B.p[i3 + 1] + ny * 0.02; S.z = B.p[i3 + 2] + nz * 0.02;
      S.vx = B.v[i3] * 0.3 + d.x * sp; S.vy = Math.abs(B.v[i3 + 1]) * 0.2 + d.y * sp; S.vz = B.v[i3 + 2] * 0.3 + d.z * sp;
      S.size = B.s[i3] * (0.45 + rnd() * 0.15); S.r = B.c[i3]; S.g = B.c[i3 + 1]; S.b = B.c[i3 + 2];
      S.glow = B.glow[i]; S.cool = B.cool[i]; S.e = B.e[i]; S.mu = B.mu[i]; S.density = 2.5; S.sound = B.sound[i];
      S.life = Math.max(1, B.life[i] - B.age[i]); S.gen = 1; S.thick = 0.6;
      core.body('glass', S);
    }
    return true;
  };
  // ---- splashes: entering water, by mass and speed ----
  let splashT = 0; let splashesThis = 0;
  function splash(x, top, z, mass, speed, kind = 'body') {
    const k = amount(x, top, z);
    if (!k) return;
    if (kind === 'drop') {
      if (splashesThis++ > 6) return;
      if (rnd() < 0.5) core.ring(x, top + 0.01, z, 0.02, 0.14 + rnd() * 0.08, 0.45, 0.3);
      return;
    }
    // s: how big; a pebble ~0.1, a hero wading in ~0.3, Vera dropping in ~1, Brick from a height 2 (the cap)
    const s = Math.max(0.08, Math.min(2, Math.cbrt(Math.max(0.01, mass)) * speed / 9));
    // the crown: beads thrown up and out from the rim of the hole (up to ~1 m high for the biggest)
    const n = N(Math.min(56, 4 + 24 * s), k);
    const r0 = 0.06 + 0.14 * s;
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.2832; const out = (0.6 + 1.5 * s) * (0.5 + rnd() * 0.8); const up = (1.2 + 2.6 * s) * (0.55 + rnd() * 0.7);
      waterDrop(x + Math.cos(a) * r0, top + 0.02, z + Math.sin(a) * r0, Math.cos(a) * out, up, Math.sin(a) * out, 0.008 + rnd() * (0.008 + 0.005 * s));
    }
    if (s > 0.9) {
      // the column that rises back out of the hole
      const m = N(3 + 4 * s, k);
      for (let i = 0; i < m; i++) waterDrop(x + (rnd() - 0.5) * 0.08, top + 0.03, z + (rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.6, 2.6 + 1.6 * s + rnd() * 1.5, (rnd() - 0.5) * 0.6, 0.012 + rnd() * 0.01);
    }
    // ripples: soft rings that spread and are gone within a second
    const r1 = 0.3 + 0.55 * s;
    core.ring(x, top + 0.012, z, 0.06, r1, 0.6 + 0.2 * s, 0.5);
    if (s > 0.45) core.ring(x, top + 0.012, z, 0.04, r1 * 0.65, 0.6, 0.35, 0.85, 0.95, 1, 0.12);
    if (s > 1.2) core.ring(x, top + 0.012, z, 0.05, r1 * 1.3, 0.9, 0.25, 0.85, 0.95, 1, 0.28);
    // a little foam: faint and quick
    puffs(N(2 + 5 * s, k), x, top + 0.04, z, '#f4fbff', { speed: 0.4 + 0.5 * s, up: 0.25, s0: 0.08, s1: 0.22 + 0.2 * s, life: 0.6, alpha: 0.32, r: 0.15 * s, drag: 3, floor: top + 0.02 });
    if (sfx && splashT <= 0 && core.near(x, top, z, 18)) { splashT = 0.12; sfx.noise(0.12 + 0.18 * Math.min(1.5, s), 0.015 + 0.03 * Math.min(1.5, s), 1500); }
  }
  core.onSplash = (x, y, z, mass, speed, kind) => splash(x, y, z, mass, speed, kind);

  // ---- impact sounds (rate-limited): metal clinks, brass rings, glass tinkles, stones knock ----
  let clinkN = 0;
  function clink(kind, impact) {
    if (!sfx || clinkN > 10) return;
    clinkN++;
    const v = Math.min(1, impact / 8);
    if (kind === 1) sfx.tone(1500 + rnd() * 900, 0.05, 'triangle', 0.008 + 0.012 * v);
    else if (kind === 2) sfx.tone(2700 + rnd() * 700, 0.04, 'sine', 0.007 + 0.01 * v);
    else if (kind === 3) sfx.tone(3300 + rnd() * 1600, 0.06, 'sine', 0.006 + 0.01 * v);
    else if (kind === 4) sfx.noise(0.035, 0.008 + 0.012 * v, 700);
  }

  // ---- scheduled bits (pause-safe: they run on the game clock) ----
  const T = [];
  const later = (t, fn) => { T.push({ t, fn }); };

  const lookOf = (type, variant, boss) => LOOK[variant] || LOOK[type] || (boss ? LOOK.warden : LOOK.crawler);
  const howOf = (o) => HOW[(o && (o.how === 'zap' || o.how === 'blast' ? o.weapon || o.how : o.how)) || 'blaster'] || HOW[(o && o.weapon) || 'blaster'] || HOW.blaster;

  // ---- creatures ----
  function organic(L, x, y, z, dir, H, k, floor, size = 1) {
    const cy = y + (L.h || 0.4) * size;
    let dx = dir ? dir.x : 0; let dy = dir ? dir.y : 0; let dz = dir ? dir.z : 0;
    if (!dir || H.radial) { dx = 0; dy = 1; dz = 0; }
    const frozen = !!H.frozen; const burn = H.burn || 0;
    const fl = { floor };
    if (blood) {
      const nd = N(L.drops * H.power * (frozen ? 0.35 : 1), k);
      for (let i = 0; i < nd; i++) {
        const along = !H.radial && dir && rnd() < 0.72;
        const d = along ? dirIn(dx, dy * 0.4, dz, H.cone, 0.25) : dirIn(0, 1, 0, 3.2, 0.6);
        const sp = (along ? 3.2 + rnd() * 5.5 : 1.5 + rnd() * 3.5) * H.speed * (frozen ? 0.5 : 1) * (H.flat ? 0.8 : 1);
        const vy = H.flat ? Math.abs(d.y) * sp * 0.35 + 0.8 : d.y * sp + 1.2;
        const hex = burn > 0.5 && rnd() < 0.4 ? '#3a0a08' : L.blood;
        drop('blood', hex, x + (rnd() - 0.5) * 0.25 * size, cy + (rnd() - 0.5) * 0.2, z + (rnd() - 0.5) * 0.25 * size, d.x * sp, vy, d.z * sp, (0.022 + rnd() * 0.035) * Math.min(1.6, size), { ...fl, splat: L.blood });
      }
      // a fine pink mist hangs a moment and drifts with the wind
      puffs(N(4 + 4 * H.power, k), x, cy, z, L.blood, { speed: 1.2 * H.speed, up: 0.4, s0: 0.12, s1: 0.5 * size, life: 0.9, alpha: 0.32, drag: 3, dir: !H.radial && dir ? { x: dx, y: 0, z: dz } : null, cone: 0.7, wind: 1.2 });
      // the pool spreads out under the body
      const h = floorHit(x, y + 0.2, z, 3);
      if (h && h.normal.y > 0.6) {
        const pc = lin(L.blood);
        core.decal(h.point.x, h.point.y, h.point.z, 0, 1, 0, dx, 0, dz, L.pool * size * (0.85 + 0.15 * H.power), 1.15, pc[0] * 0.78, pc[1] * 0.78, pc[2] * 0.78,
          { ref: h.ref, grow: 3.2, dark: 0.55, life: core.quality.decal * 1.4, alpha: 0.97 });
      }
    } else {
      // no blood: sparks and dust instead
      const ns = N(16 * H.power, k);
      for (let i = 0; i < ns; i++) { const d = dirIn(dx || 0, 0.5, dz || 0, dir && !H.radial ? H.cone + 0.4 : 3.2, 0.6); const sp = 2.5 + rnd() * 4.5; spark(x, cy, z, d.x * sp, d.y * sp + 1, d.z * sp, rnd() < 0.5 ? '#ffd27a' : '#e879f9', fl); }
      puffs(N(10 * size, k), x, cy - 0.1, z, '#8c8496', { speed: 1.4, up: 0.6, s0: 0.2, s1: 0.75 * size, life: 1.3, alpha: 0.45, drag: 2.2, buoy: 0.3 });
    }
    // shell chips (ash grey and fewer with blood off)
    const nc = N(L.chunks * Math.sqrt(H.power) * (blood ? 1 : 0.6), k);
    for (let i = 0; i < nc; i++) {
      const d = H.radial || !dir ? dirIn(0, 1, 0, 3.2, 0.5) : dirIn(dx, dy * 0.4, dz, H.cone + 0.5, 0.4);
      const sp = (2 + rnd() * 4) * H.speed;
      const o = { floor, col: blood ? pick(L.shell) : pick(MAT.ash.cols) };
      if (frozen) o.col = pick(['#bfe6f7', '#9fd4ec', pick(L.shell)]);
      piece(frozen ? (rnd() < 0.5 ? 'ice' : 'stone') : 'stone', x + (rnd() - 0.5) * 0.3 * size, cy, z + (rnd() - 0.5) * 0.3 * size, d.x * sp, Math.abs(d.y) * sp + 1.5, d.z * sp,
        L.size * size * (0.5 + rnd() * 0.8), o);
    }
    if (frozen) {
      // a frozen body shatters: ice slivers everywhere
      const ni = N(12 * H.power * size, k);
      for (let i = 0; i < ni; i++) { const d = dirIn(dx, 0.3, dz, 1.6, 0.6); const sp = 2 + rnd() * 4; piece('ice', x, cy, z, d.x * sp, d.y * sp + 1.5, d.z * sp, 0.05 + rnd() * 0.08, { floor }); }
      puffs(N(6, k), x, cy, z, '#e6f6ff', { speed: 1, up: 0.4, s0: 0.15, s1: 0.6, life: 1, alpha: 0.4 });
    }
    if (burn > 0.5) puffs(N(5 * burn, k), x, cy, z, '#2d2d33', { speed: 0.5, up: 1.2, s0: 0.2, s1: 0.8, life: 1.6, alpha: 0.45, buoy: 1.1, drag: 1.5 });
  }

  // ---- machines ----
  function machine(L, x, y, z, dir, H, k, floor, size = 1) {
    const cy = y + (L.h || 0) * size;
    const dx = dir && !H.radial ? dir.x : 0; const dz = dir && !H.radial ? dir.z : 0;
    const fl = { floor };
    // plates and panels
    const nc = N(L.chunks * Math.sqrt(H.power), k);
    for (let i = 0; i < nc; i++) {
      const d = dx || dz ? dirIn(dx, 0.3, dz, H.cone + 0.8, 0.5) : dirIn(0, 1, 0, 3.2, 0.5);
      const sp = (2.2 + rnd() * 4.5) * H.speed;
      piece('metal', x + (rnd() - 0.5) * 0.3 * size, cy + (rnd() - 0.3) * 0.3 * size, z + (rnd() - 0.5) * 0.3 * size, d.x * sp, Math.abs(d.y) * sp + 2, d.z * sp,
        L.size * size * (0.5 + rnd() * 0.9), { floor, col: pick(L.plates), spin: 18 });
    }
    // bolts and nuts
    for (let i = 0, n = N(6 * H.power, k); i < n; i++) { const d = dirIn(0, 1, 0, 3.2, 0.6); const sp = 2 + rnd() * 4; piece('bolt', x, cy, z, d.x * sp, d.y * sp + 2, d.z * sp, 0.03 + rnd() * 0.025, { floor, spin: 30 }); }
    // the lens: glowing glass that cools as it falls
    for (let i = 0, n = N(L.glass, k); i < n; i++) {
      const d = dirIn(dx, 0.4, dz, dx || dz ? H.cone + 0.6 : 3.2, 0.5); const sp = 2 + rnd() * 4.5;
      piece(L.crystal ? 'crystal' : 'glass', x, cy + 0.1, z, d.x * sp, Math.abs(d.y) * sp + 1.8, d.z * sp, (0.04 + rnd() * 0.07) * size, { floor, col: L.crystal ? null : L.lens, glow: L.crystal ? 0.9 : 0.8, cool: L.crystal ? 0.05 : 0.6 });
    }
    // sparks
    for (let i = 0, n = N(L.sparks * H.power, k); i < n; i++) { const d = dirIn(dx, 0.6, dz, dx || dz ? H.cone + 0.9 : 3.2, 0.8); const sp = 4 + rnd() * 7; spark(x, cy, z, d.x * sp, d.y * sp + 1.5, d.z * sp, rnd() < 0.3 ? '#fff1c4' : '#ffb347', fl); }
    // oil and coolant
    if (L.oil) {
      for (let i = 0, n = N(L.oil * Math.sqrt(H.power), k); i < n; i++) {
        const cool = L.coolant ? rnd() < 0.5 : rnd() < 0.28;
        const d = dirIn(dx, 0.5, dz, 2.2, 0.6); const sp = 1 + rnd() * 3;
        drop(cool ? 'coolant' : 'oil', cool ? (L.coolant || LIQ.coolant.col) : null, x, cy, z, d.x * sp, Math.abs(d.y) * sp + 1, d.z * sp, 0.025 + rnd() * 0.03, fl);
      }
      // a dark stain where it comes down
      const h = floorHit(x, cy, z, 8);
      if (h && h.normal.y > 0.6) core.decal(h.point.x, h.point.y, h.point.z, 0, 1, 0, 0, 0, 0, (0.45 + rnd() * 0.25) * size, 1.1, ...lin('#0b0b0e'), { ref: h.ref, grow: 1.8, alpha: 0.9, life: core.quality.decal * 1.2 });
      // and it keeps dripping from the wreck for a moment
      for (let j = 1; j <= 3; j++) later(0.25 * j + rnd() * 0.2, () => drop('oil', null, x + (rnd() - 0.5) * 0.3, cy - 0.1, z + (rnd() - 0.5) * 0.3, 0, -0.5, 0, 0.03, fl));
    }
    puffs(N(7 * size, k), x, cy, z, '#2e2e34', { speed: 0.6, up: 1.3, s0: 0.2, s1: 0.85 * size, life: 1.8, alpha: 0.5, buoy: 1.2, drag: 1.5 });
    if (H.burn) puffs(N(4, k), x, cy, z, '#ff9a3d', { speed: 0.8, up: 1, s0: 0.15, s1: 0.4, life: 0.5, alpha: 0.5, buoy: 1 });
    fx.burst?.(new THREE.Vector3(x, cy + 0.2, z), '#ffd27a', 14, 5);
    if (L.smoulder) {
      // a burning wreck: smoke and the odd spark for a few seconds
      for (let j = 0; j < 12; j++) later(0.3 + j * 0.25, () => { if (!core.near(x, y, z, 40)) return; puffs(1, x, cy + 0.3, z, '#26262b', { speed: 0.3, up: 1.4, s0: 0.25, s1: 1.1, life: 2.2, alpha: 0.42, buoy: 1.5, drag: 1.2, wind: 1.3 }); if (rnd() < 0.4) spark(x, cy + 0.3, z, (rnd() - 0.5) * 2, 2 + rnd() * 2, (rnd() - 0.5) * 2, '#ffb347'); });
    }
  }

  // ---- bosses come apart in stages: cracks, pops all over the body, then the big one ----
  function bossKill(L, x, y, z, dir, H) {
    const R0 = L.r || 1.8;
    const hit = floorHit(x, y, z, 12);
    const floor = hit ? hit.point.y : y - 3;
    const k = Math.max(0.4, amount(x, y, z));
    const pop = (sz) => {
      const a = rnd() * 6.2832; const b = (rnd() - 0.3) * 1.2;
      const px = x + Math.cos(a) * R0 * 0.7; const py = y + b * R0 * 0.5; const pz = z + Math.sin(a) * R0 * 0.7;
      const out = { x: Math.cos(a), y: 0.3, z: Math.sin(a) };
      const h2 = { power: 0.5 * sz, cone: 0.9, speed: 1.1 };
      if (L.organic) organic(L, px, py - 0.4, pz, out, h2, k * 0.6, floor, 0.9);
      else machine(L, px, py, pz, out, h2, k * 0.5, floor, 0.9);
      fx.burst?.(new THREE.Vector3(px, py, pz), L.lens || L.blood || '#ffd27a', 18, 5);
      if (sfx && core.near(x, y, z, 50)) sfx.noise(0.25, 0.05, 900);
    };
    // 1: the shell cracks, light leaks
    for (let i = 0, n = N(30, k); i < n; i++) { const d = dirIn(0, 1, 0, 3.2, 0.4); const sp = 3 + rnd() * 5; spark(x + d.x * R0 * 0.6, y + d.y * R0 * 0.4, z + d.z * R0 * 0.6, d.x * sp, d.y * sp + 2, d.z * sp, L.lens || '#ffd27a'); }
    // 2: pops all over the body
    for (let j = 0; j < 5; j++) later(0.3 + j * 0.32 + rnd() * 0.1, () => pop(1 + j * 0.15));
    // 3: the break-up — everything outward, a wave that kicks all loose debris, a column of smoke
    later(2.0, () => {
      const H2 = { power: 1.6, cone: 3.2, speed: 1.5, radial: true };
      if (L.organic) organic(L, x, y - 0.6, z, null, H2, k, floor, 2.2);
      else machine(L, x, y, z, null, H2, k, floor, 2.4);
      // big armour plates
      for (let i = 0, n = N(L.chunks * 0.5, k); i < n; i++) {
        const d = dirIn(0, 1, 0, 3.2, 0.3); const sp = 4 + rnd() * 6;
        const mat = L.ice ? (rnd() < 0.6 ? 'ice' : 'stone') : L.crystal ? 'crystal' : L.organic ? 'stone' : 'metal';
        piece(mat, x + d.x * R0 * 0.5, y + d.y * R0 * 0.4, z + d.z * R0 * 0.5, d.x * sp, Math.abs(d.y) * sp + 3, d.z * sp, (0.22 + rnd() * 0.3), { floor, col: L.ice && mat === 'ice' ? null : pick(L.shell || L.plates), glow: L.crystal ? 1 : 0, life: 10 + rnd() * 4, spin: 9 });
      }
      if (L.crystal || L.ice) for (let i = 0, n = N(L.glass || 40, k); i < n; i++) { const d = dirIn(0, 1, 0, 3.2, 0.5); const sp = 4 + rnd() * 7; piece(L.crystal ? 'crystal' : 'ice', x, y, z, d.x * sp, Math.abs(d.y) * sp + 3, d.z * sp, 0.06 + rnd() * 0.14, { floor, glow: L.crystal ? 1 : 0.15, life: 9 + rnd() * 3 }); }
      if (L.liq === 'ichor') for (let i = 0, n = N(40, k); i < n; i++) { const d = dirIn(0, 1, 0, 3.2, 0.5); const sp = 2 + rnd() * 5; drop('ichor', null, x, y, z, d.x * sp, Math.abs(d.y) * sp + 2, d.z * sp, 0.03 + rnd() * 0.03, { floor }); }
      core.impulse(x, floor, z, 9, 9, 0.7);
      fx.shockwave?.(new THREE.Vector3(x, floor + 0.05, z), L.lens || '#ffb347', 6);
      fx.burst?.(new THREE.Vector3(x, y, z), L.lens || '#ffd27a', 60, 9);
      puffs(N(18, k), x, floor + 0.2, z, L.ice ? '#eef8ff' : dustCol, { speed: 4, up: 0.4, s0: 0.4, s1: 1.6, life: 2, alpha: 0.5, r: R0, drag: 1.6 });
      if (sfx && core.near(x, y, z, 60)) { sfx.noise(0.9, 0.12, 600); sfx.tone(60, 0.8, 'sine', 0.08, 30); }
      for (let j = 0; j < 16; j++) later(0.2 + j * 0.3, () => puffs(1, x + (rnd() - 0.5) * R0, floor + 0.4, z + (rnd() - 0.5) * R0, L.organic && !L.ice ? '#3a2a28' : '#2a2a30', { speed: 0.4, up: 1.6, s0: 0.5, s1: 2, life: 3, alpha: 0.4, buoy: 1.6, drag: 1, wind: 1.4 }));
    });
  }

  // ---- surfaces: what a foot (or a pound) kicks up ----
  function groundKind(h) {
    const m = String((h && h.ref && h.ref.src && h.ref.src.m) || '');
    if (theme === 'ice' && (m === 'sand' || m === 'snow' || m === '')) return 'snow';
    if (m === 'ice') return 'ice';
    if (m === 'metal' || m === 'neon' || m.startsWith('glow')) return 'metal';
    if (rainy && (m === 'grass' || m === 'rock' || m === 'stone' || m === 'sand' || m === '')) return 'wet';
    if (m === 'lava-rock') return 'ash';
    return 'dust';
  }
  const DUST = { sand: '#d8c8a0', rock: '#8c8780', stone: '#a8a29a', grass: '#9a8a6a', wood: '#8b6a45', 'lava-rock': '#4a3a36', crystal: '#c4b5fd' };
  function kickUp(x, y, z, strength, h, k, radial = false) {
    const kind = groundKind(h);
    const m = String((h && h.ref && h.ref.src && h.ref.src.m) || '');
    const s = Math.min(3, strength);
    if (kind === 'snow') {
      puffs(N(6 + 10 * s, k), x, y + 0.05, z, '#f4fbff', { speed: 1.2 + 1.6 * s, up: 0.6 + 0.4 * s, s0: 0.15, s1: 0.45 + 0.35 * s, life: 1.2, alpha: 0.6, drag: 2.6, wind: 1.3 });
      for (let i = 0, n = N(3 + 6 * s, k); i < n; i++) { const a = rnd() * 6.2832; const sp = 1 + rnd() * 2 * s; piece('snow', x + Math.cos(a) * 0.2, y + 0.06, z + Math.sin(a) * 0.2, Math.cos(a) * sp, 1.5 + rnd() * 2 * s, Math.sin(a) * sp, 0.04 + rnd() * 0.05, { life: 1.6 + rnd(), floor: y }); }
    } else if (kind === 'wet') {
      for (let i = 0, n = N(5 + 12 * s, k); i < n; i++) { const a = rnd() * 6.2832; const sp = 0.8 + rnd() * 1.6 * s; waterDrop(x + Math.cos(a) * 0.15, y + 0.04, z + Math.sin(a) * 0.15, Math.cos(a) * sp, 1.4 + rnd() * 1.8 * s, Math.sin(a) * sp, 0.006 + rnd() * 0.01); }
      core.ring(x, y + 0.01, z, 0.04, 0.25 + 0.3 * s, 0.55, 0.3);
      puffs(N(2 + 3 * s, k), x, y + 0.05, z, '#dfeef8', { speed: 0.6 * s, up: 0.2, s0: 0.08, s1: 0.3, life: 0.6, alpha: 0.25 });
    } else if (kind === 'ice') {
      for (let i = 0, n = N(3 + 6 * s, k); i < n; i++) { const a = rnd() * 6.2832; const sp = 1 + rnd() * 2.5 * s; piece('ice', x + Math.cos(a) * 0.2, y + 0.05, z + Math.sin(a) * 0.2, Math.cos(a) * sp, 1.2 + rnd() * 2 * s, Math.sin(a) * sp, 0.03 + rnd() * 0.04, { life: 2 + rnd(), floor: y }); }
      puffs(N(4 + 6 * s, k), x, y + 0.05, z, '#eaf8ff', { speed: 1 + s, up: 0.3, s0: 0.1, s1: 0.4 + 0.2 * s, life: 0.9, alpha: 0.45 });
    } else if (kind === 'metal') {
      puffs(N(3 + 5 * s, k), x, y + 0.05, z, dustCol, { speed: 1 + 1.2 * s, up: 0.3, s0: 0.12, s1: 0.5 + 0.3 * s, life: 0.8, alpha: 0.35 });
      if (s > 1.2) for (let i = 0, n = N(4 * s, k); i < n; i++) { const a = rnd() * 6.2832; const sp = 2 + rnd() * 3; spark(x + Math.cos(a) * 0.3, y + 0.05, z + Math.sin(a) * 0.3, Math.cos(a) * sp, 1 + rnd() * 2, Math.sin(a) * sp); }
    } else {
      const col = kind === 'ash' ? '#4a3a36' : DUST[m] || null;
      puffs(N(5 + 9 * s, k), x, y + 0.05, z, col ? lin(col) : dustCol, { speed: 1.2 + 1.6 * s, up: 0.45, s0: 0.15, s1: 0.55 + 0.4 * s, life: 1.1 + 0.3 * s, alpha: 0.5, drag: 2.4, r: 0.25 });
      if (s > 0.9) for (let i = 0, n = N(2 + 5 * (s - 0.9), k); i < n; i++) { const a = rnd() * 6.2832; const sp = 1.5 + rnd() * 2.5 * s; piece(m === 'wood' ? 'wood' : 'rock', x + Math.cos(a) * 0.3, y + 0.06, z + Math.sin(a) * 0.3, Math.cos(a) * sp, 1.5 + rnd() * 2.5 * s, Math.sin(a) * sp, 0.03 + rnd() * 0.05, { life: 2.5 + rnd() * 2, floor: y, col: m === 'wood' ? null : DUST[m] }); }
      if (kind === 'ash') for (let i = 0, n = N(3 * s, k); i < n; i++) spark(x, y + 0.1, z, (rnd() - 0.5) * 3, 1 + rnd() * 2, (rnd() - 0.5) * 3, '#ff7a1a');
    }
    if (radial) core.ring(x, y + 0.02, z, 0.2, 1.5 + s, 0.5, kind === 'snow' || kind === 'wet' || kind === 'ice' ? 0.5 : 0.25, 1, 0.95, 0.9);
  }

  // ---- heroes and enemies wading into water or under a waterfall ----
  const wetState = new Map();
  const tmpP = new THREE.Vector3();
  function trackWater(dt) {
    if (!core.waters.length && !core.sheets.length) return;
    const list = typeof heroes === 'function' ? heroes() : heroes;
    if (list) {
      for (const hh of list) {
        if (!hh || !hh.body || hh.alive === false) continue;
        const b = hh.body; const m = HERO_MASS[hh.id] || 1.2;
        trackOne(hh, b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.vel.y, b.vel.z, m, (hh.S && hh.S.height) || 1.5, dt);
      }
    }
    const en = world && world.debug && world.debug.enemies;
    if (en) for (const e of en) if (e && e.alive && !e.boss && e.type !== 'warden') trackOne(e, e.x, e.y, e.z, e.body ? e.body.vel.x : 0, e.body ? e.body.vel.y : -2, e.body ? e.body.vel.z : 0, (LOOK[e.variant] || LOOK[e.type] || LOOK.crawler).mass / 20, 0.7, dt);
  }
  function trackOne(key, x, y, z, vx, vy, vz, mass, height, dt) {
    let st = wetState.get(key);
    if (!st) { st = { pool: false, sheet: false, t: 0 }; wetState.set(key, st); }
    const top = core.waterTop(x, z);
    const inPool = top !== null && y < top;
    const sh = core.sheetAt(x, y + height * 0.6, z);
    if (inPool && !st.pool) splash(x, top, z, mass, Math.max(1.5, Math.abs(vy) + 0.4 * Math.hypot(vx, vz)));
    if (sh && !st.sheet) splash(x, y + height * 0.8, z, mass, 7, 'body');
    st.t -= dt;
    if (st.t <= 0) {
      // wading: little splashes at the feet; under a waterfall: water bursting off the head and shoulders
      if (inPool && Math.hypot(vx, vz) > 1.2) { st.t = 0.2 + rnd() * 0.08; splash(x + vx * 0.08, top, z + vz * 0.08, mass * 0.25, 2 + Math.hypot(vx, vz) * 0.3); }
      if (sh) {
        st.t = 0.06;
        const k = amount(x, y, z);
        for (let i = 0, n = N(3 + 2 * mass, k); i < n; i++) { const a = rnd() * 6.2832; const out = 1 + rnd() * 2; waterDrop(x + Math.cos(a) * 0.2, y + height + 0.05, z + Math.sin(a) * 0.2, Math.cos(a) * out + sh.nx * 1.5, 0.5 + rnd() * 1.5, Math.sin(a) * out + sh.nz * 1.5, 0.007 + rnd() * 0.01); }
      }
    }
    st.pool = inPool; st.sheet = !!sh;
  }

  // ---- the API ----
  const ctr = new THREE.Vector3();
  const api = {
    core,
    get blood() { return blood; },
    get level() { return level; },
    get pref() { return pref; },
    // an enemy is destroyed at pos (its feet); dir = the killing shot; o = { how, weapon, at (blast centre), pos }
    kill(pos, type, variant, boss, dir, o = null) {
      if (!pos) return;
      const L = lookOf(type, variant, boss || type === 'warden');
      const H0 = howOf(o);
      if (o && o.how === 'fall') return;          // fell out of the world: nothing to see
      let d = dir;
      let H = H0;
      // an explosion blows it away from the blast; a crushing kill spreads flat
      if (o && o.at && (o.weapon === 'nova' || o.how === 'blast')) {
        ctr.set(pos.x - o.at.x, 0.6, pos.z - o.at.z);
        if (ctr.lengthSq() > 0.04) { ctr.normalize(); d = ctr; H = { ...H0, radial: false, cone: 1.1 }; }
      }
      if (L.boss) { bossKill(L, pos.x, (o && o.pos ? o.pos.y : pos.y), pos.z, d, H); return; }
      const k = amount(pos.x, pos.y, pos.z);
      if (!k) return;
      const hit = floorHit(pos.x, pos.y + 0.3, pos.z, 6);
      const floor = hit ? hit.point.y : pos.y - 30;
      if (L.organic) organic(L, pos.x, pos.y, pos.z, d, H, k, floor, L === LOOK.brute ? 1.3 : 1);
      else machine(L, pos.x, type === 'sentry' && o && o.pos ? o.pos.y : pos.y, pos.z, d, H, k, floor, 1);
      if (o && (o.how === 'pound' || o.how === 'crate')) kickUp(pos.x, floor, pos.z, 1.2, hit, k, false);
    },
    // a hit that does not kill: a small burst along the shot
    hit(pos, type, variant, dir, weapon) {
      if (!pos) return;
      const boss = !!LOOK[type] && LOOK[type].boss;
      const L = lookOf(type, variant, boss);
      const H = HOW[weapon] || HOW.blaster;
      const k = amount(pos.x, pos.y, pos.z);
      if (!k) return;
      const big = boss ? 2.2 : 1;
      const dx = dir ? dir.x : 0; const dy = dir ? dir.y : 0; const dz = dir ? dir.z : 0;
      const fl = { floor: pos.y - 30 };
      if (L.organic && blood) {
        for (let i = 0, n = N((8 + 6 * H.power) * big * (H.frozen ? 0.4 : 1), k); i < n; i++) {
          const d = rnd() < 0.75 ? dirIn(dx, dy * 0.4, dz, H.cone * 0.8, 0.2) : dirIn(-dx, 0.3, -dz, 0.9, 0.3);
          const sp = (2.5 + rnd() * 4) * H.speed;
          drop('blood', L.blood, pos.x, pos.y, pos.z, d.x * sp, d.y * sp + 1, d.z * sp, 0.018 + rnd() * 0.025, { ...fl, splat: L.blood });
        }
        puffs(N(2 * big, k), pos.x, pos.y, pos.z, L.blood, { speed: 1, up: 0.3, s0: 0.08, s1: 0.32 * big, life: 0.7, alpha: 0.3, dir: { x: dx, y: 0, z: dz }, cone: 0.6 });
        if (rnd() < 0.5) piece('stone', pos.x, pos.y, pos.z, dx * 2 + (rnd() - 0.5), 2, dz * 2 + (rnd() - 0.5), L.size * 0.5, { col: pick(L.shell) });
        if (L.ice && rnd() < 0.7) for (let i = 0; i < 3; i++) piece('ice', pos.x, pos.y, pos.z, -dx * 2 + (rnd() - 0.5) * 2, 2 + rnd() * 2, -dz * 2 + (rnd() - 0.5) * 2, 0.06 + rnd() * 0.06);
      } else if (L.organic) {
        for (let i = 0, n = N(6 * big, k); i < n; i++) { const d = dirIn(-dx, 0.4, -dz, 1.2, 0.5); const sp = 2 + rnd() * 3; spark(pos.x, pos.y, pos.z, d.x * sp, d.y * sp + 1, d.z * sp, '#ffd27a'); }
        puffs(N(2, k), pos.x, pos.y, pos.z, '#8c8496', { speed: 0.8, up: 0.4, s0: 0.1, s1: 0.35, life: 0.8, alpha: 0.35 });
      } else {
        // a ricochet: sparks fly back off the armour, a chip of plate, maybe lens glass
        for (let i = 0, n = N((8 + 4 * H.power) * big, k); i < n; i++) { const d = dirIn(-dx, 0.5, -dz, 1.3, 0.5); const sp = 3 + rnd() * 5; spark(pos.x, pos.y, pos.z, d.x * sp, d.y * sp + 1, d.z * sp, rnd() < 0.3 ? '#fff1c4' : '#ffb347'); }
        if (rnd() < 0.7) piece(L.crystal ? 'crystal' : 'metal', pos.x, pos.y, pos.z, -dx * 2 + (rnd() - 0.5) * 2, 2 + rnd() * 2, -dz * 2 + (rnd() - 0.5) * 2, (L.crystal ? 0.06 : 0.07) * big, { col: L.crystal ? null : pick(L.plates), glow: L.crystal ? 1 : 0 });
        if (!L.crystal && rnd() < 0.3 * big) piece('glass', pos.x, pos.y, pos.z, (rnd() - 0.5) * 3, 2 + rnd() * 2, (rnd() - 0.5) * 3, 0.04, { col: L.lens, glow: 0.6, cool: 0.8 });
        if (L.oil && rnd() < 0.4 * big) drop(L.coolant ? 'coolant' : 'oil', L.coolant || null, pos.x, pos.y, pos.z, (rnd() - 0.5) * 2, 1, (rnd() - 0.5) * 2, 0.025);
        if (boss) puffs(N(2, k), pos.x, pos.y, pos.z, '#2e2e34', { speed: 0.5, up: 1, s0: 0.2, s1: 0.7, life: 1.4, alpha: 0.4, buoy: 1 });
      }
    },
    // a spent casing thrown out of the gun's right side (yaw: the way the gun points)
    casing(pos, yaw, hex = '#d4a24a') {
      if (!pos || !amount(pos.x, pos.y, pos.z)) return;
      const rx = -Math.cos(yaw); const rz = Math.sin(yaw);       // the shooter's right
      const sp = 1.6 + rnd() * 1.2;
      resetS();
      const col = lin(hex);
      S.x = pos.x; S.y = pos.y; S.z = pos.z; S.vx = rx * sp - Math.sin(yaw) * 0.6; S.vy = 2.2 + rnd() * 1.4; S.vz = rz * sp - Math.cos(yaw) * 0.6;
      S.size = 0.034; S.thick = 0.9; S.r = col[0]; S.g = col[1]; S.b = col[2]; S.density = 8.5; S.e = 0.55; S.mu = 0.3; S.sound = 2; S.spin = 40; S.flat = 0.25;
      S.life = level === 'low' ? 3 : level === 'medium' ? 5 : 8; S.fade = 0.6; S.glow = 0.05;
      core.body('chunk', S);
    },
    // a solid thing breaks: pos = its centre, size = [sx, sy, sz] (m), material, dir (optional push), core glow
    shatter(pos, { size = [1, 1, 1], material = 'stone', dir = null, power = 1, ember = 0 } = {}) {
      if (!pos) return;
      const k = amount(pos.x, pos.y, pos.z);
      if (!k) return;
      const [sx, sy, sz] = size;
      const vol = Math.max(0.05, sx * sy * sz);
      const n = N(Math.min(64, 12 + vol * 7), k);
      const piecesSize = Math.cbrt(vol / Math.max(8, n)) * 1.4;
      const mat = MAT[material] ? material : 'stone';
      const hit = floorHit(pos.x, pos.y, pos.z, sy + 6);
      const floor = hit ? hit.point.y : pos.y - sy;
      for (let i = 0; i < n; i++) {
        const px = pos.x + (rnd() - 0.5) * sx * 0.9; const py = pos.y + (rnd() - 0.2) * sy * 0.6; const pz = pos.z + (rnd() - 0.5) * sz * 0.9;
        let ox = px - pos.x; let oz = pz - pos.z; const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
        const sp = (1.5 + rnd() * 3.5) * power;
        const glow = ember && rnd() < ember ? 1.6 : 0;
        piece(mat, px, py, pz, ox * sp + (dir ? dir.x * 2 : 0), (2 + rnd() * 4) * power, oz * sp + (dir ? dir.z * 2 : 0),
          Math.min(0.45, Math.max(0.05, piecesSize * (0.55 + rnd() * 0.8))), { floor, glow, cool: glow ? 0.35 : 0, col: glow ? '#ff9a3d' : null, life: 6 + rnd() * 4 });
      }
      const dcol = mat === 'ice' || mat === 'snow' ? '#eef8ff' : mat === 'crystal' ? '#d8b4fe' : DUST[mat] || '#a8a29a';
      puffs(N(8 + vol * 3, k), pos.x, pos.y, pos.z, dcol, { speed: 1.6 * power, up: 0.5, s0: 0.3, s1: 1.1 + Math.min(1, vol * 0.1), life: 1.8, alpha: 0.5, r: Math.min(sx, sz) * 0.4, h: sy * 0.5, drag: 1.8, buoy: 0.2 });
      core.impulse(pos.x, pos.y, pos.z, Math.max(sx, sz) + 1.5, 4 * power, 0.6);
    },
    splash,
    // a foot comes down at c (x, y, z): two or three small puffs in the colour of the ground, drops on wet ground
    step(c, size) {
      const k = amount(c.x, c.y, c.z);
      if (!k) return;
      const h = floorHit(c.x, c.y + 0.1, c.z, 0.5);
      if (!h) return;
      const kind = groundKind(h);
      if (kind === 'metal' || kind === 'ice') { if (size < 0.3) return; }
      const m = String((h.ref && h.ref.src && h.ref.src.m) || '');
      if (kind === 'wet') { for (let i = 0, n = N(2 + 5 * size, k); i < n; i++) { const a = rnd() * 6.2832; waterDrop(c.x, c.y + 0.03, c.z, Math.cos(a) * 0.8, 1 + rnd(), Math.sin(a) * 0.8, 0.005 + rnd() * 0.006); } return; }
      puffs(N(1.5 + 3 * size, k), c.x, c.y + 0.03, c.z, kind === 'snow' ? '#f4fbff' : kind === 'ash' ? '#4a3a36' : DUST[m] ? lin(DUST[m]) : dustCol, { speed: 0.35 + size, up: 0.25, s0: 0.05 + 0.1 * size, s1: 0.16 + 0.55 * size, life: 0.55 + 0.4 * size, alpha: 0.32, drag: 3, r: 0.05 });
    },
    // a hero lands: speed = how fast it came down (m/s), who = hero id
    land(pos, speed, who) {
      if (!pos || speed < 4) return;
      const k = amount(pos.x, pos.y, pos.z);
      if (!k) return;
      const m = HERO_MASS[who] || 1.2;
      const top = core.waterTop(pos.x, pos.z);
      if (top !== null && pos.y < top + 0.05) { splash(pos.x, top, pos.z, m, speed); return; }
      const h = floorHit(pos.x, pos.y + 0.1, pos.z, 0.6);
      const s = (speed / 12) * Math.sqrt(m);
      kickUp(pos.x, h ? h.point.y : pos.y, pos.z, s, h, k);
      // heavy feet shake the loose bits around them
      if (m > 2 && speed > 8) core.impulse(pos.x, pos.y, pos.z, 1.2 + speed * 0.08, speed * 0.25, 0.8);
    },
    // Brick's ground-pound
    pound(pos, radius = 2, broke = 0) {
      if (!pos) return;
      const k = amount(pos.x, pos.y, pos.z);
      core.impulse(pos.x, pos.y, pos.z, radius * 2.4, 8, 0.75);
      if (!k) return;
      const top = core.waterTop(pos.x, pos.z);
      if (top !== null && pos.y < top + 0.05) { splash(pos.x, top, pos.z, 6, 22); return; }
      const h = floorHit(pos.x, pos.y + 0.1, pos.z, 0.6);
      kickUp(pos.x, h ? h.point.y : pos.y, pos.z, 2.4 + (broke ? 0.4 : 0), h, k, true);
    },
    // an explosion at pos: a scorch mark on the floor, loose debris thrown
    blast(pos, radius = 3) {
      if (!pos) return;
      core.impulse(pos.x, pos.y, pos.z, radius * 2, 10, 0.55);
      const k = amount(pos.x, pos.y, pos.z);
      if (!k) return;
      const h = floorHit(pos.x, pos.y + 0.2, pos.z, radius);
      if (h && h.normal.y > 0.6) {
        core.decal(h.point.x, h.point.y, h.point.z, 0, 1, 0, 0, 0, 0, radius * 0.38, 1, ...lin('#141217'), { ref: h.ref, grow: 0.15, alpha: 0.82, life: core.quality.decal * 1.2 });
        kickUp(h.point.x, h.point.y, h.point.z, 1.6, h, k);
      }
      puffs(N(6, k), pos.x, pos.y, pos.z, '#2a2a30', { speed: 1.5, up: 1.2, s0: 0.3, s1: 1.2, life: 1.8, alpha: 0.45, buoy: 1.2, drag: 1.6 });
    },
    // ---- settings ----
    setBlood(on) { blood = !!on; savePref(BLOOD_KEY, blood ? '1' : '0'); },
    setPref(p, tierNow = tier) { if (!FX_LEVELS.includes(p)) return; pref = p; savePref(FXQ_KEY, p); tier = tierNow; level = resolveFx(pref, tier, touch); core.setQuality(level); },
    setTier(t) { if (t === tier) return; tier = t; const lv = resolveFx(pref, tier, touch); if (lv !== level) { level = lv; core.setQuality(level); } },
    update(dt) {
      if (!(dt > 0)) return;
      splashT -= dt; splashesThis = 0; clinkN = Math.max(0, clinkN - dt * 12);
      for (let i = T.length - 1; i >= 0; i--) { const t = T[i]; t.t -= dt; if (t.t <= 0) { T.splice(i, 1); try { t.fn(); } catch { /* ignore */ } } }
      if (wind) { core.wind.x = wind.x || 0; core.wind.z = wind.z || 0; }
      try { trackWater(dt); } catch { /* ignore */ }
      core.update(dt, camera ? camera.position : null);
    },
    stats: () => core.stats(),
    clear: () => { T.length = 0; core.clear(); },
    dispose() { T.length = 0; wetState.clear(); core.dispose(); },
  };
  return api;
}

// The two settings buttons for the pause menu: blood on/off and the effects quality. They paint themselves in the
// current language (and again on 'neonrift:lang').
export function fxSettingsButtons(debris, { onClick = null } = {}) {
  const mk = (cls) => { const b = document.createElement('button'); b.type = 'button'; b.className = `g-btn ${cls}`; return b; };
  const bBlood = mk('nr-fxbtn nr-fxbtn--blood');
  const bFx = mk('nr-fxbtn nr-fxbtn--fx');
  const LV = { high: { en: 'high', ru: 'высокое' }, medium: { en: 'medium', ru: 'среднее' }, low: { en: 'low', ru: 'низкое' }, auto: { en: 'auto', ru: 'авто' } };
  function paint() {
    if (!debris) { bBlood.hidden = true; bFx.hidden = true; return; }
    bBlood.textContent = debris.blood ? tr({ en: 'Blood: on', ru: 'Кровь: вкл.' }) : tr({ en: 'Blood: off', ru: 'Кровь: выкл.' });
    bBlood.setAttribute('aria-pressed', debris.blood ? 'true' : 'false');
    bBlood.title = tr({ en: 'Blood from creatures. Off: they burst into sparks and dust instead.', ru: 'Кровь у существ. Если выключить — вместо неё искры и пыль.' });
    const lvl = tr(LV[debris.level] || LV.high);
    const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
    const label = debris.pref === 'auto' ? `${cap(tr(LV.auto))} · ${lvl}` : cap(lvl);     // like the Graphics button
    bFx.textContent = `${tr({ en: 'Effects', ru: 'Эффекты' })}: ${label}`;
    bFx.title = tr({ en: 'How many shards, drops and splashes fly (Auto: low on phones).', ru: 'Сколько летит осколков, капель и брызг (авто: на телефоне — низкое).' });
  }
  bBlood.addEventListener('click', () => { if (!debris) return; debris.setBlood(!debris.blood); paint(); onClick?.(); });
  bFx.addEventListener('click', () => { if (!debris) return; debris.setPref(FX_LEVELS[(FX_LEVELS.indexOf(debris.pref) + 1) % FX_LEVELS.length]); paint(); onClick?.(); });
  const onLang = () => paint();
  window.addEventListener('neonrift:lang', onLang);
  paint();
  return { els: [bBlood, bFx], paint, dispose() { window.removeEventListener('neonrift:lang', onLang); } };
}

export { QUALITY };
