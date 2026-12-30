// Shared parts of the "Computers from zero" widgets: the dark panel, small numbered steps, sprites, the bonus.
const DIR = '/assets/academy/zero/computer/';
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const wait = (ms) => new Promise((r) => setTimeout(r, calm() ? Math.min(ms, 40) : ms));
export const src = (name) => `${DIR}s/${name}.webp`;
export function css() {
  if (document.querySelector('link[data-k0]')) return Promise.resolve();
  return new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `${DIR}k0.css`; l.dataset.k0 = ''; l.onload = l.onerror = () => ok(); document.head.append(l); setTimeout(ok, 1500); });
}
export function svg(tag, attrs = {}, ...kids) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  e.append(...kids.flat().filter((x) => x != null)); return e;
}
export const bits = (n, w) => (n >>> 0).toString(2).padStart(w, '0').slice(-w);
export const terms = (n) => { const t = []; for (let p = 128; p; p >>= 1) if (n & p) t.push(p); return t.length ? t.join(' + ') : '0'; };

// steps: [{ say, done, enter }]; a widget calls ctl.win() when the goal of the current step is reached.
// The last win solves the lesson's widget and opens the bonus.
export function stepper(el, o, api, { title, steps, bonus }) {
  const { h, L } = o, N = steps.length; let k = -1, won = false, seen = api.isSolved() ? N : 0;
  const dots = h('div', { class: 'k0-dots', 'aria-hidden': 'true' }, steps.map(() => h('i')));
  const say = h('p', { class: 'k0-say', tabindex: '-1' }), stage = h('div', { class: 'k0-stage' });
  const note = h('p', { class: 'k0-note', role: 'status', 'aria-live': 'polite' });
  const prev = h('button', { type: 'button', class: 'k0-btn', onclick: () => go(k - 1) }, L('← Back', '← Назад'));
  const next = h('button', { type: 'button', class: 'k0-btn pri k0-next', onclick: () => go(k + 1) }, L('Next step →', 'Дальше →'));
  const nav = h('div', { class: 'k0-nav' }, prev, next), extra = h('div', { class: 'k0-bonus', hidden: true });
  const near = (e) => requestAnimationFrame(() => e.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }));      // only moves the page when the message is out of sight
  const root = h('div', { class: 'k0' }, h('div', { class: 'k0-head' }, h('p', { class: 'k0-title' }, title), dots), say, stage, note, nav, extra);
  root.style.visibility = 'hidden'; el.append(root); css().then(() => { root.style.visibility = ''; });
  const showBonus = () => { if (!extra.hidden || !bonus) return; extra.hidden = false; extra.append(h('p', { class: 'k0-title' }, L('Yours to keep', 'Сделай своё и забери с собой'))); bonus(extra); };
  const ctl = {
    stage, note(html, kind = '') { note.className = `k0-note ${kind}`; note.innerHTML = html || ''; if (html) near(note); },
    win(html) {
      if (won) return; won = true; seen = Math.max(seen, k + 1); ctl.note(`<b>✓</b> ${html ?? steps[k].done}`, 'ok'); paint(); near(nav);
      if (k === N - 1) { if (!api.isSolved()) api.solved(); showBonus(); }
    },
    get won() { return won; }, get k() { return k; }, go,
  };
  function paint() {
    dots.childNodes.forEach((d, i) => { d.className = i < seen ? 'on' : i === k ? 'now' : ''; });
    prev.disabled = k === 0; next.disabled = !(won || seen > k); next.hidden = k === N - 1; next.classList.toggle('call', won);
  }
  function go(i) {
    const keep = root.contains(document.activeElement); k = Math.max(0, Math.min(N - 1, i)); won = false; stage.replaceChildren(); ctl.note('');
    say.innerHTML = `<b class="k0-count">${k + 1} / ${N}</b> ${steps[k].say}`; steps[k].enter(ctl); paint(); if (keep) { say.focus({ preventScroll: true }); if (say.getBoundingClientRect().top < 90) root.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' }); }
  }
  go(0); if (api.isSolved()) showBonus(); return ctl;
}

export function kit(o) {
  const { h, L } = o; const K = {};
  K.img = (name, cls = '', alt = '') => h('img', { src: src(name), alt, class: cls, draggable: 'false', decoding: 'async' });
  K.preload = (...names) => names.forEach((n) => { new Image().src = src(n); });
  K.btn = (text, onclick, cls = '') => h('button', { type: 'button', class: `k0-btn ${cls}`, onclick }, text);
  // the lamp of lesson 1: wooden block, bulb, switch and plate
  K.lamp = ({ on = false, label, price, press }) => {
    const b = h('button', { type: 'button', class: 'k0-lamp', 'aria-label': label, onclick: () => press() }, h('span', { class: 'k0-lampbox' }, h('span', { class: 'k0-glow' }), K.img('lamp-0', 'off'), K.img('lamp-1', 'on')), price != null ? h('small', {}, String(price)) : null);
    b.set = (v) => { b.classList.toggle('lit', !!v); b.setAttribute('aria-pressed', String(!!v)); }; b.set(on); return b;
  };
  K.dotsRow = (s) => h('span', { class: 'k0-mini', 'aria-hidden': 'true' }, [...s].map((c) => h('i', { class: c === '1' ? 'on' : '' })));
  K.choices = (list, onpick) => h('div', { class: 'k0-row', role: 'group' }, list.map(([text, v]) => K.btn(text, (e) => onpick(v, e.currentTarget))));
  K.copy = (get) => { const t = L('Copy', 'Скопировать'); const b = K.btn(t, async () => { try { await navigator.clipboard.writeText(get()); b.textContent = L('Copied ✓', 'Скопировано ✓'); } catch { b.textContent = L('Could not copy', 'Не скопировалось'); } setTimeout(() => { b.textContent = t; }, 1600); }); return b; };
  K.field = (label, attrs = {}) => { const i = h('input', { class: 'k0-in', type: 'text', autocomplete: 'off', spellcheck: 'false', ...attrs }); const w = h('label', { class: 'k0-field' }, h('span', {}, label), i); w.input = i; return w; };
  // − value + with keyboard access
  K.count = (label, v, min, max, onchange) => { const out = h('output', { class: 'k0-num' }, String(v)); const set = (x) => { v = Math.max(min, Math.min(max, x)); out.textContent = String(v); onchange?.(v); }; const w = h('div', { class: 'k0-count2', role: 'group', 'aria-label': label }, h('span', {}, label), K.btn('−', () => set(v - 1), 'sq'), out, K.btn('+', () => set(v + 1), 'sq')); w.children[1].setAttribute('aria-label', L('less', 'меньше')); w.children[3].setAttribute('aria-label', L('more', 'больше')); w.get = () => v; w.set = set; return w; };
  // the toy processor's things: recipe with a pointer, boxes, bowl, display
  K.recipe = (lines) => { const rows = lines.map((t, i) => h('li', {}, h('span', { class: 'n' }, String(i + 1)), h('code', {}, t))); const ol = h('ol', { class: 'k0-recipe', 'aria-label': L('The recipe', 'Программа') }, rows); ol.at = (n) => rows.forEach((r, i) => { const on = i === n - 1; r.classList.toggle('at', on); if (on) r.setAttribute('aria-current', 'step'); else r.removeAttribute('aria-current'); }); return ol; };
  K.boxes = (list) => { const cells = new Map(); const w = h('div', { class: 'k0-boxes' }, list.map((a) => { const v = h('b'); cells.set(a, v); return h('div', { class: 'k0-box' }, h('span', {}, L('box ', 'ячейка ') + a), v); })); w.show = (boxes, hot) => cells.forEach((v, a) => { v.textContent = String(boxes[a] ?? 0); v.parentNode.classList.toggle('hot', a === hot); }); return w; };
  K.bowl = () => { const n = h('b', {}, '0'); const w = h('div', { class: 'k0-bowl' }, h('span', {}, L('bowl', 'регистр')), n, K.img('bowl')); w.set = (v) => { n.textContent = String(v); }; return w; };
  K.display = () => { const n = h('b', { 'aria-live': 'polite' }); const w = h('div', { class: 'k0-disp' }, h('span', {}, L('display', 'табло')), n); w.set = (a) => { n.textContent = a.length ? a.join(' ') : '–'; }; w.set([]); return w; };
  return K;
}
