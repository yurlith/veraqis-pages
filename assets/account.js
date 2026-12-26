// The sign-in button of the header, on every page. Only looks into this browser's own storage and asks nobody.
const a = document.querySelector('.vh .vlogin');
if (a) {
  let inn = false, face = '', photo = ''; try { inn = !!localStorage.getItem('nr-online-auth'); const me = JSON.parse(localStorage.getItem('veraqis.academy') || '{}'); face = me.avatar || ''; photo = me.photo || ''; } catch { /* no storage */ }
  const here = location.pathname + location.search + location.hash, profile = /\/profile\/$/.test(location.pathname);
  if (inn) { a.classList.add('in'); a.querySelector('span').textContent = a.dataset.in; a.title = a.dataset.in; if (face) { const f = document.createElement('i'); f.setAttribute('aria-hidden', 'true'); f.textContent = String(face).slice(0, 8); a.querySelector('svg')?.replaceWith(f); } a.href = a.pathname; if (photo) import('./academy/photo.js').then((m) => m.draw(photo, 56, 'vface')).then((c) => { if (c) (a.querySelector('i') || a.querySelector('svg'))?.replaceWith(c); }).catch(() => {}); }
  else if (!profile) a.addEventListener('click', () => { a.href = `${a.pathname}?back=${encodeURIComponent(location.pathname + location.search + location.hash)}#login`; });
}
