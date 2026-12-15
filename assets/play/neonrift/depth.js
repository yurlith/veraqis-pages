// VERAQIS Play — NEON RIFT: depth (depth.js) — what sits between the level and the far scenery, and close up.
// render.js draws the far world per theme (skyline, spires, islands, cliffs, labs, glacier, cascades). This module adds
// the layers in between, so a level reads as a place with depth instead of a stage in fog:
//   · mid-ground silhouettes 12–60 m out: water tanks and antenna masts, stalactites and crystal stacks, drifting rocks,
//     basalt stacks in the lava sea, giant glowing mushrooms, pylons with holo rings, ice spires, pine slopes
//   · traffic: flying cars round the city, cargo drones round the labs (lights moving through the haze)
//   · smoke plumes over the lava, spray over the falls (camera-facing puffs animated in the shader)
//   · near detail: vines, roots, cables, chains or icicles hanging off the ledges the heroes stand on, pebbles and
//     rubble on the floors, puddles in the rain
// Everything is instanced and static on the CPU except the traffic (a few dozen matrices a frame); the counts follow
// the quality tier. Purely visual: no collision.
import * as THREE from '../vendor/three.min.js';

const TAU = Math.PI * 2;
// mergeGeometries needs all parts indexed or none: polyhedra are not, so un-index everything first
const merge = (parts) => THREE.mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
const QK = { high: 1, medium: 0.65, low: 0.35 };
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
const top = (b) => b.p[1] + b.s[1] / 2;
const bot = (b) => b.p[1] - b.s[1] / 2;

// per theme: mid-ground kinds [kind, colour, count, emissive], hanging detail, floor detail, traffic, plumes
const THEME = {
  neon: { mid: [['tank', '#2b2545', 26], ['mast', '#302a4a', 30, '#ff2e88'], ['board', '#1b1630', 16, '#22d3ee']], hang: ['cable', '#1d1a2c'], floor: ['pebble', '#3a3456'], puddles: '#1a1030', traffic: { n: 22, cols: ['#ffffff', '#ff4fd8', '#5ee7ff', '#ffd166'] } },
  crystal: { mid: [['stalactite', '#2c2a52', 46], ['stack', '#3b2f6b', 30, '#8b5cf6']], hang: ['stalactite', '#3a3470'], floor: ['shard', '#6d5bd0', '#8b5cf6'] },
  sky: { mid: [['rock', '#a99a8a', 36], ['isle', '#8c9a6a', 12]], hang: ['vine', '#4f8a3c'], floor: ['pebble', '#c9b8a2'] },
  lava: { mid: [['basalt', '#251a18', 34], ['arch', '#2e201c', 6]], hang: ['chain', '#2a2a2e'], floor: ['rubble', '#3a2622'], plumes: { col: '#2b2220', glow: '#ff6a1a', n: 14 } },
  abyss: { mid: [['mushroom', '#1c3a3a', 22, '#2ee6c8'], ['root', '#1a2422', 26]], hang: ['root', '#25302c'], floor: ['shard', '#2ee6c8', '#2ee6c8'] },
  lab: { mid: [['pylon', '#cfd9e3', 18, '#3cffd0'], ['ring', '#e6f0f7', 10, '#3cffd0']], hang: ['cable', '#8ea3b5'], floor: ['pebble', '#c6d2de'], traffic: { n: 12, cols: ['#3cffd0', '#e0f2fe', '#38bdf8'], drone: true } },
  ice: { mid: [['spire', '#b9d3e6', 34], ['pine', '#24413f', 40]], hang: ['icicle', '#bfefff'], floor: ['pebble', '#dbe7f2'] },
  falls: { mid: [['pine', '#22382c', 70], ['pillar', '#5c6156', 18]], hang: ['vine', '#3f6b34'], floor: ['pebble', '#8d8a7d'], puddles: '#22313a', plumes: { col: '#dfeaf0', glow: null, n: 10, spray: true } },
  metro: { mid: [['pillar', '#5d6b62', 30], ['arch', '#3c4a44', 8], ['tank', '#2c3c36', 10, '#ffb347']], hang: ['cable', '#1d2a26'], floor: ['rubble', '#5e5a4e'], puddles: '#0d1f1b' },   // ch6
  dunes: { mid: [['rock', '#d9ad78', 40], ['pillar', '#e6c08c', 22], ['arch', '#dcb27c', 5]], hang: ['chain', '#8a6a3a'], floor: ['pebble', '#e3c597'], plumes: { col: '#f1d7a8', glow: null, n: 8 } },   // ch7
};

function geoOf(kind, r) {
  switch (kind) {
    case 'tank': { const a = new THREE.CylinderGeometry(1, 1, 1.4, 10).translate(0, 2.7, 0); const legs = new THREE.BoxGeometry(1.5, 2, 0.12).translate(0, 1, 0); const b = new THREE.ConeGeometry(1.05, 0.5, 10).translate(0, 3.65, 0); return merge([a, legs, b]); }
    case 'mast': return merge([new THREE.CylinderGeometry(0.08, 0.16, 8, 5).translate(0, 4, 0), new THREE.BoxGeometry(1.4, 0.08, 0.08).translate(0, 6.5, 0), new THREE.BoxGeometry(0.9, 0.08, 0.08).translate(0, 7.4, 0)]);
    case 'board': return new THREE.BoxGeometry(5, 2.4, 0.2).translate(0, 4, 0);
    case 'stalactite': return new THREE.ConeGeometry(1, 6, 6).rotateX(Math.PI).translate(0, -3, 0);
    case 'stack': return new THREE.OctahedronGeometry(1, 0).scale(0.6, 3, 0.6).translate(0, 2.4, 0);
    case 'rock': return new THREE.DodecahedronGeometry(1, 0).scale(1, 0.7, 1);
    case 'isle': return merge([new THREE.CylinderGeometry(1, 0.2, 1.6, 7).translate(0, -0.8, 0), new THREE.CylinderGeometry(1.02, 1.02, 0.18, 7).translate(0, 0.05, 0)]);
    case 'basalt': return new THREE.CylinderGeometry(0.8, 1.1, 1, 6).translate(0, 0.5, 0);
    case 'arch': return new THREE.TorusGeometry(6, 1.3, 5, 10, Math.PI);
    case 'mushroom': return merge([new THREE.CylinderGeometry(0.25, 0.4, 4, 7).translate(0, 2, 0), new THREE.SphereGeometry(1.6, 10, 6, 0, TAU, 0, Math.PI / 2).scale(1, 0.55, 1).translate(0, 4, 0)]);
    case 'root': return new THREE.CylinderGeometry(0.12, 0.45, 9, 5).translate(0, -4.5, 0);
    case 'pylon': return merge([new THREE.BoxGeometry(0.6, 14, 0.6).translate(0, 7, 0), new THREE.BoxGeometry(2.6, 0.3, 0.3).translate(0, 13, 0)]);
    case 'ring': return new THREE.TorusGeometry(3, 0.12, 6, 32);
    case 'spire': return new THREE.ConeGeometry(1, 9, 5).translate(0, 4.5, 0);
    case 'pine': return merge([new THREE.ConeGeometry(1.3, 2.4, 7).translate(0, 2.2, 0), new THREE.ConeGeometry(1, 2, 7).translate(0, 3.4, 0), new THREE.ConeGeometry(0.65, 1.6, 7).translate(0, 4.5, 0), new THREE.CylinderGeometry(0.15, 0.2, 1.2, 5).translate(0, 0.6, 0)]);
    case 'pillar': return new THREE.CylinderGeometry(1, 1.3, 1, 7).translate(0, 0.5, 0);
    // near detail
    case 'cable': return new THREE.CylinderGeometry(0.025, 0.025, 1, 4).translate(0, -0.5, 0);
    case 'vine': return new THREE.PlaneGeometry(0.22, 1, 1, 4).translate(0, -0.5, 0);
    case 'chain': return new THREE.TorusGeometry(0.06, 0.02, 4, 6).scale(1, 1.6, 1);
    case 'icicle': return new THREE.ConeGeometry(0.06, 1, 5).rotateX(Math.PI).translate(0, -0.5, 0);
    case 'pebble': return new THREE.DodecahedronGeometry(0.1, 0).scale(1, 0.55, 1);
    case 'rubble': return new THREE.DodecahedronGeometry(0.16, 0).scale(1, 0.6, 1);
    case 'shard': return new THREE.OctahedronGeometry(0.08, 0).scale(0.6, 1.8, 0.6).translate(0, 0.1, 0);
    case 'puddle': return new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2);
    default: return new THREE.BoxGeometry(1, 1, 1);
  }
}

export function buildDepth({ scene, def, theme = 'neon', quality = 'high', seed = 1 } = {}) {
  const T = THEME[theme] || THEME.neon;
  const r = rng(seed * 4099 + 17);
  const group = new THREE.Group();
  group.name = 'depth';
  scene.add(group);
  const own = [];
  const keep = (x) => { own.push(x); return x; };
  const meshes = [];
  const blocks = (def.blocks || []).filter((b) => !b.gen && b.s[0] > 0.3 && b.s[2] > 0.3);
  // the level's footprint
  let x0 = Infinity; let x1 = -Infinity; let z0 = Infinity; let z1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
  for (const b of blocks) {
    x0 = Math.min(x0, b.p[0] - b.s[0] / 2); x1 = Math.max(x1, b.p[0] + b.s[0] / 2);
    z0 = Math.min(z0, b.p[2] - b.s[2] / 2); z1 = Math.max(z1, b.p[2] + b.s[2] / 2);
    y0 = Math.min(y0, top(b)); y1 = Math.max(y1, top(b));
  }
  if (!Number.isFinite(x0)) { x0 = z0 = -20; x1 = z1 = 20; y0 = 0; y1 = 4; }
  y0 = Math.max(y0, -20);
  const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2; const hx = (x1 - x0) / 2; const hz = (z1 - z0) / 2;
  // a point d metres outside the footprint (an ellipse round it)
  const around = (a, d) => [cx + Math.cos(a) * (hx + d), cz + Math.sin(a) * (hz + d)];
  const solidNear = (x, z, pad) => blocks.some((b) => Math.abs(x - b.p[0]) < b.s[0] / 2 + pad && Math.abs(z - b.p[2]) < b.s[2] / 2 + pad);
  const M4 = new THREE.Matrix4(); const Q = new THREE.Quaternion(); const E = new THREE.Euler(); const P = new THREE.Vector3(); const S = new THREE.Vector3();
  const qk = QK[quality] ?? 1;

  function instanced(kind, color, list, opts = {}) {
    if (!list.length) return null;
    const g = keep(geoOf(kind, r));
    const m = keep(opts.mat || new THREE.MeshStandardMaterial({
      color, roughness: opts.rough ?? 0.85, metalness: opts.metal ?? 0.1, flatShading: !!opts.flat,
      emissive: opts.emissive || '#000000', emissiveIntensity: opts.emissive ? (opts.ei ?? 1.2) : 0,
      side: opts.side || THREE.FrontSide, transparent: !!opts.opacity, opacity: opts.opacity ?? 1,
    }));
    const im = new THREE.InstancedMesh(g, m, list.length);
    list.forEach((o, i) => {
      Q.setFromEuler(E.set(o.rx || 0, o.ry || 0, o.rz || 0));
      M4.compose(P.set(o.x, o.y, o.z), Q, S.set(o.sx ?? o.s, o.sy ?? o.s, o.sz ?? o.s));
      im.setMatrixAt(i, M4);
      if (o.col) im.setColorAt(i, o.col);
    });
    im.castShadow = false; im.receiveShadow = !!opts.receive;
    im.userData.full = list.length;
    im.name = 'depth:' + kind;
    im.computeBoundingSphere();
    meshes.push(im); group.add(im);
    return im;
  }

  // ---------------------------------------------------------------- mid-ground silhouettes
  for (const [kind, color, n0, glow] of T.mid) {
    const n = Math.max(2, Math.round(n0 * (0.5 + 0.5 * qk)));
    const list = [];
    for (let k = 0; k < n * 4 && list.length < n; k++) {
      const a = r() * TAU;
      const near = kind === 'board' || kind === 'mast' || kind === 'rock' || kind === 'mushroom' ? 10 + r() * 30 : 14 + r() * 46;
      const [x, z] = around(a, near);
      if (solidNear(x, z, 6)) continue;
      const o = { x, z, y: 0, s: 1, ry: r() * TAU };
      switch (kind) {
        case 'tank': o.y = y0 - 8 - r() * 14; o.s = 1 + r() * 0.8; break;
        case 'mast': o.y = y0 - 6 - r() * 16; o.s = 1 + r() * 1.2; break;
        case 'board': o.y = y0 - 4 - r() * 12; o.s = 1 + r(); o.ry = Math.atan2(cx - x, cz - z); break;
        case 'stalactite': o.y = y1 + 10 + r() * 14; o.s = 1 + r() * 2.2; o.sy = o.s * (1 + r()); break;
        case 'stack': o.y = y0 - 10 - r() * 10; o.s = 1.2 + r() * 2.5; break;
        case 'rock': o.y = y0 - 6 + r() * (y1 - y0 + 18); o.s = 0.8 + r() * 2.4; o.rx = r(); o.rz = r(); break;
        case 'isle': o.y = y0 - 10 + r() * 24; o.s = 2 + r() * 3; break;
        case 'basalt': o.y = -6; o.sx = o.sz = 1.2 + r() * 2.4; o.sy = 6 + r() * (y1 + 16); o.s = 1; break;
        case 'arch': o.y = -2; o.s = 1 + r() * 0.8; o.ry = r() * Math.PI; break;
        case 'mushroom': o.y = y0 - 9 - r() * 6; o.s = 1.2 + r() * 2.2; break;
        case 'root': o.y = y1 + 12 + r() * 10; o.s = 1 + r() * 1.5; o.rx = (r() - 0.5) * 0.4; o.rz = (r() - 0.5) * 0.4; break;
        case 'pylon': o.y = y0 - 12; o.s = 1 + r() * 0.8; break;
        case 'ring': o.y = y0 + 4 + r() * 16; o.s = 1 + r() * 1.5; o.rx = Math.PI / 2 + (r() - 0.5) * 0.6; break;
        case 'spire': o.y = y0 - 12 - r() * 6; o.s = 1.4 + r() * 2.4; o.sy = o.s * (1 + r() * 1.5); break;
        case 'pine': o.y = y0 - 6 - r() * 16 + Math.min(20, near) * 0.25; o.s = 1.2 + r() * 1.6; break;
        case 'pillar': o.y = y0 - 22; o.sx = o.sz = 2 + r() * 4; o.sy = 14 + r() * 16; o.s = 1; break;
        default: break;
      }
      list.push(o);
    }
    const flat = ['rock', 'basalt', 'spire', 'pillar', 'stack', 'stalactite', 'arch', 'isle'].includes(kind);
    instanced(kind, color, list, { flat, emissive: glow, ei: kind === 'board' ? 1.6 : 0.9, metal: kind === 'pylon' || kind === 'tank' ? 0.5 : 0.05 });
    // little blinking lights on the masts and pylons: one instanced glow each
    if ((kind === 'mast' || kind === 'pylon') && glow) {
      const lights = list.map((o) => ({ x: o.x, y: o.y + (kind === 'mast' ? 8.1 : 14.3) * (o.sy ?? o.s), z: o.z, s: kind === 'mast' ? 0.22 : 0.35 }));
      instanced('pebble', '#000000', lights, { mat: new THREE.MeshBasicMaterial({ color: new THREE.Color(glow).multiplyScalar(2.4), toneMapped: false }) });
    }
  }

  // ---------------------------------------------------------------- near detail: hanging off ledges, on floors
  const hangList = []; const floorList = []; const puddles = [];
  const [hk, hcol] = T.hang;
  const covered = (x, y, z) => blocks.some((b) => Math.abs(x - b.p[0]) < b.s[0] / 2 + 0.02 && Math.abs(z - b.p[2]) < b.s[2] / 2 + 0.02 && y > bot(b) && y < top(b));
  const items = (def.items || []).filter((it) => Array.isArray(it.p)).map((it) => it.p);
  const nearItem = (x, y, z, d) => items.some((p) => Math.abs(p[1] - y) < 2 && (p[0] - x) ** 2 + (p[2] - z) ** 2 < d * d);
  const NH = Math.round(260 * qk); const NF = Math.round(220 * qk);
  for (const b of blocks) {
    const m = String(b.m || '');
    if (m.startsWith('glow') || m === 'glass') continue;
    const t = top(b); const h0 = b.s[1];
    // hanging: along the four top edges, on the outside face, where the face is open air
    const per = (b.s[0] + b.s[2]) * 2;
    const nh = Math.min(10, Math.round(per / 3));
    for (let k = 0; k < nh && hangList.length < NH; k++) {
      const side = Math.floor(r() * 4); const u = r() - 0.5;
      const ox = side === 0 ? -1 : side === 1 ? 1 : 0; const oz = side === 2 ? -1 : side === 3 ? 1 : 0;
      const x = b.p[0] + (ox ? ox * (b.s[0] / 2 + 0.03) : u * (b.s[0] - 0.4)); const z = b.p[2] + (oz ? oz * (b.s[2] / 2 + 0.03) : u * (b.s[2] - 0.4));
      if (covered(x + ox * 0.2, t - 0.4, z + oz * 0.2)) continue;
      const len = Math.min(h0 + 0.6, hk === 'icicle' ? 0.3 + r() * 0.8 : hk === 'stalactite' ? 0.5 + r() * 1.4 : hk === 'chain' ? 1 : 0.8 + r() * 2.6);
      const yaw = Math.atan2(ox, oz);
      if (hk === 'chain') {
        // a short chain: links stacked down the wall
        const links = 4 + Math.floor(r() * 5);
        for (let i = 0; i < links && hangList.length < NH; i++) hangList.push({ x, y: t - 0.08 - i * 0.17, z, s: 1, ry: yaw + (i % 2) * Math.PI / 2 });
      } else if (hk === 'stalactite') hangList.push({ x: x - ox * 0.2, y: bot(b) + 0.02, z: z - oz * 0.2, s: 0.12 + r() * 0.12, sy: len / 6, ry: r() * TAU });
      else hangList.push({ x, y: t + 0.02, z, s: 1, sx: hk === 'vine' ? 0.8 + r() * 0.8 : 1, sy: len, sz: 1, ry: yaw });
    }
    // floor: pebbles near the rims of big floors (not where people walk the most)
    if (b.s[0] >= 2.5 && b.s[2] >= 2.5) {
      const nf = Math.min(14, Math.round(b.s[0] * b.s[2] / 10));
      for (let k = 0; k < nf && floorList.length < NF; k++) {
        const edge = r() < 0.7;
        const x = b.p[0] + (r() - 0.5) * (b.s[0] - 0.4) * (edge ? 1 : 0.6); const z = b.p[2] + (edge ? Math.sign(r() - 0.5) * (b.s[2] / 2 - 0.3 - r() * 0.6) : (r() - 0.5) * (b.s[2] - 0.6));
        if (covered(x, t + 0.1, z) || nearItem(x, t, z, 1.2)) continue;
        floorList.push({ x, y: t + 0.02, z, s: 0.6 + r() * 1.2, ry: r() * TAU });
      }
      if (T.puddles && b.s[0] >= 4 && b.s[2] >= 4 && r() < 0.5 && puddles.length < 24 * qk) {
        const x = b.p[0] + (r() - 0.5) * (b.s[0] - 2.5); const z = b.p[2] + (r() - 0.5) * (b.s[2] - 2.5);
        if (!covered(x, t + 0.1, z) && !nearItem(x, t, z, 1.6)) puddles.push({ x, y: t + 0.015, z, s: 1, sx: 0.5 + r() * 0.9, sz: 0.4 + r() * 0.7, sy: 1, ry: r() * TAU });
      }
    }
  }
  let vineMat = null;
  const U = { uTime: { value: 0 }, uWind: { value: new THREE.Vector3() } };
  if (hk === 'vine') {
    vineMat = new THREE.MeshStandardMaterial({ color: hcol, roughness: 0.9, side: THREE.DoubleSide });
    vineMat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U.uTime; sh.uniforms.uWind = U.uWind;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec3 uWind;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float nrD = clamp(-position.y, 0.0, 1.0);
          vec3 nrP = instanceMatrix[3].xyz;
          vec3 nrW = transpose(mat3(instanceMatrix)) * uWind;
          transformed.z += (0.05 + 0.04 * length(uWind)) * sin(uTime * 1.6 + nrP.x + nrP.z) * nrD * nrD + nrW.z * 0.03 * nrD;
          transformed.x += nrW.x * 0.04 * nrD * nrD;`);
    };
    vineMat.customProgramCacheKey = () => 'nr-vine';
  }
  instanced(hk, hcol, hangList, { mat: vineMat ? keep(vineMat) : null, emissive: hk === 'icicle' ? '#123047' : null, ei: 0.4, flat: hk === 'stalactite', metal: hk === 'chain' || hk === 'cable' ? 0.6 : 0.05 });
  const [fk, fcol, fglow] = T.floor;
  instanced(fk, fcol, floorList, { flat: true, emissive: fglow, ei: 1.1, receive: true });
  if (puddles.length) {
    instanced('puddle', T.puddles, puddles, { mat: new THREE.MeshStandardMaterial({ color: T.puddles, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.75, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }) });
  }

  // ---------------------------------------------------------------- traffic: lights moving through the haze
  let cars = null; let carLights = null; const lanes = [];
  if (T.traffic) {
    const n = Math.max(4, Math.round(T.traffic.n * qk));
    for (let i = 0; i < n; i++) {
      lanes.push({ rx: hx + 18 + r() * 30, rz: hz + 18 + r() * 30, y: y0 - 6 + r() * (y1 - y0 + 22), a: r() * TAU, w: (0.06 + r() * 0.08) * (r() < 0.5 ? 1 : -1), bob: r() * TAU });
    }
    const body = keep(T.traffic.drone ? new THREE.OctahedronGeometry(0.6, 0).scale(1.4, 0.5, 1.4) : new THREE.BoxGeometry(1.1, 0.5, 2.6));
    cars = new THREE.InstancedMesh(body, keep(new THREE.MeshStandardMaterial({ color: T.traffic.drone ? '#dfe8f0' : '#2a2440', roughness: 0.4, metalness: 0.7 })), n);
    carLights = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.9, 0.18, 0.3)), keep(new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })), n * 2);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      c.set(T.traffic.cols[i % T.traffic.cols.length]).multiplyScalar(2.2); carLights.setColorAt(i * 2, c);
      c.set(T.traffic.drone ? '#3cffd0' : '#ff3355').multiplyScalar(2.2); carLights.setColorAt(i * 2 + 1, c);
    }
    for (const im of [cars, carLights]) { im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; meshes.push(im); group.add(im); }
  }

  // ---------------------------------------------------------------- plumes: smoke over the lava, spray at the falls
  let plumes = null; let plumeMat = null;
  if (T.plumes) {
    const n = Math.max(3, Math.round(T.plumes.n * qk));
    const PUFFS = 10;
    const base = [];
    if (T.plumes.spray && Array.isArray(def.falls)) for (const f of def.falls) base.push([f.p[0], f.p[1], f.p[2]]);
    while (base.length < n) { const [x, z] = around(r() * TAU, 8 + r() * 30); base.push([x, T.plumes.spray ? y0 - 6 : -1.5, z]); }
    const g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
    const offs = []; const phs = [];
    base.slice(0, n).forEach(([x, y, z], i) => { for (let k = 0; k < PUFFS; k++) { offs.push(x, y, z); phs.push(k / PUFFS + r() * 0.05, i * 1.7 + r()); } });
    g.setAttribute('aBase', new THREE.InstancedBufferAttribute(new Float32Array(offs), 3));
    g.setAttribute('aPh', new THREE.InstancedBufferAttribute(new Float32Array(phs), 2));
    g.instanceCount = offs.length / 3;
    keep(g); keep(quad);
    const fog = scene.fog;
    plumeMat = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: U.uTime, uWind: U.uWind, uCol: { value: new THREE.Color(T.plumes.col) }, uGlow: { value: new THREE.Color(T.plumes.glow || T.plumes.col) }, uHasGlow: { value: T.plumes.glow ? 1 : 0 },
        uFog: { value: fog ? fog.color : new THREE.Color('#000000') }, uFogD: { value: fog ? fog.density : 0.01 }, uSpray: { value: T.plumes.spray ? 1 : 0 } },
      vertexShader: `attribute vec3 aBase; attribute vec2 aPh; uniform float uTime; uniform vec3 uWind; uniform float uSpray;
        varying vec2 vUv; varying float vLife; varying float vDist;
        void main() {
          float life = fract(aPh.x + uTime * (uSpray > 0.5 ? 0.16 : 0.05) + aPh.y * 0.1);
          vLife = life; vUv = uv;
          float rise = uSpray > 0.5 ? life * 7.0 : life * 26.0;
          vec3 c = aBase + vec3(0.0, rise, 0.0) + uWind * life * (uSpray > 0.5 ? 1.2 : 3.0) + vec3(sin(aPh.y * 3.0 + life * 4.0), 0.0, cos(aPh.y * 2.0 + life * 3.0)) * life * 2.0;
          float size = uSpray > 0.5 ? 2.0 + life * 5.0 : 3.0 + life * 11.0;
          vec4 mv = modelViewMatrix * vec4(c, 1.0);
          mv.xy += position.xy * size;
          vDist = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform vec3 uCol; uniform vec3 uGlow; uniform float uHasGlow; uniform vec3 uFog; uniform float uFogD;
        varying vec2 vUv; varying float vLife; varying float vDist;
        void main() {
          float d = length(vUv - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.2, d) * smoothstep(0.0, 0.12, vLife) * (1.0 - vLife) * 0.42 * smoothstep(1.0, 4.0, vDist);
          vec3 c = mix(uGlow * (uHasGlow > 0.5 ? 1.6 : 1.0), uCol, smoothstep(0.0, 0.35, vLife));
          float f = 1.0 - exp(-uFogD * uFogD * vDist * vDist);
          c = mix(c, uFog, f * 0.85);
          gl_FragColor = vec4(c, a);
        }`,
    }));
    plumes = new THREE.Mesh(g, plumeMat);
    plumes.frustumCulled = false;
    plumes.name = 'depth:plumes';
    group.add(plumes);
  }

  const qNow = { q: quality };
  return {
    group,
    update(dt, t, wind) {
      U.uTime.value = t;
      if (wind) U.uWind.value.set(wind.x || 0, 0, wind.z || 0);
      if (plumeMat && scene.fog) { plumeMat.uniforms.uFogD.value = scene.fog.density; }
      if (cars) {
        for (let i = 0; i < lanes.length; i++) {
          const L = lanes[i];
          L.a += L.w * dt;
          const x = cx + Math.cos(L.a) * L.rx; const z = cz + Math.sin(L.a) * L.rz; const y = L.y + Math.sin(t * 0.5 + L.bob) * 0.8;
          // heading along the ellipse
          const dx = -Math.sin(L.a) * L.rx * Math.sign(L.w); const dz = Math.cos(L.a) * L.rz * Math.sign(L.w);
          const yaw = Math.atan2(dx, dz);
          Q.setFromEuler(E.set(0, yaw, 0));
          M4.compose(P.set(x, y, z), Q, S.set(1, 1, 1)); cars.setMatrixAt(i, M4);
          const fx = Math.sin(yaw); const fz = Math.cos(yaw);
          M4.compose(P.set(x + fx * 1.35, y, z + fz * 1.35), Q, S.set(1, 1, 1)); carLights.setMatrixAt(i * 2, M4);
          M4.compose(P.set(x - fx * 1.35, y, z - fz * 1.35), Q, S.set(1, 1, 1)); carLights.setMatrixAt(i * 2 + 1, M4);
        }
        cars.instanceMatrix.needsUpdate = true; carLights.instanceMatrix.needsUpdate = true;
      }
    },
    setQuality(q) {
      if (q === qNow.q) return;
      qNow.q = q;
      const k = QK[q] ?? 1;
      for (const m of meshes) if (m.userData.full && m.name !== 'depth:pebble' && !m.name.startsWith('depth:mast')) m.count = Math.max(1, Math.round(m.userData.full * (q === 'low' ? Math.max(0.4, k) : 1)));
    },
    state: () => ({ meshes: meshes.length, instances: meshes.reduce((a, m) => a + m.count, 0), plumes: !!plumes, traffic: lanes.length }),
    dispose() {
      scene.remove(group);
      for (const m of meshes) m.dispose?.();
      for (const x of own) { try { x.dispose(); } catch { /* ignore */ } }
    },
  };
}
