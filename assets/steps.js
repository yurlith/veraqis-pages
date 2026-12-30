// Shows a long page one step at a time: <… data-steps> holds elements with data-step="name" data-title="Title".
// data-only="name other" marks things that belong to certain steps only (a heading, the opening picture), data-not the opposite.
// Every step has its own address (#name), so the back button of the browser works. Without JavaScript, when printing, or with
// ?all in the address the page is simply long.
const RU = document.documentElement.lang === 'ru', name = (s) => s.dataset.step, make = (tag, props) => Object.assign(document.createElement(tag), props);
export const whole = new URLSearchParams(location.search).has('all');
/** after: { href, title } — where "next" leads from the last step. */
export function steps(root, { after = null, initial = null } = {}) {
  const all = [...root.querySelectorAll('[data-step]')]; if (whole && all.length > 1 && !root.querySelector('.st-one')) root.prepend(make('p', { className: 'st-one', innerHTML: `<a href="${location.pathname}">${RU ? '← Показывать по шагам' : '← Show one step at a time'}</a>` })); if (all.length < 2 || whole) { root.dispatchEvent(new CustomEvent('step', { detail: '*' })); return null; }
  const tied = [...document.querySelectorAll('[data-only],[data-not]')], holders = [...root.querySelectorAll('section')].filter((s) => s.querySelector('[data-step]')), ways = [...root.querySelectorAll('nav a[href^="#"]')]; let at = -1;
  const back = make('button', { type: 'button', className: 'st-back', innerHTML: `←<span>&nbsp;${RU ? 'Назад' : 'Back'}</span>` }), next = make('button', { type: 'button', className: 'st-next' }), on = make('a', { className: 'st-next' }), count = make('span', { className: 'st-count' }), bar = make('nav', { className: 'st-bar' });
  back.setAttribute('aria-label', RU ? 'Назад' : 'Back'); bar.setAttribute('aria-label', RU ? 'Шаги' : 'Steps'); on.hidden = true; if (after) { on.href = after.href; on.textContent = `${RU ? 'Дальше' : 'Next'}: ${after.title} →`; } bar.append(back, count, next, on); root.append(bar); root.classList.add('st-on');
  /** The step an address means: its own name, or something inside it. */
  const find = (hash) => { const id = decodeURIComponent(hash.replace(/^#/, '')); if (!id) return -1; const i = all.findIndex((s) => name(s) === id || s.dataset.stepAlias === id); if (i >= 0) return i; const e = document.getElementById(id); return e ? all.findIndex((s) => s.contains(e)) : -1; };
  /** The heading of the step on the screen, ready to take the focus. */
  const heading = () => { const t = [...tied.filter((e) => !e.hidden && root.contains(e)), all[at]].map((e) => (e.matches('h1,h2,h3') ? e : e.querySelector('h1,h2,h3'))).find((e) => e && e.offsetParent); if (t) t.tabIndex = -1; return t; };
  const show = (i, move) => {
    if (i < 0 || i >= all.length) return; at = i; const id = name(all[i]); all.forEach((s, k) => { s.hidden = k !== i; }); for (const e of tied) e.hidden = 'only' in e.dataset ? !e.dataset.only.split(' ').includes(id) : e.dataset.not.split(' ').includes(id); for (const s of holders) s.hidden = !s.contains(all[i]);
    count.textContent = RU ? `${i + 1} из ${all.length}` : `${i + 1} of ${all.length}`; back.disabled = i === 0; const n = all[i + 1]; next.hidden = !n; on.hidden = !!n || !after; next.textContent = n ? `${RU ? 'Дальше' : 'Next'}: ${n.dataset.title} →` : ''; let mark = null; for (const a of ways) { const k = find(a.hash); if (k <= i) mark = a; a.removeAttribute('aria-current'); } mark?.setAttribute('aria-current', 'step'); if (mark) { const n = mark.closest('nav'), r = mark.getBoundingClientRect(), b = n.getBoundingClientRect(); n.scrollLeft += r.left - b.left - (b.width - r.width) / 2; };
    root.dispatchEvent(new CustomEvent('step', { detail: id }));
    if (move) { root.scrollIntoView({ block: 'start' }); heading()?.focus({ preventScroll: true }); }
  };
  const go = (i) => { if (i === at || i < 0 || i >= all.length) return; history.pushState(null, '', `#${name(all[i])}`); show(i, true); };
  back.onclick = () => go(at - 1); next.onclick = () => go(at + 1); addEventListener('popstate', () => { const i = find(location.hash); show(i < 0 ? initialIndex : i, true); });
  document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href^="#"]'); if (!a || e.defaultPrevented || e.ctrlKey || e.metaKey) return; if (a.classList.contains('skip-link') || a.classList.contains('skip')) { const t = heading(); if (t) { e.preventDefault(); t.scrollIntoView({ block: 'center' }); t.focus({ preventScroll: true }); } return; } const i = find(a.hash); if (i >= 0) { e.preventDefault(); go(i); } });
  addEventListener('beforeprint', () => { for (const e of [...all, ...tied, ...holders]) e.hidden = false; }); addEventListener('afterprint', () => show(at));
  const first = find(location.hash); if (first >= 0) document.documentElement.style.scrollBehavior = 'auto';
  const initialIndex = initial ? Math.max(0,find(initial)) : 0;
  show(first < 0 ? initialIndex : first, first >= 0 && first !== initialIndex);
  if (first >= 0) {      // the browser itself jumps to the address as well, softly, to the place where the step stood in the long page: no soft scrolling until that is over
    const html = document.documentElement; let mine = false; for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(e, () => { mine = true; }, { once: true, passive: true });
    const again = () => { if (!mine && at === first) root.scrollIntoView({ block: 'start', behavior: 'instant' }); }, twice = () => { requestAnimationFrame(again); setTimeout(again, 80); setTimeout(() => { again(); html.style.scrollBehavior = ''; }, 400); }; if (document.readyState === 'complete') twice(); else addEventListener('load', twice, { once: true });
  }
  return { go: (id) => go(all.findIndex((s) => name(s) === id || s.dataset.stepAlias === id)), bar };
}
for (const root of document.querySelectorAll('[data-steps]')) steps(root);
