// VERAQIS Play — NEON RIFT: the online account (account.js) — profile, cloud save, sign-in and the Account screen.
// Guest play stays the default: nothing here runs until the player opens the Online menu. Online, the first
// identity is an anonymous account (no email; it lives in this browser); "Secure this account" adds an email code
// (or GitHub / Google) to the SAME user, so the profile, team and cloud save stay. "Sign in to an existing account"
// switches to an account made elsewhere; this browser's progress is merged into it.
// Cloud save: the player's own row (RLS), merged both ways and never lossy for progress: per level the best stars
// and score, missions and found items are unions, the wallet comes from the save with the longer earning history
// (so two devices can never double coins). Keys other modules add (the Hideout…) can bring their own merge rule.
import { h, sfx, toast } from '../core.js';
import { tr, LANG } from './i18n.js';
import { errText, errCode } from './net.js';
import { checkName, NAME_REASON } from './names.js';

const T = (en, ru) => ({ en, ru });
const PLAY_KEY = 'veraqis.play.v1';
const PREFIX = 'veraqis.neonrift.';
// device settings stay on the device
const LOCAL_ONLY = new Set(['veraqis.neonrift.quality', 'veraqis.neonrift.coop', 'veraqis.neonrift.blood', 'veraqis.neonrift.fx']);
const SYNC_KEY = 'veraqis.neonrift.online.sync';      // when this browser last synced (local only: '.online.' is skipped)
const HEROES = ['vera', 'pix', 'brick'];
const HERO_NAME = { vera: T('Vera', 'Вера'), pix: T('Pix', 'Пикс'), brick: T('Brick', 'Брик') };

// ---------------------------------------------------------------- merge rules
const mergers = new Map();
// registerSaveKey('veraqis.neonrift.hideout', (mine, theirs, mineIsNewer) => merged) — values are parsed JSON (or strings)
export function registerSaveKey(key, merge) { if (typeof key === 'string' && key.startsWith(PREFIX) && typeof merge === 'function') mergers.set(key, merge); }
const parse = (s) => { if (typeof s !== 'string') return s; try { return JSON.parse(s); } catch { return s; } };
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
function unionKeys(a, b, pick = (x, y) => x || y) { const out = { ...obj(b) }; for (const [k, v] of Object.entries(obj(a))) out[k] = k in out ? pick(v, out[k]) : v; return out; }
function mergeBank(a, b, aNewer) {
  a = obj(a); b = obj(b);
  const rich = (Number(a.earned) || 0) >= (Number(b.earned) || 0) ? a : b;
  const newer = aNewer ? a : b;
  const out = { ...b, ...a, ...rich };
  for (const k of ['found', 'solved', 'owned', 'claimed', 'missionGem', 'nohit']) out[k] = unionKeys(a[k], b[k]);
  out.starsPaid = unionKeys(a.starsPaid, b.starsPaid, (x, y) => Math.max(Number(x) || 0, Number(y) || 0));
  // equipment worn: per hero and slot, the newer save's choice, else the other one's (only items owned)
  const older = newer === a ? b : a;
  out.worn = {};
  for (const id of HEROES) {
    out.worn[id] = { ...obj(obj(older.worn)[id]), ...obj(obj(newer.worn)[id]) };
    for (const sl of Object.keys(out.worn[id])) if (!out.owned[out.worn[id][sl]]) delete out.worn[id][sl];
  }
  const ca = obj(a.coop); const cb = obj(b.coop);
  out.coop = { wins: Math.max(Number(ca.wins) || 0, Number(cb.wins) || 0), trios: Math.max(Number(ca.trios) || 0, Number(cb.trios) || 0),
    missions: unionKeys(ca.missions, cb.missions, (x, y) => Math.max(Number(x) || 0, Number(y) || 0)), badges: unionKeys(ca.badges, cb.badges) };
  return out;
}
mergers.set('veraqis.neonrift.bank', mergeBank);
mergers.set('veraqis.neonrift.missions', (a, b) => [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])])].filter(Number.isFinite).sort((x, y) => x - y));
mergers.set('veraqis.neonrift.coins', (a, b) => unionKeys(a, b, (x, y) => Math.max(Number(x) || 0, Number(y) || 0)));

function mergePlay(a, b) {
  a = obj(a); b = obj(b);
  const levels = {};
  for (const src of [obj(a.levels), obj(b.levels)]) {
    for (const [n, l] of Object.entries(src)) {
      const p = levels[n] || { stars: 0, best: 0 };
      levels[n] = { stars: Math.max(p.stars, Math.min(3, Number(l && l.stars) || 0)), best: Math.max(p.best, Number(l && l.best) || 0) };
    }
  }
  return { levels, endless: Math.max(Number(a.endless) || 0, Number(b.endless) || 0) };
}

// ---------------------------------------------------------------- local ⇄ save
function readPlayAll() { try { const v = JSON.parse(window.localStorage.getItem(PLAY_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }
export function collectLocal() {
  const keys = {};
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(PREFIX) || LOCAL_ONLY.has(k) || k.includes('.online.')) continue;
      keys[k] = window.localStorage.getItem(k);
    }
  } catch { /* storage blocked */ }
  return { v: 1, at: Date.now(), play: readPlayAll()['neon-rift'] || { levels: {}, endless: 0 }, keys };
}
export function mergeSaves(mine, theirs) {
  if (!theirs || typeof theirs !== 'object') return mine;
  if (!mine || typeof mine !== 'object') return theirs;
  const mineNewer = (Number(mine.at) || 0) >= (Number(theirs.at) || 0);
  const keys = {};
  const names = new Set([...Object.keys(obj(mine.keys)), ...Object.keys(obj(theirs.keys))]);
  for (const k of names) {
    if (!k.startsWith(PREFIX) || LOCAL_ONLY.has(k) || k.includes('.online.')) continue;
    const a = obj(mine.keys)[k]; const b = obj(theirs.keys)[k];
    if (a == null || b == null) { keys[k] = a == null ? b : a; continue; }
    const m = mergers.get(k);
    if (!m) { keys[k] = mineNewer ? a : b; continue; }
    let v;
    try { v = m(parse(a), parse(b), mineNewer); } catch { v = parse(mineNewer ? a : b); }
    keys[k] = typeof v === 'string' ? v : JSON.stringify(v);
  }
  return { v: 1, at: Math.max(Number(mine.at) || 0, Number(theirs.at) || 0), play: mergePlay(mine.play, theirs.play), keys };
}
// write a save into this browser (only what changed); returns true when anything changed
export function applyLocal(save) {
  if (!save || typeof save !== 'object') return false;
  let changed = false;
  try {
    const all = readPlayAll();
    const cur = JSON.stringify(all['neon-rift'] || {});
    const next = { ...(all['neon-rift'] || {}), ...mergePlay(all['neon-rift'], save.play) };
    if (JSON.stringify(next) !== cur) { all['neon-rift'] = next; window.localStorage.setItem(PLAY_KEY, JSON.stringify(all)); changed = true; }
    for (const [k, v] of Object.entries(obj(save.keys))) {
      if (!k.startsWith(PREFIX) || LOCAL_ONLY.has(k) || k.includes('.online.') || typeof v !== 'string') continue;
      if (window.localStorage.getItem(k) !== v) { window.localStorage.setItem(k, v); changed = true; }
    }
  } catch { /* storage blocked */ }
  return changed;
}

let syncing = null;
// download → merge → write here → upload (retries once when another device saved in between)
export function syncSave(be) {
  if (!be || !be.user()) return Promise.resolve({ ok: false, code: 'auth' });
  if (syncing) return syncing;
  syncing = (async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const remote = await be.rpc('save_get');
        const merged = mergeSaves(collectLocal(), remote && remote.data);
        const changed = applyLocal(merged);
        const r = await be.rpc('save_put', { data: merged, rev: remote ? remote.rev | 0 : 0 });
        const at = new Date().toISOString();
        try { window.localStorage.setItem(SYNC_KEY, JSON.stringify({ at, rev: r && r.rev, uid: be.user().id })); } catch { /* ignore */ }
        return { ok: true, changed, rev: r && r.rev, at };
      } catch (e) {
        if (errCode(e) === 'conflict' && attempt === 0) continue;
        return { ok: false, code: errCode(e) };
      }
    }
    return { ok: false, code: 'conflict' };
  })().finally(() => { syncing = null; });
  return syncing;
}
export function lastSync() { try { return JSON.parse(window.localStorage.getItem(SYNC_KEY) || 'null'); } catch { return null; } }

// ---------------------------------------------------------------- profile
export async function loadProfile(be) { try { return await be.rpc('profile_get'); } catch { return null; } }

// ---------------------------------------------------------------- the Account screen
// ctx = { be, game, repaint(), profile, setProfile(p) }
export function paintAccount(body, ctx) {
  const { be } = ctx;
  const u = be.user();
  const msg = h('p', { class: 'nr-on-msg', role: 'status', 'aria-live': 'polite' });
  const say = (t, kind = '') => { msg.textContent = tr(t); msg.className = 'nr-on-msg' + (kind ? ' nr-on-msg--' + kind : ''); };
  const busy = (btn, on) => { btn.disabled = on; btn.classList.toggle('nr-on-busy', on); };
  const fail = (e) => { say(errText(e), 'bad'); sfx.bad?.(); };
  const devNote = (r) => (r && r.devCode ? h('p', { class: 'nr-on-dev' }, tr(T(`Test server (?debug): your code is ${r.devCode}`, `Тестовый сервер (?debug): твой код ${r.devCode}`))) : null);

  if (!u) {
    // not online yet: one tap to a quick (anonymous) account, or an existing account
    const start = h('button', { class: 'g-btn g-btn--primary g-btn--big nr-on-start', type: 'button' }, tr(T('Go online — no email needed', 'Играть онлайн — без почты')));
    start.addEventListener('click', async () => {
      busy(start, true); say(T('Connecting…', 'Подключаемся…'));
      try { await be.signInAnon(); sfx.power(); ctx.repaint(); } catch (e) { busy(start, false); fail(e); }
    });
    body.append(
      h('div', { class: 'nr-on-card' },
        h('h3', null, tr(T('Your online profile', 'Твой онлайн-профиль'))),
        h('p', null, tr(T('Pick a nickname, play with friends, join a team and keep a cloud save. It starts as a quick account in this browser; add an email later to use it on other devices.', 'Выбери ник, играй с друзьями, вступи в команду и храни прогресс в облаке. Сначала это быстрый аккаунт в этом браузере; добавь почту позже, чтобы играть с других устройств.'))),
        start),
      existingSignIn(ctx, say, fail, busy, devNote),
      msg);
    return;
  }

  const p = ctx.profile || {};
  // nickname + favourite hero
  const nick = h('input', { class: 'nr-on-input', type: 'text', maxlength: '16', autocomplete: 'nickname', spellcheck: 'false', 'aria-label': tr(T('Nickname', 'Ник')), value: p.nickname || '' });
  let hero = HEROES.includes(p.hero) ? p.hero : 'vera';
  const heroBtns = HEROES.map((id) => {
    const b = h('button', { class: `g-btn nr-on-hero nr-on-hero--${id}` + (id === hero ? ' on' : ''), type: 'button', 'aria-pressed': String(id === hero) }, tr(HERO_NAME[id]));
    b.addEventListener('click', () => { hero = id; heroBtns.forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); }); });
    return b;
  });
  const save = h('button', { class: 'g-btn g-btn--primary', type: 'button' }, tr(T('Save profile', 'Сохранить профиль')));
  save.addEventListener('click', async () => {
    const c = checkName(nick.value);
    if (!c.ok) { say(NAME_REASON[c.reason], 'bad'); nick.focus(); return; }
    busy(save, true);
    try { await be.rpc('profile_set', { nickname: c.value, hero }); ctx.setProfile({ ...p, nickname: c.value, hero }); say(T('Saved.', 'Сохранено.'), 'good'); sfx.power(); } catch (e) { fail(errCode(e) === 'name' ? 'name' : e); }
    busy(save, false);
  });
  body.append(h('div', { class: 'nr-on-card' },
    h('h3', null, tr(T('Profile', 'Профиль'))),
    h('label', { class: 'nr-on-field' }, h('span', null, tr(T('Nickname (other players see it)', 'Ник (его видят другие игроки)'))), nick),
    h('div', { class: 'nr-on-field' }, h('span', null, tr(T('Favourite hero', 'Любимый герой'))), h('div', { class: 'nr-on-row' }, heroBtns)),
    h('div', { class: 'nr-on-row' }, save)));

  // cloud save
  const ls = lastSync();
  const syncLine = h('p', { class: 'g-dim' }, ls && ls.uid === u.id ? tr(T(`Last synced: ${fmtAt(ls.at)}`, `Последняя синхронизация: ${fmtAt(ls.at)}`)) : tr(T('Not synced yet.', 'Ещё не синхронизировано.')));
  const syncBtn = h('button', { class: 'g-btn', type: 'button' }, tr(T('Sync now', 'Синхронизировать')));
  syncBtn.addEventListener('click', async () => {
    busy(syncBtn, true); say(T('Syncing…', 'Синхронизируем…'));
    const r = await syncSave(be);
    busy(syncBtn, false);
    if (r.ok) { say(r.changed ? T('Synced — progress from the cloud merged in.', 'Готово — прогресс из облака объединён.') : T('Synced.', 'Синхронизировано.'), 'good'); syncLine.textContent = tr(T(`Last synced: ${fmtAt(r.at)}`, `Последняя синхронизация: ${fmtAt(r.at)}`)); } else fail(r.code);
  });
  body.append(h('div', { class: 'nr-on-card' },
    h('h3', null, tr(T('Cloud save', 'Облачное сохранение'))),
    h('p', null, tr(T('Levels, stars, coins, diamonds, quests, equipment and your Hideout are kept in your account and merged with this browser — nothing is lost on either side.', 'Уровни, звёзды, монеты, алмазы, задания, снаряжение и твоё Убежище хранятся в аккаунте и объединяются с этим браузером — ничего не теряется.'))),
    syncLine, h('div', { class: 'nr-on-row' }, syncBtn)));

  // secure the quick account (same user id) — or show the email
  if (u.anon) body.append(secureCard(ctx, say, fail, busy, devNote), existingSignIn(ctx, say, fail, busy, devNote));
  else body.append(h('div', { class: 'nr-on-card' }, h('h3', null, tr(T('Signed in', 'Вход выполнен'))), h('p', null, tr(T('Account: ', 'Аккаунт: ')), h('b', null, maskEmail(u.email)))));

  // sign out, delete
  const out = h('button', { class: 'g-btn g-btn--ghost', type: 'button' }, tr(T('Sign out', 'Выйти')));
  out.addEventListener('click', async () => {
    if (u.anon && !window.confirm(tr(T('This quick account has no email: after signing out you cannot get it back. Sign out anyway?', 'У быстрого аккаунта нет почты: после выхода вернуть его нельзя. Всё равно выйти?')))) return;
    busy(out, true); await ctx.leaveAll?.(); try { await be.signOut(); } catch { /* ignore */ } ctx.setProfile(null); ctx.repaint();
  });
  const del = h('button', { class: 'g-btn g-btn--bad nr-on-del', type: 'button' }, tr(T('Delete my account…', 'Удалить аккаунт…')));
  del.addEventListener('click', async () => {
    if (!window.confirm(tr(T('Delete your online account, cloud save and team membership? Progress in this browser stays.', 'Удалить онлайн-аккаунт, облачное сохранение и участие в команде? Прогресс в этом браузере останется.')))) return;
    busy(del, true);
    try { await ctx.leaveAll?.(); await be.deleteAccount(); ctx.setProfile(null); toast(ctx.game.toasts, T('Your online account was deleted.', 'Онлайн-аккаунт удалён.'), 'info', 3200); ctx.repaint(); } catch (e) { busy(del, false); fail(e); }
  });
  body.append(h('div', { class: 'nr-on-card nr-on-card--quiet' }, h('div', { class: 'nr-on-row' }, out, del),
    h('p', { class: 'g-dim' }, tr(T('Deleting removes your profile, cloud save, team membership and online rewards from the server. Nothing is ever shared with anyone else.', 'Удаление стирает с сервера профиль, облачное сохранение, участие в команде и онлайн-награды. Мы ничего никому не передаём.')))));
  body.append(msg);
}

function emailFlow(label, sendFn, verifyFn, say, fail, busy, devNote, onDone) {
  const email = h('input', { class: 'nr-on-input', type: 'email', autocomplete: 'email', inputmode: 'email', placeholder: 'you@example.com', 'aria-label': tr(T('Email', 'Почта')) });
  const code = h('input', { class: 'nr-on-input nr-on-code', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '10', placeholder: '123456', 'aria-label': tr(T('Code from the email', 'Код из письма')) });
  const send = h('button', { class: 'g-btn g-btn--primary', type: 'button' }, tr(label));
  const ok = h('button', { class: 'g-btn g-btn--primary', type: 'button' }, tr(T('Confirm', 'Подтвердить')));
  const step2 = h('div', { class: 'nr-on-step2', hidden: true }, h('label', { class: 'nr-on-field' }, h('span', null, tr(T('Enter the code from the email (or open its link on this device)', 'Введи код из письма (или открой ссылку из него на этом устройстве)'))), code), h('div', { class: 'nr-on-row' }, ok));
  const dev = h('div');
  send.addEventListener('click', async () => {
    const e = email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) { say(errText('email'), 'bad'); email.focus(); return; }
    busy(send, true); say(T('Sending…', 'Отправляем…'));
    try { const r = await sendFn(e); dev.replaceChildren(devNote(r) || ''); step2.hidden = false; say(T('Check your inbox (and spam) for a 6-digit code.', 'Проверь почту (и спам): там 6-значный код.'), 'good'); code.focus(); } catch (err) { fail(err); }
    busy(send, false);
  });
  ok.addEventListener('click', async () => {
    busy(ok, true);
    try { await verifyFn(email.value.trim(), code.value); sfx.power(); onDone(); } catch (err) { busy(ok, false); fail(err); }
  });
  return h('div', null, h('label', { class: 'nr-on-field' }, h('span', null, tr(T('Email', 'Почта'))), email), h('div', { class: 'nr-on-row' }, send), dev, step2);
}
function oauthRow(ctx, link, say, fail) {
  const { be } = ctx;
  if (!be.providers.length) return null;
  return h('div', { class: 'nr-on-row nr-on-oauth' }, be.providers.map((pv) => {
    const b = h('button', { class: `g-btn nr-on-oauth--${pv}`, type: 'button' }, pv === 'github' ? 'GitHub' : 'Google');
    b.addEventListener('click', async () => { say(T('Opening…', 'Открываем…')); try { await (link ? be.linkOAuth(pv) : be.signInOAuth(pv)); ctx.repaint(); } catch (e) { fail(e); } });
    return b;
  }));
}
function secureCard(ctx, say, fail, busy, devNote) {
  const { be } = ctx;
  const done = () => { say(T('Account secured — use the same email on any device.', 'Аккаунт защищён — входи с этой почтой на любом устройстве.'), 'good'); window.setTimeout(() => ctx.repaint(), 900); };
  return h('div', { class: 'nr-on-card' },
    h('h3', null, tr(T('Secure this account', 'Защитить аккаунт'))),
    h('p', null, tr(T('Right now this is a quick account that lives in this browser. Add your email (we send a one-time code — no password) to keep it and play on other devices. Your nickname, team and cloud save stay the same.', 'Сейчас это быстрый аккаунт, который живёт в этом браузере. Добавь почту (пришлём одноразовый код — без пароля), чтобы сохранить его и играть с других устройств. Ник, команда и облачное сохранение останутся.'))),
    emailFlow(T('Send code', 'Прислать код'), (e) => be.secureEmail(e), (e, c) => be.verifySecure(e, c), say, fail, busy, devNote, done),
    oauthRow(ctx, true, say, fail));
}
function existingSignIn(ctx, say, fail, busy, devNote) {
  const { be } = ctx;
  const box = h('details', { class: 'nr-on-card nr-on-existing' }, h('summary', null, tr(T('Sign in to an existing account', 'Войти в существующий аккаунт'))),
    h('p', { class: 'g-dim' }, tr(T('Progress in this browser is merged into that account.', 'Прогресс из этого браузера объединится с этим аккаунтом.'))),
    emailFlow(T('Send code', 'Прислать код'), (e) => be.signInEmail(e), (e, c) => be.verifyCode(e, c), say, fail, busy, devNote, () => ctx.repaint()),
    oauthRow(ctx, false, say, fail));
  return box;
}
function maskEmail(e) { const s = String(e || ''); const i = s.indexOf('@'); return i > 2 ? s.slice(0, 2) + '•••' + s.slice(i) : s; }
function fmtAt(iso) { try { return new Date(iso).toLocaleString(LANG === 'ru' ? 'ru-RU' : 'en-GB', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }); } catch { return String(iso || ''); } }
