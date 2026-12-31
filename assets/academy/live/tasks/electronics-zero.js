// Under every question of "Electronics from zero" lies a circuit set up for this very question. What stands on the table is written in the page (task.b).
import { table } from '/assets/circuit/lesson.js';
const all = () => { try { const d = JSON.parse(document.getElementById('lesson-data').textContent); return Object.fromEntries(d.tasks.map((t) => [`${d.slug}/${t.id}`, t])); } catch { return {}; } };
const lang = document.documentElement.lang === 'ru' ? 'ru' : 'en';
export const tasks = Object.fromEntries(Object.entries(all()).filter(([, t]) => t.b && t.type !== 'lab').map(([k, t]) => [k, () => { const x = table(t.b, { lang }); return { el: x.root, done: async () => x.show() }; }]));
