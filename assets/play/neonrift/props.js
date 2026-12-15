// VERAQIS Play — NEON RIFT: modelled props that dress a level (props.js).
// Each biome has a library of props modelled in Blender (_dev/environment/props_<biome>.py: AC units, vents, water
// tanks, masts, dishes, neon signs, crystal clusters, mine carts, consoles, frozen barrels, fences, a water wheel …),
// baked to one texture atlas (colour, ORM with baked AO, normal, emission) and exported as one quantized .glb
// (env/props/<biome>.glb + <biome>.json with each prop's attachment, bounds and tags).
// Placement is rule-based and deterministic per level:
//   · rim props stand along the edges of big floors (backs to the drop), never on narrow walkways,
//   · big props (tanks, huts, billboards, masts) take the corners of the largest floors,
//   · wall props (blade signs, pipes, split ACs) hang on the exposed faces of tall blocks, well below the top,
//   · hanging props (stalactites) under ceilings and overhangs, ground props on low, unreachable floors.
// Every candidate is checked against the level: inside its floor, clear of other blocks, buildings (def.solids),
// items, spawn, checkpoints, the portal, enemy patrol paths, laser lines and mover paths, and of each other.
// Props are decoration only — no collision, so a route, a jump or a foothold never changes.
// All placed props are merged into a few chunk meshes (one draw call each, culled per chunk) with one material;
// soft contact shadows under floor props are one more mesh. The share of props drawn follows the quality tier.
import * as THREE from '../vendor/three.min.js';
import { loadImage, MIST_FS } from './materials.js';

const BASE = new URL('./env/props/', import.meta.url).href;
const BIOME_OF = { neon: 'city', crystal: 'caves', abyss: 'caves', lab: 'lab', ice: 'ice', falls: 'highlands', sky: 'highlands', lava: 'lava' };
const SHARE = { high: 1, medium: 0.75, low: 0.45 };
const KEEP_OUT = { portal: 4.5, checkpoint: 3, plate: 2.5, switch: 2.5, node: 2.5, crate: 2.6, door: 3, gate: 3, bounce: 3, sign: 2, cracked: 2.6, shard: 1.4, tip: 0 };
const CHUNK = 32;

function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }
const lib = new Map();
function loadLib(biome, small) {
  const key = biome + (small ? '@512' : '');
  if (!lib.has(key)) {
    const dir = small ? BASE + '512/' : BASE;
    const p = Promise.all([
      fetch(BASE + biome + '.json').then((r) => (r.ok ? r.json() : null)),
      fetch(BASE + biome + '.glb').then((r) => (r.ok ? r.arrayBuffer() : null)),
    ]).then(([meta, buf]) => {
      if (!meta || !buf) return null;
      return new Promise((res, rej) => new THREE.GLTFLoader().parse(buf, '', (g) => res({ meta, gltf: g }), rej)).then((L) => {
        const geos = {};
        L.gltf.scene.updateMatrixWorld(true);
        L.gltf.scene.traverse((o) => { if (o.isMesh && meta.props[o.name]) geos[o.name] = { geo: o.geometry, m: o.matrixWorld.clone() }; });
        // some exporters name the mesh's parent node: fall back to the parent name
        L.gltf.scene.traverse((o) => { if (o.isMesh && !geos[o.name] && o.parent && meta.props[o.parent.name]) geos[o.parent.name] = { geo: o.geometry, m: o.matrixWorld.clone() }; });
        const tex = (k, srgb) => loadImage(`${dir}${biome}_${k}.jpg`).then((img) => {
          const t = new THREE.CanvasTexture(img);
          t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          t.flipY = false;                             // glTF UV convention
          return t;
        });
        return Promise.all([tex('base', true), tex('orm', false), tex('nrm', false), meta.emit ? tex('emit', true) : null])
          .then(([base, orm, nrm, emit]) => ({ meta, geos, base, orm, nrm, emit }));
      });
    }).catch((err) => { console.info('Neon Rift: props', biome, err && err.message); return null; });
    lib.set(key, p);
  }
  return lib.get(key);
}

// ---------- the level's occupancy ----------
function makeLevel(def) {
  const boxes = [];
  const add = (p, s, kind) => { if (Array.isArray(p) && Array.isArray(s)) boxes.push({ x0: p[0] - s[0] / 2, x1: p[0] + s[0] / 2, y0: p[1] - s[1] / 2, y1: p[1] + s[1] / 2, z0: p[2] - s[2] / 2, z1: p[2] + s[2] / 2, kind }); };
  for (const b of def.blocks || []) if (b && b.p && b.s) add(b.p, b.s, 'block');
  for (const c of def.crumbles || []) if (c && c.p && c.s) add(c.p, c.s, 'crumble');
  for (const s of def.solids || []) if (s && s.p && s.s) add(s.p, [s.s[0] + 3, s.s[1] + 2, s.s[2] + 3], 'building');
  // things to keep clear of: [x, y, z, radius]
  const keep = [];
  for (const it of def.items || []) {
    if (!it || !Array.isArray(it.p)) continue;
    const r = KEEP_OUT[it.type] ?? 2;
    if (r > 0) keep.push([it.p[0], it.p[1], it.p[2], r + (it.s ? Math.max(it.s[0] || 0, it.s[2] || 0) / 2 : 0)]);
  }
  if (def.start && def.start.p) keep.push([def.start.p[0], def.start.p[1], def.start.p[2], 4.5]);
  for (const k in def.heroStarts || {}) { const p = def.heroStarts[k]; if (Array.isArray(p)) keep.push([p[0], p[1], p[2], 3]); }
  for (const t of def.tips || []) if (t && Array.isArray(t.p)) keep.push([t.p[0], t.p[1], t.p[2], 1.2]);
  for (const c of def.coins || []) if (Array.isArray(c)) keep.push([c[0], c[1], c[2], 0.9]); else if (c && Array.isArray(c.p)) keep.push([c.p[0], c.p[1], c.p[2], 0.9]);
  const segs = [];                                         // swept paths: [ax, ay, az, bx, by, bz, radius]
  for (const e of def.enemies || []) {
    if (!e || !Array.isArray(e.p)) continue;
    const path = Array.isArray(e.path) && e.path.length ? e.path : [e.p];
    for (let i = 0; i < path.length; i++) { const a = path[i]; const b = path[(i + 1) % path.length]; segs.push([a[0], a[1], a[2], b[0], b[1], b[2], 2.5]); }
    keep.push([e.p[0], e.p[1], e.p[2], e.range ? Math.min(4, e.range * 0.3) : 3]);
  }
  for (const h of def.hazards || []) {
    if (h && h.from && h.to) segs.push([...h.from, ...h.to, 1.2]);
    else if (h && h.p && h.s) add(h.p, [h.s[0] + 1, h.s[1] + 2, h.s[2] + 1], 'hazard');
  }
  for (const m of def.movers || []) {
    if (!m || !m.p || !m.s) continue;
    const r = Math.max(m.s[0], m.s[2]) / 2 + 1.2;
    const path = Array.isArray(m.path) && m.path.length ? m.path : [m.p];
    for (let i = 0; i + 1 < path.length; i++) segs.push([...path[i], ...path[i + 1], r]);
    if (path.length === 1) keep.push([m.p[0], m.p[1], m.p[2], r]);
  }
  for (const s of def.surfaces || []) if (s && s.p && s.s) add(s.p, [s.s[0], Math.max(0.5, s.s[1] || 0.5), s.s[2]], 'surface');
  const segDist2 = (x, y, z, g) => {
    const dx = g[3] - g[0], dy = g[4] - g[1], dz = g[5] - g[2];
    const L = dx * dx + dy * dy + dz * dz;
    let t = L > 0 ? ((x - g[0]) * dx + (y - g[1]) * dy + (z - g[2]) * dz) / L : 0;
    t = Math.max(0, Math.min(1, t));
    const px = g[0] + dx * t - x, py = g[1] + dy * t - y, pz = g[2] + dz * t - z;
    return px * px + py * py * 0.35 + pz * pz;
  };
  return {
    boxes,
    // does an axis-aligned box intersect any block (optionally ignoring one)
    hits(x0, y0, z0, x1, y1, z1, ignore) {
      for (const b of boxes) {
        if (b === ignore) continue;
        if (x1 > b.x0 + 0.02 && x0 < b.x1 - 0.02 && y1 > b.y0 + 0.02 && y0 < b.y1 - 0.02 && z1 > b.z0 + 0.02 && z0 < b.z1 - 0.02) return b;
      }
      return null;
    },
    // a walkable floor top inside the box (a prop hanging there would sit in someone's way)
    floorIn(x0, y0, z0, x1, y1, z1, ignore) {
      for (const b of boxes) {
        if (b === ignore || b.kind === 'surface') continue;
        if (b.y1 >= y0 && b.y1 <= y1 && x1 > b.x0 && x0 < b.x1 && z1 > b.z0 && z0 < b.z1) return true;
      }
      return false;
    },
    clearOfThings(x, y, z, r) {
      for (const k of keep) {
        const dx = k[0] - x, dz = k[2] - z;
        if (Math.abs(k[1] - y) < 4 && dx * dx + dz * dz < (k[3] + r) * (k[3] + r)) return false;
      }
      for (const g of segs) if (segDist2(x, y, z, g) < (g[6] + r) * (g[6] + r)) return false;
      return true;
    },
  };
}

// ---------- placement ----------
// biome rules: which props go where. weights pick among a role's props.
const RULES = {
  city: {
    floorMat: ['neon'], wallMat: ['neon'], rimStep: 2.2, rimInset: 0.75, rimShare: 0.7, minRimFloor: 5, cornerFloor: 9, cornerShare: 0.85,
    wallMinH: 6, wallStep: 3.4, wallShare: 0.38, wallDepth: [2.5, 9],
  },
  caves: { floorMat: ['rock', 'stone', 'crystal'], wallMat: ['rock', 'stone'], rimStep: 2.4, rimInset: 0.6, rimShare: 0.5, minRimFloor: 4, cornerFloor: 8, cornerShare: 0.6, wallMinH: 3, wallStep: 3.5, wallShare: 0.3, wallDepth: [1.5, 5], ceiling: true },
  abyss: { floorMat: ['metal', 'rock', 'stone'], wallMat: ['metal', 'rock'], rimStep: 2.4, rimInset: 0.6, rimShare: 0.5, minRimFloor: 4, cornerFloor: 8, cornerShare: 0.6, wallMinH: 3, wallStep: 3.5, wallShare: 0.25, wallDepth: [1.5, 5], ceiling: true },
  lab: { floorMat: ['metal', 'neon', 'stone', 'glass'], wallMat: ['metal'], rimStep: 2.8, rimInset: 0.7, rimShare: 0.45, minRimFloor: 5, cornerFloor: 8, cornerShare: 0.6, wallMinH: 3.5, wallStep: 3.6, wallShare: 0.3, wallDepth: [1.2, 4] },
  ice: { floorMat: ['stone', 'sand', 'rock', 'ice', 'metal'], wallMat: ['stone', 'rock'], rimStep: 2.6, rimInset: 0.65, rimShare: 0.5, minRimFloor: 4, cornerFloor: 8, cornerShare: 0.6, wallMinH: 3, wallStep: 4, wallShare: 0.25, wallDepth: [1, 4], ceiling: true },
  highlands: { floorMat: ['grass', 'rock', 'stone', 'wood'], wallMat: ['rock', 'stone'], rimStep: 2.3, rimInset: 0.6, rimShare: 0.6, minRimFloor: 4, cornerFloor: 8, cornerShare: 0.6, wallMinH: 3, wallStep: 4, wallShare: 0.2, wallDepth: [1, 4] },
  lava: { floorMat: ['lava-rock', 'metal', 'stone', 'rock'], wallMat: ['lava-rock', 'metal'], rimStep: 2.6, rimInset: 0.65, rimShare: 0.45, minRimFloor: 4, cornerFloor: 8, cornerShare: 0.6, wallMinH: 3, wallStep: 4, wallShare: 0.3, wallDepth: [1, 4] },
};

function placeAll(def, meta, biome, seed, theme) {
  const R = RULES[theme] || RULES[biome] || RULES.city;
  const r = rng(seed * 7919 + 17);
  const lvl = makeLevel(def);
  const names = Object.keys(meta.props);
  const role = (tag) => names.filter((n) => meta.props[n].tags.includes(tag));
  const floorProps = names.filter((n) => meta.props[n].attach === 'floor');
  const rimProps = floorProps.filter((n) => !meta.props[n].tags.includes('big') && !meta.props[n].tags.includes('corner'));
  const cornerProps = floorProps.filter((n) => meta.props[n].tags.includes('corner') || meta.props[n].tags.includes('big'));
  const wallProps = role('wall');
  const ceilProps = names.filter((n) => meta.props[n].attach === 'ceiling');
  const placed = [];
  const taken = [];
  const free = (x, y, z, rad) => taken.every((t) => Math.abs(t[1] - y) > 3 || (t[0] - x) ** 2 + (t[2] - z) ** 2 > (t[3] + rad) ** 2);
  const pick = (list) => list[Math.floor(r() * list.length)];
  const used = new Map();
  // prefer props not used yet, so a level shows the whole library before repeating
  const pickFresh = (list) => {
    let best = null; let bu = 1e9;
    for (let k = 0; k < 3; k++) { const n = pick(list); const u = used.get(n) || 0; if (u < bu) { bu = u; best = n; } }
    return best;
  };
  // the footprint of a prop placed at (x, y, z) with yaw (quarter turns only keep AABBs tight)
  function aabb(n, x, y, z, yaw, s = 1) {
    const p = meta.props[n];
    const c = Math.round(Math.cos(yaw)), sn = Math.round(Math.sin(yaw));
    const pts = [[p.min[0], p.min[2]], [p.max[0], p.min[2]], [p.min[0], p.max[2]], [p.max[0], p.max[2]]].map(([a, b]) => [x + (a * c + b * sn) * s, z + (-a * sn + b * c) * s]);
    const xs = pts.map((q) => q[0]); const zs = pts.map((q) => q[1]);
    return [Math.min(...xs), y + p.min[1] * s, Math.min(...zs), Math.max(...xs), y + p.max[1] * s, Math.max(...zs)];
  }
  const why = { inside: 0, blocked: 0, things: 0, crowded: 0, jump: 0 };
  function tryFloor(n, x, y, z, yaw, floor, s = 1) {
    const b = aabb(n, x, y, z, yaw, s);
    const rad = Math.max(b[3] - b[0], b[5] - b[2]) / 2;
    if (b[0] < floor.x0 + 0.12 || b[3] > floor.x1 - 0.12 || b[2] < floor.z0 + 0.12 || b[5] > floor.z1 - 0.12) { why.inside++; return false; }
    if (lvl.hits(b[0], y + 0.03, b[2], b[3], b[4] + 0.3, b[5], floor)) { why.blocked++; return false; }
    if (!lvl.clearOfThings(x, y, z, rad + 0.4)) { why.things++; return false; }
    if (!free(x, y, z, rad)) { why.crowded++; return false; }
    placed.push({ n, x, y, z, yaw, s, floorY: y, shadow: rad });
    taken.push([x, y, z, rad + 0.35]);
    used.set(n, (used.get(n) || 0) + 1);
    return true;
  }
  const floors = lvl.boxes.filter((b) => b.kind === 'block').filter((b) => {
    const src = (def.blocks || []).find((d) => Math.abs(d.p[0] - (b.x0 + b.x1) / 2) < 1e-3 && Math.abs(d.p[2] - (b.z0 + b.z1) / 2) < 1e-3 && Math.abs(d.p[1] - (b.y0 + b.y1) / 2) < 1e-3);
    b.m = src ? String(src.m || 'stone') : 'stone';
    return true;
  });
  const isFloor = (b) => R.floorMat.includes(b.m) && (b.x1 - b.x0) >= R.minRimFloor && (b.z1 - b.z0) >= R.minRimFloor;
  // an edge that heroes jump from or land on: another floor out there within jumping (or gliding) reach
  const jumpEdge = (f, x, z, ox, oz, lat = 2.4, reach = 8.5) => {
    for (const o of lvl.boxes) {
      if (o === f || o.kind === 'surface' || o.kind === 'hazard') continue;
      if (o.y1 < f.y1 - 12 || o.y1 > f.y1 + 3.2) continue;
      const cx = Math.max(o.x0, Math.min(x, o.x1)), cz = Math.max(o.z0, Math.min(z, o.z1));
      const ax = cx - x, az = cz - z;
      const along = ax * ox + az * oz;                       // distance out from the edge
      const side = Math.abs(ax * oz - az * ox);              // sideways
      if (along > 0.05 && along < reach && side < lat) return true;
    }
    return false;
  };
  // 1 · corners of the biggest floors
  if (cornerProps.length) {
    const big = floors.filter((b) => isFloor(b) && (b.x1 - b.x0) >= R.cornerFloor && (b.z1 - b.z0) >= R.cornerFloor).sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0));
    for (const f of big) {
      // the four corners, then spots a third of the way along each edge
      const spots = [[0, 0], [1, 0], [0, 1], [1, 1]].sort(() => r() - 0.5).concat([[0.33, 0], [0.67, 1], [0, 0.67], [1, 0.33]]);
      let n = 0;
      for (const [cx, cz] of spots) {
        if (n >= 2 || r() > R.cornerShare) continue;
        const name = pickFresh(cornerProps);
        const p = meta.props[name];
        const hx = (p.max[0] - p.min[0]) / 2, hz = (p.max[2] - p.min[2]) / 2;
        const m = Math.max(hx, hz) + 0.45;
        const x = cx === 0 ? f.x0 + m : cx === 1 ? f.x1 - m : f.x0 + (f.x1 - f.x0) * cx;
        const z = cz === 0 ? f.z0 + m : cz === 1 ? f.z1 - m : f.z0 + (f.z1 - f.z0) * cz;
        // back to the nearest edge, front toward the floor (snapped to quarter turns)
        const yaw = Math.round(Math.atan2((f.x0 + f.x1) / 2 - x, (f.z0 + f.z1) / 2 - z) / (Math.PI / 2)) * (Math.PI / 2);
        const ex = cx === 0 ? -1 : cx === 1 ? 1 : 0; const ez = cz === 0 ? -1 : cz === 1 ? 1 : 0;
        if ((ex && jumpEdge(f, ex > 0 ? f.x1 : f.x0, z, ex, 0, 1.8, 7)) || (ez && jumpEdge(f, x, ez > 0 ? f.z1 : f.z0, 0, ez, 1.8, 7))) { why.jump++; continue; }
        if (tryFloor(name, x, f.y1, z, yaw, f)) n++;
      }
    }
  }
  // 2 · rims of the floors: backs to the edge, a slot every rimStep metres
  if (rimProps.length) {
    for (const f of floors) {
      if (!isFloor(f)) continue;
      const edges = [[f.x0, f.z0, f.x1, f.z0, 0, -1], [f.x1, f.z0, f.x1, f.z1, 1, 0], [f.x1, f.z1, f.x0, f.z1, 0, 1], [f.x0, f.z1, f.x0, f.z0, -1, 0]];
      for (const [ax, az, bx, bz, ox, oz] of edges) {
        // only edges that drop away (open air just outside) — an edge against a wall is a walkway corner
        const len = Math.hypot(bx - ax, bz - az);
        const k = Math.max(1, Math.floor(len / R.rimStep));
        for (let i = 0; i < k; i++) {
          if (r() > R.rimShare) continue;
          const u = (i + 0.5 + (r() - 0.5) * 0.4) / k;
          const name = pickFresh(rimProps);
          const p = meta.props[name];
          const depth = (p.max[2] - p.min[2]) / 2;
          const inset = R.rimInset * 0.4 + depth + 0.1;
          const x = ax + (bx - ax) * u - ox * inset; const z = az + (bz - az) * u - oz * inset;
          const yaw = Math.atan2(-ox, -oz);                // front faces into the floor
          if (jumpEdge(f, ax + (bx - ax) * u, az + (bz - az) * u, ox, oz)) { why.jump++; continue; }
          if (lvl.hits(x + ox * (inset + 0.4) - 0.2, f.y1 - 0.4, z + oz * (inset + 0.4) - 0.2, x + ox * (inset + 0.4) + 0.2, f.y1 + 0.2, z + oz * (inset + 0.4) + 0.2, f)) continue;
          tryFloor(name, x, f.y1, z, yaw, f, 0.92 + r() * 0.16);
        }
      }
    }
  }
  // 3 · walls: the exposed faces of tall blocks, below their top (never above a walkable floor)
  if (wallProps.length) {
    for (const b of floors) {
      if (!R.wallMat.includes(b.m) || b.y1 - b.y0 < R.wallMinH) continue;
      const faces = [[b.x0, b.z0, b.x1, b.z0, 0, -1], [b.x1, b.z0, b.x1, b.z1, 1, 0], [b.x1, b.z1, b.x0, b.z1, 0, 1], [b.x0, b.z1, b.x0, b.z0, -1, 0]];
      for (const [ax, az, bx, bz, ox, oz] of faces) {
        const len = Math.hypot(bx - ax, bz - az);
        const k = Math.floor(len / R.wallStep);
        for (let i = 0; i < k; i++) {
          if (r() > R.wallShare) continue;
          const name = pickFresh(wallProps);
          const p = meta.props[name];
          const u = (i + 0.5) / k;
          const sign = p.tags.includes('sign');
          const dz = R.wallDepth[0] + r() * (R.wallDepth[1] - R.wallDepth[0]) * (sign ? 0.4 : 1);
          const y = b.y1 - dz - (sign ? 0 : 0) - p.max[1];
          if (y + p.min[1] < b.y0 + 0.5) continue;
          const x = ax + (bx - ax) * u + ox * 0.01; const z = az + (bz - az) * u + oz * 0.01;
          const yaw = Math.atan2(ox, oz);                  // front (+Z) points out of the wall
          const bb = aabb(name, x, y, z, yaw);
          // the prop's space must be open air, with no floor under it within a hero's height
          if (lvl.hits(bb[0], bb[1], bb[2], bb[3], bb[4], bb[5], b)) continue;
          if (lvl.floorIn(bb[0] - 0.4, bb[1] - 2.4, bb[2] - 0.4, bb[3] + 0.4, bb[4] + 0.2, bb[5] + 0.4, b)) continue;
          if (!lvl.clearOfThings(x, y, z, 1.0)) continue;
          if (!free(x, y, z, 0.8)) continue;
          placed.push({ n: name, x, y, z, yaw, s: 1, wall: true });
          taken.push([x, y, z, 1.2]);
          used.set(name, (used.get(name) || 0) + 1);
        }
      }
    }
  }
  // 4 · ceilings: hanging props under blocks with open air below (caves)
  if (ceilProps.length && R.ceiling) {
    for (const b of floors) {
      if ((b.x1 - b.x0) < 2 || (b.z1 - b.z0) < 2) continue;
      const n = Math.min(6, Math.floor((b.x1 - b.x0) * (b.z1 - b.z0) / 8));
      for (let i = 0; i < n; i++) {
        if (r() > 0.5) continue;
        const name = pickFresh(ceilProps);
        const p = meta.props[name];
        const x = b.x0 + 0.5 + r() * (b.x1 - b.x0 - 1); const z = b.z0 + 0.5 + r() * (b.z1 - b.z0 - 1);
        const y = b.y0;
        const s = 0.8 + r() * 0.5;
        const bb = [x - 0.6, y + p.min[1] * s, z - 0.6, x + 0.6, y, z + 0.6];
        if (lvl.hits(bb[0], bb[1], bb[2], bb[3], bb[4] - 0.05, bb[5], b)) continue;
        if (lvl.floorIn(bb[0] - 0.3, bb[1] - 2.6, bb[2] - 0.3, bb[3] + 0.3, bb[4] - 0.1, bb[5] + 0.3, b)) continue;
        if (!lvl.clearOfThings(x, y, z, 0.8)) continue;
        placed.push({ n: name, x, y, z, yaw: r() * Math.PI * 2, s, ceil: true });
      }
    }
  }
  placed.why = why;
  return placed;
}

// ---------- build ----------
function mergeChunks(placed, L, keepShare, r) {
  const chunks = new Map();
  const M = new THREE.Matrix4(); const Q = new THREE.Quaternion(); const P = new THREE.Vector3(); const S = new THREE.Vector3(); const Y = new THREE.Vector3(0, 1, 0);
  const NM = new THREE.Matrix4(); const v = new THREE.Vector3();
  for (const pl of placed) {
    const src = L.geos[pl.n];
    if (!src) continue;
    const key = `${Math.floor(pl.x / CHUNK)},${Math.floor(pl.z / CHUNK)}`;
    let c = chunks.get(key);
    if (!c) { c = { items: [], verts: 0, idx: 0 }; chunks.set(key, c); }
    c.items.push(pl);
    c.verts += src.geo.attributes.position.count;
    c.idx += src.geo.index ? src.geo.index.count : src.geo.attributes.position.count;
  }
  const out = [];
  for (const c of chunks.values()) {
    const pos = new Float32Array(c.verts * 3); const nrm = new Float32Array(c.verts * 3); const uv = new Float32Array(c.verts * 2);
    const idx = c.verts > 65535 ? new Uint32Array(c.idx) : new Uint16Array(c.idx);
    const rank = new Float32Array(c.verts);                // per-vertex keep rank: the quality tier hides props by it
    let vo = 0, io = 0;
    const groups = [];
    // order items by rank so a tier can draw a prefix of the index buffer
    for (const pl of c.items) pl.rank = pl.rank ?? r();
    c.items.sort((a, b) => a.rank - b.rank);
    for (const pl of c.items) {
      const src = L.geos[pl.n];
      const g = src.geo;
      M.compose(P.set(pl.x, pl.y, pl.z), Q.setFromAxisAngle(Y, pl.yaw), S.setScalar(pl.s || 1)).multiply(src.m);
      NM.copy(M).invert().transpose();             // normals: inverse transpose (quantized nodes scale unevenly)
      const A = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv;
      for (let i = 0; i < A.count; i++) {
        v.set(A.getX(i), A.getY(i), A.getZ(i)).applyMatrix4(M);
        pos[(vo + i) * 3] = v.x; pos[(vo + i) * 3 + 1] = v.y; pos[(vo + i) * 3 + 2] = v.z;
        if (N) { v.set(N.getX(i), N.getY(i), N.getZ(i)).transformDirection(NM); nrm[(vo + i) * 3] = v.x; nrm[(vo + i) * 3 + 1] = v.y; nrm[(vo + i) * 3 + 2] = v.z; }
        if (T) { uv[(vo + i) * 2] = T.getX(i); uv[(vo + i) * 2 + 1] = T.getY(i); }
        rank[vo + i] = pl.rank;
      }
      if (g.index) { const I = g.index.array; for (let k = 0; k < I.length; k++) idx[io + k] = I[k] + vo; io += I.length; } else { for (let k = 0; k < A.count; k++) idx[io + k] = vo + k; io += A.count; }
      groups.push([io, pl.rank]);
      vo += A.count;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    geo.userData.cuts = groups;                            // [index end, rank] per prop, ascending rank
    out.push(geo);
  }
  return out;
}

function propMaterial(L, shared) {
  const m = new THREE.MeshStandardMaterial({
    map: L.base, normalMap: L.nrm, roughnessMap: L.orm, metalnessMap: L.orm, aoMap: L.orm, aoMapIntensity: 0.9,
    roughness: 1, metalness: 1, emissiveMap: L.emit || null, emissive: L.emit ? new THREE.Color(1, 1, 1) : new THREE.Color(0, 0, 0),
    emissiveIntensity: L.emit ? 4 : 0, envMapIntensity: 1.0,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNrMist = shared.mist || { value: new THREE.Vector4(-1e4, 10, 0, 0) };
    sh.uniforms.uNrMistCol = shared.mistCol || { value: new THREE.Color() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vNrW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvNrW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vNrW;\nuniform vec4 uNrMist;\nuniform vec3 uNrMistCol;')
      .replace('#include <fog_fragment>', MIST_FS);
  };
  m.customProgramCacheKey = () => 'nrprops';
  return m;
}

function blobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
function blobs(placed, meta) {
  const list = placed.filter((p) => !p.wall && !p.ceil).sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
  if (!list.length) return null;
  const pos = new Float32Array(list.length * 12); const uv = new Float32Array(list.length * 8); const idx = new Uint32Array(list.length * 6);
  list.forEach((pl, i) => {
    const p = meta.props[pl.n];
    const c = Math.cos(pl.yaw), s = Math.sin(pl.yaw);
    const hx = (p.max[0] - p.min[0]) * 0.62 * (pl.s || 1) + 0.15, hz = (p.max[2] - p.min[2]) * 0.62 * (pl.s || 1) + 0.15;
    const cx = (p.min[0] + p.max[0]) / 2, cz = (p.min[2] + p.max[2]) / 2;
    const ox = pl.x + cx * c + cz * s, oz = pl.z - cx * s + cz * c;
    const corners = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
    corners.forEach(([a, b], k) => {
      pos[i * 12 + k * 3] = ox + a * c + b * s; pos[i * 12 + k * 3 + 1] = pl.y + 0.025; pos[i * 12 + k * 3 + 2] = oz - a * s + b * c;
      uv[i * 8 + k * 2] = k === 1 || k === 2 ? 1 : 0; uv[i * 8 + k * 2 + 1] = k >= 2 ? 1 : 0;
    });
    idx.set([i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2], i * 6);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  geo.userData.cuts = list.map((pl, i) => [(i + 1) * 6, pl.rank ?? 0]);
  return geo;
}

export function createProps({ R, def, scene, theme = 'neon', quality = 'high', touch = false, seed = 1, shared = {}, debug = false }) {
  const biome = BIOME_OF[theme];
  if (!biome || !def || def.arena) return null;
  const small = quality === 'low' || (touch && quality !== 'high');
  const group = new THREE.Group();
  group.name = 'env-props';
  scene.add(group);
  const owned = [];
  const meshes = [];
  let disposed = false;
  let count = 0;
  let tier = quality;
  const r = rng(seed * 104729 + 3);
  function applyTier() {
    const k = SHARE[tier] ?? 1;
    for (const mesh of meshes) {
      const cuts = mesh.geometry.userData.cuts;
      if (!cuts) continue;
      let end = 0;
      for (const [e, rank] of cuts) { if (rank <= k) end = e; else break; }
      mesh.geometry.setDrawRange(0, end);
      mesh.visible = end > 0;
      mesh.castShadow = tier !== 'low' && mesh.name === 'env-props:chunk';
    }
  }
  const ready = loadLib(biome, small).then((L) => {
    if (!L || disposed) return;
    const placed = placeAll(def, L.meta, biome, seed, theme);
    api.placed = placed;
    count = placed.length;
    const mat = propMaterial(L, shared);
    owned.push(mat);
    for (const geo of mergeChunks(placed, L, 1, r)) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = 'env-props:chunk';
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      meshes.push(mesh); owned.push(geo);
      group.add(mesh);
    }
    const bg = blobs(placed, L.meta);
    if (bg) {
      const tex = blobTexture();
      const bm = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, alphaMap: tex, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const bmesh = new THREE.Mesh(bg, bm);
      bmesh.name = 'env-props:shadows';
      bmesh.renderOrder = 2;
      meshes.push(bmesh);
      owned.push(bg, bm, tex);
      group.add(bmesh);
    }
    applyTier();
    // the old primitive set dressing is replaced by the modelled props
    const decor = scene.getObjectByName('decor');
    if (decor && placed.length) decor.visible = false;
    if (debug) console.info(`Neon Rift: ${placed.length} props (${biome})`, JSON.stringify(placed.why));
  });
  const api = {
    group, ready, placed: [],
    count: () => count,
    setQuality(q) { tier = q; applyTier(); },
    update() {},
    dispose() {
      disposed = true;
      scene.remove(group);
      for (const o of owned) { try { o.dispose(); } catch { /* ignore */ } }
      owned.length = 0; meshes.length = 0;
    },
  };
  return api;
}
