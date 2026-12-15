// VERAQIS Play — NEON RIFT: co-op missions (coop.js) — one team mission per level, for players online together.
// Every level from 2 on has its own mission (a name, a goal and a reward); they are built from a few mechanics that
// need people, not one hero: plates held down at the same moment, switches on together, split routes (everyone
// collects), a relay (shards picked up in turns), everyone in the air at once, a huddle at checkpoints, a shared
// timer, a team hit budget. The host's game tracks the mission (online.js feeds it); the reward is paid to every
// participant only after the server has checked the run (nr_claim_coop in _dev/online/schema.sql, which holds the
// same ids, levels, rewards and minimum times — keep both in step).
// Other modules add their own missions with registerCoopMission() (e.g. building-based ones): see _dev/online/API.md.
const T = (en, ru) => ({ en, ru });

// level (1-based), kind, params, title, goal, reward { coins, gems (first clear), points (team) }, minSec (server floor)
const LIST = [
  [2, 'switches', {}, T('Live Wires', 'Под напряжением'), T('Have every switch on at the same moment.', 'Включите все рубильники одновременно.'), 50, 18],
  [3, 'plates', { hold: 2 }, T('Counterweight', 'Противовес'), T('Hold both pressure plates down together for 2 seconds.', 'Держите обе нажимные плиты вместе 2 секунды.'), 55, 20],
  [4, 'relay', { n: 4 }, T('Echo Relay', 'Эхо-эстафета'), T('Take turns with the shards: 4 hand-offs between players.', 'Собирайте осколки по очереди: 4 передачи хода между игроками.'), 55, 20],
  [5, 'airtime', { n: 3 }, T('Sky Dance', 'Танец в небе'), T('Every player’s hero in the air at once — 3 times.', 'Герои всех игроков одновременно в воздухе — 3 раза.'), 55, 20],
  [6, 'guard', { max: 3 }, T('Under the Radar', 'Ниже радаров'), T('The whole team takes no more than 3 hits.', 'Вся команда получает не больше 3 ударов.'), 60, 22],
  [7, 'split', { each: 3 }, T('Two Forges', 'Две кузни'), T('Split up: every player picks up at least 3 shards.', 'Разделитесь: каждый игрок собирает не меньше 3 осколков.'), 60, 22],
  [8, 'plates', { hold: 1 }, T('Shield Breakers', 'Ломатели щитов'), T('Stand on both plates at the same moment.', 'Встаньте на обе плиты в один момент.'), 70, 25],
  [9, 'airtime', { n: 5 }, T('Formation Dive', 'Прыжок строем'), T('Everyone in the air at once — 5 times.', 'Все в воздухе одновременно — 5 раз.'), 60, 22],
  [10, 'huddle', { n: 2, r: 5 }, T('Lamp Circle', 'Круг фонарей'), T('Gather everyone’s heroes together at 2 checkpoints.', 'Соберите героев всех игроков вместе у 2 чекпоинтов.'), 65, 25],
  [11, 'switches', {}, T('Jaw Lock', 'Замок для пасти'), T('Every switch on at once.', 'Все рубильники включены одновременно.'), 75, 28],
  [12, 'plates', { hold: 3 }, T('Steady Hearts', 'Твёрдые сердца'), T('Hold both plates together for 3 seconds.', 'Держите обе плиты вместе 3 секунды.'), 80, 30],
  [13, 'relay', { n: 5 }, T('Prism Relay', 'Призменная эстафета'), T('5 shard hand-offs between players.', '5 передач осколков между игроками.'), 65, 22],
  [14, 'guard', { max: 4 }, T('Clean Containment', 'Чистая изоляция'), T('No more than 4 hits for the whole team.', 'Не больше 4 ударов на всю команду.'), 70, 25],
  [15, 'timer', { k: 1 }, T('Meltdown Clock', 'Часы перегрева'), T('Finish together under par on the shared timer.', 'Пройдите вместе быстрее нормы по общему таймеру.'), 70, 25],
  [16, 'plates', { hold: 1 }, T('Blueprint Lock', 'Замок чертежа'), T('Both plates down at the same moment.', 'Обе плиты нажаты в один момент.'), 80, 30],
  [17, 'huddle', { n: 3, r: 5 }, T('Warm Huddle', 'Согреться вместе'), T('Huddle together at 3 checkpoints.', 'Соберитесь вместе у 3 чекпоинтов.'), 70, 25],
  [18, 'relay', { n: 6 }, T('Signal Relay', 'Сигнальная эстафета'), T('6 shard hand-offs between players.', '6 передач осколков между игроками.'), 75, 25],
  [19, 'timer', { k: 1 }, T('Outrun the Snow', 'Обогнать лавину'), T('Finish under par on the shared timer.', 'Пройдите быстрее нормы по общему таймеру.'), 75, 22],
  [20, 'guard', { max: 5 }, T('Dragon Wardens', 'Стражи от дракона'), T('No more than 5 hits for the whole team.', 'Не больше 5 ударов на всю команду.'), 85, 30],
  [21, 'airtime', { n: 4 }, T('Ride the Wind', 'Оседлать ветер'), T('Everyone in the air at once — 4 times.', 'Все в воздухе одновременно — 4 раза.'), 70, 22],
  [22, 'switches', {}, T('Four Keys', 'Четыре ключа'), T('Every switch on at the same moment.', 'Все рубильники включены в один момент.'), 75, 25],
  [23, 'split', { each: 3 }, T('Storm Scouts', 'Разведка в грозу'), T('Every player picks up at least 3 shards.', 'Каждый игрок собирает не меньше 3 осколков.'), 80, 25],
  [24, 'plates', { hold: 2 }, T('Spring the Trap', 'Захлопнуть ловушку'), T('Hold both plates together for 2 seconds.', 'Держите обе плиты вместе 2 секунды.'), 90, 35],
];
// levels added later (chapters 6–7) get the shared timer until they register their own mission
const SPARE = [25, 26, 27, 28, 29, 30, 31, 32];
// the construction module's joint missions (joint.js; the game runs them as api.index 101…, so level = 102…):
// building together is the mission, so winning one online is the team mission
const JOINTS = [['flood', T('Rising Tide', 'Прилив')], ['barricade', T('Hold the Line', 'Держать строй')], ['lift', T('Counterweight', 'Противовес')],
  ['storm', T('Storm Shelter', 'Укрытие от бури')], ['repair', T('Reactor Repair', 'Ремонт реактора')], ['twin', T('Twin Bridges', 'Два моста')], ['beacon', T('Beacon Tower', 'Башня-маяк')]];

export const COOP_MISSIONS = {};
const byLevel = new Map();      // level (1-based) -> [def, …] (the first one is played)
function put(def) {
  COOP_MISSIONS[def.id] = def;
  const arr = byLevel.get(def.level) || [];
  const i = arr.findIndex((d) => d.id === def.id);
  if (i >= 0) arr.splice(i, 1);
  if (def.replace) arr.unshift(def); else arr.push(def);
  byLevel.set(def.level, arr);
}
for (const [level, kind, params, title, goal, coins, points] of LIST) {
  put({ id: `c${String(level).padStart(2, '0')}`, level, kind, params, title, goal, reward: { coins, gems: 1, points }, minSec: 20 });
}
JOINTS.forEach(([id, title], i) => {
  put({ id: `j-${id}`, level: 102 + i, kind: 'win', params: {}, title, goal: T('Finish the joint mission together online.', 'Пройдите совместную миссию вместе онлайн.'), reward: { coins: 70, gems: 1, points: 25 }, minSec: 30 });
});
for (const level of SPARE) {
  put({ id: `c${level}`, level, kind: 'timer', params: { k: 1.1 }, title: T('Beat the Clock', 'Наперегонки со временем'), goal: T('Finish together within par + 10 % on the shared timer.', 'Пройдите вместе за норму + 10 % по общему таймеру.'), reward: { coins: 60, gems: 1, points: 20 }, minSec: 20 });
}

// A module's own mission: { id, level (1-based), title {en,ru}, goal {en,ru}, reward { coins, gems, points }, minSec,
//   replace (play it instead of the built-in one), kind: 'custom', check(ctx, dt, events) -> { have, need, done, failed } }.
// The server pays only for ids it knows: add the same row to nr_coop_missions (see _dev/online/API.md).
export function registerCoopMission(def) {
  if (!def || typeof def.id !== 'string' || !/^[a-z0-9_-]{2,40}$/.test(def.id) || !(def.level >= 1)) throw new Error('registerCoopMission: id and level needed');
  if (def.kind === 'custom' && typeof def.check !== 'function') throw new Error('registerCoopMission: custom missions need check()');
  put({ kind: 'custom', params: {}, reward: { coins: 50, gems: 0, points: 15 }, minSec: 20, ...def });
}
export function missionFor(index) { const arr = byLevel.get(index + 1); return arr && arr.length ? arr[0] : null; }
export function missionsFor(index) { return (byLevel.get(index + 1) || []).slice(); }

// ---------------------------------------------------------------- the tracker (runs on the host)
// ctx = { W, heroes, owner(i) -> player key | null, players() -> number connected, st, par }
export function createTracker(def, ctx) {
  const { W } = ctx;
  const D = (W && W.debug) || {};
  let kind = def.kind;
  const P = def.params || {};
  // a level without the props a mechanic needs falls back to a relay (always possible with two players)
  if (kind === 'plates' && !((D.plates || []).length >= 2)) kind = 'relay';
  if (kind === 'switches' && !((D.switches || []).length >= 2)) kind = 'relay';
  if (kind === 'huddle' && !((D.checkpoints || []).length >= 1)) kind = 'relay';
  const s = { have: 0, need: 1, done: false, failed: false, t: 0, by: new Map(), last: null, air: false, seen: new Set() };
  const owned = () => { const out = []; for (let i = 0; i < ctx.heroes.length; i++) if (ctx.owner(i)) out.push(ctx.heroes[i]); return out; };
  const byOwner = (heroId) => { const i = ctx.heroes.findIndex((hh) => hh.id === heroId); return i >= 0 ? ctx.owner(i) : null; };
  if (kind === 'plates') s.need = (D.plates || []).length;
  else if (kind === 'switches') s.need = (D.switches || []).length;
  else if (kind === 'relay') s.need = P.n || 3;
  else if (kind === 'airtime') s.need = P.n || 3;
  else if (kind === 'split') s.need = P.each || 3;
  else if (kind === 'huddle') s.need = Math.min(P.n || 2, (D.checkpoints || []).length);
  else if (kind === 'guard') s.need = P.max ?? 3;
  else if (kind === 'timer') s.need = Math.round((ctx.par || 120) * (P.k || 1));
  else if (kind === 'win') s.need = 1;

  function update(dt, evs) {
    if (s.done && kind !== 'guard' && kind !== 'timer') return;
    s.t += dt;
    if (kind === 'custom') {
      const r = def.check(ctx, dt, evs) || {};
      s.have = r.have | 0; s.need = r.need || s.need; if (r.done) s.done = true; if (r.failed) s.failed = true;
      return;
    }
    if (kind === 'plates' || kind === 'switches') {
      const recs = kind === 'plates' ? D.plates : D.switches;
      let n = 0;
      for (const r of recs) if (kind === 'plates' ? r.pressed : r.on) n++;
      s.have = n;
      if (n >= s.need && owned().length >= 2) { s.hold = (s.hold || 0) + dt; if (s.hold >= (P.hold || 0.25)) s.done = true; } else s.hold = 0;
    } else if (kind === 'relay' || kind === 'split') {
      for (const e of evs || []) {
        if (!e || e.type !== 'shard') continue;
        const who = byOwner(e.hero);
        if (!who) continue;
        s.by.set(who, (s.by.get(who) || 0) + 1);
        if (kind === 'relay' && s.last && who !== s.last) s.have++;
        s.last = who;
      }
      if (kind === 'split') {
        const counts = [...s.by.values()];
        const players = Math.max(2, ctx.players());
        s.have = counts.length >= players ? Math.min(...counts) : 0;
        s.counts = counts;
      }
      if (s.have >= s.need) s.done = true;
    } else if (kind === 'airtime') {
      const team = owned();
      const allUp = team.length >= 2 && team.every((hh) => hh.alive && !hh.body.grounded && hh.sinceGround > 0.12);
      if (allUp && !s.air) s.have++;
      s.air = allUp;
      if (s.have >= s.need) s.done = true;
    } else if (kind === 'huddle') {
      const team = owned();
      if (team.length >= 2) {
        const cps = D.checkpoints || [];
        for (let i = 0; i < cps.length; i++) {
          if (s.seen.has(i)) continue;
          const c = cps[i];
          const r = P.r || 5;
          if (team.every((hh) => hh.alive && Math.hypot(hh.body.pos.x - c.x, hh.body.pos.z - c.z) < r && Math.abs(hh.body.pos.y - c.y) < 3)) { s.seen.add(i); s.have = s.seen.size; }
        }
      }
      if (s.have >= s.need) s.done = true;
    } else if (kind === 'guard') {
      s.have = (ctx.st.hits || 0) + (ctx.st.respawns || 0);
      if (s.have > s.need) s.failed = true;
    } else if (kind === 'timer') {
      s.have = Math.floor(ctx.st.time || 0);
      if ((ctx.st.time || 0) > s.need) s.failed = true;
    }
  }
  return {
    def, kind,
    update,
    // at the portal: did the team make it?
    success() { return kind === 'guard' || kind === 'timer' || kind === 'win' ? !s.failed : s.done && !s.failed; },
    // compact progress for the snapshot / HUD: [have, need, done, failed]
    state() { return [s.have | 0, s.need | 0, s.done ? 1 : 0, s.failed ? 1 : 0]; },
  };
}

// the line on the HUD, from the compact state (guests get it from the host's snapshots)
export function missionLine(def, st, tr) {
  if (!def) return '';
  const [have, need, done, failed] = st || [0, 0, 0, 0];
  const mark = failed ? '✗' : done ? '✓' : '◇';
  let prog = '';
  if (def.kind === 'timer') prog = `${fmt(have)} / ${fmt(need)}`;
  else if (def.kind === 'guard') prog = tr({ en: `hits ${have} / ${need}`, ru: `ударов ${have} / ${need}` });
  else if (need) prog = `${Math.min(have, need)} / ${need}`;
  return `${mark} ${tr(def.title)} · ${prog}`;
}
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
