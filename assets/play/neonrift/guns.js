// VERAQIS Play — NEON RIFT: the guns as objects — the one a hero holds and the one floating on a pick-up.
// Each weapon has its own silhouette so a glance tells them apart: a compact blaster, a twin-barrel
// scatter gun, a long rail with coils, a frost projector with an ice tank, a nova tube launcher and an arc
// caster with copper rings. Built from a few primitives with shared materials; the barrel points along +Z,
// the grip is at the origin.
import * as THREE from '../vendor/three.min.js';

// the modelled guns (Blender, _dev/blender/guns.py): swapped in for the primitive ones once loaded
const GLB = new URL('./heroes/guns.glb', import.meta.url).href;
let models = null;
const waiting = new Set();
const MUZZLE = { blaster: [0.04, 0.33], scatter: [0.05, 0.51], rail: [0.045, 0.72], frost: [0.04, 0.32], nova: [0.07, 0.4], arc: [0.045, 0.4] };
function swapIn(g) {
  const src = models && models[g.userData.kind];
  if (!src) return;
  for (const c of [...g.children]) if (c !== g.userData.muzzle) g.remove(c);
  const m = src.clone(true);
  m.position.set(0, 0, 0);
  m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = true; } });
  g.add(m);
  const mz = MUZZLE[g.userData.kind];
  if (mz) g.userData.muzzle.position.set(0, mz[0], mz[1]);
}
try {
  if (!new URLSearchParams(location.search).has('classic')) {
    fetch(GLB).then((r) => (r.ok ? r.arrayBuffer() : null)).then((buf) => {
      if (!buf) return;
      new THREE.GLTFLoader().parse(buf, '', (gltf) => {
        models = {};
        for (const k of Object.keys(MUZZLE)) { const o = gltf.scene.getObjectByName('gun_' + k); if (o) models[k] = o; }
        for (const g of waiting) swapIn(g);
        waiting.clear();
      }, () => {});
    }).catch(() => {});
  }
} catch { /* no fetch: the primitive guns stay */ }
const COLORS = { blaster: '#ff7a3d', scatter: '#facc15', rail: '#a78bfa', frost: '#7dd3fc', nova: '#fb7185', arc: '#c4f542' };
const cache = new Map();
function mats(kind) {
  let m = cache.get(kind);
  if (m) return m;
  const c = COLORS[kind] || '#ffffff';
  m = {
    body: new THREE.MeshStandardMaterial({ color: '#2a2f3a', roughness: 0.42, metalness: 0.75 }),
    trim: new THREE.MeshStandardMaterial({ color: '#8b93a3', roughness: 0.3, metalness: 0.9 }),
    grip: new THREE.MeshStandardMaterial({ color: '#16181f', roughness: 0.85, metalness: 0.1 }),
    glow: new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.2, roughness: 0.3, metalness: 0.1 }),
    copper: new THREE.MeshStandardMaterial({ color: '#c26b3a', roughness: 0.35, metalness: 0.95 }),
    glass: new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.9, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.8 }),
  };
  cache.set(kind, m);
  return m;
}
const G = {};
function geo(key, make) { return G[key] || (G[key] = make()); }
const box = (w, h, d) => geo(`b${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (r, l, n = 14) => geo(`c${r}|${l}|${n}`, () => { const g = new THREE.CylinderGeometry(r, r, l, n); g.rotateX(Math.PI / 2); return g; });
const cone = (r0, r1, l, n = 14) => geo(`k${r0}|${r1}|${l}|${n}`, () => { const g = new THREE.CylinderGeometry(r1, r0, l, n); g.rotateX(Math.PI / 2); return g; });
const ring = (r, t) => geo(`r${r}|${t}`, () => new THREE.TorusGeometry(r, t, 8, 20));
function part(g, m, x, y, z, rx = 0) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; return o; }

export function makeGun(kind) {
  const M = mats(kind);
  const g = new THREE.Group();
  g.name = 'gun:' + kind;
  // a grip and trigger guard every gun shares
  g.add(part(box(0.055, 0.13, 0.07), M.grip, 0, -0.06, -0.01, -0.25));
  if (kind === 'scatter') {
    g.add(part(box(0.11, 0.09, 0.34), M.body, 0, 0.03, 0.08));
    g.add(part(cyl(0.028, 0.34), M.trim, -0.03, 0.05, 0.36), part(cyl(0.028, 0.34), M.trim, 0.03, 0.05, 0.36));
    g.add(part(box(0.07, 0.05, 0.16), M.grip, 0, -0.025, 0.3));          // pump
    g.add(part(box(0.115, 0.018, 0.22), M.glow, 0, 0.083, 0.06));
    g.add(part(box(0.06, 0.07, 0.16), M.body, 0, 0.0, -0.14));
  } else if (kind === 'rail') {
    g.add(part(box(0.08, 0.1, 0.3), M.body, 0, 0.03, 0.0));
    g.add(part(box(0.022, 0.035, 0.62), M.trim, -0.03, 0.05, 0.42), part(box(0.022, 0.035, 0.62), M.trim, 0.03, 0.05, 0.42));
    for (let i = 0; i < 4; i++) { const r = part(ring(0.05, 0.011), M.glow, 0, 0.05, 0.22 + i * 0.13); g.add(r); }
    g.add(part(cyl(0.012, 0.62, 8), M.glow, 0, 0.05, 0.42));
    g.add(part(box(0.03, 0.05, 0.12), M.trim, 0, 0.1, 0.02));            // scope
  } else if (kind === 'frost') {
    g.add(part(box(0.1, 0.1, 0.28), M.body, 0, 0.03, 0.06));
    const tank = part(geo('oct', () => new THREE.OctahedronGeometry(0.075, 1)), M.glass, 0, 0.12, -0.02); tank.scale.set(0.9, 0.8, 1.5); g.add(tank);
    g.add(part(cone(0.035, 0.06, 0.16), M.trim, 0, 0.04, 0.28));
    g.add(part(cyl(0.04, 0.02), M.glow, 0, 0.04, 0.37));
    g.add(part(box(0.104, 0.016, 0.1), M.glow, 0, 0.08, 0.14));
  } else if (kind === 'nova') {
    g.add(part(cyl(0.07, 0.5, 18), M.body, 0, 0.07, 0.12));
    g.add(part(ring(0.072, 0.012), M.glow, 0, 0.07, 0.37), part(ring(0.072, 0.012), M.trim, 0, 0.07, -0.13));
    g.add(part(cyl(0.052, 0.03, 18), M.glow, 0, 0.07, 0.38));
    g.add(part(box(0.03, 0.06, 0.08), M.trim, 0, 0.16, 0.05));
    g.add(part(box(0.05, 0.09, 0.06), M.grip, 0, -0.02, 0.2, -0.2));     // front grip
  } else if (kind === 'arc') {
    g.add(part(box(0.09, 0.1, 0.24), M.body, 0, 0.03, 0.02));
    for (let i = 0; i < 3; i++) g.add(part(ring(0.055 - i * 0.008, 0.012), M.copper, 0, 0.05, 0.17 + i * 0.07));
    g.add(part(cyl(0.014, 0.26, 8), M.trim, 0, 0.05, 0.25));
    g.add(part(geo('tip', () => new THREE.SphereGeometry(0.04, 12, 8)), M.glow, 0, 0.05, 0.39));
    g.add(part(box(0.094, 0.016, 0.12), M.glow, 0, 0.088, -0.02));
  } else {
    // blaster: compact, a heat-sink fin and an energy cell
    g.add(part(box(0.075, 0.1, 0.27), M.body, 0, 0.03, 0.05));
    g.add(part(cyl(0.03, 0.16), M.trim, 0, 0.045, 0.25));
    g.add(part(cyl(0.034, 0.02), M.glow, 0, 0.045, 0.33));
    g.add(part(box(0.078, 0.016, 0.16), M.glow, 0, 0.087, 0.05));
    g.add(part(box(0.012, 0.05, 0.12), M.trim, 0, 0.11, 0.0));
    g.add(part(box(0.04, 0.05, 0.06), M.glow, 0, -0.03, 0.12));
  }
  // the muzzle (where shots leave)
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.05, { scatter: 0.53, rail: 0.74, frost: 0.38, nova: 0.39, arc: 0.43 }[kind] || 0.34);
  g.add(muzzle);
  g.userData.muzzle = muzzle;
  g.userData.kind = kind;
  if (models) swapIn(g); else waiting.add(g);
  return g;
}
export const GUN_COLORS = COLORS;
