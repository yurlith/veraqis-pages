// Lesson 2. A balance and four weights. Bonus: any number up to 255 in eight weights.
import { stepper, kit, src, calm, bits, terms } from './k0-kit.js';
const A = 1.42, Y = 2.32, WX = 4.6, WY = 2.72, cb = Math.cbrt;
export function mount(el, o, api) {
  const { h, L } = o, K = kit(o), M = [8, 4, 2, 1]; K.preload(...M.map((m) => `weight-${m}`), 'scale-pan', 'scale-beam');
  const place = (e, x, y, w, hh) => { e.style.left = `${((x - w / 2 + WX / 2) / WX) * 100}%`; e.style.top = `${((WY - y - hh / 2) / WY) * 100}%`; e.style.width = `${(w / WX) * 100}%`; e.style.height = `${(hh / WY) * 100}%`; };
  function scale(ctl, goal, hidden) {
    const on = new Set(), stage = h('div', { class: 'k0-scale', 'aria-hidden': 'true' }), beam = K.img('scale-beam'), pl = K.img('scale-pan'), pr = K.img('scale-pan'), sack = K.img('sack'), lbl = h('span', { class: 'lbl' }, hidden ? '?' : String(goal));
    const ws = Object.fromEntries(M.map((m) => { const e = K.img(`weight-${m}`, 'w'); e.addEventListener('click', () => flip(m)); return [m, e]; })); const spot = { 8: [-0.24, 0.05], 4: [0.3, 0.05], 2: [0.02, -0.02], 1: [0.42, -0.02] };
    stage.append(K.img('scale-stand'), beam, pl, pr, sack, lbl, ...M.map((m) => ws[m])); place(stage.firstChild, 0, 1.28, 1.493, 2.75); place(beam, 0, 2.12, 3.212, 1.06); beam.style.transformOrigin = '50% 31.17%';
    let t = 0, v = 0, raf = 0;
    const pose = () => { beam.style.transform = `rotate(${t}rad)`; for (const [p, s] of [[pl, -1], [pr, 1]]) { const x = s * A * Math.cos(t), y = Y - s * A * Math.sin(t); place(p, x, y - 0.74, 1.38, 1.62); if (s < 0) { place(sack, x, y - 1.44 + 0.44, 0.913, 1); place(lbl, x, y - 1.44 + 0.36, 0.9, 0.6); } else for (const m of M) { const r = 0.185 * cb(m), hh = 2.62 * r; place(ws[m], x + spot[m][0], y - 1.44 + spot[m][1] + 1.22 * r, (hh * 260) / 340, hh); ws[m].style.display = on.has(m) ? '' : 'none'; } } };
    const sum = () => [...on].reduce((a, b) => a + b, 0), aim = () => Math.max(-0.17, Math.min(0.17, (sum() - goal) * 0.045));
    const tick = () => { v = v * 0.88 + (aim() - t) * 0.05; t += v; pose(); raf = stage.isConnected && (Math.abs(v) > 2e-4 || Math.abs(aim() - t) > 1e-3) ? requestAnimationFrame(tick) : 0; };
    const line = h('p', { class: 'k0-sum' }), tray = h('div', { class: 'k0-tray', role: 'group', 'aria-label': L('Weights', 'Гирьки') });
    const keys = M.map((m) => { const d = h('b', {}, '0'), im = K.img(`weight-${m}`); im.style.height = `${46 * cb(m)}%`; const b = h('button', { type: 'button', class: 'k0-w', 'aria-pressed': 'false', 'aria-label': L(`weight ${m}`, `гирька ${m}`) }, h('span', { class: 'pic' }, im), d); drag(b, m, () => flip(m), stage); b.d = d; tray.append(b); return b; });
    function flip(m) { if (on.has(m)) on.delete(m); else on.add(m); draw(); if (calm()) { t = aim(); pose(); } else if (!raf) raf = requestAnimationFrame(tick); }
    function draw() {
      M.forEach((m, i) => { const x = on.has(m); keys[i].classList.toggle('on', x); keys[i].setAttribute('aria-pressed', String(x)); keys[i].d.textContent = x ? '1' : '0'; });
      const s = sum(), p = [...on].sort((a, b) => b - a).join(' + '); line.textContent = s ? `${p}${on.size > 1 ? ` = ${s}` : ''} → ${bits(s, 4)}` : '0000';
      if (ctl.won) return; if (s === goal) ctl.win(); else if (s) ctl.note(s < goal ? L('Too light. The sack still goes down.', 'Маловато: мешочек перевешивает.') : L('Too heavy. The weights go down.', 'Многовато: гирьки перевешивают.'), 'bad'); else ctl.note('');
    }
    ctl.stage.append(stage, tray, line); t = aim(); pose(); draw();
  }
  // press = on/off; or pull a weight over to the balance
  function drag(b, m, act, target) {
    let from = null, ghost = null, moved = false; b.addEventListener('click', (e) => { if (moved) { moved = false; e.preventDefault(); return; } act(); });
    b.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; moved = false; });
    b.addEventListener('pointermove', (e) => { if (!from || b.classList.contains('on')) return; if (!ghost && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 8) { b.setPointerCapture(e.pointerId); moved = true; ghost = h('img', { src: src(`weight-${m}`), class: 'k0-ghost', alt: '' }); ghost.style.height = `${54 * cb(m)}px`; document.body.append(ghost); } if (ghost) { ghost.style.left = `${e.clientX}px`; ghost.style.top = `${e.clientY}px`; } });
    const end = (e) => { if (ghost) { ghost.remove(); ghost = null; const r = target.getBoundingClientRect(); if (e.type === 'pointerup' && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) act(); } from = null; }; b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
  }
  stepper(el, o, api, {
    title: L('Weigh the sack', 'Взвесь мешочек'),
    steps: [
      { say: L('The sack weighs 1. Press the smallest weight.', 'Мешочек весит 1. Нажми на самую маленькую гирьку.'), done: L('Balanced! The weight 1 is on the pan, so its digit is <b>1</b>.', 'Весы в равновесии! Гирька 1 стоит на чаше, поэтому под ней цифра <b>1</b>.'), enter: (c) => scale(c, 1) },
      { say: L('This sack weighs 3. There is no weight 3, so take two.', 'Этот мешочек весит 3. Гирьки 3 нет, возьми две.'), done: L('2 + 1 = 3. Written with digits: <b>0011</b>.', '2 + 1 = 3. В двоичной записи это <b>0011</b>.'), enter: (c) => scale(c, 3) },
      { say: L('Now 5.', 'Теперь мешочек весит 5.'), done: L('4 + 1 = 5: <b>0101</b>. The 8 and the 2 stay aside.', '4 + 1 = 5: <b>0101</b>. Гирьки 8 и 2 остались в стороне.'), enter: (c) => scale(c, 5) },
      { say: L('Now 11. Start with the heaviest weight.', 'Теперь мешочек весит 11. Начни с самой тяжёлой гирьки.'), done: L('8 + 2 + 1 = 11: <b>1011</b>.', '8 + 2 + 1 = 11: <b>1011</b>.'), enter: (c) => scale(c, 11) },
      { say: L('A sack without a number. Balance it, and the weights will tell you how heavy it is.', 'Мешочек без номера. Уравновесь его, и гирьки сами скажут, сколько он весит.'), done: L('8 + 4 + 1: the sack weighs <b>13</b>, in binary <b>1101</b>. No other set of weights would do.', '8 + 4 + 1: мешочек весит <b>13</b>, а в двоичной записи <b>1101</b>. Другой набор гирек не подошёл бы.'), enter: (c) => scale(c, 13, true) },
    ],
    bonus: (box) => {
      const f = K.field(L('Your age, your house number or your lucky number, from 0 to 255', 'Твой возраст, номер дома или любимое число, от 0 до 255'), { inputmode: 'numeric', maxlength: '3', value: '27' }), out = h('div', { class: 'k0-out', role: 'status' });
      const draw = () => { const n = Number(f.input.value.replace(/\D/g, '')); out.textContent = f.input.value.trim() && n <= 255 ? `${n} = ${terms(n)}\n${bits(n, 8).slice(0, 4)} ${bits(n, 8).slice(4)}` : L('A byte holds numbers from 0 to 255.', 'В байт помещаются числа от 0 до 255.'); };
      f.input.addEventListener('input', draw); draw(); box.append(h('p', {}, L('Your number, weighed with the eight weights of a byte.', 'Твоё число, записанное одним байтом: восемь гирек, восемь битов.')), f, out, K.copy(() => out.textContent));
    },
  });
}
