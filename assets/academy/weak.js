// What did not work out in a lesson becomes a few more exercises of the same kind. Which kinds belong to which lesson:
import { KINDS, make } from './practice-tasks.js';
export const FIT = {
  'computer-zero/lamp-and-bit': ['patterns'], 'computer-zero/kitchen-weights': ['bits', 'weigh'], 'computer-zero/letters-and-colours': ['hex', 'bits'], 'computer-zero/locks-and-doors': ['gate'], 'computer-zero/carry-the-one': ['weigh', 'bits'], 'computer-zero/the-latch': ['gate'], 'computer-zero/cook-and-recipe': ['cpu'], 'computer-zero/railway-switch': ['cpu'], 'computer-zero/final-mission': ['bits', 'gate', 'cpu'],
  'crypto-zero/secret-note': ['shift'], 'crypto-zero/count-the-keys': ['lock', 'patterns'], 'crypto-zero/worn-buttons': ['letters', 'shift'], 'crypto-zero/two-switches': ['xor'], 'crypto-zero/one-time-page': ['xor'], 'crypto-zero/clock-arithmetic': ['clock'], 'crypto-zero/mixing-paint': ['clock'], 'crypto-zero/open-padlocks': ['clock'], 'crypto-zero/fingerprint-and-seal': ['sum'], 'crypto-zero/long-passwords': ['lock'], 'crypto-zero/final-mission': ['shift', 'xor', 'clock'],
  'rescue-math/bits-and-bytes': ['bits', 'hex'], 'rescue-math/xor-and-parity': ['xor'], 'rescue-math/hashes': ['sum'], 'rescue-math/checksums-and-crc': ['sum'], 'file-recovery/file-signatures': ['hex'],
};
/** Lessons with the most slips first: [lesson, slips, kinds]. */
export function weakest(s) { const m = {}; for (const [k, n] of Object.entries(s.miss || {})) { const l = k.split('/').slice(0, 2).join('/'); if (FIT[l]) m[l] = (m[l] || 0) + n; } return Object.entries(m).map(([l, n]) => [l, n, FIT[l]]).sort((a, b) => b[1] - a[1]); }
export const kindsOf = (s) => [...new Set(weakest(s).flatMap((x) => x[2]))];
/** Three more exercises under the result of a lesson. */
export async function more(slot, lesson, { L, T, h, store }) {
  const lid = `${lesson.course}/${lesson.slug}`, fit = FIT[lid], s = store.get(), missed = lesson.tasks.filter((t) => (s.miss || {})[`${lid}/${t.id}`] > 0); if (!missed.length) return;
  const [{ card }, { css }] = await Promise.all([import('./practice-card.js'), import('./live/kit.js')]); await css(); if (!document.querySelector('link[href*="/profile.css"]')) document.head.append(h('link', { rel: 'stylesheet', href: '/assets/academy/profile.css' })); if (!slot.isConnected || slot.childElementCount) return;
  const box = h('div', { class: 'ac-extra' }, h('h3', {}, L('What did not work out at once', 'Что получилось не сразу'))); slot.append(box);
  if (!fit) { box.append(h('p', {}, L('Try these again, now without hints:', 'Попробуй их ещё раз, уже без подсказок:')), h('p', { class: 'ac-row' }, missed.slice(0, 4).map((t) => h('a', { class: 'btn ghost', href: `#task-${t.id}` }, L(`Task ${lesson.tasks.indexOf(t) + 1}`, `Задание ${lesson.tasks.indexOf(t) + 1}`))))); return; }
  let n = 0; const place = h('div'), head = h('p', {}, L('Three more exercises of the same kind. The numbers are new.', 'Ещё три упражнения того же рода. Числа новые.')); box.append(head, place);
  const show = () => { if (n >= 3) { place.replaceChildren(h('p', {}, h('b', {}, L('That is much better already.', 'Уже намного лучше.')))); store.set((x) => { for (const t of missed) if (x.done[`${lid}/${t.id}`]) delete x.miss[`${lid}/${t.id}`]; }); return; } const k = fit[n % fit.length], t = make(L, k, Math.min(3, 1 + (n > 1 && fit.length === 1)), `${Date.now()}${Math.random()}`); place.replaceChildren(card(t, { L, h, head: h('span', { class: 'ac-lvl l1' }, `${n + 1} / 3 · ${T(KINDS[k].name)}`), won: () => {}, onwrong: () => {}, next: () => { n++; show(); } })); }; show();
}
