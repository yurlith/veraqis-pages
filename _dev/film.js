import { mount } from '/assets/academy/3d/lab3d.min.js';
const p = new URLSearchParams(location.search), W = +(p.get('w') || 1920), H = +(p.get('h') || 1080);
const el = document.getElementById('q'); el.style.width = W + 'px';
const api = mount(el, { lang: 'ru', focus: 'lab', capture: true });
const stage = el.querySelector('.q3d-stage'); Object.assign(stage.style, { aspectRatio: 'auto', width: W + 'px', height: H + 'px', maxHeight: 'none' });
el.querySelector('.q3d-labels').style.visibility = 'hidden'; el.querySelector('.q3d-hint').style.visibility = 'hidden';
window.F = { api, el, canvas: el.querySelector('canvas'), $: (s) => el.querySelector(s), $$: (s) => [...el.querySelectorAll(s)] };
// ---------------- trailer scenes ----------------
const lerp = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t), clamp = (t) => Math.max(0, Math.min(1, t));
const portrait = H > W, kA = portrait ? 1.25 : 1, kC = portrait ? 1.7 : 1;
function orbit(world, tgt, r, y, ang) { const v = F.api.view(); if (portrait && world === 'A') { tgt = [tgt[0], tgt[1] + 0.34, tgt[2]]; y += 0.34; } v.c.position.set(tgt[0] + r * Math.sin(ang), y, tgt[2] + r * Math.cos(ang)); v.k.target.set(...tgt); v.c.lookAt(...tgt); v.k.update(); }
const btn = (re) => F.$$('.q3d-panel .btn').find((b) => re.test(b.textContent.trim()));
const range = () => F.$('.q3d-panel input[type=range]');
const setRange = (el, v) => { el.value = String(v); el.dispatchEvent(new Event('input')); };
let st = {};
window.S = {
  intro: { setup() { F.api.setMode('machine'); }, frame(f, n) { const t = ease(f / (n - 1)); orbit('A', [0, 0.98, 0], kA * lerp(3.1, 2.45, t), lerp(1.55, 1.2, t), lerp(0.95, 0.45, t)); } },
  assembly: { setup() { F.api.setMode('assembly'); setRange(range(), 0); st.k = 0; st.ex = false; }, frame(f, n) {
    const per = Math.floor((n - 90) / 5), k = Math.min(5, Math.floor(f / per) + 1); if (k !== st.k) { st.k = k; setRange(range(), k); }
    if (f === n - 85 && !st.ex) { st.ex = true; btn(/Разобрать|Take apart/i).click(); }
    const t = f / (n - 1); orbit('A', [0, 0.92, 0], kA * lerp(2.95, 2.7, t), 1.3, lerp(0.35, -0.35, t)); } },
  cooling: { setup() { F.api.setMode('cooling'); }, frame(f, n) { const t = f / (n - 1); setRange(range(), (24 * Math.pow(t, 0.85)).toFixed(2)); orbit('A', [0, 0.98, 0], kA * lerp(2.75, 2.35, t), lerp(1.3, 1.15, t), lerp(-0.5, -0.1, t)); } },
  signals: { setup() { F.api.setMode('signals'); st.p = -1; }, frame(f, n) { if (f % 105 === 0) btn(/импульс|pulse/i).click(); const t = f / (n - 1); orbit('A', [0, lerp(1.2, 0.8, t), 0], kA * 1.75, lerp(1.45, 0.9, t), lerp(0.25, 0.75, t)); } },
  chip: { setup() { F.api.setMode('chip'); st.g = 0; }, frame(f, n) {
    const plan = [[0, 0, 'X'], [75, 1, 'X/2'], [150, 2, 'Y/2'], [225, 3, 'X']];
    for (const [at, q, g] of plan) if (f === at) { const s = F.$$('.q3d-panel select')[1]; s.value = String(q); s.dispatchEvent(new Event('change')); btn(new RegExp('^' + g.replace('/', '\\/') + '$')).click(); }
    const t = ease(f / (n - 1)); const v = F.api.view(); v.c.position.set(kC * lerp(11, 3.5, t), kC * lerp(15, 6.5, t) / (portrait ? 1.3 : 1), kC * lerp(17, 8.5, t)); v.k.target.set(0, lerp(0, 0.6, t), 0); v.c.lookAt(0, lerp(0, 0.6, t), 0); v.k.update(); } },
  research: { setup() { F.api.setMode('research'); st.d = 0; st.dd = 3; }, frame(f, n) {
    const d = f < n * 0.27 ? 3 : f < n * 0.63 ? 7 : 11; if (d !== st.d) { st.d = d; setRange(range(), d); }
    st.dd += (d - st.dd) * 0.06; const dd = st.dd, ang = lerp(0.55, 1.05, f / (n - 1));
    orbit('R', [0, -0.5, 0], kC * (dd * 1.05 + 4.2), kC * (dd * 0.8 + 3.2), ang); } },
  lattice: { setup() { F.api.setMode('research'); setRange(range(), 15); }, frame(f, n) { const t = f / (n - 1); orbit('R', [0, -0.5, 0], kC * lerp(21, 17, Math.sin(Math.PI * t)), kC * lerp(15, 11, Math.sin(Math.PI * t)), 0.4 + 2 * Math.PI * 0.55 * t); } },
  outro: { setup() { F.api.setMode('machine'); }, frame(f, n) { const t = f / (n - 1); orbit('A', [0, 1.0, 0], kA * lerp(2.3, 2.6, t), lerp(1.1, 1.3, t), lerp(-0.9, -1.4, t)); } },
};
window.shoot = (name, f, n) => { if (f === 0) S[name].setup(); S[name].frame(f, n); F.api.frame(1 / 30); return F.canvas.toDataURL('image/jpeg', 0.92); };
