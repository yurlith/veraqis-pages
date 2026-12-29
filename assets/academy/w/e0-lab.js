// The experiment of every lesson of "Electricity from zero". The steps are written in the page (widget.opts.steps); the table is always the same bench.
// A step: { say, done, b (what stands on the bench), goals | ask | num, scene }
import { stepper, kit } from './k0-kit.js';
import { Bench, css } from '../bench/bench.js';
import { right } from '../bench/drills.js';
export async function mount(el, o, api) {
  const { h, L, T, lang } = o, K = kit(o); await css(); const S = o.steps.some((s) => s.scene) ? await import('../bench/charge.js') : null;
  const bench = (c, s, change) => { const b = new Bench(s.b, { h, L, lang, change }); c.stage.append(b.root); el.bench = b; return b; };
  stepper(el, o, api, {
    title: T(o.title),
    steps: o.steps.map((s) => ({ say: T(s.say), done: T(s.done), enter: (c) => {
      if (s.scene) return S.scenes[s.scene](c, { ...o, K, el });
      const won = () => { if (!c.won) c.win(); };
      if (s.goals) { const G = s.goals.map((g) => [g].flat()); const b = bench(c, s, (x) => { if (!c.won && x.used.size && G.every((g) => x.met(g))) won(); }); if (s.touch) b.used.add(s.touch); return; }
      if (s.b) bench(c, s);
      if (s.ask) { c.stage.append(h('div', { class: 'k0-row mid' }, K.choices(s.ask.map(([t], i) => [T(t), i]), (i) => { if (c.won) return; const why = s.ask[i][1]; if (why) c.note(T(why), 'bad'); else won(); }))); return; }
      if (s.num) { const f = K.field(T(s.num[0]), { inputmode: 'decimal' }), go = () => { if (c.won || !f.input.value.trim()) return; if (right(f.input.value, s.num[1])) won(); else c.note(T(s.num[2]), 'bad'); }; f.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); }); c.stage.append(h('div', { class: 'k0-row mid' }, f, K.btn(L('Check', 'Проверить'), go, 'pri'))); } } })),
    bonus: o.free ? (box) => { box.append(h('p', {}, T(o.free.say))); const b = new Bench(o.free.b, { h, L, lang }); box.append(b.root); } : null,
  });
}
