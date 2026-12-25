// The picture at the top: the real result of Shor's algorithm for one 7-bit toy key, calculated on arrival.
import { L, stage } from './ui.js';
import { ShorSim } from './shor.js';
import { curveOf } from './key.js';
import { picture, paint } from './plane.js';

export function mount(el) {
  let pic; const c = stage((ctx, W) => { ctx.clearRect(0, 0, W, W); if (pic) paint(ctx, W, pic); }, { 'aria-label': L('Bright dots on slanted lines against a dark ground: the interference pattern of a 7-bit toy key.', 'Яркие точки на наклонных линиях на тёмном фоне: узор интерференции для игрушечного ключа на 7 бит.') });
  el.prepend(c);
  setTimeout(() => { const k = curveOf('c7'), sim = new ShorSim(k, k.mul(29)); pic = picture(ShorSim.probs(sim.qft(sim.collapse(sim.point[0]))), sim.M); c.redraw(); el.classList.add('on'); }, 30);
}
