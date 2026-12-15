// VERAQIS Play — NEON RIFT: the local backend (netlocal.js) — online play with no server, for development and tests.
// Same interface as the Supabase backend in net.js. "Accounts" and the "database" live in this browser's
// localStorage (shared by its tabs, like a server), the signed-in user per tab in sessionStorage (so two tabs are
// two players), rooms run over BroadcastChannel. The server functions below mirror the nr_* SQL functions in
// _dev/online/schema.sql rule for rule, so the game's online flow can be tested end to end without a project.
// Shown to players only with ?debug. Test knobs (URL): ?netlag=ms (one-way delay), ?ratelimit (email sends fail);
// window.__nrNet.drop(ms) (debug) cuts this tab off the network for a while.
import { NetError } from './net.js';
import { checkName, randomName } from './names.js';
import { COOP_MISSIONS } from './coop.js';

const DB_KEY = 'nr.localdb.v1';
const SESSION = 'nr.local.session';
const MAX_SAVE = 256 * 1024;
const ROOM_MAX = 3;
const TEAM_MAX = 12;
const DAY_CAP = { user: 20, anon: 10 };
const MATCH_TTL = 3 * 3600e3;
// weekly team quests (the same rows are seeded in schema.sql: nr_team_quests)
export const TEAM_QUESTS = [
  { id: 'tq_coop5', title: { en: 'Finish 5 co-op missions together', ru: 'Выполните вместе 5 командных миссий' }, metric: 'coop', need: 5, coins: 40, gems: 0 },
  { id: 'tq_points150', title: { en: 'Earn 150 team points', ru: 'Наберите 150 очков команды' }, metric: 'points', need: 150, coins: 0, gems: 1 },
  { id: 'tq_trio3', title: { en: 'Finish 3 missions as a trio', ru: 'Выполните 3 миссии втроём' }, metric: 'trio', need: 3, coins: 60, gems: 0 },
  { id: 'tq_coop15', title: { en: 'Finish 15 co-op missions together', ru: 'Выполните вместе 15 командных миссий' }, metric: 'coop', need: 15, coins: 80, gems: 1 },
];
const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const rid = (n = 12) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
const code6 = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => CODE_ABC[b % CODE_ABC.length]).join('');
const fail = (code) => { throw new NetError(code); };
const qs = () => { try { return new URLSearchParams(window.location.search); } catch { return new URLSearchParams(); } };
// ISO week, UTC: '2026-W49'
export function isoWeek(t = Date.now()) {
  const d = new Date(t);
  const day = (d.getUTCDay() + 6) % 7;
  const th = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 3));
  const y0 = new Date(Date.UTC(th.getUTCFullYear(), 0, 4));
  const wk = 1 + Math.round(((th - y0) / 864e5 - 3 + ((y0.getUTCDay() + 6) % 7)) / 7);
  return `${th.getUTCFullYear()}-W${String(wk).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- the "database"
function blank() { return { users: {}, otp: {}, profiles: {}, saves: {}, rooms: {}, matches: {}, reports: {}, claims: {}, firsts: {}, teams: {}, members: {}, points: [], tclaims: {}, bases: {}, deletions: [] }; }
function load() { try { const v = JSON.parse(window.localStorage.getItem(DB_KEY) || 'null'); return v && typeof v === 'object' ? { ...blank(), ...v } : blank(); } catch { return blank(); } }
function store(db) { try { window.localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch { /* storage full */ } }
// one server call: read, change, write — like a transaction
function tx(fn) { const db = load(); const out = fn(db); store(db); return out; }
const delay = () => new Promise((r) => window.setTimeout(r, 25 + Math.random() * 35));
const lower = (s) => String(s || '').toLowerCase();

function newUser(db, { email = '', anon = false } = {}) {
  const id = `u-${rid(10)}`;
  db.users[id] = { email, anon, created: Date.now() };
  // like the on_auth_user_created trigger: every user starts with a profile and a friendly random name
  let nick = randomName();
  while (Object.values(db.profiles).some((p) => lower(p.nickname) === lower(nick))) nick = randomName();
  db.profiles[id] = { nickname: nick, hero: 'vera', created: Date.now() };
  return id;
}
function teamOf(db, uid) { const m = db.members[uid]; return m && db.teams[m.team] ? m.team : null; }
function weekRows(db, team, week = isoWeek()) { return db.points.filter((p) => p.team === team && p.week === week); }
function metric(rows, m) {
  if (m === 'points') return rows.reduce((a, r) => a + r.pts, 0);
  if (m === 'trio') return rows.filter((r) => r.src === 'coop3').length;
  return rows.filter((r) => r.src === 'coop' || r.src === 'coop3').length;
}

// ---------------------------------------------------------------- server functions (mirror of the nr_* SQL)
const SERVER = {
  profile_get(db, uid) { const p = db.profiles[uid]; return p ? { nickname: p.nickname, hero: p.hero, anon: !!db.users[uid]?.anon, email: db.users[uid]?.email || '' } : null; },
  profile_set(db, uid, { nickname, hero }) {
    const c = checkName(nickname, { min: 3, max: 16 });
    if (!c.ok) fail('name');
    if (Object.entries(db.profiles).some(([id, p]) => id !== uid && lower(p.nickname) === lower(c.value))) fail('taken');
    db.profiles[uid] = { ...(db.profiles[uid] || {}), nickname: c.value, hero: ['vera', 'pix', 'brick'].includes(hero) ? hero : 'vera' };
    return { ok: true };
  },
  names(db, uid, { ids }) { const out = {}; for (const id of Array.isArray(ids) ? ids.slice(0, 20) : []) if (db.profiles[id]) out[id] = { nickname: db.profiles[id].nickname, hero: db.profiles[id].hero }; return out; },
  save_get(db, uid) { const s = db.saves[uid]; return s ? { data: s.data, rev: s.rev, updated_at: s.updated } : null; },
  save_put(db, uid, { data, rev }) {
    if (JSON.stringify(data || {}).length > MAX_SAVE) fail('too_big');
    const cur = db.saves[uid];
    if ((cur ? cur.rev : 0) !== (rev | 0)) fail('conflict');
    db.saves[uid] = { data, rev: (rev | 0) + 1, updated: new Date().toISOString() };
    return { rev: (rev | 0) + 1 };
  },
  room_open(db, uid, { code }) {
    if (!/^[A-Z2-9]{6}$/.test(String(code || ''))) fail('unknown');
    if (Object.values(db.rooms).some((r) => r.open && r.code === code)) fail('taken');
    for (const r of Object.values(db.rooms)) if (r.host === uid && r.open) { r.open = false; r.closed = Date.now(); }
    const id = `r-${rid(10)}`;
    db.rooms[id] = { code, host: uid, open: true, created: Date.now(), players: { [uid]: Date.now() } };
    return { room: id, code };
  },
  room_join(db, uid, { code }) {
    const e = Object.entries(db.rooms).find(([, r]) => r.code === String(code || '').toUpperCase() && r.open && Date.now() - r.created < 12 * 3600e3);
    if (!e) fail('no_room');
    const [id, r] = e;
    if (!r.players[uid] && Object.keys(r.players).length >= ROOM_MAX) fail('full');
    r.players[uid] = r.players[uid] || Date.now();
    return { room: id, code: r.code, host: r.host };
  },
  room_close(db, uid, { room }) { const r = db.rooms[room]; if (r && r.host === uid) { r.open = false; r.closed = Date.now(); } return { ok: true }; },
  match_start(db, uid, { room, level, mission }) {
    const r = db.rooms[room];
    if (!r || !r.open || r.host !== uid) fail('not_member');
    const id = `m-${rid(10)}`;
    db.matches[id] = { room, level: Math.max(1, Math.min(999, level | 0)), mission: String(mission || '').slice(0, 40), started: Date.now() };
    return { match: id };
  },
  match_report(db, uid, { match, success, stars, seconds }) {
    const m = db.matches[match];
    if (!m || !db.rooms[m.room] || !db.rooms[m.room].players[uid]) fail('not_member');
    if (Date.now() - m.started > MATCH_TTL) fail('too_fast');
    const reps = db.reports[match] || (db.reports[match] = {});
    if (!reps[uid]) reps[uid] = { success: !!success, stars: Math.max(0, Math.min(3, stars | 0)), seconds: Math.max(0, Number(seconds) || 0), at: Date.now() };
    return { ok: true };
  },
  claim_coop(db, uid, { match }) {
    const m = db.matches[match];
    const r = m && db.rooms[m.room];
    if (!m || !r || !r.players[uid]) fail('not_member');
    const reps = db.reports[match] || {};
    if (!reps[uid] || !reps[uid].success) fail('failed');
    if (!reps[r.host]) fail('not_yet');
    if (!reps[r.host].success) fail('failed');
    const ok = Object.values(reps).filter((x) => x.success).length;
    if (ok < 2) fail('not_yet');
    const mis = COOP_MISSIONS[m.mission];
    if (!mis || mis.level !== m.level) fail('unknown_mission');
    const age = Date.now() - m.started;
    if (age < mis.minSec * 1000 || age > MATCH_TTL) fail('too_fast');
    const key = `${uid}:${match}`;
    if (db.claims[key]) fail('claimed');
    const anon = !!db.users[uid]?.anon;
    const today = new Date().toISOString().slice(0, 10);
    if (Object.entries(db.claims).filter(([k, c]) => k.startsWith(uid + ':') && c.day === today).length >= (anon ? DAY_CAP.anon : DAY_CAP.user)) fail('cap');
    const first = !db.firsts[`${uid}:${m.mission}`];
    const coins = first ? mis.reward.coins : Math.round(mis.reward.coins / 2);
    const gems = first ? mis.reward.gems : 0;
    const points = mis.reward.points;
    db.firsts[`${uid}:${m.mission}`] = 1;
    db.claims[key] = { day: today, coins, gems, points, mission: m.mission, at: Date.now() };
    const team = teamOf(db, uid);
    if (team) db.points.push({ team, uid, week: isoWeek(), pts: points, src: ok >= 3 ? 'coop3' : 'coop', at: Date.now() });
    return { coins, gems, points, first, mission: m.mission, team: !!team, trio: ok >= 3 };
  },
  team_create(db, uid, { name }) {
    if (db.users[uid]?.anon) fail('anon');
    if (teamOf(db, uid)) fail('in_team');
    const c = checkName(name, { min: 3, max: 20 });
    if (!c.ok) fail('name');
    if (Object.values(db.teams).some((t) => lower(t.name) === lower(c.value))) fail('taken');
    let code = code6();
    while (Object.values(db.teams).some((t) => t.code === code)) code = code6();
    const id = `t-${rid(10)}`;
    db.teams[id] = { name: c.value, code, owner: uid, created: Date.now() };
    db.members[uid] = { team: id, role: 'owner', joined: Date.now() };
    return { team: { id, name: c.value, code } };
  },
  team_join(db, uid, { code }) {
    if (teamOf(db, uid)) fail('in_team');
    const e = Object.entries(db.teams).find(([, t]) => t.code === String(code || '').toUpperCase().trim());
    if (!e) fail('no_team');
    if (Object.values(db.members).filter((m) => m.team === e[0]).length >= TEAM_MAX) fail('team_full');
    db.members[uid] = { team: e[0], role: 'member', joined: Date.now() };
    return { team: { id: e[0], name: e[1].name, code: e[1].code } };
  },
  team_leave(db, uid) {
    const team = teamOf(db, uid);
    if (!team) return { ok: true };
    delete db.members[uid];
    const rest = Object.entries(db.members).filter(([, m]) => m.team === team).sort((a, b) => a[1].joined - b[1].joined);
    if (!rest.length) { delete db.teams[team]; delete db.bases[team]; db.points = db.points.filter((p) => p.team !== team); }
    else if (db.teams[team].owner === uid) { db.teams[team].owner = rest[0][0]; rest[0][1].role = 'owner'; }
    return { ok: true };
  },
  team_info(db, uid) {
    const team = teamOf(db, uid);
    if (!team) return { team: null };
    const t = db.teams[team];
    const week = isoWeek();
    const rows = weekRows(db, team, week);
    const members = Object.entries(db.members).filter(([, m]) => m.team === team).map(([id, m]) => ({
      nickname: db.profiles[id]?.nickname || '—', hero: db.profiles[id]?.hero || 'vera', role: m.role, me: id === uid,
      points: rows.filter((r) => r.uid === id).reduce((a, r) => a + r.pts, 0),
    })).sort((a, b) => b.points - a.points);
    const quests = TEAM_QUESTS.map((q) => ({ id: q.id, title: q.title, need: q.need, have: Math.min(q.need, metric(rows, q.metric)), coins: q.coins, gems: q.gems, claimed: !!db.tclaims[`${uid}:${week}:${q.id}`] }));
    return { team: { id: team, name: t.name, code: t.code, owner: t.owner === uid }, members, week, points: metric(rows, 'points'), quests };
  },
  team_claim(db, uid, { quest }) {
    const team = teamOf(db, uid);
    if (!team) fail('no_team');
    const q = TEAM_QUESTS.find((x) => x.id === quest);
    if (!q) fail('unknown');
    const week = isoWeek();
    if (metric(weekRows(db, team, week), q.metric) < q.need) fail('not_done');
    const key = `${uid}:${week}:${q.id}`;
    if (db.tclaims[key]) fail('claimed');
    db.tclaims[key] = Date.now();
    return { coins: q.coins, gems: q.gems };
  },
  team_board(db, uid) {
    const week = isoWeek();
    const mine = teamOf(db, uid);
    return Object.entries(db.teams).map(([id, t]) => ({ name: t.name, points: metric(weekRows(db, id, week), 'points'), members: Object.values(db.members).filter((m) => m.team === id).length, mine: id === mine }))
      .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name)).slice(0, 20);
  },
  team_base_get(db, uid) { const team = teamOf(db, uid); if (!team) fail('no_team'); const b = db.bases[team]; return b ? { data: b.data, rev: b.rev } : { data: null, rev: 0 }; },
  team_base_put(db, uid, { data, rev }) {
    const team = teamOf(db, uid);
    if (!team) fail('no_team');
    if (JSON.stringify(data || {}).length > MAX_SAVE) fail('too_big');
    const cur = db.bases[team];
    if ((cur ? cur.rev : 0) !== (rev | 0)) fail('conflict');
    db.bases[team] = { data, rev: (rev | 0) + 1, by: uid, updated: Date.now() };
    return { rev: (rev | 0) + 1 };
  },
  account_delete(db, uid) {
    SERVER.team_leave(db, uid);
    delete db.profiles[uid]; delete db.saves[uid];
    for (const k of Object.keys(db.claims)) if (k.startsWith(uid + ':')) delete db.claims[k];
    db.deletions.push({ uid, at: Date.now() });
    return { ok: true };
  },
};

// ---------------------------------------------------------------- realtime: BroadcastChannel rooms with presence
const chans = new Set();
let dropUntil = 0;
const lagMs = () => Math.max(0, Math.min(2000, Number(qs().get('netlag')) || 0));
if (typeof window !== 'undefined' && qs().has('debug')) {
  window.__nrNet = { drop(ms = 4000) { dropUntil = performance.now() + ms; return true; }, chans: () => chans.size };
}
function localChannel(topic, { key, onMessage, onPresence, onStatus }) {
  const bc = new BroadcastChannel('nr-net:' + topic);
  const peers = new Map();
  let meta = null;
  let lastAt = 0;
  let closed = false;
  const lag = lagMs();
  const off = () => performance.now() < dropUntil;
  const emit = () => onPresence?.([...(meta ? [{ key, meta }] : []), ...[...peers].map(([k, p]) => ({ key: k, meta: p.meta }))]);
  // in-order delivery with a one-way delay and a little jitter (like a websocket on a slow line)
  const later = (fn) => {
    if (!lag) { fn(); return; }
    const at = Math.max(lastAt, performance.now() + lag * (0.85 + Math.random() * 0.3));
    lastAt = at;
    window.setTimeout(fn, at - performance.now());
  };
  bc.onmessage = (e) => {
    const m = e.data;
    if (closed || !m || m.key === key || off()) return;
    later(() => {
      if (closed) return;
      if (m.k === 'p') {
        const had = peers.get(m.key);
        peers.set(m.key, { meta: m.meta, seen: performance.now() });
        if (!had || JSON.stringify(had.meta) !== JSON.stringify(m.meta)) emit();
        if (!had && meta) post({ k: 'p', key, meta });    // say hello back so the newcomer sees us at once
      } else if (m.k === 'x') { if (peers.delete(m.key)) emit(); }
      else if (m.k === 'm') { const p = peers.get(m.key); if (p) p.seen = performance.now(); onMessage?.(m.d, m.key); }
    });
  };
  const post = (m) => { if (!closed && !off()) bc.postMessage(m); };
  let tickAt = performance.now();
  const beat = window.setInterval(() => {
    if (meta) post({ k: 'p', key, meta });
    const now = performance.now();
    // this tab was busy (a level being built): the silence was ours, not theirs — start counting again
    if (now - tickAt > 1500) { for (const p of peers.values()) p.seen = now; }
    tickAt = now;
    let gone = false;
    for (const [k, p] of peers) if (now - p.seen > 2600) { peers.delete(k); gone = true; }
    if (gone) emit();
  }, 600);
  const ch = {
    ready: Promise.resolve().then(() => { onStatus?.('SUBSCRIBED'); }),
    send(d) { post({ k: 'm', key, d }); },
    track(m) { meta = m; post({ k: 'p', key, meta }); emit(); return Promise.resolve(); },
    leave() { if (closed) return; post({ k: 'x', key }); closed = true; window.clearInterval(beat); try { bc.close(); } catch { /* ignore */ } chans.delete(ch); },
  };
  chans.add(ch);
  return ch;
}
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { for (const c of [...chans]) c.leave(); });

// ---------------------------------------------------------------- the backend object
let single = null;
export function localBackend() {
  if (single) return single;
  const listeners = new Set();
  const sess = () => { try { const v = JSON.parse(window.sessionStorage.getItem(SESSION) || 'null'); return v && v.uid && load().users[v.uid] ? v : null; } catch { return null; } };
  const setSess = (uid) => { try { if (uid) window.sessionStorage.setItem(SESSION, JSON.stringify({ uid })); else window.sessionStorage.removeItem(SESSION); } catch { /* ignore */ } for (const f of listeners) { try { f(user()); } catch { /* ignore */ } } };
  const user = () => { const s = sess(); if (!s) return null; const u = load().users[s.uid]; return u ? { id: s.uid, email: u.email || '', anon: !!u.anon } : null; };
  const needUser = () => { const u = user(); if (!u) fail('auth'); return u; };
  const validEmail = (e) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(String(e || '').trim());
  const sendCode = (email, kind, uid) => {
    if (qs().has('ratelimit')) fail('rate');
    if (!validEmail(email)) fail('email');
    const code = String(100000 + Math.floor(Math.random() * 900000));
    tx((db) => { db.otp[lower(email)] = { code, kind, uid: uid || null, exp: Date.now() + 600e3 }; });
    // no email leaves this browser: the code is handed back so the debug UI can show it
    return { sent: true, devCode: code };
  };
  const takeCode = (db, email, code, kind) => {
    const o = db.otp[lower(email)];
    if (!o || o.kind !== kind || o.code !== String(code).trim() || o.exp < Date.now()) fail('code');
    delete db.otp[lower(email)];
    return o;
  };
  single = {
    kind: 'local',
    providers: ['github', 'google'],
    ready: Promise.resolve(),
    user,
    onAuth(f) { listeners.add(f); return () => listeners.delete(f); },
    async signInAnon() { await delay(); if (user()) return user(); const id = tx((db) => newUser(db, { anon: true })); setSess(id); return user(); },
    async secureEmail(email) {
      await delay();
      const u = needUser();
      if (Object.entries(load().users).some(([id, x]) => id !== u.id && lower(x.email) === lower(email))) fail('exists');
      return sendCode(email, 'change', u.id);
    },
    async verifySecure(email, code) {
      await delay();
      const u = needUser();
      tx((db) => { const o = takeCode(db, email, code, 'change'); if (o.uid !== u.id) fail('code'); db.users[u.id].email = lower(email).trim(); db.users[u.id].anon = false; });
      setSess(u.id);
      return user();
    },
    async signInEmail(email) { await delay(); return sendCode(email, 'login'); },
    async verifyCode(email, code) {
      await delay();
      const id = tx((db) => {
        takeCode(db, email, code, 'login');
        const e = Object.entries(db.users).find(([, x]) => lower(x.email) === lower(email));
        return e ? e[0] : newUser(db, { email: lower(email).trim() });
      });
      setSess(id);
      return user();
    },
    async linkOAuth(provider) {
      await delay();
      const u = needUser();
      tx((db) => { db.users[u.id].anon = false; db.users[u.id].email = db.users[u.id].email || `${provider}-${u.id}@example.test`; });
      setSess(u.id);
    },
    async signInOAuth(provider) {
      await delay();
      const email = `${provider}-player@example.test`;
      const id = tx((db) => { const e = Object.entries(db.users).find(([, x]) => x.email === email); return e ? e[0] : newUser(db, { email }); });
      setSess(id);
    },
    async signOut() { setSess(null); },
    async deleteAccount() { const u = needUser(); await delay(); tx((db) => { SERVER.account_delete(db, u.id); delete db.users[u.id]; }); setSess(null); },
    async rpc(name, args = {}) {
      await delay();
      const fn = SERVER[name];
      if (!fn) fail('unknown');
      const u = needUser();
      return JSON.parse(JSON.stringify(tx((db) => fn(db, u.id, args)) ?? null));
    },
    channel: localChannel,
  };
  return single;
}
