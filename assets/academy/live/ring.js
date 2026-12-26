// A ring of sixteen equal computers; each knows those 1, 2, 4 and 8 steps further on. Used by lesson 15 and its tasks.
import { map } from './net.js';
export const knows = (i) => [1, 2, 4, 8].map((d) => (i + d) % 16);
export function ring(press) {
  const nodes = {}, links = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * Math.PI - Math.PI / 2; nodes[i] = [50 + 43 * Math.cos(a), 50 + 42 * Math.sin(a), null, String(i)]; for (const k of knows(i)) links.push([String(i), String(k)]); }
  const m = map({ ratio: 1.12, nodes, links, press: press && ((id) => press(Number(id))) }); m.el.classList.add('n0-ring'); const lines = () => m.el.querySelectorAll('line');
  return { ...m, /** lights the neighbours of i */ at(i, list = knows(i)) { for (const l of lines()) l.classList.remove('show'); for (let k = 0; k < 16; k++) { m.set(k, 'know', list.includes(k)); m.set(k, 'now', k === i); } for (const k of list) m.line(i, k)?.classList.add('show'); }, off() { for (const l of lines()) l.classList.remove('show', 'on'); for (let k = 0; k < 16; k++) for (const c of ['know', 'now', 'hit', 'bad', 'dim']) m.set(k, c, false); } };
}
