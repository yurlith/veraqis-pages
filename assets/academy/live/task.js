// A small living picture under every question. It shows what the question is about, never the answer; the answer plays out once the
// task is solved. The pictures of a course stand in tasks/<course>.js:
//   export const tasks = { 'lesson/t1': (L, K) => ({ el, loop?, done? }) }      loop(alive) runs again and again while the picture can be seen
//   export const code  = { 'lesson/t6': (L, K) => ({ in, out, before, after }) }   scenes under a Run button (see code.js)
import * as K from './kit.js';
const COURSES = {}; const course = (c) => (COURSES[c] ||= import(`./tasks/${c}.js`).catch((e) => { console.warn('academy scenes', c, e); return {}; }));
export async function sceneOf(uid, kind = 'tasks') { const [c, ...rest] = uid.split('/'); return (await course(c))[kind]?.[rest.join('/')] || null; }

/** Puts the scene of a task into slot. Returns { solved() } or null. */
export async function mountTask(slot, uid, L, solved, task) {
  const make = task?.b?.term ? (await import('./screen.js')).screen(task.b) : await sceneOf(uid); if (!make) return null; await K.css();
  const s = make(L, K), el = K.h('div', { class: 'lv lv-task', 'data-uid': uid }, K.h('div', { class: 'lv-body wide' }, s.el)); let turn = 0, seen = false, won = false;
  slot.replaceChildren(el);
  async function run() { const me = ++turn, alive = () => me === turn && el.isConnected; try { if (won) await s.done?.(alive); else if (s.loop) { if (K.calm()) await s.loop(() => false); else while (alive()) { await s.loop(alive); if (alive()) await K.wait(700); } } } catch (e) { console.warn('academy scene', uid, e); } }
  new IntersectionObserver((e) => { const now = e.at(-1).isIntersecting; if (now === seen) return; seen = now; if (now) run(); else turn++; }, { threshold: 0.15 }).observe(el);
  if (solved) { won = true; el.classList.add('ok'); }
  return { solved() { if (won) return; won = true; el.classList.add('ok'); run(); } };
}
