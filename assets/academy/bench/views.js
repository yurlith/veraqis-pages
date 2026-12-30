// Two windows beside the bench: a look inside a wire, and a graph. Both read the same Circuit as the table does.
import { svg, fmt, calm } from './bench.js';
const rnd = (a, b) => a + Math.random() * (b - a);
/** Inside a wire. Ions stand on their places and tremble (more when the part gets warm), electrons rush about at random; a current is only the small common drift on top.
 *  cfg: { of: part, gate: true → a line that counts, tight: how close the ions stand, name } */
export class Lens {
  constructor(bench, cfg) {
    this.b = bench; this.cfg = typeof cfg === 'string' ? { of: cfg } : cfg; const { h, L } = bench; this.cv = h('canvas', { width: 720, height: 230, 'aria-hidden': 'true' }); this.txt = h('span'); this.el = h('figure', { class: 'eb-lens' }, this.cv, h('figcaption', {}, h('b', {}, this.cfg.name || L('Inside the wire', 'Внутри провода')), ' ', this.txt)); this.g = this.cv.getContext('2d'); this.k = this.cfg.tight || 1; this.fill(); this.set(); this.tick(0);
  }
  fill() { const nx = Math.round(9 * this.k), ny = 3; this.ions = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) this.ions.push([(i + 0.5 + (j % 2 ? 0.25 : -0.05)) * 720 / nx, 48 + j * 67]); this.e = Array.from({ length: 30 }, () => ({ x: rnd(0, 720), y: rnd(24, 206), a: rnd(0, 6.3), t: rnd(0, 0.5) })); }
  set() { const { cir, L, lang } = this.b, i = cir.i(this.cfg.of); this.i = i; this.pw = cir.p(this.cfg.of); this.txt.textContent = Math.abs(i) < 1e-6 ? L('No current: they rush about, but on the whole go nowhere.', 'Тока нет: электроны мечутся, но в целом стоят на месте.') : `${L('Current', 'Ток')} ${fmt(Math.abs(i), 'A', lang)}: ${L('they rush about and drift to one side.', 'электроны мечутся и понемногу смещаются в одну сторону.')}`; if (calm()) this.tick(0); }
  tick(dt) {
    const { g } = this, W = 720, H = 230, x = this.i / (this.b.iref || 1), v = -Math.sign(x) * Math.min(3.5, Math.abs(x)) * 62, shake = 1.2 + Math.min(7, this.pw * (this.cfg.heat || 0.9)); if (!g) return; g.clearRect(0, 0, W, H); let q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#4a2413'); q.addColorStop(0.3, '#8c4a26'); q.addColorStop(0.7, '#6d3719'); q.addColorStop(1, '#2c150b'); g.fillStyle = q; g.fillRect(0, 0, W, H);
    if (this.pw > 0.4) { g.fillStyle = `rgba(255,90,20,${Math.min(0.35, this.pw * 0.05)})`; g.fillRect(0, 0, W, H); }
    for (const [ix, iy] of this.ions) { const px = ix + rnd(-shake, shake), py = iy + rnd(-shake, shake), r = 25; q = g.createRadialGradient(px - 8, py - 9, 3, px, py, r); q.addColorStop(0, '#ffd7b0'); q.addColorStop(0.45, '#d98a4c'); q.addColorStop(1, '#7c3f1b'); g.fillStyle = q; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill(); g.fillStyle = 'rgba(60,22,6,.75)'; g.fillRect(px - 8, py - 1.6, 16, 3.2); g.fillRect(px - 1.6, py - 8, 3.2, 16); }
    if (this.cfg.gate) { g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(W / 2 - 2, 0, 4, H); }
    for (const e of this.e) { e.t -= dt; if (e.t < 0) { e.a = rnd(0, 6.3); e.t = rnd(0.12, 0.5); } e.x += (Math.cos(e.a) * 105 + v) * dt; e.y += Math.sin(e.a) * 105 * dt; if (e.y < 16 || e.y > H - 16) { e.a = -e.a; e.y = Math.max(16, Math.min(H - 16, e.y)); } if (e.x < -12) e.x += W + 24; if (e.x > W + 12) e.x -= W + 24; g.shadowColor = '#4fb8ff'; g.shadowBlur = 12; q = g.createRadialGradient(e.x - 3, e.y - 4, 1, e.x, e.y, 10); q.addColorStop(0, '#e6f8ff'); q.addColorStop(0.5, '#6cc8ff'); q.addColorStop(1, '#1f6fc4'); g.fillStyle = q; g.beginPath(); g.arc(e.x, e.y, 10, 0, 7); g.fill(); g.shadowBlur = 0; g.fillStyle = '#06253f'; g.fillRect(e.x - 5, e.y - 1.4, 10, 2.8); }
  }
}
/** cfg: { x: 'U R', y: 'I R', mx, my } — points are written down with a button;  { t: 'U C', T, my } — a curve that grows with time. */
export class Graph {
  constructor(bench, cfg) {
    this.b = bench; this.cfg = cfg; const { h, L } = bench; this.s = svg('svg', { viewBox: '0 0 340 190', class: 'eb-graph', role: 'img', 'aria-label': L('Graph', 'График') }); this.el = h('div', { class: 'eb-graphbox' }, this.s); this.track = [];
    if (!cfg.t) this.el.append(h('div', { class: 'eb-row' }, h('button', { type: 'button', class: 'eb-go', onclick: () => { const c = bench.cir, p = [this.val(cfg.x), this.val(cfg.y)]; if (c.log.some((q) => Math.abs(q[0] - p[0]) < cfg.mx / 200 && Math.abs(q[1] - p[1]) < cfg.my / 200)) return; c.log.push(p); this.draw(); bench.change?.(bench); } }, L('Write down this point', 'Записать точку')), this.tab = h('output', { class: 'eb-tab' })));
  }
  val(s) { const [k, id] = s.split(' '), c = this.b.cir; return Math.abs(k === 'U' ? c.u(id) : k === 'I' ? c.i(id) : k === 'P' ? c.p(id) : k === 'E' ? c.E[id] || 0 : c.Q[id] || 0); }
  tick() { const c = this.b.cir; if (!this.cfg.t) return; const v = this.val(this.cfg.t), l = this.track.at(-1); if (!l || c.t - l[0] > this.cfg.T / 150) { if (!l && c.t === 0 && v < 1e-6) return; this.track.push([c.t, v]); if (c.t > this.cfg.T) { const d = c.t - this.cfg.T; while (this.track.length && this.track[0][0] < d) this.track.shift(); } this.draw(); } }
  draw() {
    const { cfg } = this, { lang, L, cir } = this.b, X0 = 46, Y0 = 158, W = 276, H = 136, unit = (s) => ({ U: 'V', I: 'A', P: 'W', E: 'J', Q: 'C' })[s.split(' ')[0]], my = cfg.my, mx = cfg.t ? cfg.T : cfg.mx, d0 = cfg.t ? Math.max(0, cir.t - cfg.T) : 0, px = (x) => X0 + (x - d0) / mx * W, py = (y) => Y0 - Math.min(1.08, y / my) * H, k = [];
    for (let i = 0; i <= 4; i++) { const x = mx * i / 4 + d0, y = my * i / 4; k.push(svg('path', { d: `M${px(x)} ${Y0}V${Y0 - H}M${X0} ${py(y)}H${X0 + W}`, class: 'grid' }), svg('text', { x: px(x), y: Y0 + 16, 'text-anchor': 'middle' }, String(Number(x.toPrecision(3))).replace('.', lang === 'ru' ? ',' : '.')), svg('text', { x: X0 - 6, y: py(y) + 4, 'text-anchor': 'end' }, String(Number(y.toPrecision(3))).replace('.', lang === 'ru' ? ',' : '.'))); }
    const u = (s) => fmt(0, unit(s), lang).split(' ')[1]; k.push(svg('text', { x: X0 + W, y: Y0 + 30, 'text-anchor': 'end', class: 'ax' }, cfg.t ? `t, ${L('s', 'с')}` : `U, ${u(cfg.x)}`), svg('text', { x: X0 - 34, y: 14, class: 'ax' }, `${(cfg.t || cfg.y).split(' ')[0].replace('E', 'W')}, ${u(cfg.t || cfg.y)}`));
    if (cfg.t) { if (this.track.length > 1) k.push(svg('path', { d: 'M' + this.track.map(([a, b]) => `${px(a).toFixed(1)} ${py(b).toFixed(1)}`).join('L'), class: 'line' })); } else {
      const P = cir.log, n = P.filter((p) => p[0] > 0); if (n.length > 1 && cfg.fit !== false) { const m = n.reduce((a, p) => a + p[0] * p[1], 0) / n.reduce((a, p) => a + p[0] ** 2, 0), end = Math.min(mx, my * 1.05 / m); k.push(svg('path', { d: `M${px(0)} ${py(0)}L${px(end)} ${py(end * m)}`, class: 'line' })); }
      k.push(...P.map((p) => svg('circle', { cx: px(p[0]), cy: py(p[1]), r: 5.5, class: 'pt' })), svg('circle', { cx: px(this.val(cfg.x)), cy: py(this.val(cfg.y)), r: 7, class: 'now' })); if (this.tab) this.tab.textContent = P.slice(-3).map((p) => `${fmt(p[0], unit(cfg.x), lang)} → ${fmt(p[1], unit(cfg.y), lang)}`).join('   '); }
    this.s.replaceChildren(...k);
  }
}
