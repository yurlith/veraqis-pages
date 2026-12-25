// Scene 1: a secret number, a public point, and the way back.
import { L, num, plural, h, s, go, alt, say, pick, slider, tile, animate } from './ui.js';
import { CURVES, forwardSteps, same } from './curve.js';
import { key, setKey } from './key.js';

const S = 400, PAD = 14;
export function mount(el) {
  let stop = () => {}, hops = [], made = false;
  const svg = s('svg', { viewBox: `0 0 ${S} ${S}`, role: 'img', class: 'qk-grid' });
  const msg = say(L('Pick a secret number, then press the button.', 'Выбери секретное число и нажми кнопку.'));
  const make = go(L('Make the public key', 'Получить открытый ключ'), forward), back = alt(L('Now go back by guessing', 'А теперь обратно — перебором'), guess, { disabled: true });
  const sec = slider({ label: L('Your secret number', 'Твоё секретное число'), min: 1, max: key.curve.r - 1, value: key.d, format: (v) => num(v), oninput: (d) => { setKey({ d }, 's1'); reset(); } });
  const size = pick(L('Key size', 'Размер ключа'), CURVES.map((c) => [c.id, `${c.bits} ${L('bits', plural(c.bits, 'бит', 'бита', 'бит'))}`]), key.curve.id, (id) => { setKey({ curve: id }, 's1'); sec.set(key.d, { max: key.curve.r - 1 }); reset(); });
  const t1 = tile(L('Forward: steps a wallet needs', 'Туда: шагов нужно кошельку')), t2 = tile(L('Back: guesses a thief needs', 'Обратно: попыток нужно вору'));
  el.append(size, h('div', { class: 'qk-two' }, h('figure', { class: 'qk-fig' }, svg, h('figcaption', {}, L('Every dot is a point that fits the equation. P is the common starting point.', 'Каждая точка подходит под уравнение. P — общая для всех стартовая точка.'))),
    h('div', { class: 'qk-side' }, sec, h('div', { class: 'qk-row' }, make, back), msg, h('div', { class: 'qk-tiles' }, t1, t2))));

  let at, R, trail, you, thief, thiefTrail;
  function reset() {
    stop(); made = false; back.disabled = true; t1.set('–'); t2.set('–');
    const { curve } = key, { p } = curve, cell = (S - 2 * PAD) / (p - 1);
    at = ([x, y]) => [PAD + x * cell, S - PAD - y * cell];
    R = Math.max(2.7, Math.min(9, cell * 0.42));
    const grid = s('g', { class: 'lines' });
    if (p < 50) for (let i = 0; i < p; i++) { const q = PAD + i * cell; grid.append(s('path', { d: `M${q} ${PAD}V${S - PAD}M${PAD} ${q}H${S - PAD}` })); }
    trail = s('polyline', { class: 'trail' }); thiefTrail = s('polyline', { class: 'trail thief' });
    you = s('g', { class: 'mark you', visibility: 'hidden' }); thief = s('g', { class: 'mark thief', visibility: 'hidden' });
    svg.replaceChildren(grid, s('g', { class: 'dots' }, curve.pts.slice(1).map((A) => { const [x, y] = at(A); return s('circle', { cx: x, cy: y, r: R }, s('title', {}, `(${A[0]}, ${A[1]})`)); })), trail, thiefTrail, mark(s('g', { class: 'mark start' }), curve.G, 'P'), you, thief);
    svg.setAttribute('aria-label', L(`Grid of ${curve.p} by ${curve.p} cells with the ${curve.r - 1} points of the curve y² = x³ + 7.`, `Сетка ${curve.p} на ${curve.p} клеток и ${curve.r - 1} ${plural(curve.r - 1, 'точка', 'точки', 'точек')} кривой y² = x³ + 7.`));
    hops = curve.chain(curve.r);
    msg.textContent = L('Pick a secret number, then press the button.', 'Выбери секретное число и нажми кнопку.');
  }
  function mark(g, A, text, below) {
    const [x, y] = at(A), w = 16 + text.length * 7.4, left = x > S - w - 14, up = below ? y > S - 34 : y > 34;
    g.replaceChildren(s('circle', { cx: x, cy: y, r: Math.max(7.5, R + 2) }));
    if (text) { const bx = left ? x - w - 10 : x + 10, by = up ? y - 29 : y + 9; g.append(s('rect', { x: bx, y: by, width: w, height: 21, rx: 6 }), s('text', { x: bx + w / 2, y: by + 15, 'text-anchor': 'middle' }, text)); }
    g.setAttribute('visibility', 'visible');
    return g;
  }
  const path = (n) => hops.slice(1, n + 1).map((A) => at(A).map((v) => v.toFixed(1)).join(',')).join(' ');
  function forward() {
    stop(); reset();
    const { d } = key, Q = hops[d];
    make.disabled = true;
    stop = animate(Math.min(2200, 250 + d * 90), (k) => { const n = Math.max(1, Math.round(k * d)); trail.setAttribute('points', path(n)); mark(you, hops[n], n === d ? L('your public key', 'открытый ключ') : ''); }, () => {
      make.disabled = false; made = true; back.disabled = false;
      t1.set(num(forwardSteps(d)));
      msg.textContent = L(`Secret ${num(d)} leads to the point (${Q[0]}, ${Q[1]}). Anyone may see this point; the number stays with you.`, `Секрет ${num(d)} привёл в точку (${Q[0]}, ${Q[1]}). Эту точку может видеть кто угодно, а число остаётся у тебя.`);
    });
  }
  function guess() {
    if (!made) return;
    stop(); back.disabled = true; trail.setAttribute('points', ''); // the thief sees the point, not the way there
    const { d, curve } = key, Q = curve.mul(d);
    let found = 1; while (!same(hops[found], Q)) found++;     // the thief only compares points, he never reads d
    stop = animate(Math.min(5000, 400 + found * 110), (k) => { const n = Math.max(1, Math.round(k * found)); thiefTrail.setAttribute('points', path(n)); mark(thief, hops[n], num(n), true); t2.set(num(n)); }, () => {
      back.disabled = false;
      msg.textContent = L(`Found after ${num(found)} ${found === 1 ? 'guess' : 'guesses'}, because this key is tiny. A real key has about 2²⁵⁶ possibilities, a number with 78 digits.`, `Найдено за ${num(found)} ${plural(found, 'попытку', 'попытки', 'попыток')}: ключ крошечный. У настоящего около 2²⁵⁶ вариантов — это число из 78 цифр.`);
    });
  }
  key.addEventListener('key', (e) => { if (e.detail === 's1') return; size.set(key.curve.id); sec.set(key.d, { max: key.curve.r - 1 }); reset(); });
  reset();
}
