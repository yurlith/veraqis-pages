// VERAQIS Academy — starts the 3D lab inside every [data-q3d] figure. The poster (a render of the same model) stays
// until the model has drawn its first picture; meanwhile the page says how much has arrived. Large screens start it when it
// scrolls into view, small ones on a tap.
(function () {
const tools = import('/assets/academy/wait.js');      // a plain script: the pages load it with defer
const V = '20261224d', SIZE = 820903, nodes = [...document.querySelectorAll('[data-q3d]')], auto = matchMedia('(pointer: fine) and (min-width: 900px)').matches;
async function start(el) {
  if (el.dataset.q3dState) return;
  el.dataset.q3dState = 'loading'; el.classList.add('q3d-loading'); const poster = el.querySelector('.q3d-poster'), url = `/assets/academy/3d/lab3d.min.js?v=${V}`, { waiting, fetchWith, drawn } = await tools, w = waiting(el, { cover: true });
  try {
    await fetchWith(url, (got) => w.part(got, SIZE)); w.say(document.documentElement.lang === 'ru' ? 'Собираю модель' : 'Putting the model together'); await drawn(); const m = await import(url);
    m.mount(el, { lang: el.dataset.lang || document.documentElement.lang || 'en', focus: el.dataset.focus || 'lab' }); if (!w.el?.isConnected) el.append(w.el); await drawn(); await drawn();
    el.classList.remove('q3d-loading'); el.dataset.q3dState = 'on'; w.done();
    if (el.classList.contains('q3d-nogl') && poster) el.insertBefore(poster, el.firstChild);
  } catch (e) { console.warn('academy 3d', e); el.classList.remove('q3d-loading'); delete el.dataset.q3dState; w.fail(() => start(el)); }
}
const io = auto && 'IntersectionObserver' in window ? new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); start(e.target); } }, { rootMargin: '200px' }) : null;
for (const el of nodes) { el.querySelector('.q3d-go')?.addEventListener('click', () => start(el)); io?.observe(el); }
})();
