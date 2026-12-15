// VERAQIS Academy — optional cloud save and sign-in (the same account as Neon Rift online).
// Nothing here runs a network request until the learner asks for it: the Supabase client is loaded only after a
// click on a sign-in button, or when this browser already holds a session (from the Academy or from the game —
// both use the storage key below, so signing in on one signs you in on the other).
// Progress is merged, never replaced: tasks solved on either device stay solved. The server keeps one row per
// account (public.ac_states), readable and writable only by its owner through ac_state_get / ac_state_put.

const AUTH_KEY = 'nr-online-auth';                              // shared with assets/play/neonrift/net.js
const CONFIG = '/assets/play/neonrift/online.json';             // { supabaseUrl, anonKey (publishable), providers }
const VENDOR = '/assets/play/vendor/supabase.min.js';
const AVATARS = ['🛰️', '🦊', '🪨', '🔮', '🧭', '🧪', '🛡️', '🗝️', '🐙', '🦉', '⚡', '❄️'];

let api = null;            // { store, L, h, toast } from academy.js
let sbP = null;            // Promise<client | null>
let sb = null;
let session = null;
let rev = 0;
let status = 'out';        // off | out | busy | synced | error
let note = '';             // a line for the learner (errors, hints)
let applying = false;
let timer = 0;
const watchers = new Set();

const qs = () => { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(); } };
function hasTrace() {
  try {
    if (localStorage.getItem(AUTH_KEY)) return true;
    const q = qs();
    return q.has('code') || q.has('error_description') || /access_token=|error_description=/.test(location.hash || '');
  } catch { return false; }
}
function cspAllows(url) {
  try {
    const m = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
    return !!m && (m.getAttribute('content') || '').includes(url);
  } catch { return false; }
}
function setStatus(s, n = '') {
  status = s; note = n;
  try { document.documentElement.dataset.acCloud = s; } catch { /* no DOM */ }
  for (const f of watchers) { try { f(); } catch { /* a watcher failed */ } }
}
export const user = () => (session && session.user ? { id: session.user.id, email: session.user.email || '', anon: !!session.user.is_anonymous } : null);

// ------------------------------------------------------------------ merge (pure; also used by the tests)
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const cleanMap = (m, ok) => { const o = {}; if (isObj(m)) for (const [k, v] of Object.entries(m)) if (typeof k === 'string' && k.length <= 120 && ok(v)) o[k] = v; return o; };
const isTime = (v) => Number.isFinite(v) && v > 0;
export function clean(s) {
  s = isObj(s) ? s : {};
  const streak = isObj(s.streak) && typeof s.streak.day === 'string' && /^(\d{4}-\d\d-\d\d)?$/.test(s.streak.day) && Number.isFinite(s.streak.n)
    ? { day: s.streak.day, n: Math.max(0, Math.min(100000, Math.floor(s.streak.n))) } : { day: '', n: 0 };
  return {
    v: 1,
    name: typeof s.name === 'string' ? s.name.replace(/[<>]/g, '').slice(0, 24).trim() : '',
    avatar: AVATARS.includes(s.avatar) ? s.avatar : AVATARS[0],
    metaAt: isTime(s.metaAt) ? s.metaAt : 0,
    points: Number.isFinite(s.points) ? Math.max(0, Math.min(1e7, Math.floor(s.points))) : 0,
    done: cleanMap(s.done, isTime),
    pts: cleanMap(s.pts, (v) => Number.isFinite(v) && v >= 0 && v <= 1000),
    ans: cleanMap(s.ans, (v) => typeof v === 'string' && v.length <= 40),      // mission answers: the key that opens the archive
    lessons: cleanMap(s.lessons, isTime),
    badges: cleanMap(s.badges, (v) => typeof v === 'string' && v.length <= 80),
    since: isTime(s.since) ? s.since : Date.now(),
    streak,
  };
}
const earliest = (x, y) => { const o = { ...y }; for (const [k, v] of Object.entries(x)) o[k] = o[k] ? Math.min(o[k], v) : v; return o; };
export function merge(localState, remoteState) {
  const a = clean(localState), b = clean(remoteState);
  const done = earliest(a.done, b.done);
  const pts = { ...b.pts, ...a.pts };
  let sum = 0, known = true;
  for (const k of Object.keys(done)) { if (k in pts) sum += pts[k]; else known = false; }
  const meta = a.metaAt > b.metaAt || (a.metaAt === b.metaAt && (a.name || !b.name)) ? a : b;
  const streak = a.streak.day > b.streak.day || (a.streak.day === b.streak.day && a.streak.n >= b.streak.n) ? a.streak : b.streak;
  return {
    v: 1, name: meta.name, avatar: meta.avatar, metaAt: meta.metaAt,
    points: known ? sum : Math.max(a.points, b.points, sum),     // progress saved before per-task points were recorded
    done, pts, ans: { ...b.ans, ...a.ans }, lessons: earliest(a.lessons, b.lessons), badges: { ...b.badges, ...a.badges },
    since: Math.min(a.since, b.since), streak,
  };
}
const canon = (v) => (isObj(v) ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v));
export const same = (a, b) => canon(clean(a)) === canon(clean(b));

// ------------------------------------------------------------------ the client (loaded on demand)
function client() {
  if (!sbP) sbP = (async () => {
    const r = await fetch(CONFIG, { cache: 'no-cache' });
    if (!r.ok) return null;
    const cfg = await r.json();
    const url = String(cfg && cfg.supabaseUrl || '').replace(/\/$/, '');
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) || !/^(sb_publishable_[A-Za-z0-9_-]{10,}|eyJ[\w-]+\.[\w-]+\.[\w-]+)$/.test(cfg.anonKey || '') || !cspAllows(url)) return null;
    const { createClient } = await import(VENDOR);
    const c = createClient(url, cfg.anonKey, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true, storageKey: AUTH_KEY } });
    sb = c;
    c.auth.onAuthStateChange((ev, s) => {
      const was = session && session.user && session.user.id;
      session = s;
      try {                                                       // back from Google: drop ?code= from the address bar
        const u = new URL(location.href);
        if (u.searchParams.has('code')) { u.searchParams.delete('code'); history.replaceState(null, '', u.pathname + (u.search || '') + u.hash); }
      } catch { /* ignore */ }
      const now = s && s.user && s.user.id;
      if (!now) { rev = 0; setStatus('out'); } else if (now !== was) setTimeout(sync, 0);   // not inside the auth callback
      else setStatus(status, note);                                // same account, maybe secured now: redraw
    });
    const { data } = await c.auth.getSession();
    session = data.session;
    return c;
  })().catch((e) => { console.info('Academy: cloud off', e && e.message); return null; });
  return sbP;
}
const errCode = (e) => { const m = /nr:([a-z_]+)/.exec((e && e.message) || ''); return m ? m[1] : ''; };
async function rpc(name, args) {
  const { data, error } = await sb.rpc(name, args);
  if (error) throw error;
  return data;
}

// ------------------------------------------------------------------ sync
let syncing = null, again = false, resetting = null;
export function sync() {
  if (syncing) { again = true; return syncing; }
  syncing = (async () => {
    try {
      if (resetting) await resetting;
      if (!sb || !user()) return;
      setStatus('busy');
      for (let tries = 0; tries < 3; tries++) {
        const remote = await rpc('ac_state_get');
        rev = remote ? remote.rev : 0;
        const local = api.store.get();
        const merged = merge(local, remote ? remote.data : null);
        if (!same(merged, local)) { applying = true; try { api.store.replace(merged); } finally { applying = false; } }
        if (remote && same(merged, remote.data)) break;
        try { const r = await rpc('ac_state_put', { p_data: merged, p_rev: rev }); rev = r.rev; break; } catch (e) {
          if (errCode(e) !== 'conflict' || tries === 2) throw e;       // another device wrote in between: merge again
        }
      }
      setStatus('synced');
    } catch (e) {
      console.info('Academy: sync failed', e && e.message);
      setStatus('error', api.L('Could not reach the cloud — progress is safe in this browser and will sync later.', 'Не удалось связаться с облаком — прогресс в этом браузере сохранён и синхронизируется позже.'));
    }
  })().finally(() => { syncing = null; if (again) { again = false; sync(); } });
  return syncing;
}
function onChange() {
  if (applying || !sb || !user()) return;
  clearTimeout(timer); timer = setTimeout(sync, 1200);
}
// "Reset" on the profile page: the learner erased their progress on purpose, so the cloud copy goes too
function onReset() {
  if (!sb || !user()) return;
  resetting = (async () => {
    try { const remote = await rpc('ac_state_get'); const r = await rpc('ac_state_put', { p_data: clean(api.store.get()), p_rev: remote ? remote.rev : 0 }); rev = r.rev; } catch { /* the next sync reports it */ }
  })().finally(() => { resetting = null; });
}

// ------------------------------------------------------------------ actions
const here = () => location.origin + location.pathname;
async function need() {
  const c = await client();
  if (!c) { setStatus('off'); throw new Error('off'); }
  return c;
}
const fail = (e) => {
  const m = String((e && (e.code || e.message)) || '');
  if (/anonymous_provider_disabled|Anonymous sign-ins are disabled/i.test(m)) return api.L('Quick accounts are switched off right now.', 'Быстрые аккаунты сейчас выключены.');
  if (/rate|429/i.test(m)) return api.L('Too many tries — wait a few minutes.', 'Слишком много попыток — подожди несколько минут.');
  return api.L('That did not work. Please try again.', 'Не получилось. Попробуй ещё раз.');
};
export const actions = {
  async quick() { try { const c = await need(); setStatus('busy'); const { error } = await c.auth.signInAnonymously(); if (error) throw error; } catch (e) { if (e.message !== 'off') setStatus('error', fail(e)); } },
  async google() {
    try {
      const c = await need(); setStatus('busy');
      const u = user();
      const { error } = u && u.anon
        ? await c.auth.linkIdentity({ provider: 'google', options: { redirectTo: here() } })      // keep the same account and its progress
        : await c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: here() } });
      if (error) throw error;
    } catch (e) { if (e.message !== 'off') setStatus('error', fail(e)); }
  },
  // the Google account already has an Academy/Neon Rift account: switch to it (this browser's progress is merged into it)
  async googleSwitch() { try { const c = await need(); const { error } = await c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: here() } }); if (error) throw error; } catch (e) { if (e.message !== 'off') setStatus('error', fail(e)); } },
  async signOut() { try { const c = await need(); await c.auth.signOut(); } catch { /* already out */ } },
  async remove() {
    try {
      const c = await need(); setStatus('busy');
      await rpc('nr_account_delete');
      try { await c.functions.invoke('delete-account', { method: 'POST' }); } catch { /* the request row stays for the owner */ }
      await c.auth.signOut();
    } catch (e) { if (e.message !== 'off') setStatus('error', fail(e)); }
  },
};

// ------------------------------------------------------------------ the card on the profile page
function card(root) {
  const { L, h } = api;
  let linkClash = false;
  try {
    const q = qs();
    if (q.get('error_code') === 'identity_already_exists') linkClash = true;
    if (q.has('error') || q.has('error_code')) { const u = new URL(location.href); for (const k of ['error', 'error_code', 'error_description']) u.searchParams.delete(k); history.replaceState(null, '', u.pathname + (u.search || '') + u.hash); }
  } catch { /* ignore */ }
  const privacy = h('a', { href: '/privacy.html#accounts' }, L('Privacy', 'Конфиденциальность'));
  const draw = () => {
    if (status === 'off') { root.hidden = true; return; }
    root.hidden = false;
    const u = user();
    const busy = status === 'busy';
    const kids = [h('h2', {}, L('Cloud save', 'Сохранение в облаке'))];
    if (!u) {
      kids.push(
        h('p', {}, L('Sign in to keep your points and badges when you change device or browser. It is the same account as in Neon Rift.', 'Войди, чтобы баллы и значки не терялись при смене устройства или браузера. Это тот же аккаунт, что и в Neon Rift.')),
        h('div', { class: 'ac-row' },
          h('button', { type: 'button', class: 'btn', disabled: busy, onclick: actions.google }, L('Continue with Google', 'Войти через Google')),
          h('button', { type: 'button', class: 'btn ghost', disabled: busy, onclick: actions.quick }, L('Quick account (no email)', 'Быстрый аккаунт (без почты)'))),
        h('p', { class: 'note' }, L('Signing in contacts our account service (Supabase) and stores your progress there. Without it nothing leaves this browser. ', 'При входе сайт обращается к сервису аккаунтов (Supabase) и хранит там твой прогресс. Без входа ничего не покидает этот браузер. '), privacy));
    } else {
      kids.push(h('p', {}, h('strong', {}, u.anon ? L('Quick account', 'Быстрый аккаунт') : (u.email || L('Signed in', 'Вход выполнен'))), ' · ',
        busy ? L('syncing…', 'синхронизация…') : status === 'synced' ? L('progress saved ☁', 'прогресс сохранён ☁') : L('not synced yet', 'ещё не синхронизировано')));
      if (u.anon) kids.push(h('p', { class: 'note' }, L('A quick account lives in this browser only. Add Google to open your progress on other devices and to keep it if this browser is cleared.', 'Быстрый аккаунт живёт только в этом браузере. Добавь Google, чтобы открыть прогресс на других устройствах и не потерять его при очистке браузера.')));
      if (linkClash) kids.push(h('p', { class: 'note' }, L('That Google account already has its own account here. You can switch to it — the progress in this browser will be added to it.', 'У этого Google-аккаунта здесь уже есть свой аккаунт. Можно перейти в него — прогресс из этого браузера добавится туда.')));
      kids.push(h('div', { class: 'ac-row' },
        u.anon && !linkClash ? h('button', { type: 'button', class: 'btn', disabled: busy, onclick: actions.google }, L('Add Google', 'Добавить Google')) : null,
        u.anon && linkClash ? h('button', { type: 'button', class: 'btn', disabled: busy, onclick: actions.googleSwitch }, L('Switch to that Google account', 'Перейти в этот Google-аккаунт')) : null,
        h('button', { type: 'button', class: 'btn ghost', disabled: busy, onclick: () => sync() }, L('Sync now', 'Синхронизировать')),
        h('button', { type: 'button', class: 'btn ghost', disabled: busy, onclick: () => {
          if (!u.anon || confirm(L('Sign out of the quick account? You cannot get back into it later (progress stays in this browser).', 'Выйти из быстрого аккаунта? Вернуться в него потом нельзя (прогресс останется в этом браузере).'))) actions.signOut();
        } }, L('Sign out', 'Выйти')),
        h('button', { type: 'button', class: 'btn ghost', disabled: busy, onclick: () => {
          if (confirm(L('Delete the account and its cloud data — Academy progress and Neon Rift online data? Progress in this browser stays.', 'Удалить аккаунт и его данные в облаке — прогресс Академии и онлайн-данные Neon Rift? Прогресс в этом браузере останется.'))) actions.remove();
        } }, L('Delete account', 'Удалить аккаунт'))),
      h('p', { class: 'note' }, privacy));
    }
    if (note) kids.push(h('p', { class: 'note', role: 'status' }, note));
    root.replaceChildren(...kids.filter(Boolean));
  };
  watchers.add(draw); draw();
}

// ------------------------------------------------------------------ start (called by academy.js on every Academy page)
export async function start(a) {
  api = a;
  addEventListener('academy:change', onChange);
  addEventListener('academy:reset', onReset);
  const root = document.getElementById('ac-cloud');
  if (root) {
    // is the cloud set up at all? one small same-origin request; Supabase itself is not contacted
    try { const r = await fetch(CONFIG, { cache: 'no-cache' }); if (!r.ok) { setStatus('off'); return; } } catch { setStatus('off'); return; }
    card(root);
  }
  if (!hasTrace()) return;
  const c = await client();
  if (!c) { setStatus('off'); return; }
  if (!user()) setStatus('out');      // with a session, the auth event starts the first sync
}
