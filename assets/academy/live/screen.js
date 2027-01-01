// The picture under a question of "The internet, hands on": a real screen with real lines. A press on a line says what it means; the answer is left to the reader.
import { css } from '/assets/machine/bench.js';
export const screen = (b) => (L, K) => {
  css(); const { h } = K, say = h('p', { class: 'sc-say', role: 'status' }, L('Press a line to see what it says.', 'Нажми на строку, и узнаешь, что она значит.')), code = (t) => t.split(/(`[^`]+`|<code>.*?<\/code>)/).map((x) => (x[0] === '`' ? h('code', {}, x.slice(1, -1)) : x.startsWith('<code>') ? h('code', {}, x.slice(6, -7).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')) : x));
  const rows = b.term.split('\n').map((t) => { const tip = b.tips.find(([k]) => t.includes(k)), cmd = t.match(/^(\S+:\S*# )(.*)$/), kids = cmd ? [h('i', {}, cmd[1]), h('b', {}, cmd[2])] : [t || '\u00a0']; if (!tip) return h('div', { class: 'sc-line' }, ...kids); const e = h('button', { type: 'button', class: 'sc-line tip', onclick: () => { for (const r of rows) r.classList?.remove('now'); e.classList.add('now'); say.replaceChildren(...code(tip[1])); } }, ...kids); return e; });
  return { el: h('div', { class: 'sc' }, h('div', { class: 'sc-scr', lang: 'en', translate: 'no', tabindex: '0', role: 'group', 'aria-label': L('Screen', 'Экран') }, h('div', { class: 'sc-in' }, rows)), say) };
};
