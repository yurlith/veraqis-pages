// VERAQIS Play — NEON RIFT: small life (critters.js).
// Every world has its own: fireflies in the caves, the Underside and the rainy highlands; butterflies over flowers on
// the sky islands and the meadows; dragonflies darting by the waterfalls; moths round the lamps of the city, the labs
// and the lava works; beetles and ant trails on the rocks; pigeons, gulls, ravens or bats that sit on the ledges and
// take off when a hero comes close, circle, and land again somewhere quiet.
// Cheap by design: one draw call per kind (InstancedMesh or Points), wing beats and firefly drift in the vertex
// shader, the CPU only steers a few dozen bodies, and only groups near the camera are simulated at all.
import * as THREE from '../vendor/three.min.js';

const TAU = Math.PI * 2;
// mergeGeometries needs all parts indexed or none: polyhedra are not, so un-index everything first
const merge = (parts) => THREE.mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
const NEAR = 42;                 // m from the camera: groups further away sleep
const QK = { high: 1, medium: 0.6, low: 0.3 };
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
const top = (b) => b.p[1] + b.s[1] / 2;
const bot = (b) => b.p[1] - b.s[1] / 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// who lives where: counts at high quality; colours
const LIFE = {
  neon: { moths: 18, beetles: 10, birds: { n: 7, kind: 'pigeon', col: '#8a8aa0' }, mothCol: ['#f5e9ff', '#ffd6f2'] },
  crystal: { fireflies: { n: 70, col: '#7df9ff' }, beetles: 12, beetleGlow: '#8b5cf6', birds: { n: 6, kind: 'bat', col: '#241a3a' } },
  sky: { butterflies: 16, birds: { n: 8, kind: 'gull', col: '#f1f5f9' }, ants: 2, flowers: true },
  lava: { moths: 12, mothCol: ['#ffcf9a', '#ff9a5a'], beetles: 12, beetleGlow: '#ff6a1a', birds: { n: 5, kind: 'bat', col: '#1a1010' } },
  abyss: { fireflies: { n: 80, col: '#5ef2c0' }, beetles: 12, beetleGlow: '#2ee6c8', birds: { n: 5, kind: 'bat', col: '#101820' } },
  lab: { moths: 10, mothCol: ['#e0fffa', '#c8f6ff'], beetles: 6, beetleGlow: '#3cffd0' },
  ice: { birds: { n: 6, kind: 'raven', col: '#1b1d24' }, fireflies: { n: 26, col: '#dff6ff' }, moths: 6, mothCol: ['#ffffff', '#e0f2fe'] },
  falls: { fireflies: { n: 40, col: '#e9ff8a' }, butterflies: 12, dragonflies: 7, beetles: 8, ants: 2, birds: { n: 6, kind: 'raven', col: '#20242a' }, flowers: true },
  metro: { moths: 14, mothCol: ['#ffe2b0', '#ffcf8a'], fireflies: { n: 30, col: '#7ff5e0' }, beetles: 8, beetleGlow: '#4fd1c5', birds: { n: 4, kind: 'bat', col: '#101614' } },   // ch6
  dunes: { butterflies: 6, beetles: 10, ants: 3, dragonflies: 3, birds: { n: 6, kind: 'gull', col: '#f6ead2' } },                                                     // ch7
};
const BUTTERFLY_COLS = ['#ff9f1c', '#ffd23f', '#5ee7ff', '#f472b6', '#a78bfa', '#ffffff'];

// wings beat in the vertex shader: vertices with |x| > 0 rotate about the body axis by sin(t·rate + phase)
function wingMaterial(U, color, opts = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.7, side: THREE.DoubleSide, emissive: opts.emissive || '#000000', emissiveIntensity: opts.ei || 0, vertexColors: false });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nattribute float aBeat;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float nrSide = sign(position.x);
        float nrW = abs(position.x);
        float nrPh = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3;
        float nrA = (${(opts.rest ?? 0.25).toFixed(2)} + ${(opts.amp ?? 0.9).toFixed(2)} * sin(uTime * ${(opts.rate ?? 16).toFixed(1)} + nrPh)) * aBeat * step(0.02, nrW) * step(0.5, length(instanceMatrix[0].xyz));
        float nrC = cos(nrA); float nrS = sin(nrA);
        transformed.x = nrSide * nrW * nrC;
        transformed.y += nrW * nrS;`);
  };
  m.customProgramCacheKey = () => 'nr-wing-' + (opts.key || 'a');
  return m;
}
// a body with wings: wings are quads out along ±x; aBeat = 1 on wing vertices, 0 on the body
function winged(bodyGeo, wingW, wingD, wingZ = 0, pairs = 1) {
  const parts = [bodyGeo.index ? bodyGeo.toNonIndexed() : bodyGeo];
  for (let k = 0; k < pairs; k++) {
    for (const s of [-1, 1]) {
      const w = new THREE.PlaneGeometry(wingW, wingD).rotateX(-Math.PI / 2).translate(s * (wingW / 2 + 0.005), 0, wingZ + (pairs > 1 ? (k - 0.5) * wingD * 0.9 : 0)).toNonIndexed();
      parts.push(w);
    }
  }
  for (const p of parts) { if (p.attributes.uv) p.deleteAttribute('uv'); }
  const g = merge(parts);
  const n = g.attributes.position.count;
  const beat = new Float32Array(n);
  const bodyN = parts[0].attributes.position.count;
  for (let i = bodyN; i < n; i++) beat[i] = 1;
  g.setAttribute('aBeat', new THREE.BufferAttribute(beat, 1));
  g.computeVertexNormals();
  return g;
}

export function createCritters({ scene, def, theme = 'neon', quality = 'high', seed = 1 } = {}) {
  const LF = LIFE[theme] || LIFE.neon;
  const r = rng(seed * 6211 + 5);
  const group = new THREE.Group();
  group.name = 'critters';
  scene.add(group);
  const own = [];
  const keep = (x) => { own.push(x); return x; };
  const meshes = [];
  const U = { uTime: { value: 0 } };
  const qk = QK[quality] ?? 1;
  const blocks = (def.blocks || []).filter((b) => !b.gen && !String(b.m || '').startsWith('glow') && b.m !== 'glass');
  const items = (def.items || []).filter((it) => Array.isArray(it.p));
  const covered = (x, y, z) => blocks.some((b) => Math.abs(x - b.p[0]) < b.s[0] / 2 + 0.05 && Math.abs(z - b.p[2]) < b.s[2] / 2 + 0.05 && y > bot(b) && y < top(b));
  const busy = (x, y, z, d) => items.some((p) => Math.abs(p.p[1] - y) < 2 && (p.p[0] - x) ** 2 + (p.p[2] - z) ** 2 < d * d);
  // floors: walkable tops, open above
  const floors = blocks.filter((b) => b.s[0] >= 2 && b.s[2] >= 2 && !covered(b.p[0], top(b) + 1, b.p[2]));
  const spotOn = (b, inset = 0.4) => {
    for (let k = 0; k < 8; k++) {
      const x = b.p[0] + (r() - 0.5) * (b.s[0] - 2 * inset); const z = b.p[2] + (r() - 0.5) * (b.s[2] - 2 * inset); const y = top(b);
      if (!covered(x, y + 0.3, z) && !busy(x, y, z, 1.4)) return [x, y, z];
    }
    return null;
  };
  const pick = (list) => list[Math.floor(r() * list.length)];
  const M4 = new THREE.Matrix4(); const Q = new THREE.Quaternion(); const E = new THREE.Euler(); const P = new THREE.Vector3(); const S = new THREE.Vector3();
  const C = new THREE.Color();
  const groups = [];          // { x, z, sleep: bool, update(dt, t, near) }
  const nearCam = (x, z, cx, cz) => (x - cx) ** 2 + (z - cz) ** 2 < NEAR * NEAR;
  // shrink to nothing within 0.6–1.0 m of the camera, so nothing ever fills the lens
  const CAM = { x: 0, y: 0, z: 0 };
  const lens = (x, y, z) => { const d = Math.sqrt((x - CAM.x) ** 2 + (y - CAM.y) ** 2 + (z - CAM.z) ** 2); return d >= 1 ? 1 : d <= 0.6 ? 1e-4 : (d - 0.6) / 0.4; };
  const hide = (im, i) => { M4.makeScale(0, 0, 0); im.setMatrixAt(i, M4); };

  // ---------------------------------------------------------------- fireflies (Points; drift and blink on the GPU)
  if (LF.fireflies && floors.length) {
    const n = Math.round(LF.fireflies.n * qk);
    const pos = []; const ph = [];
    for (let i = 0; i < n * 3 && pos.length / 3 < n; i++) {
      const b = pick(floors);
      const s = spotOn(b, 0.2);
      if (!s) continue;
      pos.push(s[0], s[1] + 0.5 + r() * 2.4, s[2]);
      ph.push(r() * TAU, 0.4 + r() * 0.8);
    }
    if (pos.length) {
      const g = keep(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aPh', new THREE.Float32BufferAttribute(ph, 2));
      const col = new THREE.Color(LF.fireflies.col);
      const m = keep(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uTime: U.uTime, uCol: { value: col }, uScale: { value: 300 } },
        vertexShader: `attribute vec2 aPh; uniform float uTime; uniform float uScale; varying float vA; varying float vNear;
          void main() {
            float t = uTime * aPh.y;
            vec3 p = position + vec3(sin(t * 0.9 + aPh.x) * 0.9 + sin(t * 2.3 + aPh.x * 2.0) * 0.25, sin(t * 0.7 + aPh.x * 1.3) * 0.5, cos(t * 0.8 + aPh.x) * 0.9);
            vA = pow(max(0.0, sin(uTime * (0.9 + aPh.y) + aPh.x * 3.0)), 3.0);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            vNear = smoothstep(0.6, 1.2, -mv.z);
            gl_PointSize = uScale * (0.05 + 0.05 * vA) / max(0.8, -mv.z);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `uniform vec3 uCol; varying float vA; varying float vNear;
          void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, d); gl_FragColor = vec4(uCol * (0.6 + 2.2 * vA), a * (0.25 + 0.75 * vA) * vNear); }`,
      }));
      const pts = new THREE.Points(g, m);
      pts.frustumCulled = false;
      pts.name = 'critters:fireflies';
      group.add(pts); meshes.push(pts);
      groups.push({ fireflies: pts, n: pos.length / 3 });
    }
  }

  // ---------------------------------------------------------------- butterflies and moths (flutter round a home point)
  function flutterers(n, home, cols, opts) {
    if (!n || !home.length) return;
    const g = keep(winged(new THREE.CylinderGeometry(0.012, 0.012, opts.body, 4).rotateX(Math.PI / 2), opts.w, opts.d, 0, 1));
    const m = keep(wingMaterial(U, '#ffffff', { rate: opts.rate, amp: 0.85, rest: 0.35, key: opts.key, emissive: opts.glow ? '#ffffff' : null, ei: opts.glow ? 0.35 : 0 }));
    const im = new THREE.InstancedMesh(g, m, n);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    const list = [];
    for (let i = 0; i < n; i++) {
      const h = home[i % home.length];
      C.set(pick(cols)); im.setColorAt(i, C);
      list.push({ hx: h[0], hy: h[1], hz: h[2], x: h[0], y: h[1] + 0.6, z: h[2], vx: 0, vy: 0, vz: 0, ph: r() * TAU, rad: opts.rad * (0.6 + r() * 0.8), flee: 0, yaw: 0 });
    }
    im.name = 'critters:' + opts.key;
    group.add(im); meshes.push(im);
    groups.push({
      im, list, kind: opts.key,
      update(dt, t, cx, cz, heroes) {
        let any = false;
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          if (!nearCam(b.hx, b.hz, cx, cz)) { if (!b.hid) { hide(im, i); b.hid = true; any = true; } continue; }
          b.hid = false; any = true;
          // target: a lissajous loop round home (moths: round the lamp, tighter and faster)
          const k = t * opts.speed + b.ph;
          let tx = b.hx + Math.sin(k) * b.rad + Math.sin(k * 2.7) * b.rad * 0.3;
          let ty = b.hy + opts.alt + Math.sin(k * 1.9) * opts.alt * 0.6;
          let tz = b.hz + Math.cos(k * 1.3) * b.rad;
          // a hero close by scares it up and away
          for (const hh of heroes) {
            if (!hh.alive) continue;
            const dx = b.x - hh.body.pos.x; const dz = b.z - hh.body.pos.z;
            const d2 = dx * dx + dz * dz;
            if (d2 < 2.2 && Math.abs(b.y - hh.body.pos.y - 0.8) < 2) { const d = Math.sqrt(d2) + 0.01; tx += (dx / d) * 2.5; tz += (dz / d) * 2.5; ty += 1.6; b.flee = 1; }
          }
          b.vx += ((tx - b.x) * 3 - b.vx) * Math.min(1, dt * 4) + Math.sin(t * 9 + b.ph) * dt * 2;
          b.vy += ((ty - b.y) * 3 - b.vy) * Math.min(1, dt * 4) + Math.cos(t * 11 + b.ph) * dt * 2.5;
          b.vz += ((tz - b.z) * 3 - b.vz) * Math.min(1, dt * 4);
          b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
          if (Math.hypot(b.vx, b.vz) > 0.05) b.yaw = Math.atan2(b.vx, b.vz);
          Q.setFromEuler(E.set(-b.vy * 0.15, b.yaw, 0));
          M4.compose(P.set(b.x, b.y, b.z), Q, S.setScalar(opts.size * lens(b.x, b.y, b.z)));
          im.setMatrixAt(i, M4);
        }
        if (any) im.instanceMatrix.needsUpdate = true;
      },
    });
  }
  // flowers (homes for butterflies): a few patches on lawns and floors
  const flowerHomes = [];
  if (LF.butterflies || LF.flowers) {
    const lawns = floors.filter((b) => b.m === 'grass' || b.m === 'soil' || b.m === 'rock' || b.m === 'stone');
    const src = lawns.length ? lawns : floors;
    const fl = [];
    for (let k = 0; k < 12 && src.length; k++) {
      const b = pick(src);
      const s = spotOn(b, 0.6);
      if (!s) continue;
      flowerHomes.push(s);
      for (let j = 0; j < 7; j++) fl.push([s[0] + (r() - 0.5) * 1.6, s[1], s[2] + (r() - 0.5) * 1.6]);
    }
    if (fl.length) {
      const g = keep(merge([new THREE.CylinderGeometry(0.012, 0.015, 0.34, 4).translate(0, 0.17, 0), new THREE.IcosahedronGeometry(0.06, 0).scale(1, 0.6, 1).translate(0, 0.36, 0)]));
      const m = keep(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.12 }));
      const im = new THREE.InstancedMesh(g, m, fl.length);
      const fc = ['#fde047', '#f472b6', '#ffffff', '#c084fc', '#fb923c'];
      fl.forEach((p, i) => { M4.compose(P.set(p[0], p[1], p[2]), Q.identity(), S.setScalar(0.8 + r() * 0.6)); im.setMatrixAt(i, M4); C.set(pick(fc)); im.setColorAt(i, C); });
      im.name = 'critters:flowers';
      group.add(im); meshes.push(im);
    }
  }
  if (LF.butterflies) flutterers(Math.round(LF.butterflies * qk), flowerHomes, BUTTERFLY_COLS, { key: 'butterfly', body: 0.1, w: 0.11, d: 0.12, rate: 13, speed: 0.55, alt: 0.7, rad: 1.4, size: 1.2 });
  // moths round lamps: glowing blocks and lamp-like things (signs, checkpoints, nodes) are what draws them
  if (LF.moths) {
    const lamps = [];
    for (const b of (def.blocks || [])) if (!b.gen && String(b.m || '').startsWith('glow') && b.s[0] * b.s[1] * b.s[2] < 40) lamps.push([b.p[0], b.p[1] - 0.3, b.p[2]]);
    for (const it of items) if (['checkpoint', 'node', 'sign', 'switch'].includes(it.type)) lamps.push([it.p[0], it.p[1] + 1.2, it.p[2]]);
    for (let i = lamps.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [lamps[i], lamps[j]] = [lamps[j], lamps[i]]; }
    flutterers(Math.round(LF.moths * qk), lamps.slice(0, 10), LF.mothCol || ['#f5f5f4'], { key: 'moth', body: 0.06, w: 0.06, d: 0.07, rate: 26, speed: 1.6, alt: 0.4, rad: 0.7, size: 1, glow: true });
  }

  // ---------------------------------------------------------------- dragonflies: dart, hover, dart (by the water)
  if (LF.dragonflies) {
    const homes = [];
    for (const f of def.falls || []) homes.push([f.p[0], f.p[1], f.p[2]]);
    for (const s of def.surfaces || []) if (s.type === 'water') homes.push([s.p[0], s.p[1], s.p[2]]);
    if (!homes.length) for (let k = 0; k < 3 && floors.length; k++) { const s = spotOn(pick(floors)); if (s) homes.push(s); }
    const n = Math.round(LF.dragonflies * qk);
    if (n && homes.length) {
      const g = keep(winged(new THREE.CylinderGeometry(0.015, 0.01, 0.32, 5).rotateX(Math.PI / 2), 0.16, 0.035, 0.03, 2));
      const m = keep(wingMaterial(U, '#ffffff', { rate: 60, amp: 0.35, rest: 0.05, key: 'dragon', emissive: '#ffffff', ei: 0.2 }));
      const im = new THREE.InstancedMesh(g, m, n);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      const dc = ['#22d3ee', '#4ade80', '#60a5fa', '#f43f5e'];
      const list = [];
      for (let i = 0; i < n; i++) {
        const h = homes[i % homes.length];
        C.set(pick(dc)); im.setColorAt(i, C);
        list.push({ hx: h[0], hy: h[1], hz: h[2], x: h[0], y: h[1] + 1, z: h[2], tx: h[0], ty: h[1] + 1, tz: h[2], wait: r() * 2, yaw: 0 });
      }
      im.name = 'critters:dragonfly';
      group.add(im); meshes.push(im);
      groups.push({
        update(dt, t, cx, cz) {
          let any = false;
          for (let i = 0; i < list.length; i++) {
            const d = list[i];
            if (!nearCam(d.hx, d.hz, cx, cz)) { if (!d.hid) { hide(im, i); d.hid = true; any = true; } continue; }
            d.hid = false; any = true;
            d.wait -= dt;
            if (d.wait <= 0) { d.tx = d.hx + (r() - 0.5) * 6; d.ty = d.hy + 0.6 + r() * 2.2; d.tz = d.hz + (r() - 0.5) * 6; d.wait = 0.6 + r() * 1.8; }
            const dx = d.tx - d.x; const dy = d.ty - d.y; const dz = d.tz - d.z;
            const k = Math.min(1, dt * 7);
            d.x += dx * k; d.y += dy * k + Math.sin(t * 20 + i) * 0.003; d.z += dz * k;
            if (dx * dx + dz * dz > 0.01) d.yaw = Math.atan2(dx, dz);
            Q.setFromEuler(E.set(0, d.yaw, 0));
            M4.compose(P.set(d.x, d.y, d.z), Q, S.setScalar(1.3 * lens(d.x, d.y, d.z)));
            im.setMatrixAt(i, M4);
          }
          if (any) im.instanceMatrix.needsUpdate = true;
        },
      });
    }
  }

  // ---------------------------------------------------------------- beetles (wander a floor, scatter from feet) and ant trails
  if ((LF.beetles || LF.ants) && floors.length) {
    const nb = Math.round((LF.beetles || 0) * qk);
    const trails = Math.round((LF.ants || 0) * Math.max(0.5, qk));
    const ANTS = 14;
    const total = nb + trails * ANTS;
    if (total) {
      const g = keep(merge([new THREE.SphereGeometry(0.06, 7, 5).scale(0.8, 0.5, 1.3).translate(0, 0.03, 0), new THREE.SphereGeometry(0.03, 6, 4).translate(0, 0.03, 0.08)]));
      const glow = LF.beetleGlow;
      const m = keep(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.4, emissive: glow || '#000000', emissiveIntensity: glow ? 0.9 : 0 }));
      const im = new THREE.InstancedMesh(g, m, total);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      const list = [];
      const bc = glow ? [glow, '#1f2937'] : ['#1f2937', '#3f2a14', '#14532d', '#0f172a'];
      for (let i = 0; i < nb; i++) {
        const b = pick(floors);
        const s = spotOn(b, 0.3);
        if (!s) { hide(im, i); list.push(null); continue; }
        C.set(pick(bc)); im.setColorAt(i, C);
        list.push({ b, x: s[0], y: s[1], z: s[2], yaw: r() * TAU, sp: 0.18 + r() * 0.12, turn: 0, scare: 0, s: 0.9 + r() * 0.6 });
      }
      const ants = [];
      for (let k = 0; k < trails; k++) {
        const lawns = floors.filter((b) => b.s[0] >= 3 && b.s[2] >= 3);
        const b = lawns.length ? pick(lawns) : pick(floors);
        const s = spotOn(b, 1.2);
        const rx = Math.min(1.2, b.s[0] / 2 - 0.4); const rz = Math.min(1.2, b.s[2] / 2 - 0.4);
        for (let j = 0; j < ANTS; j++) {
          const i = nb + k * ANTS + j;
          C.set('#2a1a10'); im.setColorAt(i, C);
          ants.push({ i, b, cx: s ? s[0] : b.p[0], cz: s ? s[2] : b.p[2], y: top(b), rx, rz, u: j / ANTS * TAU, sp: 0.18 });
        }
      }
      im.name = 'critters:beetles';
      group.add(im); meshes.push(im);
      groups.push({
        update(dt, t, cx, cz, heroes) {
          let any = false;
          for (let i = 0; i < list.length; i++) {
            const c = list[i];
            if (!c) continue;
            if (!nearCam(c.x, c.z, cx, cz)) continue;
            any = true;
            c.turn -= dt;
            if (c.turn <= 0) { c.turn = 0.6 + r() * 2.4; c.yaw += (r() - 0.5) * 2.2; c.pause = r() < 0.3 ? 0.4 + r() : 0; }
            let sp = c.sp;
            if (c.pause > 0) { c.pause -= dt; sp = 0; }
            for (const hh of heroes) {
              if (!hh.alive) continue;
              const dx = c.x - hh.body.pos.x; const dz = c.z - hh.body.pos.z;
              if (dx * dx + dz * dz < 1.4 && Math.abs(c.y - hh.body.pos.y) < 0.6) { c.yaw = Math.atan2(dx, dz); sp = 1.4; c.pause = 0; }
            }
            let nx = c.x + Math.sin(c.yaw) * sp * dt; let nz = c.z + Math.cos(c.yaw) * sp * dt;
            const b = c.b;
            if (Math.abs(nx - b.p[0]) > b.s[0] / 2 - 0.15 || Math.abs(nz - b.p[2]) > b.s[2] / 2 - 0.15) { c.yaw += Math.PI * (0.6 + r() * 0.5); nx = c.x; nz = c.z; }
            c.x = nx; c.z = nz;
            Q.setFromEuler(E.set(0, c.yaw, 0));
            M4.compose(P.set(c.x, c.y + 0.005, c.z), Q, S.setScalar(c.s));
            im.setMatrixAt(i, M4);
          }
          for (const a of ants) {
            if (!nearCam(a.cx, a.cz, cx, cz)) continue;
            any = true;
            a.u += dt * a.sp / Math.max(0.5, (a.rx + a.rz) / 2);
            const x = a.cx + Math.cos(a.u) * a.rx + Math.sin(a.u * 3) * 0.08; const z = a.cz + Math.sin(a.u) * a.rz;
            const yaw = Math.atan2(-Math.sin(a.u) * a.rx, Math.cos(a.u) * a.rz) + Math.sin(t * 9 + a.i) * 0.3;
            Q.setFromEuler(E.set(0, yaw, 0));
            M4.compose(P.set(x, a.y + 0.004, z), Q, S.set(0.45, 0.45, 0.6));
            im.setMatrixAt(a.i, M4);
          }
          if (any) im.instanceMatrix.needsUpdate = true;
        },
      });
    }
  }

  // ---------------------------------------------------------------- birds: perch on ledges, take off when someone comes
  if (LF.birds && floors.length) {
    const BD = LF.birds;
    const n = Math.max(2, Math.round(BD.n * Math.max(0.5, qk)));
    const bat = BD.kind === 'bat';
    const body = bat ? new THREE.SphereGeometry(0.09, 6, 5).scale(1, 0.9, 1.2) : new THREE.SphereGeometry(0.12, 7, 5).scale(0.85, 0.85, 1.7);
    const head = bat ? new THREE.SphereGeometry(0.05, 5, 4).translate(0, 0.03, 0.1) : new THREE.SphereGeometry(0.07, 6, 4).translate(0, 0.08, 0.2);
    const tail = new THREE.ConeGeometry(0.06, 0.18, 4).rotateX(-Math.PI / 2).translate(0, 0, -0.26).scale(1, 0.4, 1);
    const g = keep(winged(merge([body, head, ...(bat ? [] : [tail])]), bat ? 0.26 : 0.32, bat ? 0.18 : 0.16, -0.02, 1));
    const m = keep(wingMaterial(U, BD.col, { rate: bat ? 22 : 15, amp: 0.95, rest: 0.1, key: 'bird' }));
    const im = new THREE.InstancedMesh(g, m, n);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    // the beat attribute is per vertex; a perched bird folds its wings by scaling the wing span down (x) instead
    // perches: rims of floors with open air, away from items
    const perches = [];
    for (let k = 0; k < n * 8 && perches.length < n * 3; k++) {
      const b = pick(floors);
      const side = Math.floor(r() * 4); const u = r() - 0.5;
      const ox = side === 0 ? -1 : side === 1 ? 1 : 0; const oz = side === 2 ? -1 : side === 3 ? 1 : 0;
      const x = b.p[0] + (ox ? ox * (b.s[0] / 2 - 0.15) : u * (b.s[0] - 0.6)); const z = b.p[2] + (oz ? oz * (b.s[2] / 2 - 0.15) : u * (b.s[2] - 0.6));
      const y = top(b);
      if (covered(x, y + 0.3, z) || busy(x, y, z, 2.5)) continue;
      perches.push([x, y, z, Math.atan2(-ox, -oz)]);
    }
    const list = [];
    for (let i = 0; i < n && perches.length; i++) {
      const p = perches[i % perches.length];
      list.push({ state: bat ? 'fly' : 'sit', x: p[0], y: p[1], z: p[2], yaw: p[3], t: r() * 4, cx: p[0], cz: p[2], cy: p[1] + 5, ang: r() * TAU, rad: 4 + r() * 4, vy: 0, peck: r() * 3, perch: p });
    }
    im.name = 'critters:birds';
    group.add(im); meshes.push(im);
    const freePerch = (heroes, not) => {
      for (let k = 0; k < 6; k++) {
        const p = pick(perches);
        if (p === not) continue;
        if (heroes.every((hh) => !hh.alive || (hh.body.pos.x - p[0]) ** 2 + (hh.body.pos.z - p[2]) ** 2 > 64)) return p;
      }
      return null;
    };
    groups.push({
      birds: list,
      update(dt, t, cx, cz, heroes) {
        let any = false;
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          if (!nearCam(b.x, b.z, cx, cz) && b.state === 'sit') continue;
          any = true;
          b.t += dt;
          let flap = 1;
          if (b.state === 'sit') {
            flap = 0;
            b.peck -= dt;
            if (b.peck < 0) { b.peck = 1 + r() * 3; b.yaw += (r() - 0.5) * 1.2; }
            for (const hh of heroes) {
              if (!hh.alive) continue;
              const dx = b.x - hh.body.pos.x; const dz = b.z - hh.body.pos.z;
              if (dx * dx + dz * dz < 20 && Math.abs(b.y - hh.body.pos.y) < 3) {
                // startled: up and away from the hero, then circle
                b.state = 'up'; b.t = 0;
                const d = Math.sqrt(dx * dx + dz * dz) + 0.01;
                b.vx = (dx / d) * 5; b.vz = (dz / d) * 5; b.vy = 4.5;
                b.cx = b.x + (dx / d) * 8; b.cz = b.z + (dz / d) * 8; b.cy = b.y + 5 + r() * 4;
                b.ang = Math.atan2(b.z - b.cz, b.x - b.cx);
                break;
              }
            }
          } else if (b.state === 'up') {
            b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
            b.vy = Math.max(0.5, b.vy - dt * 2);
            b.yaw = Math.atan2(b.vx, b.vz);
            if (b.t > 1.4) { b.state = 'fly'; b.t = 0; b.ang = Math.atan2(b.z - b.cz, b.x - b.cx); }
          } else if (b.state === 'fly') {
            const w = (bat ? 1.4 : 0.8) / Math.max(2, b.rad) * 4;
            b.ang += w * dt;
            const tx = b.cx + Math.cos(b.ang) * b.rad; const tz = b.cz + Math.sin(b.ang) * b.rad;
            const ty = b.cy + Math.sin(t * 0.7 + i) * 0.8;
            const k = Math.min(1, dt * 2.5);
            const dx = tx - b.x; const dz = tz - b.z;
            b.x += dx * k; b.z += dz * k; b.y += (ty - b.y) * k;
            if (dx * dx + dz * dz > 1e-4) b.yaw = Math.atan2(dx, dz);
            if (!bat && b.t > 7 + r() * 0.05) {
              const p = freePerch(heroes, b.perch);
              if (p) { b.perch = p; b.state = 'down'; b.t = 0; b.sx = b.x; b.sy = b.y; b.sz = b.z; }
            }
            if (bat && b.t > 20) { b.cx = b.x; b.cz = b.z; b.t = 0; }
          } else if (b.state === 'down') {
            const p = b.perch;
            const k = clamp(b.t / 2.2, 0, 1);
            const e = k * k * (3 - 2 * k);
            const nx = b.sx + (p[0] - b.sx) * e; const nz = b.sz + (p[2] - b.sz) * e;
            const ny = b.sy + (p[1] - b.sy) * e + Math.sin(k * Math.PI) * 1.5;
            if ((nx - b.x) ** 2 + (nz - b.z) ** 2 > 1e-5) b.yaw = Math.atan2(nx - b.x, nz - b.z);
            b.x = nx; b.y = ny; b.z = nz;
            flap = 1 - e * 0.7;
            if (k >= 1) { b.state = 'sit'; b.yaw = p[3]; }
          }
          // wings fold on a perch: scale the span (x) down
          Q.setFromEuler(E.set(b.state === 'sit' ? 0 : -0.1, b.yaw, 0));
          const hop = b.state === 'sit' && b.peck < 0.2 ? 0.02 : 0;
          const lk = lens(b.x, b.y, b.z);
          M4.compose(P.set(b.x, b.y + hop + (b.state === 'sit' ? 0.1 : 0), b.z), Q, S.set((flap > 0.3 ? 1 : 0.35) * lk, lk, lk));
          im.setMatrixAt(i, M4);
        }
        if (any) im.instanceMatrix.needsUpdate = true;
      },
    });
  }

  let countQ = quality;
  return {
    group,
    update(dt, t, wind, camPos, heroes) {
      U.uTime.value = t;
      const cx = camPos ? camPos.x : 0; const cz = camPos ? camPos.z : 0;
      if (camPos) { CAM.x = camPos.x; CAM.y = camPos.y; CAM.z = camPos.z; }
      for (const g of groups) if (g.update) g.update(dt, t, cx, cz, heroes || []);
    },
    setQuality(q) { countQ = q; },
    state: () => ({ kinds: meshes.map((m) => m.name.replace('critters:', '')), birds: (groups.find((g) => g.birds) || { birds: [] }).birds.map((b) => b.state).join(''), q: countQ }),
    dispose() {
      scene.remove(group);
      for (const m of meshes) { if (m.isInstancedMesh) m.dispose(); }
      for (const x of own) { try { x.dispose(); } catch { /* ignore */ } }
    },
  };
}
