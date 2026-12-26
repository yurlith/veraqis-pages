// Lesson 7: three mirrors that turn the arrow. X swaps 0 and 1, H goes halfway, Z turns the 1 into −1.
import { bench } from './c0-kit.js';
import { dial, h, css } from './q0-kit.js';
export function mount(el, o, api) {
  css(); const { L } = o, ui = bench(el, o, api, 5); ui.redo = () => mount(el, o, api); let step = 1, busy = false, path = []; const d = dial(L, { deg: 0, minus: true }), t = h('p', { class: 'q0-big' }), p = h('p', { class: 'q0-sum' }); ui.stage.append(h('div', { class: 'q0-col' }, d.el, t, p));
  const near = (x) => Math.abs(d.deg - x) < 1, show = () => { t.textContent = near(-45) ? L('halfway, but on the minus side', 'посередине, но со знаком минус') : near(-90) ? L('surely 1, with a minus', 'точно 1, но с минусом') : d.words(); p.textContent = path.join(' → '); };
  const press = (m) => async () => { if (busy) return; busy = true; path.push(m); if (path.length > 9) path = path.slice(-9); await d.mirror(m); show(); busy = false; check(m); };
  const X = ui.btn('X', press('X')), H = ui.btn('H', press('H')), Z = ui.btn('Z', press('Z')), back = ui.btn(L('back to 0', 'вернуть на 0'), () => { if (busy) return; path = []; d.set(0); show(); }); const only = (...b) => ui.use(...b); show();
  ui.step(1, L('Press X. This mirror stands exactly between the 0 and the 1.', 'Нажми X. Это зеркало стоит ровно между нулём и единицей.')); only(X);
  function check() {
    if (step === 1) { step = 2; ui.ok(L('The 0 became a 1. X is the ordinary “flip over”.', 'Ноль стал единицей. X — это обычное «переверни».')); ui.step(2, L('Press X once more.', 'Нажми X ещё раз.')); }
    else if (step === 2) { step = 3; ui.ok(L('Back again. Every mirror looked at twice changes nothing.', 'Всё вернулось. Два раза в одно зеркало — и ничего не изменилось.')); path = []; show(); ui.step(3, L('Now the mirror H. Press it once and look, then a second time.', 'Теперь зеркало H. Нажми один раз, посмотри, потом второй.')); only(H); }
    else if (step === 3 && path.length === 1) ui.no(L('Halfway: a spinning coin. And now again.', 'Посередине: крутящаяся монета. А теперь ещё раз.'));
    else if (step === 3 && path.length >= 2) { step = 4; ui.ok(L('Surely 0 again! A real coin spun twice would still be a surprise. The arrow remembers.', 'Снова точно 0! Обычная монета, закрученная дважды, осталась бы сюрпризом. А стрелка помнит.')); path = []; show(); ui.step(4, L('Press H, then Z. Z swaps right and left.', 'Нажми H, потом Z. Зеркало Z меняет местами право и лево.')); only(H, Z, back); }
    else if (step === 4 && near(-45)) { step = 5; ui.ok(L('The tiles are the same, 50 and 50. A look would not notice anything. But the arrow points to the minus side.', 'Плиток столько же, 50 и 50. Взгляд ничего бы не заметил. Но стрелка смотрит в сторону минуса.')); path = []; d.set(0); show(); ui.step(5, L('A riddle: get from 0 to a sure 1, but only with H and Z. X is broken.', 'Загадка: попади из 0 в точную единицу, но только с помощью H и Z. X сломан.')); only(H, Z, back); }
    else if (step === 5 && near(90)) ui.finish(L('H, Z, H: halfway, over to the minus, and back. The minus nobody could see decided the end.', 'H, Z, H: на середину, на сторону минуса и обратно. Минус, которого никто не видел, решил всё.'), L('These mirrors are called gates. Quantum programs are made of them.', 'Такие зеркала называют вентилями. Из них собраны квантовые программы.'));
  }
}
