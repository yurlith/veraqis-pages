// The terminal of a lesson of "Networks in depth": one mission on the engine of the proving ground (assets/range), new numbers at every start.
import { playNet } from '../../range/net-ui.js';
import { DEEP } from '../../range/deep.js';
const css = () => document.querySelector('link[data-range]') ? Promise.resolve() : new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/assets/range/range.css'; l.dataset.range = ''; l.onload = l.onerror = () => ok(); document.head.append(l); });
export async function mount(el, o, api) {
  const { L, h } = o, m = DEEP(L)[o.m]; await css(); const stage = h('div', { class: 'rg-stage rg-lesson' }); el.replaceChildren(stage); start();
  function start() { stage.replaceChildren(); window.rangeNow = playNet(stage, m, L, { done: (r) => { api.solved(); stage.replaceChildren(h('div', { class: 'rg-end' }, h('b', { class: 'rg-stamp' }, L('Done', 'Готово')), h('p', {}, L('Every start has other numbers. Whoever does it twice, can do it.', 'При каждом запуске числа другие. Сделай задание дважды, и точно запомнишь.')), r.end && h('div', { class: 'rg-report' }, h('b', {}, r.end.title), r.end.rows.map((x) => h('p', {}, x))), h('div', { class: 'rg-go' }, h('button', { type: 'button', class: 'btn', onclick: start }, L('Once more, other numbers', 'Ещё раз, с другими числами'))))); } }); }
}
