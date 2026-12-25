// Folded pages: a link to a part opens it, printing opens everything, and the choice "open all" is one press away.
(() => {
 const all = [...document.querySelectorAll('details.vlong,details.vhome')], ru = document.documentElement.lang === 'ru';
 const open = () => { const id = decodeURIComponent(location.hash.slice(1)), e = id && document.getElementById(id), d = e && e.closest('details'); if (d && !d.open) { d.open = true; requestAnimationFrame(() => e.scrollIntoView()); } };
 addEventListener('hashchange', open); open(); let was = [];
 addEventListener('beforeprint', () => { was = all.map((d) => d.open); all.forEach((d) => { d.open = true; }); }); addEventListener('afterprint', () => all.forEach((d, i) => { d.open = was[i]; }));
 const long = all.filter((d) => d.classList.contains('vlong')); if (long.length < 4) return;
 const b = document.createElement('button'); b.type = 'button'; b.className = 'vopen'; const say = () => { b.textContent = long.every((d) => d.open) ? (ru ? 'Свернуть всё' : 'Close all parts') : (ru ? 'Открыть всё' : 'Open all parts'); }; say();
 b.onclick = () => { const to = !long.every((d) => d.open); long.forEach((d) => { d.open = to; }); say(); }; document.addEventListener('toggle', say, true); long[0].before(b);
})();
