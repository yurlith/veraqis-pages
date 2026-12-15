// VERAQIS Play — NEON RIFT: things that react to weight and wind (physprops.js).
// Weight: platforms are spring–damper bodies. A hero who lands hands the platform part of their momentum
// (mass × landing speed); standing on it adds their weight; it sinks, bobs and settles — Brick the most, Pix the
// least. Every platform is a 'mover'-kind solid in the world (W.addSolid), so riders are carried without jitter.
//   · springs — hover pads, planks, floating stones, rafts on water or lava, branches, hanging platforms and
//               weighing scales (a scale sunk deep enough turns a signal on: a door opens)
//   · bridges — rope bridges: a chain of planks that sags under the load, ripples and sways in the wind
//   · lifts   — counterweight lifts: a heavy hero on one pan raises the other pan to a high ledge
//   · sails   — a light cart on a rail that the wind pushes along (onto a plate: a signal)
//   · movers  — the level's own moving platforms sag and tilt under their riders too
// Wind: lanterns swing on their chains (and when someone brushes past), banners billow, grass bends and parts
// round the heroes, leaves, petals, scraps or ash fly with the gusts. Only what is near the camera is simulated;
// everything that repeats is one InstancedMesh. A jump from a sunk platform gets the sag back (jumpBoost), so the
// level's jump distances stay exactly what levels.js was designed and validated for.
import * as THREE from '../vendor/three.min.js';

export const MASS = { vera: 1.0, pix: 0.55, brick: 3.2 };
const CRATE_MASS = 2.6;
const G = 9.8;              // load → force for the springs (tuned in these units; the heroes fall at 26 m/s²)
const LAND_K = 0.42;        // share of a landing's momentum that goes into the platform
const HERO_G = 26;
const SUB = 1 / 120;        // physics sub-step
const NEAR = 38;            // m from the camera: wind props further away are left alone
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// spring styles: M platform mass, k stiffness, c damping, down/up travel limits (m), bob idle amplitude (m) and
// rate, tilt (rad at full load), creak: wood sound
const STYLES = {
  plank: { M: 3, k: 200, c: 12, down: 0.3, up: 0.12, bob: 0, rate: 0, tilt: 0.05, creak: true },
  hover: { M: 4, k: 150, c: 8.5, down: 0.3, up: 0.16, bob: 0.035, rate: 1.3, tilt: 0.045 },
  isle: { M: 14, k: 700, c: 55, down: 0.16, up: 0.08, bob: 0.025, rate: 0.55, tilt: 0.016 },
  raft: { M: 5, k: 150, c: 9, down: 0.32, up: 0.16, bob: 0.05, rate: 0.9, tilt: 0.06 },
  mover: { M: 5, k: 220, c: 13, down: 0.22, up: 0.1, bob: 0, rate: 0, tilt: 0.03 },
  branch: { M: 1.4, k: 85, c: 5.5, down: 0.34, up: 0.2, bob: 0.012, rate: 1.7, tilt: 0.1, creak: true },
  hang: { M: 3, k: 170, c: 10, down: 0.28, up: 0.14, bob: 0, rate: 0, tilt: 0.06, creak: true },
  scale: { M: 2, k: 58, c: 9, down: 0.95, up: 0.1, bob: 0, rate: 0, tilt: 0.02 },
  float: { M: 2, k: 58, c: 6.5, down: 0.95, up: 0.14, bob: 0.04, rate: 0.9, tilt: 0.07 },   // a pontoon in water
};
const KEEP_OUT = ['checkpoint', 'portal', 'plate', 'switch', 'node', 'bounce', 'door', 'crate', 'cracked', 'sign', 'gate'];
const top = (b) => b.p[1] + b.s[1] / 2;
const bot = (b) => b.p[1] - b.s[1] / 2;

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }

// ---------------------------------------------------------------- level preparation (before buildWorld)
// Static blocks that float free — nothing under them, nothing stacked on them, no gameplay item, enemy or start on
// them, no neighbour touching their sides — become springs; long thin wooden decks become rope bridges.
// Returns a new def (the level data in levels.js stays untouched).
export function prepPhys(def) {
  if (!def || !Array.isArray(def.blocks) || def.arena) return def;
  const blocks = def.blocks;
  const springs = Array.isArray(def.springs) ? def.springs.slice() : [];
  const bridges = Array.isArray(def.bridges) ? def.bridges.slice() : [];
  const take = new Set();
  const lavaLevel = (def.surfaces || []).some((s) => s.type === 'lava');
  for (const b of blocks) {
    if (b.gen || b.fixed) continue;
    const m = String(b.m || '');
    if (m.startsWith('glow') || m === 'glass' || m === 'crystal') continue;
    const [sx, sy, sz] = b.s;
    const thickOk = ['grass', 'rock', 'stone', 'sand', 'ice', 'basalt', 'lava-rock', 'metal', 'neon'].includes(m) && sy <= 3.5;
    if (sy < 0.15 || (sy > 1.0 && !thickOk)) continue;
    const L = Math.max(sx, sz); const Wd = Math.min(sx, sz);
    const bridge = m === 'wood' && sy <= 0.8 && L >= 5 && Wd <= 3.5 && L / Wd >= 2.2;
    if (!bridge && (L > 9 || Wd < 1.2 || sx * sz > 64)) continue;
    const x0 = b.p[0] - sx / 2; const x1 = b.p[0] + sx / 2; const z0 = b.p[2] - sz / 2; const z1 = b.p[2] + sz / 2;
    let bad = false;
    for (const o of blocks) {
      if (o === b) continue;
      const ox0 = o.p[0] - o.s[0] / 2; const ox1 = o.p[0] + o.s[0] / 2; const oz0 = o.p[2] - o.s[2] / 2; const oz1 = o.p[2] + o.s[2] / 2;
      const over = ox0 < x1 - 0.01 && ox1 > x0 + 0.01 && oz0 < z1 - 0.01 && oz1 > z0 + 0.01;
      const touch = ox0 <= x1 + 0.05 && ox1 >= x0 - 0.05 && oz0 <= z1 + 0.05 && oz1 >= z0 - 0.05;
      if (over && top(o) <= bot(b) + 0.01 && top(o) > bot(b) - (bridge ? 1.2 : 1.6)) { bad = true; break; }
      if (over && bot(o) >= top(b) - 0.05 && bot(o) < top(b) + 0.3) { bad = true; break; }
      if (!bridge && touch && !over && top(o) > bot(b) && bot(o) < top(b)) { bad = true; break; }
      if (over && top(o) > bot(b) + 0.01 && bot(o) < top(b) - 0.05) { bad = true; break; }
    }
    if (bad) continue;
    const on = (p, below = 1, above = 2.5, pad = 0.6) => Array.isArray(p) && p[0] > x0 - pad && p[0] < x1 + pad && p[2] > z0 - pad && p[2] < z1 + pad && p[1] > top(b) - below && p[1] < top(b) + above;
    if ((def.items || []).some((it) => KEEP_OUT.includes(it.type) && on(it.p))) continue;
    if ((def.enemies || []).some((e) => on(e.p, 1, 2, 0.5))) continue;
    if ((def.hazards || []).some((hz) => on(hz.from, 2, 3, 1) || on(hz.to, 2, 3, 1) || on(hz.p, 2, 3, 1))) continue;
    if (def.start && on(def.start.p, 1.5, 1.5, 1)) continue;
    if (def.heroStarts && Object.values(def.heroStarts).some((p) => on(p, 1.5, 1.5, 1))) continue;
    if (def.rebus && def.rebus.at && Object.values(def.rebus.at).some((p) => on(p, 1.5, 2, 1))) continue;
    take.add(b);
    if (bridge) {
      const alongX = sx >= sz;
      const t = top(b);
      bridges.push({
        a: alongX ? [x0, t, b.p[2]] : [b.p[0], t, z0], b: alongX ? [x1, t, b.p[2]] : [b.p[0], t, z1],
        w: Wd, th: Math.min(0.35, sy), m, tint: b.tint, auto: true,
      });
    } else {
      const style = sy > 1.0 ? 'isle' : m === 'wood' ? 'plank' : m === 'neon' || m === 'metal' ? 'hover' : lavaLevel ? 'raft' : 'isle';
      springs.push({ p: b.p.slice(), s: b.s.slice(), m, tint: b.tint, style, auto: true });
    }
  }
  if (!take.size && springs.length === (def.springs || []).length) return def;
  return { ...def, blocks: blocks.filter((b) => !take.has(b)), springs, bridges };
}

// ---------------------------------------------------------------- the runtime
export function createPhys({ scene, W, R, def, heroes, quality = 'high', sfx = null, seed = 1, debug = false } = {}) {
  const group = new THREE.Group();
  group.name = 'physprops';
  scene.add(group);
  const own = [];
  const keep = (x) => { own.push(x); return x; };
  const theme = def.theme || 'neon';
  const r = rng(seed * 7717 + 3);
  const mats = R && R.materials ? R.materials : null;
  const mat = (name, tint) => {
    if (mats) { try { return mats.get(name, tint); } catch { /* fall through */ } }
    return keep(new THREE.MeshStandardMaterial({ color: '#8a8aa0', roughness: 0.8 }));
  };
  const glow = (hex, k = 2) => keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), toneMapped: false }));
  const solids = [];          // every rec we added to the world
  const springs = []; const bridges = []; const lifts = []; const sails = []; const mov = [];
  let clock = 0;

  // ---- geometry helpers ----
  const boxGeo = new Map();
  function slabGeo(sx, sy, sz, tile = 2) {
    const key = `${sx.toFixed(2)}|${sy.toFixed(2)}|${sz.toFixed(2)}`;
    let g = boxGeo.get(key);
    if (g) return g;
    const rad = clamp(Math.min(sx, sy, sz) * 0.12, 0.02, 0.09);
    g = THREE.RoundedBoxGeometry ? new THREE.RoundedBoxGeometry(sx, sy, sz, 2, rad) : new THREE.BoxGeometry(sx, sy, sz);
    const uv = g.attributes.uv;
    const k = Math.max(sx, sz) / tile;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * Math.max(0.3, k * 0.5));
    boxGeo.set(key, keep(g));
    return g;
  }
  function rec(x, y, z, hx, hy, hz) {
    return { kind: 'mover', solid: true, stamp: 0, x, y, z, hx, hy, hz, minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0,
      vel: new THREE.Vector3(), spring: true, sagDown: 0, phys: null, s: { moving: false } };
  }
  const sync = (o) => { o.minX = o.x - o.hx; o.maxX = o.x + o.hx; o.minY = o.y - o.hy; o.maxY = o.y + o.hy; o.minZ = o.z - o.hz; o.maxZ = o.z + o.hz; };
  function addSolid(o) { solids.push(o); if (W && W.addSolid) W.addSolid(o, step); else sync(o); return o; }

  // ---------------------------------------------------------------- springs
  function makeSpring(src) {
    const st = { ...(STYLES[src.style] || STYLES.plank) };
    if (src.k) st.k = src.k;
    if (src.down) st.down = src.down;
    const [sx, sy, sz] = src.s;
    const o = rec(src.p[0], src.p[1], src.p[2], sx / 2, sy / 2, sz / 2);
    const sp = { src, st, rec: o, d: 0, v: 0, ph: r() * TAU, load: 0, lx: 0, lz: 0, tx: 0, tz: 0, rest: src.p.slice(),
      sig: src.sig || null, sigT: 0, on: false, swing: src.hang ? { x: 0, z: 0, vx: 0, vz: 0, L: Math.max(1, src.hang[1] - (src.p[1] + sy / 2)) } : null };
    o.phys = sp;
    // the look: a rounded slab in the level's own material (+ trims per style)
    const pivot = new THREE.Group();
    const body = new THREE.Mesh(slabGeo(sx, sy, sz, mats ? mats.tile?.(src.m) || 2 : 2), mat(src.m || 'stone', src.tint));
    body.castShadow = true; body.receiveShadow = true;
    pivot.add(body);
    if (src.style === 'hover') {
      // two thruster glows underneath: brighter while loaded
      const gm = new THREE.MeshBasicMaterial({ color: new THREE.Color(src.tint || (theme === 'lab' ? '#3cffd0' : '#ff4fd8')), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      keep(gm);
      const rad = Math.min(sx, sz) * 0.32;
      const gg = keep(THREE.mergeGeometries([-1, 1].map((k) => new THREE.CircleGeometry(rad, 20).rotateX(Math.PI / 2)
        .translate(sx >= sz ? k * sx * 0.24 : 0, -sy / 2 - 0.02, sz > sx ? k * sz * 0.24 : 0))));
      pivot.add(new THREE.Mesh(gg, gm));
      sp.thrust = gm;
    }
    if (src.style === 'scale' || src.style === 'float') {
      // a ring that glows red → amber → green as the pan sinks toward its mark
      const rm = new THREE.MeshBasicMaterial({ color: '#ff5f6d', toneMapped: false });
      keep(rm);
      const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(Math.min(sx, sz) * 0.34, 0.05, 6, 32)), rm);
      ring.rotation.x = Math.PI / 2; ring.position.y = sy / 2 + 0.02;
      pivot.add(ring);
      sp.ringMat = rm;
      // the gauge post beside the pan: a fixed scale with a marker that slides down with the pan
      const gx = src.p[0] + sx / 2 + 0.35; const gz = src.p[2];
      const post = new THREE.Mesh(keep(new THREE.BoxGeometry(0.12, 2.4, 0.12)), mat('metal'));
      post.position.set(gx, src.p[1] + sy / 2 - 0.2, gz);
      group.add(post);
      const mark = new THREE.Mesh(keep(new THREE.BoxGeometry(0.34, 0.05, 0.2)), glow('#5eead4', 2.2));
      mark.position.set(gx, src.p[1] + sy / 2 - (src.sig ? src.sig.at : 0.4), gz);
      group.add(mark);
      const ptr = new THREE.Mesh(keep(new THREE.BoxGeometry(0.26, 0.06, 0.16)), glow('#ffd166', 2.4));
      ptr.position.set(gx, src.p[1] + sy / 2, gz);
      group.add(ptr);
      sp.ptr = ptr;
    }
    if (src.legs) {
      // a weighing machine: four guide posts from the floor past the pan, which slides down them
      const lg = keep(new THREE.CylinderGeometry(0.06, 0.07, 1, 6));
      const floorY = src.p[1] - sy / 2 - (STYLES.scale.down + 0.05);
      for (const [ax, az] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const post = new THREE.Mesh(lg, mat('metal'));
        const hgt = src.p[1] + sy / 2 + 0.25 - floorY;
        post.scale.y = hgt;
        post.position.set(src.p[0] + ax * (sx / 2 + 0.1), floorY + hgt / 2, src.p[2] + az * (sz / 2 + 0.1));
        post.castShadow = true;
        group.add(post);
      }
    }
    if (src.hang) {
      // ropes from the anchor above to the four corners
      sp.ropes = [];
      for (const [ax, az] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) sp.ropes.push({ ax: src.hang[0] + ax * sx * 0.38, az: src.hang[2] + az * sz * 0.38, cx: ax * sx * 0.42, cz: az * sz * 0.42 });
      const beam = new THREE.Mesh(keep(new THREE.BoxGeometry(sx * 0.95, 0.18, 0.18)), mat('wood'));
      beam.position.set(src.hang[0], src.hang[1], src.hang[2]);
      group.add(beam);
    }
    group.add(pivot);
    sp.pivot = pivot;
    springs.push(sp);
    addSolid(o);
    return sp;
  }

  // ---------------------------------------------------------------- rope bridges
  const plankMat = mat('wood');
  const ropeMat = keep(new THREE.MeshStandardMaterial({ color: theme === 'neon' || theme === 'lab' ? '#7c6a8c' : '#b99566', roughness: 0.9 }));
  const ropeGeo = keep(new THREE.BoxGeometry(1, 1, 1));
  function makeBridge(src) {
    const a = new THREE.Vector3(...src.a); const b = new THREE.Vector3(...src.b);
    const alongX = Math.abs(b.x - a.x) >= Math.abs(b.z - a.z);
    const len = alongX ? Math.abs(b.x - a.x) : Math.abs(b.z - a.z);
    if (len < 2) return null;
    const n = Math.max(4, Math.min(16, Math.round(len / 0.9)));
    const pl = len / n;
    const w = src.w || 2.4; const th = src.th || 0.3;
    const dir = alongX ? Math.sign(b.x - a.x) : Math.sign(b.z - a.z);
    const br = { src, a, b, alongX, n, pl, w, th, dir, planks: [], sway: 0, sv: 0, restSag: src.sag ?? Math.min(0.16, len * 0.012), mesh: null, ropes: null };
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const rest = -br.restSag * Math.sin(Math.PI * u);
      const cx = alongX ? a.x + dir * (i + 0.5) * pl : a.x; const cz = alongX ? a.z : a.z + dir * (i + 0.5) * pl;
      const o = rec(cx, a.y + rest - th / 2, cz, alongX ? pl / 2 : w / 2, th / 2, alongX ? w / 2 : pl / 2);
      const p = { rec: o, d: 0, v: 0, load: 0, rest, u, base: [cx, a.y - th / 2, cz] };
      o.phys = { bridge: br, plank: p };
      br.planks.push(p);
      addSolid(o);
    }
    // planks (with visible gaps) and the ropes: two hand ropes, hangers, end posts
    const pg = keep(new THREE.BoxGeometry(1, 1, 1));
    br.mesh = new THREE.InstancedMesh(pg, plankMat, n);
    br.mesh.castShadow = true; br.mesh.receiveShadow = true;
    br.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    br.mesh.frustumCulled = false;
    br.jit = Array.from({ length: n }, () => (r() - 0.5) * 0.06);
    group.add(br.mesh);
    const segs = 2 * n + 2 * (n + 1) + 4;
    br.ropes = new THREE.InstancedMesh(ropeGeo, ropeMat, segs);
    br.ropes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    br.ropes.frustumCulled = false;
    group.add(br.ropes);
    bridges.push(br);
    return br;
  }

  // ---------------------------------------------------------------- counterweight lifts
  // { a: [x, y, z] pan A top centre (the heavy side), b: [x, y, z] pan B top centre, size: [w, d], drop: how far A
  //   sinks, rise: how far B climbs, pre: counterweight (mass units B is heavier by), sig?: id when B is up }
  function makeLift(src) {
    const [w, d] = src.size || [2.4, 2.4];
    const th = 0.3;
    const A = rec(src.a[0], src.a[1] - th / 2, src.a[2], w / 2, th / 2, d / 2);
    const B = rec(src.b[0], src.b[1] - th / 2, src.b[2], w / 2, th / 2, d / 2);
    const lf = { src, A, B, s: 0, sv: 0, drop: src.drop || 0.45, rise: src.rise || 2.8, pre: src.pre ?? 1.8, k: src.k || 6, c: src.c || 3.2, loadA: 0, loadB: 0, on: false };
    A.phys = { lift: lf, side: 'A' }; B.phys = { lift: lf, side: 'B' };
    const pm = mat(src.m || 'metal', src.tint);
    const g = slabGeo(w, th, d);
    lf.visA = new THREE.Mesh(g, pm); lf.visB = new THREE.Mesh(g, pm);
    for (const v of [lf.visA, lf.visB]) { v.castShadow = true; v.receiveShadow = true; group.add(v); }
    // the frame: a beam over both pans with a wheel at each end (looks only — nothing to bump into)
    const hiY = Math.max(src.a[1], src.b[1]) + lf.rise + 2.4;
    const mx = (src.a[0] + src.b[0]) / 2; const mz = (src.a[2] + src.b[2]) / 2;
    const span = Math.hypot(src.b[0] - src.a[0], src.b[2] - src.a[2]);
    const beam = new THREE.Mesh(keep(new THREE.BoxGeometry(span + 0.6, 0.22, 0.22)), mat('metal'));
    beam.position.set(mx, hiY, mz);
    beam.rotation.y = -Math.atan2(src.b[2] - src.a[2], src.b[0] - src.a[0]);
    group.add(beam);
    const wg = keep(new THREE.TorusGeometry(0.32, 0.07, 6, 16));
    for (const p of [src.a, src.b]) { const wh = new THREE.Mesh(wg, mat('metal')); wh.position.set(p[0], hiY - 0.1, p[2]); wh.rotation.y = beam.rotation.y; group.add(wh); }
    lf.hiY = hiY;
    lf.ropes = new THREE.InstancedMesh(ropeGeo, ropeMat, 8);
    lf.ropes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    lf.ropes.frustumCulled = false;
    group.add(lf.ropes);
    // a glow strip on pan B that lights up when it reaches the top
    lf.lamp = keep(new THREE.MeshBasicMaterial({ color: '#ff5f6d', toneMapped: false }));
    const strip = new THREE.Mesh(keep(new THREE.BoxGeometry(w * 0.8, 0.04, 0.12)), lf.lamp);
    strip.position.y = th / 2 + 0.01;
    lf.visB.add(strip);
    lifts.push(lf);
    addSolid(A); addSolid(B);
    return lf;
  }

  // ---------------------------------------------------------------- sail carts
  // { a: [x, y, z] start (floor top), b: end, when?: release signal, sig: id latched at the end, size? }
  function makeSail(src) {
    const a = new THREE.Vector3(...src.a); const b = new THREE.Vector3(...src.b);
    const L = a.distanceTo(b);
    const dir = b.clone().sub(a).normalize();
    const [w, h, d] = src.size || [1.2, 0.7, 1.2];
    const o = rec(a.x, a.y + h / 2, a.z, w / 2, h / 2, d / 2);
    const sl = { src, a, b, dir, L, u: 0, uv: 0, rec: o, h, free: !src.when, done: false };
    o.phys = { sail: sl };
    const root = new THREE.Group();
    const cart = new THREE.Mesh(slabGeo(w, h, d), mat('wood'));
    cart.castShadow = true;
    root.add(cart);
    const mast = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.05, 0.06, 2.2, 6)), mat('metal'));
    mast.position.y = h / 2 + 1.1;
    root.add(mast);
    // the sail: a cloth that bellies out with the wind (scaled per frame)
    const sg = keep(new THREE.PlaneGeometry(1.3, 1.5, 4, 4));
    const pos = sg.attributes.position;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); const y = pos.getY(i); pos.setZ(i, (1 - (x / 0.65) ** 2) * (1 - (y / 0.75) ** 2) * 0.35); }
    sg.computeVertexNormals();
    const sm = keep(new THREE.MeshStandardMaterial({ color: theme === 'ice' ? '#e8f4ff' : '#f2e6cf', roughness: 0.85, side: THREE.DoubleSide }));
    const sail = new THREE.Mesh(sg, sm);
    sail.position.y = h / 2 + 1.2;
    root.add(sail);
    sl.sail = sail; sl.root = root;
    // rails on the floor
    const rg = keep(new THREE.BoxGeometry(0.08, 0.06, L + 1));
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(rg, mat('metal'));
      const px = -dir.z * s * w * 0.35; const pz = dir.x * s * w * 0.35;
      rail.position.set((a.x + b.x) / 2 + px, a.y + 0.03, (a.z + b.z) / 2 + pz);
      rail.rotation.y = Math.atan2(dir.x, dir.z);
      group.add(rail);
    }
    // the stop at the far end lights up when the cart arrives
    sl.lamp = keep(new THREE.MeshBasicMaterial({ color: '#ff5f6d', toneMapped: false }));
    const stop = new THREE.Mesh(keep(new THREE.BoxGeometry(w + 0.3, 0.5, 0.2)), sl.lamp);
    stop.position.set(b.x + dir.x * (d / 2 + 0.25), a.y + 0.25, b.z + dir.z * (d / 2 + 0.25));
    stop.rotation.y = Math.atan2(dir.x, dir.z);
    group.add(stop);
    group.add(root);
    sails.push(sl);
    addSolid(o);
    return sl;
  }

  // ---------------------------------------------------------------- the level's movers sag too
  if (W && W.debug && Array.isArray(W.debug.movers)) {
    for (const m of W.debug.movers) {
      const st = { ...STYLES.mover };
      const area = m.hx * m.hz * 4;
      if (area > 20) { st.M = 12; st.k = 520; st.c = 34; st.down = 0.16; }   // a drawbridge: heavy and stiff
      const mv = { m, st, d: 0, v: 0, load: 0, lx: 0, lz: 0, tx: 0, tz: 0 };
      m.phys = mv;
      mov.push(mv);
    }
  }
  for (const s of Array.isArray(def.springs) ? def.springs : []) { try { makeSpring(s); } catch (err) { if (debug) console.warn('physprops spring', err); } }
  for (const s of Array.isArray(def.bridges) ? def.bridges : []) { try { makeBridge(s); } catch (err) { if (debug) console.warn('physprops bridge', err); } }
  for (const s of Array.isArray(def.lifts) ? def.lifts : []) { try { makeLift(s); } catch (err) { if (debug) console.warn('physprops lift', err); } }
  for (const s of Array.isArray(def.sails) ? def.sails : []) { try { makeSail(s); } catch (err) { if (debug) console.warn('physprops sail', err); } }
  if (W && W.addSolid && mov.length && !solids.length) W.addSolid(null, step);   // movers only: still register the step

  // ---------------------------------------------------------------- physics step (inside W.update)
  const prevG = new Map(); const vyLast = new Map();
  const wind = { x: 0, z: 0, speed: 0 };
  function heroLoad(h, g) {
    // who stands on what, and the landing kick when they just arrived
    const m = MASS[h.id] || 1;
    const landed = prevG.get(h.id) !== g;
    const vy = landed ? Math.min(0, vyLast.get(h.id) || 0) : 0;
    return { m, kick: landed ? m * -vy * LAND_K : 0 };
  }
  function creak(o, k) {
    if (!sfx || k < 0.25) return;
    try { sfx.tone(95 + Math.random() * 40, 0.16, 'triangle', 0.012 + k * 0.02, 70); } catch { /* ignore */ }
  }
  function stepSpring1(sp, dt, rest) {
    const st = sp.st;
    const mt = st.M + sp.load;
    const target = st.bob ? Math.sin(clock * st.rate + sp.ph) * st.bob : 0;
    const a = (-st.k * (sp.d - target) - st.c * sp.v - sp.load * G) / mt;
    sp.v += a * dt;
    sp.d += sp.v * dt;
    if (sp.d < -st.down) { sp.d = -st.down; if (sp.v < 0) sp.v *= -0.25; }
    if (sp.d > st.up) { sp.d = st.up; if (sp.v > 0) sp.v *= -0.25; }
    return rest;
  }
  function step(dt) {
    if (!(dt > 0)) return;
    if (dt > 0.1) dt = 0.1;
    clock += dt;
    // loads: heroes and crates on our solids
    for (const sp of springs) { sp.load = 0; sp.lx = 0; sp.lz = 0; }
    for (const mv of mov) { mv.load = 0; mv.lx = 0; mv.lz = 0; }
    for (const br of bridges) for (const p of br.planks) p.load = 0;
    for (const lf of lifts) { lf.loadA = 0; lf.loadB = 0; }
    for (const h of heroes) {
      const b = h.body;
      const g = h.alive && b.grounded ? b.ground : null;
      const ph = g && g.phys;
      if (ph) {
        const { m, kick } = heroLoad(h, g);
        const k = kick / Math.max(1, (ph.st ? ph.st.M : 3) + m);
        if (ph.st) {             // a spring or a mover
          ph.load += m;
          ph.lx += (b.pos.x - g.x) * m; ph.lz += (b.pos.z - g.z) * m;
          if (kick) { ph.v -= k; if (ph.st.creak && h.active) creak(g, k); }
          // a hanging platform swings with the rider's sideways momentum
          if (kick && ph.swing) { ph.swing.vx += b.vel.x * m * 0.08 / (ph.st.M + m); ph.swing.vz += b.vel.z * m * 0.08 / (ph.st.M + m); }
        } else if (ph.bridge) {
          // the weight is shared by every plank under the feet (by overlap), so a wide hero does not rock
          // between two planks
          const br = ph.bridge;
          const along = (br.alongX ? b.pos.x - br.a.x : b.pos.z - br.a.z) * br.dir;
          const rr = Math.max(0.2, b.radius);
          const i0 = Math.max(0, Math.floor((along - rr) / br.pl)); const i1 = Math.min(br.n - 1, Math.floor((along + rr) / br.pl));
          for (let i = i0; i <= i1; i++) {
            const lo = Math.max(along - rr, i * br.pl); const hi = Math.min(along + rr, (i + 1) * br.pl);
            const share = Math.max(0, hi - lo) / (2 * rr);
            br.planks[i].load += m * share;
            if (kick) br.planks[i].v -= (kick * share) / (0.6 + m) * 0.6;
          }
          if (kick && h.active) creak(g, kick * 0.15);
          // walking across sideways rocks it
          const lat = ph.bridge.alongX ? b.vel.z : b.vel.x;
          ph.bridge.sv += lat * m * 0.004 + (kick ? (r() - 0.5) * kick * 0.01 : 0);
        } else if (ph.lift) {
          if (ph.side === 'A') ph.lift.loadA += m; else ph.lift.loadB += m;
          if (kick) ph.lift.sv += (ph.side === 'A' ? 1 : -1) * kick * 0.02;
        }
      }
      prevG.set(h.id, g);
      vyLast.set(h.id, b.vel.y);
    }
    const crates = W && W.debug && W.debug.crates;
    if (crates) for (const c of crates) {
      const ph = c.ground && c.ground.phys;
      if (!ph || !c.solid) continue;
      if (ph.st) { ph.load += CRATE_MASS; ph.lx += (c.x - c.ground.x) * CRATE_MASS; ph.lz += (c.z - c.ground.z) * CRATE_MASS; } else if (ph.bridge) ph.plank.load += CRATE_MASS; else if (ph.lift) { if (ph.side === 'A') ph.lift.loadA += CRATE_MASS; else ph.lift.loadB += CRATE_MASS; }
    }
    const n = Math.max(1, Math.min(8, Math.ceil(dt / SUB)));
    const h = dt / n;
    // springs
    for (const sp of springs) {
      for (let k = 0; k < n; k++) stepSpring1(sp, h);
      const o = sp.rec;
      let sx = 0; let sz = 0;
      if (sp.swing) {
        // a pendulum: gravity pulls it back, the wind and riders push it
        const s = sp.swing; const w2 = HERO_G / s.L;
        const ax = -w2 * s.x - 1.2 * s.vx + wind.x * 0.05; const az = -w2 * s.z - 1.2 * s.vz + wind.z * 0.05;
        s.vx += ax * dt; s.vz += az * dt; s.x = clamp(s.x + s.vx * dt, -0.5, 0.5); s.z = clamp(s.z + s.vz * dt, -0.5, 0.5);
        sx = s.x; sz = s.z;
      }
      o.x = sp.rest[0] + sx; o.y = sp.rest[1] + sp.d; o.z = sp.rest[2] + sz;
      o.sagDown = Math.max(0, -sp.d);
      sync(o);
      if (sp.sig) {
        const deep = -sp.d >= sp.sig.at;
        sp.sigT = deep ? sp.sigT + dt : 0;
        const on = sp.on ? -sp.d > sp.sig.at * 0.7 : sp.sigT >= (sp.sig.hold ?? 0.35);
        if (on !== sp.on) { sp.on = on; try { W.setSignal(sp.sig.id, on); } catch { /* ignore */ } }
      }
    }
    // movers: a sag on top of their path (world.js takes it off again before the next path step)
    for (const mv of mov) {
      for (let k = 0; k < n; k++) stepSpring1(mv, h);
      const m = mv.m;
      m.y += mv.d; m.sagY = mv.d; m.sagDown = Math.max(0, -mv.d);
      if (W.syncBox) W.syncBox(m); else sync(m);
    }
    // bridges: a chain of planks tied to each other and to the ends, plus one sideways sway mode
    for (const br of bridges) {
      const P = br.planks; const N = P.length;
      const k1 = 220; const k0 = 8; const c = 3; const pm = 0.6;
      for (let k = 0; k < n; k++) {
        for (let i = 0; i < N; i++) {
          const l = i > 0 ? P[i - 1].d : 0; const rr = i < N - 1 ? P[i + 1].d : 0;
          const p = P[i];
          const a = (k1 * (l - 2 * p.d + rr) - k0 * p.d - c * p.v - p.load * G) / (pm + p.load);
          p.v += a * h;
        }
        for (let i = 0; i < N; i++) { const p = P[i]; p.d += p.v * h; if (p.d < -0.5) { p.d = -0.5; if (p.v < 0) p.v = 0; } if (p.d > 0.15) { p.d = 0.15; if (p.v > 0) p.v = 0; } }
      }
      // sway: the crosswind and the riders rock it
      const wl = br.alongX ? wind.z : wind.x;
      const gust = Math.sin(clock * 1.7 + br.a.x) * 0.5 + Math.sin(clock * 0.63) * 0.5;
      br.sv += (-14 * br.sway - 1.1 * br.sv + wl * 0.06 * (0.7 + 0.6 * gust)) * dt;
      br.sway = clamp(br.sway + br.sv * dt, -0.14, 0.14);
      for (const p of P) {
        const o = p.rec;
        const lat = br.sway * Math.sin(Math.PI * p.u);
        o.x = p.base[0] + (br.alongX ? 0 : lat); o.z = p.base[2] + (br.alongX ? lat : 0);
        o.y = p.base[1] + p.rest + p.d;
        o.sagDown = Math.max(0, -(p.d + p.rest));
        sync(o);
      }
    }
    // lifts: the heavier pan wins (B carries a counterweight `pre`)
    for (const lf of lifts) {
      const I = 4 + lf.loadA + lf.loadB;
      for (let k = 0; k < n; k++) {
        const F = (lf.loadA - lf.loadB - lf.pre) * G - lf.k * lf.s - lf.c * lf.sv;
        lf.sv += (F / I) * h;
        lf.s += lf.sv * h;
        if (lf.s < 0) { lf.s = 0; if (lf.sv < 0) lf.sv = 0; }
        if (lf.s > lf.drop) { lf.s = lf.drop; if (lf.sv > 0) lf.sv = 0; }
      }
      const up = lf.s * (lf.rise / lf.drop);
      lf.A.y = lf.src.a[1] - lf.A.hy - lf.s; lf.B.y = lf.src.b[1] - lf.B.hy + up;
      lf.B.sagDown = 0; lf.A.sagDown = 0;
      sync(lf.A); sync(lf.B);
      const top1 = lf.s >= lf.drop * 0.97;
      if (top1 !== lf.on) {
        lf.on = top1;
        lf.lamp.color.set(top1 ? '#3ddc97' : '#ff5f6d');
        if (lf.src.sig) { try { W.setSignal(lf.src.sig, top1); } catch { /* ignore */ } }
      }
    }
    // sails: the wind along the rail pushes the cart; heroes in the way stop it
    for (const sl of sails) {
      const o = sl.rec;
      if (!sl.free && sl.src.when && W.signal && W.signal(sl.src.when)) sl.free = true;
      if (sl.free && !sl.done) {
        const wa = wind.x * sl.dir.x + wind.z * sl.dir.z;
        let a = 0.9 * (wa - sl.uv) - Math.sign(sl.uv || wa) * 0.35;
        if (Math.abs(wa) < 0.4 && Math.abs(sl.uv) < 0.05) a = 0;
        sl.uv = clamp(sl.uv + a * dt, -3.5, 3.5);
        let nu = clamp(sl.u + sl.uv * dt, 0, sl.L);
        // blocked by a hero standing in front of it
        const nx = sl.a.x + sl.dir.x * nu; const nz = sl.a.z + sl.dir.z * nu;
        for (const hh of heroes) {
          if (!hh.alive) continue;
          const b = hh.body;
          if (b.ground === o) continue;
          if (b.pos.y > o.maxY - 0.05 || b.pos.y + b.height < o.minY) continue;
          if (Math.abs(b.pos.x - nx) < o.hx + b.radius && Math.abs(b.pos.z - nz) < o.hz + b.radius) { nu = sl.u; sl.uv = 0; break; }
        }
        sl.u = nu;
        if (sl.u <= 0 || sl.u >= sl.L) sl.uv = 0;
        if (sl.u >= sl.L - 0.05) {
          sl.done = true;
          sl.lamp.color.set('#3ddc97');
          if (sl.src.sig) { try { W.latch(sl.src.sig); } catch { /* ignore */ } }
          try { sfx?.tone(520, 0.1, 'triangle', 0.04); sfx?.tone(780, 0.14, 'triangle', 0.04, 0, 0.1); } catch { /* ignore */ }
        }
      }
      o.x = sl.a.x + sl.dir.x * sl.u; o.z = sl.a.z + sl.dir.z * sl.u;
      sync(o);
    }
  }

  // ---------------------------------------------------------------- visuals (every frame, from the game)
  const M4 = new THREE.Matrix4(); const Q = new THREE.Quaternion(); const E = new THREE.Euler(); const P = new THREE.Vector3(); const S = new THREE.Vector3();
  const V1 = new THREE.Vector3(); const V2 = new THREE.Vector3();
  function segment(im, i, a, b, thick) {
    // a thin box from a to b
    V1.subVectors(b, a);
    const l = V1.length() || 1e-4;
    P.addVectors(a, b).multiplyScalar(0.5);
    Q.setFromUnitVectors(V2.set(0, 1, 0), V1.multiplyScalar(1 / l));
    S.set(thick, l, thick);
    M4.compose(P, Q, S);
    im.setMatrixAt(i, M4);
  }
  function tiltOf(o, hx, hz, max) {
    // tilt toward the load's centre, pivoting about it so the deck under the rider stays where the collider is
    if (o.load <= 0) { o.tx *= 0.9; o.tz *= 0.9; return; }
    const lx = clamp(o.lx / o.load / Math.max(0.3, hx), -1, 1); const lz = clamp(o.lz / o.load / Math.max(0.3, hz), -1, 1);
    const k = Math.min(1, o.load / 3);
    o.tx += (lz * max * k - o.tx) * 0.15; o.tz += (-lx * max * k - o.tz) * 0.15;
  }
  const A0 = new THREE.Vector3(); const B0 = new THREE.Vector3(); const A1 = new THREE.Vector3();
  function paint(dt) {
    for (const sp of springs) {
      const o = sp.rec;
      tiltOf(sp, o.hx, o.hz, sp.st.tilt);
      const pv = sp.pivot;
      // position = centre + L − R·L, with L the load point (local)
      E.set(sp.tx, 0, sp.tz); Q.setFromEuler(E);
      const lx = sp.load > 0 ? clamp(sp.lx / sp.load, -o.hx, o.hx) : 0; const lz = sp.load > 0 ? clamp(sp.lz / sp.load, -o.hz, o.hz) : 0;
      V1.set(lx, o.hy, lz); V2.copy(V1).applyQuaternion(Q);
      pv.position.set(o.x + V1.x - V2.x, o.y + V1.y - V2.y, o.z + V1.z - V2.z);
      pv.quaternion.copy(Q);
      if (sp.thrust) sp.thrust.opacity = 0.45 + Math.min(0.5, sp.load * 0.18) + Math.sin(clock * 9 + sp.ph) * 0.05;
      if (sp.ringMat && sp.sig) {
        const k = clamp(-sp.d / sp.sig.at, 0, 1);
        sp.ringMat.color.setRGB(1 - 0.75 * k, 0.37 + 0.5 * k, 0.43 - 0.1 * k).multiplyScalar(sp.on ? 2.4 : 1.6);
      }
      if (sp.ptr) sp.ptr.position.y = o.maxY;
    }
    for (const mv of mov) {
      const m = mv.m;
      tiltOf(mv, m.hx, m.hz, mv.st.tilt);
      const root = m.prop && m.prop.root;
      if (root) { root.rotation.x = mv.tx; root.rotation.z = mv.tz; }
    }
    for (const br of bridges) {
      const P0 = br.planks; const N = P0.length;
      for (let i = 0; i < N; i++) {
        const p = P0[i]; const o = p.rec;
        const dl = i > 0 ? P0[i - 1].d + P0[i - 1].rest : 0; const dr = i < N - 1 ? P0[i + 1].d + P0[i + 1].rest : 0;
        const pitch = Math.atan2(dr - dl, 2 * br.pl) * br.dir;
        const roll = br.sway * Math.sin(Math.PI * p.u) * 1.4;
        if (br.alongX) E.set(roll, br.jit[i], pitch); else E.set(-pitch, br.jit[i], roll);
        Q.setFromEuler(E);
        P.set(o.x, o.y, o.z);
        S.set(br.alongX ? br.pl * 0.86 : br.w, br.th, br.alongX ? br.w : br.pl * 0.86);
        M4.compose(P, Q, S);
        br.mesh.setMatrixAt(i, M4);
      }
      br.mesh.instanceMatrix.needsUpdate = true;
      // hand ropes 0.85 m over the deck, hangers down to the plank edges, posts at both ends
      let k = 0;
      const side = (s, i) => {
        // the rope point over plank boundary i (0..N)
        const pl = P0[Math.min(N - 1, i)]; const pr = P0[Math.max(0, i - 1)];
        const y = (i === 0 || i === N ? br.a.y : (pl.rec.maxY + pr.rec.maxY) / 2) + 0.85 - (i === 0 || i === N ? 0 : 0.12 * Math.sin(Math.PI * i / N));
        const lat = br.sway * Math.sin(Math.PI * i / N);
        const t = i * br.pl * br.dir;
        return br.alongX ? A0.set(br.a.x + t, y, br.a.z + s * br.w * 0.5 + lat) : A0.set(br.a.x + s * br.w * 0.5 + lat, y, br.a.z + t);
      };
      for (const s of [-1, 1]) {
        for (let i = 0; i < N; i++) { const a = A1.copy(side(s, i)); const b = side(s, i + 1); segment(br.ropes, k++, a, b, 0.05); }
        for (let i = 0; i <= N; i++) {
          const a = A1.copy(side(s, i));
          B0.set(a.x, (P0[Math.min(N - 1, i)].rec.maxY + P0[Math.max(0, i - 1)].rec.maxY) / 2, a.z);
          if (i === 0 || i === N) B0.y = br.a.y - 0.5;
          segment(br.ropes, k++, a, B0, i === 0 || i === N ? 0.12 : 0.03);
        }
      }
      while (k < br.ropes.count) { M4.makeScale(0, 0, 0); br.ropes.setMatrixAt(k++, M4); }
      br.ropes.instanceMatrix.needsUpdate = true;
    }
    for (const lf of lifts) {
      lf.visA.position.set(lf.A.x, lf.A.y, lf.A.z);
      lf.visB.position.set(lf.B.x, lf.B.y, lf.B.z);
      let k = 0;
      for (const [o, src] of [[lf.A, lf.src.a], [lf.B, lf.src.b]]) {
        for (const s of [-1, 1]) {
          A0.set(src[0] + s * o.hx * 0.7, lf.hiY - 0.1, src[2]);
          B0.set(o.x + s * o.hx * 0.85, o.maxY, o.z);
          segment(lf.ropes, k++, A0, B0, 0.04);
        }
      }
      while (k < 8) { M4.makeScale(0, 0, 0); lf.ropes.setMatrixAt(k++, M4); }
      lf.ropes.instanceMatrix.needsUpdate = true;
    }
    for (const sp of springs) {
      if (!sp.ropes) continue;
      if (!sp.ropeMesh) { sp.ropeMesh = new THREE.InstancedMesh(ropeGeo, ropeMat, 4); sp.ropeMesh.frustumCulled = false; sp.ropeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(sp.ropeMesh); }
      sp.ropes.forEach((rp, i) => {
        A0.set(rp.ax, sp.src.hang[1], rp.az);
        V1.set(rp.cx, sp.rec.hy, rp.cz).applyQuaternion(sp.pivot.quaternion).add(sp.pivot.position);
        segment(sp.ropeMesh, i, A0, V1, 0.045);
      });
      sp.ropeMesh.instanceMatrix.needsUpdate = true;
    }
    for (const sl of sails) {
      const o = sl.rec;
      sl.root.position.set(o.x, o.y, o.z);
      const yaw = Math.atan2(sl.dir.x, sl.dir.z);
      sl.root.rotation.y = yaw;
      const wa = wind.x * sl.dir.x + wind.z * sl.dir.z;
      sl.sail.scale.set(1, 1, clamp(Math.abs(wa) / 3, 0.15, 1.4) * Math.sign(wa || 1) * -1);
    }
  }

  // ---------------------------------------------------------------- wind props
  const windProps = buildWindProps({ group, def, theme, quality, r, mat, keep, glow });

  const api = {
    group, springs, bridges, lifts, sails, movers: mov,
    // a jump from a sunk platform gets the sag back, so jump heights stay what the level was designed for
    jumpBoost(body, v) {
      const g = body && body.ground;
      const sd = g && g.sagDown;
      return sd > 0.005 ? Math.sqrt(v * v + 2 * HERO_G * sd) : v;
    },
    update(dt, t, w, camPos, team) {
      if (w) { wind.x = w.x || 0; wind.z = w.z || 0; wind.speed = w.speed || Math.hypot(wind.x, wind.z); }
      paint(dt);
      windProps.update(dt, t, wind, camPos, team || heroes);
    },
    setQuality(q) { windProps.setQuality(q); },
    state() {
      return {
        springs: springs.map((s) => ({ style: s.src.style, p: s.rest.map((v) => +v.toFixed(2)), d: +s.d.toFixed(3), load: +s.load.toFixed(2), on: s.on })),
        movers: mov.map((m) => ({ d: +m.d.toFixed(3), load: +m.load.toFixed(2) })),
        bridges: bridges.map((b) => ({ n: b.n, mid: +b.planks[b.planks.length >> 1].d.toFixed(3), min: +Math.min(...b.planks.map((p) => p.d)).toFixed(3), sway: +b.sway.toFixed(3) })),
        lifts: lifts.map((l) => ({ s: +l.s.toFixed(3), A: +l.loadA.toFixed(2), B: +l.loadB.toFixed(2), on: l.on, bTop: +l.B.maxY.toFixed(2) })),
        sails: sails.map((s) => ({ u: +s.u.toFixed(2), L: +s.L.toFixed(2), free: s.free, done: s.done })),
        wind: windProps.stats(),
      };
    },
    dispose() {
      for (const o of solids) { try { W.removeSolid?.(o); } catch { /* ignore */ } }
      for (const mv of mov) { const m = mv.m; if (m.sagY) { m.y -= m.sagY; m.sagY = 0; } m.sagDown = 0; m.phys = null; }
      windProps.dispose();
      scene.remove(group);
      group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
      for (const x of own) { try { x.dispose(); } catch { /* ignore */ } }
      own.length = 0;
    },
  };
  return api;
}

// ---------------------------------------------------------------- wind: lanterns, banners, grass, leaves
const LANTERN = {
  neon: { body: '#ff4fd8', light: '#ff7ae0', kind: 'holo' }, crystal: { body: '#56e0ff', light: '#9ff0ff', kind: 'crystal' },
  sky: { body: '#ffb347', light: '#ffd9a0', kind: 'paper' }, lava: { body: '#ff8a3d', light: '#ffb070', kind: 'brazier' },
  abyss: { body: '#2ee6c8', light: '#8ff7e4', kind: 'pod' }, lab: { body: '#3cffd0', light: '#b8fff0', kind: 'holo' },
  ice: { body: '#ffd166', light: '#fff0c0', kind: 'storm' }, falls: { body: '#ffc46b', light: '#ffe2a8', kind: 'paper' },
  metro: { body: '#ffb347', light: '#ffd9a0', kind: 'storm' }, dunes: { body: '#ffd166', light: '#fff0c0', kind: 'brazier' },
};
const BANNER = { neon: ['#ff2e88', '#22d3ee'], crystal: ['#8b5cf6', '#22d3ee'], sky: ['#f97316', '#fde68a'], lava: ['#7f1d1d', '#f59e0b'],
  abyss: ['#0f766e', '#a855f7'], lab: ['#e2e8f0', '#14b8a6'], ice: ['#1e3a8a', '#e0f2fe'], falls: ['#166534', '#fbbf24'],
  metro: ['#1f4a40', '#ffb347'], dunes: ['#b45309', '#fde68a'] };
const LEAVES = {
  neon: { cols: ['#f5f3ff', '#ff7ae0', '#67e8f9'], size: [0.16, 0.12], glow: 0.2, n: 40 },
  crystal: { cols: ['#93c5fd', '#c4b5fd'], size: [0.05, 0.05], glow: 1.4, n: 36 },
  sky: { cols: ['#fbcfe8', '#ffffff', '#fde68a', '#bbf7d0'], size: [0.1, 0.07], glow: 0, n: 52 },
  lava: { cols: ['#3f3f46', '#57534e', '#ff7a1a'], size: [0.07, 0.07], glow: 0.6, n: 44 },
  abyss: { cols: ['#5eead4', '#a78bfa'], size: [0.05, 0.05], glow: 1.4, n: 36 },
  lab: { cols: ['#a5f3fc', '#e0f2fe'], size: [0.05, 0.05], glow: 1.0, n: 20 },
  ice: { cols: ['#ffffff', '#e0f2fe'], size: [0.07, 0.07], glow: 0.15, n: 40 },
  falls: { cols: ['#84cc16', '#a3a33a', '#d6a23a', '#65a30d'], size: [0.13, 0.08], glow: 0, n: 56 },
  metro: { cols: ['#c9b48a', '#7f8f86', '#ffcf8a'], size: [0.09, 0.07], glow: 0.15, n: 30 },
  dunes: { cols: ['#f1d7a8', '#e2bd85', '#fff3d6'], size: [0.06, 0.05], glow: 0, n: 60 },
};
const QK = { high: 1, medium: 0.6, low: 0.3 };

function buildWindProps({ group, def, theme, quality, r, mat, keep, glow }) {
  const blocks = (def.blocks || []).filter((b) => !b.gen);
  const items = def.items || [];
  const avoid = items.filter((it) => KEEP_OUT.includes(it.type) && Array.isArray(it.p)).map((it) => it.p);
  const covered = (x, y, z) => blocks.some((b) => Math.abs(x - b.p[0]) < b.s[0] / 2 + 0.05 && Math.abs(z - b.p[2]) < b.s[2] / 2 + 0.05 && y > bot(b) && y < top(b));
  const nearItem = (x, y, z, d = 2.4) => avoid.some((p) => Math.abs(p[1] - y) < 2.5 && (p[0] - x) ** 2 + (p[2] - z) ** 2 < d * d);
  // rim slots on big floors, as decor.js does: just inside an edge, open sky above
  const slots = [];
  for (const b of blocks) {
    const m = String(b.m || '');
    if (m.startsWith('glow') || m === 'glass' || b.s[0] < 3.5 || b.s[2] < 3.5) continue;
    const t = top(b);
    const hx = b.s[0] / 2 - 0.45; const hz = b.s[2] / 2 - 0.45;
    const edges = [[-hx, -hz, hx, -hz, 0, -1], [hx, -hz, hx, hz, 1, 0], [hx, hz, -hx, hz, 0, 1], [-hx, hz, -hx, -hz, -1, 0]];
    for (const [ax, az, bx, bz, ox, oz] of edges) {
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.floor(len / 2.5));
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n;
        const x = b.p[0] + ax + (bx - ax) * u; const z = b.p[2] + az + (bz - az) * u;
        if (covered(x, t + 0.5, z) || covered(x, t + 2.8, z) || nearItem(x, t, z)) continue;
        slots.push({ x, y: t, z, ox, oz, m });
      }
    }
  }
  for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
  const spaced = (list, x, z, d) => list.every((o) => (o.x - x) ** 2 + (o.z - z) ** 2 > d * d);
  const lanterns = []; const banners = [];
  for (const s of slots) {
    if (lanterns.length < 14 && spaced(lanterns, s.x, s.z, 10) && spaced(banners, s.x, s.z, 4)) { lanterns.push({ ...s, ax: 0, az: 0, vx: 0, vz: 0, ph: r() * TAU }); continue; }
    if (banners.length < 8 && spaced(banners, s.x, s.z, 13) && spaced(lanterns, s.x, s.z, 4)) banners.push({ ...s, ph: r() * TAU });
  }
  const L = LANTERN[theme] || LANTERN.neon;
  const meshes = [];
  const M4 = new THREE.Matrix4(); const Q = new THREE.Quaternion(); const E = new THREE.Euler(); const P = new THREE.Vector3(); const S = new THREE.Vector3();
  // ---- lanterns: post + arm (static), chain + lamp (swinging) ----
  const POST_H = 2.7; const ARM = 0.7; const CHAIN = 0.55;
  let posts = null; let arms = null; let chains = null; let lamps = null; let cores = null;
  if (lanterns.length) {
    const pm = mat('metal');
    posts = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.05, 0.07, POST_H + 0.1, 6).translate(0, POST_H / 2, 0)), pm, lanterns.length + banners.length);
    arms = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(ARM, 0.06, 0.06).translate(ARM / 2, 0, 0)), pm, lanterns.length);
    chains = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.015, 0.015, CHAIN, 4).translate(0, -CHAIN / 2, 0)), pm, lanterns.length);
    const lg = L.kind === 'paper' ? new THREE.SphereGeometry(0.2, 10, 8).scale(1, 1.25, 1) : L.kind === 'crystal' || L.kind === 'pod' ? new THREE.OctahedronGeometry(0.2, 0).scale(1, 1.5, 1)
      : L.kind === 'brazier' ? new THREE.CylinderGeometry(0.2, 0.13, 0.3, 8) : new THREE.CylinderGeometry(0.14, 0.17, 0.36, 8);
    lg.translate(0, -CHAIN - 0.2, 0);
    lamps = new THREE.InstancedMesh(keep(lg), keep(new THREE.MeshStandardMaterial({ color: L.body, emissive: L.body, emissiveIntensity: L.kind === 'paper' ? 0.9 : 1.6, roughness: 0.5, metalness: L.kind === 'brazier' || L.kind === 'storm' ? 0.6 : 0.1 })), lanterns.length);
    cores = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.09, 8, 6).translate(0, -CHAIN - 0.2, 0)), glow(L.light, 2.6), lanterns.length);
    lanterns.forEach((l, i) => {
      // the arm points out over the edge
      l.yaw = Math.atan2(-l.oz, l.ox);
      M4.makeTranslation(l.x, l.y, l.z); posts.setMatrixAt(i, M4);
      Q.setFromEuler(E.set(0, l.yaw, 0)); M4.compose(P.set(l.x, l.y + POST_H, l.z), Q, S.set(1, 1, 1)); arms.setMatrixAt(i, M4);
      l.hx = l.x + l.ox * ARM; l.hy = l.y + POST_H; l.hz = l.z + l.oz * ARM;
    });
    for (const im of [posts, arms, chains, lamps, cores]) { im.castShadow = im === posts; meshes.push(im); group.add(im); }
    for (const im of [chains, lamps, cores]) im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  // ---- banners: cloth on a crossbar that billows with the wind (vertex shader) ----
  let cloth = null; let bars = null;
  const U = { uTime: { value: 0 }, uWind: { value: new THREE.Vector3() } };
  if (banners.length) {
    const cols = BANNER[theme] || BANNER.neon;
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128;
    const c = cv.getContext('2d');
    c.fillStyle = cols[0]; c.fillRect(0, 0, 64, 128);
    c.fillStyle = cols[1]; c.fillRect(0, 10, 64, 6); c.fillRect(0, 112, 64, 6);
    c.beginPath(); c.moveTo(32, 36); c.lineTo(48, 62); c.lineTo(32, 88); c.lineTo(16, 62); c.closePath(); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(0, 120, 64, 8);
    const tex = keep(new THREE.CanvasTexture(cv)); tex.colorSpace = THREE.SRGBColorSpace;
    const g = keep(new THREE.PlaneGeometry(0.9, 1.7, 4, 10).translate(0, -0.85, 0));
    const m = keep(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide, emissive: cols[0], emissiveIntensity: theme === 'neon' || theme === 'lab' ? 0.35 : 0.08 }));
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U.uTime; sh.uniforms.uWind = U.uWind;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec3 uWind;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float nrDown = clamp(-position.y / 1.7, 0.0, 1.0);
          vec3 nrW = transpose(mat3(instanceMatrix)) * uWind;
          float nrPh = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 1.3;
          float nrS = length(uWind);
          float nrFlap = sin(uTime * (3.0 + nrS * 0.8) + position.y * 3.5 + nrPh) * (0.04 + 0.03 * nrS) * nrDown;
          transformed.z += nrW.z * 0.16 * nrDown * nrDown + nrFlap;
          transformed.x += nrW.x * 0.12 * nrDown * nrDown + nrFlap * 0.4 * sin(position.x * 4.0 + uTime * 2.0);`);
    };
    m.customProgramCacheKey = () => 'nr-banner';
    cloth = new THREE.InstancedMesh(g, m, banners.length);
    bars = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1.1, 0.06, 0.06)), mat('metal'), banners.length);
    banners.forEach((b, i) => {
      const yaw = Math.atan2(b.ox, b.oz);       // facing out over the edge
      M4.makeTranslation(b.x, b.y, b.z); posts.setMatrixAt(lanterns.length + i, M4);
      Q.setFromEuler(E.set(0, yaw + Math.PI / 2, 0));
      M4.compose(P.set(b.x + b.ox * 0.5, b.y + POST_H - 0.15, b.z + b.oz * 0.5), Q, S.set(1, 1, 1)); bars.setMatrixAt(i, M4);
      Q.setFromEuler(E.set(0, yaw + Math.PI / 2, 0));
      M4.compose(P.set(b.x + b.ox * 0.5, b.y + POST_H - 0.18, b.z + b.oz * 0.5), Q, S.set(1, 1, 1)); cloth.setMatrixAt(i, M4);
    });
    if (!posts) {
      posts = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.05, 0.07, POST_H + 0.1, 6).translate(0, POST_H / 2, 0)), mat('metal'), banners.length);
      banners.forEach((b, i) => { M4.makeTranslation(b.x, b.y, b.z); posts.setMatrixAt(i, M4); });
      meshes.push(posts); group.add(posts);
    }
    for (const im of [cloth, bars]) { meshes.push(im); group.add(im); }
  }
  // ---- grass that bends with the wind and parts round the heroes ----
  const GU = { uTime: U.uTime, uWind: U.uWind, uHeroes: { value: [new THREE.Vector4(0, -999, 0, 0), new THREE.Vector4(0, -999, 0, 0), new THREE.Vector4(0, -999, 0, 0)] } };
  let grass = null;
  const lawns = blocks.filter((b) => (b.m === 'grass' || b.m === 'soil') && b.s[0] >= 1.5 && b.s[2] >= 1.5);
  if (lawns.length) {
    const spots = [];
    for (const b of lawns) {
      const area = b.s[0] * b.s[2];
      const n = Math.min(160, Math.round(area * 0.9));
      for (let k = 0; k < n && spots.length < 1100; k++) {
        const x = b.p[0] + (r() - 0.5) * (b.s[0] - 0.3); const z = b.p[2] + (r() - 0.5) * (b.s[2] - 0.3); const y = top(b);
        if (covered(x, y + 0.2, z) || nearItem(x, y, z, 1.3)) continue;
        spots.push([x, y, z, 0.6 + r() * 0.7, r() * TAU]);
      }
    }
    // shuffle so a lower quality keeps an even spread
    for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
    if (spots.length) {
      const blades = [];
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * TAU + r() * 0.6; const rad = 0.08 + r() * 0.07; const hgt = 0.35 + r() * 0.25; const w = 0.035;
        const bx = Math.cos(a) * rad; const bz = Math.sin(a) * rad; const tx = Math.cos(a) * (rad + 0.08); const tz = Math.sin(a) * (rad + 0.08);
        blades.push(bx - w * Math.sin(a), 0, bz + w * Math.cos(a), bx + w * Math.sin(a), 0, bz - w * Math.cos(a), tx, hgt, tz);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3));
      g.computeVertexNormals();
      const nrm = g.attributes.normal;
      for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);       // lit like the lawn under it
      const gm = keep(new THREE.MeshStandardMaterial({ color: theme === 'falls' ? '#78b84e' : theme === 'sky' ? '#6fcf55' : theme === 'abyss' ? '#3fbfa6' : '#7cc35a', roughness: 0.9, side: THREE.DoubleSide }));
      gm.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, GU);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec3 uWind;\nuniform vec4 uHeroes[3];\nvarying float vNrH;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            float nrH = clamp(position.y / 0.6, 0.0, 1.0);
            vNrH = nrH;
            vec3 nrP = instanceMatrix[3].xyz;
            float nrG = 0.65 + 0.35 * sin(uTime * 1.9 + nrP.x * 0.35 + nrP.z * 0.28) * sin(uTime * 0.73 + nrP.z * 0.11);
            vec3 nrW = transpose(mat3(instanceMatrix)) * uWind;
            vec2 nrB = nrW.xz * 0.055 * nrG;
            for (int i = 0; i < 3; i++) {
              vec3 d = nrP - uHeroes[i].xyz;
              float dd = length(d.xz);
              float k = (1.0 - smoothstep(0.2, 1.0, dd)) * step(abs(d.y), 1.2) * uHeroes[i].w;
              vec3 dl = transpose(mat3(instanceMatrix)) * vec3(d.x, 0.0, d.z);
              nrB += normalize(dl.xz + 1e-4) * k * 0.45;
            }
            transformed.xz += nrB * nrH * nrH;
            transformed.y -= length(nrB) * 0.35 * nrH * nrH;`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vNrH;')
          .replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.rgb *= 0.62 + 0.58 * vNrH;');
      };
      gm.customProgramCacheKey = () => 'nr-grass';
      grass = new THREE.InstancedMesh(keep(g), gm, spots.length);
      spots.forEach(([x, y, z, s, a], i) => { Q.setFromEuler(E.set(0, a, 0)); M4.compose(P.set(x, y, z), Q, S.set(s, s, s)); grass.setMatrixAt(i, M4); });
      grass.receiveShadow = true;
      grass.userData.full = spots.length;
      meshes.push(grass); group.add(grass);
    }
  }
  // ---- flying leaves / petals / scraps / ash ----
  const LS = LEAVES[theme] || LEAVES.neon;
  const NL = Math.round(LS.n * (QK[quality] ?? 1));
  const leaves = [];
  let leafMesh = null;
  if (NL > 0) {
    const g = keep(new THREE.PlaneGeometry(LS.size[0], LS.size[1]));
    const m = keep(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: LS.glow * 0.5 }));
    leafMesh = new THREE.InstancedMesh(g, m, LS.n);
    leafMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    leafMesh.frustumCulled = false;
    leafMesh.count = NL;
    const col = new THREE.Color();
    for (let i = 0; i < LS.n; i++) {
      leaves.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, rx: r() * TAU, ry: r() * TAU, sx: (r() - 0.5) * 6, sy: (r() - 0.5) * 6, ph: r() * TAU, life: 0 });
      col.set(LS.cols[i % LS.cols.length]);
      if (LS.glow) col.multiplyScalar(1 + LS.glow);
      leafMesh.setColorAt(i, col);
    }
    meshes.push(leafMesh); group.add(leafMesh);
  }
  let leafCount = NL;
  function respawn(l, cx, cy, cz, w) {
    // upwind of the camera's focus, in a loose box
    const ws = Math.max(0.5, Math.hypot(w.x, w.z));
    const ux = w.x / ws; const uz = w.z / ws;
    const a = r() * TAU; const d = 4 + r() * 14;
    l.x = cx + Math.cos(a) * d - ux * 6; l.z = cz + Math.sin(a) * d - uz * 6; l.y = cy + 1 + r() * 6;
    l.vx = w.x * 0.5; l.vz = w.z * 0.5; l.vy = 0; l.life = 6 + r() * 6;
  }
  let lanternT = 0;
  const heroV = GU.uHeroes.value;
  return {
    update(dt, t, w, camPos, team) {
      U.uTime.value = t;
      U.uWind.value.set(w.x, 0, w.z);
      if (team) for (let i = 0; i < 3; i++) {
        const hh = team[i];
        if (hh && hh.alive) heroV[i].set(hh.body.pos.x, hh.body.pos.y, hh.body.pos.z, hh.id === 'brick' ? 1.3 : hh.id === 'pix' ? 0.8 : 1);
        else heroV[i].set(0, -999, 0, 0);
      }
      const cx = camPos ? camPos.x : 0; const cy = camPos ? camPos.y : 0; const cz = camPos ? camPos.z : 0;
      // lanterns: pendulums pushed by the wind (and by heroes brushing past), only near the camera
      if (lamps) {
        lanternT += dt;
        let any = false;
        for (let i = 0; i < lanterns.length; i++) {
          const l = lanterns[i];
          if ((l.hx - cx) ** 2 + (l.hz - cz) ** 2 > NEAR * NEAR) continue;
          any = true;
          const gust = 0.7 + 0.3 * Math.sin(t * 1.3 + l.ph) + 0.25 * Math.sin(t * 3.7 + l.ph * 2);
          const w2 = HERO_G / (CHAIN + 0.2);
          let fx = w.x * 0.9 * gust; let fz = w.z * 0.9 * gust;
          if (team) for (const hh of team) {
            if (!hh.alive) continue;
            const b = hh.body;
            const dx = l.hx - b.pos.x; const dz = l.hz - b.pos.z;
            if (dx * dx + dz * dz < 0.7 && b.pos.y + b.height > l.hy - CHAIN - 0.5 && b.pos.y < l.hy) { fx += b.vel.x * 6; fz += b.vel.z * 6; }
          }
          l.vx += (-w2 * l.ax - 1.6 * l.vx + fx * 0.5) * dt; l.vz += (-w2 * l.az - 1.6 * l.vz + fz * 0.5) * dt;
          l.ax = clamp(l.ax + l.vx * dt, -0.9, 0.9); l.az = clamp(l.az + l.vz * dt, -0.9, 0.9);
          // swing: about x for a z push and about z for an x push
          Q.setFromEuler(E.set(l.az, 0, -l.ax));
          M4.compose(P.set(l.hx, l.hy, l.hz), Q, S.set(1, 1, 1));
          chains.setMatrixAt(i, M4); lamps.setMatrixAt(i, M4); cores.setMatrixAt(i, M4);
        }
        if (any) { chains.instanceMatrix.needsUpdate = true; lamps.instanceMatrix.needsUpdate = true; cores.instanceMatrix.needsUpdate = true; }
      }
      // leaves
      if (leafMesh && leafCount > 0) {
        const fy = team && team.find((hh) => hh.active) ? team.find((hh) => hh.active).body.pos.y : cy - 3;
        for (let i = 0; i < leafCount; i++) {
          const l = leaves[i];
          l.life -= dt;
          if (l.life <= 0 || l.y < fy - 5 || (l.x - cx) ** 2 + (l.z - cz) ** 2 > 30 * 30) { respawn(l, cx, fy, cz, w); }
          const gust = 0.75 + 0.45 * Math.sin(t * 0.9 + l.ph) * Math.sin(t * 2.3 + l.ph * 1.7);
          l.vx += (w.x * gust - l.vx) * 1.4 * dt + Math.sin(t * 3 + l.ph) * 0.6 * dt;
          l.vz += (w.z * gust - l.vz) * 1.4 * dt + Math.cos(t * 2.6 + l.ph) * 0.6 * dt;
          l.vy += (-0.55 - l.vy) * 1.8 * dt + Math.sin(t * 4.1 + l.ph) * 1.2 * dt;
          l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt;
          l.rx += l.sx * dt; l.ry += l.sy * dt;
          // fade out at the end of its life and close to the lens (never a big flake across the screen)
          const dc = Math.sqrt((l.x - cx) ** 2 + (l.y - cy) ** 2 + (l.z - cz) ** 2);
          const fade = Math.min(1, l.life * 0.8) * clamp((dc - 0.6) / 0.4, 0, 1);
          Q.setFromEuler(E.set(l.rx, l.ry, 0));
          M4.compose(P.set(l.x, l.y, l.z), Q, S.setScalar(Math.max(1e-3, fade)));
          leafMesh.setMatrixAt(i, M4);
        }
        leafMesh.instanceMatrix.needsUpdate = true;
      }
    },
    setQuality(q) {
      const k = QK[q] ?? 1;
      if (leafMesh) { leafCount = Math.round(LS.n * k); leafMesh.count = leafCount; }
      if (grass) grass.count = Math.max(1, Math.round(grass.userData.full * (q === 'low' ? 0.35 : q === 'medium' ? 0.65 : 1)));
    },
    stats: () => ({ lanterns: lanterns.length, banners: banners.length, grass: grass ? grass.count : 0, leaves: leafCount }),
    dispose() { for (const m of meshes) { m.removeFromParent(); m.dispose?.(); } },
  };
}
