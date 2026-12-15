// VERAQIS Play — NEON RIFT: teams (teams.js) — the Team screen: create / join / leave, members, weekly team quests
// and the weekly leaderboard. Everything is decided on the server (nr_team_* functions): team points come only
// from co-op missions the server has verified, each member claims a weekly quest reward once, team names pass the
// same name check as nicknames. Quick (anonymous) accounts can join teams; creating one needs a secured account
// (against throwaway spam teams). A team base (the shared Hideout) opens when the construction module registers it.
import { h, sfx } from '../core.js';
import { tr, fmtNum } from './i18n.js';
import { errText } from './net.js';
import { checkName, NAME_REASON } from './names.js';
import { grant } from './economy.js';

const T = (en, ru) => ({ en, ru });
const HERO_IC = { vera: '◆', pix: '✦', brick: '■' };
// set by the Hideout module: { open(team) } — see _dev/online/API.md
let baseHook = null;
export function registerTeamBase(hook) { baseHook = hook && typeof hook.open === 'function' ? hook : null; }

// ctx = { be, game, repaint(), say(text, kind) }
export async function paintTeam(body, ctx) {
  const { be } = ctx;
  const msg = h('p', { class: 'nr-on-msg', role: 'status', 'aria-live': 'polite' });
  const say = (t, kind = '') => { msg.textContent = tr(t); msg.className = 'nr-on-msg' + (kind ? ' nr-on-msg--' + kind : ''); };
  const wait = h('p', { class: 'g-dim' }, tr(T('Loading the team…', 'Загружаем команду…')));
  body.append(wait, msg);
  let info = null;
  try { info = await be.rpc('team_info'); } catch (e) { wait.remove(); say(errText(e), 'bad'); return; }
  wait.remove();
  const u = be.user();
  if (!info || !info.team) {
    const name = h('input', { class: 'nr-on-input', type: 'text', maxlength: '20', spellcheck: 'false', 'aria-label': tr(T('Team name', 'Название команды')) });
    const create = h('button', { class: 'g-btn g-btn--primary', type: 'button' }, tr(T('Create team', 'Создать команду')));
    create.addEventListener('click', async () => {
      const c = checkName(name.value, { min: 3, max: 20 });
      if (!c.ok) { say(NAME_REASON[c.reason], 'bad'); return; }
      create.disabled = true;
      try { await be.rpc('team_create', { name: c.value }); sfx.power(); ctx.repaint(); } catch (e) { create.disabled = false; say(errText(e), 'bad'); }
    });
    const code = h('input', { class: 'nr-on-input nr-on-code', type: 'text', maxlength: '6', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'ABC234', 'aria-label': tr(T('Team code', 'Код команды')) });
    const join = h('button', { class: 'g-btn g-btn--primary', type: 'button' }, tr(T('Join', 'Вступить')));
    join.addEventListener('click', async () => {
      join.disabled = true;
      try { await be.rpc('team_join', { code: code.value.trim().toUpperCase() }); sfx.power(); ctx.repaint(); } catch (e) { join.disabled = false; say(errText(e), 'bad'); }
    });
    body.prepend(
      h('div', { class: 'nr-on-card' }, h('h3', null, tr(T('Join a team', 'Вступить в команду'))),
        h('p', null, tr(T('Ask a friend for their team code.', 'Попроси у друга код команды.'))),
        h('div', { class: 'nr-on-row' }, code, join)),
      h('div', { class: 'nr-on-card' }, h('h3', null, tr(T('Start a team', 'Создать команду'))),
        h('p', null, tr(T('Up to 12 players. Co-op missions earn team points; weekly team quests pay every member.', 'До 12 игроков. Командные миссии приносят очки команды; недельные задания награждают каждого.'))),
        u && u.anon ? h('p', { class: 'nr-on-note' }, tr(T('Creating a team needs a secured account (Account → add your email).', 'Чтобы создать команду, защити аккаунт (Аккаунт → добавь почту).'))) : null,
        h('label', { class: 'nr-on-field' }, h('span', null, tr(T('Team name', 'Название команды'))), name), h('div', { class: 'nr-on-row' }, create)));
    await board(body, be, msg);
    return;
  }
  const t = info.team;
  const members = h('ol', { class: 'nr-on-members' }, (info.members || []).map((m) => h('li', { class: m.me ? 'me' : '' },
    h('span', { class: `nr-on-hic nr-on-hic--${m.hero}`, 'aria-hidden': 'true' }, HERO_IC[m.hero] || '◆'),
    h('span', { class: 'nr-on-mn' }, m.nickname, m.role === 'owner' ? h('small', null, tr(T(' · captain', ' · капитан'))) : null),
    h('b', null, `${fmtNum(m.points)} ${tr(T('pts', 'очк.'))}`))));
  const quests = h('ul', { class: 'nr-quests nr-on-tq' }, (info.quests || []).map((q) => {
    const fill = h('i', { class: 'nr-q-fill' });
    fill.style.width = `${Math.round((Math.min(q.have, q.need) / Math.max(1, q.need)) * 100)}%`;
    const reward = [q.coins ? `◉ ${q.coins}` : '', q.gems ? `◆ ${q.gems}` : ''].filter(Boolean).join(' + ');
    let right;
    if (q.claimed) right = h('span', { class: 'nr-q-reward' }, tr(T('✓ claimed', '✓ получено')));
    else if (q.have >= q.need) {
      right = h('button', { class: 'g-btn g-btn--primary nr-claim', type: 'button' }, tr(T('Claim', 'Забрать')), ' ', reward);
      right.addEventListener('click', async () => {
        right.disabled = true;
        try { const r = await be.rpc('team_claim', { quest: q.id }); grant({ coins: r.coins, gems: r.gems }); sfx.power(); say(T(`+${r.coins} coins${r.gems ? `, +${r.gems} diamond` : ''} — team reward.`, `+${r.coins} монет${r.gems ? `, +${r.gems} алмаз` : ''} — награда команды.`), 'good'); ctx.repaint(); } catch (e) { right.disabled = false; say(errText(e), 'bad'); }
      });
    } else right = h('span', { class: 'nr-q-reward' }, reward);
    return h('li', { class: 'nr-quest' + (q.have >= q.need ? ' done' : '') + (q.claimed ? ' claimed' : '') },
      h('span', { class: 'nr-q-t' }, tr(q.title)), h('span', { class: 'nr-q-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(q.need), 'aria-valuenow': String(q.have) }, fill),
      h('span', { class: 'nr-q-n' }, `${fmtNum(q.have)} / ${fmtNum(q.need)}`), right);
  }));
  const leave = h('button', { class: 'g-btn g-btn--ghost', type: 'button' }, tr(T('Leave team', 'Покинуть команду')));
  leave.addEventListener('click', async () => {
    if (!window.confirm(tr(T(`Leave “${t.name}”?`, `Покинуть «${t.name}»?`)))) return;
    leave.disabled = true;
    try { await be.rpc('team_leave'); ctx.repaint(); } catch (e) { leave.disabled = false; say(errText(e), 'bad'); }
  });
  const copy = h('button', { class: 'g-btn', type: 'button' }, tr(T('Copy code', 'Копировать код')));
  copy.addEventListener('click', () => { try { window.navigator.clipboard.writeText(t.code).then(() => say(T('Code copied.', 'Код скопирован.'), 'good'), () => {}); } catch { /* no clipboard */ } });
  const baseBtn = baseHook ? h('button', { class: 'g-btn', type: 'button', onclick: () => { try { baseHook.open(t); } catch (e) { say(errText(e), 'bad'); } } }, tr(T('🏠 Team base', '🏠 База команды'))) : null;
  body.prepend(
    h('div', { class: 'nr-on-card nr-on-team' },
      h('h3', null, t.name),
      h('p', null, tr(T('Team code: ', 'Код команды: ')), h('b', { class: 'nr-on-roomcode' }, t.code), ' ', copy),
      h('p', { class: 'g-dim' }, tr(T(`Week ${info.week} · team points: ${fmtNum(info.points)}`, `Неделя ${info.week} · очки команды: ${fmtNum(info.points)}`))),
      members, h('div', { class: 'nr-on-row' }, baseBtn, leave)),
    h('div', { class: 'nr-on-card' }, h('h3', null, tr(T('Weekly team quests', 'Недельные задания команды'))),
      h('p', { class: 'g-dim' }, tr(T('Every member collects each reward once a week. Progress comes from co-op missions the server confirmed.', 'Каждый участник забирает награду раз в неделю. Прогресс — из командных миссий, подтверждённых сервером.'))), quests));
  await board(body, be, msg);
}

async function board(body, be, msg) {
  let rows = [];
  try { rows = await be.rpc('team_board'); } catch { rows = []; }
  const list = h('ol', { class: 'nr-on-board' }, (rows || []).map((r, i) => h('li', { class: r.mine ? 'me' : '' },
    h('span', { class: 'nr-on-rank' }, String(i + 1)), h('span', { class: 'nr-on-mn' }, r.name, h('small', null, ` · ${r.members}`)), h('b', null, fmtNum(r.points)))));
  body.insertBefore(h('div', { class: 'nr-on-card' }, h('h3', null, tr(T('Team leaderboard — this week', 'Рейтинг команд — эта неделя'))),
    rows && rows.length ? list : h('p', { class: 'g-dim' }, tr(T('No team points yet this week.', 'На этой неделе очков пока нет.')))), msg);
}
