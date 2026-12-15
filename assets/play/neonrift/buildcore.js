// VERAQIS Play — NEON RIFT: construction, the model (buildcore.js). No DOM, no three.js, no randomness, no clock:
// the same commands applied in the same order give the same structure on every machine, so an online host can
// relay them (see _dev/build/API.md). Everything is integer centimetres.
//
// A build area is a grid of cells 2 m wide (x, z) and 1 m high (layers) placed at a world origin. A part sits in
// one cell, turned by rot (0..3, quarter turns; rot 0 faces +Z like a hero with yaw 0) and occupies slots there:
//   F — the floor slab at the bottom of a layer · C — the cell's volume · P — a small thing standing in the cell
//   X / Z — the cell boundary on its +X / +Z side (walls, doors, windows, railings; both neighbours share it)
// Support: a part rests on the terrain (the level's static blocks), on the top of another part (vertical support)
// or leans on a neighbour (horizontal support). Every part has a stability: MAX on the terrain, the supporter's
// stability minus a cost through the structure; a part at 0 is unsupported and falls. Floors reach 3 cells out from
// a support, bridges 7: a gap is crossed with a bridge.
//
// applyBuild(state, cmd, opts) is the only way to change a structure: { op: 'place'|'remove'|'rotate'|'damage'|
// 'reset', part, cell: [i, j, k], rot, style, id, amount, by, seq } -> { ok, reason, ... } (see applyBuild below).

export const CELL = 200;           // cm, a cell's width and depth
export const LAYER = 100;          // cm, a layer's height
export const MAX_STAB = 8;
export const SLAB = 20;            // cm, a floor's thickness (props on a floor stand on it)

const T = (en, ru) => ({ en, ru });

// ---------------------------------------------------------------- materials and styles
export const MATS = {
  scrap: { name: T('Scrap metal', 'Металлолом'), short: T('scrap', 'лом'), icon: '⚙', color: '#9fb3c8' },
  crystal: { name: T('Crystal shards', 'Осколки кристалла'), short: T('crystal', 'кристалл'), icon: '◆', color: '#c084fc' },
  timber: { name: T('Timber', 'Брёвна'), short: T('timber', 'дерево'), icon: '▤', color: '#c58a4a' },
  ice: { name: T('Ice blocks', 'Ледяные блоки'), short: T('ice', 'лёд'), icon: '❄', color: '#9ee6ff' },
  cable: { name: T('Cable', 'Кабель'), short: T('cable', 'кабель'), icon: '∿', color: '#fbbf24' },
};
export const MAT_IDS = Object.keys(MATS);
export const STYLES = {
  metal: { name: T('City metal', 'Городской металл'), mat: 'scrap', hp: 3, shatter: 'metal' },
  crystal: { name: T('Crystal', 'Кристалл'), mat: 'crystal', hp: 2, shatter: 'crystal' },
  timber: { name: T('Timber', 'Дерево'), mat: 'timber', hp: 2, shatter: 'wood' },
  ice: { name: T('Ice', 'Лёд'), mat: 'ice', hp: 1, shatter: 'ice' },
};
export const STYLE_IDS = Object.keys(STYLES);
// which material each biome (level theme) yields
export const BIOME_MAT = { neon: 'scrap', lab: 'scrap', lava: 'scrap', crystal: 'crystal', abyss: 'crystal', sky: 'timber', falls: 'timber', ice: 'ice' };

// ---------------------------------------------------------------- parts
// boxes: local cm, rot 0, origin at the bottom centre of the cell: [x0, y0, z0, x1, y1, z1].
// slots: [slot, layer offset]. n: units of the style's material, cable: units of cable. hp: hit points (×style).
// vc: cost when it holds something up (Infinity: holds nothing); hc: cost when it leans on a neighbour.
// prop: stands on a floor slab in its cell when there is one (lifted by SLAB).
const STEPS = (rise, n) => {
  const out = []; let z = -100;
  for (let s = 0; s < n; s++) {
    const z1 = s === n - 1 ? 100 : Math.round(-100 + (200 * (s + 1)) / n);
    out.push([-100, 0, z, 100, Math.round((rise * (s + 1)) / n), z1]); z = z1;
  }
  return out;
};
const INF = 1e9;
export const PARTS = {
  floor: { sym: true, name: T('Floor', 'Пол'), icon: '▭', boxes: [[-100, 0, -100, 100, 20, 100]], slots: [['F', 0]], n: 2, cable: 0, hp: 3, vc: 1, hc: 2 },
  block: { sym: true, name: T('Block', 'Блок'), icon: '■', boxes: [[-100, 0, -100, 100, 100, 100]], slots: [['F', 0], ['C', 0], ['P', 0]], n: 3, cable: 0, hp: 6, vc: 0, hc: 2 },
  wall: { name: T('Wall', 'Стена'), icon: '▮', boxes: [[-100, 0, 85, 100, 300, 115]], slots: [['E', 0], ['E', 1], ['E', 2]], n: 3, cable: 0, hp: 5, vc: 0, hc: 2, edge: true },
  window: { name: T('Window', 'Окно'), icon: '⊡', boxes: [[-100, 0, 85, 100, 100, 115], [-100, 200, 85, 100, 300, 115], [-100, 100, 85, -60, 200, 115], [60, 100, 85, 100, 200, 115]],
    slots: [['E', 0], ['E', 1], ['E', 2]], n: 3, cable: 0, hp: 4, vc: 0, hc: 2, edge: true },
  door: { name: T('Door', 'Дверь'), icon: '⊓', boxes: [[-100, 0, 85, -70, 230, 115], [70, 0, 85, 100, 230, 115], [-100, 230, 85, 100, 300, 115]],
    slots: [['E', 0], ['E', 1], ['E', 2]], n: 3, cable: 1, hp: 4, vc: 0, hc: 2, edge: true },
  beam: { name: T('Beam', 'Балка'), icon: '┳', boxes: [[-100, 0, 85, 100, 30, 115]], slots: [['E', 0]], n: 2, cable: 0, hp: 4, vc: 0, hc: 1, edge: true },
  railing: { name: T('Railing', 'Перила'), icon: '╤', boxes: [[-100, 0, 95, 100, 100, 105]], slots: [['E', 0]], n: 1, cable: 0, hp: 2, vc: INF, hc: 1, edge: true },
  ramp: { name: T('Ramp', 'Пандус'), icon: '◺', boxes: STEPS(100, 4), slots: [['F', 0], ['C', 0], ['P', 0]], n: 2, cable: 0, hp: 4, vc: 0, hc: 2 },
  stairs: { name: T('Stairs', 'Лестница'), icon: '⌸', boxes: STEPS(200, 6), slots: [['F', 0], ['C', 0], ['P', 0], ['F', 1], ['C', 1], ['P', 1]], n: 4, cable: 0, hp: 5, vc: 0, hc: 2 },
  pillar: { sym: true, name: T('Pillar', 'Колонна'), icon: '┃', boxes: [[-25, 0, -25, 25, 300, 25]], slots: [['C', 0], ['P', 0], ['C', 1], ['P', 1], ['C', 2], ['P', 2]], n: 2, cable: 0, hp: 5, vc: 0, hc: INF },
  bridge: { name: T('Bridge', 'Мост'), icon: '═', boxes: [[-80, 0, -100, 80, 20, 100], [-95, 20, -100, -85, 110, 100], [85, 20, -100, 95, 110, 100]],
    slots: [['F', 0]], n: 2, cable: 1, hp: 3, vc: 1, hc: 1 },
  light: { sym: true, name: T('Light', 'Фонарь'), icon: '✦', boxes: [[-12, 0, -12, 12, 220, 12]], slots: [['P', 0]], n: 1, cable: 1, hp: 2, vc: INF, hc: INF, prop: true },
  sign: { name: T('Neon sign', 'Неоновая вывеска'), icon: '✺', boxes: [[-90, 0, -6, -78, 210, 6], [78, 0, -6, 90, 210, 6], [-90, 130, -6, 90, 210, 6]], slots: [['P', 0], ['P', 1]], n: 2, cable: 2, hp: 2, vc: INF, hc: INF, prop: true },
  plant: { sym: true, name: T('Plant', 'Растение'), icon: '❦', boxes: [[-35, 0, -35, 35, 60, 35]], slots: [['P', 0]], n: 1, cable: 0, hp: 1, vc: INF, hc: INF, prop: true, mat: 'timber' },
  pedestal: { sym: true, name: T('Trophy pedestal', 'Пьедестал трофея'), icon: '♜', boxes: [[-45, 0, -45, 45, 100, 45]], slots: [['P', 0]], n: 2, cable: 0, hp: 4, vc: INF, hc: INF, prop: true },
  bench: { name: T('Workshop bench', 'Верстак'), icon: '⚒', boxes: [[-90, 0, -45, 90, 95, 45]], slots: [['F', 0], ['C', 0], ['P', 0]], n: 4, cable: 1, hp: 4, vc: 0, hc: INF },
};
export const PART_IDS = Object.keys(PARTS);

// cost of a part in a style: { scrap: 2, cable: 1 }
export function partCost(part, style) {
  const P = PARTS[part]; const S = STYLES[style] || STYLES.metal;
  if (!P) return {};
  const out = {};
  const m = P.mat || S.mat;
  if (P.n) out[m] = P.n;
  if (P.cable) out.cable = (out.cable || 0) + P.cable;
  return out;
}
export function partHp(part, style) {
  const P = PARTS[part]; const S = STYLES[style] || STYLES.metal;
  return Math.max(1, Math.round((P ? P.hp : 1) * S.hp / 2));
}
export function addCost(a, b, k = 1) { const out = { ...a }; for (const m in b) out[m] = (out[m] || 0) + Math.floor(b[m] * k); return out; }
export function halfCost(c) { const out = {}; for (const m in c) { const v = Math.floor(c[m] / 2); if (v > 0) out[m] = v; } return out; }

// ---------------------------------------------------------------- geometry helpers (integers only)
// rotate a local (x, z) by rot quarter turns (rot 1: +Z → +X)
function rotXZ(x, z, rot) {
  switch (rot & 3) { case 1: return [z, -x]; case 2: return [-x, -z]; case 3: return [-z, x]; default: return [x, z]; }
}
// a part's boxes in area cm (origin = the area origin), for cell [i, j, k], rot and lift (cm)
export function partBoxes(part, cell, rot, lift = 0) {
  const P = PARTS[part];
  if (!P) return [];
  const cx = cell[0] * CELL + CELL / 2; const cy = cell[1] * LAYER + lift; const cz = cell[2] * CELL + CELL / 2;
  return P.boxes.map((b) => {
    const [ax, az] = rotXZ(b[0], b[2], rot); const [bx, bz] = rotXZ(b[3], b[5], rot);
    return [cx + Math.min(ax, bx), cy + b[1], cz + Math.min(az, bz), cx + Math.max(ax, bx), cy + b[4], cz + Math.max(az, bz)];
  });
}
// the canonical key of a slot: edges are shared by the two cells on either side
function slotKey(slot, i, j, k, rot) {
  if (slot !== 'E') return `${slot}${i},${j},${k}`;
  switch (rot & 3) {
    case 0: return `Z${i},${j},${k}`;
    case 2: return `Z${i},${j},${k - 1}`;
    case 1: return `X${i},${j},${k}`;
    default: return `X${i - 1},${j},${k}`;
  }
}
export function partSlots(part, cell, rot, lifted) {
  const P = PARTS[part];
  if (!P) return [];
  const out = P.slots.map(([s, dj]) => slotKey(s, cell[0], cell[1] + dj, cell[2], rot));
  if (P.prop && !lifted) out.push(slotKey('F', cell[0], cell[1], cell[2], rot));   // a prop on bare ground: no floor under it later
  return out;
}
const overlap1 = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
// b rests on a: its bottom at a's top (a slab may sink 25 cm into a wall top or a floor), footprints overlap
function rests(b, a) {
  return b[1] >= a[4] - 25 && b[1] <= a[4] + 2 && overlap1(a[0], a[3], b[0], b[3]) > 0 && overlap1(a[2], a[5], b[2], b[5]) > 0;
}
// side by side: heights overlap, they touch or overlap in x and z, and share a face (not just a corner)
// (a deck level with the top of its neighbour counts too: a floor laid out from the top of a block)
function touches(a, b) {
  const ox = overlap1(a[0], a[3], b[0], b[3]); const oz = overlap1(a[2], a[5], b[2], b[5]);
  if (ox < -2 || oz < -2 || (ox <= 0 && oz <= 0)) return false;
  if (overlap1(a[1], a[4], b[1], b[4]) > 0) return true;
  return Math.abs(a[1] - b[4]) <= 2 || Math.abs(b[1] - a[4]) <= 2;
}
function penetrates(a, b) {
  return overlap1(a[0], a[3], b[0], b[3]) > 2 && overlap1(a[1], a[4], b[1], b[4]) > 2 && overlap1(a[2], a[5], b[2], b[5]) > 2;
}

// ---------------------------------------------------------------- the state
// opts: { origin: [x, y, z] (m, world), bounds: { min: [i, j, k], max: [i, j, k] }, terrain: [[x0,y0,z0,x1,y1,z1] cm,
//   area-local], blueprint: [{ part, cell, rot }] (only these placements allowed), fixed: true (nothing can be removed),
//   noSupport: false }
export function createBuildState(opts = {}) {
  return {
    v: 1,
    origin: (opts.origin || [0, 0, 0]).slice(0, 3),
    bounds: opts.bounds || { min: [-16, 0, -16], max: [15, 11, 15] },
    terrain: (opts.terrain || []).map((b) => b.map((n) => Math.round(n))),
    blueprint: opts.blueprint ? opts.blueprint.map((b) => ({ part: b.part, cell: b.cell.slice(0, 3), rot: (b.rot || 0) & 3 })) : null,
    fixed: !!opts.fixed,
    parts: new Map(),          // id → { id, part, cell, rot, style, lift, hp, by, boxes, slots, stab, links }
    occ: new Map(),            // slot key → id
    cells: new Map(),          // 'i,k' column → Set of ids (for neighbour search)
    nextId: 1,
    seq: 0,
    rev: 0,                    // bumps on every change (renderers redraw when it moves)
  };
}
// world metres ↔ area cells
export function worldToCell(state, x, y, z) {
  const o = state.origin;
  return [Math.floor(((x - o[0]) * 100) / CELL), Math.floor(((y - o[1]) * 100 + 2) / LAYER), Math.floor(((z - o[2]) * 100) / CELL)];
}
export function cellCentre(state, cell) {
  const o = state.origin;
  return [o[0] + (cell[0] * CELL + CELL / 2) / 100, o[1] + (cell[1] * LAYER) / 100, o[2] + (cell[2] * CELL + CELL / 2) / 100];
}
const colKey = (i, k) => `${i},${k}`;
function inBounds(state, cell, part) {
  const b = state.bounds; const P = PARTS[part];
  let top = 0;
  for (const [, dj] of P.slots) top = Math.max(top, dj);
  return cell[0] >= b.min[0] && cell[0] <= b.max[0] && cell[2] >= b.min[2] && cell[2] <= b.max[2] && cell[1] >= b.min[1] && cell[1] + top <= b.max[1];
}
function neighbours(state, rec) {
  const out = new Set();
  const [i, , k] = rec.cell;
  for (let di = -1; di <= 1; di++) for (let dk = -1; dk <= 1; dk++) {
    const s = state.cells.get(colKey(i + di, k + dk));
    if (s) for (const id of s) if (id !== rec.id) out.add(id);
  }
  return [...out].sort((a, b) => a - b);
}
// is a deck (floor / bridge) in this cell's floor slot at this layer? (props stand on it)
function deckAt(state, cell) {
  const id = state.occ.get(`F${cell[0]},${cell[1]},${cell[2]}`);
  if (!id) return false;
  const r = state.parts.get(id);
  return !!r && (r.part === 'floor' || r.part === 'bridge');
}
function grounded(state, rec) {
  for (const b of rec.boxes) for (const t of state.terrain) if (rests(b, t)) return true;
  return false;
}
// links of a record to its neighbours: { below: [ids that hold it up], side: [ids it leans on] } (and the reverse)
function link(state, rec) {
  rec.below = []; rec.above = []; rec.side = [];
  for (const id of neighbours(state, rec)) {
    const o = state.parts.get(id);
    let up = false; let down = false; let side = false;
    for (const a of rec.boxes) for (const b of o.boxes) {
      if (rests(a, b)) down = true;          // rec on o
      if (rests(b, a)) up = true;            // o on rec
      if (touches(a, b)) side = true;
    }
    if (down) { rec.below.push(id); o.above.push(rec.id); }
    if (up) { rec.above.push(id); o.below.push(rec.id); }
    if (side && !down && !up) { rec.side.push(id); o.side.push(rec.id); }
  }
  rec.ground = grounded(state, rec);
}
function unlink(state, rec) {
  for (const id of [...rec.below, ...rec.above, ...rec.side]) {
    const o = state.parts.get(id);
    if (!o) continue;
    o.below = o.below.filter((x) => x !== rec.id);
    o.above = o.above.filter((x) => x !== rec.id);
    o.side = o.side.filter((x) => x !== rec.id);
  }
}
// every part's stability: the widest path from the terrain (bucket queue; costs are small integers ≥ 0)
export function solveStability(state) {
  const buckets = []; for (let s = 0; s <= MAX_STAB; s++) buckets.push([]);
  for (const r of state.parts.values()) { r.stab = 0; if (r.ground || r.anchor) { r.stab = MAX_STAB; buckets[MAX_STAB].push(r.id); } }
  for (let s = MAX_STAB; s > 0; s--) {
    const q = buckets[s];
    while (q.length) {
      const id = q.pop();
      const r = state.parts.get(id);
      if (!r || r.stab !== s) continue;
      const vc = PARTS[r.part].vc;
      for (const oid of r.above) {
        const o = state.parts.get(oid);
        const v = s - vc;
        if (o && v > o.stab) { o.stab = v; buckets[v].push(oid); }
      }
      for (const oid of r.side) {
        const o = state.parts.get(oid);
        if (!o) continue;
        const hc = PARTS[o.part].hc;
        if (hc >= INF || PARTS[r.part].prop) continue;      // props lend no support sideways
        const v = s - hc;
        if (v > o.stab) { o.stab = v; buckets[v].push(oid); }
      }
    }
  }
}
function insert(state, rec) {
  state.parts.set(rec.id, rec);
  for (const k of rec.slots) state.occ.set(k, rec.id);
  const ck = colKey(rec.cell[0], rec.cell[2]);
  if (!state.cells.has(ck)) state.cells.set(ck, new Set());
  state.cells.get(ck).add(rec.id);
  link(state, rec);
}
function drop(state, rec) {
  unlink(state, rec);
  state.parts.delete(rec.id);
  for (const k of rec.slots) if (state.occ.get(k) === rec.id) state.occ.delete(k);
  const s = state.cells.get(colKey(rec.cell[0], rec.cell[2]));
  if (s) { s.delete(rec.id); if (!s.size) state.cells.delete(colKey(rec.cell[0], rec.cell[2])); }
}
function makeRec(state, id, part, cell, rot, style, by, hp) {
  const P = PARTS[part];
  const lifted = !!(P.prop && deckAt(state, cell));
  const lift = lifted ? SLAB : 0;
  return { id, part, cell: cell.slice(0, 3), rot: rot & 3, style, by: by || '', lift, hp: hp ?? partHp(part, style),
    boxes: partBoxes(part, cell, rot & 3, lift), slots: partSlots(part, cell, rot & 3, lifted), stab: 0, below: [], above: [], side: [], ground: false };
}
// why a placement would fail ('' = it would not): cheap checks first, then support
export function checkPlace(state, part, cell, rot, style) {
  const P = PARTS[part];
  if (!P) return 'part';
  if (!STYLES[style]) return 'style';
  if (!Array.isArray(cell) || cell.length < 3 || !cell.every((n) => Number.isInteger(n))) return 'cell';
  if (!inBounds(state, cell, part)) return 'bounds';
  if (state.blueprint && !state.blueprint.some((b) => b.part === part && b.cell[0] === cell[0] && b.cell[1] === cell[1] && b.cell[2] === cell[2] && (P.sym || b.rot === (rot & 3)))) return 'blueprint';
  const rec = makeRec(state, 0, part, cell, rot, style, '', 1);
  for (const k of rec.slots) if (state.occ.has(k)) return 'occupied';
  for (const b of rec.boxes) for (const t of state.terrain) if (penetrates(b, t)) return 'terrain';
  return '';
}
// a dry run: checkPlace plus support, leaving the state as it was ('' = it would stand)
export function tryPlace(state, part, cell, rot, style) {
  const why = checkPlace(state, part, cell, rot, style);
  if (why) return why;
  const rec = makeRec(state, -1, part, cell, rot & 3, style, '', 1);
  insert(state, rec);
  solveStability(state);
  const ok = rec.stab > 0;
  drop(state, rec);
  solveStability(state);
  return ok ? '' : 'support';
}
function result(ok, reason, extra) { return { ok, reason: reason || '', added: [], removed: [], fell: [], cost: {}, refund: {}, ...extra }; }
// After a part left: everything that lost its support falls (deterministic: by id)
function collapse(state) {
  solveStability(state);
  const fell = [];
  for (const r of [...state.parts.values()].sort((a, b) => a.id - b.id)) if (r.stab <= 0) fell.push(r);
  for (const r of fell) drop(state, r);
  return fell;
}
const pub = (r) => ({ id: r.id, part: r.part, cell: r.cell.slice(), rot: r.rot, style: r.style, lift: r.lift, hp: r.hp, by: r.by });

// opts: { wallet: { can(cost, by) -> bool, pay(cost, by), refund(cost, by) } (omit: free), trust: true (a relayed
// command the host already checked: skip the wallet and the blueprint), keepId: true (use cmd.id for a placement) }
// Result: { ok, reason, op, id, added: [part], removed: [part], fell: [part], cost, refund, seq }
//   reasons: 'part' 'style' 'cell' 'bounds' 'blueprint' 'occupied' 'terrain' 'support' 'materials' 'missing' 'fixed' 'op'
export function applyBuild(state, cmd, opts = {}) {
  const op = cmd && cmd.op;
  const wallet = opts.trust ? null : opts.wallet || null;
  if (cmd && Number.isFinite(cmd.seq)) state.seq = Math.max(state.seq, cmd.seq);
  if (op === 'place') {
    const part = cmd.part; const style = cmd.style || 'metal'; const rot = (cmd.rot | 0) & 3;
    const saveBp = state.blueprint;
    if (opts.trust) state.blueprint = null;
    const why = checkPlace(state, part, cmd.cell, rot, style);
    state.blueprint = saveBp;
    if (why) return result(false, why, { op });
    const cost = partCost(part, style);
    if (wallet && !wallet.can(cost, cmd.by)) return result(false, 'materials', { op, cost });
    const id = opts.keepId && Number.isInteger(cmd.id) && !state.parts.has(cmd.id) ? cmd.id : state.nextId;
    const rec = makeRec(state, id, part, cmd.cell, rot, style, cmd.by, cmd.hp);
    insert(state, rec);
    solveStability(state);
    if (rec.stab <= 0 && !opts.noSupport) { drop(state, rec); solveStability(state); return result(false, 'support', { op }); }
    state.nextId = Math.max(state.nextId, id + 1);
    if (wallet) wallet.pay(cost, cmd.by);
    state.rev++;
    return result(true, '', { op, id, added: [pub(rec)], cost, seq: state.seq });
  }
  if (op === 'remove' || op === 'damage') {
    if (state.fixed && op === 'remove') return result(false, 'fixed', { op });
    const rec = state.parts.get(cmd.id);
    if (!rec) return result(false, 'missing', { op });
    if (op === 'damage') {
      rec.hp -= Math.max(1, cmd.amount | 0);
      if (rec.hp > 0) { state.rev++; return result(true, '', { op, id: rec.id, hp: rec.hp, seq: state.seq }); }
    }
    drop(state, rec);
    const fell = collapse(state);
    const cost = partCost(rec.part, rec.style);
    // taken down by hand: everything back; broken (damage) or fallen: half
    let refund = op === 'remove' ? cost : halfCost(cost);
    for (const f of fell) refund = addCost(refund, halfCost(partCost(f.part, f.style)));
    if (wallet && wallet.refund) wallet.refund(refund, cmd.by);
    state.rev++;
    return result(true, '', { op, id: rec.id, removed: [pub(rec)], fell: fell.map(pub), refund, seq: state.seq });
  }
  if (op === 'rotate') {
    const rec = state.parts.get(cmd.id);
    if (!rec) return result(false, 'missing', { op });
    if (state.fixed) return result(false, 'fixed', { op });
    const rot = (cmd.rot | 0) & 3;
    if (rot === rec.rot) return result(true, '', { op, id: rec.id, seq: state.seq });
    drop(state, rec);
    const why = checkPlace(state, rec.part, rec.cell, rot, rec.style);
    const back = () => { insert(state, rec); solveStability(state); };
    if (why) { back(); return result(false, why, { op }); }
    const nrec = makeRec(state, rec.id, rec.part, rec.cell, rot, rec.style, rec.by, rec.hp);
    insert(state, nrec);
    solveStability(state);
    if (nrec.stab <= 0) { drop(state, nrec); back(); return result(false, 'support', { op }); }
    // turning it may have left something else without support
    const fell = collapse(state);
    let refund = {};
    for (const f of fell) refund = addCost(refund, halfCost(partCost(f.part, f.style)));
    if (wallet && wallet.refund && fell.length) wallet.refund(refund, cmd.by);
    state.rev++;
    return result(true, '', { op, id: rec.id, removed: [pub(rec)], added: [pub(nrec)], fell: fell.map(pub), refund, seq: state.seq });
  }
  if (op === 'reset') {
    const removed = [...state.parts.values()].map(pub);
    state.parts.clear(); state.occ.clear(); state.cells.clear();
    state.nextId = 1; state.rev++;
    return result(true, '', { op, removed, seq: state.seq });
  }
  return result(false, 'op', { op });
}

// ---------------------------------------------------------------- queries
export function partAt(state, key) { const id = state.occ.get(key); return id ? state.parts.get(id) : null; }
// the part whose box contains a point (area cm), or null
export function partAtPoint(state, x, y, z, pad = 4) {
  let best = null;
  for (const r of state.parts.values()) {
    for (const b of r.boxes) if (x >= b[0] - pad && x <= b[3] + pad && y >= b[1] - pad && y <= b[4] + pad && z >= b[2] - pad && z <= b[5] + pad) { if (!best || r.id > best.id) best = r; }
  }
  return best;
}
export function list(state) { return [...state.parts.values()].sort((a, b) => a.id - b.id).map(pub); }
export function count(state) { return state.parts.size; }
// highest top of any part (cm, area-local), or -Infinity
export function topOf(state) { let t = -Infinity; for (const r of state.parts.values()) for (const b of r.boxes) t = Math.max(t, b[4]); return t; }
// blueprint entries not built yet
export function missing(state) {
  if (!state.blueprint) return [];
  return state.blueprint.filter((b) => ![...state.parts.values()].some((r) => r.part === b.part && r.cell[0] === b.cell[0] && r.cell[1] === b.cell[1] && r.cell[2] === b.cell[2]));
}

// ---------------------------------------------------------------- save / load (plain JSON, small)
// { v: 1, next, seq, parts: [[id, part, i, j, k, rot, style, hp?]] }
export function serialize(state) {
  return { v: 1, next: state.nextId, seq: state.seq, parts: list(state).map((r) => {
    const a = [r.id, r.part, r.cell[0], r.cell[1], r.cell[2], r.rot, r.style];
    if (r.hp !== partHp(r.part, r.style)) a.push(r.hp);
    return a;
  }) };
}
// load a saved structure into a state (its terrain and bounds stay); unknown parts and conflicts are skipped,
// then whatever has no support falls away. Returns the number of parts loaded.
export function deserialize(state, data) {
  applyBuild(state, { op: 'reset' });
  if (!data || data.v !== 1 || !Array.isArray(data.parts)) return 0;
  const rows = data.parts.filter((a) => Array.isArray(a) && PARTS[a[1]] && STYLES[a[6]]).sort((a, b) => a[0] - b[0]);
  // props first need to know about decks under them: floors and bridges go in first
  rows.sort((a, b) => (PARTS[a[1]].prop ? 1 : 0) - (PARTS[b[1]].prop ? 1 : 0) || a[0] - b[0]);
  for (const a of rows) {
    const [id, part, i, j, k, rot, style, hp] = a;
    if (!Number.isInteger(id) || state.parts.has(id)) continue;
    const cell = [i | 0, j | 0, k | 0];
    if (!inBounds(state, cell, part)) continue;
    const rec = makeRec(state, id, part, cell, rot | 0, style, '', Number.isInteger(hp) ? hp : undefined);
    if (rec.slots.some((s) => state.occ.has(s))) continue;
    insert(state, rec);
    state.nextId = Math.max(state.nextId, id + 1);
  }
  collapse(state);
  state.nextId = Math.max(state.nextId, Number(data.next) || 1);
  state.seq = Math.max(state.seq, Number(data.seq) || 0);
  state.rev++;
  return state.parts.size;
}
// a short fingerprint of a structure (to compare host and client states)
export function hash(state) {
  let h = 0x811c9dc5;
  const s = JSON.stringify(serialize(state).parts);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}
