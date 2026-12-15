// VERAQIS Play — NEON RIFT: puzzle objectives (puzzles.js).
// Every level gets at least one puzzle besides the fighting, built on a "puzzle annex": a new platform attached flush
// to the outer side of a floor near the start or a checkpoint, with clear air round it (it never touches anything
// else, so it cannot become a shortcut). Each puzzle opens a vault with a diamond in it:
//   scale   — a weighing pan in a pit sinks only under real weight (Brick, or two heroes together)
//   float   — a pontoon in a pool (buoyancy): weigh it under
//   lift    — a counterweight lift: someone heavy on one pan carries someone light up to a high vault window
//   riddle  — glyph stones to step on in the order a clue describes (wrong order: they reset and a hint comes)
//   beam    — a light beam and three mirrors (touch or zap one to turn it) to route into a crystal
//   sail    — free a cart on a rail and let the wind push it onto the bell plate
//   plates  — two plates, one of them heavy, held down at the same time (two heroes)
// A level also hides a diamond off the main path. Objectives and diamonds show in a small panel; economy.js banks
// the diamonds. augmentLevel() is pure data (a new def; levels.js is untouched) so the validator can check it.
import * as THREE from '../vendor/three.min.js';
import { h, toast, touchFirst } from '../core.js';
import { tr } from './i18n.js';

const T = (en, ru) => ({ en, ru });
const TAU = Math.PI * 2;
const q = (v) => Math.round(v * 1000) / 1000;
const top = (b) => b.p[1] + b.s[1] / 2;
const bot = (b) => b.p[1] - b.s[1] / 2;
const SH = 0.8;

// which puzzle on which level (1-based)
const PLAN = {
  1: ['beam'], 2: ['scale2'], 3: ['scale'], 4: ['beam'], 5: ['sail'], 6: ['lift'], 7: ['scale'], 8: ['riddle:moon'],
  9: ['riddle:seasons'], 10: ['lift'], 11: ['beam'], 12: ['plates'], 13: ['beam'], 14: ['plates'], 15: ['lift'], 16: ['riddle:rainbow'],
  17: ['sail'], 18: ['beam'], 19: ['scale'], 20: ['riddle:sizes'], 21: ['sail'], 22: ['lift'], 23: ['sail'], 24: ['float'],
  25: ['float'], 26: ['lift'], 27: ['riddle:tide'], 28: ['plates'], 29: ['sail'], 30: ['beam'], 31: ['riddle:stars'], 32: ['scale'],   // chapters 6–7 (levels6.js)
};
const SIZE = { scaleUp: [7.4, 4.6], scale: [8, 6.4], scale2: [8, 6.4], float: [8, 6.4], lift: [9, 7.4], riddle: [9.2, 7], beam: [9, 7], sail: [9, 7.2], plates: [9, 6.6] };

export const TITLES = {
  scale: T('Weigh down the scale to open the vault', 'Придави весы — откроется тайник'),
  scaleUp: T('Weigh down the scale to open the vault', 'Придави весы — откроется тайник'),
  scale2: T('Two heroes on the scale at once', 'Двое героев на весах сразу'),
  float: T('Sink the floating pontoon', 'Утопи плавучий понтон'),
  lift: T('Ride the counterweight lift to the vault window', 'Поднимись на противовесе к окну тайника'),
  riddle: T('Solve the glyph riddle', 'Разгадай загадку символов'),
  beam: T('Bend the light beam into the crystal', 'Направь луч света в кристалл'),
  sail: T('Let the wind carry the cart to the bell', 'Пусть ветер докатит тележку до колокола'),
  plates: T('Hold both plates down at the same time', 'Удержи обе плиты одновременно'),
};
const HINTS = {
  scale: T('Puzzle: the scale sinks only under a heavy hero. Brick?', 'Загадка: весы опускаются только под тяжёлым героем. Брик?'),
  scaleUp: T('Puzzle: the scale sinks only under a heavy hero. Brick can hop onto it.', 'Загадка: весы опускаются только под тяжёлым героем. Брик может на них запрыгнуть.'),
  scale2: T('Puzzle: one hero is too light for the scale. Bring both — switch heroes.', 'Загадка: одного героя весы не чувствуют. Приведи обоих — переключай героев.'),
  float: T('Puzzle: the pontoon floats. Only real weight pushes it under.', 'Загадка: понтон держится на воде. Утопить его можно только весом.'),
  lift: T('Puzzle: someone light on the pan by the vault, someone heavy on the other.', 'Загадка: кто-то лёгкий — на площадку у тайника, кто-то тяжёлый — на другую.'),
  riddle: T('Puzzle: step on the glyph stones in the order the sign describes.', 'Загадка: наступай на камни с символами в порядке, который описан на табличке.'),
  beam: T('Puzzle: touch a mirror (or zap it, Vera) to turn it. Guide the light into the crystal.', 'Загадка: коснись зеркала (или ударь разрядом, Вера), чтобы повернуть его. Направь свет в кристалл.'),
  sail: T('Puzzle: pull the lever to free the cart — the wind does the rest. Keep out of its way.', 'Загадка: дёрни рычаг, чтобы отпустить тележку, — остальное сделает ветер. Не стой у неё на пути.'),
  plates: T('Puzzle: the big plate needs Brick, the small one anyone — at the same time.', 'Загадка: большой плите нужен Брик, маленькой — кто угодно, и одновременно.'),
};
const RIDDLES = {
  moon: { glyphs: ['new', 'crescent', 'half', 'full'], clue: T('From the darkest night to the brightest moon', 'От самой тёмной ночи к самой яркой луне'),
    hints: [T('Start with the moon you cannot see.', 'Начни с луны, которую не видно.'), T('New moon, crescent, half, full.', 'Новолуние, серп, половина, полнолуние.')] },
  seasons: { glyphs: ['leaf', 'sun', 'drop', 'flake'], clue: T('Walk through the year, starting with spring', 'Пройди сквозь год, начиная с весны'),
    hints: [T('Spring is the leaf. What comes after spring?', 'Весна — это лист. А что идёт после весны?'), T('Leaf, sun, rain drop, snowflake.', 'Лист, солнце, капля, снежинка.')] },
  rainbow: { glyphs: ['red', 'orange', 'green', 'blue'], clue: T('Follow the colours of the rainbow', 'Иди по цветам радуги'),
    hints: [T('A rainbow starts with red.', 'Радуга начинается с красного.'), T('Red, orange, green, blue.', 'Красный, оранжевый, зелёный, синий.')] },
  sizes: { glyphs: ['s1', 's2', 's3', 's4'], clue: T('From the smallest seed to the tallest tree', 'От самого маленького семечка к самому высокому дереву'),
    hints: [T('Begin with the smallest dot.', 'Начни с самой маленькой точки.'), T('Smallest first, biggest last.', 'Сначала самая маленькая, в конце — самая большая.')] },
  // chapters 6–7: the flood gauge of the Drowned Line and the night sky of the Glass Desert
  tide: { glyphs: ['w1', 'w2', 'w3', 'w4'], clue: T('Read the flood gauge from the dry bed to the full lock', 'Прочитай водомер от сухого дна до полного шлюза'),
    hints: [T('Start where there is no water at all.', 'Начни там, где воды нет совсем.'), T('One wave, two waves, three waves, full.', 'Одна волна, две, три — и до краёв.')] },
  stars: { glyphs: ['k1', 'k2', 'k3', 'k4'], clue: T('From the first star of evening to the whole night sky', 'От первой вечерней звезды до всего ночного неба'),
    hints: [T('Evening begins with a single star.', 'Вечер начинается с одной звезды.'), T('One star, a pair, a constellation, the Milky Way.', 'Одна звезда, пара, созвездие, Млечный Путь.')] },
};

// ---------------------------------------------------------------- level data
export function augmentLevel(def, index) {
  if (!def || def.arena || def.puzzles || !Array.isArray(def.blocks)) return def;
  const plan = PLAN[index + 1];
  if (!plan) return def;
  const out = { ...def, blocks: def.blocks.slice(), items: (def.items || []).slice(), tips: (def.tips || []).slice(),
    springs: (def.springs || []).slice(), lifts: (def.lifts || []).slice(), sails: (def.sails || []).slice(),
    surfaces: (def.surfaces || []).slice(), puzzles: [], diamonds: [] };
  const used = [];
  plan.forEach((spec, k) => {
    const [kind, variant] = spec.split(':');
    let kk = kind;
    // a level can reserve the spot itself (def.annex, levels6.js): outside a floor's edge, or inside a room
    let site = k === 0 && def.annex ? givenSite(def.annex, kind) : null;
    if (site && site.inside) kk = kind === 'scale' || kind === 'scale2' || kind === 'float' || kind === 'lift' ? 'scaleUp' : kind === 'sail' ? 'plates' : kind;
    if (!site) site = findSite(out, def, kind, used);
    if (!site) {
      // an enclosed level (caves): a spot inside a big room, against a solid wall, with pieces that need no pit
      kk = kind === 'scale' || kind === 'scale2' || kind === 'float' || kind === 'lift' ? 'scaleUp' : kind === 'sail' ? 'plates' : kind;
      site = findInterior(out, def, kk, used);
    }
    if (!site) return;
    used.push(site.box);
    build(out, kk, variant, site, k, index);
  });
  hiddenDiamond(out, def, index);
  return out;
}

// the puzzles a level has (for the brief screen), without building anything
export function levelPuzzles(def, index) {
  try { const d = augmentLevel(def, index); return (d && d.puzzles) || []; } catch { return []; }
}

function findSite(out, def, kind, used) {
  const [W, D] = SIZE[kind];
  const blocks = def.blocks;
  const minY = Math.max(Number.isFinite(def.under) ? def.under + 2 : -1e9, def.pocket ? def.pocket.y + 3 : -1e9);
  const hosts = blocks.filter((b) => !b.gen && !String(b.m || '').startsWith('glow') && b.m !== 'glass' && b.m !== 'crystal' && b.s[0] >= 4 && b.s[2] >= 4 && top(b) > minY);
  const anchors = [];
  if (def.start && def.start.p) anchors.push(def.start.p);
  for (const it of def.items || []) if (it.type === 'checkpoint') anchors.push(it.p);
  const pts = [];
  for (const it of def.items || []) if (Array.isArray(it.p)) pts.push(it.p);
  for (const e of def.enemies || []) if (Array.isArray(e.p)) pts.push(e.p);
  for (const hz of def.hazards || []) { if (hz.from) pts.push(hz.from); if (hz.to) pts.push(hz.to); if (hz.p) pts.push(hz.p); }
  for (const f of def.falls || []) pts.push(f.p);
  for (const a of def.ambush || []) pts.push(a.p);
  if (def.rebus && def.rebus.at) for (const p of Object.values(def.rebus.at)) pts.push(p);
  if (def.runner && def.runner.path) for (const p of def.runner.path) pts.push(p);
  const bosses = (def.enemies || []).filter((e) => e.type === 'boss' || e.type === 'warden').map((e) => e.p);
  let best = null;
  for (const host of hosts) {
    const t = top(host);
    for (const side of ['+x', '-x', '+z', '-z']) {
      const alongX = side === '+z' || side === '-z';
      const sideLen = alongX ? host.s[0] : host.s[2];
      if (sideLen < 4) continue;
      const f0 = frame(host, side);
      // slide the annex along the side: centred, or flush with either end
      const slide = sideLen > W + 0.5 ? [0, (sideLen - W) / 2, -(sideLen - W) / 2] : [0];
      for (const du of slide) {
        const f = { ...f0, E: [f0.E[0] + f0.t[0] * du, f0.E[1], f0.E[2] + f0.t[1] * du] };
        const box = rectWorld(f, -W / 2, 0, W / 2, D);
        const inner = rectWorld(f, -W / 2, -1.4, W / 2, 0);
        let bad = false;
        for (const b of blocks) {
          if (b === host) continue;
          const bx0 = b.p[0] - b.s[0] / 2; const bx1 = b.p[0] + b.s[0] / 2; const bz0 = b.p[2] - b.s[2] / 2; const bz1 = b.p[2] + b.s[2] / 2;
          // near the annex's own height: 3 m of air (no new jumps); well below it: 1 m; far below: nothing
          const tb = top(b);
          if (bot(b) > t + 7 || tb < t - 9) continue;
          // part of the host itself (the rock under a sky island's cap): inside its footprint, not above its top
          const hx0 = host.p[0] - host.s[0] / 2 - 0.05; const hx1 = host.p[0] + host.s[0] / 2 + 0.05; const hz0 = host.p[2] - host.s[2] / 2 - 0.05; const hz1 = host.p[2] + host.s[2] / 2 + 0.05;
          if (tb <= t + 0.05 && bx0 >= hx0 && bx1 <= hx1 && bz0 >= hz0 && bz1 <= hz1) continue;
          const m = tb > t - 2.5 ? 3 : 1;
          if (bx0 < box.x1 + m && bx1 > box.x0 - m && bz0 < box.z1 + m && bz1 > box.z0 - m) { bad = true; break; }
          if (tb > t + 0.05 && bot(b) < t + 3 && bx0 < inner.x1 && bx1 > inner.x0 && bz0 < inner.z1 && bz1 > inner.z0) { bad = true; break; }
        }
        if (bad) continue;
        const ex = { x0: box.x0 - 3, x1: box.x1 + 3, z0: box.z0 - 3, z1: box.z1 + 3 };
        for (const c of def.crumbles || []) { if (Math.abs(c.p[1] - t) < 8 && c.p[0] > ex.x0 && c.p[0] < ex.x1 && c.p[2] > ex.z0 && c.p[2] < ex.z1) { bad = true; break; } }
        for (const mv of def.movers || []) for (const p of [mv.p, ...(mv.path || [])]) { if (Math.abs(p[1] - t) < 8 && p[0] > ex.x0 - 1 && p[0] < ex.x1 + 1 && p[2] > ex.z0 - 1 && p[2] < ex.z1 + 1) bad = true; }
        if (bad) continue;
        const cxw = (box.x0 + box.x1) / 2; const czw = (box.z0 + box.z1) / 2;
        if (pts.some((p) => Math.abs(p[1] - t) < 5 && p[0] > box.x0 - 1 && p[0] < box.x1 + 1 && p[2] > box.z0 - 1 && p[2] < box.z1 + 1)) continue;
        if (bosses.some((p) => Math.hypot(p[0] - cxw, p[2] - czw) < 16)) continue;
        if (used.some((u) => u.x0 < ex.x1 && u.x1 > ex.x0 && u.z0 < ex.z1 && u.z1 > ex.z0)) continue;
        // nearer to where the team starts or checks in is better (seen early), but not on top of the spawn
        let score = Infinity;
        for (const a of anchors) {
          const d = Math.hypot(a[0] - cxw, a[2] - czw) + Math.abs(a[1] - t) * 2;
          score = Math.min(score, d < 7 ? d + 25 : d);
        }
        if (!best || score < best.score) best = { host, side, f, box, t, score };
      }
    }
  }
  return best;
}
// Inside a room: a W×D strip along one edge of a big floor, the edge closed by a solid wall (no doorway behind it),
// at least 4.5 m of floor left in front of it, nothing standing in it and no gameplay item near it. The frame's n
// points into the room from the wall, so the same builders work (v = 0 at the wall).
function findInterior(out, def, kind, used) {
  const [W, D] = SIZE[kind];
  const blocks = def.blocks;
  const hosts = blocks.filter((b) => !b.gen && !String(b.m || '').startsWith('glow') && b.m !== 'glass' && b.m !== 'crystal' && b.s[0] >= W + 1 && b.s[2] >= D + 5);
  const pts = [];
  for (const it of def.items || []) if (Array.isArray(it.p)) pts.push(it.p);
  for (const e of def.enemies || []) if (Array.isArray(e.p)) pts.push(e.p);
  for (const hz of def.hazards || []) { if (hz.from) pts.push(hz.from); if (hz.to) pts.push(hz.to); if (hz.p) pts.push(hz.p); }
  for (const tp of def.tips || []) if (Array.isArray(tp.p)) pts.push(tp.p);
  if (def.start && def.start.p) pts.push(def.start.p);
  const anchors = [];
  if (def.start && def.start.p) anchors.push(def.start.p);
  for (const it of def.items || []) if (it.type === 'checkpoint') anchors.push(it.p);
  let best = null;
  for (const host of hosts) {
    const t = top(host);
    for (const side of ['+x', '-x', '+z', '-z']) {
      const alongX = side === '+z' || side === '-z';
      const sideLen = alongX ? host.s[0] : host.s[2];
      const depth = alongX ? host.s[2] : host.s[0];
      if (sideLen < W + 1 || depth < D + 4.5) continue;
      const fo = frame(host, side);
      // inward frame: start at the wall edge, v grows into the room
      for (const du of [0, (sideLen - W) / 2 - 0.5, -(sideLen - W) / 2 + 0.5]) {
        const f = { E: [fo.E[0] + fo.t[0] * du, t, fo.E[2] + fo.t[1] * du], t: [-fo.t[0], -fo.t[1]], n: [-fo.n[0], -fo.n[1]], side: side + 'in' };
        const box = rectWorld(f, -W / 2, 0.15, W / 2, D);
        // the wall behind: solid from the floor to 2.5 m along the whole strip
        const wall = rectWorld(f, -W / 2 - 0.5, -0.6, W / 2 + 0.5, -0.05);
        let cover = 0;
        for (const b of blocks) {
          if (b === host || bot(b) > t + 0.2 || top(b) < t + 2.5) continue;
          const bx0 = b.p[0] - b.s[0] / 2; const bx1 = b.p[0] + b.s[0] / 2; const bz0 = b.p[2] - b.s[2] / 2; const bz1 = b.p[2] + b.s[2] / 2;
          if (bx0 < wall.x1 && bx1 > wall.x0 && bz0 < wall.z1 && bz1 > wall.z0) cover += alongX ? Math.min(bx1, wall.x1) - Math.max(bx0, wall.x0) : Math.min(bz1, wall.z1) - Math.max(bz0, wall.z0);
        }
        if (cover < W + 0.9) continue;
        // nothing standing in the strip (or a little in front), no item near it
        const room = rectWorld(f, -W / 2 - 0.2, 0.1, W / 2 + 0.2, D + 1.5);
        let bad = false;
        for (const b of blocks) {
          if (b === host || top(b) <= t + 0.02 || bot(b) > t + 4) continue;
          const bx0 = b.p[0] - b.s[0] / 2; const bx1 = b.p[0] + b.s[0] / 2; const bz0 = b.p[2] - b.s[2] / 2; const bz1 = b.p[2] + b.s[2] / 2;
          if (bx0 < room.x1 && bx1 > room.x0 && bz0 < room.z1 && bz1 > room.z0) { bad = true; break; }
        }
        if (bad) continue;
        if (pts.some((p) => Math.abs(p[1] - t) < 4 && p[0] > room.x0 - 1.5 && p[0] < room.x1 + 1.5 && p[2] > room.z0 - 1.5 && p[2] < room.z1 + 1.5)) continue;
        for (const mv of def.movers || []) for (const p of [mv.p, ...(mv.path || [])]) if (Math.abs(p[1] - t) < 6 && p[0] > room.x0 - 2 && p[0] < room.x1 + 2 && p[2] > room.z0 - 2 && p[2] < room.z1 + 2) bad = true;
        if (bad || used.some((u) => u.x0 < room.x1 && u.x1 > room.x0 && u.z0 < room.z1 && u.z1 > room.z0)) continue;
        const cxw = (box.x0 + box.x1) / 2; const czw = (box.z0 + box.z1) / 2;
        let score = Infinity;
        for (const a of anchors) score = Math.min(score, Math.hypot(a[0] - cxw, a[2] - czw) + Math.abs(a[1] - t) * 2);
        if (!best || score < best.score) best = { host, side: f.side, f, box, t, score, inside: true };
      }
    }
  }
  return best;
}
// a spot the level reserved: annex = { p: [x, top, z] (the middle of the edge), side: '+x'|'-x'|'+z'|'-z' (the
// direction the annex grows), inside: the floor is already there (a room; pit pieces become their no-pit kinds), m }
function givenSite(a, kind) {
  if (!a || !Array.isArray(a.p)) return null;
  const DIRS = { '+x': [[0, 1], [1, 0]], '-x': [[0, -1], [-1, 0]], '+z': [[-1, 0], [0, 1]], '-z': [[1, 0], [0, -1]] };
  const d = DIRS[a.side] || DIRS['+x'];
  const k2 = a.inside ? (kind === 'scale' || kind === 'scale2' || kind === 'float' || kind === 'lift' ? 'scaleUp' : kind === 'sail' ? 'plates' : kind) : kind;
  const [W, D] = SIZE[k2];
  const f = { E: [a.p[0], a.p[1], a.p[2]], t: d[0], n: d[1], side: (a.side || '+x') + (a.inside ? 'in' : '') };
  return { host: { m: a.m || 'stone', s: [W, a.th || 2, D], p: a.p }, side: f.side, f, box: rectWorld(f, -W / 2, 0, W / 2, D), t: a.p[1], score: 0, inside: !!a.inside };
}
// the annex frame: E = middle of the host's side at its top, t = along the side (u), n = outward (v)
function frame(host, side) {
  const t = top(host);
  const hx = host.s[0] / 2; const hz = host.s[2] / 2;
  if (side === '+x') return { E: [host.p[0] + hx, t, host.p[2]], t: [0, 1], n: [1, 0], side };
  if (side === '-x') return { E: [host.p[0] - hx, t, host.p[2]], t: [0, -1], n: [-1, 0], side };
  if (side === '+z') return { E: [host.p[0], t, host.p[2] + hz], t: [-1, 0], n: [0, 1], side };
  return { E: [host.p[0], t, host.p[2] - hz], t: [1, 0], n: [0, -1], side };
}
const toW = (f, u, v) => [f.E[0] + f.t[0] * u + f.n[0] * v, f.E[2] + f.t[1] * u + f.n[1] * v];
function rectWorld(f, u0, v0, u1, v1) {
  const a = toW(f, u0, v0); const b = toW(f, u1, v1);
  return { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], b[1]), z1: Math.max(a[1], b[1]) };
}

function build(out, kind, variant, site, k, index) {
  const { f, t, host } = site;
  const id = `pz${k}`;
  const open = `${id}_open`;
  const [W, D] = SIZE[kind];
  const hostM = ['stone', 'rock', 'metal', 'neon', 'grass', 'sand', 'ice', 'basalt', 'lava-rock', 'wood'].includes(host.m) ? host.m : 'stone';
  const pit = kind === 'scale' || kind === 'scale2' || kind === 'float';
  const th = Math.max(pit ? 1.7 : 0.8, Math.min(2, host.s[1]));
  const blk = (u0, v0, u1, v1, y0, y1, m = hostM, tint = host.tint) => {
    const r = rectWorld(f, u0, v0, u1, v1);
    const b = { p: [q((r.x0 + r.x1) / 2), q((y0 + y1) / 2), q((r.z0 + r.z1) / 2)], s: [q(r.x1 - r.x0), q(y1 - y0), q(r.z1 - r.z0)], m, fixed: true, pz: true };
    if (tint && m === hostM) b.tint = tint;
    out.blocks.push(b);
    return b;
  };
  const at = (u, v, y = t) => { const w = toW(f, u, v); return [q(w[0]), q(y), q(w[1])]; };
  // the floor, with an optional hole [u0, v0, u1, v1]
  const floor = (hole) => {
    if (site.inside) return;          // inside a room the floor is already there
    if (!hole) { blk(-W / 2, 0, W / 2, D, t - th, t); return; }
    const [a0, b0, a1, b1] = hole;
    blk(-W / 2, 0, a0, D, t - th, t); blk(a1, 0, W / 2, D, t - th, t);
    blk(a0, 0, a1, b0, t - th, t); blk(a0, b1, a1, D, t - th, t);
    blk(a0, b0, a1, b1, t - th - 0.3, t - 1.5);          // the pit floor
  };
  // a vault: a little cage with a door that opens on the puzzle's signal; returns the diamond spot
  const vault = (uc, vc, door) => {
    const iw = 0.95; const wt = 0.25; const hgt = 2.3; const M = 'metal';
    const sides = { '-u': [uc - iw - wt, vc - iw - wt, uc - iw, vc + iw + wt], '+u': [uc + iw, vc - iw - wt, uc + iw + wt, vc + iw + wt],
      '-v': [uc - iw - wt, vc - iw - wt, uc + iw + wt, vc - iw], '+v': [uc - iw - wt, vc + iw, uc + iw + wt, vc + iw + wt] };
    for (const [s, r] of Object.entries(sides)) if (s !== door) blk(r[0], r[1], r[2], r[3], t, t + hgt, M, null);
    blk(uc - iw - wt, vc - iw - wt, uc + iw + wt, vc + iw + wt, t + hgt, t + hgt + 0.22, M, null);
    const d = sides[door];
    const r = rectWorld(f, d[0], d[1], d[2], d[3]);
    out.items.push({ type: 'door', p: [q((r.x0 + r.x1) / 2), t, q((r.z0 + r.z1) / 2)], s: [q(r.x1 - r.x0), hgt, q(r.z1 - r.z0)], when: open });
    return at(uc, vc, t + 1.0);
  };
  const P = { id, kind: kind === 'riddle' ? 'riddle' : kind, title: TITLES[kind], hint: HINTS[kind], open, frame: f, top: t };
  let gem = null;
  if (kind === 'scaleUp') {
    // a weighing machine on legs: the pan stands 0.8 m up (Brick can hop on) and sinks up to 0.4 m
    const c = at(-1.6, 2.2, t + 0.8 - 0.175);
    out.springs.push({ p: c, s: [2.3, 0.35, 2.3], m: 'metal', style: 'scale', down: 0.42, fixed: true, legs: true, sig: { id: `${id}_w`, at: 0.3, hold: 0.5 } });
    P.watch = [`${id}_w`];
    gem = vault(2.0, 2.2, '-u');
  } else if (kind === 'scale' || kind === 'scale2' || kind === 'float') {
    const hole = [-W / 2 + 1.2, 1.4, -W / 2 + 3.6, 3.8];
    floor(hole);
    const c = at((hole[0] + hole[2]) / 2, (hole[1] + hole[3]) / 2, t - 0.175);
    out.springs.push({ p: c, s: [2.3, 0.35, 2.3], m: kind === 'float' ? 'wood' : 'metal', style: kind === 'float' ? 'float' : 'scale', fixed: true,
      sig: { id: `${id}_w`, at: kind === 'scale2' ? 0.22 : 0.4, hold: 0.5 } });
    if (kind === 'float') out.surfaces.push({ type: 'water', p: [c[0], q(t - 0.28), c[2]], s: [2.4, 2.4] });
    P.watch = [`${id}_w`];
    gem = vault(W / 2 - 1.6, 2.6, '-u');
  } else if (kind === 'lift') {
    floor(null);
    // the vault tower: solid up to the window sill at +3.9, walls to +5.7, a roof; the window faces outward (+v)
    blk(-1.4, 1.6, 1.4, 4.4, t, t + 3.9, 'metal', null);
    blk(-1.4, 1.6, -1.15, 4.4, t + 3.9, t + 5.7, 'metal', null); blk(1.15, 1.6, 1.4, 4.4, t + 3.9, t + 5.7, 'metal', null);
    blk(-1.4, 1.6, 1.4, 1.85, t + 3.9, t + 5.7, 'metal', null);
    blk(-1.4, 1.6, 1.4, 4.4, t + 5.7, t + 5.95, 'metal', null);
    out.lifts.push({ a: at(-3.0, 5.55, t + 0.6), b: at(0, 5.55, t + 0.6), size: [2.2, 2.2], drop: 0.3, rise: 3.3, pre: 1.8, k: 10, c: 4, m: 'metal', sig: `${id}_up` });
    gem = at(0, 3.0, t + 3.9 + 0.8);
    P.inside = { at: at(0, 3.0, t + 3.9), r: 1.2 };
  } else if (kind === 'riddle') {
    floor(null);
    const R = RIDDLES[variant] || RIDDLES.moon;
    const us = [-3.6, -1.2, 1.2, 3.6];
    // shuffle which glyph sits where (seeded by the level), but never already in the right order
    let order = [0, 1, 2, 3];
    let s = index * 7 + 3;
    do { for (let i = 3; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = s % (i + 1); [order[i], order[j]] = [order[j], order[i]]; } } while (order.every((g, i) => g === i));
    P.stones = order.map((g, i) => { const sid = `${id}_g${i}`; out.items.push({ type: 'switch', id: sid, p: at(us[i], 2.2), mode: 'toggle' }); return { id: sid, glyph: R.glyphs[g], rank: g, p: at(us[i], 2.2), tab: at(us[i], 3.0) }; });
    P.order = P.stones.slice().sort((a, b) => a.rank - b.rank).map((x) => x.id);
    P.clue = R.clue; P.hints = R.hints; P.set = variant;
    out.items.push({ type: 'sign', p: at(3.3, 5.6), yaw: Math.atan2(-f.n[0], -f.n[1]), text: R.clue });
    gem = vault(0, 5.0, '-v');
  } else if (kind === 'beam') {
    floor(null);
    const v0 = 1.8; const v1 = 4.4;
    P.emitter = { u: -4.1, v: v0, dir: [1, 0] };
    P.mirrors = [{ u: -1.8, v: v0, want: 1 }, { u: -1.8, v: v1, want: 1 }, { u: 0.8, v: v1, want: -1 }].map((m, i) => {
      const sid = `${id}_m${i}`;
      out.items.push({ type: 'switch', id: sid, p: at(m.u, m.v), mode: 'toggle' });
      return { ...m, id: sid, start: -m.want, p: at(m.u, m.v) };
    });
    P.receiver = { u: 0.8, v: v0, p: at(0.8, v0) };
    gem = vault(3.1, 3.8, '-u');
  } else if (kind === 'sail') {
    floor(null);
    const d = Number.isFinite(out.windDir) ? out.windDir : ((index || 0) * 2.39) % TAU;
    const wx = Math.sin(d); const wz = Math.cos(d);
    const wu = wx * f.t[0] + wz * f.t[1]; const wv = wx * f.n[0] + wz * f.n[1];
    let a; let b; let lever;
    if (Math.abs(wu) >= Math.abs(wv)) {
      a = wu > 0 ? [-3.6, 2.0] : [3.6, 2.0]; b = wu > 0 ? [1.8, 2.0] : [-1.8, 2.0];
      lever = [a[0], 4.2];
      gem = vault(wu > 0 ? 2.6 : -2.6, 5.0, '-v');
    } else {
      a = wv > 0 ? [-2.8, 0.9] : [-2.8, 6.3]; b = wv > 0 ? [-2.8, 6.3] : [-2.8, 0.9];
      lever = [-0.4, a[1]];
      gem = vault(2.6, 3.6, '-u');
    }
    out.items.push({ type: 'switch', id: `${id}_go`, p: at(lever[0], lever[1]), mode: 'toggle' });
    out.sails.push({ a: at(a[0], a[1]), b: at(b[0], b[1]), when: `${id}_go`, sig: `${id}_bell` });
    P.watch = [`${id}_bell`];
  } else if (kind === 'plates') {
    floor(null);
    out.items.push({ type: 'plate', id: `${id}_a`, p: at(-3.2, 2.0) }, { type: 'plate', id: `${id}_b`, p: at(3.2, 2.0), heavy: true });
    P.watch = [`${id}_a`, `${id}_b`];
    gem = vault(0, 4.6, '-v');
  }
  const c = at(0, D / 2);
  out.tips.push({ p: c, r: 4.5, text: HINTS[kind] });
  P.at = c;
  out.puzzles.push(P);
  if (gem) out.diamonds.push({ id: `L${index + 1}:${id}`, p: gem, kind: 'puzzle', pz: id });
}

// a diamond hidden near the shard furthest off the main route (start → checkpoints → portal), on the same floor
function hiddenDiamond(out, def, index) {
  const route = [];
  if (def.start && def.start.p) route.push(def.start.p);
  for (const it of def.items || []) if (it.type === 'checkpoint') route.push(it.p);
  const portal = (def.items || []).find((it) => it.type === 'portal');
  if (portal) route.push(portal.p);
  const shards = (def.items || []).filter((it) => it.type === 'shard' && (!def.pocket || it.p[1] > def.pocket.y + 3));
  if (!shards.length || route.length < 2) return;
  const segD = (p, a, b) => {
    const abx = b[0] - a[0]; const abz = b[2] - a[2]; const L = abx * abx + abz * abz || 1;
    const k = Math.max(0, Math.min(1, ((p[0] - a[0]) * abx + (p[2] - a[2]) * abz) / L));
    return Math.hypot(p[0] - a[0] - abx * k, p[2] - a[2] - abz * k) + Math.abs(p[1] - (a[1] + (b[1] - a[1]) * k)) * 0.5;
  };
  let best = null; let bd = -1;
  for (const s of shards) {
    let d = Infinity;
    for (let i = 0; i + 1 < route.length; i++) d = Math.min(d, segD(s.p, route[i], route[i + 1]));
    if (d > bd) { bd = d; best = s; }
  }
  const fy = best.p[1] - SH;
  const blocks = out.blocks;
  const covered = (x, y, z) => blocks.some((b) => Math.abs(x - b.p[0]) < b.s[0] / 2 + 0.3 && Math.abs(z - b.p[2]) < b.s[2] / 2 + 0.3 && y > bot(b) && y < top(b));
  let p = null;
  for (const [ox, oz] of [[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3], [0.95, 0.95], [-0.95, -0.95], [0.95, -0.95], [-0.95, 0.95]]) {
    const x = best.p[0] + ox; const z = best.p[2] + oz;
    const floorOk = blocks.some((b) => Math.abs(top(b) - fy) < 0.06 && Math.abs(x - b.p[0]) < b.s[0] / 2 - 0.45 && Math.abs(z - b.p[2]) < b.s[2] / 2 - 0.45);
    if (!floorOk || covered(x, fy + 0.5, z) || covered(x, fy + 1.4, z)) continue;
    p = [q(x), q(fy + 0.9), q(z)];
    break;
  }
  if (!p) p = [best.p[0], q(best.p[1] + 1.15), best.p[2]];
  out.diamonds.push({ id: `L${index + 1}:hid`, p, kind: 'hidden' });
}

// ---------------------------------------------------------------- glyphs for the riddle tablets
function glyphTex(name) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d');
  c.fillStyle = '#1b2430'; c.fillRect(0, 0, 128, 128);
  c.strokeStyle = '#5eead4'; c.lineWidth = 6; c.strokeRect(6, 6, 116, 116);
  c.fillStyle = '#e6fffb'; c.strokeStyle = '#e6fffb'; c.lineWidth = 7;
  const circle = (x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
  switch (name) {
    case 'new': c.lineWidth = 5; c.beginPath(); c.arc(64, 64, 34, 0, TAU); c.stroke(); break;
    case 'crescent': circle(64, 64, 34); c.fillStyle = '#1b2430'; circle(80, 58, 30); break;
    case 'half': c.beginPath(); c.arc(64, 64, 34, -Math.PI / 2, Math.PI / 2); c.fill(); c.lineWidth = 4; c.beginPath(); c.arc(64, 64, 34, 0, TAU); c.stroke(); break;
    case 'full': circle(64, 64, 34); break;
    case 'leaf': c.fillStyle = '#86efac'; c.beginPath(); c.ellipse(64, 64, 18, 38, Math.PI / 4, 0, TAU); c.fill(); c.strokeStyle = '#14532d'; c.lineWidth = 4; c.beginPath(); c.moveTo(40, 88); c.lineTo(88, 40); c.stroke(); break;
    case 'sun': c.fillStyle = '#fde047'; circle(64, 64, 20); c.strokeStyle = '#fde047'; for (let i = 0; i < 8; i++) { const a = i * TAU / 8; c.beginPath(); c.moveTo(64 + Math.cos(a) * 28, 64 + Math.sin(a) * 28); c.lineTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44); c.stroke(); } break;
    case 'drop': c.fillStyle = '#7dd3fc'; c.beginPath(); c.moveTo(64, 22); c.quadraticCurveTo(98, 72, 64, 100); c.quadraticCurveTo(30, 72, 64, 22); c.fill(); break;
    case 'flake': c.strokeStyle = '#e0f2fe'; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; c.beginPath(); c.moveTo(64 - Math.cos(a) * 40, 64 - Math.sin(a) * 40); c.lineTo(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40); c.stroke(); } break;
    case 'red': case 'orange': case 'green': case 'blue': c.fillStyle = { red: '#ef4444', orange: '#f97316', green: '#22c55e', blue: '#3b82f6' }[name]; c.fillRect(30, 30, 68, 68); break;
    case 's1': circle(64, 64, 9); break;
    case 's2': circle(64, 64, 17); break;
    case 's3': circle(64, 64, 26); break;
    case 's4': circle(64, 64, 36); break;
    case 'w1': case 'w2': case 'w3': case 'w4': {   // a flood gauge: a tank filled 0–3 waves, the last brim-full
      const n = { w1: 0, w2: 1, w3: 2, w4: 4 }[name];
      c.strokeStyle = '#e6fffb'; c.lineWidth = 5; c.strokeRect(30, 24, 68, 82);
      c.fillStyle = '#38bdf8'; if (n) c.fillRect(33, 103 - n * 19, 62, n * 19);
      c.strokeStyle = '#e0f2fe'; c.lineWidth = 4; for (let k = 0; k < Math.min(3, n); k++) { const y = 103 - (k + 1) * 19 + 6; c.beginPath(); for (let x = 36; x <= 92; x += 4) { const yy = y + Math.sin(x * 0.35) * 3; if (x === 36) c.moveTo(x, yy); else c.lineTo(x, yy); } c.stroke(); }
      break;
    }
    case 'k1': case 'k2': case 'k3': case 'k4': {   // evening star, a pair, a constellation, the Milky Way
      const star = (x, y, r) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill(); };
      c.fillStyle = '#fde68a';
      if (name === 'k1') star(64, 64, 22);
      else if (name === 'k2') { star(44, 56, 15); star(84, 74, 15); }
      else if (name === 'k3') { const pts = [[30, 80], [50, 60], [70, 66], [90, 40], [98, 78]]; c.strokeStyle = 'rgba(253,230,138,.6)'; c.lineWidth = 2; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); for (const [x, y] of pts) star(x, y, 7); }
      else { c.fillStyle = 'rgba(224,242,254,.35)'; c.beginPath(); c.ellipse(64, 64, 52, 16, -0.6, 0, TAU); c.fill(); c.fillStyle = '#fde68a'; for (let i = 0; i < 26; i++) { const t = i / 25; star(20 + t * 88 + Math.sin(i * 7.1) * 6, 96 - t * 64 + Math.cos(i * 3.3) * 8, 2.4 + (i % 3)); } }
      break;
    }
    default: break;
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------- the runtime
export function createPuzzles({ def, W, scene, heroes, fx = {}, sfx = null, view = null, api = null, econ = null, index = 0, debug = false } = {}) {
  const puzzles = (def.puzzles || []).map((p) => ({ ...p, solved: false }));
  const diamonds = (def.diamonds || []).map((d) => ({ ...d, taken: false, open: d.kind !== 'puzzle', had: !!(econ && econ.hasDiamond && econ.hasDiamond(d.id)) }));
  const group = new THREE.Group();
  group.name = 'puzzles';
  scene.add(group);
  const own = [];
  const keep = (x) => { own.push(x); return x; };
  const toasts = api && api.toasts;
  const say = (t) => { try { api?.say(t); } catch { /* ignore */ } };
  const V = (p, dy = 0) => new THREE.Vector3(p[0], p[1] + dy, p[2]);
  let clock = 0;
  let dirty = true;

  // ---- diamonds: a cut gem with a halo; one found in an earlier run shows as a faint ghost
  const gemG = keep(new THREE.OctahedronGeometry(0.26, 0)); gemG.scale(1, 1.45, 1);
  const gemM = keep(new THREE.MeshStandardMaterial({ color: '#c7f9ff', emissive: '#38e1ff', emissiveIntensity: 1.6, metalness: 0.3, roughness: 0.08, transparent: true, opacity: 0.92 }));
  const ghostM = keep(new THREE.MeshBasicMaterial({ color: '#38e1ff', transparent: true, opacity: 0.22, depthWrite: false }));
  const haloTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'); const g = c.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(120,230,255,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(cv); return keep(t); })();
  const haloM = keep(new THREE.SpriteMaterial({ map: haloTex, color: '#8ff0ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  for (const d of diamonds) {
    const m = new THREE.Mesh(gemG, d.had ? ghostM : gemM);
    m.position.copy(V(d.p));
    group.add(m);
    d.mesh = m;
    if (!d.had) { const s = new THREE.Sprite(haloM); s.scale.setScalar(1.3); m.add(s); }
  }

  // ---- per puzzle visuals and state
  const beamMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff3b0').multiplyScalar(2.2), toneMapped: false, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  const unit = keep(new THREE.BoxGeometry(1, 1, 1));
  for (const P of puzzles) {
    const f = P.frame;
    const W2 = (u, v, y) => { const w = toW(f, u, v); return new THREE.Vector3(w[0], y, w[1]); };
    P.W2 = W2;
    if (P.kind === 'riddle') {
      P.seq = []; P.prev = {}; P.fails = 0; P.resetT = 0;
      for (const s of P.stones) {
        const tex = keep(glyphTex(s.glyph));
        const tab = new THREE.Mesh(keep(new THREE.BoxGeometry(1.0, 1.25, 0.12)), [mat('#3b4757'), mat('#3b4757'), mat('#3b4757'), mat('#3b4757'), keep(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.55, roughness: 0.6 })), mat('#3b4757')]);
        tab.position.copy(V(s.tab, 0.95));
        tab.rotation.y = Math.atan2(-f.n[0], -f.n[1]);
        tab.castShadow = true;
        group.add(tab);
        s.tabMesh = tab;
      }
    } else if (P.kind === 'beam') {
      // mirror panels over their switches; an emitter and a receiver crystal; the beam as glowing segments
      P.state = P.mirrors.map((m) => m.start);
      P.prev = {};
      const panelG = keep(new THREE.BoxGeometry(1.3, 1.1, 0.08));
      const panelM = keep(new THREE.MeshStandardMaterial({ color: '#dff6ff', metalness: 0.95, roughness: 0.05, emissive: '#5ee7ff', emissiveIntensity: 0.25 }));
      for (const m of P.mirrors) {
        const pv = new THREE.Group();
        pv.position.copy(W2(m.u, m.v, P.top + 1.35));
        const panel = new THREE.Mesh(panelG, panelM);
        panel.castShadow = true;
        pv.add(panel);
        group.add(pv);
        m.pivot = pv; m.rot = 0;
      }
      const em = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.32, 0.4, 1.1, 10)), mat('#3a3456'));
      em.position.copy(W2(P.emitter.u, P.emitter.v, P.top + 0.55)); group.add(em);
      const lens = new THREE.Mesh(keep(new THREE.SphereGeometry(0.2, 12, 8)), keep(new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff3b0').multiplyScalar(2.5), toneMapped: false })));
      lens.position.copy(W2(P.emitter.u, P.emitter.v, P.top + 1.2)); group.add(lens);
      const rc = new THREE.Mesh(keep(new THREE.OctahedronGeometry(0.42, 0)), keep(new THREE.MeshStandardMaterial({ color: '#a78bfa', emissive: '#7c3aed', emissiveIntensity: 0.8, roughness: 0.1, transparent: true, opacity: 0.9 })));
      rc.scale.set(1, 1.5, 1);
      rc.position.copy(W2(P.receiver.u, P.receiver.v, P.top + 1.3)); group.add(rc);
      const ped = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.3, 0.38, 0.7, 8)), mat('#3a3456'));
      ped.position.copy(W2(P.receiver.u, P.receiver.v, P.top + 0.35)); group.add(ped);
      P.crystal = rc;
      P.beam = new THREE.InstancedMesh(unit, beamMat, 6);
      P.beam.frustumCulled = false;
      P.beam.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(P.beam);
    }
  }
  function mat(color) { return keep(new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.3 })); }

  // ---- the beam: '/' (state 1) sends +u→+v, +v→+u; '\' (state −1) sends +u→−v, −v→+u (in annex coordinates)
  const M4 = new THREE.Matrix4(); const Q = new THREE.Quaternion(); const S3 = new THREE.Vector3(); const UPV = new THREE.Vector3(0, 1, 0);
  const A0 = new THREE.Vector3(); const B0 = new THREE.Vector3(); const D0 = new THREE.Vector3();
  function traceBeam(P) {
    let u = P.emitter.u; let v = P.emitter.v; let du = P.emitter.dir[0]; let dv = P.emitter.dir[1];
    const pts = [[u, v]];
    let hit = false;
    for (let step = 0; step < 6; step++) {
      // next mirror or the receiver straight ahead
      let best = null; let bd = Infinity;
      for (let i = 0; i < P.mirrors.length; i++) {
        const m = P.mirrors[i];
        const t = du ? (m.u - u) * du : (m.v - v) * dv;
        const off = du ? Math.abs(m.v - v) : Math.abs(m.u - u);
        if (t > 0.05 && off < 0.05 && t < bd) { bd = t; best = { m, i }; }
      }
      const r = P.receiver;
      const tr0 = du ? (r.u - u) * du : (r.v - v) * dv; const off = du ? Math.abs(r.v - v) : Math.abs(r.u - u);
      if (tr0 > 0.05 && off < 0.05 && tr0 < bd) { pts.push([r.u, r.v]); hit = true; break; }
      if (!best) { pts.push([u + du * 6, v + dv * 6]); break; }
      u = best.m.u; v = best.m.v;
      pts.push([u, v]);
      const s = P.state[best.i];
      // reflect
      const nu = s === 1 ? dv : -dv; const nv = s === 1 ? du : -du;
      du = nu; dv = nv;
    }
    return { pts, hit };
  }
  function drawBeam(P, res) {
    let k = 0;
    const y = P.top + 1.3;
    for (let i = 0; i + 1 < res.pts.length && k < 6; i++) {
      A0.copy(P.W2(res.pts[i][0], res.pts[i][1], y)); B0.copy(P.W2(res.pts[i + 1][0], res.pts[i + 1][1], y));
      D0.subVectors(B0, A0);
      const L = D0.length();
      Q.setFromUnitVectors(UPV, D0.multiplyScalar(1 / (L || 1)));
      M4.compose(A0.add(B0).multiplyScalar(0.5), Q, S3.set(0.07, L, 0.07));
      P.beam.setMatrixAt(k++, M4);
    }
    while (k < 6) { M4.makeScale(0, 0, 0); P.beam.setMatrixAt(k++, M4); }
    P.beam.instanceMatrix.needsUpdate = true;
  }

  // ---- solving
  function solve(P) {
    if (P.solved) return;
    P.solved = true; dirty = true;
    try { W.latch(P.open); } catch { /* ignore */ }
    for (const d of diamonds) if (d.pz === P.id) d.open = true;
    try { sfx?.power(); } catch { /* ignore */ }
    try { fx.shockwave?.(V(P.at, 0.1), '#5eead4', 3); } catch { /* ignore */ }
    if (toasts) toast(toasts, T(`Puzzle solved: ${tr(P.title, 'en')} ✓`, `Загадка решена: ${tr(P.title, 'ru')} ✓`), 'good', 3200);
    say(T('Puzzle solved.', 'Загадка решена.'));
    econ?.puzzle?.(`L${index + 1}:${P.id}`);
  }
  function updateRiddle(P, dt) {
    if (P.solved) return;
    if (P.resetT > 0) {
      P.resetT -= dt;
      if (P.resetT <= 0) { for (const s of P.stones) { try { W.setSwitch(s.id, false); } catch { /* ignore */ } P.prev[s.id] = false; } P.seq = []; }
      return;
    }
    for (const s of P.stones) {
      const on = !!W.signal(s.id);
      if (on && !P.prev[s.id]) {
        P.seq.push(s.id);
        const k = P.seq.length - 1;
        if (P.order[k] !== s.id) {
          P.fails++; P.resetT = 0.8;
          try { sfx?.tone(180, 0.25, 'square', 0.04); sfx?.tone(140, 0.3, 'square', 0.04, 0, 0.18); } catch { /* ignore */ }
          const hint = P.hints[Math.min(P.hints.length - 1, P.fails - 1)];
          if (toasts) toast(toasts, T(`Wrong order — the stones reset. Hint: ${tr(hint, 'en')}`, `Не тот порядок — камни сбросились. Подсказка: ${tr(hint, 'ru')}`), 'bad', 5200);
        } else {
          try { sfx?.tone(520 + k * 140, 0.12, 'triangle', 0.04); } catch { /* ignore */ }
          try { fx.text?.(V(s.p, 1.6), String(k + 1), '#5eead4'); } catch { /* ignore */ }
          if (P.seq.length === P.order.length) solve(P);
        }
      }
      P.prev[s.id] = on;
    }
  }
  function updateBeam(P, dt) {
    // a switch flip (touch or zap) turns its mirror
    P.mirrors.forEach((m, i) => {
      const on = !!W.signal(m.id);
      if (P.prev[m.id] === undefined) P.prev[m.id] = on;
      if (on !== P.prev[m.id] && !P.solved) { P.state[i] = -P.state[i]; try { sfx?.tone(760, 0.06, 'triangle', 0.03); } catch { /* ignore */ } }
      P.prev[m.id] = on;
      // the panel lies along the mirror line: direction t + s·n in the world (its local x axis after rotation.y)
      const f = P.frame; const sgn = P.state[i];
      const want = Math.atan2(-(f.t[1] + f.n[1] * sgn), f.t[0] + f.n[0] * sgn);
      let dr = want - m.rot; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      m.rot += dr * Math.min(1, dt * 10);
      m.pivot.rotation.y = m.rot;
    });
    const res = traceBeam(P);
    drawBeam(P, res);
    P.crystal.rotation.y += dt * (res.hit ? 3 : 0.4);
    P.crystal.material.emissiveIntensity = res.hit ? 2.4 : 0.8;
    if (res.hit && !P.solved) solve(P);
  }

  // ---- the objectives panel (top left, under the wind gauge)
  const list = h('ul', { class: 'nr-obj-l' });
  const panel = h('div', { class: 'nr-obj', 'aria-hidden': 'true' }, h('b', { class: 'nr-obj-h' }, tr(T('Objectives', 'Задачи'))), list);
  // touch screens: a one-line chip under the hero cards (inside their group, so toasts are placed below it)
  const team = view && view.querySelector('.nr-team');
  const chip = !!(team && touchFirst());
  if (chip) { panel.classList.add('nr-obj--chip'); team.append(panel); } else if (view && (puzzles.length || diamonds.length)) view.append(panel);
  function paint() {
    dirty = false;
    list.textContent = '';
    if (chip) {
      const got = diamonds.filter((d) => d.taken || d.had).length;
      const sol = puzzles.filter((P) => P.solved).length;
      if (puzzles.length) list.append(h('li', { class: sol >= puzzles.length ? 'done' : '' }, `🧩 ${sol}/${puzzles.length}`));
      if (diamonds.length) list.append(h('li', { class: 'nr-obj-gem' + (got >= diamonds.length ? ' done' : '') }, `◆ ${got}/${diamonds.length}`));
      return;
    }
    for (const P of puzzles) list.append(h('li', { class: P.solved ? 'done' : '' }, P.solved ? '✓ ' : '◇ ', tr(P.title)));
    const got = diamonds.filter((d) => d.taken || d.had).length;
    if (diamonds.length) list.append(h('li', { class: 'nr-obj-gem' + (got >= diamonds.length ? ' done' : '') }, '◆ ', tr(T('Diamonds', 'Алмазы')), ` ${got}/${diamonds.length}`));
  }
  const onLang = () => { dirty = true; panel.querySelector('.nr-obj-h').textContent = tr(T('Objectives', 'Задачи')); };
  if (typeof window !== 'undefined') window.addEventListener('neonrift:lang', onLang);
  let announced = false;
  paint();

  const api2 = {
    puzzles, diamonds,
    update(dt, t, mode, over) {
      clock = t;
      if (!announced && mode === 'play') {
        announced = true;
        if (puzzles.length && toasts) window.setTimeout(() => { try { toast(toasts, T(`Puzzle: ${puzzles.map((P) => tr(P.title, 'en')).join(' · ')}`, `Загадка: ${puzzles.map((P) => tr(P.title, 'ru')).join(' · ')}`), 'info', 4600); } catch { /* ignore */ } }, 5600);
      }
      if (over) { if (dirty) paint(); return; }
      for (const P of puzzles) {
        if (P.kind === 'riddle') updateRiddle(P, dt);
        else if (P.kind === 'beam') updateBeam(P, dt);
        else if (P.kind === 'lift') {
          if (!P.solved && P.inside) for (const hh of heroes) { const b = hh.body; if (hh.alive && b.pos.y > P.inside.at[1] - 0.2 && Math.hypot(b.pos.x - P.inside.at[0], b.pos.z - P.inside.at[2]) < 1.4) solve(P); }
        } else if (!P.solved && P.watch && P.watch.every((s) => W.signal(s))) solve(P);
      }
      // diamonds: spin, bob, and the pick-up
      for (const d of diamonds) {
        const m = d.mesh;
        if (d.taken) { if (m.visible) { m.scale.multiplyScalar(1 + dt * 4); if (m.scale.x > 2.2) m.visible = false; } continue; }
        m.rotation.y = t * 1.8; m.position.y = d.p[1] + Math.sin(t * 2 + d.p[0]) * 0.1;
        if (d.had || !d.open) continue;
        for (const hh of heroes) {
          if (!hh.alive) continue;
          const b = hh.body;
          const dx = b.pos.x - d.p[0]; const dz = b.pos.z - d.p[2];
          if (dx * dx + dz * dz > 1.0 || d.p[1] < b.pos.y - 0.4 || d.p[1] > b.pos.y + b.height + 0.6) continue;
          d.taken = true; dirty = true;
          const fresh = econ && econ.addDiamond ? econ.addDiamond(d.id) : true;
          try { fx.burst?.(V(d.p), '#7df9ff', 34, 5); fx.text?.(V(d.p, 0.7), '◆', '#7df9ff'); if (!sfx?.diamond?.()) { sfx?.power(); sfx?.tone(1320, 0.12, 'triangle', 0.05); sfx?.tone(1760, 0.18, 'triangle', 0.05, 0, 0.12); } } catch { /* ignore */ }
          if (toasts) toast(toasts, fresh ? T('A diamond! ◆ It is yours for good — spend it in the shop.', 'Алмаз! ◆ Он твой насовсем — потрать его в магазине.') : T('◆ Diamond (already counted)', '◆ Алмаз (уже был засчитан)'), 'good', 3200);
          break;
        }
      }
      if (dirty) paint();
    },
    // the level is won: puzzle lines for the result screen
    finish() {
      const solved = puzzles.filter((P) => P.solved).length;
      const stats = [];
      if (puzzles.length) stats.push([tr(T('Puzzles', 'Загадки')), `${solved} / ${puzzles.length}${solved === puzzles.length ? ' ✓' : ''}`]);
      return { stats, score: solved * 500 };
    },
    summary() {
      return { total: puzzles.length, solved: puzzles.filter((P) => P.solved).length, ids: puzzles.filter((P) => P.solved).map((P) => `L${index + 1}:${P.id}`),
        diamonds: diamonds.length, gems: diamonds.filter((d) => d.taken).map((d) => d.id) };
    },
    state() { return { puzzles: puzzles.map((P) => ({ id: P.id, kind: P.kind, solved: P.solved, at: P.at, state: P.state, seq: P.seq })), diamonds: diamonds.map((d) => ({ id: d.id, p: d.p, open: d.open, taken: d.taken, had: d.had })) }; },
    dispose() {
      if (typeof window !== 'undefined') window.removeEventListener('neonrift:lang', onLang);
      panel.remove();
      scene.remove(group);
      group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
      for (const x of own) { try { x.dispose(); } catch { /* ignore */ } }
    },
  };
  if (debug) api2.solveAll = () => puzzles.forEach(solve);
  return api2;
}
