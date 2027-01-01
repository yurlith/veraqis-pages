// VERAQIS Academy — lessons, tasks, points and the learner's profile (kept in this browser).
// A lesson page carries its data in <script type="application/json" id="lesson-data">; this module renders the
// tasks, mounts the interactive widget (assets/academy/w/<name>.js) and keeps score. Answers are checked against
// SHA-256 digests in the page, progress lives in localStorage ('veraqis.academy'). The optional cloud save
// (cloud.js) contacts the account service only after the learner signs in.

import { LADDER } from './ranks.js';
import { waiting } from './wait.js';
import { helper } from './help.js';
import { draw as drawPhoto, isPhoto } from './photo.js';
import { levelOf, levelHref, pathHref, progress as pathProgress } from './path.js';

const KEY = 'veraqis.academy';
const LANG = (document.documentElement.lang || 'en').slice(0, 2) === 'ru' ? 'ru' : 'en';
const T = (o) => (o && typeof o === 'object' ? (o[LANG] ?? o.en ?? '') : (o ?? ''));
const L = (en, ru) => (LANG === 'ru' ? ru : en);

export const RANKS = LADDER;

// ------------------------------------------------------------------ the store
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { v: 1, name: '', avatar: '🛰️', points: 0, done: {}, pts: {}, ans: {}, lessons: {}, badges: {}, metaAt: 0, since: Date.now(), streak: { day: '', n: 0 }, ...s };
  } catch { return { v: 1, name: '', avatar: '🛰️', points: 0, done: {}, pts: {}, ans: {}, lessons: {}, badges: {}, metaAt: 0, since: Date.now(), streak: { day: '', n: 0 } }; }
}
function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: progress lasts this visit */ } }
export const store = {
  get: load,
  set(fn) { const s = load(); fn(s); save(s); dispatchEvent(new CustomEvent('academy:change')); return s; },
  replace(s) { save(s); dispatchEvent(new CustomEvent('academy:change')); },      // the merged state from cloud.js
};

export function rankOf(points) {
  let r = RANKS[0], next = null;
  for (let i = 0; i < RANKS.length; i++) if (points >= RANKS[i][0]) { r = RANKS[i]; next = RANKS[i + 1] || null; }
  return { name: T(r[1]), at: r[0], next: next ? { name: T(next[1]), at: next[0] } : null };
}

export function award(id, pts) {
  let got = 0;
  store.set((s) => {
    if (s.done[id]) return;
    s.done[id] = Date.now(); s.pts[id] = pts; s.points += pts; got = pts;
    const day = new Date().toISOString().slice(0, 10);
    if (s.streak.day !== day) {
      const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
      s.streak = { day, n: s.streak.day === y ? s.streak.n + 1 : 1 };
    }
  });
  if (got) toast(L(`+${got} points`, `+${got} баллов`));
  return got;
}

// ------------------------------------------------------------------ small DOM helpers
export function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'text') e.textContent = v;
    else if (k === 'style') e.style.cssText = v;     // CSSOM, allowed by the page's style-src 'self' (a style attribute is not)
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
}
let toastEl = null;
export function toast(msg) {
  if (!toastEl) { toastEl = h('div', { class: 'ac-toast', role: 'status', 'aria-live': 'polite' }); document.body.append(toastEl); }
  toastEl.textContent = msg; toastEl.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.classList.remove('on'), 1800);
}

// ------------------------------------------------------------------ answers
export function norm(v, kind) {
  let s = String(v ?? '').normalize('NFC').trim().toLowerCase().replace(/[\s_]+/g, '');
  if (kind === 'hex') s = s.replace(/^0x/, '').replace(/^0+(?=.)/, '');
  if (kind === 'bin') s = s.replace(/^0b/, '').replace(/^0+(?=.)/, '');
  if (kind === 'num') { s = s.replace(',', '.'); const n = Number(s); if (Number.isFinite(n)) s = String(Math.round(n * 1000) / 1000); }
  return s;
}
async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// ------------------------------------------------------------------ a lesson page
function taskCard(task, lesson) {
  const id = `${lesson.course}/${lesson.slug}/${task.id}`;
  const solved = () => !!store.get().done[id];
  const box = h('div', { class: 'ac-task' + (solved() ? ' ok' : ''), id: `task-${task.id}` });
  const status = h('p', { class: 'ac-status', role: 'status' });
  const qh = h('h3'); qh.innerHTML = T(task.q);       // lesson text is our own, generated content
  const who = task.who ? h('span', { class: 'ac-asks' }, h('img', { class: 'ac-who', src: `/assets/academy/cast/${task.who}.webp`, alt: '', width: '32', height: '32' }), h('b', {}, task.whoName || '')) : null;
  if (who) box.append(who);
  box.append(h('div', { class: 'ac-task-head' }, h('span', { class: 'ac-pts' }, `${task.points}`), qh));
  if (task.level) box.append(h('span', { class: `ac-lvl l${task.level}` }, [L('Warm-up', 'Разминка'), L('Problem', 'Задача'), L('Code', 'Код')][task.level - 1] || ''));
  if (task.body) { const d = h('div', { class: 'ac-task-body' }); d.innerHTML = T(task.body); box.append(d); }
  let scene = null;                // the living picture under the question (live/task.js)
  if (!['code', 'bench', 'lab', 'net'].includes(task.type)) { const slot = h('div', { class: 'ac-live' }); box.append(slot); import('./live/task.js').then((m) => m.mountTask(slot, id, L, solved(), task)).then((x) => { scene = x; }).catch((e) => console.warn('academy scene', e)); }
  const help = helper({ task, id, L, T, h, digest: (v) => sha(`${task.id}:${v}`), store });
  const finish = (good, value) => {
    if (good) {
      scene?.solved(); help.solved();
      if (lesson.sequential) store.set((s) => { s.ans[id] = String(value); });   // a mission step: its answer is part of the key
      award(id, help.seen() ? Math.ceil(task.points / 3) : task.points);
      box.classList.add('ok');
      status.textContent = L('Correct.', 'Верно.') + (task.explain ? ' ' : '');
      if (task.explain) { const ex = h('span'); ex.innerHTML = T(task.explain); status.append(ex); }
      checkLesson(lesson);
    } else {
      box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake');
      status.textContent = L('Not yet.', 'Пока нет.'); help.wrong(value);
    }
  };
  if (task.type === 'code') {      // written and run in the page: Python or JavaScript, in a sandboxed worker (run/task.js)
    const slot = h('div', { class: 'ac-code' }); box.append(slot);
    import('./run/task.js').then((m) => m.mountCode(slot, { ...task, uid: id }, { L, T, h, lang: LANG, finish, solved })).catch((err) => {
      slot.textContent = L('The code editor could not load in your browser.', 'Редактор кода не загрузился в этом браузере.'); console.warn('academy code', err);
    });
  } else if (task.type === 'bench') {      // done with the hands on the electricity bench (bench/task.js)
    const slot = h('div'); box.append(slot);
    import('./bench/task.js').then((m) => m.mountBench(slot, task, { L, T, h, lang: LANG, finish, solved })).catch((err) => { slot.textContent = L('The bench could not load.', 'Не удалось загрузить стол с электрической цепью.'); console.warn('academy bench', err); });
  } else if (task.type === 'lab') {      // done with the hands in the circuit lab (/assets/circuit/task.js)
    const slot = h('div'); box.append(slot);
    import('/assets/circuit/task.js').then((m) => m.mountLab(slot, task, { L, T, lang: LANG, finish, solved })).catch((err) => { slot.textContent = L('The circuit lab could not load.', 'Не удалось загрузить лабораторию схем.'); console.warn('academy lab', err); });
  } else if (task.type === 'net') {      // done at a table with real machines (/assets/machine/task.js)
    const slot = h('div'); box.append(slot);
    import('/assets/machine/task.js').then((m) => m.mountNet(slot, task, { lang: LANG, finish, solved })).catch((err) => { slot.textContent = L('The machines could not load.', 'Не удалось загрузить компьютеры.'); console.warn('academy net', err); });
  } else if (task.type === 'choice') {
    const opts = h('div', { class: 'ac-choices', role: 'group' });
    task.options.forEach((o, i) => { const btn = h('button', { type: 'button', class: 'ac-choice', onclick: async () => finish((await sha(`${task.id}:${i}`)) === task.digest, i) }); btn.innerHTML = T(o); opts.append(btn); });
    box.append(opts);
  } else {
    const inp = h('input', { class: 'ac-input', type: 'text', inputmode: task.kind === 'num' ? 'decimal' : 'text', autocomplete: 'off', spellcheck: 'false', 'aria-label': L('Your answer', 'Твой ответ'), placeholder: T(task.placeholder) || L('answer', 'ответ') });
    const go = async () => { const v = norm(inp.value, task.kind); finish((await sha(`${task.id}:${v}`)) === task.digest, v); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    box.append(h('div', { class: 'ac-row' }, inp, h('button', { type: 'button', class: 'btn', onclick: go }, L('Check', 'Проверить'))));
  }
  box.append(status, help.el);
  if (solved()) status.textContent = L('Solved.', 'Решено.');
  return box;
}

function lessonState(lesson) {
  const s = store.get();
  const ids = [...lesson.tasks.map((t) => `${lesson.course}/${lesson.slug}/${t.id}`), ...(lesson.widget?.goal ? [`${lesson.course}/${lesson.slug}/widget`] : [])];
  return { total: ids.length, done: ids.filter((i) => s.done[i]).length };
}
// a mission's steps open one after another
function lockSteps(lesson) {
  if (!lesson.sequential) return;
  const s = store.get(); let open = true;
  for (const t of lesson.tasks) {
    const box = document.getElementById(`task-${t.id}`); if (!box) continue;
    box.classList.toggle('locked', !open); box.inert = !open; const n = lesson.tasks.indexOf(t); const step = box.closest('[data-step]'); step?.querySelector('.ac-locked')?.remove(); if (!open && step) box.before(h('p', { class: 'ac-locked' }, L('This step is still locked: ', 'Этот шаг пока закрыт: '), h('a', { href: `#task-${lesson.tasks[n - 1].id}` }, L(`solve step ${n} first`, `сначала реши шаг ${n}`)), '.'));
    open = open && !!s.done[`${lesson.course}/${lesson.slug}/${t.id}`];
  }
}
function checkLesson(lesson) {
  lockSteps(lesson);
  const st = lessonState(lesson);
  const bar = document.querySelector('.ac-lesson-progress');
  if (bar) { bar.style.setProperty('--p', `${(100 * st.done) / Math.max(1, st.total)}%`); bar.setAttribute('aria-valuenow', String(st.done)); bar.querySelector('span').textContent = `${st.done} / ${st.total}`; }
  if (st.done === st.total) {
    const lid = `${lesson.course}/${lesson.slug}`;
    const first = !store.get().lessons[lid];
    store.set((s) => { s.lessons[lid] = s.lessons[lid] || Date.now(); s.badges[lid] = lesson.badge || lesson.slug; });
    if (first) award(`${lid}/complete`, lesson.bonus || 50);
    if (first && lesson.sequential) dispatchEvent(new CustomEvent('academy:change'));
    const frag = document.querySelector('.ac-fragment');
    if (frag) frag.hidden = false;
  }
}

async function mountWidget(lesson) {
  const slot = document.getElementById('ac-widget');
  if (!slot || !lesson.widget) return;
  const w = waiting(slot, { what: L('Preparing the experiment', 'Готовлю опыт') });
  try {
    const mod = await import(`./w/${lesson.widget.name}.js`);
    mod.mount(slot, { ...lesson.widget.opts, ids: lesson.tasks.map((t) => `${lesson.course}/${lesson.slug}/${t.id}`), lang: LANG, T, L, h }, {
      solved: () => { award(`${lesson.course}/${lesson.slug}/widget`, lesson.widget.points || 20); slot.classList.add('ok'); checkLesson(lesson); },
      isSolved: () => !!store.get().done[`${lesson.course}/${lesson.slug}/widget`],
    });
    w.done();
  } catch (err) {
    slot.replaceChildren(); waiting(slot).fail(() => { slot.replaceChildren(); mountWidget(lesson); });
    console.warn('academy widget', err);
  }
}

function lessonPage() {
  const el = document.getElementById('lesson-data');
  if (!el) return false;
  const lesson = JSON.parse(el.textContent);
  const list = document.getElementById('ac-tasks');
  if (list) for (const t of lesson.tasks) list.append(taskCard(t, lesson));
  checkLesson(lesson);
  const root = lessonSteps(lesson) || chainSteps(); lockSteps(lesson); let ready = false;
  const widget = () => { if (!ready) { ready = true; mountWidget(lesson); } };       // built when its step opens, so that it can measure its place
  if (!root) { widget(); return true; }
  document.head.append(h('link', { rel: 'stylesheet', href: '/assets/steps.css' }));
  root.addEventListener('step', (e) => { if (e.detail === 'try' || e.detail === 'read' || e.detail === '*') widget(); if (e.detail === 'end' || e.detail === '*') result(lesson); });
  const on = document.querySelector('.ac-nav .btn.primary');
  import('../steps.js').then(async (m) => {
    try {
      const { guide } = await import('./guide.js');
      guide(root, lesson, { L, T, h, sha, norm });
    } catch (err) { console.warn('Lesson guide', err); }
    m.steps(root, { initial: 'start', after: on && { href: on.getAttribute('href'), title: on.textContent.replace(/\s*→\s*$/, '') } });
  }).catch(widget);
  return true;
}

/** Cuts a lesson into steps with a logical order: the start, one idea after another, the thing to try, each task, the result. */
function lessonSteps(lesson) {
  const bar = document.querySelector('.ac-lesson-progress'), wrap = bar?.parentElement, tasks = document.getElementById('ac-tasks'), slot = document.getElementById('ac-widget'); if (!wrap || !tasks || !slot) return null;
  const parts = [], open = (id, title) => { const e = h('div', { 'data-step': id, 'data-title': title }); parts.push(e); return e; }, title = (e) => e.textContent.replace(/\s+/g, ' ').trim();
  let now = open('start', L('Start', 'Начало')), n = 0;
  const learn = wrap.querySelector('.ac-learn');
  if (learn && slot.nextElementSibling === learn) slot.previousElementSibling.before(learn);
  if (learn && !learn.querySelector('h2')) learn.prepend(h('h2', {}, L('How to read the panel', 'Как читать панель')));
  for (const e of [...wrap.children]) {
    if (e === bar || (e.tagName === 'H2' && e.nextElementSibling === tasks)) { if (e !== bar) e.remove(); continue; }
    if (e.matches('.ac-learn')) {      // short neighbouring ideas share a step
      let box = null, size = 0;
      for (const c of [...e.children]) {
        if (c.tagName === 'H2') { let len = 0; for (let x = c.nextElementSibling; x && x.tagName !== 'H2'; x = x.nextElementSibling) len += x.textContent.length; if (!n || size + len > 620) { now = open(`idea-${++n}`, title(c)); box = null; size = 0; } size += len; }
        if (!box) { box = h('div', { class: 'ac-learn' }); now.append(box); } box.append(c);
      } continue;
    }
    if (e.tagName === 'H2' && e.nextElementSibling === slot) now = open('try', title(e));
    if (e.id === 'cryo-lab') now = open('cryo-lab', L('Circuit lab', 'Электролаборатория'));
    if (e === tasks) { [...tasks.children].forEach((card, i, all) => { const st = open(card.id, L(`task ${i + 1}`, `задание ${i + 1}`)); st.append(h('p', { class: 'ac-where' }, L(`Task ${i + 1} of ${all.length}`, `Задание ${i + 1} из ${all.length}`)), card); }); tasks.remove(); now = open('end', L('your result', 'итог')); now.append(h('div', { id: 'ac-result' })); continue; }
    now.append(e);
  }
  const head = document.querySelector('.page-head'), link = head?.querySelector('.kicker a'); if (head) head.dataset.only = 'start';
  const where = h('p', { class: 'ac-where', 'data-not': 'start' }, link ? h('a', { href: link.getAttribute('href') }, link.textContent) : null, link ? ' · ' : null, document.querySelector('h1')?.textContent || '');
  wrap.prepend(where); wrap.append(...parts); const root = wrap.closest('section'); root.classList.add('ac-steps'); return root;
}
/** The last step: how many tasks are solved, and a way back to the others. */
function result(lesson) {
  const box = document.getElementById('ac-result'); if (!box) return; const lv = levelOf(lesson.course, lesson.slug), was = lv && pathProgress()[lv - 1]; const s = store.get().done, open = lesson.tasks.map((t, i) => [t, i]).filter(([t]) => !s[`${lesson.course}/${lesson.slug}/${t.id}`]), n = lesson.tasks.length, tryIt = lesson.widget?.goal && !s[`${lesson.course}/${lesson.slug}/widget`];
  box.replaceChildren(h('h2', {}, open.length ? L(`Solved: ${n - open.length} of ${n}`, `Решено заданий: ${n - open.length} из ${n}`) : tryIt ? L('All tasks are solved', 'Все задания решены') : L('Everything is solved', 'Всё решено')), tryIt ? h('p', {}, L('One thing is left: ', 'Осталось одно задание: '), h('a', { class: 'btn ghost', href: '#try' }, L('Try it yourself', 'Попробуй сам')), L(' Then the lesson counts as complete.', ' Тогда урок засчитается целиком.')) : '', open.length ? h('p', {}, L('You can go on, or come back to these:', 'Можно идти дальше или сначала вернуться к этим заданиям:')) : h('p', {}, L('Well done. The next lesson is waiting.', 'Отлично. Можно переходить к следующему уроку.')), open.length ? h('div', { class: 'ac-row' }, open.map(([t, i]) => h('a', { class: 'btn ghost', href: `#task-${t.id}` }, L(`Task ${i + 1}`, `Задание ${i + 1}`)))) : '', lv ? h('p', { class: 'ac-level' }, h('a', { class: 'btn', href: was.open || was.stars ? levelHref(lv, LANG) : pathHref(LANG) }, L(`Level ${lv} of Neon Rift`, `Уровень ${lv} в игре Neon Rift`)), ' ', was.open || was.stars ? L('The lock on the portal asks about this lesson.', 'Замок на портале задаст вопрос по этому уроку.') : L(`It opens after level ${lv - 1}. Here is the whole path.`, `Он откроется после уровня ${lv - 1}. Здесь весь путь.`)) : '', h('p', { class: 'note' }, h('a', { href: `${location.pathname}?all` }, L('Show the whole lesson on one page', 'Показать весь урок одной страницей'))));
  dispatchEvent(new CustomEvent('academy:result', { detail: { box, passed: !open.length && !tryIt } }));   // the story over the path (story/scene.js) adds its answer here
  const extra = h('div', { id: 'ac-more' }); box.append(extra); import('./weak.js').then((m) => m.more(extra, lesson, { L, T, h, store })).catch((e) => console.warn('academy extra', e));
}

// ------------------------------------------------------------------ the course page and catalogue
function coursePages() {
  for (const card of document.querySelectorAll('[data-lesson]')) {
    const lid = card.getAttribute('data-lesson');
    const n = Number(card.getAttribute('data-tasks') || 0);
    const s = store.get();
    const done = Object.keys(s.done).filter((k) => k.startsWith(lid + '/') && !k.endsWith('/complete')).length;
    const tag = card.querySelector('.ac-done');
    if (s.lessons[lid]) { card.classList.add('ok'); if (tag) tag.textContent = L('Completed', 'Пройдено'); }
    else if (done && tag) tag.textContent = L(`${done} of ${n} solved`, `Решено ${done} из ${n}`);
  }
  const parts = [...document.querySelectorAll('.ac-part')];      // a long course folds up: the part with the next lesson is open
  if (parts.length && !parts[0].dataset.set) { parts.forEach((p) => { p.dataset.set = '1'; }); const here = parts.find((p) => p.querySelector('[data-lesson]:not(.ok)')) || parts[0]; for (const p of parts) p.open = p === here; }
  for (const c of document.querySelectorAll('[data-course]')) {
    const cid = c.getAttribute('data-course'); const n = Number(c.getAttribute('data-lessons') || 0);
    const s = store.get(); const done = Object.keys(s.lessons).filter((k) => k.startsWith(cid + '/')).length;
    const bar = c.querySelector('.ac-course-progress');
    if (bar) { bar.style.setProperty('--p', `${(100 * done) / Math.max(1, n)}%`); bar.querySelector('span').textContent = L(`${done} of ${n} lessons`, `${done} из ${n} уроков`); }
  }
  // the story's ending unlocks once every lesson of the course is done
  for (const e of document.querySelectorAll('[data-ending]')) {
    const cid = e.getAttribute('data-ending'); const n = Number(e.getAttribute('data-lessons') || 0);
    const done = Object.keys(store.get().lessons).filter((k) => k.startsWith(cid + '/')).length;
    e.hidden = done < n;
  }
}

// ------------------------------------------------------------------ the header chip and the profile
function chip() {
  const slot = document.querySelector('.ac-me');
  if (!slot) return;
  let cloud = null;
  const draw = () => {
    const s = store.get(); const r = rankOf(s.points), here = location.pathname, u = cloud && cloud.user();
    slot.replaceChildren(h('a', { href: (LANG === 'ru' ? '/academy/ru/profile/' : '/academy/profile/') + '?back=' + encodeURIComponent(here), class: 'ac-chip' },
      h('span', { class: 'ac-ava', 'aria-hidden': 'true' }, s.avatar), h('span', {}, s.name || L('Your profile', 'Твой профиль')),
      h('span', { class: 'ac-chip-pts' }, `${s.points} · ${r.name}`)));
    if (isPhoto(s.photo)) drawPhoto(s.photo, 56, 'ac-photo mini').then((c) => { if (c) slot.querySelector('.ac-ava')?.replaceChildren(c); });
  };
  draw(); addEventListener('academy:change', draw);
  addEventListener('academy:cloud', (e) => { cloud = e.detail; cloud.onStatus(draw); });
  // “Sign in” in the header opens the small window right here, so that nobody leaves the lesson
  document.querySelector('.vh .vlogin')?.addEventListener('click', (e) => { if (cloud && !cloud.user() && !/\/profile\/$/.test(location.pathname)) { e.preventDefault(); e.stopImmediatePropagation(); cloud.openLogin(); } }, true);
}

const AVATARS = ['🛰️', '🦊', '🪨', '🔮', '🧭', '🧪', '🛡️', '🗝️', '🐙', '🦉', '⚡', '❄️'];
function profilePage() {
  const root = document.getElementById('ac-profile'); if (!root) return;
  root.after(h('div', { id: 'ac-cloud', class: 'card ac-cloud', hidden: true }));
  import('./profile.js').then((m) => m.mountProfile(root, { store, L, T, h, toast, AVATARS, KEY })).catch((e) => { root.textContent = L('The profile could not load.', 'Профиль не загрузился.'); console.warn('academy profile', e); });
}

function boot() {
  chip();
  if (!lessonPage() && document.querySelector('#basics .work')) {
    import('./guide.js').then(m => m.labGuide({ L, h })).catch(console.warn);
  }
  coursePages();
  profilePage();
  addEventListener('academy:change', coursePages);
  import('./cloud.js').then((m) => { const p = m.start({ store, L, h, toast }); dispatchEvent(new CustomEvent('academy:cloud', { detail: m })); return p; }).catch(() => { /* the cloud is optional */ });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

// Keep the original media, exercises and public read controls alive between steps.
function chainSteps() {
  const wrap = document.querySelector('.bc-content'), warm = wrap?.querySelector('#warmup');
  if (!warm) return null;
  const root = h('div', { class: 'ac-steps' });
  wrap.before(root); root.append(wrap);
  const head = document.querySelector('.page-head');
  head.dataset.only = 'start';
  const course = head.querySelector('.kicker a');
  wrap.prepend(h('p', { class: 'ac-where', 'data-not': 'start' },
    course.cloneNode(true), ' · ', head.querySelector('h1').textContent));
  const step = (id, title, ...nodes) => {
    const box = h('div', { 'data-step': id, 'data-title': title });
    wrap.append(box); box.append(...nodes.filter(Boolean)); return box;
  };
  const film = wrap.querySelector('#film'), experiment = wrap.querySelector('#experiment');
  const code = wrap.querySelector(':scope > details');
  const read = wrap.querySelector('#bc-read')?.closest('section');
  const drill = wrap.querySelector('#incident');
  step('start', L('Start', 'Начало'), warm, head.querySelector('.bc-links'), head.querySelector('.bc-poster'));
  step('film', L('Video', 'Видео'), film, h('p', {class: 'ac-film-fallback'}, L('Video unavailable. Continue to the simulation.', 'Видео не загрузилось. Можно сразу перейти к тренажёру.')));
  step('simulator', L('Simulation', 'Тренажёр'), wrap.querySelector('#simulator'));
  step('try', L('Experiment', 'Опыт'), code, code?.nextElementSibling, experiment);
  if (read) step('read', L('Public network · optional', 'Публичная сеть · по желанию'), read);
  if (drill) step('incident', L('Defence · optional', 'Защита · по желанию'), drill).dataset.stepAlias = 'practice';
  step('end', L('Your result', 'Итог'), h('div', { id: 'ac-result' }), wrap.querySelector('.bc-bottom'));
  root.addEventListener('step', ({detail}) => {
    if (detail === '*') return;
    if (detail !== 'film') film.dispatchEvent(new Event('pause-film'));
    if (detail !== 'simulator') wrap.querySelector('.story')?.dispatchEvent(new Event('pause-story'));
  });
  return root;
}
