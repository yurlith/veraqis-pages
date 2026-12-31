// The experiment of every lesson of "Electronics from zero". The steps are written in the page (widget.opts.steps); the table is always the circuit lab.
// A step: { say, done, lab (see assets/circuit/lesson.js), goals | ask | num }
import { stepper, kit } from './k0-kit.js';
import { table } from '/assets/circuit/lesson.js';
import { right } from '/assets/circuit/drills.js';
export async function mount(el, o, api) {
  const { h, L, T, lang } = o, K = kit(o);
  stepper(el, o, api, {
    title: T(o.title),
    steps: o.steps.map((s) => ({ say: T(s.say), done: T(s.done), enter: (c) => {
      const won = () => { if (!c.won) { t.show(); c.win(); } }, t = table(s.lab, { lang, goals: s.goals || [], change: s.goals ? (now, used) => { if (used && now.every(Boolean)) won(); } : null }); c.stage.append(t.root); el.lab = t.lab;
      if (s.ask) c.stage.append(h('div', { class: 'k0-row mid' }, K.choices(s.ask.map(([x], i) => [T(x), i]), (i) => { if (c.won) return; const why = s.ask[i][1]; if (why) c.note(T(why), 'bad'); else won(); })));
      if (s.num) { const f = K.field(T(s.num[0]), { inputmode: 'decimal' }), go = () => { if (c.won || !f.input.value.trim()) return; if (right(f.input.value, s.num[1])) won(); else c.note(T(s.num[2]), 'bad'); }; f.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); }); c.stage.append(h('div', { class: 'k0-row mid' }, f, K.btn(L('Check', 'Проверить'), go, 'pri'))); }
    } })),
    bonus: o.free ? (box) => { box.append(h('p', {}, T(o.free.say))); box.append(table(o.free.lab, { lang }).root); } : null,
  });
}
