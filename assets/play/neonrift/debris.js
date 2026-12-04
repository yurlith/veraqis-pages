// VERAQIS Play — NEON RIFT: what is left of an enemy.
// Creatures (crawlers and their swift and brute kin) bleed: a spray of drops thrown along the shot, chunks of
// shell that bounce and roll, splats on the floor and on the walls behind them that drip, darken and dry. Machines (drones, turrets) shed
// metal plates and bolts, spit sparks and smoke and leave an oil stain. Hits that do not kill leave a little of
// the same. Everything is pooled in a few instanced meshes; nothing is created per frame.
import * as THREE from '../vendor/three.min.js';

const LOOK = {
  // shell / drop / splat colours (linear-ish hex) and how much of everything
  crawler: { organic: true, shell: ['#3b3348', '#2b2236', '#5b4a6e'], ichor: '#7d0a0c', chunks: 9, drops: 30, splat: 1.05, walls: 5 },
  swift: { organic: true, shell: ['#5a1748', '#3a0f30', '#7a2a66'], ichor: '#8c0d16', chunks: 6, drops: 22, splat: 0.85, walls: 4 },
  brute: { organic: true, shell: ['#5a2a16', '#3a1a0e', '#7a3c1c'], ichor: '#6e0707', chunks: 14, drops: 44, splat: 1.6, walls: 7 },
  sentry: { organic: false, shell: ['#8a93a3', '#5b6472', '#c9d1dc'], ichor: '#09090b', chunks: 10, drops: 0, splat: 0.8, walls: 0 },
  turret: { organic: false, shell: ['#6b7280', '#3f4652', '#a3acb9'], ichor: '#09090b', chunks: 12, drops: 0, splat: 1.0, walls: 0 },
  boss: { organic: false, shell: ['#c9d8e4', '#7dd3fc', '#334155'], ichor: '#0b0b10', chunks: 30, drops: 0, splat: 2.4, walls: 0 },
};
const MAX_CHUNKS = 220;
const MAX_DROPS = 260;
const MAX_SPLATS = 140;
const GRAV = 18;
const SPLAT_LIFE = 16;      // s before a splat starts to dry away

export function createDebris({ scene, fx, raycast }) {
  const group = new THREE.Group();
  group.name = 'debris';
  scene.add(group);
  const own = [];
  const keep = (x) => { own.push(x); return x; };

  // chunks: chipped shell pieces and metal plates
  const chunkG = keep(new THREE.DodecahedronGeometry(0.11, 0));
  chunkG.scale(1, 0.55, 1.3);
  const chunkM = keep(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45, metalness: 0.35 }));
  const chunks = new THREE.InstancedMesh(chunkG, chunkM, MAX_CHUNKS);
  chunks.name = 'debris:chunks';
  chunks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  chunks.frustumCulled = false; chunks.castShadow = true;
  // drops: glossy liquid beads
  const dropG = keep(new THREE.SphereGeometry(0.045, 6, 4));
  const dropM = keep(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.15, metalness: 0.1 }));
  const drops = new THREE.InstancedMesh(dropG, dropM, MAX_DROPS);
  drops.name = 'debris:drops';
  drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  drops.frustumCulled = false;
  // splats: flat blobs on the floor (a wet, glossy look; they shrink away as they dry)
  const splatG = keep(new THREE.CircleGeometry(1, 18));
  splatG.rotateX(-Math.PI / 2);
  // make the blob irregular: push the rim in and out
  { const pa = splatG.attributes.position; for (let i = 1; i < pa.count; i++) { const x = pa.getX(i); const z = pa.getZ(i); const a = Math.atan2(z, x); const k = 0.78 + 0.22 * Math.sin(a * 3 + 1.3) * Math.cos(a * 5); pa.setXYZ(i, x * k, 0, z * k); } pa.needsUpdate = true; }
  const splatM = keep(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.18, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const splats = new THREE.InstancedMesh(splatG, splatM, MAX_SPLATS);
  splats.name = 'debris:splats';
  splats.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  splats.frustumCulled = false; splats.receiveShadow = true;
  group.add(chunks, drops, splats);

  const C = new THREE.Color();
  const M4 = new THREE.Matrix4(); const Q = new THREE.Quaternion(); const E = new THREE.Euler(); const P = new THREE.Vector3(); const S = new THREE.Vector3();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const mk = (n, extra) => Array.from({ length: n }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, floor: 0, t: 0, life: 0, s: 1, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, ...extra }));
  const CH = mk(MAX_CHUNKS); const DR = mk(MAX_DROPS, { splat: '' }); const SP = mk(MAX_SPLATS, { wall: false, cr: 0, cg: 0, cb: 0, organic: false });
  for (const s of SP) s.q = new THREE.Quaternion();
  let ci = 0; let di = 0; let si = 0;
  for (let i = 0; i < MAX_CHUNKS; i++) chunks.setMatrixAt(i, zero);
  for (let i = 0; i < MAX_DROPS; i++) drops.setMatrixAt(i, zero);
  for (let i = 0; i < MAX_SPLATS; i++) splats.setMatrixAt(i, zero);
  // per-instance colours need the colour buffer once
  chunks.setColorAt(0, C.set('#ffffff')); drops.setColorAt(0, C); splats.setColorAt(0, C);
  const rnd = Math.random;
  const floorAt = (x, y, z) => {
    let h = null;
    try { h = raycast ? raycast(new THREE.Vector3(x, y + 0.4, z), new THREE.Vector3(0, -1, 0), 8) : null; } catch { h = null; }
    return h && h.point ? h.point.y : y - 30;
  };
  // a splat on the floor, or (normal given) on a wall, where it is stretched downward like a drip
  const BX = new THREE.Vector3(); const BY = new THREE.Vector3(); const BZ = new THREE.Vector3(); const MB = new THREE.Matrix4();
  function addSplat(x, y, z, size, hex, normal) {
    const s = SP[si]; const i = si; si = (si + 1) % MAX_SPLATS;
    const wall = !!normal;
    Object.assign(s, { on: true, x, y: y + 0.012, z, s: size * (0.75 + rnd() * 0.5), t: 0, ry: rnd() * Math.PI * 2, rx: wall ? 1.4 + rnd() * 0.9 : 0.7 + rnd() * 0.6, wall });
    if (wall) {
      // basis: local Y = the wall normal, local Z = straight down along the wall (the drip), X across
      BY.copy(normal).normalize();
      BZ.set(0, -1, 0).addScaledVector(BY, BY.y).normalize();
      if (BZ.lengthSq() < 0.5) BZ.set(1, 0, 0);
      BX.crossVectors(BY, BZ).normalize();
      MB.makeBasis(BX, BY, BZ);
      s.q.setFromRotationMatrix(MB);
      s.x += BY.x * 0.02; s.y += BY.y * 0.02 - 0.012; s.z += BY.z * 0.02;
      s.ry = 0;
    } else s.q.identity();
    C.set(hex).multiplyScalar(0.85 + rnd() * 0.3);
    s.cr = C.r; s.cg = C.g; s.cb = C.b;
    s.organic = hex !== '#09090b' && hex !== '#0b0b10';
    splats.setColorAt(i, C);
    splats.instanceColor.needsUpdate = true;
  }
  // blood thrown against whatever stands behind the enemy (walls, pillars, crates)
  const RO = new THREE.Vector3(); const RDIR = new THREE.Vector3();
  function wallSplats(pos, look, dir, n, reach) {
    for (let k = 0; k < n; k++) {
      const a = dir ? Math.atan2(dir.x, dir.z) + (rnd() - 0.5) * 1.6 : rnd() * Math.PI * 2;
      RDIR.set(Math.sin(a), (rnd() - 0.3) * 0.5, Math.cos(a)).normalize();
      RO.set(pos.x, pos.y + 0.45 + rnd() * 0.3, pos.z);
      let h = null;
      try { h = raycast ? raycast(RO, RDIR, reach) : null; } catch { h = null; }
      if (!h || !h.point || !h.normal || Math.abs(h.normal.y) > 0.55) continue;
      const near = 1 - h.dist / reach;
      addSplat(h.point.x, h.point.y, h.point.z, look.splat * (0.22 + 0.4 * near) * (0.7 + rnd() * 0.6), look.ichor, h.normal.clone());
    }
  }
  function spray(pos, look, nChunks, nDrops, power, floor, dir) {
    const da = dir ? Math.atan2(dir.x, dir.z) : 0;
    for (let k = 0; k < nChunks; k++) {
      const c = CH[ci]; const i = ci; ci = (ci + 1) % MAX_CHUNKS;
      const a = rnd() * Math.PI * 2; const sp = power * (0.4 + rnd() * 0.8);
      Object.assign(c, { on: true, x: pos.x, y: pos.y + 0.2, z: pos.z, vx: Math.cos(a) * sp, vy: 2.5 + rnd() * power * 0.9, vz: Math.sin(a) * sp,
        floor, t: 0, life: 3 + rnd() * 2.5, s: 0.6 + rnd() * 1.1, rx: rnd() * 6, ry: rnd() * 6, rz: rnd() * 6, wx: (rnd() - 0.5) * 14, wy: (rnd() - 0.5) * 14, wz: (rnd() - 0.5) * 14 });
      chunks.setColorAt(i, C.set(look.shell[k % look.shell.length]));
    }
    if (nChunks) chunks.instanceColor.needsUpdate = true;
    for (let k = 0; k < nDrops; k++) {
      const d = DR[di]; const i = di; di = (di + 1) % MAX_DROPS;
      // most of the blood goes the way the shot went, the rest everywhere
      const along = dir && rnd() < 0.7;
      const a = along ? da + (rnd() - 0.5) * 1.3 : rnd() * Math.PI * 2; const sp = power * (along ? 0.6 + rnd() * 1.1 : 0.3 + rnd() * 1.0);
      Object.assign(d, { on: true, x: pos.x, y: pos.y + 0.3, z: pos.z, vx: (along ? Math.sin(a) : Math.cos(a)) * sp, vy: 1.5 + rnd() * power * 1.1, vz: (along ? Math.cos(a) : Math.sin(a)) * sp, floor, t: 0, life: 2, s: 0.6 + rnd() * 1.2, splat: look.ichor });
      drops.setColorAt(i, C.set(look.ichor).multiplyScalar(0.9 + rnd() * 0.4));
    }
    if (nDrops) drops.instanceColor.needsUpdate = true;
  }
  const lookOf = (type, variant, boss) => (boss ? LOOK.boss : LOOK[variant] || LOOK[type] || LOOK.crawler);
  const api = {
    // an enemy is destroyed at pos (its feet)
    kill(pos, type, variant, boss, dir) {
      const L = lookOf(type, variant, boss);
      const floor = floorAt(pos.x, pos.y, pos.z);
      spray(pos, L, L.chunks, L.drops, boss ? 7 : 4.2, floor, dir);
      if (floor > pos.y - 6) {
        addSplat(pos.x, floor, pos.z, L.splat, L.ichor);
        // a pool with satellites around it
        if (L.organic) for (let k = 0; k < 3; k++) { const a = rnd() * 6.283; const r = L.splat * (0.6 + rnd() * 0.7); addSplat(pos.x + Math.cos(a) * r, floor, pos.z + Math.sin(a) * r, L.splat * (0.18 + rnd() * 0.2), L.ichor); }
      }
      if (L.walls) wallSplats(pos, L, dir, L.walls, 3.2);
      if (!L.organic) {
        fx.burst?.(pos.clone().setY(pos.y + 0.5), '#ffd27a', 22, 6);
        fx.smoke?.(pos.clone().setY(pos.y + 0.4), boss ? 14 : 6);
      } else { fx.burst?.(pos.clone().setY(pos.y + 0.4), '#9b1016', 18, 3.2); fx.burst?.(pos.clone().setY(pos.y + 0.6), '#5a0608', 10, 1.6); }
    },
    // a spent casing thrown out of the gun's right side (yaw: the way the gun points)
    casing(pos, yaw, hex = '#d4a24a') {
      const c = CH[ci]; const i = ci; ci = (ci + 1) % MAX_CHUNKS;
      const rx = -Math.cos(yaw); const rz = Math.sin(yaw);       // the shooter's right
      const sp = 1.6 + rnd() * 1.2;
      Object.assign(c, { on: true, x: pos.x, y: pos.y, z: pos.z, vx: rx * sp - Math.sin(yaw) * 0.6, vy: 2.2 + rnd() * 1.4, vz: rz * sp - Math.cos(yaw) * 0.6,
        floor: floorAt(pos.x, pos.y, pos.z), t: 0, life: 2.2 + rnd(), s: 0.32, rx: rnd() * 6, ry: rnd() * 6, rz: rnd() * 6, wx: (rnd() - 0.5) * 30, wy: (rnd() - 0.5) * 30, wz: (rnd() - 0.5) * 30 });
      chunks.setColorAt(i, C.set(hex));
      chunks.instanceColor.needsUpdate = true;
    },
    // a hit that does not kill
    hit(pos, type, variant, dir) {
      const L = lookOf(type, variant, false);
      const floor = floorAt(pos.x, pos.y - 0.4, pos.z);
      spray(pos.clone().setY(pos.y - 0.3), L, L.organic ? 1 : 2, L.organic ? 12 : 0, 2.8, floor, dir);
      if (L.organic) {
        // an exit spray: a splat on the wall behind, if there is one close
        if (dir) wallSplats(pos.clone().setY(pos.y - 0.5), L, dir, 1, 2.4);
        fx.burst?.(pos.clone(), '#a3121a', 7, 2.2);
      } else fx.sparkle?.(pos.clone(), '#ffd27a');
    },
    update(dt) {
      if (dt <= 0) return;
      for (let i = 0; i < MAX_CHUNKS; i++) {
        const c = CH[i];
        if (!c.on) continue;
        c.t += dt;
        if (c.t > c.life) { c.on = false; chunks.setMatrixAt(i, zero); continue; }
        c.vy -= GRAV * dt;
        c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        if (c.y < c.floor + 0.05 && c.floor > c.y - 2) {
          c.y = c.floor + 0.05;
          if (c.vy < -1.2) { c.vy = -c.vy * 0.35; c.vx *= 0.6; c.vz *= 0.6; c.wx *= 0.5; c.wz *= 0.5; } else { c.vy = 0; c.vx *= 0.86; c.vz *= 0.86; c.wx *= 0.85; c.wy *= 0.85; c.wz *= 0.85; }
        }
        c.rx += c.wx * dt; c.ry += c.wy * dt; c.rz += c.wz * dt;
        const fade = c.t > c.life - 0.6 ? (c.life - c.t) / 0.6 : 1;
        E.set(c.rx, c.ry, c.rz);
        M4.compose(P.set(c.x, c.y, c.z), Q.setFromEuler(E), S.setScalar(c.s * fade));
        chunks.setMatrixAt(i, M4);
      }
      chunks.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < MAX_DROPS; i++) {
        const d = DR[i];
        if (!d.on) continue;
        d.t += dt;
        d.vy -= GRAV * dt;
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        if ((d.y < d.floor + 0.02 && d.floor > d.y - 2) || d.t > d.life) {
          d.on = false; drops.setMatrixAt(i, zero);
          if (d.t <= d.life && rnd() < 0.35) addSplat(d.x, d.floor, d.z, 0.12 + rnd() * 0.12, d.splat);
          continue;
        }
        // stretch along the velocity: a falling bead looks like a streak
        const v = Math.hypot(d.vx, d.vy, d.vz);
        Q.setFromUnitVectors(P.set(0, 1, 0), S.set(d.vx / v, d.vy / v, d.vz / v));
        M4.compose(P.set(d.x, d.y, d.z), Q, S.set(d.s, d.s * (1 + Math.min(2.5, v * 0.18)), d.s));
        drops.setMatrixAt(i, M4);
      }
      drops.instanceMatrix.needsUpdate = true;
      let anyS = false; let anyC = false;
      for (let i = 0; i < MAX_SPLATS; i++) {
        const s = SP[i];
        if (!s.on) continue;
        anyS = true;
        s.t += dt;
        // spreads out quickly, then dries away
        const grow = Math.min(1, s.t / 0.35);
        const dry = s.t > SPLAT_LIFE ? Math.max(0, 1 - (s.t - SPLAT_LIFE) / 4) : 1;
        if (dry <= 0) { s.on = false; splats.setMatrixAt(i, zero); continue; }
        E.set(0, s.ry, 0);
        Q.setFromEuler(E).premultiply(s.q);
        // a drip creeps down the wall for the first seconds
        const run = s.wall ? Math.min(1, s.t / 2.5) : 1;
        M4.compose(P.set(s.x, s.y, s.z), Q, S.set(s.s * grow * dry, 1, s.s * s.rx * grow * dry * (s.wall ? 0.6 + 0.4 * run : 1)));
        splats.setMatrixAt(i, M4);
        // blood darkens as it dries
        if (s.organic && s.t < 15) { const k = Math.min(1, Math.max(0, (s.t - 1.5) / 12)); splats.setColorAt(i, C.setRGB(s.cr * (1 - 0.6 * k), s.cg * (1 - 0.5 * k), s.cb * (1 - 0.5 * k))); anyC = true; }
      }
      if (anyS) splats.instanceMatrix.needsUpdate = true;
      if (anyC) splats.instanceColor.needsUpdate = true;
    },
    dispose() {
      scene.remove(group);
      for (const m of [chunks, drops, splats]) m.dispose?.();
      for (const o of own) { try { o.dispose(); } catch { /* ignore */ } }
    },
  };
  return api;
}
