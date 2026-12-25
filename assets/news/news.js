// The news page: one section at a time, six cards on a screen, a click opens the full note in its place.
// Every state has an address: #computers, #computers-p2, #computers-2026-11 (a month), #about, #<id of a note>.
// All notes are in the HTML, so without JavaScript the page is simply longer. The script stands right after the notes: nothing jumps.
const root = document.querySelector('.nw'), PER = 6, RU = document.documentElement.lang === 'ru';
if (root) {
  const $$ = (q, e = root) => [...e.querySelectorAll(q)], secs = $$('.nw-sec'), tabs = $$('.nw-tabs a'), months = $$('.nw-months a'), list = (s) => $$('.nw-item', s), pages = (s) => Math.max(1, Math.ceil(list(s).length / PER));
  const T = RU ? { bar: 'Листать новости', back: 'Назад', all: 'К списку', next: 'Дальше', note: 'Следующая', of: 'из', page: 'Страница' } : { bar: 'Browse the news', back: 'Back', all: 'All notes', next: 'Next', note: 'Next note', of: 'of', page: 'Page' };
  const bar = document.createElement('nav'); bar.className = 'nw-bar'; bar.setAttribute('aria-label', T.bar); bar.innerHTML = '<a class="nw-back"></a><span class="nw-count"></span><a class="nw-next"></a>'; root.append(bar); root.classList.add('nw-on');
  const [back, count, next] = bar.children; let now = null;
  const address = (s, p) => (p ? `${s.id}-p${p + 1}` : s.id);
  /** What an address means: { s: section, p: screen, a: open note } or null. */
  const read = (hash) => {
    let id = ''; try { id = decodeURIComponent(hash.replace(/^#/, '')); } catch { return null; }
    const e = id && document.getElementById(id), s = e && e.closest('.nw-sec'), m = /^(.+)-p(\d+)$/.exec(id);
    if (s && e.matches('.nw-item')) return { s, p: Math.floor(list(s).indexOf(e) / PER), a: e };
    if (s && e.matches('.nw-month')) return { s, p: Math.floor(list(s).indexOf(e.querySelector('.nw-item')) / PER), a: null };
    if (s && e === s) return { s, p: 0, a: null };
    const t = m && secs.find((x) => x.id === m[1]); return t && +m[2] >= 1 && +m[2] <= pages(t) ? { s: t, p: m[2] - 1, a: null } : null;
  };
  const link = (a, text, to, title) => { a.hidden = !to; if (!to) return a.removeAttribute('href'); a.textContent = text; if (title) { const t = document.createElement('span'); t.textContent = `: ${title}`; a.append(t, '\u00a0→'); } a.href = `#${to}`; };
  /** Draws one state. from: the note that was open before, so that the list returns to its card. */
  const show = (v, move) => {
    const from = now && now.a; now = v; const { s, p, a } = v, all = list(s), i = all.indexOf(a);
    for (const x of secs) x.hidden = x !== s;
    all.forEach((x, k) => { x.hidden = a ? x !== a : Math.floor(k / PER) !== p; x.classList.toggle('nw-open', x === a); });
    for (const m of $$('.nw-month', s)) m.hidden = !$$('.nw-item', m).some((x) => !x.hidden);
    root.classList.toggle('nw-reading', !!a);
    for (const t of tabs) t.hash === `#${s.id}` ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current');
    for (const m of months) { const g = document.getElementById(m.hash.slice(1)); m.toggleAttribute('data-on', !!g && s.contains(g) && !g.hidden); }
    const n = pages(s), after = secs[secs.indexOf(s) + 1];
    if (a) { link(back, `← ${T.all}`, address(s, p)); link(next, T.note, all[i + 1]?.id, all[i + 1]?.dataset.title); }
    else { link(back, `← ${T.back}`, p ? address(s, p - 1) : ''); p + 1 < n ? link(next, `${T.next} →`, address(s, p + 1)) : link(next, `${T.next}: ${after?.dataset.short} →`, all.length && after?.id); }
    count.textContent = all.length ? a ? `${i + 1} ${T.of} ${all.length}` : `${T.page} ${p + 1} ${T.of} ${n}` : ''; bar.hidden = back.hidden && next.hidden;
    if (!move) return;
    if (from && !a && !from.hidden) { const t = from.querySelector('h4 a'); from.scrollIntoView({ block: 'center', behavior: 'instant' }); t.focus({ preventScroll: true }); return; }
    root.scrollIntoView({ block: 'start', behavior: 'instant' });
    const h = a ? a.querySelector('h4') : s.querySelector('h2'); h.tabIndex = -1; h.focus({ preventScroll: true });
  };
  const go = (hash) => { const v = read(hash); if (!v) return false; if (location.hash !== hash) history.pushState(null, '', hash); show(v, true); return true; };
  document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href^="#"]'); if (a && !e.defaultPrevented && !e.button && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && go(a.hash)) e.preventDefault(); });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.target.closest?.('input,textarea,select,[popover]') || document.querySelector('[popover]:popover-open')) return;
    const all = list(now.s), i = all.indexOf(now.a), to = e.key === 'ArrowRight' ? next.hash : e.key === 'ArrowLeft' ? (now.a ? (i > 0 ? `#${all[i - 1].id}` : '') : back.hash) : e.key === 'Escape' && now.a ? back.hash : '';
    if (to && go(to)) e.preventDefault();
  });
  // Back and forward of the browser, or an address typed by hand. An address outside the news (#content) changes nothing.
  history.scrollRestoration = 'manual';
  addEventListener('popstate', () => { const v = read(location.hash) || (location.hash ? null : { s: secs[0], p: 0, a: null }); if (v) show(v, true); });
  const first = read(location.hash); show(first || { s: secs[0], p: 0, a: null }, !!first);
  // The browser jumps to the address by itself, sometimes later: make its place the same as ours, with the tabs in view.
  const goal = first && document.getElementById(decodeURIComponent(location.hash.slice(1))); if (goal) goal.style.scrollMarginTop = `${goal.getBoundingClientRect().top - root.getBoundingClientRect().top}px`;
}
