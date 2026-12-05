// VERAQIS Play — NEON RIFT: the physics under the effects.
// Every shard, casing, drop and spark is a small rigid body: gravity, quadratic air drag against the wind (a light
// drop drifts, a steel plate does not), swept collision against the level's real solids through W.raycast
// (statics, movers, crates, doors, cracked blocks — the same boxes the heroes walk on), restitution and Coulomb
// friction per material, tumbling that settles a flat shard onto its face, sleeping, riding moving platforms, and
// falling off a ledge when the floor under a sleeper is gone. Water surfaces and waterfalls catch whatever enters
// them. Drops that hit a surface leave decals stretched by the impact angle; puffs (dust, snow, foam, mist, smoke)
// and ripple rings are cheap billboards. Pools with hard caps per quality tier, one InstancedMesh per batch (draw
// calls: at most six, none while idle), only bodies near the camera are simulated, a per-frame ray budget, a
// seeded random generator (effects never touch Math.random), and nothing is allocated per frame.
import * as THREE from '../vendor/three.min.js';

export const G = 26;                  // the game's gravity (m/s²)
export const QUALITY = {
  //            bodies per batch                       decals  puffs rings   count×  sim radius  rays/frame  decal life
  high: { chunk: 300, glass: 150, drop: 520, spray: 260, splat: 180, puff: 340, ring: 24, k: 1, sim: 46, rays: 560, decal: 26, shadows: true },
  medium: { chunk: 190, glass: 96, drop: 320, spray: 160, splat: 120, puff: 220, ring: 16, k: 0.66, sim: 36, rays: 320, decal: 18, shadows: false },
  low: { chunk: 96, glass: 48, drop: 160, spray: 80, splat: 64, puff: 110, ring: 10, k: 0.4, sim: 26, rays: 150, decal: 11, shadows: false },
};
const MAXQ = QUALITY.high;
const SLEEP_V2 = 0.06;                // (m/s)² below which a body on a floor starts to rest
const REST_T = 0.22;                  // s at rest before it sleeps
const CHECK_T = 0.3;                  // s between support checks of a sleeper

// Behaviours of a body when it touches something
export const SOLID = 0;               // bounces, slides, tumbles, settles, sleeps
export const LIQUID = 1;              // dies on contact and leaves a decal
export const SPARK = 2;               // bounces hot, cools, dies
export const WATER = 3;               // dies on contact; a wet mark or a ring

// A seeded generator (mulberry32): effects are reproducible and leave Math.random to the game.
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Per-instance glow (emissive = colour × aGlow) and alpha for the built-in lit materials.
function patch(mat, { glow = false, alpha = false } = {}) {
  mat.onBeforeCompile = (sh) => {
    let vh = ''; let vb = ''; let fh = ''; let fe = ''; let fc = '';
    if (glow) { vh += 'attribute float aGlow;\nvarying float vGlow;\n'; vb += 'vGlow = aGlow;\n'; fh += 'varying float vGlow;\n'; fe += '#ifdef USE_INSTANCING_COLOR\ntotalEmissiveRadiance += vColor * vGlow;\n#endif\n'; }
    let vp = '';
    if (alpha) {
      // per-instance alpha, and nothing right in front of the lens: it fades out within ~0.8 m of the camera
      vh += 'attribute float aAlpha;\nvarying float vAlpha;\nvarying float vNearZ;\n'; vb += 'vAlpha = aAlpha;\n'; vp += 'vNearZ = -mvPosition.z;\n';
      fh += 'varying float vAlpha;\nvarying float vNearZ;\n'; fc += 'diffuseColor.a *= vAlpha * smoothstep(0.35, 0.85, vNearZ);\n';
    }
    sh.vertexShader = vh + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vb).replace('#include <project_vertex>', '#include <project_vertex>\n' + vp);
    sh.fragmentShader = fh + sh.fragmentShader
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + fe)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + fc);
  };
  mat.customProgramCacheKey = () => `nrfx:${glow ? 'g' : ''}${alpha ? 'a' : ''}`;
  return mat;
}

const BILL_VS = `attribute float aAlpha; varying float vA; varying vec2 vUv; varying vec3 vC;
void main() {
  vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float s = length(instanceMatrix[0].xyz);
  c.xy += position.xy * s;
  gl_Position = projectionMatrix * c;
  // soft particles never fill the lens: they fade out as they come within ~1 m (and their own size) of the camera
  vUv = uv; vA = aAlpha * smoothstep(0.4 + s * 0.5, 1.2 + s, -c.z);
  #ifdef USE_INSTANCING_COLOR
  vC = instanceColor;
  #else
  vC = vec3(1.0);
  #endif
}`;
const PUFF_FS = `varying float vA; varying vec2 vUv; varying vec3 vC;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = dot(p, p);
  if (r > 1.0) discard;
  float a = (1.0 - r) * (1.0 - r) * vA;
  gl_FragColor = vec4(vC, a);
}`;
const RING_VS = `attribute float aAlpha; varying float vA; varying vec2 vUv; varying vec3 vC;
void main() {
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  vUv = uv; vA = aAlpha * smoothstep(0.35, 0.9, -mv.z);
  #ifdef USE_INSTANCING_COLOR
  vC = instanceColor;
  #else
  vC = vec3(1.0);
  #endif
}`;
const RING_FS = `varying float vA; varying vec2 vUv; varying vec3 vC;
void main() {
  float r = length(vUv * 2.0 - 1.0);
  float a = smoothstep(0.72, 0.9, r) * smoothstep(1.0, 0.92, r) + 0.18 * smoothstep(0.55, 0.85, r) * smoothstep(1.0, 0.85, r);
  if (a < 0.003) discard;
  gl_FragColor = vec4(vC, a * vA);
}`;

// geometry: an irregular flat chip (local Y is thin), a thin glass sliver, a bead, a splat with satellites
function chipGeo() {
  const g = new THREE.DodecahedronGeometry(1, 0);
  const pa = g.attributes.position;
  const r = rng(77);
  // knock the corners about so no two faces are alike, then flatten
  const seen = new Map();
  for (let i = 0; i < pa.count; i++) {
    const key = `${pa.getX(i).toFixed(3)},${pa.getY(i).toFixed(3)},${pa.getZ(i).toFixed(3)}`;
    let k = seen.get(key);
    if (k === undefined) { k = 0.72 + r() * 0.5; seen.set(key, k); }
    pa.setXYZ(i, pa.getX(i) * k, pa.getY(i) * k * 0.42, pa.getZ(i) * k * 0.86);
  }
  g.computeVertexNormals();
  return g;
}
function sliverGeo() {
  // a long thin triangular blade with a little thickness
  const g = new THREE.OctahedronGeometry(1, 0);
  const pa = g.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i); const y = pa.getY(i); const z = pa.getZ(i);
    pa.setXYZ(i, x * (z > 0.5 ? 0.35 : 0.8) + (z < -0.5 ? 0.25 : 0), y * 0.1, z * 1.25);
  }
  g.computeVertexNormals();
  return g;
}
function splatGeo() {
  const parts = [];
  const blob = new THREE.CircleGeometry(1, 22);
  const pa = blob.attributes.position;
  for (let i = 1; i < pa.count; i++) {
    const x = pa.getX(i); const y = pa.getY(i); const a = Math.atan2(y, x);
    const k = 0.8 + 0.2 * Math.sin(a * 3 + 1.3) * Math.cos(a * 5) + 0.06 * Math.sin(a * 11);
    pa.setXY(i, x * k, y * k);
  }
  parts.push(blob);
  // satellites: thrown-off droplets around the main blob (mostly ahead, +Y in the circle's plane = +Z once laid flat)
  for (const [x, y, s] of [[0.15, -1.28, 0.16], [-0.55, -1.05, 0.11], [0.62, -1.12, 0.09], [-1.08, 0.18, 0.07], [0.95, 0.5, 0.06]]) {
    const c = new THREE.CircleGeometry(s, 8);
    c.translate(x, y, 0);
    parts.push(c);
  }
  const g = THREE.mergeGeometries(parts);
  for (const p of parts) p.dispose();
  g.rotateX(-Math.PI / 2);
  return g;
}

// A batch of rigid bodies drawn by one InstancedMesh. Structure of arrays; a dense list of the live ones.
class Bodies {
  constructor(name, geo, mat, max, drop) {
    this.max = max; this.cap = max; this.drop = drop;
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.name = name;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0; this.mesh.visible = false;
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.aGlow = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aGlow', this.aGlow);
    const f = (k) => new Float32Array(max * k);
    this.p = f(3); this.v = f(3); this.q = f(4); this.w = f(3); this.s = f(3); this.c = f(3); this.sc = f(3);
    this.rad = f(1); this.cd = f(1); this.e = f(1); this.mu = f(1); this.mass = f(1); this.age = f(1); this.life = f(1);
    this.glow = f(1); this.cool = f(1); this.rest = f(1); this.chk = f(1); this.floor = f(1); this.fade = f(1); this.flat = f(1);
    this.beh = new Uint8Array(max); this.sleep = new Uint8Array(max); this.wet = new Uint8Array(max); this.gen = new Uint8Array(max); this.sound = new Uint8Array(max);
    this.ref = new Array(max).fill(null);
    this.list = new Int32Array(max); this.at = new Int32Array(max).fill(-1); this.n = 0;
    this.free = new Int32Array(max); this.nf = max;
    for (let i = 0; i < max; i++) this.free[i] = max - 1 - i;
  }
  alloc() {
    let i;
    if (this.nf > 0 && this.n < this.cap) i = this.free[--this.nf];
    else {
      // full: the oldest of a few live ones makes room (settled shards go before flying ones)
      let best = -1; let bs = -1;
      for (let k = 0; k < 6 && k < this.n; k++) {
        const j = this.list[(k * 7919 + this.n * 31) % this.n];
        const sc = this.age[j] / Math.max(0.1, this.life[j]) + (this.sleep[j] ? 0.5 : 0);
        if (sc > bs) { bs = sc; best = j; }
      }
      if (best < 0) return -1;
      this.kill(best);
      i = this.free[--this.nf];
    }
    this.at[i] = this.n; this.list[this.n++] = i;
    return i;
  }
  kill(i) {
    const li = this.at[i];
    if (li < 0) return;
    const last = this.list[--this.n];
    this.list[li] = last; this.at[last] = li;
    this.at[i] = -1; this.ref[i] = null;
    this.free[this.nf++] = i;
  }
  setCap(c) {
    this.cap = Math.min(this.max, c);
    while (this.n > this.cap) this.kill(this.list[0]);
  }
}

// Billboards (puffs) and flat rings: simple particles without collision, also structure-of-arrays.
class Sprites {
  constructor(name, geo, mat, max) {
    this.max = max; this.cap = max;
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.name = name;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0; this.mesh.visible = false;
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.aAlpha = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aAlpha', this.aAlpha);
    const f = (k) => new Float32Array(max * k);
    this.p = f(3); this.v = f(3); this.c = f(3); this.age = f(1); this.life = f(1); this.s0 = f(1); this.s1 = f(1); this.a = f(1);
    this.drag = f(1); this.buoy = f(1); this.wk = f(1); this.floor = f(1);
    this.n = 0; this.head = 0;
  }
  // a ring buffer: the oldest goes first when it is full
  alloc() {
    if (this.n < this.cap) return this.n++;
    const i = this.head; this.head = (this.head + 1) % this.cap;
    return i;
  }
  setCap(c) { this.cap = Math.min(this.max, c); if (this.n > this.cap) this.n = this.cap; this.head = 0; }
}

export function createPhysFx({ scene, raycast, killY = -60, quality = 'high', seed = 1, onImpact = null } = {}) {
  const group = new THREE.Group();
  group.name = 'physfx';
  scene.add(group);
  const own = [];
  const keep = (x) => { own.push(x); return x; };
  const rnd = rng(seed);
  let Q = QUALITY[quality] || QUALITY.high;

  // ---- batches ----
  const chunkM = keep(patch(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.48, metalness: 0.42, flatShading: true }), { glow: true }));
  const glassM = keep(patch(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.06, metalness: 0.25, transparent: true, opacity: 0.8, side: THREE.DoubleSide, flatShading: true, depthWrite: false }), { glow: true }));
  const dropM = keep(patch(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.12, metalness: 0.08 }), { glow: true }));
  const chunks = new Bodies('debris:chunks', keep(chipGeo()), chunkM, MAXQ.chunk, false);
  const glass = new Bodies('debris:glass', keep(sliverGeo()), glassM, MAXQ.glass, false);
  const drops = new Bodies('debris:drops', keep(new THREE.SphereGeometry(1, 8, 6)), dropM, MAXQ.drop, true);
  // water: small clear beads, see-through and a little bright, so a splash reads as water and not as paint
  const sprayM = keep(patch(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.78, depthWrite: false }), { glow: true }));
  const spray = new Bodies('debris:spray', keep(new THREE.SphereGeometry(1, 8, 6)), sprayM, MAXQ.spray, true);
  glass.mesh.renderOrder = 4; spray.mesh.renderOrder = 5;
  const BATCH = { chunk: chunks, glass, drop: drops, spray };
  const ALL = [chunks, glass, drops, spray];

  // decals: blood, oil, coolant, wet marks, scorch
  const splatM = keep(patch(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.22, metalness: 0.05, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), { glow: true, alpha: true }));
  const splatG = keep(splatGeo());
  const splatMesh = new THREE.InstancedMesh(splatG, splatM, MAXQ.splat);
  splatMesh.name = 'debris:splats';
  splatMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  splatMesh.frustumCulled = false; splatMesh.receiveShadow = true; splatMesh.renderOrder = 1;
  splatMesh.setColorAt(0, new THREE.Color(1, 1, 1));
  const sGlow = new THREE.InstancedBufferAttribute(new Float32Array(MAXQ.splat), 1).setUsage(THREE.DynamicDrawUsage);
  const sAlpha = new THREE.InstancedBufferAttribute(new Float32Array(MAXQ.splat), 1).setUsage(THREE.DynamicDrawUsage);
  splatG.setAttribute('aGlow', sGlow); splatG.setAttribute('aAlpha', sAlpha);
  splatMesh.count = 0; splatMesh.visible = false;
  const D = {
    on: new Uint8Array(MAXQ.splat), m: new Float32Array(MAXQ.splat * 16), age: new Float32Array(MAXQ.splat), life: new Float32Array(MAXQ.splat),
    grow: new Float32Array(MAXQ.splat), sx: new Float32Array(MAXQ.splat), sz: new Float32Array(MAXQ.splat), run: new Float32Array(MAXQ.splat),
    c: new Float32Array(MAXQ.splat * 3), dark: new Float32Array(MAXQ.splat), a: new Float32Array(MAXQ.splat), glow: new Float32Array(MAXQ.splat),
    ref: new Array(MAXQ.splat).fill(null), off: new Float32Array(MAXQ.splat * 3), live: 0, head: 0,
  };

  const puffMat = keep(new THREE.ShaderMaterial({ vertexShader: BILL_VS, fragmentShader: PUFF_FS, transparent: true, depthWrite: false }));
  const puffs = new Sprites('debris:puffs', keep(new THREE.PlaneGeometry(2, 2)), puffMat, MAXQ.puff);
  puffs.mesh.renderOrder = 6;
  const ringMat = keep(new THREE.ShaderMaterial({ vertexShader: RING_VS, fragmentShader: RING_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  const ringGeo = keep(new THREE.PlaneGeometry(2, 2));
  ringGeo.rotateX(-Math.PI / 2);
  const rings = new Sprites('debris:rings', ringGeo, ringMat, MAXQ.ring);
  rings.mesh.renderOrder = 5;
  group.add(splatMesh, chunks.mesh, drops.mesh, glass.mesh, spray.mesh, rings.mesh, puffs.mesh);

  // ---- the world: water, waterfalls, wind ----
  const waters = [];     // { top, minX, maxX, minZ, maxZ } or { top, cx, cz, r } (a pool at a waterfall's foot)
  const sheets = [];     // waterfalls: { x, y, z, w, h, yaw, nx, nz }
  const wind = { x: 0, z: 0 };
  let onSplash = null;   // (x, y, z, mass, speed, kind) — set by the recipes
  function waterTop(x, z) {
    for (let k = 0; k < waters.length; k++) {
      const w = waters[k];
      if (w.r !== undefined) { const dx = x - w.cx; const dz = z - w.cz; if (dx * dx + dz * dz < w.r * w.r) return w.top; } else if (x >= w.minX && x <= w.maxX && z >= w.minZ && z <= w.maxZ) return w.top;
    }
    return null;
  }
  // inside a waterfall's falling sheet? returns the sheet or null
  function sheetAt(x, y, z) {
    for (let k = 0; k < sheets.length; k++) {
      const f = sheets[k];
      if (y < f.y - 0.2 || y > f.y + f.h) continue;
      const dx = x - f.x; const dz = z - f.z;
      const lz = dx * f.nx + dz * f.nz;
      if (lz < -0.35 || lz > 0.9) continue;
      const lx = dx * f.nz - dz * f.nx;
      if (Math.abs(lx) < f.w / 2) return f;
    }
    return null;
  }

  // ---- rays: reused origin/direction, a budget per frame ----
  const RO = { x: 0, y: 0, z: 0 }; const RDir = { x: 0, y: 0, z: 0 };
  let rays = 0;
  let raysTotal = 0;
  function cast(x, y, z, dx, dy, dz, len) {
    if (!raycast) return null;
    rays++;
    RO.x = x; RO.y = y; RO.z = z; RDir.x = dx; RDir.y = dy; RDir.z = dz;
    try { return raycast(RO, RDir, len); } catch { return null; }
  }
  function floorAt(x, y, z, depth = 12) {
    const h = cast(x, y + 0.3, z, 0, -1, 0, depth);
    return h ? h.point.y : -1e9;
  }

  // ---- spawning ----
  // spec: { x, y, z, vx, vy, vz, size (m, the long side), r, g, b, glow, cool, life, e, mu, density, beh, cd, flat, splat: [r, g, b] }
  const TMPQ = new THREE.Quaternion(); const TMPE = new THREE.Euler();
  function body(kind, s) {
    const B = BATCH[kind];
    if (!B) return -1;
    const i = B.alloc();
    if (i < 0) return -1;
    const i3 = i * 3; const i4 = i * 4;
    B.p[i3] = s.x; B.p[i3 + 1] = s.y; B.p[i3 + 2] = s.z;
    B.v[i3] = s.vx || 0; B.v[i3 + 1] = s.vy || 0; B.v[i3 + 2] = s.vz || 0;
    const size = s.size || 0.1;
    if (B.drop) { B.s[i3] = size; B.s[i3 + 1] = size; B.s[i3 + 2] = size; B.q[i4 + 3] = 1; } else {
      const sx = size * (0.7 + rnd() * 0.5); const sz = size * (0.55 + rnd() * 0.45);
      B.s[i3] = sx; B.s[i3 + 1] = s.thick !== undefined ? s.thick * size : size * (0.75 + rnd() * 0.5); B.s[i3 + 2] = sz;
      TMPE.set(rnd() * 6.283, rnd() * 6.283, rnd() * 6.283);
      TMPQ.setFromEuler(TMPE);
      B.q[i4] = TMPQ.x; B.q[i4 + 1] = TMPQ.y; B.q[i4 + 2] = TMPQ.z; B.q[i4 + 3] = TMPQ.w;
      const spin = s.spin !== undefined ? s.spin : 14;
      B.w[i3] = (rnd() - 0.5) * spin; B.w[i3 + 1] = (rnd() - 0.5) * spin; B.w[i3 + 2] = (rnd() - 0.5) * spin;
    }
    if (B.drop) { B.w[i3] = 0; B.w[i3 + 1] = 0; B.w[i3 + 2] = 0; }
    // collision radius: a flat chip rests on its thin side
    B.rad[i] = B.drop ? size * 0.9 : Math.max(0.012, size * 0.3);
    const density = s.density || 2.5;
    B.mass[i] = density * size * size * size * 1000 * 0.4;          // kg-ish
    // quadratic drag: terminal speed ~ sqrt(g / cd); small and light → low terminal speed, drifts in the wind
    B.cd[i] = s.cd !== undefined ? s.cd : Math.min(6, 0.005 / Math.max(0.004, size * density / 2.5));
    B.e[i] = s.e !== undefined ? s.e : 0.3; B.mu[i] = s.mu !== undefined ? s.mu : 0.5;
    B.age[i] = 0; B.life[i] = s.life || 3; B.fade[i] = s.fade || 0.6;
    B.c[i3] = s.r; B.c[i3 + 1] = s.g; B.c[i3 + 2] = s.b;
    if (s.splat) { B.sc[i3] = s.splat[0]; B.sc[i3 + 1] = s.splat[1]; B.sc[i3 + 2] = s.splat[2]; } else { B.sc[i3] = -1; }
    B.glow[i] = s.glow || 0; B.cool[i] = s.cool || 0;
    B.beh[i] = s.beh || SOLID; B.sleep[i] = 0; B.rest[i] = 0; B.chk[i] = 0; B.gen[i] = s.gen || 0; B.sound[i] = s.sound || 0;
    B.flat[i] = s.flat !== undefined ? s.flat : 1;
    B.floor[i] = s.floor !== undefined ? s.floor : -1e9;
    // already in water (or thrown off something standing under a waterfall): no entry splash for it
    const wt0 = waters.length ? waterTop(s.x, s.z) : null;
    B.wet[i] = (wt0 !== null && s.y < wt0) || (sheets.length && sheetAt(s.x, s.y, s.z)) ? 1 : 0;
    B.ref[i] = null;
    return i;
  }
  function puff(x, y, z, vx, vy, vz, s0, s1, life, r, g, b, a, drag = 2, buoy = 0, wk = 1, floor = -1e9) {
    const P = puffs; const i = P.alloc(); const i3 = i * 3;
    P.p[i3] = x; P.p[i3 + 1] = y; P.p[i3 + 2] = z; P.v[i3] = vx; P.v[i3 + 1] = vy; P.v[i3 + 2] = vz;
    P.c[i3] = r; P.c[i3 + 1] = g; P.c[i3 + 2] = b; P.age[i] = 0; P.life[i] = life; P.s0[i] = s0; P.s1[i] = s1; P.a[i] = a;
    P.drag[i] = drag; P.buoy[i] = buoy; P.wk[i] = wk; P.floor[i] = floor;
    return i;
  }
  function ring(x, y, z, r0, r1, life, a = 0.7, r = 0.85, g = 0.95, b = 1, delay = 0) {
    const P = rings; const i = P.alloc(); const i3 = i * 3;
    P.p[i3] = x; P.p[i3 + 1] = y; P.p[i3 + 2] = z; P.c[i3] = r; P.c[i3 + 1] = g; P.c[i3 + 2] = b;
    P.age[i] = -delay; P.life[i] = life; P.s0[i] = r0; P.s1[i] = r1; P.a[i] = a;
    return i;
  }
  // A decal on a surface: n = its normal, (tx, ty, tz) = the way it is stretched (the drop's slide), stretch ≥ 1.
  // It is kept inside the face it lies on (no blood hanging in the air past a ledge) and rides moving solids.
  const BX = new THREE.Vector3(); const BY = new THREE.Vector3(); const BZ = new THREE.Vector3(); const MB = new THREE.Matrix4();
  function decal(x, y, z, nx, ny, nz, tx, ty, tz, size, stretch, r, g, b, opt = null) {
    const i = D.head; D.head = (D.head + 1) % Q.splat;
    const ref = opt && opt.ref;
    // fit into the face of the box that was hit
    let sz = size; let st = stretch;
    if (ref && ref.maxX !== undefined) {
      const m = 0.02;
      let room;
      if (Math.abs(ny) > 0.5) room = Math.min(x - ref.minX, ref.maxX - x, z - ref.minZ, ref.maxZ - z);
      else if (Math.abs(nx) > 0.5) room = Math.min(z - ref.minZ, ref.maxZ - z, (y - ref.minY) * 2.2, ref.maxY - y);
      else room = Math.min(x - ref.minX, ref.maxX - x, (y - ref.minY) * 2.2, ref.maxY - y);
      room -= m;
      if (room <= 0.015) return -1;
      if (sz * st > room) { st = Math.max(1, Math.min(st, room / sz)); sz = Math.min(sz, room / st); }
    }
    BY.set(nx, ny, nz).normalize();
    BZ.set(tx, ty, tz).addScaledVector(BY, -(tx * BY.x + ty * BY.y + tz * BY.z));
    if (BZ.lengthSq() < 1e-6) {
      // no slide to follow: any way round on a floor, straight down on a wall
      if (Math.abs(BY.y) > 0.5) { const a = rnd() * 6.283; BZ.set(Math.cos(a), 0, Math.sin(a)); } else BZ.set(0, -1, 0);
      BZ.addScaledVector(BY, -BZ.dot(BY));
    }
    BZ.normalize();
    BX.crossVectors(BY, BZ).normalize();
    MB.makeBasis(BX, BY, BZ);
    const lift = 0.006 + (i % 7) * 0.0012;     // a hair above the surface, a little different for each
    MB.setPosition(x + BY.x * lift, y + BY.y * lift, z + BY.z * lift);
    MB.toArray(D.m, i * 16);
    D.on[i] = 1; D.age[i] = 0; D.life[i] = (opt && opt.life) || Q.decal; D.grow[i] = (opt && opt.grow) || 0.22;
    D.sx[i] = sz; D.sz[i] = sz * st; D.run[i] = (opt && opt.run) || 0;
    D.c[i * 3] = r; D.c[i * 3 + 1] = g; D.c[i * 3 + 2] = b;
    D.dark[i] = (opt && opt.dark) || 0; D.a[i] = (opt && opt.alpha) || 0.95; D.glow[i] = (opt && opt.glow) || 0;
    D.ref[i] = ref && ref.kind && ref.kind !== 'static' && ref.x !== undefined ? ref : null;
    if (D.ref[i]) { D.off[i * 3] = x - ref.x; D.off[i * 3 + 1] = y - ref.y; D.off[i * 3 + 2] = z - ref.z; }
    return i;
  }
  // an explosion or a ground-pound: wakes and throws every body within radius
  function impulse(x, y, z, radius, strength, up = 0.6) {
    let n = 0;
    for (const B of ALL) {
      for (let li = 0; li < B.n; li++) {
        const i = B.list[li]; const i3 = i * 3;
        const dx = B.p[i3] - x; const dy = B.p[i3 + 1] - y; const dz = B.p[i3 + 2] - z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > radius * radius) continue;
        const d = Math.sqrt(d2) || 0.01;
        const k = strength * (1 - d / radius) * (0.7 + rnd() * 0.6) / Math.max(0.6, Math.sqrt(B.mass[i] * 0.05 + 0.4));
        B.v[i3] += (dx / d) * k * (1 - up); B.v[i3 + 1] += k * up + Math.max(0, dy / d) * k * 0.3; B.v[i3 + 2] += (dz / d) * k * (1 - up);
        if (!B.drop) { B.w[i3] += (rnd() - 0.5) * k * 6; B.w[i3 + 1] += (rnd() - 0.5) * k * 6; B.w[i3 + 2] += (rnd() - 0.5) * k * 6; }
        B.sleep[i] = 0; B.rest[i] = 0; n++;
      }
    }
    return n;
  }

  // ---- simulation ----
  const qa = new THREE.Quaternion(); const qb = new THREE.Quaternion(); const va = new THREE.Vector3(); const vb = new THREE.Vector3();
  let camX = 0; let camY = 0; let camZ = 0;
  let impactsThis = 0;
  function step(B, dt) {
    const p = B.p; const v = B.v; const q = B.q; const w = B.w;
    const sim2 = Q.sim * Q.sim;
    for (let li = B.n - 1; li >= 0; li--) {
      const i = B.list[li]; const i3 = i * 3; const i4 = i * 4;
      const age = B.age[i] + dt; B.age[i] = age;
      if (age >= B.life[i] || p[i3 + 1] < killY) { B.kill(i); continue; }
      if (B.cool[i] > 0) B.glow[i] *= Math.exp(-B.cool[i] * dt);
      if (B.beh[i] === SPARK && B.glow[i] < 0.04 && age > 0.2) { B.kill(i); continue; }
      if (B.sleep[i]) {
        // riding a moving solid; every so often: is the floor still there?
        const ref = B.ref[i];
        if (ref && ref.vel && (ref.vel.x || ref.vel.y || ref.vel.z)) { p[i3] += ref.vel.x * dt; p[i3 + 1] += ref.vel.y * dt; p[i3 + 2] += ref.vel.z * dt; }
        B.chk[i] -= dt;
        if (B.chk[i] <= 0 && rays < Q.rays) {
          B.chk[i] = CHECK_T + rnd() * 0.15;
          const h = cast(p[i3], p[i3 + 1], p[i3 + 2], 0, -1, 0, B.rad[i] + 0.08);
          if (!h || (h.ref && h.ref.solid === false)) { B.sleep[i] = 0; B.rest[i] = 0; B.ref[i] = null; } else B.ref[i] = h.ref || null;
        }
        continue;
      }
      // far from the camera: no rays — drops just go, solids fall onto the floor they were thrown over
      const dx0 = p[i3] - camX; const dy0 = p[i3 + 1] - camY; const dz0 = p[i3 + 2] - camZ;
      const far = dx0 * dx0 + dy0 * dy0 + dz0 * dz0 > sim2;
      if (far && B.drop) { B.kill(i); continue; }
      let vx = v[i3]; let vy = v[i3 + 1]; let vz = v[i3 + 2];
      const x0 = p[i3]; const y0 = p[i3 + 1]; const z0 = p[i3 + 2];
      // water: heavy drag below the surface, a little buoyancy for light things
      const wt = waters.length ? waterTop(x0, z0) : null;
      const under = wt !== null && y0 < wt;
      // forces: gravity and drag against the air (which moves with the wind) or the water
      let fx = wind.x; let fz = wind.z; let fy = 0;
      const sh = sheets.length && !under ? sheetAt(x0, y0, z0) : null;
      if (sh) { fy = -9; fx += sh.nx * 3; fz += sh.nz * 3; }
      const rx = vx - fx; const ry = vy - fy; const rz = vz - fz;
      const sp = Math.sqrt(rx * rx + ry * ry + rz * rz);
      let k = (B.cd[i] * sp + 0.05) * dt * (sh ? 4 : 1);
      if (under) k = Math.max(k, (B.beh[i] === SOLID ? 4 : 10) * dt);
      if (k > 0.9) k = 0.9;
      vx -= rx * k; vy -= ry * k; vz -= rz * k;
      vy -= G * dt * (under ? 0.35 : 1);
      // move, swept against the level's solids
      let mx = vx * dt; let my = vy * dt; let mz = vz * dt;
      let cheapFloor = false;
      const L = Math.sqrt(mx * mx + my * my + mz * mz);
      const rad = B.rad[i];
      let hit = null;
      if (L > 1e-5) {
        if (!far && rays < Q.rays) hit = cast(x0, y0, z0, mx / L, my / L, mz / L, L + rad);
        else if (y0 + my - rad < B.floor[i] && y0 - rad >= B.floor[i] - 0.05) {
          // out of rays this frame (or far away): the last known floor stands in
          if (B.drop) { B.kill(i); continue; }
          my = B.floor[i] + rad - y0; vy = Math.abs(vy) > Math.max(1.5, G * dt * 2.5) ? -vy * B.e[i] : 0; vx *= 0.9; vz *= 0.9;
          cheapFloor = true;
        }
      }
      let contactUp = cheapFloor;
      if (hit) {
        const nx = hit.normal.x; const ny = hit.normal.y; const nz = hit.normal.z;
        p[i3] = hit.point.x + nx * (rad + 0.002); p[i3 + 1] = hit.point.y + ny * (rad + 0.002); p[i3 + 2] = hit.point.z + nz * (rad + 0.002);
        const vn = vx * nx + vy * ny + vz * nz;
        const impact = vn < 0 ? -vn : 0;
        const beh = B.beh[i];
        if (beh === LIQUID || beh === WATER) {
          if (onDrop) onDrop(B, i, hit, impact, vx, vy, vz);
          B.kill(i); continue;
        }
        if (vn < 0) {
          // a resting contact (what one frame of gravity adds) does not bounce, whatever the frame rate
          const e = impact > Math.max(1.2, G * dt * 2.5) ? B.e[i] : 0;
          const jn = -(1 + e) * vn;
          vx += nx * jn; vy += ny * jn; vz += nz * jn;
          // Coulomb friction: the tangential speed loses at most mu × the normal impulse
          const vn2 = vx * nx + vy * ny + vz * nz;
          const tx = vx - nx * vn2; const ty = vy - ny * vn2; const tz = vz - nz * vn2;
          const tl = Math.sqrt(tx * tx + ty * ty + tz * tz);
          if (tl > 1e-6) {
            const jt = Math.min(B.mu[i] * jn, tl) / tl;
            vx -= tx * jt; vy -= ty * jt; vz -= tz * jt;
            if (!B.drop) {
              // the contact spins it: roll along the slide, lose some of the old tumble
              const kr = Math.min(1, 0.5 * B.mu[i] * jn / Math.max(0.05, tl));
              const wl = 0.55 + 0.25 * (1 - B.mu[i]);
              w[i3] = w[i3] * wl + (ny * tz - nz * ty) / rad * kr * 0.35;
              w[i3 + 1] = w[i3 + 1] * wl + (nz * tx - nx * tz) / rad * kr * 0.35;
              w[i3 + 2] = w[i3 + 2] * wl + (nx * ty - ny * tx) / rad * kr * 0.35;
            }
          }
          if (impact > 2 && onImpact && B.sound[i] && impactsThis < 3) {
            const cx = p[i3] - camX; const cz = p[i3 + 2] - camZ;
            if (cx * cx + cz * cz < 400) { impactsThis++; onImpact(B.sound[i], impact, p[i3], p[i3 + 1], p[i3 + 2]); }
          }
          // brittle and hit hard: it breaks again (once); the pieces are spawned before this one is freed
          if (B === glass && impact > 7 && B.gen[i] === 0 && B.s[i3] > 0.06 && onShatter && onShatter(B, i, impact, nx, ny, nz)) { B.kill(i); continue; }
        }
        if (ny > 0.6) { contactUp = true; B.floor[i] = hit.point.y; B.ref[i] = hit.ref || null; }
        if (beh === SPARK) B.glow[i] *= 0.7;
      } else {
        p[i3] = x0 + mx; p[i3 + 1] = y0 + my; p[i3 + 2] = z0 + mz;
      }
      // entering water or a waterfall: a splash (once)
      if (waters.length || sheets.length) {
        const top = waters.length ? waterTop(p[i3], p[i3 + 2]) : null;
        const inW = (top !== null && p[i3 + 1] < top) || (sh !== null);
        if (inW && !B.wet[i]) {
          B.wet[i] = 1;
          const spd = Math.sqrt(vx * vx + vy * vy + vz * vz);
          if (onSplash) onSplash(p[i3], top !== null && p[i3 + 1] < top ? top : p[i3 + 1], p[i3 + 2], B.mass[i], spd, B.beh[i] === WATER || B.beh[i] === LIQUID ? 'drop' : 'body');
          if (B.beh[i] === WATER || B.beh[i] === SPARK) { B.kill(i); continue; }
          if (B.beh[i] === LIQUID) { B.kill(i); continue; }
        } else if (!inW && B.wet[i] && top === null) B.wet[i] = 0;
      }
      v[i3] = vx; v[i3 + 1] = vy; v[i3 + 2] = vz;
      if (!B.drop) {
        // tumble: integrate the orientation with the angular velocity
        const wx = w[i3]; const wy = w[i3 + 1]; const wz = w[i3 + 2];
        const qx = q[i4]; const qy = q[i4 + 1]; const qz = q[i4 + 2]; const qw = q[i4 + 3];
        const h = 0.5 * dt;
        let nqx = qx + h * (wx * qw + wy * qz - wz * qy);
        let nqy = qy + h * (wy * qw + wz * qx - wx * qz);
        let nqz = qz + h * (wz * qw + wx * qy - wy * qx);
        let nqw = qw + h * (-wx * qx - wy * qy - wz * qz);
        const ql = 1 / Math.sqrt(nqx * nqx + nqy * nqy + nqz * nqz + nqw * nqw);
        nqx *= ql; nqy *= ql; nqz *= ql; nqw *= ql;
        q[i4] = nqx; q[i4 + 1] = nqy; q[i4 + 2] = nqz; q[i4 + 3] = nqw;
        const wd = Math.exp(-(contactUp ? 5 : 0.25) * dt);
        w[i3] = wx * wd; w[i3 + 1] = wy * wd; w[i3 + 2] = wz * wd;
      }
      // resting on a floor: lay the flat face down, then sleep
      if (contactUp) {
        const v2 = vx * vx + vy * vy + vz * vz;
        if (!B.drop && B.flat[i] > 0 && v2 < 4) {
          qa.set(q[i4], q[i4 + 1], q[i4 + 2], q[i4 + 3]);
          va.set(0, 1, 0).applyQuaternion(qa);
          vb.set(0, va.y >= 0 ? 1 : -1, 0);
          qb.setFromUnitVectors(va, vb).multiply(qa);
          qa.slerp(qb, Math.min(1, dt * 10 * B.flat[i]));
          q[i4] = qa.x; q[i4 + 1] = qa.y; q[i4 + 2] = qa.z; q[i4 + 3] = qa.w;
        }
        if (v2 < SLEEP_V2 + G * G * dt * dt) {
          B.rest[i] += dt;
          if (B.rest[i] > REST_T) { B.sleep[i] = 1; B.chk[i] = CHECK_T + rnd() * 0.2; v[i3] = 0; v[i3 + 1] = 0; v[i3 + 2] = 0; w[i3] = 0; w[i3 + 1] = 0; w[i3 + 2] = 0; }
        } else B.rest[i] = 0;
      } else B.rest[i] = 0;
    }
  }
  let onDrop = null;
  let onShatter = null;

  // ---- drawing: live instances packed to the front, only that range uploaded ----
  const upload = (attr, n, k) => {
    if (attr.clearUpdateRanges) { attr.clearUpdateRanges(); attr.addUpdateRange(0, n * k); }
    attr.needsUpdate = true;
  };
  function draw(B) {
    const M = B.mesh.instanceMatrix.array; const C = B.mesh.instanceColor.array; const GL = B.aGlow.array;
    const p = B.p; const q = B.q; const s = B.s; const v = B.v;
    let n = 0;
    for (let li = 0; li < B.n; li++) {
      const i = B.list[li]; const i3 = i * 3; const i4 = i * 4;
      // nothing is drawn within half a metre (plus its own size) of the camera: no shard or bead over the lens
      const cx = p[i3] - camX; const cy = p[i3 + 1] - camY; const cz = p[i3 + 2] - camZ; const nr = 0.5 + s[i3] * 1.5;
      if (cx * cx + cy * cy + cz * cz < nr * nr) continue;
      const left = B.life[i] - B.age[i];
      const f = left < B.fade[i] ? Math.max(0, left / B.fade[i]) : 1;
      let qx; let qy; let qz; let qw; let sx = s[i3] * f; let sy = s[i3 + 1] * f; let sz = s[i3 + 2] * f;
      if (B.drop) {
        // a drop is a bead stretched along its flight; a spark a thin streak
        const vx = v[i3]; const vy = v[i3 + 1]; const vz = v[i3 + 2];
        const vl = Math.sqrt(vx * vx + vy * vy + vz * vz);
        if (vl > 1e-4) {
          const ux = vx / vl; const uy = vy / vl; const uz = vz / vl;
          if (uy < -0.9999) { qx = 1; qy = 0; qz = 0; qw = 0; } else { qx = uz; qy = 0; qz = -ux; qw = 1 + uy; const l = 1 / Math.sqrt(qx * qx + qz * qz + qw * qw); qx *= l; qz *= l; qw *= l; }
          // a spark is a thin hot streak; flying water a short streak; blood a slightly drawn-out bead
          const st = B.beh[i] === SPARK ? 1 + Math.min(7, vl * 0.5) : B.beh[i] === WATER ? 1 + Math.min(3.5, vl * 0.45) : 1 + Math.min(2.2, vl * 0.16);
          sy *= st; if (B.beh[i] === SPARK) { sx *= 0.6; sz *= 0.6; }
        } else { qx = 0; qy = 0; qz = 0; qw = 1; }
      } else { qx = q[i4]; qy = q[i4 + 1]; qz = q[i4 + 2]; qw = q[i4 + 3]; }
      const x2 = qx + qx; const y2 = qy + qy; const z2 = qz + qz;
      const xx = qx * x2; const xy = qx * y2; const xz = qx * z2; const yy = qy * y2; const yz = qy * z2; const zz = qz * z2;
      const wx = qw * x2; const wy = qw * y2; const wz = qw * z2;
      const o = n * 16;
      M[o] = (1 - (yy + zz)) * sx; M[o + 1] = (xy + wz) * sx; M[o + 2] = (xz - wy) * sx; M[o + 3] = 0;
      M[o + 4] = (xy - wz) * sy; M[o + 5] = (1 - (xx + zz)) * sy; M[o + 6] = (yz + wx) * sy; M[o + 7] = 0;
      M[o + 8] = (xz + wy) * sz; M[o + 9] = (yz - wx) * sz; M[o + 10] = (1 - (xx + yy)) * sz; M[o + 11] = 0;
      M[o + 12] = p[i3]; M[o + 13] = p[i3 + 1]; M[o + 14] = p[i3 + 2]; M[o + 15] = 1;
      C[n * 3] = B.c[i3]; C[n * 3 + 1] = B.c[i3 + 1]; C[n * 3 + 2] = B.c[i3 + 2];
      GL[n] = B.glow[i];
      n++;
    }
    B.mesh.count = n; B.mesh.visible = n > 0;
    if (n) { upload(B.mesh.instanceMatrix, n, 16); upload(B.mesh.instanceColor, n, 3); upload(B.aGlow, n, 1); }
  }
  function stepSprites(P, dt, billboard) {
    const M = P.mesh.instanceMatrix.array; const C = P.mesh.instanceColor.array; const A = P.aAlpha.array;
    let n = 0;
    for (let i = 0; i < P.n; i++) {
      const i3 = i * 3;
      const age = P.age[i] + dt; P.age[i] = age;
      if (age >= P.life[i]) continue;
      const t = Math.max(0, age) / P.life[i];
      let s;
      let a;
      if (age < 0) { s = 0; a = 0; } else if (billboard) {     // (age < 0: a ring that starts a moment later)
        const d = Math.min(0.95, P.drag[i] * dt);
        P.v[i3] += (wind.x * P.wk[i] - P.v[i3]) * d; P.v[i3 + 1] += (P.buoy[i] - P.v[i3 + 1]) * d * 0.6 + P.buoy[i] * dt * 0.2; P.v[i3 + 2] += (wind.z * P.wk[i] - P.v[i3 + 2]) * d;
        P.p[i3] += P.v[i3] * dt; P.p[i3 + 1] += P.v[i3 + 1] * dt; P.p[i3 + 2] += P.v[i3 + 2] * dt;
        if (P.p[i3 + 1] < P.floor[i]) { P.p[i3 + 1] = P.floor[i]; P.v[i3 + 1] = 0; }
        s = P.s0[i] + (P.s1[i] - P.s0[i]) * (1 - (1 - t) * (1 - t));
        a = P.a[i] * (t < 0.12 ? t / 0.12 : 1 - (t - 0.12) / 0.88);
      } else {
        s = P.s0[i] + (P.s1[i] - P.s0[i]) * (1 - (1 - t) * (1 - t) * (1 - t));
        a = P.a[i] * (1 - t) * (1 - t);
      }
      // packed: copy the live one down to slot n
      if (n !== i) {
        const n3 = n * 3;
        P.p[n3] = P.p[i3]; P.p[n3 + 1] = P.p[i3 + 1]; P.p[n3 + 2] = P.p[i3 + 2]; P.v[n3] = P.v[i3]; P.v[n3 + 1] = P.v[i3 + 1]; P.v[n3 + 2] = P.v[i3 + 2];
        P.c[n3] = P.c[i3]; P.c[n3 + 1] = P.c[i3 + 1]; P.c[n3 + 2] = P.c[i3 + 2];
        P.age[n] = P.age[i]; P.life[n] = P.life[i]; P.s0[n] = P.s0[i]; P.s1[n] = P.s1[i]; P.a[n] = P.a[i];
        P.drag[n] = P.drag[i]; P.buoy[n] = P.buoy[i]; P.wk[n] = P.wk[i]; P.floor[n] = P.floor[i];
      }
      const o = n * 16; const n3 = n * 3;
      M[o] = s; M[o + 1] = 0; M[o + 2] = 0; M[o + 3] = 0; M[o + 4] = 0; M[o + 5] = s; M[o + 6] = 0; M[o + 7] = 0;
      M[o + 8] = 0; M[o + 9] = 0; M[o + 10] = s; M[o + 11] = 0; M[o + 12] = P.p[n3]; M[o + 13] = P.p[n3 + 1]; M[o + 14] = P.p[n3 + 2]; M[o + 15] = 1;
      C[n3] = P.c[n3]; C[n3 + 1] = P.c[n3 + 1]; C[n3 + 2] = P.c[n3 + 2];
      A[n] = a;
      n++;
    }
    P.n = n; P.head = 0;
    P.mesh.count = n; P.mesh.visible = n > 0;
    if (n) { upload(P.mesh.instanceMatrix, n, 16); upload(P.mesh.instanceColor, n, 3); upload(P.aAlpha, n, 1); }
  }
  function stepDecals(dt) {
    // live decals are packed to the front (the mesh draws only those); D keeps each one in its own slot
    const M = splatMesh.instanceMatrix.array; const C = splatMesh.instanceColor.array; const A = sAlpha.array; const GL = sGlow.array;
    const m = D.m;
    let n = 0;
    for (let i = 0; i < Q.splat; i++) {
      if (!D.on[i]) continue;
      const age = D.age[i] + dt; D.age[i] = age;
      const ref = D.ref[i];
      if (age >= D.life[i] || (ref && ref.solid === false)) { D.on[i] = 0; D.ref[i] = null; continue; }
      const mo = i * 16; const o = n * 16;
      const grow = Math.min(1, age / D.grow[i]); const ge = 1 - (1 - grow) * (1 - grow);
      const run = D.run[i] > 0 ? 1 + D.run[i] * Math.min(1, age / 2.5) : 1;
      const sx = D.sx[i] * ge; const sz = D.sz[i] * ge * run;
      M[o] = m[mo] * sx; M[o + 1] = m[mo + 1] * sx; M[o + 2] = m[mo + 2] * sx; M[o + 3] = 0;
      M[o + 4] = m[mo + 4]; M[o + 5] = m[mo + 5]; M[o + 6] = m[mo + 6]; M[o + 7] = 0;
      // a wall drip runs down: shift the centre with the stretch so the top edge stays put
      const sh = D.run[i] > 0 ? (run - 1) * D.sz[i] * 0.5 : 0;
      M[o + 8] = m[mo + 8] * sz; M[o + 9] = m[mo + 9] * sz; M[o + 10] = m[mo + 10] * sz; M[o + 11] = 0;
      // on a moving solid it rides along (the offset was taken when it landed)
      const bx = ref ? ref.x + D.off[i * 3] : m[mo + 12]; const by = ref ? ref.y + D.off[i * 3 + 1] : m[mo + 13]; const bz = ref ? ref.z + D.off[i * 3 + 2] : m[mo + 14];
      M[o + 12] = bx + m[mo + 8] * sh; M[o + 13] = by + m[mo + 9] * sh; M[o + 14] = bz + m[mo + 10] * sh; M[o + 15] = 1;
      // it darkens as it dries, and fades away at the end
      const dk = D.dark[i] > 0 ? 1 - D.dark[i] * Math.min(1, Math.max(0, (age - 1) / 10)) : 1;
      C[n * 3] = D.c[i * 3] * dk; C[n * 3 + 1] = D.c[i * 3 + 1] * dk; C[n * 3 + 2] = D.c[i * 3 + 2] * dk;
      const left = D.life[i] - age;
      A[n] = D.a[i] * (left < 3 ? left / 3 : 1);
      GL[n] = D.glow[i] * (left < 3 ? left / 3 : 1) * Math.max(0.3, 1 - age / 12);
      n++;
    }
    D.live = n;
    splatMesh.count = n; splatMesh.visible = n > 0;
    if (n) { upload(splatMesh.instanceMatrix, n, 16); upload(splatMesh.instanceColor, n, 3); upload(sAlpha, n, 1); upload(sGlow, n, 1); }
  }

  let lastMs = 0;
  const api = {
    rnd, body, puff, ring, decal, impulse, cast, floorAt, waterTop, sheetAt, waters, sheets, wind,
    get quality() { return Q; },
    setQuality(q) {
      Q = QUALITY[q] || QUALITY.high;
      chunks.setCap(Q.chunk); glass.setCap(Q.glass); drops.setCap(Q.drop); spray.setCap(Q.spray);
      puffs.setCap(Q.puff); rings.setCap(Q.ring);
      if (D.head >= Q.splat) D.head = 0;
      for (let i = Q.splat; i < MAXQ.splat; i++) { D.on[i] = 0; D.ref[i] = null; }
      chunks.mesh.castShadow = !!Q.shadows;
    },
    set onSplash(f) { onSplash = f; },
    set onDrop(f) { onDrop = f; },
    set onShatter(f) { onShatter = f; },
    get batches() { return BATCH; },     // (tests and the debug hook)
    near(x, y, z, r) { const dx = x - camX; const dy = y - camY; const dz = z - camZ; return dx * dx + dy * dy + dz * dz < r * r; },
    camDist(x, y, z) { const dx = x - camX; const dy = y - camY; const dz = z - camZ; return Math.sqrt(dx * dx + dy * dy + dz * dz); },
    update(dt, cam) {
      if (!(dt > 0)) return;
      const t0 = performance.now();
      if (dt > 1 / 15) dt = 1 / 15;      // a slow frame: one longer step (the swept rays keep it honest)
      if (cam) { camX = cam.x; camY = cam.y; camZ = cam.z; }
      rays = 0; impactsThis = 0;
      step(chunks, dt); step(glass, dt); step(drops, dt); step(spray, dt);
      raysTotal += rays;
      draw(chunks); draw(glass); draw(drops); draw(spray);
      stepSprites(puffs, dt, true);
      stepSprites(rings, dt, false);
      stepDecals(dt);
      lastMs = lastMs * 0.9 + (performance.now() - t0) * 0.1;
    },
    stats() {
      return { chunks: chunks.n, glass: glass.n, drops: drops.n, spray: spray.n, puffs: puffs.n, rings: rings.n, decals: D.live,
        sleeping: [chunks, glass].reduce((a, B) => { let s = 0; for (let k = 0; k < B.n; k++) s += B.sleep[B.list[k]]; return a + s; }, 0),
        walls: (() => { let w = 0; for (let i = 0; i < MAXQ.splat; i++) if (D.on[i] && Math.abs(D.m[i * 16 + 5]) < 0.5) w++; return w; })(),
        rays, raysTotal, ms: +lastMs.toFixed(3), quality: Object.keys(QUALITY).find((k) => QUALITY[k] === Q) };
    },
    clear() {
      for (const B of ALL) while (B.n) B.kill(B.list[0]);
      puffs.n = 0; rings.n = 0;
      for (let i = 0; i < MAXQ.splat; i++) { D.on[i] = 0; D.ref[i] = null; }
      splatMesh.count = 0; splatMesh.visible = false; D.live = 0;
    },
    dispose() {
      scene.remove(group);
      for (const m of [chunks.mesh, glass.mesh, drops.mesh, spray.mesh, splatMesh, puffs.mesh, rings.mesh]) m.dispose?.();
      for (const o of own) { try { o.dispose(); } catch { /* ignore */ } }
    },
  };
  api.setQuality(quality);
  return api;
}
