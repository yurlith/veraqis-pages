// VERAQIS Play — NEON RIFT: the network backend (net.js) — one interface, two implementations.
//   SupabaseBackend — Supabase Auth (anonymous sign-in first, then "secure this account" with an email code or
//     GitHub / Google linked to the same user), Postgres behind Row Level Security, server functions (nr_* RPCs in
//     _dev/online/schema.sql) for everything that pays out, and Realtime broadcast + presence on private channels
//     for the rooms. Used only when online.json exists AND the page CSP lets the browser reach the project
//     (_dev/online/enable.py writes both); otherwise no request is ever made.
//   LocalBackend (netlocal.js) — no server at all: accounts and the "database" in localStorage, rooms over
//     BroadcastChannel between tabs of this browser. For development and tests; players only see it with ?debug.
// Both return the same object (see BACKEND below); online.js, account.js and teams.js only talk to that.
//
// BACKEND = {
//   kind: 'supabase' | 'local', providers: ['github', 'google'] (OAuth buttons to show),
//   user() -> { id, email, anon } | null, onAuth(fn) -> off(), ready (Promise: session restored),
//   signInAnon(), secureEmail(email), verifySecure(email, code), signInEmail(email), verifyCode(email, code),
//   linkOAuth(provider), signInOAuth(provider), signOut(), deleteAccount(),
//   rpc(name, args) -> data (throws NetError { code }),
//   channel(topic, { key, onMessage(msg, fromKey), onPresence([{ key, meta }]), onStatus(s) }) -> { ready, send(msg), track(meta), leave() },
// }
export const ONLINE_JSON = '/assets/play/neonrift/online.json';
const AUTH_KEY = 'nr-online-auth';        // supabase-js session (not under veraqis.neonrift.*, so never in a cloud save)

export class NetError extends Error {
  constructor(code, detail) { super(`${code}${detail ? ': ' + detail : ''}`); this.code = code; this.detail = detail || ''; }
}
const qs = () => { try { return new URLSearchParams(window.location.search); } catch { return new URLSearchParams(); } };

// the page CSP must allow the Supabase project before anything is fetched (enable.py adds it next to online.json)
export function cspAllowsOnline() {
  try {
    const m = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
    return !!m && /connect-src[^;]*https:\/\/[a-z0-9-]+\.supabase\.co/i.test(m.getAttribute('content') || '');
  } catch { return false; }
}
// online.json: { "supabaseUrl": "https://<ref>.supabase.co", "anonKey": "sb_publishable_… or the legacy anon JWT", "providers": ["github"] }
export function validConfig(c) {
  return !!c && typeof c === 'object' && typeof c.supabaseUrl === 'string' && /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(c.supabaseUrl)
    && typeof c.anonKey === 'string' && /^(sb_publishable_[A-Za-z0-9_-]{10,}|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.test(c.anonKey);
}
// a session from an earlier visit, or a sign-in coming back from an email link / OAuth (load the backend right away)
export function hasOnlineTrace() {
  try {
    if (window.localStorage.getItem(AUTH_KEY)) return true;
    const q = qs();
    if (q.has('code') || q.has('error_description') || q.has('room')) return true;
    return /access_token=|error_description=/.test(window.location.hash || '');
  } catch { return false; }
}

let backendP = null;
// -> Promise<BACKEND | null>; null = online is not set up here ("coming soon")
export function getBackend() {
  if (!backendP) backendP = pick().catch((err) => { console.info('Neon Rift: online off', err && err.message); return null; });
  return backendP;
}
async function pick() {
  const q = qs();
  const debug = q.has('debug');
  if (debug && q.get('net') === 'local') return (await import('./netlocal.js')).localBackend();
  if (cspAllowsOnline()) {
    let cfg = null;
    try {
      const r = await fetch(ONLINE_JSON, { cache: 'no-cache', credentials: 'same-origin' });
      if (r.ok) cfg = await r.json();
    } catch { cfg = null; }
    if (validConfig(cfg)) return supabaseBackend(cfg);
  }
  return debug ? (await import('./netlocal.js')).localBackend() : null;
}

// ---------------------------------------------------------------- errors → one short code
export function errCode(e) {
  if (!e) return 'unknown';
  if (e instanceof NetError) return e.code;
  const msg = String(e.message || e.msg || e.error_description || e);
  const m = /nr:([a-z_]+)/.exec(msg);
  if (m) return m[1];
  const code = String(e.code || e.error_code || '');
  const status = Number(e.status) || 0;
  if (status === 429 || /rate.?limit|over_.*_limit|too many/i.test(code + ' ' + msg)) return 'rate';
  if (/otp_expired|token.*(expired|invalid)|invalid.*(otp|token)/i.test(code + ' ' + msg)) return 'code';
  if (/email_exists|user_already_exists|identity_already_exists|already (been )?registered/i.test(code + ' ' + msg)) return 'exists';
  if (/email_address_invalid|validation_failed|invalid.*email|unable to validate email/i.test(code + ' ' + msg)) return 'email';
  if (/anonymous_provider_disabled|anonymous sign-ins are disabled/i.test(code + ' ' + msg)) return 'anon_off';
  if (/manual_linking_disabled|provider.*(disabled|not enabled)/i.test(code + ' ' + msg)) return 'provider_off';
  if (/jwt|not authenticated|permission denied/i.test(code + ' ' + msg)) return 'auth';
  if (/fetch|network|load failed|timeout|offline/i.test(msg) || e.name === 'TypeError') return 'network';
  return 'unknown';
}
export const ERR_TEXT = {
  rate: { en: 'Too many tries right now — the email service is resting. Please wait a few minutes and try again.', ru: 'Слишком много попыток — почтовый сервис отдыхает. Подожди несколько минут и попробуй снова.' },
  code: { en: 'That code is wrong or has expired. Ask for a new one.', ru: 'Код неверный или устарел. Запроси новый.' },
  exists: { en: 'This email already has an account. Use “Sign in to an existing account” instead.', ru: 'На этот адрес уже есть аккаунт. Выбери «Войти в существующий аккаунт».' },
  email: { en: 'Please check the email address.', ru: 'Проверь адрес почты.' },
  anon_off: { en: 'Quick online play is switched off on the server for now.', ru: 'Быстрая онлайн-игра на сервере пока выключена.' },
  provider_off: { en: 'This sign-in method is not switched on yet.', ru: 'Этот способ входа ещё не включён.' },
  network: { en: 'No connection to the server. Check the internet and try again.', ru: 'Нет связи с сервером. Проверь интернет и попробуй снова.' },
  auth: { en: 'Please sign in again.', ru: 'Войди, пожалуйста, ещё раз.' },
  name: { en: 'Please pick a friendlier name.', ru: 'Выбери, пожалуйста, имя подружелюбнее.' },
  taken: { en: 'That name is taken.', ru: 'Это имя уже занято.' },
  conflict: { en: 'Your progress changed on another device — merged, please try again.', ru: 'Прогресс изменился на другом устройстве — объединили, попробуй ещё раз.' },
  full: { en: 'That room is full.', ru: 'Эта комната заполнена.' },
  no_room: { en: 'No open room with that code.', ru: 'Открытой комнаты с таким кодом нет.' },
  closed: { en: 'That room is closed.', ru: 'Эта комната закрыта.' },
  anon: { en: 'Secure your account first (email code) to do this.', ru: 'Сначала защити аккаунт (код на почту), чтобы сделать это.' },
  in_team: { en: 'You are already in a team.', ru: 'Ты уже в команде.' },
  no_team: { en: 'No team with that code.', ru: 'Команды с таким кодом нет.' },
  team_full: { en: 'That team is full.', ru: 'Эта команда заполнена.' },
  not_done: { en: 'Not done yet.', ru: 'Ещё не выполнено.' },
  claimed: { en: 'Already collected.', ru: 'Уже получено.' },
  cap: { en: 'That is the daily limit for team rewards — see you tomorrow!', ru: 'Это дневной лимит командных наград — до завтра!' },
  too_fast: { en: 'The server could not confirm that run.', ru: 'Сервер не смог подтвердить этот забег.' },
  not_yet: { en: 'Waiting for the host to confirm the run.', ru: 'Ждём, пока хост подтвердит забег.' },
  failed: { en: 'The team mission was not completed.', ru: 'Командная миссия не выполнена.' },
  unknown_mission: { en: 'This mission has no online reward yet.', ru: 'У этой миссии пока нет онлайн-награды.' },
  not_member: { en: 'You were not in that run.', ru: 'Тебя не было в этом забеге.' },
  unknown: { en: 'Something went wrong. Please try again.', ru: 'Что-то пошло не так. Попробуй ещё раз.' },
};
export const errText = (e) => ERR_TEXT[typeof e === 'string' ? e : errCode(e)] || ERR_TEXT.unknown;

// ---------------------------------------------------------------- Supabase
async function supabaseBackend(cfg) {
  const { createClient } = await import('../vendor/supabase.min.js');
  const sb = createClient(cfg.supabaseUrl.replace(/\/$/, ''), cfg.anonKey, {
    auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true, storageKey: AUTH_KEY },
    realtime: { params: { eventsPerSecond: 40 } },
  });
  let session = null;
  const listeners = new Set();
  const user = () => (session && session.user ? { id: session.user.id, email: session.user.email || '', anon: !!session.user.is_anonymous } : null);
  const fire = () => { for (const f of listeners) { try { f(user()); } catch { /* a listener failed */ } } };
  sb.auth.onAuthStateChange((ev, s) => {
    session = s;
    if (s && s.access_token) { try { sb.realtime.setAuth(s.access_token); } catch { /* older client */ } }
    // back from an email link / OAuth: drop ?code= from the address bar
    try {
      const u = new URL(window.location.href);
      if (u.searchParams.has('code')) { u.searchParams.delete('code'); window.history.replaceState(null, '', u.pathname + (u.search || '') + u.hash); }
    } catch { /* ignore */ }
    fire();
  });
  const ready = sb.auth.getSession().then(({ data }) => { session = data.session; fire(); }, () => null);
  const page = () => window.location.origin + window.location.pathname.replace(/[^/]*$/, '');   // /play/neon-rift/ or …/ru/
  const ok = ({ error }) => { if (error) throw error; };
  // Google on our own address (veraqis.tech) once online.json says it is set up
  const direct = async (provider, link) => { if (provider !== 'google' || !cfg.googleDirect || !cfg.googleClientId) return false; const m = await import('/assets/auth/google.js'); await m.goGoogle(cfg.googleClientId, { back: window.location.pathname, link }); return true; };
  async function rpc(name, args = {}) {
    const p = {};
    for (const [k, v] of Object.entries(args)) p['p_' + k] = v;
    const { data, error } = await sb.rpc('nr_' + name, p);
    if (error) throw new NetError(errCode(error), error.message);
    return data;
  }
  const wrap = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { throw e instanceof NetError ? e : new NetError(errCode(e), e && e.message); } };
  return {
    kind: 'supabase',
    providers: Array.isArray(cfg.providers) ? cfg.providers.filter((p) => ['github', 'google'].includes(p)) : [],
    ready,
    user,
    onAuth(f) { listeners.add(f); return () => listeners.delete(f); },
    // the default identity: an anonymous user (a real auth user with is_anonymous = true)
    signInAnon: wrap(async () => { await ready; if (user()) return user(); ok(await sb.auth.signInAnonymously()); return user(); }),
    // "secure this account": the anonymous user gets an email (same user id, progress kept)
    secureEmail: wrap(async (email) => { ok(await sb.auth.updateUser({ email }, { emailRedirectTo: page() })); return { sent: true }; }),
    verifySecure: wrap(async (email, code) => { ok(await sb.auth.verifyOtp({ email, token: String(code).trim(), type: 'email_change' })); return user(); }),
    // an existing account on another device: a one-time code (or the link in the same email)
    signInEmail: wrap(async (email) => { ok(await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: page(), shouldCreateUser: true } })); return { sent: true }; }),
    verifyCode: wrap(async (email, code) => { ok(await sb.auth.verifyOtp({ email, token: String(code).trim(), type: 'email' })); return user(); }),
    linkOAuth: wrap(async (provider) => { if (await direct(provider, true)) return; ok(await sb.auth.linkIdentity({ provider, options: { redirectTo: page() } })); }),
    signInOAuth: wrap(async (provider) => { if (await direct(provider, false)) return; ok(await sb.auth.signInWithOAuth({ provider, options: { redirectTo: page() } })); }),
    signOut: wrap(async () => { await sb.auth.signOut(); }),
    // game data goes at once (nr_account_delete); the auth user is removed by the delete-account Edge Function
    deleteAccount: wrap(async () => {
      await rpc('account_delete');
      try { await sb.functions.invoke('delete-account', { method: 'POST' }); } catch { /* the request row stays for the owner */ }
      await sb.auth.signOut();
    }),
    rpc,
    channel(topic, opts) { return sbChannel(sb, topic, opts); },
  };
}

function sbChannel(sb, topic, { key, onMessage, onPresence, onStatus }) {
  const ch = sb.channel(topic, { config: { private: true, broadcast: { self: false, ack: false }, presence: { key } } });
  ch.on('broadcast', { event: 'm' }, (m) => { const p = m && m.payload; if (p && p.k !== key) onMessage?.(p.d, p.k); });
  ch.on('presence', { event: 'sync' }, () => {
    const st = ch.presenceState();
    onPresence?.(Object.keys(st).map((k) => ({ key: k, meta: (st[k] && st[k][st[k].length - 1]) || {} })));
  });
  let meta = null;
  const ready = new Promise((res, rej) => {
    ch.subscribe((status, err) => {
      onStatus?.(status);
      if (status === 'SUBSCRIBED') { if (meta) ch.track(meta).catch(() => {}); res(); }
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') rej(new NetError(errCode(err || status), String(status)));
    });
  });
  return {
    ready,
    send(d) { ch.send({ type: 'broadcast', event: 'm', payload: { k: key, d } }).catch(() => {}); },
    track(m) { meta = m; return ch.track(m).catch(() => {}); },
    leave() { try { ch.untrack(); } catch { /* ignore */ } try { sb.removeChannel(ch); } catch { /* ignore */ } },
  };
}
