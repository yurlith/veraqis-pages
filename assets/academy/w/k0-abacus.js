// Lesson 5. The binary abacus: a rod has room for one bead, a pair is traded for one bead on the next rod to the left.
import { stepper, kit, wait, bits } from './k0-kit.js';
export function mount(el, o, api) {
  const { h, L } = o, K = kit(o); K.preload('abacus', 'bead-red', 'bead-blue', 'bead-brass', 'bead-wood');
  const X = (i) => 50 + (2 - i) * 16.9, yB = (k) => 80.9 - 8.09 * k, yT = (k) => 16.75 + 8.09 * k;       // rod i is worth 2^i
  function abacus(stage, onpress) {
    const st = [[], [], [], [], []], box = h('div', { class: 'k0-aba' }, K.img('abacus')), digits = [...Array(5)].map(() => h('b')), rods = []; let busy = false;
    const bead = (kind, i, top) => { const b = h('span', { class: 'k0-bead' }, K.img(`bead-${kind}`)); b.style.left = `${X(i)}%`; b.style.top = `${top}%`; return b; };
    for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) box.append(bead('wood', i, yT(k)));
    for (let i = 4; i >= 0; i--) { const r = h('button', { type: 'button', class: 'k0-rod', onclick: () => { if (!busy) onpress(i); } }); r.style.left = `${X(i)}%`; rods[i] = r; }
    const row = h('div', { class: 'k0-digits', 'aria-hidden': 'true' }, [4, 3, 2, 1, 0].map((i) => digits[i])), sum = h('p', { class: 'k0-sum', role: 'status' });
    const A = { st, value: () => st.reduce((a, s, i) => a + s.length * 2 ** i, 0), tidy: () => st.every((s) => s.length < 2),
      draw() { st.forEach((s, i) => { digits[i].textContent = String(s.length); digits[i].className = s.length > 1 ? 'two' : ''; rods[i].classList.toggle('full', s.length > 1); rods[i].setAttribute('aria-label', L(`rod ${2 ** i}, beads: ${s.length}`, `спица ${2 ** i}, косточек: ${s.length}`)); s.forEach((b, k) => { b.style.left = `${X(i)}%`; b.style.top = `${yB(k)}%`; }); }); sum.textContent = A.tidy() ? `${bits(A.value(), 5).replace(/^0+(?=.)/, '')} = ${A.value()}` : L(`still ${A.value()}, but not tidy yet`, `всего ${A.value()}, но пары ещё не убраны`); },
      async drop(i, kind) { const b = bead(kind, i, 38); b.style.opacity = '0'; st[i].push(b); box.insertBefore(b, rods[4]); await wait(30); b.style.opacity = '1'; A.draw(); },
      async trade(i) { busy = true; const [a, b] = st[i].splice(0, 2); a.firstChild.src = a.firstChild.src.replace(/bead-\w+/, 'bead-brass'); b.style.opacity = '0'; a.style.top = '52%'; await wait(200); if (i < 4) { a.style.left = `${X(i + 1)}%`; await wait(240); st[i + 1].push(a); } else a.remove(); b.remove(); A.draw(); await wait(200); busy = false; },
      async pour(p, q) { busy = true; for (const [n, kind] of [[p, 'red'], [q, 'blue']]) { for (let i = 0; i < 5; i++) if ((n >> i) & 1) await A.drop(i, kind); await wait(320); } busy = false; },
      clear() { st.forEach((s) => s.splice(0).forEach((b) => b.remove())); A.draw(); }, set busy(v) { busy = v; }, get busy() { return busy; } };
    box.append(...[4, 3, 2, 1, 0].map((i) => rods[i])); stage.append(box, row, sum); A.draw(); return A;
  }
  const press = (A, c) => async (i) => { if (A.st[i].length < 2) { c.note(A.tidy() ? '' : L('This rod is fine. Look for a rod with two beads.', 'С этой спицей всё в порядке. Ищи ту, где две косточки.')); return; } await A.trade(i); if (A.tidy()) c.win(); else c.note(L('A pair is gone, one bead has moved to the left. Is there another pair?', 'Пара ушла, одна косточка встала левее. Есть ли ещё пара?')); };
  const add = (p, q, say, done) => ({ say, done, enter: (c) => { let go = null; const A = abacus(c.stage, (i) => go(i)); go = press(A, c); A.pour(p, q); } });
  stepper(el, o, api, {
    title: L('An abacus with room for one bead', 'Двоичные счёты: на спице одна косточка'),
    steps: [
      { say: L('Press the rod “1”, the one on the right.', 'Нажми на самую правую спицу, «1».'), done: L('One bead on the rod 1. The abacus shows <b>1</b>.', 'Одна косточка на спице 1. Счёты показывают <b>1</b>.'), enter: (c) => { const A = abacus(c.stage, async (i) => { if (i || A.st[0].length) { c.note(L('Take the rod with the plate 1.', 'Нужна спица с табличкой 1, самая правая.')); return; } await A.drop(0, 'red'); c.win(); }); } },
      { say: L('Drop one more bead on the same rod.', 'Опусти на ту же спицу ещё одну косточку: нажми на неё снова.'), done: L('Two beads, but a rod has room for only one. Something has to go.', 'Косточек две, а место есть только для одной. Что-то придётся убрать.'), enter: (c) => { const A = abacus(c.stage, async (i) => { if (i || A.st[0].length > 1) return; await A.drop(0, 'red'); c.win(); }); A.drop(0, 'red'); } },
      { say: L('Press the pair. Two beads go, and one bead moves to the next rod.', 'Нажми на пару. Две косточки уйдут, а одна встанет на соседнюю спицу.'), done: L('1 + 1 = <b>10</b>: one two and no ones. The bead that moved is the <b>carry</b>.', '1 + 1 = <b>10</b>: одна двойка и ни одной единицы. Косточка, которая перешла, — это <b>перенос</b>.'), enter: (c) => { let go; const A = abacus(c.stage, (i) => go(i)); go = press(A, c); A.pour(1, 1); } },
      add(3, 1, L('3 (red) and 1 (blue) are poured together. Trade pairs until no rod has two beads.', 'Складываем 3 (красные косточки) и 1 (синяя). Нажимай на пары, пока они не закончатся.'), L('3 + 1 = 4: <b>100</b>. One carry has pushed the next one.', '3 + 1 = 4: <b>100</b>. Один перенос потянул за собой другой.')),
      add(6, 7, L('Now 6 + 7. The order of the trades does not matter.', 'Теперь сложи 6 + 7. Пары можно убирать в любом порядке.'), L('6 + 7 = 13: <b>1101</b>. The number stayed the same all the time, only the beads were tidied up.', '6 + 7 = 13: <b>1101</b>. Сумма всё время была одной и той же, просто косточки разложили по местам.')),
      add(15, 1, L('The last one: 15 + 1. Watch how far one bead can travel.', 'Последний пример: 15 + 1. Посмотри, как далеко уйдёт одна косточка.'), L('One bead ran through the whole abacus: <b>10000</b> = 16.', 'Перенос прошёл через все спицы: <b>10000</b> = 16.')),
    ],
    bonus: (box) => {
      const a = K.count(L('first', 'первое'), 9, 0, 15), b = K.count(L('second', 'второе'), 14, 0, 15), out = h('div', { class: 'k0-out', role: 'status' }), stage = h('div');
      const write = () => { const p = a.get(), q = b.get(); out.textContent = `  ${bits(p, 5)}   ${p}\n+ ${bits(q, 5)}   ${q}\n= ${bits(p + q, 5)}   ${p + q}`; };
      const run = K.btn(L('Pour and add', 'Сложить'), async () => { if (A.busy) return; run.disabled = true; A.clear(); out.textContent = ''; await A.pour(a.get(), b.get()); for (let i = 0; i < 5; i++) while (A.st[i].length > 1) await A.trade(i); write(); run.disabled = false; }, 'pri');
      box.append(h('p', {}, L('Your own sum. Take your age or the day of a birthday, up to 15 each, and let the abacus trade by itself.', 'Придумай свой пример: выбери два числа до 15, а пары счёты уберут сами.')), h('div', { class: 'k0-row' }, a, b, run), stage, out, K.copy(() => out.textContent)); const A = abacus(stage, () => {});
    },
  });
}
