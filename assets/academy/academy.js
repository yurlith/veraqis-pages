// VERAQIS Academy — lessons, tasks, points and the learner's profile (kept in this browser).
// A lesson page carries its data in <script type="application/json" id="lesson-data">; this module renders the
// tasks, mounts the interactive widget (assets/academy/w/<name>.js) and keeps score. Answers are checked against
// SHA-256 digests in the page, progress lives in localStorage ('veraqis.academy'). The optional cloud save
// (cloud.js) contacts the account service only after the learner signs in.

import { levelOf, levelHref, pathHref, progress as pathProgress } from './path.js';

const KEY = 'veraqis.academy';
const LANG = (document.documentElement.lang || 'en').slice(0, 2) === 'ru' ? 'ru' : 'en';
const T = (o) => (o && typeof o === 'object' ? (o[LANG] ?? o.en ?? '') : (o ?? ''));
const L = (en, ru) => (LANG === 'ru' ? ru : en);

export const RANKS = [
  [0, { en: 'Intern', ru: 'Стажёр' }],
  [150, { en: 'Technician', ru: 'Техник' }],
  [400, { en: 'Recovery engineer', ru: 'Инженер восстановления' }],
  [800, { en: 'Specialist', ru: 'Специалист' }],
  [1400, { en: 'Chief recovery officer', ru: 'Главный по восстановлению' }],
];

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

function award(id, pts) {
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
  if (task.type !== 'code') { const slot = h('div', { class: 'ac-live' }); box.append(slot); import('./live/task.js').then((m) => m.mountTask(slot, id, L, solved())).then((x) => { scene = x; }).catch((e) => console.warn('academy scene', e)); }
  let example = null;
  const finish = (good, value) => {
    if (good) {
      scene?.solved();
      if (lesson.sequential) store.set((s) => { s.ans[id] = String(value); });   // a mission step: its answer is part of the key
      award(id, task.points);
      box.classList.add('ok');
      status.textContent = L('Correct.', 'Верно.') + (task.explain ? ' ' : '');
      if (task.explain) { const ex = h('span'); ex.innerHTML = T(task.explain); status.append(ex); }
      checkLesson(lesson);
    } else {
      box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake');
      if (example && !example.open) { example.open = true; status.textContent = L('Not yet. Look at the solved example below, then try again.', 'Пока нет. Посмотри решённый пример ниже и попробуй ещё раз.'); }
      else status.textContent = L('Not yet — try again.', 'Пока нет — попробуй ещё.');
    }
  };
  if (task.type === 'code') {      // written and run in the page: Python or JavaScript, in a sandboxed worker (run/task.js)
    const slot = h('div', { class: 'ac-code' }); box.append(slot);
    import('./run/task.js').then((m) => m.mountCode(slot, { ...task, uid: id }, { L, T, h, lang: LANG, finish, solved })).catch((err) => {
      slot.textContent = L('The code editor could not load in your browser.', 'Редактор кода не загрузился в этом браузере.'); console.warn('academy code', err);
    });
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
  if (task.example) {              // a similar task solved step by step; opens by itself after a wrong answer
    example = h('details', { class: 'ac-hint ac-example' }, h('summary', {}, L('A similar one, solved step by step', 'Похожий пример с решением')));
    const d = h('div'); d.innerHTML = T(task.example); example.append(d); box.append(example);
  }
  if (task.hint) {
    const hint = h('details', { class: 'ac-hint' }, h('summary', {}, L('Hint', 'Подсказка')));
    const p = h('p'); p.innerHTML = T(task.hint); hint.append(p);
    box.append(hint);
  }
  box.append(status);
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
  try {
    const mod = await import(`./w/${lesson.widget.name}.js`);
    mod.mount(slot, { ...lesson.widget.opts, ids: lesson.tasks.map((t) => `${lesson.course}/${lesson.slug}/${t.id}`), lang: LANG, T, L, h }, {
      solved: () => { award(`${lesson.course}/${lesson.slug}/widget`, lesson.widget.points || 20); slot.classList.add('ok'); checkLesson(lesson); },
      isSolved: () => !!store.get().done[`${lesson.course}/${lesson.slug}/widget`],
    });
  } catch (err) {
    slot.textContent = L('This interactive part could not load in your browser.', 'Интерактивная часть не загрузилась в этом браузере.');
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
  const root = lessonSteps(lesson); lockSteps(lesson); let ready = false;
  const widget = () => { if (!ready) { ready = true; mountWidget(lesson); } };       // built when its step opens, so that it can measure its place
  if (!root) { widget(); return true; }
  document.head.append(h('link', { rel: 'stylesheet', href: '/assets/steps.css' }));
  root.addEventListener('step', (e) => { if (e.detail === 'try' || e.detail === '*') widget(); if (e.detail === 'end') result(lesson); });
  const on = document.querySelector('.ac-nav .btn.primary');
  import('../steps.js').then((m) => m.steps(root, { after: on && { href: on.getAttribute('href'), title: on.textContent.replace(/\s*→\s*$/, '') } })).catch(widget);
  return true;
}

/** Cuts a lesson into steps with a logical order: the start, one idea after another, the thing to try, each task, the result. */
function lessonSteps(lesson) {
  const bar = document.querySelector('.ac-lesson-progress'), wrap = bar?.parentElement, tasks = document.getElementById('ac-tasks'), slot = document.getElementById('ac-widget'); if (!wrap || !tasks || !slot) return null;
  const parts = [], open = (id, title) => { const e = h('div', { 'data-step': id, 'data-title': title }); parts.push(e); return e; }, title = (e) => e.textContent.replace(/\s+/g, ' ').trim();
  let now = open('start', L('Start', 'Начало')), n = 0;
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
  box.replaceChildren(h('h2', {}, open.length ? L(`Solved: ${n - open.length} of ${n}`, `Решено: ${n - open.length} из ${n}`) : tryIt ? L('All tasks are solved', 'Все задания решены') : L('Everything is solved', 'Всё решено')), tryIt ? h('p', {}, L('One thing is left: ', 'Осталось одно: '), h('a', { class: 'btn ghost', href: '#try' }, L('Try it yourself', 'Попробуй сам')), L(' Then the lesson counts as complete.', ' Тогда урок засчитается целиком.')) : '', open.length ? h('p', {}, L('You can go on, or come back to these:', 'Можно идти дальше или вернуться к этим:')) : h('p', {}, L('Well done. The next lesson is waiting.', 'Отлично. Следующий урок ждёт.')), open.length ? h('div', { class: 'ac-row' }, open.map(([t, i]) => h('a', { class: 'btn ghost', href: `#task-${t.id}` }, L(`Task ${i + 1}`, `Задание ${i + 1}`)))) : '', lv ? h('p', { class: 'ac-level' }, h('a', { class: 'btn', href: was.open || was.stars ? levelHref(lv, LANG) : pathHref(LANG) }, L(`Level ${lv} of Neon Rift`, `Уровень ${lv} в игре Neon Rift`)), ' ', was.open || was.stars ? L('The lock on the portal asks about this lesson.', 'Замок на портале спросит об этом уроке.') : L(`It opens after level ${lv - 1}. Here is the whole path.`, `Он откроется после уровня ${lv - 1}. Здесь весь путь.`)) : '', h('p', { class: 'note' }, h('a', { href: `${location.pathname}?all` }, L('Show the whole lesson on one page', 'Показать весь урок одной страницей'))));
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
  };
  draw(); addEventListener('academy:change', draw);
  addEventListener('academy:cloud', (e) => { cloud = e.detail; cloud.onStatus(draw); });
  // “Sign in” in the header opens the small window right here, so that nobody leaves the lesson
  document.querySelector('.vh .vlogin')?.addEventListener('click', (e) => { if (cloud && !cloud.user() && !/\/profile\/$/.test(location.pathname)) { e.preventDefault(); e.stopImmediatePropagation(); cloud.openLogin(); } }, true);
}

const AVATARS = ['🛰️', '🦊', '🪨', '🔮', '🧭', '🧪', '🛡️', '🗝️', '🐙', '🦉', '⚡', '❄️'];
function profilePage() {
  const root = document.getElementById('ac-profile');
  if (!root) return;
  const draw = () => {
    const s = store.get(); const r = rankOf(s.points);
    const nameIn = h('input', { class: 'ac-input', maxlength: '24', value: s.name, placeholder: L('Nickname', 'Ник'), 'aria-label': L('Nickname', 'Ник') });
    nameIn.addEventListener('change', () => store.set((x) => { x.name = nameIn.value.replace(/[<>]/g, '').slice(0, 24).trim(); x.metaAt = Date.now(); }));
    const avas = h('div', { class: 'ac-avas', role: 'group', 'aria-label': L('Avatar', 'Аватар') },
      AVATARS.map((a) => h('button', { type: 'button', class: 'ac-ava-btn' + (a === s.avatar ? ' on' : ''), 'aria-pressed': String(a === s.avatar), onclick: () => store.set((x) => { x.avatar = a; x.metaAt = Date.now(); }) }, a)));
    const toNext = r.next ? Math.round((100 * (s.points - r.at)) / (r.next.at - r.at)) : 100;
    const badges = Object.keys(s.badges);
    root.replaceChildren(
      h('div', { class: 'grid g2' },
        h('div', { class: 'card' }, h('h2', {}, L('You', 'Ты')), h('p', { class: 'ac-big' }, s.avatar, ' ', s.name || L('Anonymous rescuer', 'Безымянный спасатель')),
          nameIn, avas),
        h('div', { class: 'card' }, h('h2', {}, L('Progress', 'Прогресс')),
          h('p', { class: 'ac-big' }, `${s.points} `, h('small', {}, L('points', 'баллов'))),
          h('p', {}, L('Rank: ', 'Звание: '), h('strong', {}, r.name)),
          h('div', { class: 'ac-bar', style: `--p:${toNext}%`, role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(toNext) }, h('span', {}, r.next ? L(`${r.next.at - s.points} to ${r.next.name}`, `${r.next.at - s.points} до звания «${r.next.name}»`) : L('Top rank', 'Высшее звание'))),
          h('p', {}, L('Lessons completed: ', 'Пройдено уроков: '), String(Object.keys(s.lessons).length), ' · ', L('Days in a row: ', 'Дней подряд: '), String(s.streak.n || 0)))),
      h('h2', {}, L('Badges', 'Значки')),
      badges.length ? h('ul', { class: 'ac-badges' }, badges.map((b) => h('li', {}, '🏅 ', s.badges[b]))) : h('p', { class: 'note' }, L('Finish a lesson to earn its badge.', 'Пройди урок, чтобы получить его значок.')),
      h('h2', {}, L('Your data', 'Твои данные')),
      h('p', { class: 'note' }, L('Progress is kept in this browser. Sign in below to keep it in the cloud too, or export it to move it by hand.', 'Прогресс хранится в этом браузере. Войди ниже, чтобы он сохранялся и в облаке, или экспортируй его, чтобы перенести вручную.')),
      h('div', { class: 'ac-row' },
        h('button', { type: 'button', class: 'btn', onclick: () => {
          const blob = JSON.stringify(store.get());
          navigator.clipboard?.writeText(blob).then(() => toast(L('Copied to the clipboard', 'Скопировано в буфер обмена')), () => prompt(L('Copy your progress:', 'Скопируй прогресс:'), blob));
        } }, L('Export progress', 'Экспорт прогресса')),
        h('button', { type: 'button', class: 'btn ghost', onclick: () => {
          const t = prompt(L('Paste exported progress:', 'Вставь экспортированный прогресс:'));
          if (!t) return;
          try { const o = JSON.parse(t); if (typeof o !== 'object' || typeof o.points !== 'number') throw 0; save({ ...load(), ...o }); dispatchEvent(new CustomEvent('academy:change')); toast(L('Imported', 'Импортировано')); } catch { toast(L('That is not exported progress', 'Это не экспорт прогресса')); }
        } }, L('Import', 'Импорт')),
        h('button', { type: 'button', class: 'btn ghost', onclick: () => { if (confirm(L('Erase all progress in this browser?', 'Стереть весь прогресс в этом браузере?'))) { localStorage.removeItem(KEY); dispatchEvent(new CustomEvent('academy:reset')); dispatchEvent(new CustomEvent('academy:change')); } } }, L('Reset', 'Сбросить'))),
    );
  };
  draw(); addEventListener('academy:change', draw);
  root.after(h('div', { id: 'ac-cloud', class: 'card ac-cloud', hidden: true }));
}

function boot() {
  chip();
  lessonPage();
  coursePages();
  profilePage();
  addEventListener('academy:change', coursePages);
  import('./cloud.js').then((m) => { const p = m.start({ store, L, h, toast }); dispatchEvent(new CustomEvent('academy:cloud', { detail: m })); return p; }).catch(() => { /* the cloud is optional */ });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
