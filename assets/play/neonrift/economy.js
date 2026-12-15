// VERAQIS Play — NEON RIFT: economy (economy.js) — the bank, diamonds, quests, the reward chest and equipment.
// Coins are still collected in the levels; a won run now banks them. Diamonds are rare: a vault opened by a level's
// puzzle, one hidden off the main route, a mission done for the first time, and some quests. A win also earns star
// premiums (the first time a level reaches 1, 2 or 3 stars) and opens a reward chest. Quests (global and per level)
// pay coins or diamonds when claimed. The shop sells equipment per hero — small perks that stay inside the physics
// margins the levels were validated with, so no puzzle can be skipped with them — and the inventory equips them
// (one gear and one charm per hero). Everything lives in this browser (localStorage, wrapped like core.js does).
// withEconomy(Game) adds the wallet and the Quests / Shop / Inventory screens to the level menu, puzzle and
// treasure lines to the brief, and the chest to the result screen. All texts are { en, ru }.
import { h, sfx, progress, toast } from '../core.js';
import { tr, fmtNum, LANG } from './i18n.js';
import { LEVELS } from './levels.js';
import { levelPuzzles } from './puzzles.js';
import { MATS, MAT_IDS } from './buildcore.js';

const T = (en, ru) => ({ en, ru });
const KEY = 'veraqis.neonrift.bank';
const MKEY = 'veraqis.neonrift.missions';
const BOSS_LEVELS = [8, 11, 12, 16, 20, 24, 28, 32];

// ---------------------------------------------------------------- the store
function blank() { return { v: 1, coins: 0, gems: 0, earned: 0, found: {}, solved: {}, owned: {}, worn: { vera: {}, pix: {}, brick: {} }, claimed: {}, starsPaid: {}, missionGem: {}, nohit: {}, runs: 0, chests: 0, coop: {} }; }
export function bank() {
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) || 'null');
    if (!v || typeof v !== 'object') return blank();
    const b = { ...blank(), ...v };
    for (const k of ['found', 'solved', 'owned', 'claimed', 'starsPaid', 'missionGem', 'nohit']) if (!b[k] || typeof b[k] !== 'object') b[k] = {};
    if (!b.coop || typeof b.coop !== 'object') b.coop = {};     // online co-op record (online.js): wins, trios, missions, badges
    if (!b.worn || typeof b.worn !== 'object') b.worn = blank().worn;
    for (const id of ['vera', 'pix', 'brick']) if (!b.worn[id] || typeof b.worn[id] !== 'object') b.worn[id] = {};
    b.coins = Math.max(0, Math.floor(Number(b.coins) || 0)); b.gems = Math.max(0, Math.floor(Number(b.gems) || 0));
    return b;
  } catch { return blank(); }
}
function save(b) { try { window.localStorage.setItem(KEY, JSON.stringify(b)); } catch { /* storage unavailable */ } }
// construction materials (build.js, buildcore.js MATS): { scrap, crystal, timber, ice, cable } in the same save
export function mats() { const b = bank(); return b.mats && typeof b.mats === 'object' ? { ...b.mats } : {}; }
export function addMats(delta) {
  const b = bank();
  const m = b.mats && typeof b.mats === 'object' ? b.mats : {};
  for (const k of Object.keys(delta || {})) { const v = Math.floor(Number(delta[k]) || 0); if (v) m[k] = Math.max(0, (Math.floor(Number(m[k]) || 0)) + v); }
  b.mats = m; save(b);
  return { ...m };
}
const missionsDone = () => { try { const v = JSON.parse(window.localStorage.getItem(MKEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };

// ---------------------------------------------------------------- equipment
// slot: 'gear' or 'charm' (one of each per hero). Every number stays within the validator's loose margins
// (glide ≤ 2.6 s, dash ≤ 4.32 m, run ≤ +8 %), so a perk never opens a path the level was built to close.
export const ITEMS = [
  { id: 'vera_struts', hero: 'vera', slot: 'gear', icon: '🪽', cost: [120, 0], name: T('Wing Struts', 'Распорки крыльев'), desc: T('Glide a little longer (2.6 s instead of 2.5).', 'Планирование чуть дольше (2,6 с вместо 2,5).'), perk: { glideTime: 2.6 } },
  { id: 'vera_boots', hero: 'vera', slot: 'gear', icon: '🥾', cost: [90, 0], name: T('Grip Boots', 'Цепкие ботинки'), desc: T('Better grip on ice: start and stop faster.', 'Лучше держат на льду: быстрее разгон и остановка.'), perk: { iceGrip: 0.36 } },
  { id: 'vera_cell', hero: 'vera', slot: 'charm', icon: '🔋', cost: [80, 2], name: T('Spare Cell', 'Запасная батарея'), desc: T('+1 heart for Vera.', '+1 сердце для Веры.'), perk: { hearts: 1 } },
  { id: 'vera_magnet', hero: 'vera', slot: 'charm', icon: '🧲', cost: [90, 0], name: T('Pocket Magnet', 'Карманный магнит'), desc: T('Coins within 2.5 m fly to Vera.', 'Монеты в радиусе 2,5 м летят к Вере.'), perk: { magnetR: 2.5 } },
  { id: 'pix_paws', hero: 'pix', slot: 'gear', icon: '🐾', cost: [140, 0], name: T('Spring Paws', 'Пружинные лапы'), desc: T('Dash 8 % further (4.3 m).', 'Рывок на 8 % дальше (4,3 м).'), perk: { dashK: 1.08 } },
  { id: 'pix_claws', hero: 'pix', slot: 'gear', icon: '❄️', cost: [80, 0], name: T('Ice Claws', 'Ледяные когти'), desc: T('Better grip on ice.', 'Лучше держат на льду.'), perk: { iceGrip: 0.38 } },
  { id: 'pix_heart', hero: 'pix', slot: 'charm', icon: '💗', cost: [60, 2], name: T('Spare Heart', 'Запасное сердце'), desc: T('+1 heart for Pix.', '+1 сердце для Пикс.'), perk: { hearts: 1 } },
  { id: 'pix_tail', hero: 'pix', slot: 'charm', icon: '✨', cost: [100, 0], name: T('Lucky Tail', 'Хвост удачи'), desc: T('Coins within 3 m fly to Pix.', 'Монеты в радиусе 3 м летят к Пикс.'), perk: { magnetR: 3 } },
  { id: 'brick_cleats', hero: 'brick', slot: 'gear', icon: '⛓️', cost: [110, 0], name: T('Ice Cleats', 'Шипы для льда'), desc: T('Much better grip on ice.', 'Гораздо лучше держат на льду.'), perk: { iceGrip: 0.42 } },
  { id: 'brick_treads', hero: 'brick', slot: 'gear', icon: '⚙️', cost: [130, 0], name: T('Oiled Treads', 'Смазанные шарниры'), desc: T('Brick runs 4 % faster.', 'Брик бегает на 4 % быстрее.'), perk: { runK: 1.04 } },
  { id: 'brick_plating', hero: 'brick', slot: 'charm', icon: '🛡️', cost: [90, 1], name: T('Rift Plating', 'Броня разлома'), desc: T('Starts every level with an 8 s shield.', 'В начале каждого уровня — щит на 8 с.'), perk: { startShield: 8 } },
  { id: 'brick_core', hero: 'brick', slot: 'charm', icon: '🔶', cost: [80, 2], name: T('Spare Core', 'Запасное ядро'), desc: T('+1 heart for Brick.', '+1 сердце для Брика.'), perk: { hearts: 1 } },
];
const ITEM = Object.fromEntries(ITEMS.map((it) => [it.id, it]));
const HERO_NAME = { vera: T('Vera', 'Вера'), pix: T('Pix', 'Пикс'), brick: T('Brick', 'Брик') };
const SLOT_NAME = { gear: T('Gear', 'Снаряжение'), charm: T('Charm', 'Амулет') };

function wornItems(b, hero) { return Object.values(b.worn[hero] || {}).map((id) => ITEM[id]).filter((it) => it && b.owned[it.id]); }
// a hero's stats with the worn equipment (a copy; the game's HEROES stays as it is)
export function heroPerks(id, S) {
  const b = bank();
  const list = wornItems(b, id);
  if (!list.length) return S;
  const out = { ...S };
  for (const it of list) {
    const p = it.perk;
    if (p.hearts) out.hearts = (out.hearts || 0) + p.hearts;
    if (p.glideTime) out.glideTime = p.glideTime;
    if (p.iceGrip) out.iceGrip = p.iceGrip;
    if (p.dashK) out.dashK = p.dashK;
    if (p.runK) out.run = (out.run || 0) * p.runK;
    if (p.magnetR) out.magnetR = p.magnetR;
    if (p.startShield) out.startShield = p.startShield;
  }
  out.perks = list.map((it) => it.id);
  return out;
}

// ---------------------------------------------------------------- per level facts (cached)
const levelCache = new Map();
function levelInfo(i) {
  if (levelCache.has(i)) return levelCache.get(i);
  const lv = LEVELS[i];
  const puzzles = lv && lv.def ? levelPuzzles(lv.def, i) : [];
  const gems = puzzles.length + 1;                // a vault per puzzle and the hidden one
  const ids = [...puzzles.map((p) => `L${i + 1}:${p.id}`), `L${i + 1}:hid`];
  const info = { puzzles, gems, ids };
  levelCache.set(i, info);
  return info;
}
function chapters() {
  const out = [];
  LEVELS.forEach((lv, i) => { if (lv.chapter || !out.length) out.push({ name: lv.chapter || T('Chapter 1', 'Глава 1'), from: i, to: i }); else out[out.length - 1].to = i; });
  return out;
}

// ---------------------------------------------------------------- quests
function questList() {
  const ch = chapters();
  const q = [
    { id: 'q_first', title: T('Clear your first level', 'Пройди первый уровень'), need: 1, have: (b, p) => Object.values(p.levels).filter((l) => l.stars > 0).length, reward: [30, 0] },
    { id: 'q_nohit', title: T('Finish a level without taking a hit', 'Пройди уровень без единого удара'), need: 1, have: (b) => Object.keys(b.nohit).length, reward: [60, 0] },
    { id: 'q_puzzles5', title: T('Solve 5 puzzles', 'Реши 5 загадок'), need: 5, have: (b) => Object.keys(b.solved).length, reward: [0, 1] },
    { id: 'q_stars', title: T('Get 3 stars on 5 levels', 'Получи 3 звезды на 5 уровнях'), need: 5, have: (b, p) => Object.values(p.levels).filter((l) => l.stars >= 3).length, reward: [100, 0] },
    { id: 'q_shop', title: T('Buy your first piece of equipment', 'Купи первое снаряжение'), need: 1, have: (b) => Object.keys(b.owned).length, reward: [25, 0] },
    { id: 'q_coins', title: T('Bank 500 coins in total', 'Накопи 500 монет за всё время'), need: 500, have: (b) => b.earned, reward: [0, 1] },
    { id: 'q_missions', title: T('Complete 10 missions', 'Выполни 10 миссий'), need: 10, have: () => missionsDone().length, reward: [0, 2] },
    { id: 'q_bosses', title: T('Defeat 3 bosses', 'Победи 3 боссов'), need: 3, have: (b, p) => BOSS_LEVELS.filter((n) => p.levels[n] && p.levels[n].stars > 0).length, reward: [0, 2] },
    { id: 'q_nohit5', title: T('Finish 5 levels without taking a hit', 'Пройди 5 уровней без единого удара'), need: 5, have: (b) => Object.keys(b.nohit).length, reward: [0, 2] },
    { id: 'q_puzzles_all', title: T('Solve every puzzle', 'Реши все загадки'), need: LEVELS.reduce((a, _, i) => a + levelInfo(i).puzzles.length, 0), have: (b) => Object.keys(b.solved).length, reward: [0, 5] },
    // online co-op (counted only from team missions the server confirmed; see grant() below)
    { id: 'q_coop1', title: T('Finish a team mission online', 'Выполни командную миссию онлайн'), need: 1, have: (b) => Number(b.coop.wins) || 0, reward: [40, 0] },
    { id: 'q_coop_trio', title: T('Finish a team mission with three players', 'Выполни командную миссию втроём'), need: 1, have: (b) => Number(b.coop.trios) || 0, reward: [0, 1] },
    { id: 'q_coop5', title: T('Finish 5 different team missions', 'Выполни 5 разных командных миссий'), need: 5, have: (b) => Object.keys(b.coop.missions || {}).length, reward: [0, 2] },
  ];
  ch.forEach((c, k) => {
    const ids = [];
    for (let i = c.from; i <= c.to; i++) ids.push(...levelInfo(i).ids);
    q.push({ id: `q_gems_ch${k + 1}`, title: T(`Find every diamond in chapter ${k + 1}`, `Найди все алмазы в главе ${k + 1}`), need: ids.length, have: (b) => ids.filter((id) => b.found[id]).length, reward: [0, 2] });
  });
  return q;
}
function questState(b) {
  const p = progress('neon-rift');
  return questList().map((qq) => {
    const have = Math.min(qq.need, Math.floor(qq.have(b, p) || 0));
    return { ...qq, have, done: have >= qq.need, claimed: !!b.claimed[qq.id] };
  });
}
const claimable = (b) => questState(b).filter((qq) => qq.done && !qq.claimed).length;

// ---------------------------------------------------------------- online rewards (online.js, teams.js)
// Called only with amounts the server returned for a run or a team quest it verified (nr_claim_coop, nr_team_claim).
// coop = { mission, trio } also counts the team mission for the co-op quests and badges.
export const COOP_BADGES = [
  { id: 'link', icon: '🤝', name: T('First Link', 'Первая связка'), test: (c) => (c.wins | 0) >= 1 },
  { id: 'trio', icon: '🔺', name: T('Trio', 'Трио'), test: (c) => (c.trios | 0) >= 1 },
  { id: 'ten', icon: '🎖️', name: T('Team Player', 'Командный игрок'), test: (c) => (c.wins | 0) >= 10 },
  { id: 'tour', icon: '🧭', name: T('Globetrotter', 'Путешественник'), test: (c) => Object.keys(c.missions || {}).length >= 10 },
];
export function grant({ coins = 0, gems = 0, coop = null } = {}) {
  const b = bank();
  const c = Math.max(0, Math.floor(Number(coins) || 0));
  const g = Math.max(0, Math.floor(Number(gems) || 0));
  b.coins += c; b.gems += g; b.earned += c;
  const fresh = [];
  if (coop && coop.mission) {
    const k = b.coop;
    k.wins = (k.wins | 0) + 1;
    if (coop.trio) k.trios = (k.trios | 0) + 1;
    k.missions = k.missions && typeof k.missions === 'object' ? k.missions : {};
    k.missions[coop.mission] = (k.missions[coop.mission] | 0) + 1;
    k.badges = k.badges && typeof k.badges === 'object' ? k.badges : {};
    for (const bd of COOP_BADGES) if (!k.badges[bd.id] && bd.test(k)) { k.badges[bd.id] = Date.now(); fresh.push(bd); }
  }
  save(b);
  return { coins: b.coins, gems: b.gems, badges: fresh };
}
const priceText = (c) => [c[0] ? `◉ ${fmtNum(c[0])}` : '', c[1] ? `◆ ${c[1]}` : ''].filter(Boolean).join(' + ');

// the last level's rewards, for the result screen (set in finish(), shown by withEconomy's result())
let pending = null;

// ---------------------------------------------------------------- in a level
export function createRunEconomy({ heroes = [], pk = null, index = 0, def = {}, api = null } = {}) {
  let started = false;
  const MAG = { x: 0, y: 0, z: 0 };
  return {
    hasDiamond: (id) => !!bank().found[id],
    addDiamond(id) {
      const b = bank();
      if (b.found[id]) return false;
      b.found[id] = 1; b.gems += 1;
      save(b);
      return true;
    },
    puzzle(id) { const b = bank(); if (!b.solved[id]) { b.solved[id] = 1; save(b); } },
    update(dt, t, mode) {
      if (mode !== 'play') return;
      if (!started) {
        started = true;
        for (const hh of heroes) if (hh.S && hh.S.startShield && hh.pw) hh.pw.shield = Math.max(hh.pw.shield || 0, hh.S.startShield);
      }
      for (const hh of heroes) {
        const S = hh.S || {};
        // Wing Struts: the game refills 2.5 s of glide on the ground; top it up to the strut's 2.6 s
        if (S.glideTime && hh.alive && hh.body.grounded) hh.glideFuel = Math.max(hh.glideFuel || 0, S.glideTime);
        // a pocket magnet pulls nearby coins (the magnet power-up still does its own, bigger pull)
        if (S.magnetR && hh.alive && pk && pk.debug && !(hh.pw && hh.pw.magnet > 0)) {
          const b = hh.body;
          MAG.x = b.pos.x; MAG.y = b.pos.y + (S.height || 1) * 0.5; MAG.z = b.pos.z;
          for (const c of pk.debug.coins) {
            if (c.taken) continue;
            const dx = MAG.x - c.x; const dy = MAG.y - c.y; const dz = MAG.z - c.z;
            const d = Math.hypot(dx, dy, dz);
            if (d < S.magnetR && d > 0.01) { const k = Math.min(1, (dt * 9) / d); c.x += dx * k; c.y += dy * k; c.z += dz * k; }
          }
        }
      }
    },
    // the level is won: bank the coins, pay star premiums, a first mission's diamond, open the chest
    finish(r) {
      const b = bank();
      const n = index + 1;
      const lines = [];
      let coins = Math.max(0, r.coins | 0);
      let gems = 0;
      const prevStars = b.starsPaid[n] || 0;
      const premium = Math.max(0, (r.stars | 0) - prevStars) * 15;
      if (premium) { b.starsPaid[n] = r.stars; coins += premium; }
      if (r.met && !b.missionGem[n]) { b.missionGem[n] = 1; gems += 1; }
      if (!r.hits) b.nohit[n] = 1;
      // the chest: a few coins for the run, more for stars, puzzles and a clean run; now and then a diamond
      const pz = r.puzzles || { solved: 0 };
      const chest = 5 + 5 * (r.stars | 0) + 10 * (pz.solved | 0) + (r.hits ? 0 : 10);
      const lucky = (r.stars | 0) >= 3 && Math.random() < 0.2;
      coins += chest; if (lucky) gems += 1;
      b.coins += coins; b.gems += gems; b.earned += coins; b.runs += 1; b.chests += 1;
      save(b);
      pending = { level: n, run: Math.max(0, r.coins | 0), premium, chest, lucky, gems, missionGem: gems - (lucky ? 1 : 0), total: coins, gemsFound: pz.gems ? pz.gems.length : 0, wallet: { coins: b.coins, gems: b.gems } };
      lines.push([tr(T('Banked', 'В копилку')), `◉ +${fmtNum(coins)}${gems ? ` · ◆ +${gems}` : ''}`]);
      return { stats: lines, score: 0 };
    },
    state() { const b = bank(); return { coins: b.coins, gems: b.gems, found: Object.keys(b.found).length, perks: heroes.map((hh) => [hh.id, (hh.S && hh.S.perks) || []]) }; },
    dispose() {},
  };
}

// ---------------------------------------------------------------- the menus
export function withEconomy(Base) {
  return class RiftGame extends Base {
    constructor(root, cfg) {
      super(root, cfg);
      // a language switch repaints the menu (game.js calls menu()): keep an open economy screen open
      window.addEventListener('neonrift:lang', () => { this.keepEco = this.mode === 'menu' ? this.ecoScreen : null; });
    }
    // the level menu with the wallet and the three economy buttons
    menu() {
      if (this.keepEco) { const s = this.keepEco; this.keepEco = null; this.openEco(s); return; }
      this.ecoScreen = null;
      super.menu();
      try { this.view.querySelector('.lv-head')?.after(this.ecoBar()); } catch (err) { console.warn('Neon Rift: economy bar', err); }
    }
    ecoBar() {
      const b = bank();
      const n = claimable(b);
      const btn = (label, ic, screen, badge) => {
        const el = h('button', { class: 'g-btn nr-eco-btn', type: 'button', onclick: () => { sfx.click(); this.openEco(screen); } }, h('span', { class: 'nr-eco-ic', 'aria-hidden': 'true' }, ic), tr(label));
        if (badge) el.append(h('span', { class: 'nr-eco-badge', 'aria-label': tr(T(`${badge} to claim`, `можно забрать: ${badge}`)) }, String(badge)));
        return el;
      };
      return h('div', { class: 'nr-eco-bar' },
        h('span', { class: 'nr-wallet', 'aria-label': tr(T(`${b.coins} coins, ${b.gems} diamonds`, `${b.coins} монет, ${b.gems} алмазов`)) },
          h('span', { class: 'nr-coin' }, '◉ ', h('b', null, fmtNum(b.coins))), h('span', { class: 'nr-gem' }, '◆ ', h('b', null, String(b.gems)))),
        h('span', { class: 'nr-eco-btns' },
          btn(T('Quests', 'Задания'), '📜', 'quests', n),
          btn(T('Shop', 'Магазин'), '🛒', 'shop', 0),
          btn(T('Inventory', 'Снаряжение'), '🎒', 'inventory', 0)));
    }
    openEco(screen) {
      this.reset('menu');
      this.ecoScreen = screen;
      const back = h('button', { class: 'g-btn g-btn--ghost nr-eco-back', type: 'button', onclick: () => { sfx.click(); this.menu(); } }, tr(T('← All levels', '← Все уровни')));
      const b = bank();
      const title = { quests: T('Quests', 'Задания'), shop: T('Shop', 'Магазин'), inventory: T('Inventory', 'Снаряжение') }[screen];
      const head = h('div', { class: 'lv-head nr-eco-head' },
        h('div', null, h('p', { class: 'g-kicker' }, 'Neon Rift'), h('h2', null, tr(title))),
        h('div', { class: 'lv-head-r' }, h('span', { class: 'nr-wallet' }, h('span', { class: 'nr-coin' }, '◉ ', h('b', null, fmtNum(b.coins))), h('span', { class: 'nr-gem' }, '◆ ', h('b', null, String(b.gems)))), back));
      const tabs = h('div', { class: 'nr-eco-tabs', role: 'tablist' }, ...['quests', 'shop', 'inventory'].map((s) => h('button', {
        class: 'g-btn nr-eco-tab' + (s === screen ? ' on' : ''), type: 'button', role: 'tab', 'aria-selected': String(s === screen), onclick: () => { sfx.click(); this.openEco(s); },
      }, tr({ quests: T('Quests', 'Задания'), shop: T('Shop', 'Магазин'), inventory: T('Inventory', 'Снаряжение') }[s]))));
      this.view.append(head, tabs);
      const body = h('div', { class: 'nr-eco-body' });
      this.view.append(body);
      if (screen === 'quests') this.paintQuests(body);
      else if (screen === 'shop') this.paintShop(body);
      else this.paintInventory(body);
      back.focus({ preventScroll: true });
    }
    paintQuests(body) {
      const b = bank();
      const fill = (pct) => { const el = h('i', { class: 'nr-q-fill' }); el.style.width = `${Math.max(0, Math.min(100, pct))}%`; return el; };
      const list = h('ul', { class: 'nr-quests' });
      for (const qq of questState(b)) {
        const pct = Math.round((qq.have / qq.need) * 100);
        const claim = qq.done && !qq.claimed ? h('button', { class: 'g-btn g-btn--primary nr-claim', type: 'button', onclick: () => {
          const bb = bank();
          if (bb.claimed[qq.id]) return;
          bb.claimed[qq.id] = 1; bb.coins += qq.reward[0]; bb.gems += qq.reward[1]; bb.earned += qq.reward[0];
          save(bb); sfx.power();
          this.openEco('quests');
        } }, tr(T('Claim', 'Забрать')), ' ', priceText(qq.reward)) : h('span', { class: 'nr-q-reward' }, qq.claimed ? tr(T('✓ claimed', '✓ получено')) : priceText(qq.reward));
        list.append(h('li', { class: 'nr-quest' + (qq.done ? ' done' : '') + (qq.claimed ? ' claimed' : '') },
          h('span', { class: 'nr-q-t' }, tr(qq.title)),
          h('span', { class: 'nr-q-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(qq.need), 'aria-valuenow': String(qq.have) }, fill(pct)),
          h('span', { class: 'nr-q-n' }, `${fmtNum(qq.have)} / ${fmtNum(qq.need)}`),
          claim));
      }
      body.append(h('h3', { class: 'nr-eco-sub' }, tr(T('Quests', 'Задания'))), list);
      // per level: puzzle, diamonds, mission, clean run
      const p = progress('neon-rift');
      const done = missionsDone();
      const table = h('div', { class: 'nr-lvq' });
      LEVELS.forEach((lv, i) => {
        const info = levelInfo(i);
        const open = i === 0 || (p.levels[i] && p.levels[i].stars > 0);
        const solved = info.puzzles.filter((P) => b.solved[`L${i + 1}:${P.id}`]).length;
        const gems = info.ids.filter((id) => b.found[id]).length;
        const cell = (ok, text) => h('span', { class: 'nr-lvq-c' + (ok ? ' ok' : '') }, text);
        table.append(h('div', { class: 'nr-lvq-r' + (open ? '' : ' locked') },
          h('span', { class: 'nr-lvq-n' }, String(i + 1).padStart(2, '0')),
          h('span', { class: 'nr-lvq-name' }, tr(lv.name)),
          cell(info.puzzles.length && solved >= info.puzzles.length, `🧩 ${solved}/${info.puzzles.length}`),
          cell(gems >= info.gems, `◆ ${gems}/${info.gems}`),
          cell(done.includes(i + 1), `🎯 ${done.includes(i + 1) ? '✓' : '—'}`),
          cell(!!b.nohit[i + 1], `🛡 ${b.nohit[i + 1] ? '✓' : '—'}`)));
      });
      body.append(h('h3', { class: 'nr-eco-sub' }, tr(T('Level by level: puzzle · diamonds · mission · no hits', 'По уровням: загадка · алмазы · миссия · без ударов'))), table);
    }
    paintShop(body) {
      const b = bank();
      for (const hero of ['vera', 'pix', 'brick']) {
        const row = h('div', { class: 'nr-shop-row' });
        for (const it of ITEMS.filter((x) => x.hero === hero)) {
          const own = !!b.owned[it.id];
          const can = !own && b.coins >= it.cost[0] && b.gems >= it.cost[1];
          const buy = h('button', { class: 'g-btn' + (can ? ' g-btn--primary' : '') + ' nr-buy', type: 'button', disabled: own || !can, onclick: () => {
            const bb = bank();
            if (bb.owned[it.id] || bb.coins < it.cost[0] || bb.gems < it.cost[1]) return;
            bb.coins -= it.cost[0]; bb.gems -= it.cost[1]; bb.owned[it.id] = 1;
            // wear it right away when that slot is free
            if (!bb.worn[hero][it.slot]) bb.worn[hero][it.slot] = it.id;
            save(bb); sfx.power();
            this.openEco('shop');
            toast(this.toasts, T(`${tr(it.name, 'en')} — bought${bb.worn[hero][it.slot] === it.id ? ' and equipped' : ''}.`, `${tr(it.name, 'ru')} — куплено${bb.worn[hero][it.slot] === it.id ? ' и надето' : ''}.`), 'good', 2200);
          } }, own ? tr(T('Owned', 'Куплено')) : `${tr(T('Buy', 'Купить'))} · ${priceText(it.cost)}`);
          row.append(h('div', { class: 'nr-item' + (own ? ' own' : '') },
            h('span', { class: 'nr-item-ic', 'aria-hidden': 'true' }, it.icon),
            h('span', { class: 'nr-item-t' }, h('b', null, tr(it.name)), h('small', null, tr(SLOT_NAME[it.slot]))),
            h('span', { class: 'nr-item-d' }, tr(it.desc)),
            buy));
        }
        body.append(h('h3', { class: `nr-eco-sub nr-eco-sub--${hero}` }, tr(HERO_NAME[hero])), row);
      }
      body.append(h('p', { class: 'g-dim nr-eco-note' }, tr(T('Coins come from the levels, star premiums, chests and quests. Diamonds are rare: puzzle vaults, hidden spots, first-time missions and some quests.', 'Монеты дают уровни, премии за звёзды, сундуки и задания. Алмазы редки: тайники загадок, спрятанные места, первые выполненные миссии и некоторые задания.'))));
    }
    paintInventory(body) {
      const b = bank();
      // construction materials (gathered in levels, spent in the Hideout and at build spots)
      const have = b.mats && typeof b.mats === 'object' ? b.mats : {};
      body.append(h('h3', { class: 'nr-eco-sub' }, tr(T('Materials', 'Материалы'))),
        h('div', { class: 'nr-inv-mats' }, ...MAT_IDS.map((m) => h('span', { class: 'nr-inv-mat nr-inv-mat--' + m, title: tr(MATS[m].name) },
          h('i', { 'aria-hidden': 'true' }, MATS[m].icon), h('b', null, fmtNum(Math.floor(Number(have[m]) || 0))), h('small', null, tr(MATS[m].name))))),
        h('p', { class: 'g-dim nr-eco-note' }, tr(T('Drones and turrets drop scrap and cable, each world its own material; salvage caches wait beside checkpoints. Build with them in the Hideout and at build spots.', 'Дроны и турели роняют лом и кабель, каждый мир — свой материал; тайники со снабжением ждут у чекпоинтов. Строй из них в Убежище и на стройплощадках.'))));
      for (const hero of ['vera', 'pix', 'brick']) {
        const slots = h('div', { class: 'nr-inv-row' });
        for (const slot of ['gear', 'charm']) {
          const mine = ITEMS.filter((it) => it.hero === hero && it.slot === slot && b.owned[it.id]);
          const box = h('div', { class: 'nr-inv-slot' }, h('p', { class: 'nr-inv-h' }, tr(SLOT_NAME[slot])));
          if (!mine.length) box.append(h('p', { class: 'g-dim nr-inv-empty' }, tr(T('Nothing yet — see the shop.', 'Пока пусто — загляни в магазин.'))));
          for (const it of mine) {
            const on = b.worn[hero][slot] === it.id;
            box.append(h('button', { class: 'g-btn nr-wear' + (on ? ' on' : ''), type: 'button', 'aria-pressed': String(on), onclick: () => {
              const bb = bank();
              bb.worn[hero][slot] = bb.worn[hero][slot] === it.id ? undefined : it.id;
              if (!bb.worn[hero][slot]) delete bb.worn[hero][slot];
              save(bb); sfx.click();
              this.openEco('inventory');
            } }, h('span', { class: 'nr-item-ic', 'aria-hidden': 'true' }, it.icon), h('span', null, h('b', null, tr(it.name)), h('small', null, tr(it.desc))), h('span', { class: 'nr-wear-s' }, on ? tr(T('✓ worn', '✓ надето')) : tr(T('wear', 'надеть')))));
          }
          slots.append(box);
        }
        body.append(h('h3', { class: `nr-eco-sub nr-eco-sub--${hero}` }, tr(HERO_NAME[hero])), slots);
      }
      body.append(h('p', { class: 'g-dim nr-eco-note' }, tr(T('One gear and one charm per hero. Equipment works in every level, the arena too.', 'Каждому герою — одно снаряжение и один амулет. Снаряжение работает на всех уровнях и на арене.'))));
    }
    // the brief: this level's puzzle, diamonds and mission at a glance
    brief(i) {
      super.brief(i);
      if (i === 'endless') return;
      try {
        const info = levelInfo(i);
        const b = bank();
        const gems = info.ids.filter((id) => b.found[id]).length;
        const list = h('ul', { class: 'nr-brief-eco' });
        for (const P of info.puzzles) list.append(h('li', { class: b.solved[`L${i + 1}:${P.id}`] ? 'done' : '' }, h('span', { class: 'tag tag--pz' }, tr(T('PUZZLE', 'ЗАГАДКА'))), h('span', null, tr(P.title))));
        list.append(h('li', { class: gems >= info.gems ? 'done' : '' }, h('span', { class: 'tag tag--gem' }, '◆'), h('span', null, tr(T(`Diamonds here: ${gems} of ${info.gems} found (a vault and a hidden one)`, `Алмазы здесь: найдено ${gems} из ${info.gems} (тайник и спрятанный)`)))));
        const at = this.view.querySelector('.brief-wrap .brief');
        if (at) at.after(list);
      } catch (err) { console.warn('Neon Rift: brief extras', err); }
    }
    // the result: the reward chest
    result(i, r) {
      super.result(i, r);
      if (!r || !r.won || !pending) return;
      const R = pending; pending = null;
      try {
        const lines = h('ul', { class: 'nr-chest-l' });
        if (R.run) lines.append(h('li', null, tr(T('Coins collected', 'Собрано монет')), h('b', null, `◉ +${fmtNum(R.run)}`)));
        if (R.premium) lines.append(h('li', null, tr(T('Star premium', 'Премия за звёзды')), h('b', null, `◉ +${fmtNum(R.premium)}`)));
        lines.append(h('li', null, tr(T('Reward chest', 'Сундук с наградой')), h('b', null, `◉ +${fmtNum(R.chest)}${R.lucky ? ' · ◆ +1' : ''}`)));
        if (R.missionGem) lines.append(h('li', null, tr(T('First time on the mission', 'Миссия выполнена впервые')), h('b', null, '◆ +1')));
        const chest = h('button', { class: 'nr-chest', type: 'button', 'aria-label': tr(T('Open the reward chest', 'Открыть сундук')) }, h('span', { class: 'nr-chest-lid', 'aria-hidden': 'true' }), h('span', { class: 'nr-chest-box', 'aria-hidden': 'true' }), h('span', { class: 'nr-chest-t' }, tr(T('Tap to open', 'Нажми, чтобы открыть'))));
        const wrap = h('div', { class: 'nr-chest-wrap' }, chest, lines, h('p', { class: 'nr-chest-w' }, tr(T('In the bank', 'В копилке')), ': ', h('b', null, `◉ ${fmtNum(R.wallet.coins)}`), ' · ', h('b', null, `◆ ${R.wallet.gems}`)));
        const open = () => { if (wrap.classList.contains('open')) return; wrap.classList.add('open'); try { sfx.power(); } catch { /* ignore */ } };
        chest.addEventListener('click', open);
        const timer = window.setTimeout(open, 900);
        const prev = this.cleanup;
        this.cleanup = () => { window.clearTimeout(timer); if (prev) prev(); };
        const at = this.view.querySelector('.result .res-stats');
        if (at) at.after(wrap); else this.view.append(wrap);
      } catch (err) { console.warn('Neon Rift: chest', err); }
    }
  };
}
export const _lang = () => LANG;
