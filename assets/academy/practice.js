// /academy/practice/: the five tasks of the day, endless practice by topic, and the learner's own records. One task is on the page at a time.
import { store, award, h, toast } from './academy.js';
import { KINDS, DAY, ofDay, make } from './practice-tasks.js';
import { LADDER, placeOf, weeks, AWARDS } from './ranks.js';
import { css, bulb } from './live/kit.js';
import { card as plain } from './practice-card.js';
import { kindsOf } from './weak.js';
const ru = document.documentElement.lang === 'ru', L = (e, r) => (ru ? r : e), T = (o) => o[ru ? 'ru' : 'en'], pre = ru ? '/academy/ru/' : '/academy/', root = document.getElementById('ac-practice'), today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const tabs = { day: L('Task of the day', 'Задание дня'), train: L('Practice', 'Тренировка'), best: L('Records', 'Рекорды') }; let tab = 'day', topic = '', run = 0, round = [];
const bar = h('div', { class: 'pf-tabs', role: 'tablist' }, Object.entries(tabs).map(([k, t]) => h('button', { type: 'button', role: 'tab', 'data-tab': k, onclick: () => go(k) }, t))), box = h('div', { class: 'pf-box' });
const lamps = (list, now) => h('div', { class: 'pr-lamps', 'aria-hidden': 'true' }, list.map((on, i) => { const b = bulb(); b.set(on === true); return h('span', { class: `${i === now ? 'now' : ''}${on === false ? ' miss' : ''}` }, b.el); }));

const card = (t, o) => plain(t, { L, h, ...o });
const top = () => { const y = root.getBoundingClientRect().top; if (y < 0) scrollTo({ top: scrollY + y - 90, behavior: 'instant' }); };

function day() {
  const d = today(), list = ofDay(d), s = store.get(), ok = list.map((_, i) => !!s.done[`daily/${d}/${i + 1}`]), at = ok.indexOf(false), date = new Date(`${d}T12:00`).toLocaleDateString(ru ? 'ru' : 'en-GB', { day: 'numeric', month: 'long' });
  const headline = h('div', { class: 'pr-head' }, h('p', {}, h('b', {}, date), ' · ', L('five tasks, the same for everybody', 'пять заданий, сегодня у всех одинаковые')), lamps(ok, at));
  if (at < 0) { const sum = DAY.reduce((a, x) => a + x[1], 0); box.replaceChildren(headline, h('div', { class: 'card pr-done' }, h('img', { src: '/assets/academy/zero/crypto/s-box-open.webp', alt: '' }), h('h2', {}, L('All five are done!', 'Все пять заданий решены!')), h('p', {}, L(`${sum} points today. Days in a row: ${s.streak.n}. New tasks come tomorrow.`, `Сегодня ты получил ${sum} баллов. Дней подряд: ${s.streak.n}. Новые задания появятся завтра.`)), h('div', { class: 'ac-row' }, h('button', { type: 'button', class: 'btn primary', onclick: () => go('train') }, L('Practise more', 'Потренироваться ещё')), h('a', { class: 'btn ghost', href: `${pre}profile/#awards` }, L('My awards', 'Мои награды'))))); return; }
  const q = list[at], t = make(L, q.topic, q.lvl, q.seed); box.replaceChildren(headline, card(t, { head: h('span', { class: 'ac-pts' }, String(q.points)), won: () => { award(`daily/${d}/${at + 1}`, q.points); headline.replaceChildren(headline.firstChild, lamps(ok.map((x, i) => x || i === at), at)); }, next: () => { day(); top(); }, nextText: at === 4 ? L('To the result →', 'К результату →') : undefined }));
}

const level = (k) => store.get().prac?.lvl?.[k] || 1, keep = (f) => store.set((s) => { s.prac = { n: 0, best: 0, lvl: {}, ...(s.prac || {}) }; f(s.prac); });
function train() {
  if (!topic) { const weak = kindsOf(store.get()).slice(0, 3); box.replaceChildren(h('p', { class: 'pf-sum' }, weak.length ? L('Marked: what did not work out at once in the lessons', 'Отмечены темы, которые в уроках получились не сразу') : L('What shall we practise?', 'Что будем тренировать?')), h('div', { class: 'pr-topics' }, [...weak, ...Object.keys(KINDS).filter((k) => !weak.includes(k))].map((k) => [k, KINDS[k]]).map(([k, x]) => h('button', { type: 'button', class: weak.includes(k) ? 'weak' : '', onclick: () => { topic = k; round = []; run = 0; train(); top(); } }, h('span', { class: 'pic' }, h('img', { src: `${x.pic}.webp`, alt: '', loading: 'lazy' })), h('b', {}, T(x.name)), h('small', { 'aria-label': L(`level ${level(k)} of 3`, `уровень ${level(k)} из 3`) }, '●'.repeat(level(k)), h('i', {}, '●'.repeat(3 - level(k)))))))); return; }
  const lvl = level(topic), t = make(L, topic, lvl, `${Date.now()}${Math.random()}`), d = today(), shown = () => [...round, ...Array(10 - round.length).fill(null)];
  const head = h('div', { class: 'pr-head' }, h('div', { class: 'pr-line' }, h('button', { type: 'button', class: 'btn ghost', onclick: () => { topic = ''; train(); top(); } }, L('← All topics', '← Все темы')), h('b', {}, T(KINDS[topic].name)), h('span', {}, L('level ', 'уровень '), [1, 2, 3].map((n) => h('button', { type: 'button', class: n === lvl ? 'on' : '', 'aria-pressed': String(n === lvl), onclick: () => { keep((p) => { p.lvl = { ...p.lvl, [topic]: n }; }); run = 0; train(); } }, n)))), lamps(shown(), round.length));
  const redraw = () => head.lastChild.replaceWith(lamps(shown(), round.length));
  const el = card(t, { head: h('span', { class: `ac-lvl l${lvl}` }, [L('Warm-up', 'Разминка'), L('Harder', 'Сложнее'), L('Riddle', 'Загадка')][lvl - 1]),
    won: (clean) => { run = clean ? run + 1 : 0; round.push(true); keep((p) => { p.n++; p.best = Math.max(p.best, run); if (run && run % 5 === 0 && lvl < 3) { p.lvl = { ...p.lvl, [topic]: lvl + 1 }; toast(L('Next level!', 'Следующий уровень!')); } }); redraw(); if (round.length === 10) { const n = [1, 2, 3, 4].find((i) => !store.get().done[`practice/${d}/${i}`]); if (n) award(`practice/${d}/${n}`, 15); } },
    onwrong: (shownIt) => { run = 0; if (shownIt) { round.push(false); redraw(); } },
    next: () => { if (round.length >= 10) { const ok = round.filter(Boolean).length; round = []; box.replaceChildren(h('div', { class: 'card pr-done' }, h('img', { src: `${KINDS[topic].pic}.webp`, alt: '' }), h('h2', {}, L(`${ok} of 10`, `${ok} из 10`)), h('p', {}, ok === 10 ? L('Everything solved without help.', 'Все задания решены без подсказок.') : L('Look at the solutions you opened and try once more: the numbers will be different.', 'Вспомни решения, которые ты открывал, и пройди тренировку ещё раз. Числа будут другими.')), h('div', { class: 'ac-row' }, h('button', { type: 'button', class: 'btn primary', onclick: train }, L('Another ten', 'Ещё десять')), h('button', { type: 'button', class: 'btn ghost', onclick: () => { topic = ''; train(); } }, L('Another topic', 'Другая тема'))))); } else train(); top(); } });
  box.replaceChildren(head, el);
}

async function best() {
  const s = store.get(), w = weeks(s, 26), i = placeOf(s.points), d = Object.keys(s.done), daysDone = d.filter((k) => /^daily\/.*\/5$/.test(k)).length, facts = [[s.points, L('points in all', 'баллов всего')], [w.at(-1), L('points this week', 'баллов за эту неделю')], [Math.max(...w), L('best week', 'лучшая неделя')], [s.streak.n || 0, L('days in a row', 'дней подряд')], [s.prac?.best || 0, L('right answers in a row', 'верных ответов подряд')], [daysDone, L('days with all five tasks', 'дней, когда решены все пять')], [`${AWARDS.filter((a) => a.have(s) >= a.need).length} / ${AWARDS.length}`, L('awards', 'наград')], [`${i + 1} / ${LADDER.length}`, L('rank', 'звание')]];
  const online = h('div', { id: 'pr-rating' }); box.replaceChildren(h('div', { class: 'pr-facts' }, facts.map(([n, t]) => h('span', {}, h('b', {}, String(n)), t))), online); const m = await import('./rating.js').catch(() => null); if (m && online.isConnected) m.mount(online, { L, h, toast, store });
}
function go(k) { tab = k in tabs ? k : 'day'; if (location.hash.slice(1) !== tab) history.replaceState(null, '', `#${tab}`); for (const b of bar.children) b.setAttribute('aria-selected', String(b.dataset.tab === tab)); ({ day, train, best })[tab](); }
await css(); document.head.append(h('link', { rel: 'stylesheet', href: '/assets/academy/profile.css' })); root.replaceChildren(bar, box); const from = location.hash.slice(1); go(from === 'rating' ? 'best' : from in tabs ? from : 'day'); addEventListener('hashchange', () => go(location.hash.slice(1) === 'rating' ? 'best' : location.hash.slice(1)));
