// Lesson 1. From one lamp to eight patterns; every step is one small action. Bonus: the learner's own signal table.
import { stepper, kit, wait } from './k0-kit.js';
export function mount(el, o, api) {
  const { h, L } = o, K = kit(o); K.preload('lamp-0', 'lamp-1');
  // a row of n lamps; onchange gets the pattern as a string
  const lamps = (ctl, n, onchange, cls = '') => {
    const on = Array(n).fill(0); const row = h('div', { class: `k0-lamps ${cls}`, role: 'group', 'aria-label': L('Lamps', 'Лампочки') });
    on.forEach((_, i) => { const b = K.lamp({ label: L(`lamp ${i + 1}`, `лампочка ${i + 1}`), press: () => { on[i] ^= 1; b.set(on[i]); onchange(on.join('')); } }); row.append(b); });
    ctl.stage.append(row); return on;
  };
  const collect = (ctl, n) => {
    const all = 2 ** n, found = new Set(['0'.repeat(n)]); const shelf = h('ul', { class: 'k0-shelf', 'aria-label': L('Patterns found', 'Найденные комбинации') }), items = [...Array(all)].map(() => h('li', {}, '?')); shelf.append(...items); const sum = h('p', { class: 'k0-sum', role: 'status' });
    const draw = () => { [...found].forEach((p, i) => { items[i].className = 'got'; items[i].replaceChildren(p); }); sum.textContent = L(`found ${found.size} of ${all}`, `найдено ${found.size} из ${all}`); };
    lamps(ctl, n, (p) => { const old = found.has(p); found.add(p); draw(); if (found.size === all) ctl.win(); else ctl.note(old ? L(`${p} is already on the shelf.`, `${p} уже есть в списке.`) : L(`${p} is new!`, `${p} — новая!`)); }); ctl.stage.append(shelf, sum); draw();
  };
  stepper(el, o, api, {
    title: L('One lamp, two lamps, three lamps', 'Сколько комбинаций у лампочек'),
    steps: [
      { say: L('Press the lamp.', 'Нажми на лампочку.'), done: L('It is on, and the plate says <b>1</b>.', 'Лампочка горит, на табличке <b>1</b>.'), enter: (c) => lamps(c, 1, (p) => p === '1' && c.win()) },
      { say: L('Now switch it off again.', 'А теперь выключи её.'), done: L('Off is <b>0</b>. On or off, 1 or 0: this is one <b>bit</b>. One lamp has two patterns.', 'Не горит — <b>0</b>. Горит или нет, 1 или 0: это один <b>бит</b>. У одной лампочки два состояния.'), enter: (c) => { const on = lamps(c, 1, (p) => p === '0' && c.win()); on[0] = 1; c.stage.querySelector('.k0-lamp').set(1); } },
      { say: L('Two lamps. Find all their patterns. The first one, 00, is already on the shelf.', 'Теперь лампочек две. Найди все их комбинации. Первая, 00, уже в списке.'), done: L('Four patterns: 2 × 2.', 'Четыре комбинации: 2 × 2.'), enter: (c) => collect(c, 2) },
      { say: L('A third lamp is coming. How many patterns will three lamps have? Take a guess.', 'Сейчас добавится третья лампочка. Сколько комбинаций будет у трёх? Попробуй угадать.'), done: L('Yes, 8. While the new lamp is off, you have the four old patterns. When it is on, the same four again.', 'Да, 8. Пока новая лампочка не горит, у нас четыре старые комбинации. Когда горит, те же четыре ещё раз.'),
        enter: (c) => { const row = h('div', { class: 'k0-lamps small' }, [0, 0, 0].map(() => { const b = K.lamp({ label: '', press: () => {} }); b.disabled = true; return b; })); let n = 0; const spin = async () => { while (row.isConnected && !c.won) { n = (n + 1) % 8; [...row.children].forEach((b, i) => b.set((n >> (2 - i)) & 1)); await wait(900); if (matchMedia('(prefers-reduced-motion: reduce)').matches) break; } };
          c.stage.append(row, K.choices([['5', 5], ['6', 6], ['8', 8]], (v) => (v === 8 ? c.win() : c.note(v === 5 ? L('One lamp more is not one pattern more. The new lamp can be off or on for <b>each</b> of the four.', 'Новая лампочка добавляет не одну комбинацию. Она может гореть или не гореть при <b>каждой</b> из четырёх старых.') : L('A little more. For each of the four old patterns the new lamp can be off or on.', 'Чуть больше. При каждой из четырёх старых комбинаций новая лампочка может гореть или не гореть.'), 'bad')))); c.stage.lastChild.classList.add('mid'); setTimeout(spin, 50); } },
      { say: L('Check it: find all eight patterns of three lamps.', 'Проверь: найди все восемь комбинаций трёх лампочек.'), done: L('2, 4, 8 … Every new lamp doubles the number of patterns.', '2, 4, 8 … С каждой новой лампочкой комбинаций вдвое больше.'), enter: (c) => collect(c, 3) },
    ],
    bonus: (box) => {
      const hint = [L('all quiet', 'всё спокойно'), L('I am at home', 'я дома'), L('come and eat', 'иди есть'), L('do not disturb', 'не мешать')], pats = ['00', '01', '10', '11'];
      const f = pats.map((p, i) => K.field(p, { maxlength: '40', placeholder: hint[i], 'aria-label': L(`Meaning of ${p}`, `Что значит ${p}`) }));
      f.forEach((w, i) => w.firstChild.replaceChildren(K.dotsRow(pats[i]), ` ${pats[i]}`));
      box.append(h('p', {}, L('Two lamps in your window, four secret signals. Write what each one means and give the list to a friend.', 'Двумя лампочками в окне можно подать четыре тайных сигнала. Напиши, что значит каждый, и отдай список другу.')), ...f,
        K.copy(() => pats.map((p, i) => `${p} — ${f[i].input.value || hint[i]}`).join('\n')));
    },
  });
}
