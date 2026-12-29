// The course page of “Blockchain from zero” one part at a time: lessons, route, project, training. It used to be one strip of almost ten thousand pixels.
const ru = document.documentElement.lang === 'ru', T = (r, e) => (ru ? r : e), wrap = document.querySelector('.bc-content'), $ = (q) => wrap?.querySelector(q);
if (wrap && $('#lessons') && $('#road')) {
  const list = $('#lessons'), about = list.previousElementSibling, more = [...wrap.children].at(-1), step = (id, title, ...nodes) => { const d = document.createElement('div'); d.dataset.step = id; d.dataset.title = title; wrap.append(d); d.append(...nodes.filter(Boolean)); };
  step('all', T('Уроки', 'Lessons'), about, list, more); step('route', T('Мой маршрут', 'My route'), $('#road')); step('project', T('Мой проект', 'My project'), $('#studio')); step('training', T('Тренировки', 'Training'), $('#incident'));
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/assets/steps.css'; document.head.append(l);
  import('../../steps.js').then((m) => m.steps(wrap, { initial: 'all' }));
}
