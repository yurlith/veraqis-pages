// VERAQIS Play — NEON RIFT: set dressing.
// Small props along the edges of the level's floors, chosen by theme: roof vents and antennas in the city,
// crystal clusters in the caves, grass and flowers on the sky islands, rubble and embers in the lava core,
// glowing mushrooms in the Underside, light bollards in the labs, snow mounds and icicles on the glacier.
// Purely visual — no collision — and kept to the rim of each floor so they never sit in a walking line.
// Every prop kind is one InstancedMesh (one draw call), none cast shadows, and the count follows quality.
import * as THREE from '../vendor/three.min.js';

const KINDS = {
  vent: () => new THREE.BoxGeometry(0.7, 0.4, 0.6),
  pole: () => new THREE.CylinderGeometry(0.035, 0.05, 1.4, 6).translate(0, 0.7, 0),
  tip: () => new THREE.SphereGeometry(0.07, 8, 6).translate(0, 1.42, 0),
  crystal: () => new THREE.OctahedronGeometry(0.3, 0).scale(0.55, 1.6, 0.55).translate(0, 0.32, 0),
  tuft: () => new THREE.ConeGeometry(0.16, 0.42, 5).translate(0, 0.21, 0),
  flower: () => new THREE.IcosahedronGeometry(0.08, 0).translate(0, 0.34, 0),
  rubble: () => new THREE.DodecahedronGeometry(0.22, 0).scale(1, 0.6, 1).translate(0, 0.08, 0),
  ember: () => new THREE.BoxGeometry(0.12, 0.04, 0.12).translate(0, 0.02, 0),
  stem: () => new THREE.CylinderGeometry(0.04, 0.06, 0.3, 6).translate(0, 0.15, 0),
  cap: () => new THREE.SphereGeometry(0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1).translate(0, 0.28, 0),
  bollard: () => new THREE.CylinderGeometry(0.09, 0.11, 0.55, 10).translate(0, 0.275, 0),
  lamp: () => new THREE.CylinderGeometry(0.1, 0.1, 0.06, 10).translate(0, 0.58, 0),
  mound: () => new THREE.SphereGeometry(0.4, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 0.8),
  icicle: () => new THREE.ConeGeometry(0.07, 0.6, 5).rotateX(Math.PI).translate(0, -0.3, 0),
};
// per theme: the props, each with its material and how often it appears (0..1 per edge slot)
const SETS = {
  neon: [['vent', '#2a2440', 0, 0.35], ['pole', '#3a3456', 0, 0.12, 'tip'], ['tip', '#ff2e88', 2.2, 0]],
  crystal: [['crystal', '#b18cff', 1.2, 0.45], ['rubble', '#4a3d6a', 0, 0.2]],
  sky: [['tuft', '#6fbf6a', 0.05, 0.55], ['flower', '#ffd166', 0.6, 0.25], ['rubble', '#c9b8a2', 0, 0.12]],
  lava: [['rubble', '#3a2622', 0, 0.45], ['ember', '#ff6a1a', 2.6, 0.3]],
  abyss: [['stem', '#cfe7e1', 0.1, 0.35, 'cap'], ['cap', '#2dd4bf', 1.8, 0], ['crystal', '#5ef2c0', 1.2, 0.15]],
  lab: [['bollard', '#e6eef5', 0, 0.22, 'lamp'], ['lamp', '#3cffd0', 2.4, 0], ['vent', '#c6d2de', 0, 0.12]],
  ice: [['mound', '#c9d6e4', 0, 0.4], ['icicle', '#bfefff', 0.5, 0.5, null, 'under'], ['crystal', '#a5f3fc', 0.8, 0.12]],
  metro: [['bollard', '#3a5a52', 0, 0.2, 'lamp'], ['lamp', '#ffb347', 2.2, 0], ['rubble', '#6f6a5c', 0, 0.25], ['icicle', '#7fb8ac', 0.3, 0.3, null, 'under']],   // ch6: iron bollards, rubble, drips
  dunes: [['rubble', '#d8b07a', 0, 0.4], ['crystal', '#bff3ff', 0.9, 0.18], ['tuft', '#b9a860', 0.02, 0.2]],                                                 // ch7: sandstone, glass, dry grass
};
const KEEP_OUT = ['portal', 'plate', 'switch', 'checkpoint', 'crate', 'door', 'gate', 'bounce', 'node', 'sign'];
const QUALITY_SHARE = { high: 1, medium: 0.6, low: 0.3 };

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }

export function buildDecor({ scene, def, theme, seed = 1, quality = 'high' }) {
  const set = SETS[theme] || SETS.neon;
  const r = rng(seed * 977 + 31);
  const blocks = Array.isArray(def.blocks) ? def.blocks : [];
  const top = (b) => b.p[1] + b.s[1] / 2;
  const covered = (x, y, z) => {
    for (const b of blocks) {
      if (Math.abs(x - b.p[0]) < b.s[0] / 2 + 0.05 && Math.abs(z - b.p[2]) < b.s[2] / 2 + 0.05 && y > b.p[1] - b.s[1] / 2 && y < top(b)) return true;
    }
    return false;
  };
  const keep = (def.items || []).filter((it) => KEEP_OUT.includes(it.type) && Array.isArray(it.p)).map((it) => it.p);
  const nearItem = (x, y, z) => keep.some((p) => Math.abs(p[1] - y) < 2 && (p[0] - x) ** 2 + (p[2] - z) ** 2 < 2.2 * 2.2);
  // slots: points on the rim of every walkable floor (top face clear above), about every 1.6 m
  const slots = [];
  for (const b of blocks) {
    const m = String(b.m || '');
    if (m.startsWith('glow') || m === 'glass' || b.s[0] < 2 || b.s[2] < 2) continue;
    const t = top(b);
    const hx = b.s[0] / 2 - 0.35; const hz = b.s[2] / 2 - 0.35;
    const edges = [[-hx, -hz, hx, -hz, 0, -1], [hx, -hz, hx, hz, 1, 0], [hx, hz, -hx, hz, 0, 1], [-hx, hz, -hx, -hz, -1, 0]];
    for (const [ax, az, bx, bz, ox, oz] of edges) {
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.floor(len / 1.6));
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n + (r() - 0.5) * 0.25 / n;
        const x = b.p[0] + ax + (bx - ax) * u; const z = b.p[2] + az + (bz - az) * u;
        if (covered(x, t + 0.3, z) || covered(x, t + 1.2, z) || nearItem(x, t, z)) continue;
        // the spot just outside this edge, under the lip (icicles hang there): must be open air
        const under = !covered(x + ox * 0.42, t - 0.3, z + oz * 0.42);
        slots.push({ x, y: t, z, ox, oz, under });
      }
    }
  }
  const group = new THREE.Group();
  group.name = 'decor';
  const owned = [];
  const meshes = [];
  const M4 = new THREE.Matrix4(); const Q = new THREE.Quaternion(); const P = new THREE.Vector3(); const S = new THREE.Vector3(); const E = new THREE.Euler();
  const placed = {};
  for (const [kind, , , share, child, mode] of set) {
    if (!share) continue;
    const list = (placed[kind] = []);
    for (const sl of slots) {
      if (r() > share) continue;
      if (sl.taken || (mode === 'under' && !sl.under)) continue;
      sl.taken = true;
      const sc = 0.75 + r() * 0.6;
      let x = sl.x; let y = sl.y; let z = sl.z;
      if (mode === 'under') { x += sl.ox * 0.42; z += sl.oz * 0.42; y -= 0.02; }       // hang off the edge
      list.push({ x, y, z, sc, rot: r() * Math.PI * 2, tilt: mode === 'under' ? 0 : (r() - 0.5) * 0.25 });
    }
    if (child) placed[child] = list;              // the child part shares the parent's placements
  }
  for (const [kind, hex, glow] of set) {
    const list = placed[kind];
    if (!list || !list.length) continue;
    const g = KINDS[kind]();
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness: glow ? 0.4 : 0.8, metalness: kind === 'vent' || kind === 'bollard' || kind === 'pole' ? 0.5 : 0.05,
      emissive: glow ? hex : '#000000', emissiveIntensity: glow || 0, transparent: kind === 'crystal' || kind === 'icicle', opacity: kind === 'crystal' || kind === 'icicle' ? 0.88 : 1 });
    owned.push(g, m);
    const im = new THREE.InstancedMesh(g, m, list.length);
    im.name = 'decor:' + kind;
    list.forEach((o, i) => {
      E.set(o.tilt, o.rot, 0);
      M4.compose(P.set(o.x, o.y, o.z), Q.setFromEuler(E), S.setScalar(o.sc));
      im.setMatrixAt(i, M4);
    });
    im.castShadow = false; im.receiveShadow = true;
    im.userData.full = list.length;
    meshes.push(im);
    group.add(im);
  }
  scene.add(group);
  const api = {
    group,
    count: meshes.reduce((a, m) => a + m.userData.full, 0),
    setQuality(q) {
      const k = QUALITY_SHARE[q] ?? 1;
      for (const m of meshes) m.count = Math.round(m.userData.full * k);
    },
    dispose() { scene.remove(group); for (const m of meshes) m.dispose?.(); for (const o of owned) { try { o.dispose(); } catch { /* ignore */ } } },
  };
  api.setQuality(quality);
  return api;
}
