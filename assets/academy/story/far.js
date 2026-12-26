// "The story so far" on the page of the path: a line for every scene whose lesson is passed (progress of this browser), the rest stays dark.
const RU = document.documentElement.lang === 'ru', done = () => { try { return JSON.parse(localStorage.getItem('veraqis.academy') || '{}').lessons || {}; } catch { return {}; } };
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
function draw() {
  const got = done(); for (const box of document.querySelectorAll('.far')) {
    const rows = JSON.parse(box.querySelector('script').textContent), open = rows.filter((r) => got[r.id]), left = rows.length - open.length, shut = box.querySelector('.far-shut'); box.querySelector('ul')?.remove(); if (!open.length) continue;
    shut.before(el('ul', {}, ...open.map((r) => el('li', {}, el('a', { href: r.href }, el('img', { src: r.pic, alt: '', width: 104, height: 58, loading: 'lazy' }), el('span', {}, el('b', { textContent: r.time }), ` ${r.text}`)))))); shut.hidden = !left; shut.textContent = RU ? `Ещё закрыто сцен: ${left}.` : `Scenes still dark: ${left}.`;
  }
}
draw(); addEventListener('academy:change', draw); addEventListener('pageshow', draw);
