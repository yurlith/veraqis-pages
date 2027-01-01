// The experiment of every lesson of "The internet, hands on": a table with real Linux machines (assets/machine/bench.js). The steps stand in the page.
import { bench, css } from '/assets/machine/bench.js';
export async function mount(el, o, api) { await css(); el.table = bench(el, { net: o.net, steps: o.steps, title: o.T(o.title), lang: o.lang, keep: `vq.${(o.ids?.[0] || '').split('/').slice(0, 2).join('.')}`, was: api.isSolved(), won: () => { if (!api.isSolved()) api.solved(); } }); }
