// One circuit inside a lesson or under a question. The circuit is written in the page as text (see board.js).
// spec: { c text, s what the oscilloscope shows, x seconds of the circuit per second, pick a part that is chosen from the start,
//         tray parts to take, wire allows joining without a tray, flip parts may be turned round, tab, tabs, code, show, scheme, rest, still, plain }
import { Lab, css, h } from './lab.js';
export { css, h };
const QUICK = /^(did|dead|log|set|is|has|none|link|apart)\b/;
export function table(spec, { lang, goals = [], change } = {}) {
  css(); const root = h('div', {}), tab = spec.tab || (spec.code !== undefined ? 'code' : spec.s ? 'scope' : 'none'), G = goals.map((g) => [g].flat()), hold = G.map(() => 0); let was = '';
  const seek = (lab) => { if (!change) return; const B = lab.board, now = G.map((l, i) => { const ok = l.every((q) => { try { return B.check(q); } catch { return false; } }); hold[i] = ok ? hold[i] + 1 : 0; return ok && (hold[i] > 2 || l.every((q) => QUICK.test(q))); }), key = now.join() + (B.did.size > 0); if (key !== was) { was = key; change(now, B.did.size > 0, lab); } };
  const lab = new Lab(root, { text: spec.c, lang, scope: spec.s, scale: spec.x, tray: spec.tray || false, lock: !(spec.tray || spec.wire), flip: spec.flip, small: true, still: spec.still, plain: spec.plain, tab, tabs: spec.tabs || (tab === 'none' ? [] : [tab]), code: spec.code, show: spec.show, scheme: spec.scheme, rest: spec.rest, ongoal: seek });
  if (spec.pick) lab.pick(lab.board.by.get(spec.pick)); return { root, lab, show() { for (const p of lab.board.parts) delete p.hide; lab.o.plain = false; lab.dock(); } };
}
