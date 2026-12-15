// VERAQIS Play — NEON RIFT: enterable buildings (buildings.js).
// Unique buildings modelled and baked in Blender (_dev/buildings/*.py → buildings/<id>/<id>.gltf + JPEG atlas) stand
// beside a level's floors with their doors on them: walk in, look around, find coins, a note and now and then the
// level's hidden diamond. Nothing in them is ever a way around a puzzle (each sits off the route, its roof out of reach).
//   prepBuildings(def, index) — before buildWorld: the walls, floors and furniture as static solids (def.solids, which
//     world.js collides with but does not draw), coins added, the hidden diamond moved inside where a building asks.
//   createBuildings(ctx) — after the world is up: loads each building's glTF (lazily, once per level), the materials
//     (baked light in the emissive map, the sky-visibility AO also dims the sun indoors), one shared interior lamp,
//     the cut-away: while the active hero is inside, the roof and upper storey dissolve top-down and the walls on the
//     camera's side drop to a metre (the cut faces drawn as a dark section), and camera rays pass through them.
// Draw calls per building: BODY + SHELL + GLASS (+ rotating parts); outside a building nothing is cut.
import * as THREE from '../vendor/three.min.js';
import { tr } from './i18n.js';
import { LEVELS } from './levels.js';
import { BUILDING_DATA } from './buildings/data.js';

const BASE = new URL('./buildings/', import.meta.url).href;
// ?debug&nobld leaves them out (to measure what they cost)
const OFF = (() => { try { const q = new URLSearchParams(window.location.search); return q.has('debug') && q.has('nobld'); } catch { return false; } })();
const T = (en, ru) => ({ en, ru });

// where they stand, by the level's English name. p = local origin (the floor top at the footprint centre) in world
// coordinates, yaw in quarter turns (the entrance faces local -Z), gem = the level's hidden diamond moves inside,
// note = the lore note on the spot named 'note'.
export const PLACE = {
  'Rooftop Run': [{
    id: 'arcade', p: [12, 0, 3], yaw: Math.PI / 2, gem: true,
    note: T('Taped to the till: “Back in five minutes. Do NOT climb the claw machine. Yes, I know about the crates. — Dot”',
      'Приклеено к кассе: «Вернусь через пять минут. На автомат с игрушками НЕ лазить. Да, про ящики я знаю. — Дот»'),
  }],
  'Fox in the Wires': [{
    id: 'noodle', p: [15.5, 0, 32.5], yaw: Math.PI / 2, gem: true,
    note: T('A note by the till: “Since the sky cracked, the broth hums at night. Still the best noodles above the clouds. The pantry hatch is for the cat. — Mo”',
      'Записка у кассы: «С тех пор как треснуло небо, бульон по ночам гудит. Всё равно лучшая лапша над облаками. Лаз в кладовку — для кошки. — Мо»'),
  }],
  'Magma Works': [{
    id: 'forge', p: [9.75, 0, 0], yaw: Math.PI / 2,
    note: T('Shift log, day 3001: the furnaces get hungrier every night. And whoever keeps stashing coins behind the boiler vent — I know it’s a fox.',
      'Журнал смены, день 3001: печи с каждой ночью всё прожорливее. А кто прячет монеты за решёткой котельной — я знаю, что это лиса.'),
  }],
  'Updraft': [{
    id: 'observatory', p: [12, 0, 0], yaw: Math.PI / 2, gem: true,
    note: T('The astronomer’s log: “Night 212. The island drifted another metre east. The stars don’t mind — they are still where I left them. The good stuff is on the top shelf.”',
      'Журнал астронома: «Ночь 212. Остров отнесло ещё на метр к востоку. Звёздам всё равно — они там же, где я их оставил. Самое ценное — на верхней полке.»'),
  }],
  'The Sunken Foundry': [{
    id: 'pumphouse', p: [0, 0, -10.5], yaw: Math.PI,
    note: T('Keeper’s log: forty years these pumps have kept the Foundry from sinking. If the wheel stops, wake me. The sump under the engine is too tight for anyone but the fox — I left her a tip.',
      'Журнал смотрителя: сорок лет эти насосы не дают Литейной утонуть. Если колесо встанет — будите меня. В колодец под машиной пролезет только лиса — я оставил ей на чай.'),
  }],
  'The Maw': [{
    id: 'tram', p: [-6.75, 0, 0], yaw: -Math.PI / 2,
    note: T('Scratched into the workbench: “Line 17 never came back up. Neither did I. It’s quiet down here, mostly. The head is for a friend — he just needs a body.”',
      'Нацарапано на верстаке: «Семнадцатый маршрут так и не поднялся обратно. Я тоже. Здесь тихо — почти всегда. Голова — для друга, осталось собрать ему тело.»'),
  }],
  'Prism Labs': [{
    id: 'lab', p: [10, 0, 1], yaw: Math.PI / 2, gem: true,
    note: T('Lab log 7: specimen R-12 hums in E minor. We sealed the sample vault; only the air duct is open, and nothing bigger than a fox fits through it.',
      'Лабораторный журнал, запись 7: образец R-12 гудит в ми миноре. Хранилище образцов запечатано, открыт только воздуховод — пролезет разве что лиса.'),
  }],
  'Containment Breach': [{
    id: 'vault', p: [9.5, 0, -1.5], yaw: Math.PI / 2,
    note: T('Sticky note on the console: “Do not unplug the crystal. Do not reboot the crystal. Do not ask the crystal questions. — Admin”',
      'Стикер на пульте: «Кристалл не выключать. Кристалл не перезагружать. Кристаллу вопросов не задавать. — Админ»'),
  }],
  'Aurora Glacier': [{
    id: 'polar', p: [9.25, 0, -0.5], yaw: Math.PI / 2, gem: true,
    note: T('Research log, day 41: the aurora sings when the rift shard is near. Core sample nine is warm. I hid the strange stone up on my bunk, where nobody looks.',
      'Журнал исследований, день 41: когда осколок разлома рядом, сияние поёт. Керн номер девять тёплый. Странный камень я спрятала на верхней койке — туда никто не смотрит.'),
  }],
  'The Relay Station': [{
    id: 'radiohut', p: [-9, 0, 0], yaw: -Math.PI / 2,
    note: T('Logbook: 03:12 — the signal again. Not morse. Not music. Coming from under the glacier. Told base. Base said “go to sleep”.',
      'Вахтенный журнал: 03:12 — снова сигнал. Не морзянка. Не музыка. Идёт из-под ледника. Доложил на базу. База сказала: «Спи давай».'),
  }],
  'Cascade Ridge': [{
    id: 'mill', p: [10, 0, 0], yaw: Math.PI / 2,
    note: T('Pinned to the workbench: “The falls turn the wheel, the wheel turns the stones, the stones feed the valley. Simple. Keep your paws out of the hopper.”',
      'Приколото к верстаку: «Водопад крутит колесо, колесо крутит жернова, жернова кормят долину. Всё просто. Лапы из бункера убрать.»'),
  }],
  'Storm Pass': [{
    id: 'cottage', p: [-8.25, 0, 0.5], yaw: -Math.PI / 2,
    note: T('A letter on the table: “The storm brought the sheep in again. She sleeps by the fire now and will not leave. I have stopped arguing.”',
      'Письмо на столе: «Буря опять загнала овцу в дом. Теперь она спит у очага и уходить не собирается. Я перестала спорить.»'),
  }],
};

const q3 = (v) => Math.round(v * 1000) / 1000;
// local [x, y, z] -> world, for a placement (yaw: three.js rotation.y)
function toWorld(pl, p) {
  const c = Math.cos(pl.yaw || 0); const s = Math.sin(pl.yaw || 0);
  return [q3(pl.p[0] + p[0] * c + p[2] * s), q3(pl.p[1] + p[1]), q3(pl.p[2] - p[0] * s + p[2] * c)];
}
function boxWorld(pl, b) {
  const a = toWorld(pl, [b[0], b[1], b[2]]); const z = toWorld(pl, [b[3], b[4], b[5]]);
  const lo = [Math.min(a[0], z[0]), Math.min(a[1], z[1]), Math.min(a[2], z[2])];
  const hi = [Math.max(a[0], z[0]), Math.max(a[1], z[1]), Math.max(a[2], z[2])];
  return { lo, hi };
}

export function levelBuildings(index) {
  const lv = LEVELS[index];
  const name = lv && lv.name && lv.name.en;
  return (name && PLACE[name]) || [];
}

// ---------------------------------------------------------------- level data
export function prepBuildings(def, index) {
  if (!def || def.arena || OFF) return def;
  const list = levelBuildings(index).filter((pl) => BUILDING_DATA[pl.id]);
  if (!list.length) return def;
  const out = { ...def, solids: (def.solids || []).slice(), coins: (def.coins || []).slice(), diamonds: (def.diamonds || []).map((d) => ({ ...d })), buildings: [] };
  list.forEach((pl, k) => {
    const D = BUILDING_DATA[pl.id];
    const solids = [];
    for (const c of D.cols) {
      const { lo, hi } = boxWorld(pl, c);
      const s = { p: [q3((lo[0] + hi[0]) / 2), q3((lo[1] + hi[1]) / 2), q3((lo[2] + hi[2]) / 2)], s: [q3(hi[0] - lo[0]), q3(hi[1] - lo[1]), q3(hi[2] - lo[2])], bld: k, noCam: false };
      out.solids.push(s);
      solids.push(s);
    }
    const sp = D.spots || {};
    for (const c of sp.coins || []) out.coins.push(toWorld(pl, c));
    if (pl.gem && sp.gem && sp.gem.length) {
      const d = out.diamonds.find((x) => x.kind === 'hidden');
      if (d) d.p = toWorld(pl, sp.gem[0]);
    }
    out.buildings.push({ id: pl.id, p: pl.p.slice(), yaw: pl.yaw || 0, solids, note: pl.note || null, k });
  });
  return out;
}

// ---------------------------------------------------------------- materials
// The sky-visibility AO (ORM red) also dims the sun and the key light: indoors the roof is overhead even when it
// is cut away. Each building has its own lamp, computed in its shader (the three.js subset has no point lights):
// a warm interior light that also reaches the heroes' side of the furniture, flickering a little.
const SHADE = `#include <aomap_fragment>
#ifdef USE_AOMAP
	float nrSky = smoothstep( 0.2, 0.78, ambientOcclusion );
	reflectedLight.directDiffuse *= nrSky;
	reflectedLight.directSpecular *= nrSky;
#endif
	{
		vec3 nrL = uNrLampPos - geometryPosition;
		float nrD = length( nrL );
		nrL /= max( nrD, 1e-3 );
		float nrA = pow( saturate( 1.0 - pow( nrD / uNrLampDist, 4.0 ) ), 2.0 ) / max( nrD * nrD, 0.3 );
		reflectedLight.directDiffuse += BRDF_Lambert( material.diffuseColor ) * uNrLampCol * ( saturate( dot( normal, nrL ) ) * nrA );
	}`;
const LAMP_FS = `uniform vec3 uNrLampPos;
uniform vec3 uNrLampCol;
uniform float uNrLampDist;
`;
const CUT_VS = `#ifndef USE_UV1
attribute vec2 uv1;
#endif
varying float vNrSide;
varying float vNrY;
void main() {`;
const CUT_FS = `uniform vec4 uNrCut;
uniform float uNrRoof;
uniform vec3 uNrPoche;
varying float vNrSide;
varying float vNrY;
void main() {
	{
		float s = floor( vNrSide );
		float c = s < 0.5 ? 1e5 : s < 1.5 ? uNrCut.x : s < 2.5 ? uNrCut.y : s < 3.5 ? uNrCut.z : s < 4.5 ? uNrCut.w : s < 5.5 ? uNrRoof
			: s < 6.5 ? min( uNrCut.x, uNrCut.y ) : s < 7.5 ? min( uNrCut.y, uNrCut.z ) : s < 8.5 ? min( uNrCut.z, uNrCut.w ) : min( uNrCut.w, uNrCut.x );
		if ( vNrY > c ) discard;
	}`;

function patch(m, U, cut, glass) {
  m.onBeforeCompile = (sh) => {
    if (!glass) {
      sh.uniforms.uNrLampPos = U.lampPos; sh.uniforms.uNrLampCol = U.lampCol; sh.uniforms.uNrLampDist = U.lampDist;
      sh.fragmentShader = LAMP_FS + sh.fragmentShader.replace('#include <aomap_fragment>', SHADE);
    }
    if (cut) {
      sh.uniforms.uNrCut = U.cut; sh.uniforms.uNrRoof = U.roof; sh.uniforms.uNrPoche = U.poche;
      sh.vertexShader = sh.vertexShader.replace('void main() {', CUT_VS)
        .replace('#include <project_vertex>', '#include <project_vertex>\n\tvNrSide = uv1.x * 16.0;\n\tvNrY = ( modelMatrix * vec4( transformed, 1.0 ) ).y;');
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', CUT_FS)
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n\tif ( ! gl_FrontFacing ) gl_FragColor = vec4( uNrPoche, 1.0 );');
    }
  };
  m.customProgramCacheKey = () => `nrbld-${glass ? 'glass' : 'solid'}${cut ? '-cut' : ''}`;
  m.needsUpdate = true;
  return m;
}

const POCHE = { neon: '#17121f', crystal: '#151a2a', sky: '#3a3530', lava: '#1a0d0a', abyss: '#0b1416', lab: '#2a3440', ice: '#1d2b3a', falls: '#26302a' };
const GLASS = { neon: '#8fd8ff', lab: '#bfefff', ice: '#cdf3ff', lava: '#ffb27a', abyss: '#8ff5e0', falls: '#d6f0ff', sky: '#cfe8ff' };

// ---------------------------------------------------------------- runtime
export function createBuildings({ def, W, R, scene, camera, heroes, api = null, toast = null, debug = false } = {}) {
  const list = Array.isArray(def && def.buildings) ? def.buildings : [];
  if (!list.length || !scene) return null;
  const group = new THREE.Group();
  group.name = 'buildings';
  scene.add(group);
  const own = [];
  const keep = (x) => { own.push(x); return x; };
  const theme = def.theme || 'neon';
  let disposed = false;
  let quality = (R && R.quality) || 'high';
  const loader = new THREE.GLTFLoader();
  const V = new THREE.Vector3();
  const L = new THREE.Vector3();
  const blds = list.map((pl) => {
    const D = BUILDING_DATA[pl.id];
    const root = new THREE.Group();
    root.name = 'building:' + pl.id;
    root.position.set(pl.p[0], pl.p[1], pl.p[2]);
    root.rotation.y = pl.yaw;
    root.updateMatrixWorld(true);
    group.add(root);
    const inside = D.inside || [];
    const top = Math.max(...D.cols.map((c) => c[4]));
    const ceil = inside.length ? Math.max(...inside.map((b) => b[4])) : top;
    const b = {
      pl, D, root, loaded: false, inside: false, k: 0, top, ceil, inv: root.matrixWorld.clone().invert(),
      U: { cut: { value: new THREE.Vector4(1e5, 1e5, 1e5, 1e5) }, roof: { value: 1e5 }, poche: { value: new THREE.Color(POCHE[theme] || POCHE.neon) },
        lampPos: { value: new THREE.Vector3() }, lampCol: { value: new THREE.Color(0, 0, 0) }, lampDist: { value: (D.light && D.light.distance) || 9 } },
      cut: [ceil + 0.5, ceil + 0.5, ceil + 0.5, ceil + 0.5], roof: top + 0.6, shell: null, glass: null, mats: null, anims: [], noteShown: false, note: null,
      lampAt: D.light ? new THREE.Vector3(...D.light.p).applyMatrix4(root.matrixWorld) : root.position.clone().setY(pl.p[1] + 2.4),
      centre: new THREE.Vector3(),
    };
    // the footprint centre (for the lamp and distance checks)
    const lo = [Infinity, Infinity]; const hi = [-Infinity, -Infinity];
    for (const s of pl.solids) { lo[0] = Math.min(lo[0], s.p[0] - s.s[0] / 2); hi[0] = Math.max(hi[0], s.p[0] + s.s[0] / 2); lo[1] = Math.min(lo[1], s.p[2] - s.s[2] / 2); hi[1] = Math.max(hi[1], s.p[2] + s.s[2] / 2); }
    b.centre.set((lo[0] + hi[0]) / 2, pl.p[1] + 1.5, (lo[1] + hi[1]) / 2);
    b.foot = { x0: lo[0], x1: hi[0], z0: lo[1], z1: hi[1] };
    if (pl.note && D.spots && D.spots.note) b.note = new THREE.Vector3(...toWorld(pl, D.spots.note[0]));
    loader.load(BASE + D.file, (gltf) => { if (!disposed) setup(b, gltf); }, undefined, (err) => console.warn('Neon Rift: building', pl.id, err));
    return b;
  });

  function setup(b, gltf) {
    const sceneG = gltf.scene;
    let base = null;
    const meshes = [];
    sceneG.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) {
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      keep(o.geometry);
      if (/^GLASS/.test(o.name)) { b.glass = o; keep(m); continue; }
      if (!base && m) base = m;
      o.castShadow = true; o.receiveShadow = true;
      o.onBeforeRender = lampView;
      o.userData.nrB = b;
      if (/^SHELL/.test(o.name)) b.shell = o;
      if (/^INT/.test(o.name)) b.int = o;
      if (/^ANIM_/.test(o.name)) b.anims.push(o);
    }
    if (!base) return;
    for (const tex of [base.map, base.normalMap, base.emissiveMap, base.aoMap, base.roughnessMap, base.metalnessMap]) if (tex) { keep(tex); tex.anisotropy = 4; }
    base.emissive.set('#ffffff');
    base.emissiveIntensity = b.D.emissive || 1.6;
    base.envMapIntensity = 0.7;
    keep(base);
    const cut = keep(patch(base.clone(), b.U, true, false));
    cut.side = THREE.DoubleSide;
    patch(base, b.U, false, false);
    const gtint = GLASS[theme] || '#a8dcff';
    const glass = keep(patch(new THREE.MeshStandardMaterial({ color: gtint, roughness: 0.04, metalness: 0.15, transparent: true, opacity: 0.24, depthWrite: false, envMapIntensity: 1.4 }), b.U, false, true));
    const glassCut = keep(patch(glass.clone(), b.U, true, true));
    if (b.glass) { b.glass.material = glass; b.glass.renderOrder = 2; b.glass.castShadow = false; }
    b.mats = { base, cut, glass, glassCut };
    b.root.add(sceneG);
    b.loaded = true;
    // compile the cut-away variants now, not on the first step inside
    try {
      const warm = new THREE.Group();
      if (b.shell) warm.add(new THREE.Mesh(b.shell.geometry, cut));
      if (b.glass) warm.add(new THREE.Mesh(b.glass.geometry, glassCut));
      warm.position.copy(b.root.position);
      R.renderer.compile(warm, camera, scene);
    } catch { /* compiles on first use instead */ }
  }

  // the decor props (decor.js) that landed inside a building or in front of its doors: gone
  function clearDecor() {
    const dg = scene.getObjectByName('decor');
    if (!dg) return;
    const M4 = new THREE.Matrix4(); const P = new THREE.Vector3(); const Q = new THREE.Quaternion(); const S = new THREE.Vector3();
    const doors = [];
    for (const b of blds) for (const d of (b.D.doors || [])) doors.push(new THREE.Vector3(...toWorld(b.pl, d)));
    for (const im of dg.children) {
      if (!im.isInstancedMesh) continue;
      let dirty = false;
      const n = im.userData.full || im.count;
      for (let i = 0; i < n; i++) {
        im.getMatrixAt(i, M4);
        M4.decompose(P, Q, S);
        const hit = blds.some((b) => P.x > b.foot.x0 - 0.5 && P.x < b.foot.x1 + 0.5 && P.z > b.foot.z0 - 0.5 && P.z < b.foot.z1 + 0.5 && P.y > b.pl.p[1] - 1 && P.y < b.pl.p[1] + b.top)
          || doors.some((d) => Math.abs(d.y - P.y) < 1.5 && (d.x - P.x) ** 2 + (d.z - P.z) ** 2 < 2.4 * 2.4);
        if (!hit) continue;
        M4.compose(P, Q, S.setScalar(0));
        im.setMatrixAt(i, M4);
        dirty = true;
      }
      if (dirty) im.instanceMatrix.needsUpdate = true;
    }
  }
  try { clearDecor(); } catch (err) { if (debug) console.warn(err); }

  // a soft glow over a note nobody has read yet
  const glowTex = keep((() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'); const g = c.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, 'rgba(255,244,200,1)'); g.addColorStop(0.35, 'rgba(255,214,140,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); })());
  const glowMat = keep(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: '#ffe2a8' }));
  for (const b of blds) {
    if (!b.note) continue;
    const s = new THREE.Sprite(glowMat);
    s.position.copy(b.note).add(V.set(0, 0.12, 0));
    s.scale.setScalar(0.55);
    group.add(s);
    b.glow = s;
  }

  // the lamp in view space, set as each building mesh is drawn (so it matches the camera of that very frame)
  const LV = new THREE.Vector3();
  function lampView(renderer, sc, cam) {
    const b = this.userData.nrB;
    if (b) b.U.lampPos.value.copy(LV.copy(b.lampAt).applyMatrix4(cam.matrixWorldInverse));
  }
  const approach = (cur, tgt, rate, dt) => cur + (tgt - cur) * (1 - Math.exp(-rate * dt));
  function activeHero() { for (const hh of heroes || []) if (hh.active) return hh; return heroes && heroes[0]; }

  function update(dt, clock) {
    if (disposed) return;
    const hh = activeHero();
    const pos = hh && hh.body ? hh.body.pos : null;
    for (const b of blds) {
      // hero and camera in the building's frame
      let inside = false;
      if (pos) {
        L.copy(pos).applyMatrix4(b.inv);
        const m = b.inside ? 0.3 : -0.12;            // hysteresis: in a little way to count, out a little way to leave
        for (const v of b.D.inside) if (L.x > v[0] - m && L.x < v[3] + m && L.z > v[2] - m && L.z < v[5] + m && L.y > v[1] - 0.6 && L.y < v[4] + 0.2) { inside = true; break; }
      }
      if (inside !== b.inside) {
        b.inside = inside;
        for (const s of b.pl.solids) s.noCam = inside;
      }
      b.k = approach(b.k, inside ? 1 : 0, 7, dt);
      if (!b.loaded) continue;
      // furniture far away is not worth its draw call
      if (b.int) b.int.visible = camera.position.distanceTo(b.centre) < 34;
      // the cut-away
      V.copy(camera.position).applyMatrix4(b.inv);
      const box = b.D.bound || b.D.inside[0];
      const fy = b.pl.p[1];
      const lowCut = fy + 1.0;
      const want = [
        inside && V.z > box[5] - 0.3, inside && V.x > box[3] - 0.3, inside && V.z < box[2] + 0.3, inside && V.x < box[0] + 0.3,
      ];
      let any = false;
      for (let i = 0; i < 4; i++) {
        const tgt = want[i] ? lowCut : fy + b.ceil + 0.5;
        b.cut[i] = approach(b.cut[i], tgt, 9, dt);
        if (b.cut[i] < fy + b.ceil + 0.2) any = true;
      }
      b.roof = approach(b.roof, inside ? fy - 2 : fy + b.top + 0.6, inside ? 6 : 4, dt);
      if (b.roof < fy + b.top + 0.3) any = true;
      const U = b.U;
      U.cut.value.set(b.cut[0] < fy + b.ceil + 0.2 ? b.cut[0] : 1e5, b.cut[1] < fy + b.ceil + 0.2 ? b.cut[1] : 1e5, b.cut[2] < fy + b.ceil + 0.2 ? b.cut[2] : 1e5, b.cut[3] < fy + b.ceil + 0.2 ? b.cut[3] : 1e5);
      U.roof.value = b.roof < fy + b.top + 0.3 ? b.roof : 1e5;
      if (b.shell) b.shell.material = any ? b.mats.cut : b.mats.base;
      if (b.glass) b.glass.material = any ? b.mats.glassCut : b.mats.glass;
      for (const a of b.anims) {
        const spec = (b.D.anims || {})[a.name.slice(5)] || {};
        a.rotation[spec.axis || 'x'] += (spec.speed || 0.6) * dt;
        // a part on the roof or on a wall goes with it while that is cut away
        if (spec.side === 5) a.visible = U.roof.value > 1e4;
        else if (spec.side >= 1 && spec.side <= 4) a.visible = U.cut.value.getComponent(spec.side - 1) > 1e4;
      }
      // the lore note
      if (b.note && !b.noteShown && pos && Math.abs(pos.y - b.note.y) < 1.8 && (pos.x - b.note.x) ** 2 + (pos.z - b.note.z) ** 2 < 1.7 * 1.7) {
        b.noteShown = true;
        if (b.glow) b.glow.visible = false;
        const text = tr(b.pl.note);
        try { if (toast && api) toast(api.toasts, text, 'info', Math.min(9000, 3000 + text.length * 45)); } catch { /* ignore */ }
      }
      if (b.glow && b.glow.visible) b.glow.material.opacity = 0.55 + 0.35 * Math.sin(clock * 3);
    }
    // each building's lamp: on while a hero is near, full inside, a slight flicker
    for (const b of blds) {
      if (!b.loaded || !b.D.light) continue;
      const Lt = b.D.light;
      const d = pos ? b.centre.distanceTo(pos) : Infinity;
      const near = Math.min(1, Math.max(0, (20 - d) / 8));
      const fl = 1 + 0.06 * Math.sin(clock * 13.1 + b.pl.k) * Math.sin(clock * 7.3);
      const k = quality === 'low' ? 0 : (Lt.intensity || 6) * (0.35 + 0.65 * b.k) * near * fl;
      b.U.lampCol.value.set(Lt.color || '#ffb478').multiplyScalar(k);
    }
  }

  return {
    group,
    update,
    setQuality(qv) { quality = qv; },
    state: () => blds.map((b) => ({ id: b.pl.id, loaded: b.loaded, inside: b.inside, k: +b.k.toFixed(2), cut: b.cut.map((v) => +v.toFixed(2)), roof: +b.roof.toFixed(2), note: b.noteShown, shell: b.shell ? (b.shell.material === b.mats.cut ? 'cut' : 'base') : null })),
    stats: () => {
      let tris = 0; let calls = 0;
      for (const b of blds) b.root.traverse((o) => { if (o.isMesh && o.visible) { calls++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
      return { buildings: blds.length, loaded: blds.filter((b) => b.loaded).length, calls, tris };
    },
    dispose() {
      disposed = true;
      for (const b of blds) for (const s of b.pl.solids) s.noCam = false;
      scene.remove(group);
      for (const x of own) { try { x.dispose(); } catch { /* ignore */ } }
      own.length = 0;
    },
  };
}
