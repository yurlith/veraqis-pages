// VERAQIS Play — NEON RIFT: waterfalls and storms (chapter 5, the Cascade Highlands).
// Waterfalls (def.falls = [{ p: [x, y, z], w, h, yaw }]) are sheets of falling water with foam and mist at the
// foot; standing in one pushes you down and out (the water is heavy). Storms (def.storm = { every: [min, max] })
// throw lightning at the hills around the heroes: a jagged bolt, a white flash, thunder a moment later.
import * as THREE from '../vendor/three.min.js';

const VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FS = `uniform float uTime; uniform vec3 uCol; varying vec2 vUv;
float h(float x) { return fract(sin(x * 127.1) * 43758.5453); }
void main() {
  float col = floor(vUv.x * 40.0);
  float speed = 1.3 + h(col) * 1.1;
  float y = vUv.y * 5.0 + uTime * speed + h(col + 7.0) * 10.0;
  float streak = smoothstep(0.3, 1.0, 0.5 + 0.5 * sin(y * 6.2831 + h(col) * 6.28));
  float fine = 0.5 + 0.5 * sin(vUv.x * 220.0 + h(col) * 9.0);
  float edge = smoothstep(0.0, 0.1, vUv.x) * smoothstep(1.0, 0.9, vUv.x);
  float lip = smoothstep(1.0, 0.96, vUv.y);
  float foam = smoothstep(0.16, 0.0, vUv.y);
  float a = (0.32 + 0.5 * streak * (0.6 + 0.4 * fine)) * edge * lip + foam * 0.7 * edge;
  vec3 c = mix(uCol, vec3(1.0), streak * 0.45 + foam * 0.8);
  gl_FragColor = vec4(c, clamp(a, 0.0, 0.95));
}`;
const FOAM_FS = `uniform float uTime; uniform vec3 uCol; varying vec2 vUv;
void main() {
  vec2 p = vUv - 0.5;
  float r = length(p) * 2.0;
  float ring = 0.5 + 0.5 * sin(r * 26.0 - uTime * 5.0 + atan(p.y, p.x) * 3.0);
  float a = smoothstep(1.0, 0.3, r) * (0.35 + 0.45 * ring);
  gl_FragColor = vec4(mix(uCol, vec3(1.0), 0.6 + 0.4 * ring), a);
}`;

export function createFalls({ scene, fx, sfx, def, onBolt }) {
  const group = new THREE.Group();
  group.name = 'falls';
  scene.add(group);
  const own = [];
  const keep = (x) => { own.push(x); return x; };
  const U = { uTime: { value: 0 }, uCol: { value: new THREE.Color('#bfe9ff') } };
  const sheetM = keep(new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  const foamM = keep(new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FOAM_FS, uniforms: U, transparent: true, depthWrite: false }));
  const falls = (Array.isArray(def.falls) ? def.falls : []).map((f) => {
    const w = f.w || 4; const hgt = f.h || 8; const yaw = f.yaw || 0;
    const g = keep(new THREE.PlaneGeometry(w, hgt, 1, 1));
    g.translate(0, hgt / 2, 0);
    const m = new THREE.Mesh(g, sheetM);
    m.position.set(f.p[0], f.p[1], f.p[2]);
    m.rotation.y = yaw;
    m.renderOrder = 3;
    group.add(m);
    // a second, curved sheet just in front: the water bulges off the lip
    const g2 = keep(new THREE.PlaneGeometry(w * 0.92, hgt * 0.98, 1, 8));
    const pa = g2.attributes.position;
    for (let i = 0; i < pa.count; i++) { const y = pa.getY(i) / hgt + 0.5; pa.setZ(i, 0.35 * Math.sin(y * Math.PI) * (1 - y) + 0.25 * (1 - y)); }
    g2.translate(0, hgt / 2 - hgt * 0.01, 0.12);
    const m2 = new THREE.Mesh(g2, sheetM);
    m2.position.copy(m.position); m2.rotation.y = yaw; m2.renderOrder = 3;
    group.add(m2);
    const fg = keep(new THREE.CircleGeometry(w * 0.75, 28));
    fg.rotateX(-Math.PI / 2);
    const foam = new THREE.Mesh(fg, foamM);
    foam.position.set(f.p[0] + Math.sin(yaw) * 0.8, f.p[1] + 0.03, f.p[2] + Math.cos(yaw) * 0.8);
    foam.renderOrder = 2;
    group.add(foam);
    return { x: f.p[0], y: f.p[1], z: f.p[2], w, h: hgt, yaw, nx: Math.sin(yaw), nz: Math.cos(yaw), mistT: 0 };
  });
  const storm = def.storm ? { min: (def.storm.every || [6, 12])[0], max: (def.storm.every || [6, 12])[1], t: 4, pending: [] } : null;
  const A = new THREE.Vector3(); const B = new THREE.Vector3();

  function bolt(center) {
    const ang = Math.random() * Math.PI * 2;
    const d = 26 + Math.random() * 36;
    const gx = center.x + Math.cos(ang) * d; const gz = center.z + Math.sin(ang) * d;
    const gy = center.y - 6;
    let x = gx + (Math.random() - 0.5) * 8; let z = gz + (Math.random() - 0.5) * 8; let y = gy + 60;
    const n = 9;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const nx = gx + (x - gx) * 0 + (Math.random() - 0.5) * 5 * (1 - t);
      const nz = gz + (Math.random() - 0.5) * 5 * (1 - t);
      const ny = gy + 60 * (1 - t);
      A.set(x, y, z); B.set(i === n ? gx : nx, ny, i === n ? gz : nz);
      fx.beam?.(A.clone(), B.clone(), '#eaf6ff', 0.32);
      if (i === 3 || i === 5) {
        // a fork
        fx.beam?.(B.clone(), B.clone().add(new THREE.Vector3((Math.random() - 0.5) * 10, -6 - Math.random() * 6, (Math.random() - 0.5) * 10)), '#cfe8ff', 0.16);
      }
      x = B.x; y = B.y; z = B.z;
    }
    fx.burst?.(new THREE.Vector3(gx, gy, gz), '#eaf6ff', 30, 8);
    onBolt?.();
    storm.pending.push({ t: 0.25 + d / 120, big: d < 40 });
  }

  return {
    falls,
    update(dt, heroes, focus) {
      U.uTime.value += dt;
      // the water pushes: down and away from the sheet
      for (const f of falls) {
        for (const hh of heroes) {
          if (!hh.alive) continue;
          const b = hh.body;
          const dx = b.pos.x - f.x; const dz = b.pos.z - f.z;
          const lx = dx * Math.cos(f.yaw) - dz * Math.sin(f.yaw);
          const lz = dx * f.nx + dz * f.nz;
          if (Math.abs(lx) < f.w / 2 && lz > -0.4 && lz < 1.3 && b.pos.y > f.y - 0.5 && b.pos.y < f.y + f.h) {
            b.vel.y -= (hh.S.heavy ? 6 : 15) * dt;
            const k = hh.S.heavy ? 1.5 : 5;
            b.vel.x += f.nx * k * dt; b.vel.z += f.nz * k * dt;
            hh.wet = 1;
          }
        }
        f.mistT -= dt;
        if (f.mistT <= 0) {
          f.mistT = 0.12 + Math.random() * 0.12;
          const s = (Math.random() - 0.5) * f.w;
          A.set(f.x + Math.cos(f.yaw) * s + f.nx * 0.6, f.y + 0.2, f.z - Math.sin(f.yaw) * s + f.nz * 0.6);
          fx.burst?.(A.clone(), '#e6f6ff', 3, 1.4);
        }
      }
      if (storm) {
        storm.t -= dt;
        if (storm.t <= 0) { storm.t = storm.min + Math.random() * (storm.max - storm.min); if (focus) bolt(focus); }
        for (let i = storm.pending.length - 1; i >= 0; i--) {
          const p = storm.pending[i];
          p.t -= dt;
          if (p.t <= 0) {
            storm.pending.splice(i, 1);
            sfx?.noise?.(p.big ? 1.4 : 1.0, p.big ? 0.14 : 0.08, 140);
            sfx?.tone?.(48, p.big ? 1.1 : 0.7, 'sawtooth', p.big ? 0.05 : 0.03, 30);
          }
        }
      }
    },
    dispose() {
      scene.remove(group);
      for (const o of own) { try { o.dispose(); } catch { /* ignore */ } }
    },
  };
}
