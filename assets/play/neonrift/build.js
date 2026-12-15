// VERAQIS Play — NEON RIFT: construction in the game (build.js). The model is buildcore.js (pure, deterministic);
// this file draws it, makes it solid (W.addSolid), reads the players' build controls and hands every change to the
// model as a small command through ONE door — submit(cmd) → applyBuild() — so an online layer can relay commands
// between players (buildNet below; _dev/build/API.md).
//   · materials: scrap, crystal, timber, ice, cable — dropped by enemies and breakables, found in salvage caches
//     next to checkpoints; kept in the economy save (economy.js mats / addMats)
//   · the Hideout (def.build.kind === 'hideout'): free building, saved in localStorage
//   · build spots in the story levels (prepBuild): a hologram blueprint leading to an optional secret ledge
//   · joint missions (def.build.kind === 'mission'): free building with a team pool of materials; joint.js runs them
// Parts are Blender models (build/parts.glb, one trim-sheet atlas per style), drawn as one InstancedMesh per part and
// style; until the file is in (or if it fails) they are drawn from their collision boxes.
import * as THREE from '../vendor/three.min.js';
import { h, progress } from '../core.js';
import { tr, LANG } from './i18n.js';
import * as BC from './buildcore.js';
import { mats as bankMats, addMats as bankAdd, grant } from './economy.js';
import { createJoint } from './joint.js';

const L = (en, ru) => tr({ en, ru });
const ASSET = new URL('./build/', import.meta.url).href;
const HIDEOUT_KEY = 'veraqis.neonrift.hideout';
const LORE_KEY = 'veraqis.neonrift.lore';
const UPV = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------------------------------------------------------------- shared hub (menus, the online layer)
// hub.game: the shell (hideout.js sets it) · hub.current: the build controller of the running level (or null)
export const hub = { game: null, current: null };

// The online layer's door. attach({ route(cmd) -> true if it took the command (a client sends it to the host),
// onApplied(cmd, result) }) · apply(cmd, opts) on the host or with { trust: true } on a client · snapshot() / load()
export const buildNet = {
  link: null,
  attach(link) { this.link = link || null; },
  detach() { this.link = null; },
  apply(cmd, opts = {}) { return hub.current ? hub.current.apply(cmd, { ...opts, remote: true }) : null; },
  snapshot() { return hub.current ? hub.current.snapshot() : null; },
  load(snap) { return hub.current ? hub.current.load(snap) : false; },
  state() { return hub.current ? hub.current.state() : null; },
};

// ---------------------------------------------------------------- the hideout save (also for a cloud save)
export function hideoutData() { try { const v = JSON.parse(window.localStorage.getItem(HIDEOUT_KEY) || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; } }
export function saveHideoutData(d) { try { window.localStorage.setItem(HIDEOUT_KEY, JSON.stringify(d)); } catch { /* storage blocked */ } }
export function loreFound() { try { const v = JSON.parse(window.localStorage.getItem(LORE_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
function addLore(id) { const l = loreFound(); if (l.includes(id)) return false; l.push(id); try { window.localStorage.setItem(LORE_KEY, JSON.stringify(l)); } catch { /* ignore */ } return true; }
const STARTER = { scrap: 40, timber: 30, crystal: 16, ice: 16, cable: 12 };

// ---------------------------------------------------------------- build spots in the story levels
// Found by _dev/build/spots.mjs (and re-checked there with the level validator: every gate's "deny" step still holds
// with the structure built). anchor: the static block the structure starts on (matched by p and s; a level that
// changed loses the spot). The ledge sits 3 m over the anchor and 6 m out — out of reach of every hero without it.
export const SPOTS = [{"id":"s1","level":1,"anchor":{"p":[0,-12,94],"s":[20,26,20],"m":"neon"},"origin":[8,1,85],"bounds":{"min":[0,0,0],"max":[2,4,0]},"blueprint":[{"part":"stairs","cell":[0,0,0],"rot":1},{"part":"ramp","cell":[1,2,0],"rot":1},{"part":"bridge","cell":[2,3,0],"rot":1}],"ledge":{"p":[16,3.25,86],"s":[4,1.5,4],"m":"neon"},"reward":{"p":[16.6,4,86],"coins":40,"gem":true,"lore":"rooftop","mats":{"cable":2}}},{"id":"s9","level":9,"anchor":{"p":[0,-13,75],"s":[16,26,22],"m":"neon"},"origin":[5,0,64],"bounds":{"min":[0,0,-2],"max":[0,4,0]},"blueprint":[{"part":"stairs","cell":[0,0,0],"rot":2},{"part":"ramp","cell":[0,2,-1],"rot":2},{"part":"bridge","cell":[0,3,-2],"rot":2}],"ledge":{"p":[6,2.25,58],"s":[4,1.5,4],"m":"neon"},"reward":{"p":[6,3,57.4],"coins":40,"gem":true,"lore":"underside","mats":{"cable":2}}},{"id":"s11","level":11,"anchor":{"p":[0,-2,0],"s":[10,4,12],"m":"metal"},"origin":[-5,0,-5],"bounds":{"min":[-2,0,0],"max":[0,4,0]},"blueprint":[{"part":"stairs","cell":[0,0,0],"rot":3},{"part":"ramp","cell":[-1,2,0],"rot":3},{"part":"bridge","cell":[-2,3,0],"rot":3}],"ledge":{"p":[-11,2.25,-4],"s":[4,1.5,4],"m":"metal"},"reward":{"p":[-11.6,3,-4],"coins":40,"gem":true,"lore":"prism","mats":{"cable":2}}},{"id":"s12","level":12,"anchor":{"p":[0,-2,0],"s":[10,4,12],"m":"stone"},"origin":[-5,0,-5],"bounds":{"min":[-2,0,0],"max":[0,4,0]},"blueprint":[{"part":"stairs","cell":[0,0,0],"rot":3},{"part":"ramp","cell":[-1,2,0],"rot":3},{"part":"bridge","cell":[-2,3,0],"rot":3}],"ledge":{"p":[-11,2.25,-4],"s":[4,1.5,4],"m":"stone"},"reward":{"p":[-11.6,3,-4],"coins":40,"gem":true,"lore":"glacier","mats":{"cable":2}}},{"id":"s15","level":15,"anchor":{"p":[0,-2,0],"s":[12,4,12],"m":"metal"},"origin":[-6,0,-5],"bounds":{"min":[-2,0,0],"max":[0,4,0]},"blueprint":[{"part":"stairs","cell":[0,0,0],"rot":3},{"part":"ramp","cell":[-1,2,0],"rot":3},{"part":"bridge","cell":[-2,3,0],"rot":3}],"ledge":{"p":[-12,2.25,-4],"s":[4,1.5,4],"m":"metal"},"reward":{"p":[-12.6,3,-4],"coins":40,"gem":true,"lore":"cascade","mats":{"cable":2}}},{"id":"s20","level":20,"anchor":{"p":[0,-2,0],"s":[10,4,12],"m":"sand"},"origin":[-5,0,-5],"bounds":{"min":[-2,0,0],"max":[0,4,0]},"blueprint":[{"part":"stairs","cell":[0,0,0],"rot":3},{"part":"ramp","cell":[-1,2,0],"rot":3},{"part":"bridge","cell":[-2,3,0],"rot":3}],"ledge":{"p":[-11,2.25,-4],"s":[4,1.5,4],"m":"sand"},"reward":{"p":[-11.6,3,-4],"coins":40,"gem":true,"lore":"magpie","mats":{"cable":2}}},{"id":"s23","level":23,"anchor":{"p":[0,0.4,83],"s":[10,4.8,14],"m":"stone"},"origin":[-1,2.8,88],"bounds":{"min":[0,0,0],"max":[0,4,2]},"blueprint":[{"part":"stairs","cell":[0,0,0],"rot":0},{"part":"ramp","cell":[0,2,1],"rot":0},{"part":"bridge","cell":[0,3,2],"rot":0}],"ledge":{"p":[0,5.05,96],"s":[4,1.5,4],"m":"stone"},"reward":{"p":[0,5.8,96.6],"coins":40,"gem":true,"lore":"engineer","mats":{"cable":2}}},{"id":"s22","level":22,"anchor":{"p":[0,-2,0],"s":[12,4,12],"m":"stone"},"origin":[-6,0,-5],"bounds":{"min":[-2,0,0],"max":[0,4,0]},"blueprint":[{"part":"stairs","cell":[0,0,0],"rot":3},{"part":"ramp","cell":[-1,2,0],"rot":3},{"part":"bridge","cell":[-2,3,0],"rot":3}],"ledge":{"p":[-12,2.25,-4],"s":[4,1.5,4],"m":"stone"},"reward":{"p":[-12.6,3,-4],"coins":40,"gem":true,"lore":"first","mats":{"cable":2}}},{"id":"s24","level":24,"anchor":{"p":[0,-2,1],"s":[12,4,14],"m":"grass"},"origin":[-5,0,-6],"bounds":{"min":[0,0,-2],"max":[0,4,0]},"blueprint":[{"part":"stairs","cell":[0,0,0],"rot":2},{"part":"ramp","cell":[0,2,-1],"rot":2},{"part":"bridge","cell":[0,3,-2],"rot":2}],"ledge":{"p":[-4,2.25,-12],"s":[4,1.5,4],"m":"grass"},"reward":{"p":[-4,3,-12.6],"coins":40,"gem":true,"lore":"warden","mats":{"cable":2}}}];
export const LORE = {
  rooftop: { en: 'A note under a brick: “The city above was built twice. The first one is still under the clouds.”', ru: 'Записка под кирпичом: «Верхний город строили дважды. Первый до сих пор под облаками».' },
  underside: { en: 'Scratched into a pipe: “Down here the lights never go out. Nobody remembers who pays for them.”', ru: 'Нацарапано на трубе: «Здесь внизу свет не гаснет никогда. Никто не помнит, кто за него платит».' },
  prism: { en: 'A lab memo: “Prism test 41 — the crystal remembers every shape it was cut into. Do not cut it into a door.”', ru: 'Записка из лаборатории: «Опыт „Призма“ № 41: кристалл помнит каждую форму, которую ему придали. Не делайте из него дверь».' },
  glacier: { en: 'A frozen logbook: “The aurora hums at night. Brick says it is singing. Brick is not wrong.”', ru: 'Замёрзший журнал: «Ночью сияние гудит. Брик говорит, что оно поёт. Брик прав».' },
  cascade: { en: 'A wet postcard: “Wish you were here. The waterfalls run uphill on Tuesdays.”', ru: 'Мокрая открытка: «Жаль, что тебя здесь нет. По вторникам водопады текут вверх».' },
  magpie: { en: 'A feather tied to a bolt: “Everything shiny is mine. Everything you build is shiny.” — M.', ru: 'Перо, привязанное к болту: «Всё блестящее — моё. А всё, что ты строишь, блестит». — С.' },
  engineer: { en: 'A corner of a blueprint: “Stairs on blocks, never stairs on air.” — the Engineer', ru: 'Уголок чертежа: «Лестницу ставь на блоки, а не на воздух». — Инженер' },
  first: { en: 'Chalk on stone: “The first builders came through the Rift with nothing but cable. Cable was enough.”', ru: 'Мелом на камне: «Первые строители пришли через Разлом с одним только кабелем. Этого хватило».' },
  warden: { en: 'A cracked lens: “The Warden was a gatekeeper once. Gates need someone to open them, too.”', ru: 'Треснувшая линза: «Когда-то Страж был привратником. Но воротам нужен и тот, кто их откроет».' },
  echo: { en: 'A recording, mostly static: “…if you can hear this, the Rift is listening too…”', ru: 'Запись, почти сплошной треск: «…если ты это слышишь, Разлом тоже слушает…»' },
  lattice: { en: 'Pencil on a beam: “Every bridge here was built by two people from two sides. Check the bolts in the middle.”', ru: 'Карандашом на балке: «Каждый мост здесь строили двое, с двух сторон. Проверь болты посередине».' },
  tide: { en: 'A bottle with a message: “The water keeps rising. So do we — one block at a time.”', ru: 'Бутылка с запиской: «Вода всё поднимается. Мы тоже — по блоку за раз».' },
};
// the level def with this level's build spots: a secret ledge each (static), and def.buildSpots for createBuild
export function prepBuild(def, index) {
  if (!def || !Array.isArray(def.blocks) || typeof index !== 'number' || index >= 100 || def.build) return def;
  const mine = SPOTS.filter((s) => s.level === index + 1);
  if (!mine.length) return def;
  const out = { ...def, blocks: def.blocks.slice(), buildSpots: [] };
  for (const s of mine) {
    const a = def.blocks.find((b) => b && Array.isArray(b.p) && Array.isArray(b.s) && b.p.every((v, k) => Math.abs(v - s.anchor.p[k]) < 0.01) && b.s.every((v, k) => Math.abs(v - s.anchor.s[k]) < 0.01));
    if (!a) continue;
    out.blocks.push({ p: s.ledge.p.slice(), s: s.ledge.s.slice(), m: s.ledge.m || a.m || 'stone', tint: s.ledge.tint, spot: s.id });
    out.buildSpots.push(s);
  }
  return out;
}

// ---------------------------------------------------------------- assets
const asset = { glb: null, geos: null, base: null, waiting: [] };
function loadParts() {
  if (asset.glb) return asset.glb;
  asset.glb = fetch(ASSET + 'parts.glb').then((r) => (r.ok ? r.arrayBuffer() : null)).then((buf) => new Promise((resolve) => {
    if (!buf) { resolve(null); return; }
    try {
      new THREE.GLTFLoader().parse(buf, ASSET, (gltf) => {
        const geos = {};
        gltf.scene.updateMatrixWorld(true);
        gltf.scene.traverse((o) => { if (o.isMesh) geos[o.name] = { geo: o.geometry, mat: o.matrixWorld.clone() }; });
        asset.geos = geos;
        resolve(geos);
      }, () => resolve(null));
    } catch { resolve(null); }
  })).catch(() => null);
  return asset.glb;
}
// a style's four maps (base, normal, orm, emit), loaded once: resolves to { map, normalMap, orm, emissiveMap } or null
const texCache = new Map();
function styleMaps(style) {
  if (texCache.has(style)) return texCache.get(style);
  const one = (kind, srgb) => new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const t = new THREE.CanvasTexture(img);
      t.flipY = false;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = 4;
      resolve(t);
    };
    img.onerror = () => resolve(null);
    img.src = ASSET + style + '_' + kind + '.jpg';
  });
  const pr = Promise.all([one('base', true), one('normal', false), one('orm', false), one('emit', true)])
    .then(([map, normalMap, orm, emissiveMap]) => (map ? { map, normalMap, orm, emissiveMap } : null));
  texCache.set(style, pr);
  return pr;
}
const FALLBACK_COL = { metal: '#6b7587', crystal: '#8b5cf6', timber: '#9a6a3a', ice: '#bfe8ff' };
const GLOW = { metal: '#3ee9ff', crystal: '#ff4fd8', timber: '#ffb347', ice: '#9ee6ff' };

// a part drawn from its own collision boxes (cell-local metres, rot 0): the stand-in before the model loads
const boxGeoCache = new Map();
function boxGeo(part) {
  if (boxGeoCache.has(part)) return boxGeoCache.get(part);
  const P = BC.PARTS[part];
  const list = P.boxes.map((b) => new THREE.BoxGeometry((b[3] - b[0]) / 100, (b[4] - b[1]) / 100, (b[5] - b[2]) / 100)
    .translate((b[0] + b[3]) / 200, (b[1] + b[4]) / 200, (b[2] + b[5]) / 200));
  const g = list.length > 1 && THREE.mergeGeometries ? THREE.mergeGeometries(list) : list[0];
  if (g !== list[0]) for (const x of list) x.dispose();
  boxGeoCache.set(part, g);
  return g;
}

// ---------------------------------------------------------------- texts
const REASON = {
  occupied: { en: 'Something is already there', ru: 'Здесь уже что-то стоит' },
  support: { en: 'Needs support: build from the ground or next to a part', ru: 'Нужна опора: строй от земли или рядом с деталью' },
  terrain: { en: 'The ground is in the way', ru: 'Мешает земля' },
  bounds: { en: 'Outside the building area', ru: 'За границей стройки' },
  materials: { en: 'Not enough materials', ru: 'Не хватает материалов' },
  hero: { en: 'A hero is in the way', ru: 'Мешает герой' },
  blueprint: { en: 'Follow the hologram', ru: 'Строй по голограмме' },
  fixed: { en: 'This can’t be taken down', ru: 'Это нельзя разобрать' },
  missing: { en: 'Nothing to take down here', ru: 'Здесь нечего разбирать' },
  none: { en: 'Aim at a spot to build', ru: 'Наведи на место для стройки' },
};
const costText = (c) => Object.keys(c).filter((m) => c[m] > 0).map((m) => `${BC.MATS[m].icon}${c[m]}`).join(' ');

// ---------------------------------------------------------------- the controller
// ctx (from game.js): { api, lv, def, W, R, scene, camera, canvas, view, heroes, fx, sfx, toast, debris, bar, debug,
//   p1() -> hero, p2() -> hero|null, camYaw() -> rad, mode() -> 'intro'|'play'|'won', paused() -> bool,
//   say(t), banner(a, b), later(fn, ms), finish(r), setCoop(on), coop() -> bool, select(i) }
export function createBuild(ctx) {
  const { def, W, scene, camera, canvas, view, heroes, fx = {}, sfx, debug } = ctx;
  const cfg = def.build || null;
  const spots = Array.isArray(def.buildSpots) ? def.buildSpots : [];
  const kind = cfg ? cfg.kind : spots.length ? 'spots' : 'level';
  const theme = def.theme || 'neon';
  const biome = BC.BIOME_MAT[theme] || 'scrap';
  const touch = () => view.closest('.nr-touchui') !== null || document.documentElement.classList.contains('nr-touchui');
  const disposables = [];
  const keep = (o) => { disposables.push(o); return o; };
  const group = new THREE.Group();
  group.name = 'build';
  scene.add(group);
  const T0 = new THREE.Vector3(); const T1 = new THREE.Vector3();
  const M4 = new THREE.Matrix4(); const M5 = new THREE.Matrix4(); const Q = new THREE.Quaternion(); const S1 = new THREE.Vector3(1, 1, 1);
  let disposed = false;
  let clock = 0;
  const onLang = () => {
    for (const [node, fn] of labels) { const v = fn(); if (node) node.textContent = v; }
    infoSig = ''; lastHint = '';
    try { paintBar(); paintMats(); } catch { /* ignore */ }
  };
  window.addEventListener('neonrift:lang', onLang);

  // ---- materials: the bank (hideout, levels) or a team pool (missions)
  const pool = cfg && cfg.kind === 'mission' ? { ...(cfg.pool || {}) } : null;
  const getMats = () => (pool ? { ...pool } : bankMats());
  function addMats(delta) {
    if (pool) { for (const m in delta) pool[m] = Math.max(0, (pool[m] || 0) + delta[m]); paintMats(); return; }
    bankAdd(delta); paintMats();
  }
  const wallet = {
    can: (c) => { const have = getMats(); return Object.keys(c).every((m) => (have[m] || 0) >= c[m]); },
    pay: (c) => { const d = {}; for (const m in c) d[m] = -c[m]; addMats(d); },
    refund: (c) => addMats(c),
  };

  // ---- build areas: one free area (hideout / mission) or one per spot
  const areas = [];
  function terrainFor(origin, bounds) {
    // the level's static blocks near the area, area-local cm (the same data on every machine)
    const o = origin; const out = [];
    const x0 = o[0] + bounds.min[0] * 2 - 2; const x1 = o[0] + (bounds.max[0] + 1) * 2 + 2;
    const z0 = o[2] + bounds.min[2] * 2 - 2; const z1 = o[2] + (bounds.max[2] + 1) * 2 + 2;
    for (const b of def.blocks || []) {
      if (!b || !Array.isArray(b.p) || !Array.isArray(b.s)) continue;
      const bx0 = b.p[0] - b.s[0] / 2; const bx1 = b.p[0] + b.s[0] / 2; const bz0 = b.p[2] - b.s[2] / 2; const bz1 = b.p[2] + b.s[2] / 2;
      if (bx1 < x0 || bx0 > x1 || bz1 < z0 || bz0 > z1) continue;
      out.push([bx0, b.p[1] - b.s[1] / 2, bz0, bx1, b.p[1] + b.s[1] / 2, bz1].map((v, k) => Math.round((v - o[k % 3]) * 100)));
    }
    return out;
  }
  if (cfg && cfg.area) {
    const A = cfg.area;
    const st = BC.createBuildState({ origin: A.origin, bounds: A.bounds, terrain: terrainFor(A.origin, A.bounds), blueprint: A.blueprint || null });
    areas.push({ id: 'main', st, free: true, spot: null });
  }
  for (const s of spots) {
    const st = BC.createBuildState({ origin: s.origin, bounds: s.bounds, terrain: terrainFor(s.origin, s.bounds), blueprint: s.blueprint });
    areas.push({ id: s.id, st, free: false, spot: s, done: false, rewarded: false });
  }
  const areaById = (id) => areas.find((a) => a.id === id) || null;
  const mainArea = areas.find((a) => a.free) || null;

  // ---- drawing: one InstancedMesh per part × style, door panels, trophies, fallers
  const styleMats = new Map();
  function styleMat(style) {
    if (styleMats.has(style)) return styleMats.get(style);
    // the plain look first; the baked atlas replaces it when its four images are in
    const m = new THREE.MeshStandardMaterial({ color: FALLBACK_COL[style], roughness: 0.55, metalness: style === 'metal' ? 0.6 : 0.1, emissive: '#000000', emissiveIntensity: 1.7 });
    if (asset.geos) {
      styleMaps(style).then((t) => {
        if (!t || disposed || styleMats.get(style) !== m) return;
        m.map = t.map; m.normalMap = t.normalMap; m.roughnessMap = m.metalnessMap = t.orm; m.emissiveMap = t.emissiveMap;
        m.color.set('#ffffff'); m.roughness = 1; m.metalness = 1; m.emissive.set('#ffffff');
        m.needsUpdate = true;
      });
    }
    styleMats.set(style, m);
    return m;
  }
  const geoOf = (part) => (asset.geos && asset.geos[part] ? asset.geos[part] : { geo: boxGeo(part), mat: null });
  const meshes = new Map();       // 'part|style' → InstancedMesh
  function meshFor(part, style, need) {
    const key = part + '|' + style;
    let m = meshes.get(key);
    if (m && m.instanceMatrix.count >= need) return m;
    const cap = Math.max(8, 1 << Math.ceil(Math.log2(Math.max(1, need))));
    if (m) { group.remove(m); m.dispose(); }
    const g = geoOf(part);
    m = new THREE.InstancedMesh(g.geo, styleMat(style), cap);
    m.name = 'build-' + key;
    m.castShadow = true; m.receiveShadow = true;
    m.count = 0;
    m.frustumCulled = false;
    m.userData.base = g.mat;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(m);
    meshes.set(key, m);
    return m;
  }
  // world matrix of a part record of an area (with the model's own node matrix)
  function partMatrix(area, r, out, base) {
    const c = BC.cellCentre(area.st, r.cell);
    Q.setFromAxisAngle(UPV, (r.rot & 3) * Math.PI / 2);
    T0.set(c[0], c[1] + r.lift / 100, c[2]);
    out.compose(T0, Q, S1);
    if (base) out.multiply(base);
    return out;
  }
  const doors = [];      // { area, r, open, mesh key }
  const pedestals = [];
  let drawRev = -1;
  const TINT = new THREE.Color();
  function redraw() {
    const counts = new Map();
    for (const a of areas) for (const r of a.st.parts.values()) { const k = r.part + '|' + r.style; counts.set(k, (counts.get(k) || 0) + 1); }
    for (const [k, m] of meshes) if (!counts.has(k)) m.count = 0;
    const fill = new Map();
    doors.length = 0; pedestals.length = 0;
    for (const a of areas) {
      for (const r of [...a.st.parts.values()].sort((x, y) => x.id - y.id)) {
        const k = r.part + '|' + r.style;
        const m = meshFor(r.part, r.style, counts.get(k));
        const i = fill.get(k) || 0; fill.set(k, i + 1);
        m.setMatrixAt(i, partMatrix(a, r, M4, m.userData.base));
        const full = BC.partHp(r.part, r.style);
        TINT.setRGB(1, 1, 1);
        if (r.hp < full) TINT.setRGB(1, 0.45 + 0.55 * (r.hp / full), 0.4 + 0.6 * (r.hp / full));
        m.setColorAt(i, TINT);
        if (r.part === 'door') doors.push({ a, r, open: 0 });
        if (r.part === 'pedestal') pedestals.push({ a, r });
      }
    }
    for (const [k, m] of meshes) {
      m.count = fill.get(k) || 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    paintDoors(true);
    paintTrophies();
    drawRev = areas.reduce((s, a) => s + a.st.rev, 0);
  }
  // door panels slide open when a hero comes near
  const doorMeshes = new Map();
  function paintDoors(force) {
    const by = new Map();
    for (const d of doors) { const k = d.r.style; by.set(k, (by.get(k) || 0) + 1); }
    for (const [style, n] of by) {
      let m = doorMeshes.get(style);
      if (!m || m.instanceMatrix.count < n) {
        if (m) { group.remove(m); m.dispose(); }
        const g = asset.geos && asset.geos.door_panel ? asset.geos.door_panel : { geo: keep(new THREE.BoxGeometry(1.4, 2.27, 0.08).translate(0, 1.165, 1)), mat: null };
        m = new THREE.InstancedMesh(g.geo, styleMat(style), Math.max(4, 1 << Math.ceil(Math.log2(n))));
        m.userData.base = g.mat; m.castShadow = true; m.frustumCulled = false;
        group.add(m); doorMeshes.set(style, m);
      }
    }
    for (const [style, m] of doorMeshes) if (!by.has(style)) m.count = 0;
    const fill = new Map();
    for (const d of doors) {
      const c = BC.cellCentre(d.a.st, d.r.cell);
      let near = false;
      // the doorway is on the cell's front edge
      const fx2 = Math.sin(d.r.rot * Math.PI / 2); const fz2 = Math.cos(d.r.rot * Math.PI / 2);
      const dx = c[0] + fx2; const dz = c[2] + fz2;
      for (const hh of heroes) if (hh.alive !== false && Math.hypot(hh.body.pos.x - dx, hh.body.pos.z - dz) < 2.6 && Math.abs(hh.body.pos.y - c[1] - 1) < 2) near = true;
      d.open += ((near ? 1 : 0) - d.open) * Math.min(1, (force ? 1 : 0.1) * 60 / 60);
      const m = doorMeshes.get(d.r.style);
      const i = fill.get(d.r.style) || 0; fill.set(d.r.style, i + 1);
      partMatrix(d.a, d.r, M4, null);
      M5.makeTranslation(-1.25 * d.open, 0, 0);
      M4.multiply(M5);
      if (m.userData.base) M4.multiply(m.userData.base);
      m.setMatrixAt(i, M4);
    }
    for (const [style, m] of doorMeshes) { m.count = fill.get(style) || 0; m.instanceMatrix.needsUpdate = true; }
  }
  // trophies on pedestals: one per boss the player has beaten (the oldest pedestal shows the first)
  const TROPHIES = [
    { lv: 8, color: '#ff5f6d', name: { en: 'The Warden’s core', ru: 'Ядро Стража' } },
    { lv: 11, color: '#3ddc97', name: { en: 'A tooth of the Maw', ru: 'Зуб Пасти' } },
    { lv: 12, color: '#c084fc', name: { en: 'Heart of the Rift', ru: 'Сердце Разлома' } },
    { lv: 16, color: '#5ee7ff', name: { en: 'The Architect’s lens', ru: 'Линза Архитектора' } },
    { lv: 20, color: '#9ee6ff', name: { en: 'A scale of the Frost Wyrm', ru: 'Чешуя Ледяного Змея' } },
    { lv: 24, color: '#fbbf24', name: { en: 'The Magpie’s feather', ru: 'Перо Сороки' } },
  ];
  let beaten = [];
  try { const lv = progress('neon-rift').levels; beaten = TROPHIES.filter((t) => lv[t.lv] && lv[t.lv].stars > 0); } catch { beaten = []; }
  const trophyGeo = keep(new THREE.OctahedronGeometry(0.26, 0));
  const trophyMat = keep(new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 1.2, roughness: 0.2, metalness: 0.3 }));
  const trophyMesh = new THREE.InstancedMesh(trophyGeo, trophyMat, 8);
  trophyMesh.count = 0; trophyMesh.frustumCulled = false;
  group.add(trophyMesh);
  const holoMat = keep(new THREE.MeshBasicMaterial({ color: '#5ee7ff', transparent: true, opacity: 0.25, depthWrite: false, wireframe: true, toneMapped: false }));
  const holoMesh = new THREE.InstancedMesh(trophyGeo, holoMat, 8);
  holoMesh.count = 0; holoMesh.frustumCulled = false;
  group.add(holoMesh);
  function trophyNear(hh) {
    const sorted = pedestals.slice().sort((a, b) => a.r.id - b.r.id);
    for (let i = 0; i < sorted.length; i++) {
      const c = BC.cellCentre(sorted[i].a.st, sorted[i].r.cell);
      if (Math.hypot(hh.body.pos.x - c[0], hh.body.pos.z - c[2]) < 1.9 && Math.abs(hh.body.pos.y - c[1]) < 1.5) {
        return i < beaten.length ? `🏆 ${tr(beaten[i].name)}` : L('An empty pedestal — beat a boss to fill it', 'Пустой пьедестал — победи босса, чтобы его занять');
      }
    }
    return '';
  }
  function paintTrophies(t = 0) {
    const sorted = pedestals.slice().sort((a, b) => a.r.id - b.r.id);
    let n = 0; let e = 0;
    sorted.forEach((p, i) => {
      const c = BC.cellCentre(p.a.st, p.r.cell);
      T0.set(c[0], c[1] + p.r.lift / 100 + 1.38 + Math.sin(t * 1.6 + i) * 0.06, c[2]);
      Q.setFromAxisAngle(UPV, t * 0.8 + i);
      if (i < beaten.length && n < 8) { M4.compose(T0, Q, S1); trophyMesh.setMatrixAt(n, M4); trophyMesh.setColorAt(n, TINT.set(beaten[i].color)); n++; } else if (e < 8) { M4.compose(T0, Q, S1); holoMesh.setMatrixAt(e, M4); e++; }
    });
    trophyMesh.count = n; holoMesh.count = e;
    trophyMesh.instanceMatrix.needsUpdate = true; holoMesh.instanceMatrix.needsUpdate = true;
    if (trophyMesh.instanceColor) trophyMesh.instanceColor.needsUpdate = true;
  }

  // ---- collision: each part's boxes become solids in the world
  const solids = new Map();       // area id + ':' + part id → [rec]
  function addSolids(a, r) {
    const o = a.st.origin; const list = [];
    for (const b of r.boxes) {
      const rec = { kind: 'build', build: true, bid: r.id, area: a.id, x: o[0] + (b[0] + b[3]) / 200, y: o[1] + (b[1] + b[4]) / 200, z: o[2] + (b[2] + b[5]) / 200,
        hx: (b[3] - b[0]) / 200, hy: (b[4] - b[1]) / 200, hz: (b[5] - b[2]) / 200, vel: new THREE.Vector3() };
      try { W.addSolid(rec); } catch { /* world without extras */ }
      list.push(rec);
    }
    solids.set(a.id + ':' + r.id, list);
  }
  function dropSolids(a, id) {
    const k = a.id + ':' + id;
    for (const rec of solids.get(k) || []) { try { W.removeSolid(rec); } catch { /* ignore */ } }
    solids.delete(k);
  }

  // ---- falling parts: they drop, tumble a little and shatter where they land (debris.js)
  const fallers = [];
  function fall(a, p) {
    const g = geoOf(p.part);
    const mesh = new THREE.Mesh(g.geo, styleMat(p.style));
    partMatrix(a, p, M4, g.mat);
    M4.decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.castShadow = true;
    group.add(mesh);
    const c = BC.cellCentre(a.st, p.cell);
    const top = Math.max(...BC.PARTS[p.part].boxes.map((b) => b[4])) / 100;
    fallers.push({ mesh, part: p.part, style: p.style, vy: 0, t: 0, spin: new THREE.Vector3((((p.id * 37) % 7) - 3) * 0.25, 0, (((p.id * 53) % 7) - 3) * 0.25), cx: c[0], cz: c[2], h: top, y0: mesh.position.y });
  }
  function updateFallers(dt) {
    for (let i = fallers.length - 1; i >= 0; i--) {
      const f = fallers[i];
      f.t += dt;
      f.vy = Math.max(-30, f.vy - 26 * dt);
      const dy = f.vy * dt;
      let hit = null;
      try { hit = W.raycast(T0.set(f.cx, f.mesh.position.y + 0.05, f.cz), DOWN, Math.abs(dy) + 0.1); } catch { hit = null; }
      f.mesh.position.y += dy;
      f.mesh.rotation.x += f.spin.x * dt; f.mesh.rotation.z += f.spin.z * dt;
      if ((hit && f.t > 0.05) || f.t > 3 || f.mesh.position.y < (W.killY ?? -60)) {
        const pos = T1.set(f.cx, f.mesh.position.y + f.h * 0.5, f.cz);
        try { ctx.debris?.shatter?.(pos.clone(), { size: [1.6, Math.max(0.3, f.h), 1.6], material: BC.STYLES[f.style].shatter, power: 0.9 }); } catch { /* ignore */ }
        try { fx.burst?.(pos.clone(), GLOW[f.style], 14, 3); } catch { /* ignore */ }
        try { sfx.noise(0.3, 0.08, 900); } catch { /* ignore */ }
        group.remove(f.mesh);
        fallers.splice(i, 1);
      }
    }
  }

  // ---- the one door: every change is a command
  let seq = 0;
  const log = [];
  function heroBlocks(a, part, cell, rot) {
    const bx = BC.partBoxes(part, cell, rot, 0);
    const o = a.st.origin;
    for (const hh of heroes) {
      if (hh.alive === false) continue;
      const p = hh.body.pos; const r = (hh.body.radius || 0.4) - 0.05; const hgt = hh.body.height || 1.5;
      const lx = (p.x - o[0]) * 100; const ly = (p.y - o[1]) * 100; const lz = (p.z - o[2]) * 100;
      for (const b of bx) {
        if (ly + hgt * 100 <= b[1] + 3 || ly >= b[4] - 3) continue;
        const qx = clamp(lx, b[0], b[3]) - lx; const qz = clamp(lz, b[2], b[5]) - lz;
        if (qx * qx + qz * qz < r * r * 10000) return true;
      }
    }
    return false;
  }
  // apply a command locally (and tell the online layer); remote: a relayed command (opts.trust from the host)
  function apply(cmd, opts = {}) {
    const a = areaById(cmd.area || (mainArea ? mainArea.id : areas[0] && areas[0].id));
    if (!a) return { ok: false, reason: 'area' };
    const res = BC.applyBuild(a.st, cmd, { wallet: opts.remote && opts.trust ? null : opts.free ? null : wallet, trust: !!opts.trust, keepId: !!opts.trust });
    if (res.ok) {
      for (const p of res.removed) dropSolids(a, p.id);
      for (const p of res.fell) { dropSolids(a, p.id); fall(a, p); }
      for (const p of res.added) addSolids(a, a.st.parts.get(p.id));
      if (cmd.op === 'damage' && res.hp !== undefined) { /* tint changes on redraw */ }
      log.push({ ...cmd, ok: true, id: res.id, seq: cmd.seq });
      if (log.length > 200) log.shift();
      afterChange(a, cmd, res);
    }
    try { buildNet.link?.onApplied?.({ ...cmd, area: a.id, id: res.id ?? cmd.id }, res); } catch (err) { if (debug) console.warn(err); }
    return res;
  }
  // a player's action: the online layer may route it to the host instead of applying it here
  function submit(cmd) {
    cmd.seq = ++seq;
    try { if (buildNet.link && buildNet.link.route && buildNet.link.route({ ...cmd })) return { ok: true, routed: true }; } catch (err) { if (debug) console.warn(err); }
    return apply(cmd);
  }
  let saveT = 0;
  function afterChange(a, cmd, res) {
    if (kind === 'hideout' && a.free) saveT = 0.4;
    if (res.fell && res.fell.length) {
      try { ctx.toast?.(L(`${res.fell.length} part${res.fell.length > 1 ? 's' : ''} lost support and fell.`, `Без опоры рухнуло деталей: ${res.fell.length}.`), 'bad', 2000); } catch { /* ignore */ }
    }
    if (a.spot && !a.done && BC.missing(a.st).length === 0) spotDone(a);
    joint?.onBuild?.(cmd, res, a);
  }
  function saveHideout() {
    if (!mainArea) return;
    const d = hideoutData() || {};
    d.v = 1; d.layout = BC.serialize(mainArea.st); d.gift = 1; d.updated = Date.now();
    saveHideoutData(d);
  }

  // ---- the hideout: load the saved base (or the starter layout) and the one-time starter kit
  if (kind === 'hideout' && mainArea) {
    const d = hideoutData();
    if (d && d.layout) BC.deserialize(mainArea.st, d.layout);
    else for (const c of cfg.starter || []) BC.applyBuild(mainArea.st, { op: 'place', ...c, style: c.style || 'metal' });
    if (!d || !d.gift) {
      bankAdd(STARTER);
      saveHideoutData({ ...(d || {}), v: 1, gift: 1, layout: BC.serialize(mainArea.st) });
      ctx.later?.(() => ctx.toast?.(L('A starter kit of materials is in your bank — build away!', 'В копилке стартовый набор материалов — строй!'), 'good', 4200), 1600);
    }
  }
  if (cfg && cfg.kind === 'mission' && mainArea) for (const c of cfg.starter || []) BC.applyBuild(mainArea.st, { op: 'place', ...c, style: c.style || 'metal' });
  for (const a of areas) for (const r of a.st.parts.values()) addSolids(a, r);

  // ---- blueprint holograms (spots, and missions with one)
  const holoMats = new Map();
  const holo = new THREE.Group();
  group.add(holo);
  function paintHolo() {
    holo.clear();
    for (const a of areas) {
      if (!a.st.blueprint || a.done) continue;
      for (const b of BC.missing(a.st)) {
        const g = geoOf(b.part);
        let m = holoMats.get('h');
        if (!m) { m = keep(new THREE.MeshBasicMaterial({ color: '#5ee7ff', transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false })); holoMats.set('h', m); }
        const mesh = new THREE.Mesh(g.geo, m);
        partMatrix(a, { cell: b.cell, rot: b.rot, lift: 0 }, M4, g.mat);
        M4.decompose(mesh.position, mesh.quaternion, mesh.scale);
        mesh.renderOrder = 3;
        holo.add(mesh);
      }
    }
  }

  // ---- markers at the spots: a beacon over the anchor end, the reward glowing on the ledge
  const markers = [];
  for (const a of areas) {
    if (!a.spot) continue;
    const s = a.spot;
    const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(0.9, 0.06, 8, 40)), keep(new THREE.MeshBasicMaterial({ color: '#5ee7ff', toneMapped: false, transparent: true, opacity: 0.85 })));
    ring.rotation.x = Math.PI / 2;
    const c0 = BC.cellCentre(a.st, s.blueprint[0].cell);
    ring.position.set(c0[0], c0[1] + 0.06, c0[2]);
    group.add(ring);
    const beam = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.05, 0.05, 6, 6, 1, true).translate(0, 3, 0)), keep(new THREE.MeshBasicMaterial({ color: '#5ee7ff', transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false })));
    beam.position.copy(ring.position);
    group.add(beam);
    const prize = new THREE.Mesh(keep(new THREE.OctahedronGeometry(0.4, 0)), keep(new THREE.MeshStandardMaterial({ color: '#7dd3fc', emissive: '#38bdf8', emissiveIntensity: 2.2, roughness: 0.2 })));
    prize.position.set(s.reward.p[0], s.reward.p[1] + 1.0, s.reward.p[2]);
    group.add(prize);
    markers.push({ a, ring, beam, prize, taken: false });
  }

  // ---- materials on the ground: pop out of what breaks, wait, fly to a hero nearby
  const drops = [];
  const dropGeo = {
    scrap: keep(new THREE.BoxGeometry(0.34, 0.08, 0.26)),
    crystal: keep(new THREE.OctahedronGeometry(0.2, 0).scale(0.8, 1.3, 0.8)),
    timber: keep(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 6).rotateZ(Math.PI / 2)),
    ice: keep(new THREE.BoxGeometry(0.26, 0.26, 0.26)),
    cable: keep(new THREE.TorusGeometry(0.16, 0.045, 6, 14)),
  };
  const dropMeshes = {};
  for (const m of BC.MAT_IDS) {
    const mat = keep(new THREE.MeshStandardMaterial({ color: BC.MATS[m].color, emissive: BC.MATS[m].color, emissiveIntensity: 0.6, roughness: 0.35, metalness: m === 'scrap' || m === 'cable' ? 0.7 : 0.1 }));
    const im = new THREE.InstancedMesh(dropGeo[m], mat, 48);
    im.count = 0; im.frustumCulled = false; im.castShadow = true;
    group.add(im);
    dropMeshes[m] = im;
  }
  let dropSeed = 1;
  const rnd = () => { dropSeed = (dropSeed * 16807) % 2147483647; return (dropSeed - 1) / 2147483646; };
  function spawnDrop(m, n, pos, fling = 1) {
    for (let i = 0; i < n; i++) {
      if (drops.length >= 96) break;
      const a = rnd() * TAU;
      drops.push({ m, x: pos.x, y: pos.y + 0.4, z: pos.z, vx: Math.cos(a) * (1 + rnd() * 2) * fling, vy: 4 + rnd() * 3, vz: Math.sin(a) * (1 + rnd() * 2) * fling, rest: false, t: 0, ph: rnd() * TAU, v: 1 });
    }
  }
  let matsShowT = 0;
  function updateDrops(dt) {
    const counts = {};
    for (const m of BC.MAT_IDS) counts[m] = 0;
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.t += dt;
      // the nearest live hero pulls it in once it has landed
      let best = null; let bd = 3.2;
      for (const hh of heroes) {
        if (hh.alive === false) continue;
        const dd = Math.hypot(hh.body.pos.x - d.x, hh.body.pos.y + 0.6 - d.y, hh.body.pos.z - d.z);
        if (dd < bd) { bd = dd; best = hh; }
      }
      if (best && d.t > 0.45) {
        const k = Math.min(1, dt * 10 / Math.max(0.2, bd));
        d.x += (best.body.pos.x - d.x) * k; d.y += (best.body.pos.y + 0.6 - d.y) * k; d.z += (best.body.pos.z - d.z) * k;
        d.rest = false;
        if (bd < 0.7) {
          addMats({ [d.m]: d.v });
          gotT[d.m] = (gotT[d.m] || 0) + d.v;
          try { sfx.tone(880 + (d.m.length * 40), 0.05, 'triangle', 0.025); } catch { /* ignore */ }
          drops.splice(i, 1);
          matsShowT = 4;
          continue;
        }
      } else if (!d.rest) {
        d.vy -= 26 * dt;
        const nx = d.x + d.vx * dt; const nz = d.z + d.vz * dt; const ny = d.y + d.vy * dt;
        let hit = null;
        if (d.vy < 0) { try { hit = W.raycast(T0.set(nx, d.y + 0.1, nz), DOWN, d.y - ny + 0.2); } catch { hit = null; } }
        d.x = nx; d.z = nz;
        if (hit) { d.y = hit.point.y + 0.18; d.rest = true; d.vx = d.vz = d.vy = 0; } else d.y = ny;
        if (d.y < (W.killY ?? -60)) { drops.splice(i, 1); continue; }
      }
      if (d.t > 45) { drops.splice(i, 1); continue; }
      const im = dropMeshes[d.m];
      const n = counts[d.m]++;
      if (n < 48) {
        Q.setFromAxisAngle(UPV, clock * 2 + d.ph);
        T1.set(d.x, d.y + (d.rest ? Math.sin(clock * 3 + d.ph) * 0.08 : 0), d.z);
        M4.compose(T1, Q, S1);
        im.setMatrixAt(n, M4);
      }
    }
    for (const m of BC.MAT_IDS) { dropMeshes[m].count = Math.min(48, counts[m]); dropMeshes[m].instanceMatrix.needsUpdate = true; }
  }
  const gotT = {};
  // salvage caches beside the start and every checkpoint (levels and missions): a few of the biome's material
  const caches = [];
  function addCache(x, y, z, m, n) {
    const mesh = new THREE.Group();
    const c1 = new THREE.Mesh(dropGeo[m], dropMeshes[m].material); c1.scale.setScalar(1.6); c1.position.y = 0.2;
    const c2 = new THREE.Mesh(dropGeo.cable, dropMeshes.cable.material); c2.position.set(0.3, 0.12, 0.2); c2.rotation.x = Math.PI / 2;
    const glowRing = new THREE.Mesh(keep(new THREE.TorusGeometry(0.55, 0.03, 6, 24)), keep(new THREE.MeshBasicMaterial({ color: BC.MATS[m].color, toneMapped: false })));
    glowRing.rotation.x = Math.PI / 2; glowRing.position.y = 0.03;
    mesh.add(c1, c2, glowRing);
    mesh.position.set(x, y, z);
    group.add(mesh);
    caches.push({ mesh, x, y, z, m, n, taken: false });
  }
  if (kind === 'level' || kind === 'spots') {
    const pts = [];
    if (def.start && Array.isArray(def.start.p)) pts.push(def.start.p);
    for (const it of def.items || []) if (it && it.type === 'checkpoint' && Array.isArray(it.p)) pts.push(it.p);
    pts.slice(0, 5).forEach((p, i) => {
      for (const [ox, oz] of [[2.2, 1.2], [-2.2, 1.2], [2.2, -1.4], [-2.2, -1.4], [0, 2.4]]) {
        let hit = null;
        try { hit = W.raycast(T0.set(p[0] + ox, p[1] + 1.4, p[2] + oz), DOWN, 2.4); } catch { hit = null; }
        if (!hit || Math.abs(hit.point.y - p[1]) > 0.6 || hit.kind !== 'static') continue;
        let roof = null;
        try { roof = W.raycast(T0.set(p[0] + ox, hit.point.y + 0.2, p[2] + oz), UPV, 1.4); } catch { roof = null; }
        if (roof) continue;
        addCache(p[0] + ox, hit.point.y, p[2] + oz, i % 3 === 2 ? 'cable' : biome, i % 3 === 2 ? 2 : 3 + (i % 2));
        break;
      }
    });
  }
  function updateCaches() {
    for (const c of caches) {
      if (c.taken) continue;
      c.mesh.rotation.y = clock * 0.6;
      for (const hh of heroes) {
        if (hh.alive === false) continue;
        if (Math.hypot(hh.body.pos.x - c.x, hh.body.pos.z - c.z) < 1.2 && Math.abs(hh.body.pos.y - c.y) < 1.5) {
          c.taken = true;
          group.remove(c.mesh);
          spawnDrop(c.m, c.n, T0.set(c.x, c.y, c.z), 0.5);
          try { fx.sparkle?.(T0.clone().setY(c.y + 0.5), BC.MATS[c.m].color); } catch { /* ignore */ }
          break;
        }
      }
    }
  }
  // what breaks drops something: machines scrap and cable, creatures the biome's material, cracked blocks too
  function events(evs) {
    if (!evs || !evs.length || disposed) return;
    for (const ev of evs) {
      if (!ev || !ev.pos) continue;
      if (ev.type === 'enemyDown') {
        const k = ev.kind;
        if (ev.boss) { spawnDrop(biome, 8, ev.pos, 1.5); spawnDrop('cable', 3, ev.pos, 1.5); continue; }
        if (k === 'sentry' || k === 'turret') { spawnDrop('scrap', k === 'turret' ? 3 : 2, ev.pos); if (rnd() < 0.6) spawnDrop('cable', 1, ev.pos); } else if (rnd() < 0.55) spawnDrop(biome, 1, ev.feet || ev.pos);
      } else if (ev.type === 'break') {
        spawnDrop(biome === 'scrap' ? 'scrap' : biome, 2, ev.pos, 0.8);
      }
    }
    joint?.events?.(evs);
  }

  // ---- DOM: materials strip, prompt, toolbar
  const matsEl = h('div', { class: 'nrb-mats', 'aria-label': L('Materials', 'Материалы') });
  const matChips = {};
  for (const m of BC.MAT_IDS) {
    const b = h('b', null, '0');
    const chip = h('span', { class: 'nrb-mat nrb-mat--' + m, title: tr(BC.MATS[m].name) }, h('i', { 'aria-hidden': 'true' }, BC.MATS[m].icon), b);
    matChips[m] = { chip, b };
    matsEl.append(chip);
  }
  function paintMats() {
    const have = getMats();
    for (const m of BC.MAT_IDS) {
      const v = have[m] || 0;
      if (matChips[m].b.textContent !== String(v)) { matChips[m].b.textContent = String(v); matChips[m].chip.classList.remove('bump'); void matChips[m].chip.offsetWidth; matChips[m].chip.classList.add('bump'); }
    }
  }
  const promptEl = h('div', { class: 'nrb-prompt', 'aria-hidden': 'true' });
  // P1's toolbar (mouse/touch); P2 sees a short line
  const P = [mkPlayer(1), mkPlayer(2)];
  function mkPlayer(n) { return { n, on: false, part: 'floor', style: theme === 'ice' ? 'ice' : theme === 'crystal' || theme === 'abyss' ? 'crystal' : theme === 'sky' || theme === 'falls' ? 'timber' : 'metal', rotOff: 0, dy: 0, cur: null, ghost: null, ghostPart: '', cd: 0, aim: null, aimT: -9 }; }
  const allowed = cfg && Array.isArray(cfg.parts) ? cfg.parts.slice() : BC.PART_IDS.slice();
  if (!allowed.includes(P[0].part)) P[0].part = P[1].part = allowed[0];
  // texts that follow a language switch (pause → EN / RU)
  const labels = [];
  const lab = (node, fn) => { labels.push([node, fn]); return node; };
  const partBtns = {};
  const partsRow = h('div', { class: 'nrb-parts', role: 'listbox', 'aria-label': L('Parts', 'Детали') });
  for (const id of allowed) {
    const b = h('button', { class: 'nrb-part', type: 'button', role: 'option', 'aria-selected': 'false' }, h('i', { 'aria-hidden': 'true' }, BC.PARTS[id].icon), lab(h('span', null, tr(BC.PARTS[id].name)), () => tr(BC.PARTS[id].name)));
    b.addEventListener('click', (e) => { e.preventDefault(); pick(P[0], id); });
    partsRow.append(b);
    partBtns[id] = b;
  }
  const styleBtns = {};
  const stylesRow = h('div', { class: 'nrb-styles', role: 'radiogroup', 'aria-label': L('Material style', 'Материал') });
  for (const s of BC.STYLE_IDS) {
    const b = h('button', { class: 'nrb-style nrb-style--' + s, type: 'button', role: 'radio', 'aria-checked': 'false', title: tr(BC.STYLES[s].name) }, h('i', { 'aria-hidden': 'true' }), h('span', null, tr(BC.STYLES[s].name)));
    b.addEventListener('click', (e) => { e.preventDefault(); P[0].style = s; paintBar(); });
    stylesRow.append(b);
    styleBtns[s] = b;
  }
  const btn = (cls, ic, en, ru, fn) => {
    const b = h('button', { class: 'nrb-btn ' + cls, type: 'button', 'aria-label': L(en, ru), title: L(en, ru) }, h('i', { 'aria-hidden': 'true' }, ic), lab(h('span', null, L(en, ru)), () => L(en, ru)));
    labels.push([null, () => { b.setAttribute('aria-label', L(en, ru)); b.title = L(en, ru); }]);
    b.addEventListener('click', (e) => { e.preventDefault(); fn(); api0.stageFocus(); });
    return b;
  };
  const api0 = { stageFocus: () => { try { ctx.api.stage.focus({ preventScroll: true }); } catch { /* ignore */ } } };
  const placeBtn = btn('nrb-place', '✓', 'Place', 'Поставить', () => place(P[0]));
  const actions = h('div', { class: 'nrb-actions' },
    btn('nrb-rot', '⟳', 'Rotate', 'Повернуть', () => rotate(P[0], 1)),
    btn('nrb-up', '▲', 'Up', 'Выше', () => lift(P[0], 1)),
    btn('nrb-down', '▼', 'Down', 'Ниже', () => lift(P[0], -1)),
    btn('nrb-del', '✕', 'Take down', 'Разобрать', () => remove(P[0])),
    placeBtn,
    btn('nrb-exit', '⏏', 'Done', 'Готово', () => toggle(P[0], false)));
  const infoEl = h('p', { class: 'nrb-info' });
  const keysEl = h('p', { class: 'nrb-keys' });
  const barEl = h('div', { class: 'nrb-bar', role: 'toolbar', 'aria-label': L('Build mode', 'Режим стройки') }, infoEl, partsRow, stylesRow, actions, keysEl);
  barEl.hidden = true;
  const p2El = h('p', { class: 'nrb-p2', 'aria-hidden': 'true' });
  p2El.hidden = true;
  const buildBtn = h('button', { class: 'nr-tb nrb-tb', type: 'button', 'aria-label': L('Build', 'Строить') }, h('span', { class: 'nr-tb-ic' }, '⚒'), h('span', { class: 'nr-tb-t' }, L('BUILD', 'СТРОЙ')));
  buildBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    // at the workbench the button opens it; anywhere else it builds
    if (bench && !P[0].on && benchNear() && !nearSpot(ctx.p1())) { openBench(); return; }
    buildKey(P[0], true);
  });
  buildBtn.addEventListener('pointerup', (e) => { e.preventDefault(); buildKey(P[0], false); });
  buildBtn.addEventListener('pointercancel', () => buildKey(P[0], false));
  buildBtn.addEventListener('contextmenu', (e) => e.preventDefault());
  buildBtn.hidden = true;
  view.append(matsEl, promptEl, barEl, p2El, buildBtn);
  view.classList.add('nrb-' + kind);
  if (kind === 'level' || kind === 'spots') matsEl.classList.add('nrb-mats--peek');
  paintMats();
  // the stylesheet (CSP: style-src 'self' — a link to our own file)
  if (!document.querySelector('link[data-nrb]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = new URL('./build.css', import.meta.url).href; link.dataset.nrb = '1';
    document.head.append(link);
  }

  function paintBar() {
    const p = P[0];
    const have = getMats();
    for (const id of allowed) {
      const on = id === p.part;
      partBtns[id].classList.toggle('on', on);
      partBtns[id].setAttribute('aria-selected', String(on));
      partBtns[id].classList.toggle('poor', !wallet.can(BC.partCost(id, p.style)));
    }
    for (const s of BC.STYLE_IDS) {
      const on = s === p.style;
      styleBtns[s].classList.toggle('on', on);
      styleBtns[s].setAttribute('aria-checked', String(on));
      styleBtns[s].querySelector('span').textContent = `${tr(BC.STYLES[s].name)} ${have[BC.STYLES[s].mat] || 0}`;
    }
    keysEl.textContent = touch() ? L('Tap the ground to aim · ✓ to place', 'Коснись земли, чтобы прицелиться · ✓ — поставить')
      : L('Mouse: aim · click place · right-click take down · Q part · T material · R turn · PgUp/PgDn height · B done', 'Мышь: прицел · клик — поставить · правый клик — разобрать · Q деталь · T материал · R поворот · PgUp/PgDn высота · B — готово');
  }
  let infoSig = '';
  function paintInfo() {
    const p = P[0];
    const c = p.cur;
    const cost = BC.partCost(p.part, p.style);
    const ok = c && c.ok;
    const sig = `${p.part}|${p.style}|${ok}|${c && c.reason}|${P[1].on ? `${P[1].part}|${P[1].style}|${P[1].cur && P[1].cur.ok}|${P[1].cur && P[1].cur.reason}` : ''}|${LANG}`;
    if (sig === infoSig) return;
    infoSig = sig;
    infoEl.textContent = '';
    infoEl.append(h('b', null, `${tr(BC.PARTS[p.part].name)} · ${tr(BC.STYLES[p.style].name)}`), ' ', h('span', { class: 'nrb-cost' }, costText(cost)), ' ',
      h('span', { class: 'nrb-why' + (ok ? ' ok' : '') }, ok ? L('✓ fits', '✓ встаёт') : tr(REASON[(c && c.reason) || 'none'] || REASON.none)));
    placeBtn.disabled = !ok;
    if (P[1].on) {
      const q = P[1];
      p2El.textContent = `P2 ⚒ ${tr(BC.PARTS[q.part].name)} · ${tr(BC.STYLES[q.style].name)} ${costText(BC.partCost(q.part, q.style))} — ${q.cur && q.cur.ok ? L('✓', '✓') : tr(REASON[(q.cur && q.cur.reason) || 'none'])}`;
    }
  }

  // ---- the cursor: where a player's next part goes
  const free = () => !!mainArea;
  function heroOf(p) { return p.n === 1 ? ctx.p1() : ctx.p2 ? ctx.p2() : null; }
  const quant = (yaw) => ((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4;
  // from a ray hit (mouse / tap): the cell in front of the face that was hit
  function cellFromHit(a, hit) {
    const n = hit.normal; const pnt = hit.point;
    const px = pnt.x + n.x * 0.06; const py = pnt.y + n.y * 0.06 + (n.y > 0.5 ? 0.02 : 0.03); const pz = pnt.z + n.z * 0.06;
    return BC.worldToCell(a.st, px, py, pz);
  }
  function computeCursor(p, dt) {
    const hh = heroOf(p);
    if (!hh || !mainArea) { p.cur = null; return; }
    const a = mainArea;
    const part = p.part; const P0 = BC.PARTS[part];
    let cell = null; let rot = 0; let mode = 'front';
    if (p.n === 1 && p.aim && performance.now() / 1000 - p.aimT < (touch() ? 30 : 2.5)) {
      // aimed with the mouse or a tap
      let hit = null;
      try { hit = W.raycast(p.aim.o, p.aim.d, 40); } catch { hit = null; }
      if (hit) {
        cell = cellFromHit(a, hit);
        mode = 'aim';
        rot = quant(ctx.camYaw());
        if (P0.edge && hit.normal.y > 0.5) {
          // a wall goes on the edge of the cell nearest to the point aimed at
          const c = BC.cellCentre(a.st, cell);
          const dx = hit.point.x - c[0]; const dz = hit.point.z - c[2];
          rot = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : (dz > 0 ? 0 : 2);
        }
      }
      if (touch() && hh && hit && hit.point.distanceTo(hh.body.pos) > 14) p.aim = null;
    }
    if (!cell) {
      const yaw = hh.yawVis ?? hh.yaw ?? 0;
      rot = quant(yaw);
      const here = BC.worldToCell(a.st, hh.body.pos.x, hh.body.pos.y + 0.05, hh.body.pos.z);
      const fx2 = [0, 1, 0, -1][rot]; const fz2 = [1, 0, -1, 0][rot];
      if (P0.edge) cell = here;
      else {
        // the cell a step ahead of the hero, or the next one when the hero still stands in it
        const ah = BC.worldToCell(a.st, hh.body.pos.x + fx2 * 1.5, hh.body.pos.y + 0.05, hh.body.pos.z + fz2 * 1.5);
        cell = ah[0] === here[0] && ah[2] === here[2] ? [here[0] + fx2, here[1], here[2] + fz2] : ah;
        if (heroBlocks(a, part, cell, rot)) cell = [cell[0] + fx2, cell[1], cell[2] + fz2];
      }
    }
    cell = [cell[0], cell[1] + p.dy, cell[2]];
    rot = (rot + p.rotOff) & 3;
    // over a hologram: take its turn (and, near one, its cell)
    if (a.st.blueprint) {
      const miss = BC.missing(a.st).filter((b) => b.part === part);
      const exact = miss.find((b) => b.cell[0] === cell[0] && b.cell[1] === cell[1] && b.cell[2] === cell[2]);
      const near = exact || miss.find((b) => Math.abs(b.cell[0] - cell[0]) + Math.abs(b.cell[2] - cell[2]) <= 1 && Math.abs(b.cell[1] - cell[1]) <= 1);
      if (near) { cell = near.cell.slice(); rot = near.rot; }
    }
    let why = BC.checkPlace(a.st, part, cell, rot, p.style);
    // in front of the hero, a taken spot moves the cursor up (stacking)
    if (mode === 'front' && why === 'occupied') {
      for (let up = 1; up <= 4; up++) {
        const c2 = [cell[0], cell[1] + up, cell[2]];
        const w2 = BC.checkPlace(a.st, part, c2, rot, p.style);
        if (w2 === 'occupied') continue;
        if (!w2 && !BC.tryPlace(a.st, part, c2, rot, p.style)) { cell = c2; why = ''; }
        break;
      }
    }
    if (!why && heroBlocks(a, part, cell, rot)) why = 'hero';
    if (!why) {
      // the support check solves the whole structure: only when something changed
      const key = `${cell}|${rot}|${part}|${p.style}|${a.st.rev}`;
      if (p.memo && p.memo.key === key) why = p.memo.why;
      else { why = BC.tryPlace(a.st, part, cell, rot, p.style); p.memo = { key, why }; }
    }
    if (!why && !wallet.can(BC.partCost(part, p.style))) why = 'materials';
    p.cur = { cell, rot, ok: !why, reason: why, mode };
  }
  // ghosts: a translucent copy of the part where it would go
  const ghostMat = [keep(new THREE.MeshBasicMaterial({ color: '#3ddc97', transparent: true, opacity: 0.38, depthWrite: false, toneMapped: false })),
    keep(new THREE.MeshBasicMaterial({ color: '#ff5f6d', transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false })),
    keep(new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.38, depthWrite: false, toneMapped: false }))];
  function paintGhost(p) {
    const show = p.on && p.cur && mainArea;
    if (!show) { if (p.ghost) p.ghost.visible = false; return; }
    const g = geoOf(p.part);
    if (!p.ghost || p.ghostPart !== p.part || p.ghost.geometry !== g.geo) {
      if (p.ghost) group.remove(p.ghost);
      p.ghost = new THREE.Mesh(g.geo, ghostMat[0]);
      p.ghost.renderOrder = 4;
      p.ghostPart = p.part;
      group.add(p.ghost);
    }
    p.ghost.visible = true;
    p.ghost.material = p.cur.ok ? (p.n === 2 ? ghostMat[2] : ghostMat[0]) : ghostMat[1];
    p.ghost.material.opacity = (p.cur.ok ? 0.32 : 0.22) + Math.sin(clock * 6) * 0.08;
    const lifted = BC.PARTS[p.part].prop && mainArea.st.occ.get(`F${p.cur.cell[0]},${p.cur.cell[1]},${p.cur.cell[2]}`) ? BC.SLAB : 0;
    partMatrix(mainArea, { cell: p.cur.cell, rot: p.cur.rot, lift: lifted }, M4, g.mat);
    M4.decompose(p.ghost.position, p.ghost.quaternion, p.ghost.scale);
  }

  // ---- actions
  function pick(p, id) { if (!allowed.includes(id)) return; p.part = id; if (p.n === 1) paintBar(); try { sfx.click?.(); } catch { /* ignore */ } }
  function cyclePart(p, d) { const i = allowed.indexOf(p.part); pick(p, allowed[(i + d + allowed.length) % allowed.length]); }
  function cycleStyle(p) { const i = BC.STYLE_IDS.indexOf(p.style); p.style = BC.STYLE_IDS[(i + 1) % BC.STYLE_IDS.length]; if (p.n === 1) paintBar(); }
  function rotate(p, d) { p.rotOff = (p.rotOff + d + 4) & 3; try { sfx.tone(520, 0.04, 'square', 0.02); } catch { /* ignore */ } }
  function lift(p, d) { p.dy = clamp(p.dy + d, -2, 6); }
  function place(p) {
    if (!p.on || p.cd > 0 || !mainArea) return;
    p.cd = 0.14;
    computeCursor(p, 0);
    const c = p.cur;
    if (!c || !c.ok) {
      try { sfx.tone(180, 0.08, 'square', 0.03); } catch { /* ignore */ }
      if (c) flash(tr(REASON[c.reason] || REASON.none));
      return;
    }
    const res = submit({ op: 'place', area: mainArea.id, part: p.part, cell: c.cell, rot: c.rot, style: p.style, by: 'p' + p.n });
    if (res.ok) {
      try { sfx.tone(392, 0.06, 'triangle', 0.04); sfx.tone(587, 0.07, 'triangle', 0.035, 0, 0.05); } catch { /* ignore */ }
      const w = BC.cellCentre(mainArea.st, c.cell);
      try { fx.dust?.(T0.set(w[0], w[1] + 0.1, w[2]).clone()); } catch { /* ignore */ }
    } else flash(tr(REASON[res.reason] || REASON.none));
  }
  function targetPart(p) {
    if (!mainArea) return null;
    const a = mainArea;
    if (p.n === 1 && p.aim && performance.now() / 1000 - p.aimT < (touch() ? 30 : 2.5)) {
      let hit = null;
      try { hit = W.raycast(p.aim.o, p.aim.d, 40); } catch { hit = null; }
      if (hit && hit.ref && hit.ref.build && hit.ref.area === a.id) return a.st.parts.get(hit.ref.bid) || null;
    }
    const c = p.cur;
    if (!c) return null;
    for (const s of BC.partSlots(p.part, c.cell, c.rot, true)) { const r = BC.partAt(a.st, s); if (r) return r; }
    // nearest part to the cursor cell
    let best = null; let bd = 9;
    for (const r of a.st.parts.values()) { const d = Math.abs(r.cell[0] - c.cell[0]) + Math.abs(r.cell[1] - c.cell[1]) * 0.5 + Math.abs(r.cell[2] - c.cell[2]); if (d < bd && d <= 1.5) { bd = d; best = r; } }
    return best;
  }
  function remove(p) {
    if (!p.on || p.cd > 0 || !mainArea) return;
    p.cd = 0.14;
    const r = targetPart(p);
    if (!r) { flash(tr(REASON.missing)); return; }
    const res = submit({ op: 'remove', area: mainArea.id, id: r.id, by: 'p' + p.n });
    if (res.ok) { try { sfx.tone(330, 0.06, 'square', 0.03); sfx.tone(220, 0.08, 'square', 0.03, 0, 0.05); } catch { /* ignore */ } } else flash(tr(REASON[res.reason] || REASON.missing));
  }
  let flashT = 0;
  function flash(text) { promptEl.textContent = text; promptEl.classList.add('on', 'warn'); flashT = 1.6; }
  function toggle(p, on = !p.on) {
    if (!free()) return;
    p.on = on;
    if (p.n === 1) {
      barEl.hidden = !on;
      view.classList.toggle('nrb-building', on);
      if (on) paintBar();
    } else p2El.hidden = !on;
    if (!on && p.ghost) p.ghost.visible = false;
    try { sfx.tone(on ? 660 : 440, 0.06, 'triangle', 0.03); } catch { /* ignore */ }
    joint?.onMode?.(p.n, on);
  }
  // the B key / BUILD button: build mode where you can build freely, the next blueprint part at a spot
  let holdB = [false, false]; let holdT = [0, 0];
  function buildKey(p, down) {
    holdB[p.n - 1] = down;
    if (!down) return;
    const s = nearSpot(heroOf(p));
    if (s) { buildSpotPart(s, p); holdT[p.n - 1] = 0.45; return; }
    if (free()) toggle(p);
  }
  // ---- spots
  function nearSpot(hh) {
    if (!hh) return null;
    for (const a of areas) {
      if (!a.spot || a.done) continue;
      const c = BC.cellCentre(a.st, a.spot.blueprint[0].cell);
      if (Math.hypot(hh.body.pos.x - c[0], hh.body.pos.z - c[2]) < 3.6 && Math.abs(hh.body.pos.y - c[1]) < 2.5) return a;
    }
    return null;
  }
  function spotStyle() {
    const have = getMats();
    const pref = [{ scrap: 'metal', crystal: 'crystal', timber: 'timber', ice: 'ice' }[biome], ...BC.STYLE_IDS];
    return (next) => pref.find((s) => wallet.can(BC.partCost(next.part, s))) || null;
  }
  function spotCost(a) {
    let c = {};
    for (const b of BC.missing(a.st)) c = BC.addCost(c, BC.partCost(b.part, { scrap: 'metal', crystal: 'crystal', timber: 'timber', ice: 'ice' }[biome]));
    return c;
  }
  function buildSpotPart(a, p) {
    const next = BC.missing(a.st)[0];
    if (!next) return;
    const style = spotStyle()(next);
    if (!style) { flash(L(`Not enough materials: ${costText(BC.partCost(next.part, 'metal'))} — break drones and crates, open caches.`, `Не хватает материалов: ${costText(BC.partCost(next.part, 'metal'))} — разбивай дронов и ящики, открывай тайники.`)); try { sfx.tone(180, 0.08, 'square', 0.03); } catch { /* ignore */ } return; }
    if (heroBlocks(a, next.part, next.cell, next.rot)) { flash(tr(REASON.hero)); return; }
    const res = submit({ op: 'place', area: a.id, part: next.part, cell: next.cell, rot: next.rot, style, by: 'p' + p.n });
    if (res.ok) {
      const w = BC.cellCentre(a.st, next.cell);
      try { fx.burst?.(T0.set(w[0], w[1] + 0.5, w[2]).clone(), GLOW[style], 18, 3); sfx.tone(440 + BC.missing(a.st).length * 60, 0.07, 'triangle', 0.04); } catch { /* ignore */ }
      paintHolo();
    } else if (res.reason !== 'routed') flash(tr(REASON[res.reason] || REASON.none));
  }
  function spotDone(a) {
    a.done = true;
    paintHolo();
    try { sfx.power?.(); } catch { /* ignore */ }
    ctx.banner?.(L('Built!', 'Построено!'), L('The way to the secret is open.', 'Путь к тайнику открыт.'));
  }
  function updateMarkers(dt) {
    for (const mk of markers) {
      mk.ring.visible = !mk.a.done;
      mk.beam.visible = !mk.a.done;
      mk.ring.scale.setScalar(1 + Math.sin(clock * 3) * 0.06);
      if (mk.taken) continue;
      mk.prize.rotation.y += dt * 1.5;
      mk.prize.position.y = mk.a.spot.reward.p[1] + 1.0 + Math.sin(clock * 2) * 0.12;
      for (const hh of heroes) {
        if (hh.alive === false) continue;
        const r = mk.a.spot.reward.p;
        if (Math.hypot(hh.body.pos.x - r[0], hh.body.pos.z - r[2]) < 1.3 && Math.abs(hh.body.pos.y - r[1]) < 1.6) { takeReward(mk); break; }
      }
    }
  }
  function takeReward(mk) {
    mk.taken = true;
    group.remove(mk.prize);
    const s = mk.a.spot; const R = s.reward;
    let gem = false;
    try { gem = !!(ctx.live && ctx.live()?.econ?.addDiamond?.(`B${s.level}:${s.id}`)); } catch { gem = false; }
    const coins = R.coins || 0;
    if (coins) { try { grant({ coins }); } catch { /* ignore */ } }
    if (R.mats) addMats(R.mats);
    const lore = R.lore && addLore(R.lore);
    try { fx.shockwave?.(new THREE.Vector3(R.p[0], R.p[1] + 0.1, R.p[2]), '#7dd3fc', 3); sfx.power?.(); } catch { /* ignore */ }
    const bits = [coins ? `◉ +${coins}` : '', gem ? '◆ +1' : '', R.mats ? costText(R.mats) : ''].filter(Boolean).join(' · ');
    ctx.banner?.(L('Secret found', 'Тайник найден'), bits);
    if (R.lore && LORE[R.lore]) ctx.later?.(() => ctx.toast?.(tr(LORE[R.lore]), 'info', 6500), lore ? 900 : 300);
  }

  // ---- input: keys (capture phase: build mode takes its keys before the game), mouse, taps
  const playing = () => ctx.mode() === 'play' && !ctx.paused();
  const P2KEYS = { Quote: 'toggle', ShiftRight: 'place', Slash: 'remove', Semicolon: 'rotate', BracketRight: 'part', BracketLeft: 'style', Equal: 'up', Minus: 'down' };
  function onKey(e) {
    if (disposed || e.altKey || e.ctrlKey || e.metaKey || !playing()) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const p1 = P[0]; const p2 = P[1];
    const coop = ctx.coop ? ctx.coop() : false;
    let used = false;
    if (e.code === 'KeyB') { if (!e.repeat) buildKey(p1, true); used = true; }
    else if (coop && P2KEYS[e.code] && (P2KEYS[e.code] === 'toggle' || p2.on || (e.code === 'ShiftRight' && nearSpot(heroOf(p2))))) {
      const k = P2KEYS[e.code];
      if (k === 'toggle') { if (!e.repeat) buildKey(p2, true); } else if (k === 'place') { if (!p2.on) buildSpotPart(nearSpot(heroOf(p2)), p2); else place(p2); } else if (k === 'remove') remove(p2); else if (k === 'rotate') rotate(p2, 1);
      else if (k === 'part') cyclePart(p2, 1); else if (k === 'style') cycleStyle(p2); else if (k === 'up') lift(p2, 1); else if (k === 'down') lift(p2, -1);
      used = true;
    } else if (p1.on) {
      if (e.code === 'KeyE' || e.code === 'Enter' && !coop) { place(p1); used = true; }
      else if (e.code === 'Delete' || e.code === 'Backspace') { remove(p1); used = true; }
      else if (e.code === 'KeyR') { rotate(p1, e.shiftKey ? -1 : 1); used = true; }
      else if (e.code === 'KeyQ') { cyclePart(p1, e.shiftKey ? -1 : 1); used = true; }
      else if (e.code === 'KeyT') { cycleStyle(p1); used = true; }
      else if (e.code === 'PageUp') { lift(p1, 1); used = true; }
      else if (e.code === 'PageDown') { lift(p1, -1); used = true; }
    } else if (e.code === 'KeyE' && bench && benchNear()) { openBench(); used = true; }
    if (used) { e.preventDefault(); e.stopImmediatePropagation(); }
  }
  function onKeyUp(e) {
    if (e.code === 'KeyB') holdB[0] = false;
    if (e.code === 'Quote' || e.code === 'ShiftRight') holdB[1] = false;
  }
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKeyUp, true);
  const NDC = new THREE.Vector3();
  function aimAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    NDC.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1, 0.5);
    NDC.unproject(camera);
    const o = camera.position.clone();
    P[0].aim = { o, d: NDC.clone().sub(o).normalize() };
    P[0].aimT = performance.now() / 1000;
  }
  let down = null;
  const onPDown = (e) => { if (!P[0].on) return; down = { x: e.clientX, y: e.clientY, t: performance.now(), b: e.button, touch: e.pointerType === 'touch' }; };
  const onPMove = (e) => { if (!P[0].on || e.pointerType === 'touch') return; aimAt(e.clientX, e.clientY); };
  const onPUp = (e) => {
    if (!P[0].on || !down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 350;
    const d = down; down = null;
    if (moved > 8 || !quick) return;
    aimAt(e.clientX, e.clientY);
    if (d.touch) return;                       // a tap aims; ✓ places
    if (d.b === 2) remove(P[0]); else if (d.b === 0) place(P[0]);
  };
  canvas.addEventListener('pointerdown', onPDown);
  canvas.addEventListener('pointermove', onPMove);
  canvas.addEventListener('pointerup', onPUp);
  const onPLeave = (e) => { if (e.pointerType !== 'touch') P[0].aim = null; };
  canvas.addEventListener('pointerleave', onPLeave);
  // gamepad buttons in build mode (game.js asks before it uses a button): Back/View toggles, X place, B take down,
  // Y next part, L3 material, d-pad ←→ turn, ↑↓ height
  function padButton(i, n = 1) {
    if (disposed || !playing()) return false;
    const p = P[n - 1];
    if (i === 8) { buildKey(p, true); return true; }
    if (!p.on) { if (i === 2 && nearSpot(heroOf(p))) { buildSpotPart(nearSpot(heroOf(p)), p); return true; } if (i === 2 && n === 1 && bench && benchNear()) { openBench(); return true; } return false; }
    if (i === 2) { place(p); return true; }
    if (i === 1) { remove(p); return true; }
    if (i === 3) { cyclePart(p, 1); return true; }
    if (i === 10) { cycleStyle(p); return true; }
    if (i === 14) { rotate(p, -1); return true; }
    if (i === 15) { rotate(p, 1); return true; }
    if (i === 12) { lift(p, 1); return true; }
    if (i === 13) { lift(p, -1); return true; }
    return false;
  }

  // ---- the workbench (hideout): joint missions and a material converter
  let bench = null;
  if (kind === 'hideout') bench = { panel: null };
  function benchNear() {
    const hh = ctx.p1();
    if (!hh || !mainArea) return false;
    for (const r of mainArea.st.parts.values()) {
      if (r.part !== 'bench') continue;
      const c = BC.cellCentre(mainArea.st, r.cell);
      if (Math.hypot(hh.body.pos.x - c[0], hh.body.pos.z - c[2]) < 2.6 && Math.abs(hh.body.pos.y - c[1]) < 1.6) return true;
    }
    return false;
  }
  function openBench() {
    if (!bench || bench.panel) return;
    const close = h('button', { class: 'g-btn g-btn--ghost', type: 'button' }, L('Close', 'Закрыть'));
    const list = h('div', { class: 'nrb-missions' });
    for (const m of ctx.missions ? ctx.missions() : []) {
      const b = h('button', { class: 'g-btn nrb-mission', type: 'button' }, h('b', null, tr(m.name)), h('small', null, tr(m.blurb)));
      b.addEventListener('click', () => { try { hub.game?.brief?.(m.key); } catch (err) { if (debug) console.warn(err); } });
      list.append(b);
    }
    const conv = h('div', { class: 'nrb-conv' });
    for (const m of BC.MAT_IDS) {
      const b = h('button', { class: 'g-btn nrb-convb', type: 'button' }, `${BC.MATS[m].icon} +1 ${tr(BC.MATS[m].short)}`);
      b.addEventListener('click', () => {
        const have = getMats();
        const from = BC.MAT_IDS.filter((x) => x !== m).sort((x, y) => (have[y] || 0) - (have[x] || 0))[0];
        if ((have[from] || 0) < 3) { flash(tr(REASON.materials)); return; }
        addMats({ [from]: -3, [m]: 1 });
        try { sfx.tone(700, 0.06, 'triangle', 0.03); } catch { /* ignore */ }
      });
      conv.append(b);
    }
    const panel = h('div', { class: 'nrb-panel', role: 'dialog', 'aria-label': L('Workbench', 'Верстак') },
      h('div', { class: 'nrb-panel-card' },
        h('p', { class: 'g-kicker' }, L('Workbench', 'Верстак')),
        h('h3', null, L('Joint missions', 'Совместные миссии')),
        h('p', { class: 'g-dim' }, L('Built for two: turn on 2P (C) or switch heroes yourself.', 'Для двоих: включи 2P (C) или переключай героев сам.')),
        list,
        h('h3', null, L('Recycle: 3 of your most plentiful → 1', 'Переработка: 3 самых многочисленных → 1')),
        conv,
        h('div', { class: 'g-actions' }, close)));
    close.addEventListener('click', () => closeBench());
    bench.panel = panel;
    view.append(panel);
    close.focus({ preventScroll: true });
  }
  function closeBench() { if (bench && bench.panel) { bench.panel.remove(); bench.panel = null; api0.stageFocus(); } }

  // ---- joint missions
  let joint = null;
  if (cfg && cfg.kind === 'mission') {
    try { joint = createJoint({ ...ctx, build: null }, ctl()); } catch (err) { console.warn('Neon Rift: joint mission off', err); joint = null; }
  }
  function ctl() {
    return {
      get area() { return mainArea; }, areas, submit, apply, addMats, getMats, spawnDrop, flash, group, keep, toggle: (n, on) => toggle(P[n - 1], on),
      player: (n) => P[n - 1], redraw: () => { drawRev = -1; }, partWorld: (r) => BC.cellCentre(mainArea.st, r.cell),
    };
  }

  // ---- every frame
  let lastHint = '';
  function update(dt, t) {
    if (disposed) return;
    clock = t;
    if (!asset.geos && asset.glb === null) loadParts();
    const rev = areas.reduce((s, a) => s + a.st.rev, 0);
    if (rev !== drawRev) redraw();
    if (asset.geos && !drawnWithModels) { drawnWithModels = true; for (const [, m] of styleMats) m.dispose(); styleMats.clear(); for (const [, m] of meshes) { group.remove(m); m.dispose(); } meshes.clear(); for (const [, m] of doorMeshes) { group.remove(m); m.dispose(); } doorMeshes.clear(); redraw(); paintHolo(); for (const p of P) { if (p.ghost) { group.remove(p.ghost); p.ghost = null; } } }
    if (doors.length) paintDoors(false);
    if (pedestals.length) paintTrophies(t);
    updateFallers(dt);
    updateDrops(dt);
    updateCaches();
    updateMarkers(dt);
    if (saveT > 0) { saveT -= dt; if (saveT <= 0) saveHideout(); }
    const coop = ctx.coop ? ctx.coop() : false;
    if (!coop && P[1].on) toggle(P[1], false);
    for (const p of P) {
      p.cd = Math.max(0, p.cd - dt);
      if (p.on && playing()) computeCursor(p, dt);
      paintGhost(p);
      // holding B at a spot keeps building
      const k = p.n - 1;
      if (holdB[k] && !p.on) { holdT[k] -= dt; if (holdT[k] <= 0) { const s = nearSpot(heroOf(p)); if (s) buildSpotPart(s, p); holdT[k] = 0.32; } }
    }
    if (P[0].on || P[1].on) paintInfo();
    // the prompt: what B or E does here
    flashT = Math.max(0, flashT - dt);
    if (flashT <= 0) {
      const hh = ctx.p1();
      const s = nearSpot(hh);
      let text = '';
      const tb = touch();
      if (s && !P[0].on) {
        const left = BC.missing(s.st).length;
        text = L(`${tb ? '⚒' : 'B'} build here — ${left} part${left > 1 ? 's' : ''} · ${costText(spotCost(s))}`, `${tb ? '⚒' : 'B'} — строить здесь: деталей ${left} · ${costText(spotCost(s))}`);
      } else if (bench && !P[0].on && benchNear()) text = L(`${tb ? '⚒' : 'E'} workbench — missions and recycling`, `${tb ? '⚒' : 'E'} — верстак: миссии и переработка`);
      else if (pedestals.length && !P[0].on && hh && (text = trophyNear(hh))) { /* a trophy's name */ }
      else if (free() && !P[0].on && kind === 'hideout') text = tb ? L('⚒ build mode', '⚒ — режим стройки') : L('B build mode', 'B — режим стройки');
      if (text !== lastHint) { lastHint = text; promptEl.textContent = text; promptEl.classList.toggle('on', !!text); promptEl.classList.remove('warn'); }
      buildBtn.hidden = !(touch() && (free() || s || (bench && benchNear())));
      buildBtn.classList.toggle('on', P[0].on);
    }
    if (matsShowT > 0) { matsShowT -= dt; matsEl.classList.toggle('show', matsShowT > 0); }
    else if (kind === 'spots' && nearSpot(ctx.p1())) matsEl.classList.add('show');
    else if (kind === 'level' || kind === 'spots') matsEl.classList.remove('show');
    if (joint) { try { joint.update(dt, t); } catch (err) { if (debug) console.warn(err); } }
  }
  let drawnWithModels = false;
  loadParts().then(() => { /* the next frame redraws with the models */ });
  paintHolo();

  const B = {
    kind, areas, joint: () => joint,
    get on() { return P[0].on; },
    isOn: (n = 1) => P[n - 1].on,
    update, events, padButton, apply, submit,
    // tests and the online layer
    snapshot: () => ({ areas: areas.map((a) => ({ id: a.id, layout: BC.serialize(a.st), done: !!a.done })), mats: getMats(), mission: joint ? joint.state() : null }),
    load(snap) {
      if (!snap || !Array.isArray(snap.areas)) return false;
      for (const s of snap.areas) {
        const a = areaById(s.id);
        if (!a) continue;
        for (const r of a.st.parts.values()) dropSolids(a, r.id);
        BC.deserialize(a.st, s.layout);
        for (const r of a.st.parts.values()) addSolids(a, r);
        a.done = !!s.done;
      }
      if (snap.mission && joint) joint.load?.(snap.mission);
      paintHolo();
      return true;
    },
    state: () => ({ kind, areas: areas.map((a) => ({ id: a.id, parts: a.st.parts.size, hash: BC.hash(a.st), done: !!a.done, missing: a.st.blueprint ? BC.missing(a.st).length : null })),
      p1: { on: P[0].on, part: P[0].part, style: P[0].style, cur: P[0].cur }, p2: { on: P[1].on, part: P[1].part, style: P[1].style, cur: P[1].cur },
      mats: getMats(), drops: drops.length, caches: caches.filter((c) => !c.taken).length, models: !!asset.geos, meshes: meshes.size, fallers: fallers.length,
      textured: [...styleMats].filter(([, m]) => !!m.map).map(([k]) => k), styles: [...styleMats.keys()],
      draw: [...meshes.values()].reduce((a, m) => a + (m.count ? 1 : 0), 0),
      mission: joint ? joint.state() : null }),
    debug: { P, toggle: (n, on) => toggle(P[n - 1], on), pick: (n, id) => pick(P[n - 1], id), style: (n, s) => { P[n - 1].style = s; paintBar(); }, rotate: (n, d) => rotate(P[n - 1], d), lift: (n, d) => lift(P[n - 1], d),
      place: (n) => place(P[n - 1]), remove: (n) => remove(P[n - 1]), aim: aimAt, spawnDrop: (m, k, x, y, z) => spawnDrop(m, k, new THREE.Vector3(x, y, z)), buildKey: (n) => buildKey(P[n - 1], true), openBench, closeBench, nearSpot: () => !!nearSpot(ctx.p1()) },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (hub.current === B) hub.current = null;
      if (saveT > 0) saveHideout();
      window.removeEventListener('neonrift:lang', onLang);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKeyUp, true);
      canvas.removeEventListener('pointerdown', onPDown);
      canvas.removeEventListener('pointermove', onPMove);
      canvas.removeEventListener('pointerup', onPUp);
      canvas.removeEventListener('pointerleave', onPLeave);
      try { joint?.dispose(); } catch { /* ignore */ }
      for (const a of areas) for (const r of a.st.parts.values()) dropSolids(a, r.id);
      for (const [, m] of meshes) m.dispose();
      for (const [, m] of doorMeshes) m.dispose();
      for (const m of Object.values(dropMeshes)) m.dispose();
      trophyMesh.dispose(); holoMesh.dispose();
      for (const [, m] of styleMats) m.dispose();
      for (const o of disposables) { try { o.dispose(); } catch { /* ignore */ } }
      group.removeFromParent();
      group.clear();
      for (const el of [matsEl, promptEl, barEl, p2El, buildBtn]) el.remove();
      closeBench();
    },
  };
  hub.current = B;
  return B;
}
