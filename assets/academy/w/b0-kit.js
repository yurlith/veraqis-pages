// Shared parts of the "Blockchain without cryptocurrency" widgets: the numbered steps of k0-kit.js and the things of live/tools-chain.js.
import { stepper as base, kit as kit0, calm, wait } from './k0-kit.js';
import * as T from '../live/tools-chain.js';
export { calm, wait, T };
export function kit(o) {
  const { h, L } = o, K = kit0(o); K.h = h; K.L = L;
  K.mid = (...x) => h('div', { class: 'k0-row mid' }, ...x.flat(9));
  // one right answer among several; a wrong one gets its own words. list: [text, note for a wrong pick | null for the right one]
  K.ask = (c, list, after) => K.mid(K.choices(list.map(([t], i) => [t, i]), (i) => { if (c.won) return; const why = list[i][1]; if (why) c.note(why, 'bad'); else { after?.(); c.win(); } }));
  // a number to type; ok(value) → true or a note
  K.type = (c, label, ok) => { const f = K.field(label, { inputmode: 'numeric', maxlength: '9' }), go = () => { if (c.won) return; const t = f.input.value.trim().replace(',', '.'); if (!t) return; const r = ok(Number(t)); if (r === true) c.win(); else c.note(r, 'bad'); }; f.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } }); return K.mid(f, K.btn(L('Check', 'Проверить'), go, 'pri')); };
  // several things, one after the other, each belongs into one of the boxes. cases: [text, box number, words for a wrong pick]
  K.sort = (c, boxes, cases, view) => { let i = 0; const q = h('div', { class: 'b0-route' }), n = h('small', {}), draw = () => { n.textContent = `${i + 1} / ${cases.length}`; q.replaceChildren(n, h('p', {}, cases[i][0])); view?.(i); }; draw(); return h('div', {}, K.mid(q), K.mid(K.choices(boxes.map((t, k) => [t, k]), (k) => { if (c.won) return; const [, right, why] = cases[i]; if (k !== right) { c.note(why || L('Look again.', 'Посмотри ещё раз.'), 'bad'); return; } if (++i === cases.length) { i--; c.win(); } else { c.note(L('Right. The next one.', 'Верно. Идём дальше.')); draw(); } }))); };
  return K;
}
export function steps(el, o, api, make) { const K = kit(o), d = make(K, o.L, o.h); T.css().then(() => base(el, o, api, d)); }
