// VERAQIS Play — NEON RIFT: joint missions (joint.js) — building together. Seven small worlds, each a job for two
// (same screen: 2P on C, or one player switching heroes; online: the host runs the mission, every build action is a
// buildcore command). JOINT lists them for the menu (hideout.js); createJoint(ctx, B) runs the one in play.
//   flood    Rising Tide       — gather while the other builds a way up before the water does
//   barricade Hold the Line    — wall off the gap, then hold it against three waves; repair under fire
//   lift     Counterweight     — build the pulley; one hero is the counterweight, the other rides; ballast brings the second
//   storm    Storm Shelter     — a roof and walls over every hero before the storm breaks, then keep it standing
//   repair   Reactor Repair    — crystal from one rim, scrap from the other: bridge to the reactor and rebuild it
//   twin     Twin Bridges      — a gap too wide for one: bridges from both rims meet in the middle, then swap sides
//   beacon   Beacon Tower      — a tower 9 m tall with a light on top while drones pick at it
import * as THREE from '../vendor/three.min.js';
import { tr } from './i18n.js';
import { h } from '../core.js';
import * as BC from './buildcore.js';
import { grant, addMats as bankAdd } from './economy.js';

const T = (en, ru) => ({ en, ru });
const L = (en, ru) => tr({ en, ru });
const JKEY = 'veraqis.neonrift.joint';
export function jointProgress() { try { const v = JSON.parse(window.localStorage.getItem(JKEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }
function saveJoint(id, stars) {
  const p = jointProgress();
  const prev = p[id] || {};
  const first = !prev.done;
  p[id] = { done: 1, stars: Math.max(prev.stars || 0, stars), runs: (prev.runs || 0) + 1 };
  try { window.localStorage.setItem(JKEY, JSON.stringify(p)); } catch { /* ignore */ }
  return { first, prev: prev.stars || 0 };
}
const B = (p, s, m) => ({ p, s, m });
const ALL = ['floor', 'block', 'wall', 'window', 'door', 'railing', 'ramp', 'stairs', 'pillar', 'bridge', 'light'];
const fmt = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

// ---------------------------------------------------------------- the missions (worlds are on the 2 m build grid)
export const JOINT = [
  {
    id: 'flood', name: T('Rising Tide', 'Прилив'), blurb: T('Build a way up before the water does', 'Построй путь наверх раньше, чем поднимется вода'),
    say: T('The canyon is flooding. One of us fetches timber from the walkways, the other builds — up to the high pad, fast.', 'Каньон затапливает. Один носит брёвна с мостков, другой строит — наверх, к высокой площадке, и быстро.'),
    brief: [[T('TEAM', 'КОМАНДА'), T('Walkways to the sides hold salvage — they flood first. Stairs on blocks climb; a lone stair falls.', 'На мостках по бокам — снабжение, их затопит первыми. Лестницы на блоках держатся; одинокая лестница падает.'), true],
      [T('GOAL', 'ЦЕЛЬ'), T('Both heroes on the high pad before the water reaches it.', 'Оба героя на высокой площадке, пока до неё не дошла вода.')]],
    lesson: T('Blocks carry everything above them at full strength; stairs and floors only reach a little way out from support.', 'Блоки держат всё, что выше, в полную силу; лестницы и полы отходят от опоры совсем недалеко.'),
    def: { theme: 'falls', heroes: ['vera', 'brick'], start: { p: [0, 0, 0], yaw: 0 }, killY: -12, par: 200, wind: 1.5,
      blocks: [B([0, -1, 0], [10, 2, 10], 'rock'), B([-9, -0.75, 0], [8, 1.5, 3], 'wood'), B([9, -0.75, 0], [8, 1.5, 3], 'wood'), B([-14, -1, 0], [4, 2, 6], 'rock'), B([14, -1, 0], [4, 2, 6], 'rock'),
        B([0, 1, 12], [4, 6, 4], 'rock'), B([0, 6, 22], [8, 4, 8], 'grass')] },
    build: { kind: 'mission', mission: 'flood', parts: ['block', 'stairs', 'ramp', 'floor', 'bridge', 'beam', 'pillar', 'railing'],
      area: { origin: [0, 0, 0], bounds: { min: [-8, -2, -4], max: [7, 10, 13] } }, pool: { timber: 14, scrap: 10, cable: 4 },
      piles: [{ p: [-14, 0, 0], m: 'timber', n: 4, every: 10 }, { p: [14, 0, 0], m: 'scrap', n: 4, every: 10 }, { p: [-10, -0.05, 1], m: 'cable', n: 2, every: 18 }],
      goal: { min: [-4, 7.8, 18], max: [4, 12, 26] }, water: { from: -4, rate: 0.055 } },
  },
  {
    id: 'barricade', name: T('Hold the Line', 'Держать рубеж'), blurb: T('Wall off the gap, then hold it for three waves', 'Перекрой проход и удержи его три волны'),
    say: T('Crawlers are coming for the reactor. Forty seconds to wall off the gap — then we fight and patch the holes.', 'Ползуны идут к реактору. Сорок секунд, чтобы перекрыть проход, — потом отбиваемся и латаем дыры.'),
    brief: [[T('TEAM', 'КОМАНДА'), T('Crawlers chew through what they touch. One fights, one repairs — switch when it gets hot.', 'Ползуны грызут всё, к чему прикасаются. Один дерётся, другой чинит — меняйтесь, когда станет жарко.'), true],
      [T('GOAL', 'ЦЕЛЬ'), T('Survive three waves with the reactor standing.', 'Переживи три волны, и чтобы реактор устоял.')]],
    lesson: T('A wall buys time, not victory: keep someone free to fight while someone else rebuilds.', 'Стена даёт время, а не победу: пусть один дерётся, пока другой отстраивает.'),
    def: { theme: 'lab', heroes: ['vera', 'pix', 'brick'], start: { p: [0, 0, 10], yaw: Math.PI }, killY: -10, par: 240,
      blocks: [B([0, -0.5, 0], [24, 1, 40], 'metal'), B([-7.5, 2, 4], [9, 4, 1], 'neon'), B([7.5, 2, 4], [9, 4, 1], 'neon'), B([-12.5, 2, 0], [1, 4, 40], 'metal'), B([12.5, 2, 0], [1, 4, 40], 'metal'), B([0, 2, 20.5], [26, 4, 1], 'metal')] },
    build: { kind: 'mission', mission: 'barricade', parts: ['wall', 'block', 'window', 'pillar', 'floor', 'stairs', 'railing'],
      area: { origin: [0, 0, 0], bounds: { min: [-6, 0, -9], max: [5, 6, 9] } }, pool: { scrap: 34, cable: 6 },
      piles: [{ p: [-9, 0, 12], m: 'scrap', n: 4, every: 16 }, { p: [9, 0, 12], m: 'scrap', n: 4, every: 16 }],
      core: { p: [0, 0, 15], hp: 12 }, spawns: [[-8, 0, -17], [0, 0, -18], [8, 0, -17]], prep: 40, waves: [6, 9, 12] },
  },
  {
    id: 'lift', name: T('Counterweight', 'Противовес'), blurb: T('One is the weight, the other rides — then ballast brings the second', 'Один — груз, другой едет; потом балласт поднимет второго'),
    say: T('Finish the pulley, then Brick stands on the weight plate and the lift goes up. Up top: fill the ballast hopper to bring Brick.', 'Достроим блок, потом Брик встанет на плиту противовеса — и лифт поедет. Наверху наполни бункер балластом, чтобы поднять Брика.'),
    brief: [[T('TEAM', 'КОМАНДА'), T('The lift goes up when the weight side is heavier than the riders. Blocks in the top hopper count as weight.', 'Лифт едет вверх, когда сторона противовеса тяжелее пассажиров. Блоки в верхнем бункере тоже считаются грузом.'), true],
      [T('GOAL', 'ЦЕЛЬ'), T('Both heroes on the cliff top.', 'Оба героя на вершине утёса.')]],
    lesson: T('A counterweight is a lever you build: the heavy one stays down so the light one can go up.', 'Противовес — это рычаг, который строишь сам: тяжёлый остаётся внизу, чтобы лёгкий поднялся.'),
    def: { theme: 'crystal', heroes: ['vera', 'brick'], start: { p: [4, 0, 0], yaw: 0 }, killY: -12, par: 200,
      blocks: [B([0, -0.5, 0], [20, 1, 16], 'stone'), B([0, 4, 16], [20, 8, 16], 'crystal'), B([-12, -0.5, 4], [4, 1, 8], 'stone')] },
    build: { kind: 'mission', mission: 'lift', parts: ['block', 'pillar', 'floor', 'railing', 'light'],
      area: { origin: [0, 0, 0], bounds: { min: [-5, 0, -4], max: [4, 12, 11] },
        blueprint: [{ part: 'pillar', cell: [-4, 0, 3], rot: 0 }, { part: 'pillar', cell: [-4, 3, 3], rot: 0 }, { part: 'pillar', cell: [-1, 0, 3], rot: 0 }, { part: 'pillar', cell: [-1, 3, 3], rot: 0 },
          { part: 'floor', cell: [2, 0, 1], rot: 0 }, { part: 'railing', cell: [2, 0, 1], rot: 0 }, { part: 'railing', cell: [2, 0, 1], rot: 1 }, { part: 'railing', cell: [2, 0, 1], rot: 3 },
          { part: 'block', cell: [-2, 8, 5], rot: 0 }, { part: 'block', cell: [-3, 8, 5], rot: 0 }, { part: 'block', cell: [-2, 9, 5], rot: 0 }] },
      pool: { crystal: 22, scrap: 10, cable: 4 },
      piles: [{ p: [-12, 0, 4], m: 'crystal', n: 4, every: 14 }],
      lift: { x0: -6, x1: -2, z0: 4, z1: 8, top: 8 }, plate: { cell: [2, 0, 1] }, hopper: [[-2, 8, 5], [-3, 8, 5], [-2, 9, 5]], goal: { min: [-10, 7.8, 8], max: [10, 12, 24] } },
  },
  {
    id: 'storm', name: T('Storm Shelter', 'Укрытие от бури'), blurb: T('A roof and walls over both of you before the storm breaks', 'Крыша и стены над вами обоими — до того, как грянет буря'),
    say: T('A storm is rolling in. Walls on three sides and a roof over each of us — then keep it standing while lightning hammers it.', 'Надвигается буря. Стены с трёх сторон и крыша над каждым — а потом держим укрытие, пока по нему бьют молнии.'),
    brief: [[T('TEAM', 'КОМАНДА'), T('Timber and scrap wash up at the edges. Lightning breaks roofs: patch them.', 'Брёвна и лом выносит к краям. Молнии ломают крыши — латайте.'), true],
      [T('GOAL', 'ЦЕЛЬ'), T('When the storm breaks, every hero must be under a roof with walls around — for 20 s.', 'Когда грянет буря, каждый герой должен быть под крышей и за стенами — 20 секунд.')]],
    lesson: T('A shelter is a box with a lid: a floor on top of walls, held up by the walls themselves.', 'Укрытие — это коробка с крышкой: пол поверх стен, который держат сами стены.'),
    def: { theme: 'sky', heroes: ['pix', 'brick'], start: { p: [0, 0, 0], yaw: 0 }, killY: -14, par: 120, wind: 4,
      blocks: [B([0, -1, 0], [30, 2, 30], 'grass'), B([0, -3, 0], [26, 2, 26], 'rock')] },
    build: { kind: 'mission', mission: 'storm', parts: ['wall', 'floor', 'block', 'door', 'window', 'pillar', 'stairs'],
      area: { origin: [0, 0, 0], bounds: { min: [-7, 0, -7], max: [6, 8, 6] } }, pool: { timber: 16, scrap: 8, cable: 2 },
      piles: [{ p: [-13, 0, -13], m: 'timber', n: 4, every: 12 }, { p: [13, 0, 13], m: 'timber', n: 4, every: 12 }, { p: [13, 0, -13], m: 'scrap', n: 3, every: 12 }, { p: [-13, 0, 13], m: 'scrap', n: 3, every: 12 }],
      storm: { at: 95, hold: 20 } },
  },
  {
    id: 'repair', name: T('Reactor Repair', 'Ремонт реактора'), blurb: T('Crystal from one rim, scrap from the other', 'Кристалл с одного края, лом — с другого'),
    say: T('The reactor on the island is gutted. Crystal grows on the west rim, scrap piles up on the east — bridge across and rebuild it together.', 'Реактор на острове разорён. Кристаллы растут на западном краю, лом — на восточном. Наводим мосты и восстанавливаем вместе.'),
    brief: [[T('TEAM', 'КОМАНДА'), T('Each rim has its own material. The reactor’s holograms ask for crystal AND metal parts.', 'У каждого края — свой материал. Голограммы реактора требуют и кристальные, и металлические детали.'), true],
      [T('GOAL', 'ЦЕЛЬ'), T('Fill every hologram around the reactor.', 'Заполни все голограммы вокруг реактора.')]],
    lesson: T('Split the work by what each side has, then meet in the middle.', 'Делите работу по тому, что есть у каждого, и встречайтесь посередине.'),
    def: { theme: 'neon', heroes: ['vera', 'pix'], start: { p: [-14, 0, 0], yaw: Math.PI / 2 }, heroStarts: { vera: [-14, 0, 0], pix: [14, 0, 0] }, killY: -14, par: 200,
      blocks: [B([-14, -0.5, 0], [8, 1, 20], 'neon'), B([14, -0.5, 0], [8, 1, 20], 'neon'), B([0, -0.5, 0], [8, 1, 8], 'metal')] },
    build: { kind: 'mission', mission: 'repair', parts: ['bridge', 'floor', 'block', 'light', 'pillar', 'railing'],
      area: { origin: [0, 0, 0], bounds: { min: [-9, 0, -5], max: [8, 6, 4] },
        sockets: [{ part: 'block', cell: [-2, 0, -1], rot: 0, style: 'crystal' }, { part: 'block', cell: [-2, 0, 0], rot: 0, style: 'crystal' }, { part: 'block', cell: [1, 0, -1], rot: 0, style: 'metal' }, { part: 'block', cell: [1, 0, 0], rot: 0, style: 'metal' },
          { part: 'light', cell: [-2, 1, -1], rot: 0, style: 'crystal' }, { part: 'light', cell: [1, 1, 0], rot: 0, style: 'metal' }] },
      pool: { crystal: 4, scrap: 4, cable: 3 },
      piles: [{ p: [-16, 0, -6], m: 'crystal', n: 4, every: 9 }, { p: [-16, 0, 6], m: 'crystal', n: 3, every: 9 }, { p: [16, 0, -6], m: 'scrap', n: 4, every: 9 }, { p: [16, 0, 6], m: 'scrap', n: 3, every: 9 }, { p: [-12, 0, 8], m: 'cable', n: 2, every: 14 }, { p: [12, 0, -8], m: 'cable', n: 2, every: 14 }] },
  },
  {
    id: 'twin', name: T('Twin Bridges', 'Встречные мосты'), blurb: T('Too wide for one bridge: meet in the middle, then swap sides', 'Слишком широко для одного моста: встретьтесь посередине и поменяйтесь сторонами'),
    say: T('Twenty-four metres of nothing. A bridge reaches fourteen at most — so we build from both rims and meet halfway.', 'Двадцать четыре метра пустоты. Мост держится максимум на четырнадцать — значит, строим с обоих краёв и встречаемся посередине.'),
    brief: [[T('TEAM', 'КОМАНДА'), T('Start each bridge from a floor on the rim. Bridges need cable — both rims have some.', 'Начинай мост с пола на краю. Мостам нужен кабель — он есть на обоих краях.'), true],
      [T('GOAL', 'ЦЕЛЬ'), T('Pix reaches the south rim and Brick the north rim.', 'Пикс — на южный край, Брик — на северный.')]],
    lesson: T('Support adds up from both ends: a span that neither side could hold alone stands when they meet.', 'Опора складывается с обоих концов: пролёт, который не удержал бы ни один край, стоит, когда мосты встретятся.'),
    def: { theme: 'ice', heroes: ['pix', 'brick'], start: { p: [0, 0, -16], yaw: 0 }, heroStarts: { pix: [0, 0, -16], brick: [0, 0, 16] }, killY: -14, par: 220, wind: 2,
      blocks: [B([0, -0.5, -17], [24, 1, 10], 'ice'), B([0, -0.5, 17], [24, 1, 10], 'ice')] },
    build: { kind: 'mission', mission: 'twin', parts: ['bridge', 'floor', 'railing', 'block', 'light'],
      area: { origin: [0, 0, 0], bounds: { min: [-4, 0, -8], max: [3, 4, 7] } }, pool: { timber: 8, ice: 8, cable: 4 },
      piles: [{ p: [-9, 0, -18], m: 'timber', n: 4, every: 10 }, { p: [9, 0, -18], m: 'cable', n: 3, every: 12 }, { p: [9, 0, 18], m: 'ice', n: 4, every: 10 }, { p: [-9, 0, 18], m: 'cable', n: 3, every: 12 }],
      swap: { pix: { min: [-12, -1, 12], max: [12, 4, 22] }, brick: { min: [-12, -1, -22], max: [12, 4, -12] } } },
  },
  {
    id: 'beacon', name: T('Beacon Tower', 'Маяк'), blurb: T('A light 9 m up while drones pick at the tower', 'Огонь на высоте 9 м, пока дроны грызут башню'),
    say: T('Light the beacon: a lamp nine metres up. Drones will chew on the top of the tower — one of us builds, the other zaps.', 'Зажги маяк: фонарь на высоте девяти метров. Дроны будут грызть верх башни — один строит, другой сбивает.'),
    brief: [[T('TEAM', 'КОМАНДА'), T('Blocks stacked on blocks are strongest. Vera’s zap knocks drones out of the sky.', 'Блоки на блоках — самое прочное. Разряд Веры сбивает дронов.'), true],
      [T('GOAL', 'ЦЕЛЬ'), T('A light standing at 9 m or higher for 5 seconds.', 'Фонарь на высоте 9 м и выше — 5 секунд.')]],
    lesson: T('Build tall on a wide base: what stands on blocks keeps its strength all the way up.', 'Высокое строй на широком основании: всё, что стоит на блоках, держится до самого верха.'),
    def: { theme: 'lava', heroes: ['vera', 'brick'], start: { p: [0, 0, 6], yaw: Math.PI }, killY: -10, par: 200,
      blocks: [B([0, -0.5, 0], [24, 1, 24], 'lava-rock'), B([-11, 1, -11], [2, 2, 2], 'metal'), B([11, 1, 11], [2, 2, 2], 'metal')] },
    build: { kind: 'mission', mission: 'beacon', parts: ['block', 'stairs', 'ramp', 'floor', 'pillar', 'light', 'railing', 'wall'],
      area: { origin: [0, 0, 0], bounds: { min: [-5, 0, -5], max: [4, 13, 4] } }, pool: { scrap: 44, cable: 6 },
      piles: [{ p: [-9, 0, 9], m: 'scrap', n: 5, every: 12 }, { p: [9, 0, -9], m: 'scrap', n: 5, every: 12 }, { p: [0, 0, -10], m: 'cable', n: 2, every: 16 }],
      beacon: { y: 9, hold: 5, limit: 240, drones: 14 } },
  },
];
export const jointByKey = (key) => JOINT.find((m) => 'joint:' + m.id === key) || null;
// the shell's level object for a mission
export function jointLevel(m) {
  return { name: m.name, blurb: m.blurb, title: m.name, say: m.say, brief: m.brief, lesson: m.lesson, label: T('Joint mission', 'Совместная миссия'),
    def: { ...m.def, build: { ...m.build, label: T('Joint mission', 'Совместная миссия') } } };
}

// ---------------------------------------------------------------- the runner
export function createJoint(ctx, K) {
  const { def, W, view, heroes, fx = {}, sfx } = ctx;
  const cfg = def.build;
  const M = JOINT.find((m) => m.id === cfg.mission);
  if (!M) return null;
  const st = { t: 0, phase: 'run', done: false, won: false, msg: '', water: cfg.water ? cfg.water.from : null, core: cfg.core ? cfg.core.hp : null, wave: 0, waveT: cfg.prep || 0, alive: [],
    lift: 0, liftV: 0, shelter: 0, storm: false, holdT: 0, lit: 0, droneT: 8, repaired: false, rescued: {} };
  const tmp = new THREE.Vector3(); const tmp2 = new THREE.Vector3();
  const objs = [];
  const add = (o) => { K.group.add(o); objs.push(o); return o; };
  // the objective panel
  const goalEl = h('b', null, '');
  const subEl = h('span', null, '');
  const barFill = h('i', null);
  const panel = h('div', { class: 'nrj-obj', 'aria-live': 'polite' }, h('span', { class: 'nrj-name' }, tr(M.name)), goalEl, subEl, h('span', { class: 'nrj-bar' }, barFill));
  view.append(panel);
  const setGoal = (g, s, k) => { if (goalEl.textContent !== g) goalEl.textContent = g; if (subEl.textContent !== s) subEl.textContent = s; barFill.style.width = `${Math.round(Math.max(0, Math.min(1, k)) * 100)}%`; };
  // co-op on by default on keyboards (a touch player switches heroes)
  ctx.later?.(() => { try { if (!view.classList.contains('nr-touchui') && heroes.length > 1 && ctx.coop && !ctx.coop()) ctx.setCoop?.(true); } catch { /* ignore */ } }, 900);

  // ---- salvage piles that come back
  const piles = (cfg.piles || []).map((p) => {
    const g = new THREE.Group();
    const col = BC.MATS[p.m].color;
    const mat = K.keep(new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.5, roughness: 0.5 }));
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(K.keep(new THREE.BoxGeometry(0.4, 0.22, 0.3)), mat); m.position.set((i % 2) * 0.4 - 0.2, 0.11 + Math.floor(i / 2) * 0.22, (i % 3) * 0.1); m.rotation.y = i * 0.7; g.add(m); }
    const ring = new THREE.Mesh(K.keep(new THREE.TorusGeometry(0.7, 0.035, 6, 28)), K.keep(new THREE.MeshBasicMaterial({ color: col, toneMapped: false })));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.04; g.add(ring);
    g.position.set(p.p[0], p.p[1], p.p[2]);
    add(g);
    return { ...p, g, wait: 0 };
  });
  function updatePiles(dt) {
    for (const p of piles) {
      if (p.wait > 0) { p.wait -= dt; p.g.visible = p.wait <= 0; continue; }
      if (st.water !== null && st.water > p.p[1] + 0.3) { p.g.visible = false; continue; }
      p.g.rotation.y += dt * 0.5;
      for (const hh of heroes) {
        if (hh.alive === false) continue;
        if (Math.hypot(hh.body.pos.x - p.p[0], hh.body.pos.z - p.p[2]) < 1.3 && Math.abs(hh.body.pos.y - p.p[1]) < 1.6) {
          K.spawnDrop(p.m, p.n, tmp.set(p.p[0], p.p[1], p.p[2]), 0.4);
          p.wait = p.every; p.g.visible = false;
          break;
        }
      }
    }
  }
  const inBox = (pos, b) => pos.x >= b.min[0] && pos.x <= b.max[0] && pos.y >= b.min[1] && pos.y <= b.max[1] && pos.z >= b.min[2] && pos.z <= b.max[2];
  const allIn = (b) => heroes.every((hh) => hh.alive !== false && inBox(hh.body.pos, b));
  function end(won, title, say) {
    if (st.done) return;
    st.done = true; st.won = won;
    let stars = 0;
    if (won) {
      const par = def.par || 200;
      stars = st.t <= par * 0.6 ? 3 : st.t <= par ? 2 : 1;
      if (M.id === 'barricade') stars = st.core >= cfg.core.hp * 0.75 ? 3 : st.core >= cfg.core.hp * 0.4 ? 2 : 1;
    }
    const rec = won ? saveJoint(M.id, stars) : { first: false, prev: 0 };
    const coins = won ? 30 + stars * 20 : 0;
    const gems = won && rec.first ? 1 : 0;
    const matsReward = won ? { scrap: 4 + stars * 2, timber: 2 + stars, crystal: 1 + stars, ice: 1 + stars, cable: 1 + stars } : null;
    if (won) { try { grant({ coins, gems }); bankAdd(matsReward); } catch { /* ignore */ } }
    try { if (won) { sfx.power?.(); fx.shockwave?.(heroes[0].body.pos.clone(), '#3ddc97', 4); } } catch { /* ignore */ }
    ctx.banner?.(won ? L('Mission complete!', 'Миссия выполнена!') : L('Mission failed', 'Миссия провалена'), say);
    const parts = K.area ? K.area.st.parts.size : 0;
    ctx.finish?.({
      won, stars, score: won ? 1000 + stars * 500 + Math.max(0, Math.round((def.par || 200) - st.t)) * 5 : 0, delay: 2600, joint: M.id,
      title, say,
      stats: [[L('Time', 'Время'), fmt(st.t)], [L('Parts built', 'Деталей построено'), String(parts)], ...(won ? [[L('Reward', 'Награда'), `◉ +${coins}${gems ? ' · ◆ +1' : ''} · ${Object.keys(matsReward).map((m) => BC.MATS[m].icon + matsReward[m]).join(' ')}`]] : [])],
    });
  }
  const teamHint = () => (ctx.coop && ctx.coop() ? '' : L(' · tip: 2P on C', ' · совет: 2P — клавиша C'));

  // ---------------------------------------------------------------- per mission
  const logic = {};
  // Rising Tide: the water climbs; heroes under it for long are swept back up onto the highest dry part
  logic.flood = () => {
    const w = cfg.water;
    const water = add(new THREE.Mesh(K.keep(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2)), K.keep(new THREE.MeshStandardMaterial({ color: '#1d6f9a', emissive: '#0b3550', emissiveIntensity: 0.6, transparent: true, opacity: 0.72, roughness: 0.15, metalness: 0.1, depthWrite: false }))));
    water.position.set(0, w.from, 8);
    water.renderOrder = 2;
    const under = new Map();
    return {
      update(dt) {
        st.water += w.rate * dt;
        water.position.y = st.water + Math.sin(st.t * 1.3) * 0.04;
        const left = cfg.goal.min[1] - 0.2 - st.water;
        setGoal(L('Both heroes onto the high pad', 'Оба героя — на высокую площадку'), L(`water ${left > 0 ? left.toFixed(1) + ' m below the pad' : 'at the pad'} · ${fmt(st.t)}${teamHint()}`, `вода ${left > 0 ? 'в ' + left.toFixed(1).replace('.', ',') + ' м под площадкой' : 'у площадки'} · ${fmt(st.t)}${teamHint()}`),
          1 - Math.max(0, left) / (cfg.goal.min[1] - w.from));
        for (const hh of heroes) {
          if (hh.alive === false) continue;
          const sub = hh.body.pos.y + (hh.body.height || 1.5) * 0.7 < st.water;
          if (sub) { hh.body.vel.y = Math.max(hh.body.vel.y, -2); }
          const t = sub ? (under.get(hh) || 0) + dt : 0;
          under.set(hh, t);
          if (t > 2.2) {
            under.set(hh, 0);
            // the highest standing part above the water (or the pad when nothing is)
            let best = null;
            if (K.area) for (const r of K.area.st.parts.values()) { const top = Math.max(...r.boxes.map((b) => b[4])) / 100; if (top > st.water + 0.3 && (!best || top > best.top)) best = { r, top }; }
            const p = best ? K.partWorld(best.r) : null;
            const to = p ? tmp.set(p[0], best.top + 0.1, p[2]) : tmp.set(-14, 0.1, 0);
            hh.body.pos.copy(to); hh.body.vel.set(0, 0, 0); hh.prev?.copy?.(to);
            ctx.toast?.(L(`${hh.id === 'brick' ? 'Brick' : hh.id === 'pix' ? 'Pix' : 'Vera'} was swept up onto dry parts.`, `${hh.id === 'brick' ? 'Брика' : hh.id === 'pix' ? 'Пикс' : 'Веру'} вынесло на сухое место.`), 'bad', 1800);
          }
        }
        if (allIn(cfg.goal)) end(true, L('Above the tide', 'Выше прилива'), L('Both of you made it up before the water.', 'Вы оба поднялись раньше воды.'));
        else if (st.water >= cfg.goal.min[1] - 0.2) end(false, L('The tide won', 'Прилив победил'), L('The water reached the pad first. Stack blocks first — stairs need something under them.', 'Вода дошла до площадки первой. Сначала ставь блоки — лестницам нужна опора снизу.'));
        // keep the respawn point dry
        if (st.water > -0.6 && !st.cpMoved) { st.cpMoved = true; ctx.emit?.({ type: 'checkpoint', pos: new THREE.Vector3(0, 4, 12), yaw: 0 }); }
      },
    };
  };
  // Hold the Line: prep, then waves of crawlers that chew through parts and the reactor
  logic.barricade = () => {
    const c = cfg.core;
    const core = add(new THREE.Group());
    const coreMat = K.keep(new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#3ee9ff', emissiveIntensity: 2.4, roughness: 0.3 }));
    const ball = new THREE.Mesh(K.keep(new THREE.IcosahedronGeometry(0.9, 1)), coreMat); ball.position.y = 1.8; core.add(ball);
    const ring = new THREE.Mesh(K.keep(new THREE.TorusGeometry(1.3, 0.12, 8, 32)), K.keep(new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.8, roughness: 0.3 }))); ring.position.y = 1.8; ring.rotation.x = Math.PI / 2; core.add(ring);
    const base = new THREE.Mesh(K.keep(new THREE.CylinderGeometry(1.2, 1.5, 0.8, 16)), K.keep(new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.7, roughness: 0.4 }))); base.position.y = 0.4; core.add(base);
    core.position.set(c.p[0], c.p[1], c.p[2]);
    const solid = { kind: 'static2', x: c.p[0], y: 1, z: c.p[2], hx: 1.2, hy: 1, hz: 1.2, vel: new THREE.Vector3() };
    try { W.addSolid(solid); } catch { /* ignore */ }
    let chewT = 0; let hitT = 0;
    const spawnWave = (n) => {
      for (let i = 0; i < n; i++) {
        const sp = cfg.spawns[i % cfg.spawns.length];
        const variant = st.wave >= 2 && i % 4 === 1 ? 'swift' : st.wave >= 3 && i % 5 === 2 ? 'brute' : undefined;
        ctx.later?.(() => { if (st.done) return; try { const e = W.spawnEnemy({ type: 'crawler', variant, p: [sp[0] + ((i * 7) % 3) - 1, sp[1], sp[2]], range: 60 }); if (e) st.alive.push(e); } catch { /* ignore */ } }, i * 700);
      }
    };
    return {
      update(dt) {
        ball.rotation.y += dt; ring.rotation.z += dt * 0.6;
        coreMat.emissiveIntensity = 1.2 + 1.4 * (st.core / c.hp);
        if (st.wave === 0 || st.phase === 'rest') {
          st.waveT -= dt;
          setGoal(st.wave === 0 ? L('Wall off the gap', 'Перекрой проход') : L('Patch the wall', 'Залатай стену'), L(`wave ${st.wave + 1} of ${cfg.waves.length} in ${Math.ceil(st.waveT)} s · reactor ${st.core}/${c.hp}${teamHint()}`, `волна ${st.wave + 1} из ${cfg.waves.length} через ${Math.ceil(st.waveT)} с · реактор ${st.core}/${c.hp}${teamHint()}`), 1 - st.waveT / (st.wave === 0 ? cfg.prep : 15));
          if (st.waveT <= 0) {
            st.wave++; st.phase = 'fight'; st.alive = [];
            spawnWave(cfg.waves[st.wave - 1]);
            st.spawning = cfg.waves[st.wave - 1] * 0.7 + 1;
            ctx.banner?.(L(`Wave ${st.wave}`, `Волна ${st.wave}`), L('Here they come!', 'Идут!'));
            try { sfx.tone(196, 0.3, 'sawtooth', 0.05); } catch { /* ignore */ }
          }
          return;
        }
        st.spawning = Math.max(0, (st.spawning || 0) - dt);
        st.alive = st.alive.filter((e) => e.alive);
        setGoal(L('Hold the line', 'Держи рубеж'), L(`wave ${st.wave}/${cfg.waves.length} · crawlers ${st.alive.length} · reactor ${st.core}/${c.hp}`, `волна ${st.wave}/${cfg.waves.length} · ползунов ${st.alive.length} · реактор ${st.core}/${c.hp}`), st.core / c.hp);
        // crawlers chew what they touch; the reactor too
        chewT -= dt; hitT -= dt;
        if (chewT <= 0 && K.area) {
          chewT = 0.9;
          const o = K.area.st.origin;
          for (const e of st.alive) {
            const p = e.body ? e.body.pos : tmp.set(e.x, e.y, e.z);
            const lx = (p.x - o[0]) * 100; const lz = (p.z - o[2]) * 100; const ly = (p.y - o[1]) * 100;
            for (const r of K.area.st.parts.values()) {
              if (!r.boxes.some((b) => lx > b[0] - 75 && lx < b[3] + 75 && lz > b[2] - 75 && lz < b[5] + 75 && ly < b[4] && ly + 80 > b[1])) continue;
              K.submit({ op: 'damage', area: K.area.id, id: r.id, amount: e.variant === 'brute' ? 2 : 1, by: 'enemy' });
              break;
            }
          }
        }
        if (hitT <= 0) {
          hitT = 1;
          for (const e of st.alive) {
            const p = e.body ? e.body.pos : tmp.set(e.x, e.y, e.z);
            if (Math.hypot(p.x - c.p[0], p.z - c.p[2]) < 2.4) { st.core = Math.max(0, st.core - 1); try { fx.burst?.(tmp2.set(c.p[0], 1.8, c.p[2]).clone(), '#ff5f6d', 10, 3); sfx.tone(140, 0.15, 'square', 0.04); } catch { /* ignore */ } }
          }
        }
        if (st.core <= 0) { end(false, L('The reactor fell', 'Реактор пал'), L('They broke through. Thicker walls, and keep one hero free to fight.', 'Они прорвались. Стены потолще — и пусть один герой будет свободен для боя.')); return; }
        if (!st.alive.length && st.spawning <= 0) {
          if (st.wave >= cfg.waves.length) { end(true, L('The line held', 'Рубеж удержан'), L(`Three waves, reactor at ${st.core} of ${c.hp}.`, `Три волны, реактор: ${st.core} из ${c.hp}.`)); return; }
          st.phase = 'rest'; st.waveT = 15;
          ctx.toast?.(L('Wave cleared — patch the wall!', 'Волна отбита — латайте стену!'), 'good', 2200);
        }
      },
      dispose() { try { W.removeSolid(solid); } catch { /* ignore */ } },
    };
  };
  // Counterweight: the pulley (blueprint) drives a lift; weight plate + ballast blocks vs riders
  logic.lift = () => {
    const Lf = cfg.lift;
    const carMat = K.keep(new THREE.MeshStandardMaterial({ color: '#8b5cf6', metalness: 0.6, roughness: 0.35, emissive: '#4c1d95', emissiveIntensity: 0.5 }));
    const car = add(new THREE.Mesh(K.keep(new THREE.BoxGeometry(Lf.x1 - Lf.x0 - 0.1, 0.3, Lf.z1 - Lf.z0 - 0.1)), carMat));
    const rec = { kind: 'mover', x: (Lf.x0 + Lf.x1) / 2, y: 0.15, z: (Lf.z0 + Lf.z1) / 2, hx: (Lf.x1 - Lf.x0) / 2 - 0.05, hy: 0.15, hz: (Lf.z1 - Lf.z0) / 2 - 0.05, vel: new THREE.Vector3() };
    const step = (dt) => { rec.y = 0.15 + st.lift; rec.vel.set(0, st.liftV, 0); try { W.syncBox?.(rec); } catch { /* ignore */ } };
    try { W.addSolid(rec, step); } catch { /* ignore */ }
    const rope = add(new THREE.Mesh(K.keep(new THREE.CylinderGeometry(0.03, 0.03, 1, 6)), K.keep(new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8 }))));
    const plateCell = cfg.plate.cell;
    const weightOf = (hh) => (hh.id === 'brick' ? 3 : hh.id === 'vera' ? 1.5 : 1);
    return {
      update(dt) {
        const area = K.area;
        const miss = BC.missing(area.st);
        const pulley = miss.filter((b) => b.part === 'pillar' || b.part === 'floor' || b.part === 'railing').length === 0;
        const hopper = area.st.blueprint.filter((b) => b.part === 'block').length - miss.filter((b) => b.part === 'block').length;
        let up = hopper * 1.6; let down = 1;
        const pc = BC.cellCentre(area.st, plateCell);
        for (const hh of heroes) {
          if (hh.alive === false) continue;
          const p = hh.body.pos;
          if (Math.abs(p.x - pc[0]) < 1.1 && Math.abs(p.z - pc[2]) < 1.1 && p.y < 1) up += weightOf(hh);
          if (p.x > Lf.x0 && p.x < Lf.x1 && p.z > Lf.z0 && p.z < Lf.z1 && Math.abs(p.y - (st.lift + 0.3)) < 0.5) down += weightOf(hh);
        }
        const target = pulley && up > down ? Lf.top : 0;
        const v = Math.sign(target - st.lift) * Math.min(1.6, Math.abs(target - st.lift) / Math.max(dt, 1e-3));
        st.liftV = pulley ? v : 0;
        st.lift = Math.max(0, Math.min(Lf.top, st.lift + st.liftV * dt));
        car.position.set(rec.x, 0.15 + st.lift, rec.z);
        rope.position.set(rec.x, (st.lift + 0.3 + Lf.top + 3) / 2, rec.z);
        rope.scale.y = Math.max(0.1, Lf.top + 3 - st.lift - 0.3);
        rope.visible = pulley;
        if (!pulley) setGoal(L('Build the pulley and the weight plate', 'Построй блок и плиту противовеса'), L(`${miss.filter((b) => b.part !== 'block').length} holograms left · ${fmt(st.t)}${teamHint()}`, `осталось голограмм: ${miss.filter((b) => b.part !== 'block').length} · ${fmt(st.t)}${teamHint()}`), 1 - miss.length / area.st.blueprint.length);
        else setGoal(L('Both heroes onto the cliff top', 'Оба героя — на вершину утёса'), L(`weight ${up.toFixed(1)} ⇄ lift ${down.toFixed(1)} · ballast ${hopper}/3 · ${fmt(st.t)}`, `противовес ${up.toFixed(1).replace('.', ',')} ⇄ лифт ${down.toFixed(1).replace('.', ',')} · балласт ${hopper}/3 · ${fmt(st.t)}`), st.lift / Lf.top);
        if (allIn(cfg.goal)) end(true, L('Top of the cliff', 'На вершине'), L('One weighed it down, the other went up — and the ballast did the rest.', 'Один стал грузом, другой поднялся — а балласт сделал остальное.'));
      },
      dispose() { try { W.removeSolid(rec); } catch { /* ignore */ } },
    };
  };
  // Storm Shelter: every hero under a roof with walls around when the storm breaks, then hold
  logic.storm = () => {
    const S = cfg.storm;
    const sheltered = (hh) => {
      const p = hh.body.pos;
      let roof = null;
      try { roof = W.raycast(tmp.set(p.x, p.y + (hh.body.height || 1.5) + 0.05, p.z), tmp2.set(0, 1, 0), 6); } catch { roof = null; }
      if (!roof || !roof.ref || !roof.ref.build) return false;
      let walls = 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let hit = null;
        try { hit = W.raycast(tmp.set(p.x, p.y + 0.8, p.z), tmp2.set(dx, 0, dz), 4.5); } catch { hit = null; }
        if (hit && hit.ref && hit.ref.build) walls++;
      }
      return walls >= 3;
    };
    let boltT = 3; let outT = 0;
    const strike = (x, z, power) => {
      let top = null;
      try { top = W.raycast(tmp.set(x, 30, z), tmp2.set(0, -1, 0), 40); } catch { top = null; }
      const y = top ? top.point.y : 0;
      try { fx.beam?.(new THREE.Vector3(x + 1.5, 26, z - 1), new THREE.Vector3(x, y, z), '#e0f2fe', 0.22); fx.shockwave?.(new THREE.Vector3(x, y + 0.05, z), '#bae6fd', 2.2); sfx.noise(0.5, 0.12, 2400); } catch { /* ignore */ }
      if (top && top.ref && top.ref.build && K.area) K.submit({ op: 'damage', area: K.area.id, id: top.ref.bid, amount: power, by: 'storm' });
      for (const hh of heroes) if (hh.alive !== false && Math.hypot(hh.body.pos.x - x, hh.body.pos.z - z) < 1.6 && !sheltered(hh)) ctx.emit?.({ type: 'hurt', hero: hh.id, dmg: 1, from: new THREE.Vector3(x, y, z) });
    };
    return {
      update(dt) {
        const toGo = S.at - st.t;
        const ok = heroes.filter((hh) => hh.alive !== false && sheltered(hh)).length;
        if (!st.storm) {
          setGoal(L('A roof and walls over every hero', 'Крыша и стены над каждым героем'), L(`storm in ${Math.ceil(Math.max(0, toGo))} s · sheltered ${ok}/${heroes.length}${teamHint()}`, `буря через ${Math.ceil(Math.max(0, toGo))} с · в укрытии ${ok}/${heroes.length}${teamHint()}`), st.t / S.at);
          boltT -= dt;
          if (toGo < 35 && boltT <= 0) { boltT = 1.6 + Math.random() * 2; const hh = heroes[Math.floor(Math.random() * heroes.length)]; strike(hh.body.pos.x + (Math.random() - 0.5) * 12, hh.body.pos.z + (Math.random() - 0.5) * 12, 1); }
          if (toGo <= 0) {
            if (ok < heroes.length) { end(false, L('Caught in the open', 'Застигнуты врасплох'), L('The storm broke before everyone was under a roof. Floors on top of walls make a roof.', 'Буря грянула раньше, чем все спрятались. Пол поверх стен — это крыша.')); return; }
            st.storm = true; st.holdT = S.hold;
            ctx.banner?.(L('The storm breaks!', 'Грянула буря!'), L('Hold the shelter.', 'Держите укрытие.'));
          }
          return;
        }
        st.holdT -= dt;
        boltT -= dt;
        if (boltT <= 0) {
          boltT = 0.5 + Math.random() * 0.6;
          const hh = heroes[Math.floor(Math.random() * heroes.length)];
          strike(hh.body.pos.x + (Math.random() - 0.5) * 4, hh.body.pos.z + (Math.random() - 0.5) * 4, 1);
        }
        outT = ok < heroes.length ? outT + dt : 0;
        setGoal(L('Hold the shelter', 'Держите укрытие'), L(`${Math.ceil(st.holdT)} s left · sheltered ${ok}/${heroes.length}`, `осталось ${Math.ceil(st.holdT)} с · в укрытии ${ok}/${heroes.length}`), 1 - st.holdT / S.hold);
        if (outT > 4) end(false, L('The roof gave way', 'Крыша не выдержала'), L('Someone was out in the storm too long. Patch roofs as soon as lightning breaks them.', 'Кто-то слишком долго был под бурей. Латайте крышу сразу, как молния её пробьёт.'));
        else if (st.holdT <= 0) end(true, L('Weathered the storm', 'Пережили бурю'), L('Walls, a roof and quick repairs.', 'Стены, крыша и быстрый ремонт.'));
      },
    };
  };
  // Reactor Repair: style-specific holograms around the reactor
  logic.repair = () => {
    const sockets = cfg.area.sockets;
    const core = add(new THREE.Group());
    const glow = K.keep(new THREE.MeshStandardMaterial({ color: '#1e1b4b', emissive: '#5ee7ff', emissiveIntensity: 0.2, roughness: 0.3 }));
    const body = new THREE.Mesh(K.keep(new THREE.CylinderGeometry(0.9, 1.1, 2.6, 16)), glow); body.position.y = 1.3; core.add(body);
    const cap = new THREE.Mesh(K.keep(new THREE.TorusGeometry(1, 0.12, 8, 28)), K.keep(new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.9, roughness: 0.3 }))); cap.rotation.x = Math.PI / 2; cap.position.y = 2.7; core.add(cap);
    core.position.set(0, 0, 0);
    const solid = { kind: 'static2', x: 0, y: 1.3, z: 0, hx: 1, hy: 1.3, hz: 1, vel: new THREE.Vector3() };
    try { W.addSolid(solid); } catch { /* ignore */ }
    // holograms: one ghost per socket in its style colour
    const hm = { crystal: K.keep(new THREE.MeshBasicMaterial({ color: '#c084fc', transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false })), metal: K.keep(new THREE.MeshBasicMaterial({ color: '#5ee7ff', transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false })) };
    const ghosts = sockets.map((s) => {
      const bx = BC.partBoxes(s.part, s.cell, s.rot, 0);
      const b = bx[0];
      const m = add(new THREE.Mesh(K.keep(new THREE.BoxGeometry((b[3] - b[0]) / 100, (b[4] - b[1]) / 100, (b[5] - b[2]) / 100)), hm[s.style]));
      m.position.set((b[0] + b[3]) / 200, (b[1] + b[4]) / 200, (b[2] + b[5]) / 200);
      return { s, m };
    });
    const filled = (s) => !!(K.area && [...K.area.st.parts.values()].some((r) => r.part === s.part && r.style === s.style && r.cell[0] === s.cell[0] && r.cell[1] === s.cell[1] && r.cell[2] === s.cell[2]));
    return {
      update(dt) {
        let n = 0;
        for (const g of ghosts) { const f = filled(g.s); g.m.visible = !f; g.m.material.opacity = 0.16 + Math.sin(st.t * 4) * 0.08; if (f) n++; }
        glow.emissiveIntensity = 0.2 + (n / sockets.length) * 2.4;
        core.rotation.y += dt * (0.2 + n * 0.3);
        const cry = ghosts.filter((g) => !filled(g.s) && g.s.style === 'crystal').length;
        const met = ghosts.filter((g) => !filled(g.s) && g.s.style === 'metal').length;
        setGoal(L('Rebuild the reactor', 'Восстанови реактор'), L(`crystal parts ${cry} · metal parts ${met} left · ${fmt(st.t)}${teamHint()}`, `осталось кристальных: ${cry} · металлических: ${met} · ${fmt(st.t)}${teamHint()}`), n / sockets.length);
        if (n === sockets.length) end(true, L('Reactor online', 'Реактор запущен'), L('Crystal from the west, metal from the east — it hums again.', 'Кристалл с запада, металл с востока — он снова гудит.'));
      },
      dispose() { try { W.removeSolid(solid); } catch { /* ignore */ } },
    };
  };
  // Twin Bridges: swap rims
  logic.twin = () => ({
    update() {
      const sw = cfg.swap;
      const done = heroes.filter((hh) => sw[hh.id] && inBox(hh.body.pos, sw[hh.id])).length;
      setGoal(L('Meet in the middle, then swap sides', 'Встретьтесь посередине и поменяйтесь сторонами'), L(`across: ${done}/${heroes.length} · ${fmt(st.t)}${teamHint()}`, `на той стороне: ${done}/${heroes.length} · ${fmt(st.t)}${teamHint()}`), done / heroes.length);
      if (done === heroes.length) end(true, L('Sides swapped', 'Поменялись сторонами'), L('Two bridges, one span.', 'Два моста — один пролёт.'));
      else if (st.t > (def.par || 220) * 1.6) end(false, L('Out of time', 'Время вышло'), L('Start each bridge from a floor on the rim, and keep the cable coming.', 'Начинайте мост с пола на краю — и не забывайте про кабель.'));
    },
  });
  // Beacon Tower: a light standing high enough, drones chewing the top
  logic.beacon = () => {
    const S = cfg.beacon;
    let chewT = 1;
    return {
      update(dt) {
        const area = K.area;
        let topPart = null; let top = 0; let lamp = null;
        for (const r of area.st.parts.values()) {
          const t = Math.max(...r.boxes.map((b) => b[4])) / 100;
          if (t > top) { top = t; topPart = r; }
          if (r.part === 'light' && (r.cell[1] * 100 + r.lift) / 100 >= S.y && (!lamp || r.cell[1] > lamp.cell[1])) lamp = r;
        }
        st.lit = lamp ? st.lit + dt : 0;
        st.droneT -= dt;
        if (st.droneT <= 0 && st.t < S.limit - 10) {
          st.droneT = S.drones;
          const a = Math.random() * Math.PI * 2; const r = 9; const y = Math.max(4, top + 2);
          const path = [0, 1, 2, 3].map((k) => [Math.cos(a + k * Math.PI / 2) * r * 0.5, y, Math.sin(a + k * Math.PI / 2) * r * 0.5]);
          try { const e = W.spawnEnemy({ type: 'sentry', p: [Math.cos(a) * 11, y, Math.sin(a) * 11], path, speed: 2, range: 14, fov: 90, mode: 'loop' }); if (e) st.alive.push(e); } catch { /* ignore */ }
        }
        st.alive = st.alive.filter((e) => e.alive);
        chewT -= dt;
        if (chewT <= 0 && topPart) {
          chewT = 1.5;
          const tp = K.partWorld(topPart);
          for (const e of st.alive) {
            const ex = e.eye ? e.eye.x : e.x; const ey = e.eye ? e.eye.y : e.y; const ez = e.eye ? e.eye.z : e.z;
            if (e.stun > 0) continue;
            if (Math.hypot(ex - tp[0], ez - tp[2]) < 4 && Math.abs(ey - top) < 4) {
              K.submit({ op: 'damage', area: area.id, id: topPart.id, amount: 1, by: 'drone' });
              try { fx.beam?.(new THREE.Vector3(ex, ey, ez), new THREE.Vector3(tp[0], top, tp[2]), '#ff5f6d', 0.06); } catch { /* ignore */ }
              break;
            }
          }
        }
        setGoal(lamp ? L('Keep the beacon lit', 'Пусть маяк горит') : L(`A light at ${S.y} m or higher`, `Фонарь на высоте от ${S.y} м`),
          lamp ? L(`lit ${st.lit.toFixed(1)} / ${S.hold} s · drones ${st.alive.length}`, `горит ${st.lit.toFixed(1).replace('.', ',')} / ${S.hold} с · дронов ${st.alive.length}`)
            : L(`tower ${top.toFixed(1)} m · drones ${st.alive.length} · ${fmt(S.limit - st.t)} left${teamHint()}`, `башня ${top.toFixed(1).replace('.', ',')} м · дронов ${st.alive.length} · осталось ${fmt(S.limit - st.t)}${teamHint()}`),
          lamp ? st.lit / S.hold : Math.min(1, top / (S.y + 2.3)));
        if (st.lit >= S.hold) end(true, L('The beacon burns', 'Маяк горит'), L('A tall tower, a steady light — and the drones never got the top.', 'Высокая башня, ровный свет — и дроны так и не добрались до верха.'));
        else if (st.t >= S.limit) end(false, L('Out of time', 'Время вышло'), L('Build on a wide base of blocks, and keep the drones off the top.', 'Стройте на широком основании из блоков и не подпускайте дронов к верху.'));
      },
    };
  };
  const run = (logic[M.id] || (() => ({ update() {} })))();
  return {
    update(dt) {
      if (st.done || ctx.mode() !== 'play' || ctx.paused()) return;
      st.t += dt;
      updatePiles(dt);
      run.update(dt);
    },
    events() {},
    onBuild() {},
    onMode() {},
    state: () => ({ id: M.id, t: +st.t.toFixed(2), done: st.done, won: st.won, water: st.water, core: st.core, wave: st.wave, lift: +st.lift.toFixed(2), lit: +st.lit.toFixed(2), storm: st.storm }),
    load(s) { if (!s || s.id !== M.id) return; for (const k of ['t', 'water', 'core', 'wave', 'lift', 'lit']) if (typeof s[k] === 'number') st[k] = s[k]; },
    // tests
    debug: { st, end, skip: (sec) => { st.t += sec; if (st.waveT) st.waveT -= sec; } },
    dispose() { try { run.dispose?.(); } catch { /* ignore */ } for (const o of objs) o.removeFromParent(); panel.remove(); },
  };
}
