// VERAQIS Play — NEON RIFT: the look of chapters 6 and 7 (ch6art.js) — the Drowned Line (theme 'metro') and the
// Glass Desert (theme 'dunes'). Themes for render.js (sky, fog, light, tints, far scenery), the new enemy looks on the
// existing AI (jellyfish drone, rust crab, glass scarab, sun kite), the two bosses (the Conductor, the Astronomer),
// the ghost-train carriage, the sun-mirror parts and the new faces for the story panel. Everything is procedural:
// geometry and canvas textures, nothing to download. Every factory returns { root, update(t, dt, s), dispose() }.
// Design: _dev/ch6/DESIGN.md. The runtime (tides, rails, trains, quicksand, mirrors, storms) is ch6.js.
import * as THREE from '../vendor/three.min.js';

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const approach = (v, to, k, dt) => v + (to - v) * (1 - Math.exp(-k * dt));
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const col = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }

// ---------------------------------------------------------------- themes (render.js THEMES entries)
export const THEMES6 = {
  // the Drowned Line: a sunken metro under the city — sodium lamps, verdigris iron, black-green water, light
  // falling through street grates far above
  metro: {
    sky: { top: '#010303', mid: '#04100e', hor: '#123a32', bot: '#020706', glow: '#ffb347', glowK: 6, glowI: 0.16 },
    body: null, stars: 0.35, starCol: '#ffe2b0', neb: { a: '#0f3b33', b: '#4a2c0a', amt: 0.2 },
    fog: ['#0a1714', 0.018], hemi: ['#a6d4c8', '#3a2c18', 0.95], key: ['#ffe4b8', 2.4, [0.22, 0.9, 0.36]], rim: ['#4fd1c5', 2.6],
    env: 0.65, envSky: 0.5, exposure: 1.06, bloom: [0.9, 0.55, 0.92], accent: ['#ffb347', '#4fd1c5'], crystal: '#7ff5e0',
    haze: '#0e201c', hazeK: 0.006, vig: 0.4, sat: 1.06, heat: 0, dust: '#c9b48a',
    tint: { stone: '#efe4c8', rock: '#8e958a', metal: '#a6c4b8', wood: '#a8835e', sand: '#b8ab8c', grass: '#7fae8a', ice: '#cfe9e4', soil: '#8b7d66' },
    cards: [[0, 1, 0.15, 24, 24, '#ffdcaa', 1.3], [0.8, 0.1, 0.5, 22, 6, '#ffb347', 2.2], [-0.7, 0.15, -0.6, 16, 8, '#4fd1c5', 2.0],
      [0, -1, 0, 40, 40, '#0b2a24', 1.4], [-0.4, 0.05, 0.9, 14, 5, '#ff9a3c', 1.4]],
    scenery: 'metro', ambient: 'pollen',
  },
  // the Glass Desert: dunes of glass sand under a white sun, sandstone ruins, brass and mirrors
  dunes: {
    sky: { top: '#2f6fc9', mid: '#86bdea', hor: '#ffe4b4', bot: '#e8be86', glow: '#fff1c8', glowK: 4, glowI: 0.34 },
    body: { type: 'sun', dir: [0.32, 0.36, 0.88], size: 0.05, col: '#fff6dc', int: 1.25 },
    stars: 0, clouds: { lit: '#fff6e8', dark: '#d9b48c', amt: 0.32 },
    fog: ['#f1d8ac', 0.0068], hemi: ['#bcd6ff', '#dca468', 1.3], key: ['#fff1d6', 3.5, [0.3, 0.74, 0.6]], rim: ['#ffd08a', 1.6],
    env: 0.8, envSky: 0.6, exposure: 0.9, bloom: [0.4, 0.5, 1.2], accent: ['#ffd166', '#38bdf8'], crystal: '#9be7ff',
    haze: '#f3d6a6', hazeK: 0.003, vig: 0.22, sat: 1.1, heat: 0.0016, dust: '#e6c48e',
    tint: { stone: '#f3d4a4', rock: '#d8a978', metal: '#f4c96e', wood: '#c39463', sand: '#f6deb2', grass: '#c9c27a', ice: '#e8f6ff', soil: '#d2a878' },
    cards: [[0.32, 0.36, 0.88, 7, 7, '#fff6dc', 9], [0.2, 0.03, 0.97, 60, 8, '#ffd9a0', 2.2], [-0.8, 0.12, -0.5, 30, 12, '#ffe8c8', 1.3],
      [0, 1, 0, 40, 40, '#7fb0ff', 1.2], [0, -1, 0, 40, 40, '#e7b47a', 1.2]],
    scenery: 'dunes', ambient: 'pollen',
  },
};

// small helpers shared by the scenery builders
const _m4 = new THREE.Matrix4(); const _q = new THREE.Quaternion(); const _e = new THREE.Euler(); const _p = new THREE.Vector3(); const _s = new THREE.Vector3();
function placeInst(mesh, i, x, y, z, ry, sx, sy, sz) { _e.set(0, ry, 0); _m4.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(sx, sy, sz)); mesh.setMatrixAt(i, _m4); }
function glowTex(bag, inner = 'rgba(255,255,255,1)', mid = 'rgba(255,210,150,.45)') {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(32, 32, 1, 32, 32, 32);
  g.addColorStop(0, inner); g.addColorStop(0.28, mid); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv);
  return bag ? bag.add(t) : t;
}
// a vertical gradient texture for light shafts (bright at the top, gone at the bottom, soft at the sides)
function shaftTex(bag) {
  const cv = document.createElement('canvas'); cv.width = 32; cv.height = 128;
  const c = cv.getContext('2d');
  const img = c.createImageData(32, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 32; x++) {
    const v = Math.pow(1 - y / 127, 1.6) * Math.pow(Math.sin((x + 0.5) / 32 * Math.PI), 1.5);
    const i = (y * 32 + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.round(v * 255);
  }
  c.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  return bag.add(t);
}

// ---------------------------------------------------------------- far scenery (registered with render.js)
// Metro: the great vault of the old line — rows of iron arches and tiled piers receding into the dark, sodium lamps,
// a far black lake that mirrors them, the windows of ghost trains in side tunnels, and beams of city light falling
// through the street grates high above.
export function sceneryMetro(c) {
  const { A, bag, U, th, group, lit } = c;
  const r = rng(2501);
  const pier = bag.add(new THREE.BoxGeometry(1, 1, 1));
  pier.translate(0, 0.5, 0);
  const pm = bag.add(lit({ base: '#9a917c', rim: '#4fd1c5', rimK: 0.18, keyK: 0.4, ambK: 0.5, glow: '#ffb347', glowK2: 0.35, glowY: A.minY - 8, glowK: 0.04 }));
  const arch = bag.add(new THREE.TorusGeometry(1, 0.08, 6, 24, Math.PI));
  const am = bag.add(lit({ base: '#6f8c84', rim: '#ffb347', rimK: 0.25, keyK: 0.45, ambK: 0.4 }));
  const piers = []; const arches = []; const lamps = [];
  // rows of piers on rings around the level, joined by arches
  for (let ring = 0; ring < 3; ring++) {
    const d = 26 + ring * 26 + r() * 6;
    const n = 18 + ring * 8;
    const h = A.maxY - A.minY + 22 + ring * 10;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + ring * 0.21;
      const x = A.cx + Math.cos(a) * (A.hx + d); const z = A.cz + Math.sin(a) * (A.hz + d);
      const w = 2.2 + r() * 1.2;
      piers.push([x, A.minY - 30, z, a, w, h + 30, w]);
      const a2 = ((i + 0.5) / n) * TAU + ring * 0.21;
      const span = TAU * (A.hx + d) / n;
      arches.push([A.cx + Math.cos(a2) * (A.hx + d), A.minY + h - 4 - r() * 2, A.cz + Math.sin(a2) * (A.hz + d), a2, span / 2]);
      if (r() < 0.6) lamps.push([x - Math.cos(a) * 1.6, A.minY + h * (0.35 + r() * 0.3), z - Math.sin(a) * 1.6]);
    }
  }
  const pmesh = new THREE.InstancedMesh(pier, pm, piers.length);
  piers.forEach((p, i) => placeInst(pmesh, i, p[0], p[1], p[2], -p[3], p[4], p[5], p[6]));
  pmesh.frustumCulled = false; group.add(pmesh);
  const amesh = new THREE.InstancedMesh(arch, am, arches.length);
  arches.forEach((p, i) => { _e.set(0, -p[3] + Math.PI / 2, 0); _m4.compose(_p.set(p[0], p[1], p[2]), _q.setFromEuler(_e), _s.set(p[4], p[4] * 0.7, p[4])); amesh.setMatrixAt(i, _m4); });
  amesh.frustumCulled = false; group.add(amesh);
  // sodium lamps
  const lampM = bag.add(new THREE.SpriteMaterial({ map: glowTex(bag), color: col('#ffb04a', 1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  const lampSprites = lamps.map((p) => { const s = new THREE.Sprite(lampM); s.position.set(p[0], p[1], p[2]); s.scale.setScalar(2.4 + r() * 1.2); group.add(s); return s; });
  // a black lake far below that mirrors the lamps
  const lake = bag.add(new THREE.PlaneGeometry(1, 1));
  lake.rotateX(-Math.PI / 2);
  const lakeM = bag.add(new THREE.MeshStandardMaterial({ color: '#03100d', roughness: 0.08, metalness: 0.9, envMapIntensity: 1.2 }));
  const lk = new THREE.Mesh(lake, lakeM);
  lk.position.set(A.cx, A.minY - 9, A.cz); lk.scale.set(700, 1, 700);
  group.add(lk);
  // ghost-train windows in the side tunnels: rows of warm rectangles
  const win = bag.add(new THREE.PlaneGeometry(1.1, 0.6));
  const winM = bag.add(new THREE.MeshBasicMaterial({ color: col('#ffcf7a', 1.6), side: THREE.DoubleSide, fog: true, toneMapped: false }));
  const rows = [];
  for (let k = 0; k < 7; k++) {
    const a = r() * TAU; const d = 45 + r() * 40;
    const x = A.cx + Math.cos(a) * (A.hx + d); const z = A.cz + Math.sin(a) * (A.hz + d); const y = A.minY + 2 + r() * 10;
    const n = 6 + Math.floor(r() * 8);
    for (let i = 0; i < n; i++) if (r() < 0.8) rows.push([x + Math.sin(a) * i * 1.6, y, z - Math.cos(a) * i * 1.6, a + Math.PI / 2]);
  }
  const wmesh = new THREE.InstancedMesh(win, winM, Math.max(1, rows.length));
  rows.forEach((p, i) => placeInst(wmesh, i, p[0], p[1], p[2], -p[3], 1, 1, 1));
  wmesh.count = rows.length; wmesh.frustumCulled = false; group.add(wmesh);
  // street grates high above: light falls through them in soft shafts
  const shaftG = bag.add(new THREE.CylinderGeometry(1.2, 4.2, 1, 16, 1, true));
  shaftG.translate(0, -0.5, 0);
  const shaftM = bag.add(new THREE.MeshBasicMaterial({ map: shaftTex(bag), color: col('#ffe2b4', 0.32), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  const shafts = [];
  for (let k = 0; k < 9; k++) {
    const a = r() * TAU; const d = 4 + r() * 50;
    const s = new THREE.Mesh(shaftG, shaftM);
    const top = A.maxY + 34 + r() * 10;
    s.position.set(A.cx + Math.cos(a) * (A.hx * 0.7 + d), top, A.cz + Math.sin(a) * (A.hz * 0.7 + d));
    s.scale.set(1 + r() * 0.6, top - A.minY + 4, 1 + r() * 0.6);
    s.renderOrder = 2;
    group.add(s); shafts.push(s);
  }
  const nP = piers.length;
  return { lod(k) { pmesh.count = Math.max(1, Math.round(nP * Math.max(0.5, k))); shafts.forEach((s, i) => { s.visible = i < Math.round(shafts.length * Math.max(0.4, k)); }); lampSprites.forEach((s, i) => { s.visible = k > 0.6 || i % 2 === 0; }); } };
}

// Dunes: ridges of glass sand all round, sandstone mesas, the domes of the observatory on the horizon and a scatter
// of glints where the sun catches the glass.
export function sceneryDunes(c) {
  const { A, bag, U, th, group, lit } = c;
  const r = rng(2901);
  const dune = bag.add(new THREE.SphereGeometry(1, 24, 10, 0, TAU, 0, Math.PI / 2));
  { const pa = dune.attributes.position; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i); const z = pa.getZ(i); const y = pa.getY(i); pa.setY(i, y * (1 + 0.35 * Math.max(0, x))); pa.setX(i, x * (1 + 0.12 * Math.sin(z * 3))); } dune.computeVertexNormals(); }
  const dm = bag.add(lit({ base: '#f1d3a0', rim: '#fff3d8', rimK: 0.35, keyK: 0.75, ambK: 0.5 }));
  const dunes = [];
  for (let tries = 0; dunes.length < 70 && tries < 900; tries++) {
    const ring = dunes.length < 30 ? 0 : 1;
    const d = ring ? 150 + r() * 200 : 50 + r() * 90;
    const a = r() * TAU;
    const x = A.cx + Math.cos(a) * (A.hx + d); const z = A.cz + Math.sin(a) * (A.hz + d);
    const rad = (ring ? 60 : 18) + r() * (ring ? 60 : 22);
    dunes.push([x, A.minY - 14, z, r() * TAU, rad, (ring ? 18 : 8) + r() * (ring ? 30 : 14) + (A.maxY - A.minY) * 0.4, rad * (0.45 + r() * 0.3)]);
  }
  const dmesh = new THREE.InstancedMesh(dune, dm, dunes.length);
  dunes.forEach((p, i) => placeInst(dmesh, i, p[0], p[1], p[2], p[3], p[4], p[5], p[6]));
  dmesh.frustumCulled = false; group.add(dmesh);
  // mesas: flat-topped sandstone with darker bands
  const mesa = bag.add(new THREE.CylinderGeometry(0.82, 1, 1, 9, 3));
  { const pa = mesa.attributes.position; for (let i = 0; i < pa.count; i++) { const k = 1 + 0.12 * Math.sin(i * 7.31); pa.setX(i, pa.getX(i) * k); pa.setZ(i, pa.getZ(i) * k); } mesa.computeVertexNormals(); }
  mesa.translate(0, 0.5, 0);
  const mm = bag.add(lit({ base: '#d39a66', rim: '#ffe0b0', rimK: 0.3, keyK: 0.8, ambK: 0.45, veins: true }));
  const mesas = [];
  for (let i = 0; i < 12; i++) { const a = r() * TAU; const d = 180 + r() * 220; mesas.push([A.cx + Math.cos(a) * (A.hx + d), A.minY - 20, A.cz + Math.sin(a) * (A.hz + d), r() * TAU, 30 + r() * 50, 40 + r() * 70]); }
  const mmesh = new THREE.InstancedMesh(mesa, mm, mesas.length);
  mesas.forEach((p, i) => placeInst(mmesh, i, p[0], p[1], p[2], p[3], p[4], p[5], p[4]));
  mmesh.frustumCulled = false; group.add(mmesh);
  // the observatory domes on the horizon (always toward +z of the level, where the story goes)
  const domeG = bag.add(new THREE.SphereGeometry(1, 28, 12, 0, TAU, 0, Math.PI / 2));
  const domeM = bag.add(lit({ base: '#f6e2b8', rim: '#ffffff', rimK: 0.45, keyK: 0.9, ambK: 0.5 }));
  const towerG = bag.add(new THREE.CylinderGeometry(1, 1.1, 1, 16));
  towerG.translate(0, 0.5, 0);
  for (const [dx, dz, s] of [[-30, 260, 26], [25, 290, 18], [70, 250, 12]]) {
    const base = new THREE.Mesh(towerG, domeM); base.position.set(A.cx + dx, A.minY - 10, A.cz + A.hz + dz); base.scale.set(s, s * 0.9, s); group.add(base);
    const d = new THREE.Mesh(domeG, domeM); d.position.set(A.cx + dx, A.minY - 10 + s * 0.9, A.cz + A.hz + dz); d.scale.setScalar(s); group.add(d);
  }
  // glints: tiny star sprites on the dunes that twinkle (sprites are cheap; they fade with distance in the fog)
  const glM = bag.add(new THREE.SpriteMaterial({ map: glowTex(bag, 'rgba(255,255,255,1)', 'rgba(170,230,255,.5)'), color: col('#ffffff', 1.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const glints = [];
  for (let i = 0; i < 40; i++) {
    const p = dunes[Math.floor(r() * 30)];
    const a = r() * TAU;
    const s = new THREE.Sprite(glM);
    s.position.set(p[0] + Math.cos(a) * p[4] * 0.5, p[1] + p[5] * 0.75, p[2] + Math.sin(a) * p[6] * 0.5);
    s.scale.setScalar(1.2); s.userData.ph = r() * TAU;
    group.add(s); glints.push(s);
  }
  for (const s of glints) s.onBeforeRender = () => { s.scale.setScalar(0.5 + 1.8 * Math.max(0, Math.sin(U.time.value * 1.7 + s.userData.ph)) ** 8); };
  const nD = dunes.length;
  return { lod(k) { dmesh.count = Math.max(1, Math.round(nD * Math.max(0.5, k))); glints.forEach((s, i) => { s.visible = i < Math.round(glints.length * k); }); } };
}

// ---------------------------------------------------------------- set dressing (near props), per theme
// Called by ch6.js once the level is built: things the heroes walk past. Visual only, merged/instanced.
export function buildDressing({ scene, def, theme, quality = 'high', seed = 1 }) {
  const group = new THREE.Group();
  group.name = 'ch6:dressing';
  scene.add(group);
  const own = [];
  const keep = (x) => { own.push(x); return x; };
  const r = rng(seed * 811 + 5);
  const k = quality === 'low' ? 0.4 : quality === 'medium' ? 0.7 : 1;
  const blocks = (def.blocks || []).filter((b) => !b.gen && !String(b.m || '').startsWith('glow'));
  const top = (b) => b.p[1] + b.s[1] / 2;
  const lamps = [];
  const tick = [];
  if (theme === 'metro') {
    // iron lamp posts with sodium globes along the long edges of big floors, tiled kerb lines, hanging cables
    const postG = keep(new THREE.CylinderGeometry(0.06, 0.09, 2.6, 8)); postG.translate(0, 1.3, 0);
    const armG = keep(new THREE.BoxGeometry(0.06, 0.06, 0.6)); armG.translate(0, 2.55, 0.25);
    const ironM = keep(new THREE.MeshStandardMaterial({ color: '#29403a', roughness: 0.45, metalness: 0.8 }));
    const globeG = keep(new THREE.SphereGeometry(0.16, 14, 10));
    const globeM = keep(new THREE.MeshBasicMaterial({ color: col('#ffb85a', 2.2), toneMapped: false }));
    const haloM = keep(new THREE.SpriteMaterial({ map: keep(glowTex(null)), color: col('#ffb04a', 1.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const kerbG = keep(new THREE.BoxGeometry(1, 0.04, 0.22));
    const kerbM = keep(new THREE.MeshStandardMaterial({ color: '#d7b25a', roughness: 0.6, metalness: 0.2, emissive: '#3a2a08', emissiveIntensity: 0.6 }));
    const spots = []; const kerbs = [];
    for (const b of blocks) {
      if (b.s[0] < 3 || b.s[2] < 3 || b.s[1] < 0.3) continue;
      if (!['stone', 'metal', 'neon'].includes(b.m)) continue;
      const t = top(b); const along = b.s[0] >= b.s[2] ? 0 : 2; const L = b.s[along];
      const n = Math.floor(L / 9 * k);
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n - 0.5; const side = (i % 2 ? 1 : -1);
        const x = b.p[0] + (along === 0 ? u * L : side * (b.s[0] / 2 - 0.35)); const z = b.p[2] + (along === 2 ? u * L : side * (b.s[2] / 2 - 0.35));
        if ((def.items || []).some((it) => Array.isArray(it.p) && Math.hypot(it.p[0] - x, it.p[2] - z) < 1.6 && Math.abs(it.p[1] - t) < 2)) continue;
        spots.push([x, t, z, along === 0 ? (side > 0 ? Math.PI : 0) : (side > 0 ? -Math.PI / 2 : Math.PI / 2)]);
      }
      // yellow safety line along platform edges that face a drop (not along a wall or another floor)
      if (L > 6 && b.s[1] >= 0.4) for (const side of [-1, 1]) {
        const ex = b.p[0] + (along === 2 ? side * (b.s[0] / 2 + 0.4) : 0); const ez = b.p[2] + (along === 0 ? side * (b.s[2] / 2 + 0.4) : 0);
        const covered = blocks.some((o) => o !== b && Math.abs(ex - o.p[0]) < o.s[0] / 2 && Math.abs(ez - o.p[2]) < o.s[2] / 2 && top(o) > t - 0.8 && o.p[1] - o.s[1] / 2 < t + 2);
        if (!covered) kerbs.push([b.p[0] + (along === 2 ? side * (b.s[0] / 2 - 0.3) : 0), t + 0.02, b.p[2] + (along === 0 ? side * (b.s[2] / 2 - 0.3) : 0), L - 0.4, along]);
      }
    }
    const nS = Math.min(spots.length, 40);
    if (nS) {
      const posts = new THREE.InstancedMesh(postG, ironM, nS); const arms = new THREE.InstancedMesh(armG, ironM, nS); const globes = new THREE.InstancedMesh(globeG, globeM, nS);
      for (let i = 0; i < nS; i++) {
        const [x, y, z, ry] = spots[i];
        placeInst(posts, i, x, y, z, ry, 1, 1, 1); placeInst(arms, i, x, y, z, ry, 1, 1, 1);
        const gx = x + Math.sin(ry) * 0.5; const gz = z + Math.cos(ry) * 0.5;
        placeInst(globes, i, gx, y + 2.45, gz, 0, 1, 1, 1);
        if (i % 2 === 0) { const s = new THREE.Sprite(haloM); s.position.set(gx, y + 2.45, gz); s.scale.setScalar(1.6); group.add(s); lamps.push(s); }
      }
      for (const m of [posts, arms]) { m.castShadow = true; group.add(m); }
      group.add(globes);
    }
    const nK = Math.min(kerbs.length, 60);
    if (nK) {
      const km = new THREE.InstancedMesh(kerbG, kerbM, nK);
      for (let i = 0; i < nK; i++) { const [x, y, z, L, along] = kerbs[i]; placeInst(km, i, x, y, z, along === 0 ? 0 : Math.PI / 2, L, 1, 1); }
      group.add(km);
    }
    tick.push((t) => { for (let i = 0; i < lamps.length; i++) lamps[i].material.opacity = 0.85 + 0.15 * Math.sin(t * 11 + i * 3.7) * (i % 5 === 0 ? 1 : 0.2); });
  } else if (theme === 'dunes') {
    // broken sandstone columns, brass sun dials and glass shards in the sand on big floors
    const colG = keep(new THREE.CylinderGeometry(0.32, 0.36, 1, 10)); colG.translate(0, 0.5, 0);
    const capG = keep(new THREE.BoxGeometry(0.9, 0.22, 0.9));
    const stoneM = keep(new THREE.MeshStandardMaterial({ color: '#e9c89a', roughness: 0.9, metalness: 0 }));
    const glassG = keep(new THREE.OctahedronGeometry(0.16, 0)); glassG.scale(0.6, 1.6, 0.6);
    const glassM = keep(new THREE.MeshStandardMaterial({ color: '#bff3ff', roughness: 0.05, metalness: 0.2, emissive: '#5fd4ff', emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }));
    const cols = []; const shards = [];
    for (const b of blocks) {
      if (b.s[0] < 4 || b.s[2] < 4) continue;
      if (!['sand', 'stone', 'rock'].includes(b.m)) continue;
      const t = top(b);
      const n = Math.floor((b.s[0] * b.s[2]) / 60 * k);
      for (let i = 0; i < n; i++) {
        const x = b.p[0] + (r() - 0.5) * (b.s[0] - 1.2); const z = b.p[2] + (r() - 0.5) * (b.s[2] - 1.2);
        if ((def.items || []).some((it) => Array.isArray(it.p) && Math.hypot(it.p[0] - x, it.p[2] - z) < 2 && Math.abs(it.p[1] - t) < 2.5)) continue;
        if (r() < 0.35 && Math.hypot(x - b.p[0], z - b.p[2]) > Math.min(b.s[0], b.s[2]) * 0.3) cols.push([x, t, z, r() * TAU, 0.4 + r() * 1.2]);
        else shards.push([x, t + 0.05, z, r() * TAU, 0.6 + r() * 0.8]);
      }
    }
    const nC = Math.min(cols.length, 30);
    if (nC) {
      const cm = new THREE.InstancedMesh(colG, stoneM, nC); const cap = new THREE.InstancedMesh(capG, stoneM, nC);
      for (let i = 0; i < nC; i++) { const [x, y, z, ry, h] = cols[i]; placeInst(cm, i, x, y, z, ry, 1, h, 1); placeInst(cap, i, x, y + h + 0.11, z, ry + 0.3, 1, 1, 1); }
      cm.castShadow = cap.castShadow = true; group.add(cm, cap);
    }
    const nG = Math.min(shards.length, 80);
    if (nG) {
      const gm = new THREE.InstancedMesh(glassG, glassM, nG);
      for (let i = 0; i < nG; i++) { const [x, y, z, ry, s] = shards[i]; _e.set(0.4 * Math.sin(ry * 3), ry, 0.3 * Math.cos(ry * 5)); _m4.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(s, s, s)); gm.setMatrixAt(i, _m4); }
      group.add(gm);
    }
  }
  return {
    group,
    update(t) { for (const f of tick) f(t); },
    dispose() { scene.remove(group); for (const x of own) { try { x.dispose(); } catch { /* ignore */ } } group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); },
  };
}

// ---------------------------------------------------------------- materials for the models
function kit() {
  const own = [];
  const keep = (x) => { own.push(x); return x; };
  return {
    keep,
    std: (color, o = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.5, ...o })),
    glow: (hex, k = 2) => keep(new THREE.MeshBasicMaterial({ color: col(hex, k), toneMapped: false })),
    add: (hex, k = 1, op = 0.6) => keep(new THREE.MeshBasicMaterial({ color: col(hex, k), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })),
    sprite: (hex, k = 1) => keep(new THREE.SpriteMaterial({ map: keep(glowTex(null)), color: col(hex, k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })),
    g: (x) => keep(x),
    dispose() { for (const x of own) { try { x.dispose(); } catch { /* ignore */ } } own.length = 0; },
  };
}
const mesh = (parent, geo, mat, p, r, s, shadow) => {
  const m = new THREE.Mesh(geo, mat);
  if (p) m.position.set(p[0], p[1], p[2]);
  if (r) m.rotation.set(r[0], r[1], r[2]);
  if (s !== undefined && s !== null) { if (Array.isArray(s)) m.scale.set(s[0], s[1], s[2]); else m.scale.setScalar(s); }
  if (shadow) m.castShadow = true;
  parent.add(m);
  return m;
};
const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

// the state colour every foe shows (as in models.js): calm, alert, attack, stunned
const STATE_COL = { idle: '#2ee6c8', patrol: '#2ee6c8', alert: '#ffd23f', chase: '#ff8a3d', attack: '#ff3355', stunned: '#7dd3fc', dead: '#333333' };

// ---------------------------------------------------------------- new looks on the existing AI
// Each wraps the models.js model (keeping its eye, cone, sparks and animation) and swaps the body for a new one.
function hideBig(group0, minR, keepList = []) {
  for (const o of group0.children) {
    if (!o.isMesh || keepList.includes(o)) continue;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const r0 = o.geometry.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z);
    if (r0 > minR || Math.abs(o.position.y) > 0.5) o.visible = false;
  }
  for (const o of group0.children) if (o.isGroup && o.children.some((c) => c.isMesh) && o.children.every((c) => !c.isGroup)) for (const c of o.children) if (c.isMesh) c.visible = false;
}

// jellyfish drone: a lantern bell with trailing tentacles; the sentry's eye glows inside it
function jelly(models) {
  const base = models.makeEnemy('sentry');
  const K = kit();
  const head = base.anchors && base.anchors.eye ? base.anchors.eye.parent : null;
  const tilt = head ? head.parent : base.root;
  if (head) hideBig(head, 0.2);
  const bellG = K.g(new THREE.SphereGeometry(0.62, 28, 14, 0, TAU, 0, Math.PI * 0.55));
  const bellM = K.keep(new THREE.MeshStandardMaterial({ color: '#7ff5e0', emissive: '#1fb59f', emissiveIntensity: 0.6, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  const rimM = K.glow('#7ff5e0', 1.6);
  const bell = group(tilt, 0, 0.05, 0);
  mesh(bell, bellG, bellM, [0, -0.05, 0], null, [1, 0.85, 1]);
  mesh(bell, K.g(new THREE.TorusGeometry(0.6, 0.025, 6, 40)), rimM, [0, -0.02, 0], [Math.PI / 2, 0, 0]);
  const tents = [];
  const tg = K.g(new THREE.CylinderGeometry(0.018, 0.006, 1, 5)); tg.translate(0, -0.5, 0);
  const tm = K.std('#9ff8ea', { emissive: '#2ee6c8', emissiveIntensity: 1.2, transparent: true, opacity: 0.8 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    const t0 = group(bell, Math.cos(a) * 0.42, -0.05, Math.sin(a) * 0.42);
    const len = 0.9 + (i % 3) * 0.3;
    mesh(t0, tg, tm, null, null, [1, len, 1]);
    t0.userData.a = a; tents.push(t0);
  }
  const glowS = new THREE.Sprite(K.sprite('#7ff5e0', 0.9)); glowS.scale.setScalar(1.6); bell.add(glowS);
  return {
    ...base,
    update(t, dt, s) {
      base.update(t, dt, s);
      const st = (s && s.state) || 'idle';
      const c = STATE_COL[st] || STATE_COL.idle;
      rimM.color.set(c).multiplyScalar(st === 'stunned' ? 0.6 + 0.6 * Math.sin(t * 30) : 1.6);
      bellM.emissive.set(c); glowS.material.color.set(c).multiplyScalar(0.8);
      const pulse = Math.sin(t * 2.4);
      bell.scale.set(1 + 0.06 * pulse, 1 - 0.08 * pulse, 1 + 0.06 * pulse);
      for (const t0 of tents) { t0.rotation.x = 0.25 * Math.sin(t * 2.4 + t0.userData.a * 2); t0.rotation.z = 0.25 * Math.cos(t * 2.1 + t0.userData.a * 3); }
    },
    dispose() { K.dispose(); base.dispose(); },
  };
}
// sun kite: a diamond sail of brass and canvas with a ribbon tail, the eye in its middle
function kite(models) {
  const base = models.makeEnemy('sentry');
  const K = kit();
  const head = base.anchors && base.anchors.eye ? base.anchors.eye.parent : null;
  const tilt = head ? head.parent : base.root;
  if (head) hideBig(head, 0.2);
  const sail = new THREE.BufferGeometry();
  sail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.75, 0, -0.62, 0, -0.08, 0, -0.95, 0, 0, 0.75, 0, 0, -0.95, 0, 0.62, 0, -0.08], 3));
  sail.computeVertexNormals();
  K.g(sail);
  const sailM = K.std('#ffd98a', { roughness: 0.8, metalness: 0, side: THREE.DoubleSide, emissive: '#ff9a2a', emissiveIntensity: 0.25 });
  const frameM = K.std('#b8862b', { metalness: 0.9, roughness: 0.3 });
  const body = group(tilt, 0, 0, -0.12);
  mesh(body, sail, sailM, null, null, null, true);
  const bar = K.g(new THREE.CylinderGeometry(0.02, 0.02, 1, 6));
  mesh(body, bar, frameM, [0, -0.1, -0.06], null, [1, 1.7, 1]);
  mesh(body, bar, frameM, [0, 0, -0.06], [0, 0, Math.PI / 2], [1, 1.24, 1]);
  const tail = [];
  const rib = K.g(new THREE.PlaneGeometry(0.12, 0.5)); rib.translate(0, -0.25, 0);
  const ribM = K.std('#ff6a3d', { side: THREE.DoubleSide, roughness: 0.8, metalness: 0, emissive: '#ff3d1a', emissiveIntensity: 0.4 });
  let prev = group(body, 0, -0.95, 0);
  for (let i = 0; i < 5; i++) { const g = group(prev, 0, i ? -0.5 : 0, 0); mesh(g, rib, ribM); tail.push(g); prev = g; }
  return {
    ...base,
    update(t, dt, s) {
      base.update(t, dt, s);
      const st = (s && s.state) || 'idle';
      sailM.emissive.set(STATE_COL[st] || '#ff9a2a'); sailM.emissiveIntensity = st === 'attack' ? 0.6 : 0.25;
      body.rotation.z = 0.15 * Math.sin(t * 1.3);
      tail.forEach((g, i) => { g.rotation.x = 0.35 * Math.sin(t * 4 - i * 0.8); g.rotation.z = 0.2 * Math.sin(t * 3 - i); });
    },
    dispose() { K.dispose(); base.dispose(); },
  };
}
// rust crab (metro) and glass scarab (desert): a new shell on the crawler's legs
function shellFoe(models, kind) {
  const base = models.makeEnemy('crawler');
  const K = kit();
  const headG = base.anchors && base.anchors.eye ? base.anchors.eye.parent : null;
  const body = headG ? headG.parent : null;
  if (!body) return base;
  for (const o of body.children) if (o.isMesh && o !== headG) o.visible = false;
  const crab = kind === 'crab';
  const shellM = crab ? K.std('#9a4a2a', { roughness: 0.55, metalness: 0.7 }) : K.std('#1f5a4c', { roughness: 0.12, metalness: 0.9, emissive: '#0b3a30', emissiveIntensity: 0.4 });
  const trimM = crab ? K.std('#d27a42', { roughness: 0.4, metalness: 0.8 }) : K.std('#d4a017', { roughness: 0.2, metalness: 1 });
  const glowM = K.glow(crab ? '#ffb347' : '#7df9ff', 1.4);
  const dome = K.g(new THREE.SphereGeometry(1, 28, 12, 0, TAU, 0, Math.PI / 2));
  if (crab) {
    mesh(body, dome, shellM, [0, -0.02, 0], null, [0.5, 0.2, 0.36], true);
    mesh(body, K.g(new THREE.TorusGeometry(1, 0.03, 6, 40)), trimM, [0, 0, 0], [Math.PI / 2, 0, 0], [0.5, 0.36, 1]);
    const rivet = K.g(new THREE.SphereGeometry(0.025, 8, 6));
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; mesh(body, rivet, trimM, [Math.cos(a) * 0.4, 0.08, Math.sin(a) * 0.28]); }
    const claw = K.g(new THREE.ConeGeometry(0.08, 0.3, 8)); claw.rotateX(Math.PI / 2);
    for (const sd of [-1, 1]) {
      const arm = group(body, sd * 0.28, 0.0, 0.32);
      mesh(arm, K.g(new THREE.BoxGeometry(0.08, 0.08, 0.22)), shellM, [0, 0, 0.08]);
      mesh(arm, claw, trimM, [sd * 0.03, 0.04, 0.26], [0.2, 0, 0]);
      mesh(arm, claw, trimM, [sd * 0.03, -0.03, 0.24], [-0.25, 0, 0], 0.8);
    }
    mesh(body, K.g(new THREE.SphereGeometry(0.06, 10, 8)), glowM, [0, 0.16, 0]);
  } else {
    mesh(body, dome, shellM, [-0.11, -0.01, -0.03], [0, 0, 0.08], [0.24, 0.26, 0.44], true);
    mesh(body, dome, shellM, [0.11, -0.01, -0.03], [0, 0, -0.08], [0.24, 0.26, 0.44], true);
    mesh(body, K.g(new THREE.BoxGeometry(0.02, 0.24, 0.8)), trimM, [0, 0.02, -0.03]);
    const horn = K.g(new THREE.ConeGeometry(0.05, 0.36, 8)); horn.rotateX(-Math.PI / 3);
    mesh(body, horn, trimM, [0, 0.12, 0.42]);
    const dot = K.g(new THREE.SphereGeometry(0.03, 8, 6));
    for (let i = 0; i < 6; i++) mesh(body, dot, glowM, [(i % 2 ? 1 : -1) * 0.12, 0.2, -0.25 + Math.floor(i / 2) * 0.2]);
  }
  return {
    ...base,
    update(t, dt, s) {
      base.update(t, dt, s);
      const st = (s && s.state) || 'idle';
      glowM.color.set(st === 'attack' || st === 'chase' ? '#ff5a3d' : st === 'stunned' ? '#7dd3fc' : crab ? '#ffb347' : '#7df9ff').multiplyScalar(1.4);
    },
    dispose() { K.dispose(); base.dispose(); },
  };
}

// ---------------------------------------------------------------- the Conductor (boss, chapter 6)
// The old metro's control mind: a locomotive front with one great headlamp eye, a cowcatcher jaw that drops open when
// it is exposed, signal-lamp arms, spinning drive wheels and a pantograph that crackles with stolen current. While it
// is shielded a cage of current spins round it.
function conductor() {
  const K = kit();
  const root = new THREE.Group(); root.name = 'enemy:conductor';
  const float = group(root, 0, 0, 0); float.scale.setScalar(1.25);
  const hull = K.std('#1d3a34', { roughness: 0.35, metalness: 0.85 });
  const brass = K.std('#c99a3a', { roughness: 0.28, metalness: 1 });
  const dark = K.std('#0d1614', { roughness: 0.6, metalness: 0.6 });
  const lampM = K.glow('#ffd27a', 3);
  const cyan = K.glow('#5ef2ff', 2.2);
  const flashM = [];
  const body = group(float, 0, 0, 0);
  const boiler = K.g(new THREE.CylinderGeometry(0.95, 1.0, 2.6, 28)); boiler.rotateX(Math.PI / 2);
  flashM.push(hull);
  mesh(body, boiler, hull, [0, 0, -0.2], null, null, true);
  mesh(body, K.g(new THREE.RoundedBoxGeometry(2.2, 1.1, 2.2, 3, 0.2)), hull, [0, -0.75, -0.6], null, null, true);
  mesh(body, K.g(new THREE.RoundedBoxGeometry(1.7, 1.3, 1.2, 3, 0.25)), dark, [0, 0.45, -1.3], null, null, true);   // the cab
  for (const z of [0.55, -0.15, -0.85]) mesh(body, K.g(new THREE.TorusGeometry(0.99, 0.05, 8, 40)), brass, [0, 0, z]);
  // smokebox face with the headlamp eye
  mesh(body, K.g(new THREE.CylinderGeometry(0.98, 0.98, 0.18, 32)), dark, [0, 0, 1.15], [Math.PI / 2, 0, 0]);
  mesh(body, K.g(new THREE.TorusGeometry(0.46, 0.08, 10, 36)), brass, [0, 0.18, 1.26]);
  const lamp = mesh(body, K.g(new THREE.CircleGeometry(0.4, 32)), lampM, [0, 0.18, 1.27]);
  const halo = new THREE.Sprite(K.sprite('#ffd27a', 1.4)); halo.position.set(0, 0.18, 1.45); halo.scale.setScalar(2.6); body.add(halo);
  // the number plate and a brass star
  mesh(body, K.g(new THREE.BoxGeometry(0.7, 0.18, 0.05)), brass, [0, -0.45, 1.27]);
  // cowcatcher jaw (hinged at the top of the grille)
  const jaw = group(body, 0, -0.85, 1.05);
  const bar = K.g(new THREE.BoxGeometry(0.07, 0.75, 0.07)); bar.translate(0, -0.37, 0);
  for (let i = -4; i <= 4; i++) { const b = mesh(jaw, bar, brass, [i * 0.2, 0, 0.12 + Math.abs(i) * -0.04], [0.5, 0, i * 0.06]); b.castShadow = true; }
  mesh(jaw, K.g(new THREE.BoxGeometry(1.9, 0.08, 0.1)), brass, [0, -0.6, 0.38]);
  // drive wheels
  const wheels = [];
  const wheelG = K.g(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 20)); wheelG.rotateZ(Math.PI / 2);
  const spokeG = K.g(new THREE.BoxGeometry(0.13, 0.7, 0.06));
  for (const sd of [-1, 1]) for (const z of [0.35, -0.65]) {
    const w = group(body, sd * 1.12, -1.0, z);
    mesh(w, wheelG, dark); mesh(w, spokeG, brass, [sd * 0.07, 0, 0]); mesh(w, spokeG, brass, [sd * 0.07, 0, 0], [Math.PI / 2, 0, 0]);
    wheels.push(w);
  }
  // signal-lamp arms (semaphores) on the shoulders
  const arms = [];
  for (const sd of [-1, 1]) {
    const a = group(body, sd * 1.05, 0.55, 0.2);
    mesh(a, K.g(new THREE.BoxGeometry(0.12, 1.3, 0.12)), dark, [0, 0.6, 0]);
    const head = group(a, 0, 1.3, 0);
    mesh(head, K.g(new THREE.BoxGeometry(0.5, 0.36, 0.2)), hull);
    const l1 = mesh(head, K.g(new THREE.CircleGeometry(0.09, 16)), K.glow('#ff4a3d', 2.4), [-0.12, 0, 0.11]);
    const l2 = mesh(head, K.g(new THREE.CircleGeometry(0.09, 16)), K.glow('#4dff8a', 2.4), [0.12, 0, 0.11]);
    arms.push({ a, l1, l2, sd });
  }
  // pantograph with crackling arcs
  const panto = group(body, 0, 1.15, -1.3);
  mesh(panto, K.g(new THREE.BoxGeometry(0.06, 0.9, 0.06)), brass, [0, 0.45, 0], [0, 0, 0.6]);
  mesh(panto, K.g(new THREE.BoxGeometry(0.06, 0.9, 0.06)), brass, [0, 0.45, 0], [0, 0, -0.6]);
  mesh(panto, K.g(new THREE.BoxGeometry(1.2, 0.05, 0.12)), brass, [0, 0.78, 0]);
  const sparkM = K.add('#a5f3ff', 2.2, 0.9);
  const arcG = K.g(new THREE.BoxGeometry(0.03, 1, 0.03));
  const arcs = [];
  for (let i = 0; i < 5; i++) { const m = mesh(panto, arcG, sparkM, [0, 1.2, 0]); arcs.push(m); }
  // hover thrusters
  const thr = new THREE.Sprite(K.sprite('#5ef2ff', 1.2)); thr.position.set(0, -1.5, -0.3); thr.scale.set(2.6, 1.2, 1); body.add(thr);
  // the shield cage
  const cage = group(float, 0, 0, -0.2);
  const ringG = K.g(new THREE.TorusGeometry(2.1, 0.035, 6, 64));
  const ringM = K.add('#5ef2ff', 1.6, 0.7);
  const rings = [0, 1, 2].map((i) => { const m = mesh(cage, ringG, ringM); m.rotation.set(i * 1.05, i * 0.7, 0); return m; });
  const eye = group(root, 0, 0.18 * 1.25, 1.35 * 1.25);
  const muzzle = group(root, 0, 0.18 * 1.25, 1.7 * 1.25);
  let open = 0; let dead = 0; let flash = 0; let lastHp = 1; let yaw = 0;
  const tmpC = new THREE.Color();
  function update(t, dt, s) {
    s = s || {};
    dt = Math.min(0.1, Math.max(0, dt || 0));
    const st = s.state || 'idle';
    const hp = num(s.hp01, 1);
    if (hp < lastHp - 1e-4) flash = 0.3;
    lastHp = hp;
    flash = Math.max(0, flash - dt);
    open = approach(open, s.shield === false || st === 'stunned' ? 1 : 0, 5, dt);
    dead = approach(dead, st === 'dead' ? 1 : 0, 0.8, dt);
    const charge = clamp(num(s.charge, 0));
    float.position.y = 0.2 * Math.sin(t * 1.4) - 0.6 * open - 2.4 * dead;
    float.rotation.z = 0.05 * Math.sin(t * 1.1) + dead * 0.6;
    float.rotation.x = -0.12 * open + dead * 0.3;
    jaw.rotation.x = 0.1 + 0.9 * open + 0.15 * Math.sin(t * 8) * charge;
    for (const w of wheels) w.rotation.x -= dt * (6 + 10 * charge) * (1 - dead);
    arms.forEach(({ a, l1, l2, sd }, i) => {
      a.rotation.z = sd * (0.25 + 0.5 * Math.max(0, Math.sin(t * 1.7 + i * 1.4))) * (1 - open) + sd * 0.9 * dead;
      const red = (Math.sin(t * 5 + i * Math.PI) > 0) !== (st === 'attack');
      l1.visible = red || open > 0.5; l2.visible = !red && open < 0.5;
    });
    const life = 1 - dead;
    lampM.color.set(open > 0.5 ? '#ff6a3d' : '#ffd27a').multiplyScalar((2.4 + 2 * charge) * (0.4 + 0.6 * life) * (open > 0.5 ? 0.6 + 0.4 * Math.sin(t * 20) : 1));
    halo.material.color.copy(lampM.color).multiplyScalar(0.5);
    halo.scale.setScalar(2.2 + 1.6 * charge);
    for (const m of arcs) {
      m.visible = life > 0.3 && Math.random() < 0.6 + 0.4 * charge;
      if (m.visible) { m.position.set((Math.random() - 0.5) * 1.1, 1.0 + Math.random() * 0.5, (Math.random() - 0.5) * 0.3); m.rotation.set(Math.random() - 0.5, 0, (Math.random() - 0.5) * 1.6); m.scale.y = 0.3 + Math.random() * 0.7; }
    }
    ringM.opacity = (0.55 + 0.3 * Math.sin(t * 9)) * (1 - open) * life;
    cage.visible = ringM.opacity > 0.02;
    rings.forEach((m, i) => { m.rotation.x += dt * (1.2 + i * 0.5); m.rotation.y += dt * (0.8 - i * 0.4); });
    thr.material.opacity = 0.6 + 0.4 * Math.sin(t * 17);
    tmpC.setRGB(flash * 6, flash * 6, flash * 6);
    hull.emissive.copy(tmpC); brass.emissive.copy(tmpC);
    // the cab turns toward its aim a little
    if (s.aim && s.aim.isVector3) {
      root.updateWorldMatrix(true, false);
      _p.copy(s.aim); root.worldToLocal(_p);
      yaw = approach(yaw, clamp(Math.atan2(_p.x, _p.z), -0.6, 0.6), 3, dt);
    } else yaw = approach(yaw, 0, 2, dt);
    body.rotation.y = yaw;
    root.visible = dead < 0.995;
  }
  return { root, update, type: 'conductor', anchors: { eye, muzzle }, dispose() { K.dispose(); root.removeFromParent(); } };
}

// ---------------------------------------------------------------- the Astronomer (boss, chapter 7)
// A brass automaton in a robe of star maps with a telescope for a head. Planets on thin rings orbit him like an
// orrery; while he is shielded they spin fast and a zodiac wheel turns behind him; exposed, they stall and he slumps.
function starTex(K) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#1b2a64'); g.addColorStop(1, '#0a1030');
  c.fillStyle = g; c.fillRect(0, 0, 256, 256);
  const r = rng(77);
  for (let i = 0; i < 220; i++) { const x = r() * 256; const y = r() * 256; const s = r() < 0.08 ? 2.2 : 0.9; c.fillStyle = r() < 0.2 ? '#ffd98a' : '#e8f0ff'; c.beginPath(); c.arc(x, y, s, 0, TAU); c.fill(); }
  c.strokeStyle = 'rgba(255,217,138,.55)'; c.lineWidth = 1.4;
  for (let k = 0; k < 7; k++) { c.beginPath(); let x = r() * 256; let y = r() * 256; c.moveTo(x, y); for (let i = 0; i < 4; i++) { x += (r() - 0.5) * 70; y += (r() - 0.5) * 70; c.lineTo(x, y); } c.stroke(); }
  const t = K.keep(new THREE.CanvasTexture(cv));
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function astronomer() {
  const K = kit();
  const root = new THREE.Group(); root.name = 'enemy:astronomer';
  const float = group(root, 0, 0, 0); float.scale.setScalar(1.3);
  const brass = K.std('#d9a441', { roughness: 0.25, metalness: 1 });
  const dark = K.std('#2a1d10', { roughness: 0.5, metalness: 0.7 });
  const robe = K.std('#ffffff', { map: starTex(K), roughness: 0.75, metalness: 0.1, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: null, emissiveIntensity: 0 });
  robe.emissiveMap = robe.map; robe.emissiveIntensity = 0.35;
  const lensM = K.glow('#ffb347', 2.6);
  const body = group(float, 0, 0, 0);
  // the robe: a flared cone that ripples at the hem
  const robeG = K.g(new THREE.ConeGeometry(1.05, 2.2, 28, 4, true)); robeG.translate(0, -1.25, 0);
  const robeMesh = mesh(body, robeG, robe, null, null, null, true);
  const robeBase = robeG.attributes.position.array.slice();
  mesh(body, K.g(new THREE.RoundedBoxGeometry(1.2, 1.0, 0.8, 3, 0.25)), brass, [0, 0.3, 0], null, null, true);      // chest
  mesh(body, K.g(new THREE.TorusGeometry(0.55, 0.05, 8, 32)), dark, [0, 0.3, 0.38]);
  const core = mesh(body, K.g(new THREE.IcosahedronGeometry(0.22, 2)), K.glow('#ffd27a', 2), [0, 0.3, 0.38]);
  // shoulders and arms holding an astrolabe ring
  const arms = [];
  for (const sd of [-1, 1]) {
    const a = group(body, sd * 0.72, 0.6, 0);
    mesh(a, K.g(new THREE.SphereGeometry(0.24, 16, 12)), brass);
    const fore = group(a, 0, -0.1, 0);
    mesh(fore, K.g(new THREE.CylinderGeometry(0.09, 0.07, 0.9, 10)), dark, [sd * 0.15, -0.4, 0.2], [0.6, 0, sd * 0.3]);
    arms.push({ a, fore, sd });
  }
  const astro = group(body, 0, -0.2, 0.75);
  mesh(astro, K.g(new THREE.TorusGeometry(0.42, 0.03, 8, 40)), brass);
  mesh(astro, K.g(new THREE.TorusGeometry(0.32, 0.02, 8, 40)), brass, null, [0, Math.PI / 2, 0]);
  // the telescope head
  const head = group(body, 0, 1.1, 0);
  mesh(head, K.g(new THREE.SphereGeometry(0.36, 20, 14)), brass, null, null, null, true);
  const tube = group(head, 0, 0.05, 0);
  const tg = K.g(new THREE.CylinderGeometry(0.2, 0.26, 1.1, 20)); tg.rotateX(Math.PI / 2);
  mesh(tube, tg, brass, [0, 0, 0.45], null, null, true);
  for (const z of [0.15, 0.55, 0.92]) mesh(tube, K.g(new THREE.TorusGeometry(0.25, 0.03, 8, 28)), dark, [0, 0, z]);
  const lens = mesh(tube, K.g(new THREE.CircleGeometry(0.19, 28)), lensM, [0, 0, 1.01]);
  const halo = new THREE.Sprite(K.sprite('#ffb347', 1.3)); halo.position.set(0, 0, 1.15); halo.scale.setScalar(2); tube.add(halo);
  // orrery: planets on rings
  const orrery = group(float, 0, 0.2, 0);
  const planets = [];
  const ringM = K.add('#ffd98a', 1.2, 0.45);
  const PL = [['#ffb347', 0.22, 1.9], ['#7dd3fc', 0.18, 2.4], ['#f87171', 0.15, 2.9], ['#a78bfa', 0.26, 3.4]];
  PL.forEach(([c, rr, d], i) => {
    const pivot = group(orrery);
    pivot.rotation.x = 0.35 * Math.sin(i * 2.1); pivot.rotation.z = 0.3 * Math.cos(i * 1.3);
    mesh(pivot, K.g(new THREE.TorusGeometry(d, 0.012, 4, 80)), ringM, null, [Math.PI / 2, 0, 0]);
    const spin = group(pivot);
    const p = mesh(spin, K.g(new THREE.SphereGeometry(rr, 18, 12)), K.std(c, { roughness: 0.4, metalness: 0.2, emissive: c, emissiveIntensity: 0.5 }), [d, 0, 0], null, null, true);
    planets.push({ spin, p, sp: 0.9 - i * 0.15 });
  });
  // the zodiac wheel behind him
  const wheel = group(float, 0, 0.9, -0.9);
  mesh(wheel, K.g(new THREE.TorusGeometry(1.7, 0.05, 6, 64)), brass);
  mesh(wheel, K.g(new THREE.TorusGeometry(1.35, 0.025, 6, 64)), brass);
  const tick = K.g(new THREE.BoxGeometry(0.05, 0.36, 0.05));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; mesh(wheel, tick, K.glow('#ffd98a', 1.6), [Math.cos(a) * 1.52, Math.sin(a) * 1.52, 0], [0, 0, a + Math.PI / 2]); }
  const eye = group(root, 0, 1.15 * 1.3, 1.0 * 1.3);
  const muzzle = group(root, 0, 1.15 * 1.3, 1.25 * 1.3);
  let open = 0; let dead = 0; let flash = 0; let lastHp = 1; let yaw = 0; let pitch = 0;
  const tmpC = new THREE.Color();
  function update(t, dt, s) {
    s = s || {};
    dt = Math.min(0.1, Math.max(0, dt || 0));
    const st = s.state || 'idle';
    const hp = num(s.hp01, 1);
    if (hp < lastHp - 1e-4) flash = 0.3;
    lastHp = hp; flash = Math.max(0, flash - dt);
    open = approach(open, s.shield === false || st === 'stunned' ? 1 : 0, 4, dt);
    dead = approach(dead, st === 'dead' ? 1 : 0, 0.7, dt);
    const charge = clamp(num(s.charge, 0));
    float.position.y = 0.22 * Math.sin(t * 1.1) - 0.5 * open - 2.2 * dead;
    body.rotation.x = 0.25 * open + 0.5 * dead;
    head.rotation.x = 0.35 * open + 0.4 * dead;
    const pace = (1 - open * 0.9) * (1 - dead) * (1 + charge);
    planets.forEach((pl, i) => { pl.spin.rotation.y += dt * pl.sp * (0.6 + 2.4 * pace); pl.p.position.y = -0.8 * open * (i % 2 ? 1 : -1) * 0.3; });
    wheel.rotation.z += dt * 0.4 * pace;
    arms.forEach(({ a, sd }) => { a.rotation.z = sd * (0.2 + 0.25 * Math.sin(t * 1.2)) + sd * 0.6 * open; a.rotation.x = -0.5 * charge; });
    astro.rotation.y += dt * (1 + 3 * charge); astro.rotation.x = 0.3 * Math.sin(t);
    const pa = robeG.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const y = robeBase[i * 3 + 1];
      if (y > -1.4) continue;
      const k = (-1.4 - y) * 0.25;
      pa.array[i * 3] = robeBase[i * 3] * (1 + k * Math.sin(t * 2.2 + robeBase[i * 3 + 2] * 3));
      pa.array[i * 3 + 2] = robeBase[i * 3 + 2] * (1 + k * Math.cos(t * 2 + robeBase[i * 3] * 3));
    }
    pa.needsUpdate = true;
    const life = 1 - dead;
    lensM.color.set(open > 0.5 ? '#ffffff' : '#ffb347').multiplyScalar((2 + 3 * charge) * (0.3 + 0.7 * life));
    halo.material.color.copy(lensM.color).multiplyScalar(0.4); halo.scale.setScalar(1.6 + 2 * charge);
    core.material.color.set('#ffd27a').multiplyScalar(1.2 + 1.5 * (0.5 + 0.5 * Math.sin(t * 3)) * life);
    if (s.aim && s.aim.isVector3) {
      root.updateWorldMatrix(true, false);
      _p.copy(s.aim); root.worldToLocal(_p);
      yaw = approach(yaw, clamp(Math.atan2(_p.x, _p.z), -0.8, 0.8), 3, dt);
      pitch = approach(pitch, clamp(-Math.atan2(_p.y - 1.4, Math.hypot(_p.x, _p.z)), -0.6, 0.6), 3, dt);
    }
    tube.rotation.set(pitch, yaw * 0.5, 0); body.rotation.y = yaw * 0.5;
    tmpC.setRGB(flash * 6, flash * 5, flash * 3);
    brass.emissive.copy(tmpC);
    root.visible = dead < 0.995;
  }
  return { root, update, type: 'astronomer', anchors: { eye, muzzle }, dispose() { K.dispose(); root.removeFromParent(); } };
}

// The look a level asks for (def.enemies[i].model), or null for the models.js default.
export function makeEnemy6(type, models) {
  try {
    if (type === 'jelly') return jelly(models);
    if (type === 'kite') return kite(models);
    if (type === 'crab' || type === 'scarab') return shellFoe(models, type);
    if (type === 'conductor') return conductor();
    if (type === 'astronomer') return astronomer();
  } catch (err) { if (typeof console !== 'undefined') console.warn('Neon Rift: ch6 model', type, err); }
  return null;
}

// ---------------------------------------------------------------- the ghost-train carriage
// A carriage the size of its mover box (sx × sy × sz, long along x or z), drawn from the floor of the box up: a riveted
// verdigris body, a row of warm windows (some flicker), sliding doors, bogies with wheels, a headlamp at each end and a
// sign over the windscreen. Its roof is the box top, so heroes stand exactly where they appear to.
export function makeTrain({ size = [12, 2.2, 3.2], color = '#2b5a50', name = '' } = {}) {
  const K = kit();
  const root = new THREE.Group(); root.name = 'ch6:train';
  const along = size[0] >= size[2] ? 'x' : 'z';
  const L = along === 'x' ? size[0] : size[2]; const Wd = along === 'x' ? size[2] : size[0]; const H = size[1];
  const g = group(root); if (along === 'x') g.rotation.y = Math.PI / 2;   // build along +z, turn if needed
  const bodyM = K.std(color, { roughness: 0.5, metalness: 0.75 });
  const roofM = K.std('#33433f', { roughness: 0.7, metalness: 0.6 });
  const trimM = K.std('#c99a3a', { roughness: 0.3, metalness: 1 });
  const winM = K.glow('#ffcf7a', 1.6);
  const winDim = K.glow('#ff9a3c', 0.6);
  const darkM = K.std('#0d1412', { roughness: 0.7, metalness: 0.5 });
  const bH = H - 0.55;
  mesh(g, K.g(new THREE.RoundedBoxGeometry(Wd - 0.1, bH, L - 0.1, 3, 0.18)), bodyM, [0, 0.55 + bH / 2, 0], null, null, true);
  mesh(g, K.g(new THREE.BoxGeometry(Wd, 0.12, L)), roofM, [0, H - 0.06, 0]);
  mesh(g, K.g(new THREE.BoxGeometry(Wd + 0.04, 0.06, L - 0.3)), trimM, [0, 0.55 + bH * 0.32, 0]);
  // windows
  const nW = Math.max(2, Math.floor((L - 1.6) / 1.5));
  const wg = K.g(new THREE.PlaneGeometry(0.9, bH * 0.34));
  const flick = [];
  for (const sd of [-1, 1]) for (let i = 0; i < nW; i++) {
    const z = -L / 2 + 0.8 + (i + 0.5) * ((L - 1.6) / nW);
    const m = mesh(g, wg, (i * 7 + (sd > 0 ? 3 : 0)) % 5 === 0 ? winDim : winM, [sd * (Wd / 2 - 0.03), 0.55 + bH * 0.62, z], [0, sd * Math.PI / 2, 0]);
    if ((i + sd) % 4 === 0) flick.push(m);
  }
  // bogies and wheels
  const wheelG = K.g(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 14)); wheelG.rotateZ(Math.PI / 2);
  for (const z of [-L / 2 + 1.4, L / 2 - 1.4]) {
    mesh(g, K.g(new THREE.BoxGeometry(Wd * 0.8, 0.35, 2)), darkM, [0, 0.35, z]);
    for (const sd of [-1, 1]) for (const dz of [-0.55, 0.55]) mesh(g, wheelG, darkM, [sd * Wd * 0.42, 0.28, z + dz]);
  }
  // ends: windscreens, headlamps, sign
  const lamps = [];
  for (const end of [-1, 1]) {
    const z = end * (L / 2 - 0.02);
    mesh(g, K.g(new THREE.PlaneGeometry(Wd * 0.7, bH * 0.3)), K.glow('#7ff5e0', 0.5), [0, 0.55 + bH * 0.66, z + end * 0.04], [0, end > 0 ? 0 : Math.PI, 0]);
    for (const sd of [-1, 1]) {
      const l = mesh(g, K.g(new THREE.CircleGeometry(0.12, 14)), K.glow('#fff1c4', 3), [sd * Wd * 0.3, 0.75, z + end * 0.05], [0, end > 0 ? 0 : Math.PI, 0]);
      lamps.push(l);
    }
    const h = new THREE.Sprite(K.sprite('#ffe8b0', 1.1)); h.position.set(0, 0.8, z + end * 0.4); h.scale.set(2.6, 1.2, 1); g.add(h); lamps.push(h);
  }
  // a pantograph on the roof
  const pg = group(g, 0, H, 0);
  mesh(pg, K.g(new THREE.BoxGeometry(0.05, 0.7, 0.05)), trimM, [0, 0.3, 0.2], [0.6, 0, 0]);
  mesh(pg, K.g(new THREE.BoxGeometry(0.05, 0.7, 0.05)), trimM, [0, 0.3, -0.2], [-0.6, 0, 0]);
  mesh(pg, K.g(new THREE.BoxGeometry(1.0, 0.04, 0.1)), trimM, [0, 0.6, 0]);
  return {
    root,
    update(t, dt, s) {
      const moving = !!(s && s.moving);
      for (let i = 0; i < flick.length; i++) flick[i].visible = Math.sin(t * (7 + i) + i * 2) > -0.85;
      for (const l of lamps) if (l.isSprite) l.material.opacity = moving ? 1 : 0.45;
    },
    dispose() { K.dispose(); root.removeFromParent(); },
  };
}

// ---------------------------------------------------------------- sun mirror parts
// A heliostat: a brass post on the mirror's switch, a fork and a square mirror that turns to its target angle.
export function makeMirror() {
  const K = kit();
  const root = new THREE.Group(); root.name = 'ch6:mirror';
  const brass = K.std('#d9a441', { roughness: 0.3, metalness: 1 });
  mesh(root, K.g(new THREE.CylinderGeometry(0.07, 0.1, 1.1, 10)), brass, [0, 0.55, 0], null, null, true);
  const pivot = group(root, 0, 1.25, 0);
  mesh(pivot, K.g(new THREE.BoxGeometry(1.25, 0.06, 0.06)), brass, [0, -0.62, 0]);
  const mirrorM = K.std('#e8f7ff', { roughness: 0.04, metalness: 1, emissive: '#7dd3fc', emissiveIntensity: 0.25 });
  const panel = mesh(pivot, K.g(new THREE.BoxGeometry(1.2, 1.2, 0.05)), mirrorM, null, null, null, true);
  mesh(pivot, K.g(new THREE.BoxGeometry(1.3, 0.06, 0.08)), brass, [0, 0.62, 0]);
  return { root, pivot, panel, mirrorM, dispose() { K.dispose(); root.removeFromParent(); } };
}
// The sun window (where the beam comes from) and the receivers (sun locks): a brass ring with a crystal that lights up.
export function makeReceiver() {
  const K = kit();
  const root = new THREE.Group(); root.name = 'ch6:receiver';
  const brass = K.std('#d9a441', { roughness: 0.3, metalness: 1 });
  mesh(root, K.g(new THREE.TorusGeometry(0.55, 0.08, 10, 36)), brass, null, null, null, true);
  const crystal = K.std('#ffe7a8', { roughness: 0.1, metalness: 0.1, emissive: '#ffb347', emissiveIntensity: 0.3, transparent: true, opacity: 0.92 });
  const c = mesh(root, K.g(new THREE.OctahedronGeometry(0.34, 0)), crystal, null, null, [1, 1.3, 1]);
  const halo = new THREE.Sprite(K.sprite('#ffd27a', 1)); halo.scale.setScalar(0.1); root.add(halo);
  return {
    root,
    set(on, t) { crystal.emissiveIntensity = on ? 2.6 + 0.6 * Math.sin(t * 6) : 0.3; halo.scale.setScalar(on ? 2.4 : 0.1); c.rotation.y = t * (on ? 2 : 0.3); },
    dispose() { K.dispose(); root.removeFromParent(); },
  };
}
export function makeSunWindow() {
  const K = kit();
  const root = new THREE.Group(); root.name = 'ch6:sun';
  mesh(root, K.g(new THREE.TorusGeometry(0.7, 0.1, 10, 40)), K.std('#d9a441', { roughness: 0.3, metalness: 1 }), null, null, null, true);
  mesh(root, K.g(new THREE.CircleGeometry(0.62, 32)), K.glow('#fff1c4', 3));
  const h = new THREE.Sprite(K.sprite('#fff1c4', 1.6)); h.scale.setScalar(4); root.add(h);
  return { root, dispose() { K.dispose(); root.removeFromParent(); } };
}

// ---------------------------------------------------------------- the story cast and their faces
export const CAST6 = {
  conductor: { name: { en: 'The Conductor', ru: 'Диспетчер' }, color: '#5ef2ff' },
  astronomer: { name: { en: 'The Astronomer', ru: 'Астроном' }, color: '#ffc46b' },
};
// drawn in the same 100-unit box as game.js drawFace (centre 0,0); glow(colour, blur) sets a canvas glow
export const FACES6 = {
  conductor(c, glow) {
    // a locomotive front: a green-black boiler face, one great amber headlamp, a brass cowcatcher grin
    const g = c.createLinearGradient(0, -40, 0, 40); g.addColorStop(0, '#2a524a'); g.addColorStop(1, '#0d1a17');
    c.fillStyle = g; c.beginPath(); c.arc(0, -2, 38, 0, TAU); c.fill();
    c.strokeStyle = '#c99a3a'; c.lineWidth = 3.5; c.beginPath(); c.arc(0, -2, 38, 0, TAU); c.stroke();
    c.fillStyle = '#c99a3a'; c.fillRect(-26, -38, 8, 14); c.fillRect(18, -38, 8, 14);
    c.fillStyle = '#ffd27a'; glow('#ffb347', 2.2); c.beginPath(); c.arc(0, -8, 15, 0, TAU); c.fill(); c.shadowBlur = 0;
    c.fillStyle = '#fff6dc'; c.beginPath(); c.arc(-4, -12, 5, 0, TAU); c.fill();
    c.strokeStyle = '#c99a3a'; c.lineWidth = 3; c.beginPath(); c.arc(0, -8, 18, 0, TAU); c.stroke();
    c.strokeStyle = '#d6aa4a'; c.lineWidth = 2.4;
    for (let i = -4; i <= 4; i++) { c.beginPath(); c.moveTo(i * 5, 16); c.lineTo(i * 7, 34); c.stroke(); }
    c.beginPath(); c.moveTo(-30, 34); c.lineTo(30, 34); c.stroke();
    c.strokeStyle = 'rgba(165,243,255,.9)'; glow('#5ef2ff', 1.4); c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(-10, -44); c.lineTo(-4, -50); c.lineTo(0, -45); c.lineTo(6, -52); c.lineTo(11, -46); c.stroke(); c.shadowBlur = 0;
  },
  astronomer(c, glow) {
    // a brass telescope head over a starry hood, the lens glowing sun-orange
    const hg = c.createLinearGradient(0, -20, 0, 50); hg.addColorStop(0, '#24357a'); hg.addColorStop(1, '#0b1236');
    c.fillStyle = hg; c.beginPath(); c.moveTo(-40, 50); c.quadraticCurveTo(-42, -10, 0, -24); c.quadraticCurveTo(42, -10, 40, 50); c.closePath(); c.fill();
    c.fillStyle = '#ffe9b0'; for (const [x, y] of [[-26, 20], [-14, 34], [22, 28], [30, 8], [-30, 0], [12, 42]]) { c.beginPath(); c.arc(x, y, 1.6, 0, TAU); c.fill(); }
    const bg = c.createLinearGradient(-20, -40, 20, 20); bg.addColorStop(0, '#f6d27a'); bg.addColorStop(1, '#9a6a1c');
    c.fillStyle = bg; c.beginPath(); c.arc(0, -6, 22, 0, TAU); c.fill();
    c.strokeStyle = '#6b4a14'; c.lineWidth = 3; c.beginPath(); c.arc(0, -6, 22, 0, TAU); c.stroke();
    c.beginPath(); c.arc(0, -6, 14, 0, TAU); c.stroke();
    c.fillStyle = '#ffb347'; glow('#ffb347', 2.2); c.beginPath(); c.arc(0, -6, 11, 0, TAU); c.fill(); c.shadowBlur = 0;
    c.fillStyle = '#fff6dc'; c.beginPath(); c.arc(-3, -9, 3.5, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,217,138,.8)'; c.lineWidth = 1.5;
    c.beginPath(); c.ellipse(0, -6, 40, 12, -0.3, 0, TAU); c.stroke();
    c.fillStyle = '#7dd3fc'; c.beginPath(); c.arc(34, -20, 3.5, 0, TAU); c.fill();
  },
};
