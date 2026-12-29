// Under every question of "Electricity from zero" lies the same bench, set up for this very question. What stands on it is written in the page (task.b).
import { Bench, css } from '../../bench/bench.js';
import { h } from '../tools.js';
const all = () => { try { const d = JSON.parse(document.getElementById('lesson-data').textContent); return Object.fromEntries(d.tasks.map((t) => [`${d.slug}/${t.id}`, t])); } catch { return {}; } };
const T = all(), lang = document.documentElement.lang === 'ru' ? 'ru' : 'en';
export const tasks = Object.fromEntries(Object.entries(T).filter(([, t]) => t.b && t.type !== 'bench').map(([k, t]) => [k, (L) => { css(); if (t.b.scene) { const box = h('div', { class: 'lv-tool' }); import('../../bench/charge.js').then((m) => m.scenes[t.b.scene]({ stage: box, note() {}, win() {} }, { h, L, K: { btn: (x, f) => h('button', { type: 'button', class: 'lv-btn', onclick: f }, x) } })); return { el: box }; } const b = new Bench(t.b, { h, L, lang }); return { el: b.root, done: async () => { if (t.b.after) { b.shown = t.b.after.split(',').map((s) => s.trim().split(' ')); for (const p of b.cir.parts) p.hide = false; b.draw(); b.paint(); } } }; }]));
