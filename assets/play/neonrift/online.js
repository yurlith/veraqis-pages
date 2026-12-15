// VERAQIS Play — NEON RIFT: online play (online.js) — rooms, host-authoritative co-op, team missions, the Online menu.
// Guest play stays the default; nothing here touches the network until the player opens Online (or comes back from
// a sign-in link / an invite link). The backend (net.js) is Supabase when configured, the local test backend with
// ?debug, otherwise the Online menu says "coming soon".
//
// A room (code ABC234, 2–3 players): the host's game runs the simulation exactly as the same-screen co-op does —
// stepHero(hero, dt, input) with one input object per player — and guests send their inputs (sequence-numbered,
// presses as counters so a lost or doubled packet never loses or repeats a jump). The host broadcasts compact
// snapshots (~16 Hz): heroes, enemies, shards, switches, crates, signals, the clock and the team mission. Guests
// predict their own hero (instant controls), smooth it towards the host's, and show the others ~0.1 s in the past,
// interpolated. The guest's world runs locally (doors, platforms, effects) and is corrected from the snapshots;
// damage, deaths, the portal and rewards are decided by the host only. Joining mid-level, a dropped guest (the hero
// idles; the host may take it), reconnecting (the same hero comes back) and the host leaving (the session ends
// for everyone) are handled. No chat — quick emotes only.
// Other modules can send their own game actions through the same host: see `relay` below and _dev/online/API.md.
import { h, sfx, toast, progress } from '../core.js';
import { tr, LANG, fmtNum } from './i18n.js';
import { getBackend, errText, errCode, hasOnlineTrace, cspAllowsOnline } from './net.js';
import { paintAccount, syncSave, loadProfile, lastSync } from './account.js';
import { paintTeam } from './teams.js';
import { missionFor, createTracker, missionLine, COOP_MISSIONS } from './coop.js';
import { grant, bank, COOP_BADGES } from './economy.js';
import { LEVELS } from './levels.js';
import { buildNet } from './build.js';
import { JOINT } from './joint.js';

const T = (en, ru) => ({ en, ru });
const L = (en, ru) => tr({ en, ru });
const qs = () => { try { return new URLSearchParams(window.location.search); } catch { return new URLSearchParams(); } };
const DEBUG = qs().has('debug');
const PROTO = 1;
const SNAP_MS = 60;           // host → guests, ~16 Hz
const INPUT_MS = 50;          // guest → host while the input changes
const KEEP_MS = 250;          // guest → host when nothing changes
const STATE_MS = 1500;        // room state repeated (late joiners, lost packets)
const STALE_IN = 0.6;         // s without input from a guest → that hero stops
const HOST_LOST = 2.5;        // s without the host → "reconnecting…"
const HOST_GONE = 60;         // s without the host → the session ends (a 'bye' ends it at once)
const ROOM_MAX = 3;
const HERO_IDS = ['vera', 'pix', 'brick'];
const HERO_NAME = { vera: T('Vera', 'Вера'), pix: T('Pix', 'Пикс'), brick: T('Brick', 'Брик') };
const HERO_COL = { vera: '#a78bfa', pix: '#5ee7ff', brick: '#ffb347' };
const EMOTES = [['👋', T('Hi!', 'Привет!')], ['👍', T('Nice!', 'Класс!')], ['❗', T('Look here!', 'Сюда!')], ['⏳', T('Wait for me', 'Подожди')], ['❤️', T('Thanks!', 'Спасибо!')], ['🚀', T('Let’s go!', 'Погнали!')]];
const now = () => performance.now() / 1000;
const r2 = (v) => Math.round(v * 100) / 100;
const pidOf = () => {
  try { let p = window.sessionStorage.getItem('nr.pid'); if (!p) { p = Math.random().toString(36).slice(2, 10); window.sessionStorage.setItem('nr.pid', p); } return p; } catch { return Math.random().toString(36).slice(2, 10); }
};

// ---------------------------------------------------------------- the session (one per tab)
const S = {
  be: null, beTried: false, profile: null, game: null, room: null, link: null, lastRun: null,
  pid: pidOf(), names: new Map(), ui: new Set(), notice: null,
};
const changed = () => { for (const f of S.ui) { try { f(); } catch { /* a closed screen */ } } };
async function backend() {
  if (S.be || S.beTried) return S.be;
  S.beTried = true;
  S.be = await getBackend();
  if (S.be) {
    S.be.onAuth(async (u) => {
      S.profile = u ? await loadProfile(S.be) : null;
      if (u) syncSave(S.be).then(() => changed());
      changed();
    });
    await S.be.ready;
    if (S.be.user()) S.profile = await loadProfile(S.be);
  }
  return S.be;
}
const nameOf = (uid) => (S.names.get(uid) || {}).nickname || L('Player', 'Игрок');
async function fetchNames(uids) {
  const want = [...new Set(uids)].filter((u) => u && !S.names.has(u));
  if (!want.length || !S.be) return;
  try { const r = await S.be.rpc('names', { ids: want }); for (const [k, v] of Object.entries(r || {})) S.names.set(k, v); changed(); } catch { /* names stay generic */ }
}

// ---------------------------------------------------------------- the generic relay (for other modules)
// relay.on(kind, apply(payload, { by, self })) · relay.check(kind, valid(payload, by) -> bool) (host side) ·
// relay.sync(kind, { get, set }) (state for late joiners) · relay.send(kind, payload) -> Promise<boolean>.
// Offline the command is checked and applied at once; online every command goes through the host, which checks it,
// applies it and passes it on in one order to everybody (the sender included).
const handlers = new Map();
const checks = new Map();
const syncs = new Map();
export const relay = {
  get online() { return !!(S.room && S.room.live); },
  get host() { return !S.room || S.room.isHost; },
  get me() { return S.pid; },
  on(kind, fn) { handlers.set(kind, fn); return () => handlers.delete(kind); },
  check(kind, fn) { checks.set(kind, fn); return () => checks.delete(kind); },
  sync(kind, io) { syncs.set(kind, io); return () => syncs.delete(kind); },
  send(kind, payload) {
    const R = S.room;
    if (!R || !R.live) return Promise.resolve(applyCmd(kind, payload, S.pid, true));
    return R.command(kind, payload);
  },
};
function applyCmd(kind, p, by, check) {
  try {
    if (check && checks.has(kind) && !checks.get(kind)(p, by)) return false;
    const fn = handlers.get(kind);
    if (fn) fn(p, { by, self: by === S.pid });
    return true;
  } catch (err) { if (DEBUG) console.warn('relay', kind, err); return false; }
}

// ---------------------------------------------------------------- the shared team base
// teamBase.open(team, io) for the Hideout module: every member who opens the base joins the team channel; the
// member who has been there longest is the host — it checks and applies each command, passes it on in order and
// saves the base on the server (nr_team_base_put, a few seconds after the last change). When the host leaves, the
// next member takes over with the state it already has.
// io = { apply(kind, payload, { by, self }), check?(kind, payload, by) -> bool, get() -> data, set(data), onPeers?(n) }
// -> Promise<{ send(kind, payload) -> Promise<boolean>, load() -> { data, rev }, saveNow(), host (get), peers(), close() }>
export const teamBase = {
  async open(team, io) {
    const be = await backend();
    if (!be || !be.user() || !team || !team.id) throw new Error('nr:auth');
    const since = Date.now();
    const peers = new Map();
    const pending = new Map();
    let cseq = 0; let rev = 0; let saveT = 0; let closed = false; let dirty = false;
    const loaded = await be.rpc('team_base_get');
    rev = loaded ? loaded.rev | 0 : 0;
    if (loaded && loaded.data != null) { try { io.set(loaded.data); } catch { /* the module decides */ } }
    const hostKey = () => [[S.pid, since], ...[...peers].map(([k, m]) => [k, m.since || 0])].sort((x, y) => x[1] - y[1] || (x[0] < y[0] ? -1 : 1))[0][0];
    const isHost = () => hostKey() === S.pid;
    const run = (kind, p, by) => {
      try { if (isHost() && io.check && !io.check(kind, p, by)) return false; io.apply(kind, p, { by, self: by === S.pid }); return true; } catch { return false; }
    };
    const put = async () => { dirty = false; const r = await be.rpc('team_base_put', { data: io.get(), rev }); rev = r.rev; };
    const save = () => {
      dirty = true;
      window.clearTimeout(saveT);
      saveT = window.setTimeout(async () => {
        if (closed || !isHost()) return;
        try { await put(); } catch (e) {
          if (errCode(e) === 'conflict') { try { const cur = await be.rpc('team_base_get'); rev = cur.rev | 0; save(); } catch { /* next change saves */ } }
        }
      }, 2500);
    };
    const ch = be.channel(`team:${team.id}`, {
      key: S.pid,
      onPresence(list) {
        const before = peers.size;
        peers.clear();
        for (const { key, meta } of list) if (key !== S.pid && meta) peers.set(key, meta);
        if (isHost() && peers.size > before) ch.send({ t: 'sy', d: io.get(), rev });
        io.onPeers?.(peers.size + 1);
      },
      onMessage(m, from) {
        if (!m || closed) return;
        if (m.t === 'cm' && isHost()) { const ok = run(m.k, m.p, from); ch.send(ok ? { t: 'cx', k: m.k, p: m.p, by: from, n: m.n } : { t: 'cr', by: from, n: m.n }); if (ok) save(); }
        else if (m.t === 'cx' && !isHost()) { run(m.k, m.p, m.by); if (m.by === S.pid) { const f = pending.get(m.n); if (f) { pending.delete(m.n); f(true); } } }
        else if (m.t === 'cr' && m.by === S.pid) { const f = pending.get(m.n); if (f) { pending.delete(m.n); f(false); } }
        else if (m.t === 'sy' && !isHost()) { try { io.set(m.d); rev = m.rev | 0; } catch { /* ignore */ } }
      },
    });
    await ch.ready;
    ch.track({ pid: S.pid, uid: be.user().id, since });
    return {
      get host() { return isHost(); },
      peers: () => peers.size + 1,
      load: () => be.rpc('team_base_get'),
      send(kind, payload) {
        if (isHost()) { const ok = run(kind, payload, S.pid); if (ok) { ch.send({ t: 'cx', k: kind, p: payload, by: S.pid, n: ++cseq }); save(); } return Promise.resolve(ok); }
        const n = ++cseq;
        ch.send({ t: 'cm', k: kind, p: payload, n });
        return new Promise((res) => { pending.set(n, res); window.setTimeout(() => { if (pending.delete(n)) res(false); }, 8000); });
      },
      saveNow() { if (isHost()) save(); },
      close() { closed = true; window.clearTimeout(saveT); if (dirty && isHost()) put().catch(() => {}); ch.leave(); },
    };
  },
};

// ---------------------------------------------------------------- rooms
class Room {
  constructor({ id, code, isHost }) {
    this.id = id; this.code = code; this.isHost = isHost;
    this.live = false; this.ch = null;
    this.peers = new Map();          // pid -> { pid, uid, hero, host, on, seen }
    this.phase = 'lobby'; this.level = null; this.match = null; this.mission = null; this.ru = 0;
    this.own = {};                   // hero id -> pid (the host decides)
    this.lastHero = {};              // pid -> hero id (for reconnects)
    this.order = [];                 // pids in join order
    this.n = 0; this.cseq = 0; this.cn = 0; this.pending = new Map();
    this.hostSeen = now(); this.hostKey = null; this.lost = false; this.ended = false;
    this.timer = 0;
  }
  async open() {
    const u = S.be.user();
    this.ch = S.be.channel(`room:${this.code}`, {
      key: S.pid,
      onMessage: (m, from) => this.onMessage(m, from),
      onPresence: (list) => this.onPresence(list),
      onStatus: (s) => { if (DEBUG) console.info('room status', s); },
    });
    await this.ch.ready;
    this.live = true;
    this.ch.track({ pid: S.pid, uid: u ? u.id : '', hero: (S.profile && S.profile.hero) || 'vera', host: this.isHost, v: PROTO });
    if (this.isHost) { this.order = [S.pid]; this.broadcastState(); } else this.hello();
    this.timer = window.setInterval(() => this.tick(), 500);
  }
  send(m) { if (this.ch && this.live) this.ch.send(m); }
  hello() { this.send({ t: 'hi', v: PROTO }); this.helloAt = now(); }
  tick() {
    if (!this.live) return;
    // this tab was busy (building a level): don't count that silence against the others
    const t = now();
    if (t - (this.tickAt || t) > 1.5) { this.hostSeen = Math.max(this.hostSeen, t); for (const p of this.peers.values()) p.seen = t; }
    this.tickAt = t;
    if (this.isHost) { if (now() - (this.stateAt || 0) > STATE_MS / 1000) this.broadcastState(); return; }
    const quiet = now() - this.hostSeen;
    if (quiet > HOST_LOST && !this.lost) { this.lost = true; changed(); }
    if (quiet > HOST_GONE) this.end(T('The host is gone — the session ended.', 'Хост пропал — сессия завершена.'));
    // not listed by the host yet (just joined, or back after a drop): say hello again
    if (!this.listed && now() - (this.helloAt || 0) > 1.5) this.hello();
  }
  onPresence(list) {
    const seen = new Set();
    for (const { key, meta } of list) {
      if (!meta || key === S.pid) continue;
      seen.add(key);
      const p = this.peers.get(key) || { pid: key, seen: now() };
      Object.assign(p, { uid: meta.uid, hero: meta.hero, host: !!meta.host, on: true });
      this.peers.set(key, p);
      if (p.host) this.hostKey = key;
    }
    for (const [k, p] of this.peers) {
      if (!seen.has(k) && p.on) {
        p.on = false;
        if (this.isHost) { S.link?.onLeave?.(k); this.broadcastState(); }
      }
    }
    fetchNames([...this.peers.values()].map((p) => p.uid));
    changed();
  }
  players() { return [S.pid, ...[...this.peers.values()].filter((p) => p.on).map((p) => p.pid)]; }
  connected(pid) { return pid === S.pid || !!(this.peers.get(pid) && this.peers.get(pid).on); }
  onMessage(m, from) {
    if (!m || typeof m !== 'object' || this.ended) return;
    const p = this.peers.get(from);
    if (p) {
      p.seen = now();
      // back after a drop (or after this tab was busy): the host gives the hero back without waiting for a hello
      if (!p.on) { p.on = true; if (this.isHost && m.t !== 'hi') { S.link?.onHello?.(from); this.broadcastState(); } changed(); }
    }
    if (this.isHost) {
      if (m.t === 'hi') {
        if (!this.order.includes(from)) this.order.push(from);
        if (!this.peers.has(from)) this.peers.set(from, { pid: from, on: true, seen: now() });
        const n = this.players().length;
        if (n > ROOM_MAX) { this.send({ t: 'full', to: from }); return; }
        S.link?.onHello?.(from);
        this.broadcastState();
        for (const [k, io] of syncs) { try { this.send({ t: 'sy', k, d: io.get() }); } catch { /* ignore */ } }
      } else if (m.t === 'in') S.link?.onInput?.(from, m);
      else if (m.t === 'bd' || m.t === 'bq') S.link?.onBuild?.(from, m);
      else if (m.t === 'cl') S.link?.onClaim?.(from, m.hero);
      else if (m.t === 'em') showEmote(from, m);
      else if (m.t === 'cm') this.hostCommand(m, from);
      return;
    }
    if (from === this.hostKey || m.t === 'st' || m.t === 'sn') { this.hostSeen = now(); if (this.lost) { this.lost = false; this.hello(); changed(); } }
    if (m.t === 'st') this.onState(m);
    else if (m.t === 'sn') S.link?.onSnap?.(m);
    else if (m.t === 'end') S.link?.onEnd?.(m);
    else if (m.t === 'bx' || m.t === 'bs' || m.t === 'bm') S.link?.onBuild?.(from, m);
    else if (m.t === 'em') showEmote(from, m);
    else if (m.t === 'cx') { applyCmd(m.k, m.p, m.by, false); if (m.by === S.pid) this.resolve(m.n, true); }
    else if (m.t === 'cr') { if (m.by === S.pid) this.resolve(m.n, false); }
    else if (m.t === 'sy') { const io = syncs.get(m.k); if (io) { try { io.set(m.d); } catch { /* ignore */ } } }
    else if (m.t === 'full' && m.to === S.pid) this.end(T('That room is full.', 'Эта комната заполнена.'));
    else if (m.t === 'bye') this.end(T('The host left — the session ended.', 'Хост вышел — сессия завершена.'));
  }
  // ---- host
  broadcastState() {
    this.stateAt = now();
    this.send({ t: 'st', n: ++this.n, ph: this.phase, lv: this.level, ru: this.ru, mt: this.match, mi: this.mission, own: this.own, ps: this.players() });
    changed();
  }
  hostCommand(m, from) {
    const ok = applyCmd(m.k, m.p, from, true);
    if (ok) this.send({ t: 'cx', k: m.k, p: m.p, by: from, n: m.n });
    else this.send({ t: 'cr', by: from, n: m.n });
  }
  // ---- guest
  onState(m) {
    if (this.lastN && m.n < this.lastN && m.n > 2) return;
    this.lastN = m.n;
    this.listed = Array.isArray(m.ps) && m.ps.includes(S.pid);
    const was = this.phase;
    const wasRun = this.ru;
    this.phase = m.ph; this.level = m.lv; this.ru = m.ru | 0; this.match = m.mt || null; this.mission = m.mi || null; this.own = m.own || {};
    S.link?.onOwners?.();
    if (m.ph === 'level' && (was !== 'level' || wasRun !== this.ru)) followHost();
    else if (m.ph === 'lobby' && was === 'level') S.link?.onLobby?.();
    changed();
  }
  command(kind, payload) {
    if (this.isHost) {
      const ok = applyCmd(kind, payload, S.pid, true);
      if (ok) this.send({ t: 'cx', k: kind, p: payload, by: S.pid, n: ++this.cn });
      return Promise.resolve(ok);
    }
    const n = ++this.cseq;
    this.send({ t: 'cm', k: kind, p: payload, n });
    return new Promise((res) => {
      this.pending.set(n, res);
      window.setTimeout(() => this.resolve(n, false), 8000);
    });
  }
  resolve(n, ok) { const f = this.pending.get(n); if (f) { this.pending.delete(n); f(ok); } }
  end(why) {
    if (this.ended) return;
    this.ended = true;
    S.notice = why;
    leaveRoom(true);
  }
  close(sayBye) {
    this.live = false;
    window.clearInterval(this.timer);
    if (sayBye && this.isHost) { try { this.ch.send({ t: 'bye' }); } catch { /* ignore */ } }
    const ch = this.ch;
    window.setTimeout(() => { try { ch?.leave(); } catch { /* ignore */ } }, sayBye ? 150 : 0);
  }
}

const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => CODE_ABC[b % CODE_ABC.length]).join('');
async function createRoom() {
  const be = await backend();
  if (!be.user()) await be.signInAnon();
  if (!S.profile) S.profile = await loadProfile(be);
  let r = null;
  for (let i = 0; i < 4 && !r; i++) { try { r = await be.rpc('room_open', { code: newCode() }); } catch (e) { if (errCode(e) !== 'taken') throw e; } }
  if (!r) throw new Error('nr:unknown');
  const room = new Room({ id: r.room, code: r.code, isHost: true });
  S.room = room; S.notice = null;
  await room.open();
  changed();
  return room;
}
async function joinRoom(code) {
  const be = await backend();
  if (!be.user()) await be.signInAnon();
  if (!S.profile) S.profile = await loadProfile(be);
  const r = await be.rpc('room_join', { code: String(code || '').toUpperCase().trim() });
  const room = new Room({ id: r.room, code: r.code, isHost: false });
  S.room = room; S.notice = null;
  await room.open();
  changed();
  return room;
}
function leaveRoom(quiet) {
  const R = S.room;
  if (!R) return;
  S.room = null;
  if (R.isHost && S.be) S.be.rpc('room_close', { room: R.id }).catch(() => {});
  R.close(!quiet || R.isHost);
  // a level that was linked to the room ends cleanly: back to the Online screen
  if (S.link) { const l = S.link; S.link = null; l.detach(); }
  if (quiet && S.game && S.game.mode === 'play') S.game.openOnline('play');
  changed();
}
// the host started a level: guests jump in (from any menu; a solo level of their own is not interrupted)
function followHost() {
  const g = S.game;
  const R = S.room;
  if (!g || !R || R.isHost || R.phase !== 'level' || R.level == null) return;
  if (!followable(R.level)) { toast(g.toasts, T('The host is in their Hideout.', 'Хост в своём Убежище.'), 'info', 2600); return; }
  if (g.mode === 'play' && S.link && S.link.ru === R.ru) return;
  if (g.mode === 'play' && !S.link) { toast(g.toasts, T(`The host started ${runLabel(R.level)} — leave your level (Esc) to join.`, `Хост начал ${runLabel(R.level)} — выйди из своего (Esc), чтобы присоединиться.`), 'info', 4000); return; }
  window.setTimeout(() => { if (S.room === R && R.phase === 'level' && !(g.mode === 'play' && S.link && S.link.ru === R.ru)) g.run(R.level); }, 120);
}

// the shell's key for a run: a level index, or 'joint:<id>' / 'hideout' (hideout.js keeps it in api.key)
const runKey = (ctx) => (ctx.api && ctx.api.key != null ? ctx.api.key : ctx.index);
function runLabel(key) {
  if (typeof key === 'number') return L(`level ${key + 1}: ${tr(LEVELS[key] ? LEVELS[key].name : '')}`, `уровень ${key + 1}: ${tr(LEVELS[key] ? LEVELS[key].name : '')}`);
  const j = typeof key === 'string' && key.startsWith('joint:') ? JOINT.find((m) => 'joint:' + m.id === key) : null;
  if (j) return L(`the joint mission “${tr(j.name, 'en')}”`, `совместную миссию «${tr(j.name, 'ru')}»`);
  return L('the Hideout', 'Убежище');
}
// guests follow into story levels and joint missions; a host's own Hideout is theirs (its save must not mix)
const followable = (key) => typeof key === 'number' || (typeof key === 'string' && key.startsWith('joint:'));

// ---------------------------------------------------------------- build commands (build.js) through the host
// build.js routes every structure change through buildNet: a guest's command goes to the host, the host applies
// it (checking the materials) and passes the applied command on; late joiners get the host's snapshot, and joint
// missions get the host's mission clock every second.
function bridgeBuild(R, host) {
  if (!buildNet || typeof buildNet.attach !== 'function') return () => {};
  buildNet.attach({
    route(cmd) { if (host) return false; R.send({ t: 'bd', c: cmd }); return true; },
    onApplied(cmd, result) { if (host && result && result.ok) R.send({ t: 'bx', c: { ...cmd, id: result.id != null ? result.id : cmd.id } }); },
  });
  return () => { try { buildNet.detach(); } catch { /* ignore */ } };
}

// ---------------------------------------------------------------- emotes
function showEmote(from, m) {
  const e = EMOTES[m.e | 0];
  if (!e) return;
  const R = S.room;
  const who = from === S.pid ? (S.profile ? S.profile.nickname : L('You', 'Ты')) : nameOf(R && R.peers.get(from) ? R.peers.get(from).uid : '');
  S.link?.emote?.(m.hero, `${e[0]} ${who}: ${tr(e[1])}`);
  try { sfx.tone(880, 0.06, 'triangle', 0.04); } catch { /* ignore */ }
}
function sendEmote(i, heroId) {
  const m = { t: 'em', e: i, hero: heroId };
  S.room?.send(m);
  showEmote(S.pid, m);
}

// ---------------------------------------------------------------- the level link (game.js ↔ the room)
// game.js: const N = attachOnline(ctx) → null offline. ctx = { api, def, index, W, heroes, view, fx, sfx, st, par,
//   clock (get/set), active (get), mode (get), over (get), select(i, force), skip(), win(), quit(), paintHearts(i, hit),
//   coopOff(), toast(text, kind, ms) }.
export function attachOnline(ctx) {
  const R = S.room;
  if (!R || !R.live || !ctx || !ctx.W || ctx.def.arena || ctx.heroes.length < 2) return null;
  if (!R.isHost && !(R.phase === 'level' && R.level === runKey(ctx))) return null;
  if (S.link) S.link.detach();
  const link = R.isHost ? hostLink(R, ctx) : guestLink(R, ctx);
  S.link = link;
  ctx.coopOff();
  window.setTimeout(() => { try { ctx.skip(); } catch { /* ignore */ } }, 50);
  changed();
  return link;
}

function mkInput() { return { wx: 0, wz: 0, mag: 0, jumpHeld: false, jumpPressed: false, actionPressed: false, actionHeld: false, dashPressed: false, kickPressed: false, guardHeld: false, camYaw: 0, camPitch: 0 }; }
// hero flags in a snapshot
const F = { ground: 1, alive: 2, glide: 4, dash: 8, pound: 16, zap: 32, kick: 64, roll: 128, slide: 256, guard: 512, push: 1024, hurt: 2048, blink: 4096 };

// the HUD strip shared by host and guests: room, players, mission, status, emotes
function netHud(ctx, R) {
  const status = h('span', { class: 'nr-net-st' });
  const who = h('span', { class: 'nr-net-who' });
  const mission = h('span', { class: 'nr-net-mi' });
  const feed = h('div', { class: 'nr-net-feed', 'aria-live': 'polite' });
  const emo = h('div', { class: 'nr-net-emo', role: 'group', 'aria-label': L('Quick emotes', 'Быстрые эмоции') }, EMOTES.map(([ic, label], i) => {
    const b = h('button', { class: 'nr-net-eb', type: 'button', title: `${tr(label)} (${i < 4 ? i + 7 : ''})`.replace(' ()', ''), 'aria-label': tr(label) }, ic);
    b.addEventListener('click', () => { sendEmote(i, ctx.heroes[ctx.active] ? ctx.heroes[ctx.active].id : null); ctx.api.stage.focus({ preventScroll: true }); });
    return b;
  }));
  const el = h('div', { class: 'nr-net' }, h('div', { class: 'nr-net-bar' }, h('span', { class: 'nr-net-code' }, `🌐 ${R.code}`), who, status), mission, feed);
  ctx.view.append(el, emo);
  const onKey = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.target instanceof HTMLInputElement) return;
    const k = { Digit7: 0, Digit8: 1, Digit9: 2, Digit0: 3 }[e.code];
    if (k !== undefined) sendEmote(k, ctx.heroes[ctx.active] ? ctx.heroes[ctx.active].id : null);
  };
  document.addEventListener('keydown', onKey);
  let whoKey = '';
  return {
    paint(missionText, statusText) {
      const key = JSON.stringify([R.own, R.players(), [...S.names.keys()].length, ctx.active]);
      if (key !== whoKey) {
        whoKey = key;
        who.textContent = '';
        for (const hh of ctx.heroes) {
          const pid = R.own[hh.id];
          const label = !pid ? L('free', 'свободен') : pid === S.pid ? L('you', 'ты') : nameOf(R.peers.get(pid) ? R.peers.get(pid).uid : '');
          const off = pid && !R.connected(pid);
          const tag = h('span', { class: 'nr-net-p' + (off ? ' off' : '') + (pid === S.pid ? ' me' : '') }, h('i', null, tr(HERO_NAME[hh.id])), ' ', label + (off ? ' ⚠' : ''));
          tag.style.borderColor = HERO_COL[hh.id] || '#fff';
          who.append(tag);
        }
      }
      if (mission.textContent !== missionText) mission.textContent = missionText;
      if (status.textContent !== statusText) { status.textContent = statusText; status.classList.toggle('on', !!statusText); }
    },
    emote(heroId, text) {
      const line = h('p', null, text);
      feed.append(line);
      while (feed.children.length > 3) feed.firstChild.remove();
      window.setTimeout(() => line.remove(), 3600);
      const hh = ctx.heroes.find((x) => x.id === heroId);
      if (hh && ctx.fx.text) { try { const p = hh.body.pos.clone(); p.y += hh.S.height + 0.6; ctx.fx.text(p, text.split(' ')[0], HERO_COL[heroId] || '#fff'); } catch { /* ignore */ } }
    },
    dispose() { document.removeEventListener('keydown', onKey); el.remove(); emo.remove(); },
  };
}

// a team run is over: report it, then (when the mission was met) claim the reward the server works out
async function finishRun(run) {
  S.lastRun = run;
  changed();
  const be = S.be;
  if (!be || !be.user()) { run.state = 'error'; run.code = 'auth'; changed(); return; }
  for (let i = 0; i < 12 && !run.match; i++) { await new Promise((r) => window.setTimeout(r, 250)); run.match = S.room && S.room.match; }
  if (!run.match) { run.state = 'error'; run.code = 'not_member'; changed(); return; }
  try { await be.rpc('match_report', { match: run.match, success: !!run.ok, stars: run.stars | 0, seconds: r2(run.time || 0) }); } catch (e) { run.state = 'error'; run.code = errCode(e); changed(); return; }
  if (!run.ok) { run.state = 'failed'; changed(); return; }
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      const r = await be.rpc('claim_coop', { match: run.match });
      const g = grant({ coins: r.coins, gems: r.gems, coop: { mission: r.mission, trio: r.trio } });
      run.state = 'paid'; run.reward = r; run.badges = g.badges;
      break;
    } catch (e) {
      const c = errCode(e);
      if (c === 'not_yet' && attempt < 7) { await new Promise((res) => window.setTimeout(res, 700)); continue; }
      run.state = c === 'claimed' ? 'paid' : 'error'; run.code = c;
      break;
    }
  }
  changed();
  syncSave(be);
}

function hostLink(R, ctx) {
  const { heroes, W } = ctx;
  const def = missionFor(ctx.index);
  const rin = heroes.map(() => mkInput());
  const inAt = heroes.map(() => -9);
  const counts = new Map();           // pid -> { s, j, a, d, k, at }
  const evq = [];
  let snapAt = 0;
  let sn = 0;
  let wsKey = '';
  let wsAt = 0;
  let ended = false;
  const hostHero = () => (heroes[ctx.active] ? heroes[ctx.active].id : null);
  const connected = () => R.players().length;
  const tracker = def ? createTracker(def, { W, heroes, owner: (i) => R.own[heroes[i].id] || null, players: connected, st: ctx.st, par: ctx.par }) : null;
  R.phase = 'level'; R.level = runKey(ctx); R.mission = def ? def.id : null; R.match = null; R.ru = (R.ru | 0) + 1;
  const ru = R.ru;
  // who plays whom: the host keeps the hero it has; guests get their last hero, their favourite, or the next free one
  function assign(pid) {
    if (pid === S.pid) return;
    if (Object.values(R.own).includes(pid)) return;
    const free = heroes.map((x) => x.id).filter((id) => !R.own[id] || !R.connected(R.own[id]));
    const fav = R.peers.get(pid) && R.peers.get(pid).hero;
    const pick = [R.lastHero[pid], fav, ...free].find((id) => id && free.includes(id) && id !== hostHero());
    if (pick) { R.own[pick] = pid; R.lastHero[pid] = pick; }
  }
  R.own = {};
  if (hostHero()) R.own[hostHero()] = S.pid;
  for (const pid of [...new Set([...R.order, ...R.players()])].filter((p) => p !== S.pid && R.connected(p))) assign(pid);
  R.broadcastState();
  if (S.be) S.be.rpc('match_start', { room: R.id, level: ctx.index + 1, mission: R.mission || '' }).then((r) => { R.match = r && r.match; R.broadcastState(); }, (e) => { if (DEBUG) console.warn('match_start', e); });
  // effects the guests should see too (beams, shockwaves): recorded as they happen
  const fx = ctx.fx;
  const origBeam = fx.beam;
  const origWave = fx.shockwave;
  const v3 = (v) => (v ? [r2(v.x), r2(v.y), r2(v.z)] : null);
  if (origBeam) fx.beam = function beam(a, b, c, w) { evq.push(['b', v3(a), v3(b), c || '#5ee7ff']); return origBeam.apply(fx, arguments); };
  if (origWave) fx.shockwave = function wave(p, c, r) { evq.push(['w', v3(p), c || '#fff', r || 3]); return origWave.apply(fx, arguments); };
  const hud = netHud(ctx, R);
  const ownerIdx = (pid) => heroes.findIndex((x) => R.own[x.id] === pid);
  const unbuild = bridgeBuild(R, true);
  let buildAt = 0;
  const buildSnap = () => { try { const snap = buildNet.snapshot(); if (snap) R.send({ t: 'bs', s: snap }); } catch { /* no build here */ } };

  function snapshot() {
    const D = W.debug || {};
    const hs = heroes.map((hh) => {
      const b = hh.body;
      let f = 0;
      if (b.grounded) f |= F.ground; if (hh.alive) f |= F.alive; if (hh.gliding) f |= F.glide; if (hh.dashT > 0) f |= F.dash;
      if (hh.pound) f |= F.pound; if (hh.zapT > 0) f |= F.zap; if (hh.kickT > 0) f |= F.kick; if (hh.rollT > 0) f |= F.roll;
      if (hh.slideT > 0) f |= F.slide; if (hh.guard) f |= F.guard; if (b.pushing) f |= F.push; if (hh.hurtT > 0) f |= F.hurt; if (hh.inv > 0) f |= F.blink;
      return [r2(b.pos.x), r2(b.pos.y), r2(b.pos.z), r2(b.vel.x), r2(b.vel.y), r2(b.vel.z), r2(hh.yawVis), f, hh.hearts];
    });
    const a = {};
    for (const [pid, c] of counts) a[pid] = [c.s, Math.round((now() - c.at) * 1000)];
    const m = { t: 'sn', n: ++sn, w: r2(now()), c: r2(ctx.clock), tm: r2(ctx.st.time), sh: W.shards | 0, h: hs, a };
    if (tracker) m.ms = tracker.state();
    if (evq.length) m.ev = evq.splice(0, 24);
    evq.length = 0;
    // enemies on every other snapshot
    if (sn % 2 === 0 && D.enemies && D.enemies.length) {
      const en = [];
      for (let i = 0; i < D.enemies.length && en.length < 48; i++) {
        const e = D.enemies[i];
        if (e.gone) continue;
        const p = e.body ? e.body.pos : e;
        en.push([i, r2(p.x), r2(p.y), r2(p.z), r2(e.yaw || 0), e.alive ? 1 : 0, e.hp | 0, e.phase | 0]);
      }
      m.en = en;
    }
    // the world's switches and remembered states: when they change, and every second anyway
    const ws = {
      s: (D.shards || []).map((x, i) => (x.taken ? i : -1)).filter((i) => i >= 0),
      k: (D.cracked || []).map((x, i) => (!x.solid ? i : -1)).filter((i) => i >= 0),
      sw: (D.switches || []).map((x) => (x.on ? 1 : 0)).join(''),
      nd: (D.nodes || []).map((x) => (x.on ? 1 : 0)).join(''),
      sg: D.signals ? [...D.signals.values()].filter((x) => x.latch).map((x) => x.id) : [],
      cp: W.checkpoint ? W.checkpoint.index : -1,
    };
    const key = JSON.stringify(ws);
    if (key !== wsKey || now() - wsAt > 1) { wsKey = key; wsAt = now(); m.ws = ws; }
    if (sn % 2 === 1 && D.crates && D.crates.length) {
      m.cr = [];
      for (let i = 0; i < D.crates.length; i++) { const c = D.crates[i]; if (c.home && Math.hypot(c.x - c.home[0], c.y - c.home[1], c.z - c.home[2]) > 0.05) m.cr.push([i, r2(c.x), r2(c.y), r2(c.z)]); }
    }
    R.send(m);
  }

  return {
    live: true,
    host: true,
    ru,
    frame() {
      // the host plays whichever hero it has selected
      const mine = hostHero();
      if (mine && R.own[mine] !== S.pid) {
        for (const k of Object.keys(R.own)) if (R.own[k] === S.pid) delete R.own[k];
        R.own[mine] = S.pid;
        R.broadcastState();
      }
      const t = now();
      for (let i = 0; i < heroes.length; i++) if (t - inAt[i] > STALE_IN) { const r = rin[i]; r.wx = r.wz = r.mag = 0; r.jumpHeld = r.actionHeld = r.guardHeld = false; }
    },
    input(i) {
      const pid = R.own[heroes[i].id];
      if (!pid || pid === S.pid) return undefined;
      return R.connected(pid) ? rin[i] : null;
    },
    stepped() { for (const r of rin) { r.jumpPressed = r.actionPressed = r.dashPressed = r.kickPressed = false; } },
    world(evs, dt) {
      if (tracker && !ended) { try { tracker.update(dt, evs); } catch (err) { if (DEBUG) console.warn(err); } }
      if (evs) {
        for (const e of evs) {
          if (!e) continue;
          if (e.type === 'hurt' || e.type === 'void') evq.push(['h', e.hero]);
          else if (e.type === 'shard') evq.push(['s', e.hero]);
        }
      }
      const t = now();
      if (t - snapAt >= SNAP_MS / 1000) { snapAt = t; snapshot(); }
      // a joint mission's clock (water, waves, storm…) once a second
      if (t - buildAt > 1) { buildAt = t; try { const bs = buildNet.state && buildNet.state(); if (bs && bs.mission) R.send({ t: 'bm', m: bs.mission }); } catch { /* ignore */ } }
      const st = tracker ? tracker.state() : null;
      hud.paint(def ? missionLine(def, st, tr) : '', '');
      return evs;
    },
    selectable(i) { const pid = R.own[heroes[i].id]; return !pid || pid === S.pid || !R.connected(pid); },
    canSelect(i) {
      if (this.selectable(i)) return true;
      const pid = R.own[heroes[i].id];
      ctx.toast(T(`${tr(HERO_NAME[heroes[i].id], 'en')} is played by ${nameOf(R.peers.get(pid) ? R.peers.get(pid).uid : '')}.`, `За ${tr(HERO_NAME[heroes[i].id], 'ru')} играет ${nameOf(R.peers.get(pid) ? R.peers.get(pid).uid : '')}.`), 'info', 1800);
      return false;
    },
    // network events
    onInput(pid, m) {
      const i = ownerIdx(pid);
      // a new player starts from zero; one we lost and found again starts from where they are (no replayed presses)
      const c = counts.get(pid) || ((m.s | 0) <= 3 ? { s: -1, j: 0, a: 0, d: 0, k: 0 } : { s: -1, j: m.j | 0, a: m.a | 0, d: m.d | 0, k: m.k | 0 });
      if ((m.s | 0) <= c.s) return;            // old or doubled
      if (i >= 0) {
        const r = rin[i];
        const l = Math.hypot(+m.x || 0, +m.z || 0);
        r.wx = l > 1e-6 ? m.x / l : 0; r.wz = l > 1e-6 ? m.z / l : 0; r.mag = Math.max(0, Math.min(1, +m.m || 0));
        r.jumpHeld = !!(m.b & 1); r.actionHeld = !!(m.b & 2); r.guardHeld = !!(m.b & 4);
        if ((m.j | 0) > c.j) r.jumpPressed = true;
        if ((m.a | 0) > c.a) r.actionPressed = true;
        if ((m.d | 0) > c.d) r.dashPressed = true;
        if ((m.k | 0) > c.k) r.kickPressed = true;
        inAt[i] = now();
      }
      counts.set(pid, { s: m.s | 0, j: m.j | 0, a: m.a | 0, d: m.d | 0, k: m.k | 0, at: now() });
    },
    onHello(pid) { assign(pid); buildSnap(); },
    onBuild(pid, m) {
      if (m.t === 'bq') { buildSnap(); return; }
      // a guest's build command: the host applies it (its wallet rules, the guest as player 2) and passes it on
      if (m.t === 'bd' && m.c && typeof m.c === 'object') { try { buildNet.apply({ ...m.c, by: 'p2' }); } catch (err) { if (DEBUG) console.warn('build', err); } }
    },
    onLeave(pid) {
      // a dropped player's hero stands still and is free for the host; it comes back if they do
      const i = ownerIdx(pid);
      if (i >= 0) { delete R.own[heroes[i].id]; ctx.toast(T(`${nameOf(R.peers.get(pid) ? R.peers.get(pid).uid : '')} lost the connection — ${tr(HERO_NAME[heroes[i].id], 'en')} waits (you can take over).`, `${nameOf(R.peers.get(pid) ? R.peers.get(pid).uid : '')} потерял(а) связь — ${tr(HERO_NAME[heroes[i].id], 'ru')} ждёт (можешь взять управление).`), 'info', 3200); }
      counts.delete(pid);
    },
    onClaim(pid, heroIdx) {
      const hh = heroes[heroIdx | 0];
      if (!hh || R.own[hh.id] && R.connected(R.own[hh.id])) return;
      for (const k of Object.keys(R.own)) if (R.own[k] === pid) delete R.own[k];
      R.own[hh.id] = pid; R.lastHero[pid] = hh.id;
      counts.delete(pid);
      R.broadcastState();
    },
    emote(heroId, text) { hud.emote(heroId, text); },
    // the portal: the host's numbers go to everyone, then everyone reports to the server and claims
    onWin(r) {
      ended = true;
      const ok = tracker ? tracker.success() : false;
      const trio = connected() >= 3;
      R.send({ t: 'end', st: r.stars, al: r.all, fa: r.fast, me: r.met, tm: r2(ctx.st.time), ok, mi: R.mission, mt: R.match, n: connected() });
      finishRun({ level: runKey(ctx), mission: R.mission, match: R.match, ok, stars: r.stars, time: ctx.st.time, trio, state: 'pending' });
      return { ...r, stats: def ? [[L('Team mission', 'Командная миссия'), `${ok ? '✓' : '✗'} ${tr(def.title)}`]] : [] };
    },
    detach() {
      if (this.gone) return;
      this.gone = true;
      if (origBeam) fx.beam = origBeam;
      if (origWave) fx.shockwave = origWave;
      unbuild();
      hud.dispose();
      if (S.link === this) S.link = null;
      // back to the lobby unless the next level starts right away (restart / next level)
      window.setTimeout(() => { if (S.room === R && !S.link) { R.phase = 'lobby'; R.level = null; R.match = null; R.broadcastState(); } }, 600);
    },
    dispose() { this.detach(); },
  };
}

function guestLink(R, ctx) {
  const { heroes, W } = ctx;
  const def = R.mission ? COOP_MISSIONS[R.mission] : missionFor(ctx.index);
  const buf = [];                 // snapshots, oldest first
  let dMin = Infinity; let jitter = 0.03;
  let mine = -1;
  const pin = mkInput();
  let seq = 0; let sentAt = 0; let lastSent = '';
  const cnt = { j: 0, a: 0, d: 0, k: 0 };
  const sendT = new Map();        // seq -> local time
  const hist = [];                // { t, x, y, z } own predicted positions
  const corr = { x: 0, y: 0, z: 0 };
  let lastAck = -1;
  const enT = new Map();          // enemy index -> target
  const crT = new Map();          // crate index -> target
  let msState = null;
  let endMsg = null;
  let leftForLobby = false;
  const hud = netHud(ctx, R);
  const ru = R.ru;
  let snapSeen = now();
  const unbuild = bridgeBuild(R, false);
  R.send({ t: 'bq' });      // the host's structures, if this run has any

  function ownersChanged() {
    const want = heroes.findIndex((x) => R.own[x.id] === S.pid);
    if (want === mine) return;
    mine = want;
    if (mine >= 0) {
      const hh = heroes[mine];
      hh.gliding = false; hh.dashT = 0; hh.pound = null; hh.zapT = 0; hh.kickT = 0; hh.rollT = 0; hh.slideT = 0;
      ctx.select(mine, true);
      hist.length = 0; corr.x = corr.y = corr.z = 0;
    } else {
      // no hero for us (a full two-hero level): watch the host
      const hi = heroes.findIndex((x) => R.own[x.id] === R.hostKey);
      if (hi >= 0) ctx.select(hi, true);
    }
  }
  ownersChanged();

  // the moment the guest shows: a little in the past, so there are two snapshots to blend between
  function renderTime(t) { return t - dMin - Math.min(0.25, 0.1 + jitter); }
  function sample(rt) {
    if (!buf.length) return null;
    let a = buf[0]; let b = buf[0];
    for (let i = 0; i < buf.length; i++) { if (buf[i].w <= rt) a = buf[i]; if (buf[i].w >= rt) { b = buf[i]; break; } b = buf[i]; }
    const k = b.w > a.w ? Math.max(0, Math.min(1, (rt - a.w) / (b.w - a.w))) : 0;
    return { a, b, k, ahead: Math.max(0, Math.min(0.2, rt - b.w)) };
  }
  const lerp = (x, y, k) => x + (y - x) * k;
  const lerpAng = (x, y, k) => { let d = (y - x) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2; return x + d * k; };
  function setFlags(hh, f, remote) {
    hh.inv = f & F.blink ? Math.max(hh.inv, 0.2) : 0;
    hh.hurtT = f & F.hurt ? Math.max(hh.hurtT, 0.1) : 0;
    if (!remote) return;       // our own hero's movement state is our prediction's
    hh.body.grounded = !!(f & F.ground);
    hh.gliding = !!(f & F.glide); hh.dashT = f & F.dash ? 0.1 : 0; hh.pound = f & F.pound ? 'slam' : null; hh.zapT = f & F.zap ? 0.1 : 0;
    hh.kickT = f & F.kick ? 0.1 : 0; hh.rollT = f & F.roll ? 0.1 : 0; hh.slideT = f & F.slide ? 0.1 : 0; hh.guard = !!(f & F.guard); hh.body.pushing = !!(f & F.push);
    hh.sinceGround = f & F.ground ? 0 : 1;
  }
  function alive(hh, on, at) {
    if (on && !hh.alive) { hh.alive = true; hh.onRevive = null; if (at) { hh.body.pos.set(at[0], at[1], at[2]); hh.prev.copy(hh.body.pos); } hh.body.vel.set(0, 0, 0); if (hh === heroes[mine]) { hist.length = 0; corr.x = corr.y = corr.z = 0; } }
    else if (!on && hh.alive) { hh.alive = false; hh.deadT = 1e9; hh.onRevive = null; hh.body.vel.set(0, 0, 0); hh.gliding = false; hh.dashT = 0; hh.pound = null; }
  }
  function placeOthers(dt) {
    const s = sample(renderTime(now()));
    if (!s) return;
    const { a, b, k, ahead } = s;
    ctx.clock = lerp(a.c, b.c, k) + ahead;
    ctx.st.time = lerp(a.tm, b.tm, k) + ahead;
    for (let i = 0; i < heroes.length; i++) {
      if (i === mine) continue;
      const hh = heroes[i]; const ha = a.h[i]; const hb = b.h[i];
      if (!ha || !hb) continue;
      const jump = Math.hypot(hb[0] - ha[0], hb[1] - ha[1], hb[2] - ha[2]) > 3;
      const kk = jump ? 1 : k;
      const p = hh.body.pos;
      p.set(lerp(ha[0], hb[0], kk) + hb[3] * ahead, lerp(ha[1], hb[1], kk), lerp(ha[2], hb[2], kk) + hb[5] * ahead);
      hh.body.vel.set(hb[3], hb[4], hb[5]);
      hh.yaw = hh.yawVis = lerpAng(ha[6], hb[6], kk);
      hh.speedSm = Math.hypot(hb[3], hb[5]);
      const f = kk < 0.5 ? ha[7] : hb[7];
      alive(hh, !!(f & F.alive), null);
      setFlags(hh, f, true);
      hh.prev.copy(p);
      if (hh.hearts !== hb[8]) { const hit = hb[8] < hh.hearts; hh.hearts = hb[8]; ctx.paintHearts(i, hit); }
    }
    // enemies and crates glide to where the host has them
    const D = W.debug || {};
    const kk = Math.min(1, dt * 10);
    for (const [i, t] of enT) {
      const e = D.enemies && D.enemies[i];
      if (!e) continue;
      if (e.body) { e.body.pos.x += (t[1] - e.body.pos.x) * kk; e.body.pos.y += (t[2] - e.body.pos.y) * kk; e.body.pos.z += (t[3] - e.body.pos.z) * kk; e.x = e.body.pos.x; e.y = e.body.pos.y; e.z = e.body.pos.z; }
      else if (e.type !== 'turret') { e.x += (t[1] - e.x) * kk; e.y += (t[2] - e.y) * kk; e.z += (t[3] - e.z) * kk; }
      e.yaw = lerpAng(e.yaw || 0, t[4], kk);
      if (!t[5] && e.alive) { e.alive = false; e.state = 'dead'; e.deadT = 0; e.stun = 0; e.aimOn = false; if (e.type === 'turret') e.solid = true; }
      if (e.boss) { e.hp = t[6]; if (t[7]) e.phase = t[7]; }
    }
    for (const [i, t] of crT) {
      const c = D.crates && D.crates[i];
      if (!c) continue;
      c.x += (t[1] - c.x) * kk; c.y += (t[2] - c.y) * kk; c.z += (t[3] - c.z) * kk;
      try { W.syncBox(c); } catch { /* ignore */ }
    }
  }
  function applyWorld(ws) {
    const D = W.debug || {};
    for (const i of ws.s || []) { const x = D.shards && D.shards[i]; if (x && !x.taken) { x.taken = true; if (x.s) x.s.taken = 0.01; } }
    for (const i of ws.k || []) { const c = D.cracked && D.cracked[i]; if (c && c.solid) c.solid = false; }
    (D.switches || []).forEach((sw, i) => { const on = ws.sw && ws.sw[i] === '1'; if (sw.on !== on) { sw.on = on; if (sw.s) sw.s.on = on; } });
    (D.nodes || []).forEach((nd, i) => { const on = ws.nd && ws.nd[i] === '1'; if (nd.on !== on) { nd.on = on; if (nd.s) nd.s.on = on; } });
    if (D.signals) for (const id of ws.sg || []) { const s = D.signals.get(String(id)); if (s) s.latch = true; }
  }
  function correctOwn(m) {
    if (mine < 0) return;
    const hh = heroes[mine];
    const hs = m.h[mine];
    if (!hs) return;
    if (hh.hearts !== hs[8]) { const hit = hs[8] < hh.hearts; hh.hearts = hs[8]; ctx.paintHearts(mine, hit); if (hit) { try { ctx.sfx.bad(); } catch { /* ignore */ } } }
    const wasAlive = hh.alive;
    alive(hh, !!(hs[7] & F.alive), hs);
    setFlags(hh, hs[7], false);
    if (!hh.alive) { hh.body.pos.set(hs[0], hs[1], hs[2]); return; }
    if (!wasAlive) return;
    const ack = m.a && m.a[S.pid];
    if (!ack || ack[0] <= lastAck - 50) return;
    lastAck = ack[0];
    const t0 = sendT.get(ack[0]);
    if (t0 === undefined) return;
    const tp = t0 + ack[1] / 1000;
    // where we predicted ourselves at that moment
    let px = null;
    for (let i = hist.length - 1; i >= 0; i--) {
      if (hist[i].t <= tp) { const a = hist[i]; const b = hist[i + 1] || a; const k = b.t > a.t ? Math.min(1, (tp - a.t) / (b.t - a.t)) : 0; px = [lerp(a.x, b.x, k), lerp(a.y, b.y, k), lerp(a.z, b.z, k)]; break; }
    }
    if (!px) return;
    const ex = hs[0] - px[0]; const ey = hs[1] - px[1]; const ez = hs[2] - px[2];
    const err = Math.hypot(ex, ey, ez);
    if (err > 4) {
      // respawned or knocked far: jump there
      hh.body.pos.set(hs[0], hs[1], hs[2]); hh.body.vel.set(hs[3], hs[4], hs[5]); hh.prev.copy(hh.body.pos);
      hist.length = 0; corr.x = corr.y = corr.z = 0;
    } else if (err > 0.12) { corr.x = ex; corr.y = Math.abs(ey) > 0.3 ? ey : 0; corr.z = ez; }
  }
  function sendInput(input) {
    const t = now();
    if (input) {
      if (input.jumpPressed) cnt.j++; if (input.actionPressed) cnt.a++; if (input.dashPressed) cnt.d++; if (input.kickPressed) cnt.k++;
    }
    const x = input ? r2(input.wx * input.mag) : 0;
    const z = input ? r2(input.wz * input.mag) : 0;
    const b = input ? (input.jumpHeld ? 1 : 0) | (input.actionHeld ? 2 : 0) | (input.guardHeld ? 4 : 0) : 0;
    const key = `${x},${z},${b},${cnt.j},${cnt.a},${cnt.d},${cnt.k}`;
    if (key !== lastSent ? t - sentAt >= INPUT_MS / 1000 || key.split(',').slice(3).join() !== lastSent.split(',').slice(3).join() : t - sentAt >= KEEP_MS / 1000) {
      seq++;
      sendT.set(seq, t);
      if (sendT.size > 120) sendT.delete(seq - 120);
      R.send({ t: 'in', s: seq, x, z, m: input ? r2(input.mag) : 0, b, j: cnt.j, a: cnt.a, d: cnt.d, k: cnt.k });
      sentAt = t; lastSent = key;
    }
  }

  return {
    live: true,
    host: false,
    ru,
    frame(dt, input) {
      sendInput(input);
      // our own hero is predicted with the movement part of the input; abilities that change the world (zap,
      // ground-pound, kick) are the host's call and come back in the snapshots
      if (input) {
        pin.wx = input.wx; pin.wz = input.wz; pin.mag = input.mag; pin.jumpHeld = input.jumpHeld; pin.jumpPressed = input.jumpPressed;
        pin.dashPressed = input.dashPressed; pin.guardHeld = input.guardHeld; pin.actionPressed = false; pin.actionHeld = false; pin.kickPressed = false;
      } else { pin.wx = pin.wz = pin.mag = 0; pin.jumpHeld = pin.jumpPressed = pin.dashPressed = pin.guardHeld = false; }
      placeOthers(dt);
    },
    input(i) { return i === mine && heroes[i].alive ? pin : false; },
    stepped() { pin.jumpPressed = pin.dashPressed = false; },
    world(evs, dt) {
      if (mine >= 0) {
        const hh = heroes[mine];
        if (corr.x || corr.y || corr.z) {
          const k = Math.min(1, dt * 6);
          const dx = corr.x * k; const dy = corr.y * k; const dz = corr.z * k;
          hh.body.pos.x += dx; hh.body.pos.y += dy; hh.body.pos.z += dz;
          corr.x -= dx; corr.y -= dy; corr.z -= dz;
          if (Math.abs(corr.x) + Math.abs(corr.y) + Math.abs(corr.z) < 0.01) corr.x = corr.y = corr.z = 0;
          for (const e of hist) { e.x += dx; e.y += dy; e.z += dz; }
        }
        hist.push({ t: now(), x: hh.body.pos.x, y: hh.body.pos.y, z: hh.body.pos.z });
        while (hist.length > 150) hist.shift();
      }
      const last = buf[buf.length - 1];
      if (last) W.shards = Math.max(W.shards | 0, last.sh | 0);
      const status = R.lost ? L('Connection lost — reconnecting…', 'Связь потеряна — переподключаемся…') : now() - snapSeen > 1.5 ? L('Waiting for the host…', 'Ждём хоста…') : mine < 0 ? L('Watching (no free hero)', 'Наблюдаешь (свободных героев нет)') : '';
      hud.paint(def ? missionLine(def, msState, tr) : '', status);
      // the host decides about damage, falls, the portal and riddle gates
      return evs ? evs.filter((e) => e && e.type !== 'hurt' && e.type !== 'void' && e.type !== 'exit' && e.type !== 'gate') : evs;
    },
    selectable(i) { return i === mine || !R.own[heroes[i].id]; },
    canSelect(i) {
      if (i === mine) return true;
      const pid = R.own[heroes[i].id];
      if (!pid || !R.connected(pid)) { R.send({ t: 'cl', hero: i }); ctx.toast(T(`Taking ${tr(HERO_NAME[heroes[i].id], 'en')}…`, `Берём ${tr(HERO_NAME[heroes[i].id], 'ru')}…`), 'info', 1200); }
      else ctx.toast(T(`${tr(HERO_NAME[heroes[i].id], 'en')} is played by ${nameOf(R.peers.get(pid) ? R.peers.get(pid).uid : '')}.`, `За ${tr(HERO_NAME[heroes[i].id], 'ru')} играет ${nameOf(R.peers.get(pid) ? R.peers.get(pid).uid : '')}.`), 'info', 1800);
      return false;
    },
    onOwners() { ownersChanged(); },
    onSnap(m) {
      if (!m || !Array.isArray(m.h)) return;
      if (buf.length && m.n <= buf[buf.length - 1].n && m.n > 5) return;
      const t = now();
      snapSeen = t;
      const d = t - m.w;
      m.d = d;
      buf.push(m);
      while (buf.length > 40) buf.shift();
      // the least-delayed of the buffered snapshots sets the clock offset (a window that slides with the buffer,
      // so a slow frame or a clock drift never sticks); the spread above it is the jitter
      dMin = Infinity;
      for (const x of buf) if (x.d < dMin) dMin = x.d;
      jitter = jitter * 0.95 + Math.min(0.2, d - dMin) * 0.05;
      if (m.ms) msState = m.ms;
      if (m.ws) applyWorld(m.ws);
      if (m.en) for (const e of m.en) enT.set(e[0], e);
      if (m.cr) for (const c of m.cr) crT.set(c[0], c);
      if (m.ev) for (const e of m.ev) {
        try {
          if (e[0] === 'b' && ctx.fx.beam && e[1] && e[2]) ctx.fx.beam(vec(ctx, e[1]), vec(ctx, e[2]), e[3]);
          else if (e[0] === 'w' && ctx.fx.shockwave && e[1]) ctx.fx.shockwave(vec(ctx, e[1]), e[2], e[3]);
          else if (e[0] === 'h' && mine >= 0 && heroes[mine].id === e[1]) ctx.hitFlash();
        } catch { /* ignore */ }
      }
      correctOwn(m);
    },
    onEnd(m) { endMsg = m; if (!ctx.over) ctx.win(); },
    onBuild(from, m) {
      try {
        if (m.t === 'bx' && m.c) buildNet.apply(m.c, { trust: true });
        else if (m.t === 'bs' && m.s) buildNet.load(m.s);
        else if (m.t === 'bm' && m.m) buildNet.load({ areas: [], mission: m.m });
      } catch (err) { if (DEBUG) console.warn('build', err); }
    },
    onLobby() {
      if (leftForLobby || ctx.over) return;
      leftForLobby = true;
      ctx.toast(T('The host went back to the lobby.', 'Хост вернулся в лобби.'), 'info', 2400);
      window.setTimeout(() => { if (S.game && S.game.mode === 'play') S.game.openOnline('play'); }, 900);
    },
    emote(heroId, text) { hud.emote(heroId, text); },
    onWin(r) {
      const m = endMsg || {};
      const out = { stars: m.st ?? r.stars, all: m.al ?? r.all, fast: m.fa ?? r.fast, met: m.me ?? r.met };
      const ok = !!m.ok;
      finishRun({ level: runKey(ctx), mission: m.mi || R.mission, match: m.mt || R.match, ok, stars: out.stars, time: m.tm || ctx.st.time, trio: (m.n | 0) >= 3, state: 'pending' });
      return { ...out, stats: def ? [[L('Team mission', 'Командная миссия'), `${ok ? '✓' : '✗'} ${tr(def.title)}`]] : [] };
    },
    detach() { if (this.gone) return; this.gone = true; unbuild(); hud.dispose(); if (S.link === this) S.link = null; },
    dispose() { this.detach(); },
  };
}
function vec(ctx, a) { const v = ctx.heroes[0].body.pos.clone(); v.set(a[0], a[1], a[2]); return v; }

// ---------------------------------------------------------------- the menus
// what an Online tab shows, as a string: the screen is repainted only when this changes
function screenKey(tab) {
  const u = S.be && S.be.user();
  const base = [u ? `${u.id}:${u.anon}:${u.email}` : '-', S.profile ? `${S.profile.nickname}:${S.profile.hero}` : '-', S.notice || ''];
  if (tab === 'account') { const ls = lastSync(); return JSON.stringify([...base, ls ? ls.at : '']); }
  if (tab !== 'play') return JSON.stringify(base);
  const R = S.room;
  const run = S.lastRun ? `${S.lastRun.level}:${S.lastRun.state}` : '';
  if (!R) return JSON.stringify([...base, run]);
  const peers = [...R.peers.values()].filter((p) => p.on).map((p) => `${p.pid}:${nameOf(p.uid)}:${p.host}`).sort();
  return JSON.stringify([...base, run, R.code, R.isHost, R.phase, R.level, R.lost, peers]);
}
const CSS = '/assets/play/neonrift/online.css';
function addCss() {
  if (document.querySelector(`link[href="${CSS}"]`)) return;
  document.head.append(h('link', { rel: 'stylesheet', href: CSS }));
}
// levels the room can play: open for the host, with two or more heroes
function roomLevels() {
  const p = progress('neon-rift').levels;
  const out = [];
  LEVELS.forEach((lv, i) => {
    const heroes = (lv.def && lv.def.heroes) || [];
    const open = i === 0 || (p[i] && p[i].stars > 0);
    if (open && heroes.length >= 2) out.push(i);
  });
  return out;
}

export function withOnline(Base) {
  return class OnlineGame extends Base {
    constructor(root, cfg) {
      super(root, cfg);
      S.game = this;
      addCss();
      window.addEventListener('neonrift:lang', () => { this.keepOnline = this.mode === 'menu' ? this.onlineTab : null; });
      // back from a sign-in link, an earlier session, or an invite link: start the backend now
      const q = qs();
      const invite = q.get('room');
      if (hasOnlineTrace() && (cspAllowsOnline() || DEBUG)) {
        backend().then(() => { changed(); if (invite && /^[A-Z2-9]{6}$/i.test(invite)) this.openOnline('play', { invite: invite.toUpperCase() }); });
      }
      if (DEBUG) window.__nrOnline = { S, relay, createRoom, joinRoom, leaveRoom, backend, missionFor, sendEmote };
    }
    menu() {
      if (this.keepOnline) { const t = this.keepOnline; this.keepOnline = null; this.openOnline(t); return; }
      this.onlineTab = null;
      super.menu();
      try { this.view.querySelector('.lv-head')?.after(this.onlineBar()); } catch (err) { console.warn('Neon Rift: online bar', err); }
    }
    onlineBar() {
      const R = S.room;
      if (!cspAllowsOnline() && !DEBUG) return h('div', { class: 'nr-on-bar' }, h('button', { class: 'g-btn nr-on-open', type: 'button', onclick: () => { sfx.click(); this.openOnline('play'); } }, h('span', { 'aria-hidden': 'true' }, '🌐 '), L('Online — coming soon', 'Онлайн — скоро')));
      const u = S.be && S.be.user();
      const label = R ? L(`Room ${R.code}`, `Комната ${R.code}`) : L('Online: play together', 'Онлайн: играть вместе');
      const go = h('button', { class: 'g-btn nr-on-open' + (R ? ' live' : ''), type: 'button', onclick: () => { sfx.click(); this.openOnline('play'); } }, h('span', { 'aria-hidden': 'true' }, '🌐 '), label);
      const acc = h('button', { class: 'g-btn g-btn--ghost nr-on-acct', type: 'button', onclick: () => { sfx.click(); this.openOnline('account'); } },
        h('span', { 'aria-hidden': 'true' }, '👤 '), u && S.profile ? S.profile.nickname : L('Account', 'Аккаунт'));
      const team = h('button', { class: 'g-btn g-btn--ghost', type: 'button', onclick: () => { sfx.click(); this.openOnline('team'); } }, h('span', { 'aria-hidden': 'true' }, '🛡 '), L('Team', 'Команда'));
      return h('div', { class: 'nr-on-bar' }, go, acc, team);
    }
    // the Online screen: Play together · Account · Team
    async openOnline(tab = 'play', opts = {}) {
      this.reset('menu');
      this.ecoScreen = null;
      this.onlineTab = tab;
      const back = h('button', { class: 'g-btn g-btn--ghost nr-eco-back', type: 'button', onclick: () => { sfx.click(); S.ui.delete(repaint); this.menu(); } }, L('← All levels', '← Все уровни'));
      const head = h('div', { class: 'lv-head nr-eco-head' }, h('div', null, h('p', { class: 'g-kicker' }, L('Neon Rift · Online', 'Neon Rift · онлайн')), h('h2', null, L('Play together', 'Играть вместе'))), h('div', { class: 'lv-head-r' }, back));
      const tabs = h('div', { class: 'nr-eco-tabs', role: 'tablist' }, [['play', T('Play together', 'Вместе')], ['account', T('Account', 'Аккаунт')], ['team', T('Team', 'Команда')]].map(([id, name]) => h('button', {
        class: 'g-btn nr-eco-tab' + (id === tab ? ' on' : ''), type: 'button', role: 'tab', 'aria-selected': String(id === tab), onclick: () => { sfx.click(); S.ui.delete(repaint); this.openOnline(id); },
      }, tr(name))));
      const body = h('div', { class: 'nr-eco-body nr-on-body' });
      this.view.append(head, tabs, body);
      back.focus({ preventScroll: true });
      // repaint only when something on this screen changed (presence beats must not wipe a half-typed code)
      let shown = '';
      const repaint = () => {
        if (this.mode !== 'menu' || this.onlineTab !== tab || !body.isConnected) { S.ui.delete(repaint); return; }
        const key = screenKey(tab);
        if (key === shown) return;
        shown = key;
        this.paintOnline(body, tab, opts);
      };
      S.ui.add(repaint);
      body.append(h('p', { class: 'g-dim' }, L('Connecting…', 'Подключаемся…')));
      const be = await backend();
      if (!body.isConnected) return;
      if (!be) { body.textContent = ''; this.paintSoon(body); return; }
      shown = screenKey(tab);
      this.paintOnline(body, tab, opts);
    }
    paintSoon(body) {
      body.append(h('div', { class: 'nr-on-card nr-on-soon' },
        h('h3', null, L('Online play is coming soon', 'Онлайн-игра скоро появится')),
        h('p', null, L('Play the levels together over the internet, keep your progress in the cloud, join a team and earn team rewards. Until then, two players can already play on one screen: press 2P (or C) in a level.', 'Проходи уровни вместе через интернет, храни прогресс в облаке, вступай в команду и получай командные награды. А пока вдвоём можно играть на одном экране: нажми 2P (или C) на уровне.')),
        h('p', { class: 'g-dim' }, L('Everything else works as before — your progress stays in this browser.', 'Всё остальное работает как раньше — прогресс хранится в этом браузере.'))));
    }
    paintOnline(body, tab, opts = {}) {
      body.textContent = '';
      const be = S.be;
      // why the last session ended stays up until the next room
      if (S.notice && !S.room && tab === 'play') body.append(h('div', { class: 'nr-on-card nr-on-notice', role: 'status' }, h('p', null, tr(S.notice))));
      if (be.kind === 'local') body.append(h('p', { class: 'nr-on-dev' }, L('Test server: accounts and rooms stay in this browser (BroadcastChannel between tabs).', 'Тестовый сервер: аккаунты и комнаты живут в этом браузере (BroadcastChannel между вкладками).')));
      const ctx = { be, game: this, profile: S.profile, setProfile: (p) => { S.profile = p; }, repaint: () => this.paintOnline(body, tab), leaveAll: async () => leaveRoom(false) };
      if (tab === 'account') { paintAccount(body, ctx); return; }
      if (tab === 'team') {
        if (!be.user()) { paintAccount(body, ctx); return; }
        paintTeam(body, ctx);
        return;
      }
      this.paintPlay(body, ctx, opts);
    }
    paintPlay(body, ctx, opts) {
      const { be } = ctx;
      const msg = h('p', { class: 'nr-on-msg', role: 'status', 'aria-live': 'polite' });
      const say = (t, kind = '') => { msg.textContent = tr(t); msg.className = 'nr-on-msg' + (kind ? ' nr-on-msg--' + kind : ''); };
      const R = S.room;
      if (!R) {
        const create = h('button', { class: 'g-btn g-btn--primary g-btn--big', type: 'button' }, L('Create a room', 'Создать комнату'));
        create.addEventListener('click', async () => {
          create.disabled = true; say(T('Opening a room…', 'Открываем комнату…'));
          try { await createRoom(); sfx.power(); } catch (e) { create.disabled = false; say(errText(e), 'bad'); }
        });
        const code = h('input', { class: 'nr-on-input nr-on-code', type: 'text', maxlength: '6', autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false', placeholder: 'ABC234', 'aria-label': L('Room code', 'Код комнаты'), value: opts.invite || '' });
        const join = h('button', { class: 'g-btn g-btn--primary', type: 'button' }, L('Join', 'Войти'));
        const doJoin = async () => {
          const c = code.value.trim().toUpperCase();
          if (!/^[A-Z2-9]{6}$/.test(c)) { say(T('A room code has 6 letters and digits.', 'Код комнаты — 6 букв и цифр.'), 'bad'); return; }
          join.disabled = true; say(T('Joining…', 'Входим…'));
          try { await joinRoom(c); sfx.power(); } catch (e) { join.disabled = false; say(errText(e), 'bad'); }
        };
        join.addEventListener('click', doJoin);
        code.addEventListener('keydown', (e) => { if (e.key === 'Enter') doJoin(); });
        body.append(
          h('div', { class: 'nr-on-card' }, h('h3', null, L('Join friends', 'Присоединиться к друзьям')), h('p', null, L('Type the room code from your friend (or open their invite link).', 'Введи код комнаты от друга (или открой его ссылку-приглашение).')), h('div', { class: 'nr-on-row' }, code, join)),
          h('div', { class: 'nr-on-card' }, h('h3', null, L('Host a game', 'Создать игру')),
            h('p', null, L('2–3 players, each plays one hero. You pick the level; your friends join with the code. Every level has its own team mission — finish it together for coins, diamonds and team points.', '2–3 игрока, у каждого свой герой. Ты выбираешь уровень, друзья входят по коду. На каждом уровне — своя командная миссия: выполните её вместе и получите монеты, алмазы и очки команды.')),
            create),
          h('p', { class: 'g-dim nr-on-note' }, L('No chat — just quick emotes in the game. Your progress stays yours.', 'Без чата — только быстрые эмоции в игре. Твой прогресс остаётся твоим.')),
          msg);
        if (!be.user()) body.append(h('p', { class: 'g-dim' }, L('Creating or joining a room gives you a quick online profile (no email needed).', 'При создании или входе в комнату у тебя появится быстрый онлайн-профиль (почта не нужна).')));
        this.paintBadges(body);
        if (opts.invite) code.focus();
        return;
      }
      // in a room
      const link = `${window.location.origin}${window.location.pathname}?room=${R.code}`;
      const copy = h('button', { class: 'g-btn', type: 'button' }, L('Copy invite link', 'Копировать ссылку'));
      copy.addEventListener('click', () => {
        try {
          if (window.navigator.share && /Mobi|Android/i.test(window.navigator.userAgent)) window.navigator.share({ title: 'Neon Rift', url: link }).catch(() => {});
          else window.navigator.clipboard.writeText(link).then(() => say(T('Link copied.', 'Ссылка скопирована.'), 'good'), () => say(T(link, link)));
        } catch { say(T(link, link)); }
      });
      const players = h('ul', { class: 'nr-on-players' });
      const me = h('li', { class: 'me' }, h('b', null, S.profile ? S.profile.nickname : L('You', 'Ты')), R.isHost ? h('small', null, L(' · host', ' · хост')) : null);
      players.append(me);
      for (const p of R.peers.values()) if (p.on) players.append(h('li', null, h('b', null, nameOf(p.uid)), p.host ? h('small', null, L(' · host', ' · хост')) : null));
      const leave = h('button', { class: 'g-btn g-btn--ghost', type: 'button' }, R.isHost ? L('Close the room', 'Закрыть комнату') : L('Leave the room', 'Выйти из комнаты'));
      leave.addEventListener('click', () => { sfx.click(); leaveRoom(false); });
      body.append(h('div', { class: 'nr-on-card nr-on-room' },
        h('p', { class: 'g-kicker' }, L('Room code', 'Код комнаты')),
        h('p', { class: 'nr-on-roomcode', 'aria-label': R.code.split('').join(' ') }, R.code),
        h('div', { class: 'nr-on-row' }, copy, leave),
        h('h3', null, L(`Players (${R.players().length}/${ROOM_MAX})`, `Игроки (${R.players().length}/${ROOM_MAX})`)), players));
      if (R.isHost) {
        const levels = roomLevels();
        if (!levels.length) body.append(h('div', { class: 'nr-on-card' }, h('p', null, L('Clear level 1 first: team levels start at level 2.', 'Сначала пройди уровень 1: командные уровни начинаются со 2-го.'))));
        else {
          const joints = (JOINT || []).map((m, k) => ['joint:' + m.id, 101 + k, m]);
          let pick = this.onlinePick != null && (levels.includes(this.onlinePick) || joints.some((j) => j[0] === this.onlinePick)) ? this.onlinePick : levels[0];
          const sel = h('select', { class: 'nr-on-input nr-on-level', 'aria-label': L('Level', 'Уровень') },
            h('optgroup', { label: L('Story levels', 'Уровни') }, levels.map((i) => h('option', { value: String(i), selected: i === pick }, `${i + 1}. ${tr(LEVELS[i].name)}`))),
            joints.length ? h('optgroup', { label: L('Joint missions (building)', 'Совместные миссии (стройка)') }, joints.map(([key, , m]) => h('option', { value: key, selected: key === pick }, tr(m.name)))) : null);
          const info = h('div', { class: 'nr-on-mission' });
          const paintMission = () => {
            const d = missionFor(typeof pick === 'number' ? pick : (joints.find((j) => j[0] === pick) || [0, -1])[1]);
            info.textContent = '';
            if (d) info.append(h('p', null, h('b', null, `🎯 ${tr(d.title)}`), ' — ', tr(d.goal)), h('p', { class: 'g-dim' }, L(`Reward for everyone: ◉ ${d.reward.coins}${d.reward.gems ? ` + ◆ ${d.reward.gems} the first time` : ''} · ${d.reward.points} team points`, `Награда каждому: ◉ ${d.reward.coins}${d.reward.gems ? ` + ◆ ${d.reward.gems} в первый раз` : ''} · ${d.reward.points} очков команды`)));
          };
          sel.addEventListener('change', () => { pick = /^\d+$/.test(sel.value) ? Number(sel.value) : sel.value; this.onlinePick = pick; paintMission(); });
          paintMission();
          const start = h('button', { class: 'g-btn g-btn--primary g-btn--big g-btn--glow', type: 'button' }, L('▶ Start the level', '▶ Начать уровень'));
          start.addEventListener('click', () => { sfx.power(); S.ui.clear(); this.run(pick); });
          body.append(h('div', { class: 'nr-on-card' }, h('h3', null, L('Level', 'Уровень')), sel, info,
            R.players().length < 2 ? h('p', { class: 'nr-on-note' }, L('Waiting for a friend… (you can start alone; they can join mid-level)', 'Ждём друга… (можно начать одному — друг сможет войти посреди уровня)')) : null,
            start));
        }
      } else if (R.phase === 'level' && R.level != null) {
        const join = h('button', { class: 'g-btn g-btn--primary g-btn--big', type: 'button', disabled: !followable(R.level) }, L('▶ Join the host', '▶ Присоединиться к хосту'));
        join.addEventListener('click', () => { S.ui.clear(); this.run(R.level); });
        body.append(h('div', { class: 'nr-on-card' }, h('p', null, L('The host is playing ', 'Хост играет: '), h('b', null, runLabel(R.level)), '.'), join));
      } else body.append(h('div', { class: 'nr-on-card' }, h('p', null, R.lost ? L('Connection lost — reconnecting…', 'Связь потеряна — переподключаемся…') : L('Waiting for the host to start a level…', 'Ждём, пока хост начнёт уровень…'))));
      body.append(msg);
      this.paintRun(body);
    }
    // the last team run's reward (also on the result screen)
    paintRun(body) {
      const run = S.lastRun;
      if (!run) return null;
      const d = COOP_MISSIONS[run.mission];
      let line;
      if (run.state === 'pending') line = L('Team reward: checking with the server…', 'Командная награда: проверяем на сервере…');
      else if (run.state === 'paid' && run.reward) line = L(`Team reward: ◉ +${run.reward.coins}${run.reward.gems ? ` · ◆ +${run.reward.gems}` : ''} · +${run.reward.points} team points — confirmed by the server`, `Командная награда: ◉ +${run.reward.coins}${run.reward.gems ? ` · ◆ +${run.reward.gems}` : ''} · +${run.reward.points} очков команды — подтверждено сервером`);
      else if (run.state === 'paid') line = L('Team reward: already collected.', 'Командная награда: уже получена.');
      else if (run.state === 'failed') line = L('Team mission not completed — no team reward this time.', 'Командная миссия не выполнена — в этот раз без награды.');
      else line = `${L('Team reward', 'Командная награда')}: ${tr(errText(run.code))}`;
      const el = h('div', { class: 'nr-on-run nr-on-run--' + run.state },
        d ? h('p', null, h('b', null, `🎯 ${tr(d.title)}`), ' ', run.ok ? '✓' : '✗') : null,
        h('p', null, line),
        run.badges && run.badges.length ? h('p', { class: 'nr-on-badgenew' }, L('New badge: ', 'Новый значок: '), run.badges.map((b) => `${b.icon} ${tr(b.name)}`).join(', ')) : null);
      body.append(el);
      return el;
    }
    paintBadges(body) {
      const c = bank().coop || {};
      const got = COOP_BADGES.filter((b) => c.badges && c.badges[b.id]);
      body.append(h('div', { class: 'nr-on-card nr-on-badges' }, h('h3', null, L('Co-op badges', 'Командные значки')),
        h('p', null, COOP_BADGES.map((b) => h('span', { class: 'nr-on-badge' + (got.includes(b) ? ' on' : ''), title: tr(b.name) }, b.icon, ' ', tr(b.name)))),
        h('p', { class: 'g-dim' }, L(`Team missions finished: ${fmtNum(c.wins || 0)}`, `Командных миссий выполнено: ${fmtNum(c.wins || 0)}`))));
    }
    result(i, r) {
      super.result(i, r);
      const run = S.lastRun;
      if (!run || run.level !== i || run.shown) return;
      run.shown = true;
      const host = h('div', { class: 'nr-on-runwrap' });
      const at = this.view.querySelector('.result .res-stats');
      if (at) at.after(host); else this.view.append(host);
      const paint = () => { if (!host.isConnected) { S.ui.delete(paint); return; } host.textContent = ''; this.paintRun(host); };
      S.ui.add(paint);
      paint();
      if (S.room && !S.room.isHost) host.append(h('p', { class: 'g-dim' }, L('The host picks the next level — you will follow automatically.', 'Следующий уровень выбирает хост — ты перейдёшь автоматически.')));
    }
  };
}
export { S as _session };
