// VERAQIS Academy — starts the 3D lab inside every [data-q3d] figure. The poster (a render of the same model) stays
// until the model is running; large screens start it when it scrolls into view, small ones on a tap.
(function () {
  var nodes = document.querySelectorAll('[data-q3d]');
  if (!nodes.length) return;
  var V = '20261224b';
  var auto = window.matchMedia && window.matchMedia('(pointer: fine) and (min-width: 900px)').matches;
  function start(el) {
    if (el.dataset.q3dState) return;
    el.dataset.q3dState = 'loading'; el.classList.add('q3d-loading');
    var poster = el.querySelector('.q3d-poster');
    import('/assets/academy/3d/lab3d.min.js?v=' + V).then(function (m) {
      m.mount(el, { lang: el.dataset.lang || document.documentElement.lang || 'en', focus: el.dataset.focus || 'lab' });
      el.classList.remove('q3d-loading'); el.dataset.q3dState = 'on';
      if (el.classList.contains('q3d-nogl') && poster) el.insertBefore(poster, el.firstChild);
    }).catch(function () { el.classList.remove('q3d-loading'); delete el.dataset.q3dState; });
  }
  var io = auto && 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); start(e.target); } });
  }, { rootMargin: '200px' }) : null;
  Array.prototype.forEach.call(nodes, function (el) {
    var b = el.querySelector('.q3d-go');
    if (b) b.addEventListener('click', function () { start(el); });
    if (io) io.observe(el);
  });
})();
