// Lesson 3. The coat check: letters have numbers, colours have three, four lamps have one hex sign. Bonus: a colour of one's own.
import { stepper, kit } from './k0-kit.js';
const HEX = '0123456789ABCDEF', hx = (v) => HEX[v >> 4] + HEX[v & 15];
export function mount(el, o, api) {
  const { h, L } = o, ru = o.lang === 'ru', K = kit(o), COL = ['red', 'green', 'blue', 'ochre', 'violet']; K.preload(...COL.map((c) => `coat-${c}`), 'tag', 'knob');
  // five coats; known = numbers that are already visible; press(i) answers a click
  const rail = (ctl, abc, known, press) => {
    const row = h('div', { class: 'k0-rail', role: 'group', 'aria-label': L('Coats', 'Пальто') }), coats = [...abc].map((c, i) => { const n = c.codePointAt(0), tag = h('span', { class: 'k0-no' }); const b = h('button', { type: 'button', class: 'k0-coat', onclick: () => { b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); press(i, n); } }, K.img(`coat-${COL[i]}`), h('span', { class: 'k0-let' }, c), tag); b.show = (yes) => { tag.textContent = yes ? String(n) : '?'; tag.classList.toggle('q', !yes); b.setAttribute('aria-label', yes ? L(`letter ${c}, hook ${n}`, `буква ${c}, номер ${n}`) : L(`letter ${c}`, `буква ${c}`)); }; b.show(known.includes(n)); return b; });
    row.append(...coats); ctl.stage.append(row); return coats;
  };
  // three dimmers; every dimmer has 17 positions: 0, 16, 32 … 240, 255
  const mixer = (stage, rgb, onchange, hex) => {
    const patch = h('div', { class: 'k0-patch', role: 'img', 'aria-label': L('The colour', 'Цвет') }), names = [L('red', 'красный'), L('green', 'зелёный'), L('blue', 'синий')], cols = ['#ff5a4d', '#4fe07a', '#5a9bff'];
    const knobs = rgb.map((_, i) => {
      const hand = h('i'), num = h('b'), hexn = h('em'); hand.style.setProperty('--c', cols[i]);
      const dial = h('div', { class: 'dial', role: 'slider', tabindex: '0', 'aria-label': names[i], 'aria-valuemin': '0', 'aria-valuemax': '255' }, K.img('knob'), hand);
      const set = (p, quiet) => { p = Math.max(0, Math.min(16, Math.round(p))); rgb[i] = Math.min(255, p * 16); hand.style.transform = `rotate(${40 + (p / 16) * 280}deg)`; num.textContent = String(rgb[i]); hexn.textContent = hex ? hx(rgb[i]) : ''; dial.setAttribute('aria-valuenow', String(rgb[i])); dial.setAttribute('aria-valuetext', hex ? `${rgb[i]}, ${hx(rgb[i])}` : String(rgb[i])); patch.style.background = `rgb(${rgb.join(',')})`; patch.style.boxShadow = `0 0 46px 6px rgba(${rgb.join(',')},.55)`; if (!quiet) onchange(rgb); };
      const pos = () => Math.round(rgb[i] / 16);
      dial.addEventListener('keydown', (e) => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 4, PageDown: -4, Home: -99, End: 99 }[e.key]; if (d) { e.preventDefault(); set(pos() + d); } });
      const turn = (e) => { const r = dial.getBoundingClientRect(); const a = (Math.atan2(r.left + r.width / 2 - e.clientX, e.clientY - r.top - r.height / 2) * 180 / Math.PI + 360) % 360; /* clockwise from the bottom */ const p = ((a - 40) / 280) * 16; if (p < -1.1 || p > 17.1) return; if (Math.abs(p - pos()) > 11 && e.type === 'pointermove') return; set(p); };
      dial.addEventListener('pointerdown', (e) => { dial.setPointerCapture(e.pointerId); dial.focus({ preventScroll: true }); turn(e); }); dial.addEventListener('pointermove', (e) => { if (dial.hasPointerCapture(e.pointerId)) turn(e); });
      const w = h('div', { class: 'k0-knob' }, h('span', {}, names[i]), dial, num, hexn); w.set = set; w.draw = () => set(pos(), true); return w;
    });
    stage.append(h('div', { class: 'k0-mix' }, patch, h('div', { class: 'k0-knobs' }, knobs))); knobs.forEach((k) => k.draw()); return knobs;
  };
  const WORD = ru ? { abc: 'АБВГД', word: 'ДВА' } : { abc: 'ABCDE', word: 'BED' };
  stepper(el, o, api, {
    title: L('The coat check', 'Номера букв и цветов'),
    steps: [
      { say: L('Hand in the letter A: press the red coat.', 'Какой номер у буквы A? Нажми на красное пальто.'), done: L('A hangs on hook <b>65</b>. The computer keeps this number, not the letter.', 'У буквы A номер <b>65</b>. Компьютер запомнит это число, а не букву.'),
        enter: (c) => { const k = rail(c, 'ABCDE', [], (i) => { if (i === 0) { k[0].show(true); c.win(); } else c.note(L('That is another coat. The A is on the red one.', 'Это другое пальто. Буква A — на красном.'), 'bad'); }); } },
      { say: L('The hooks go in order. Which letter hangs on hook 67?', 'Номера идут по порядку. У какой буквы номер 67? Нажми на неё.'), done: L('65 A, 66 B, 67 <b>C</b>.', '65 — A, 66 — B, 67 — <b>C</b>.'),
        enter: (c) => { const k = rail(c, 'ABCDE', [65], (i, n) => { k[i].show(true); if (n === 67) c.win(); else c.note(L(`That is hook ${n}. Count on from 65.`, `Это номер ${n}. Считай дальше от 65.`), 'bad'); }); } },
      { say: ru ? 'У русских букв номера больше: А — это 1040. Вот три номера. Нажми на буквы в том же порядке и прочитай слово.' : 'Somebody left three tags. Press the coats in this order and read the word.', done: ru ? 'Числа 1044, 1042, 1040 — это слово <b>ДВА</b>.' : 'The numbers 66, 69, 68 are the word <b>BED</b>.',
        enter: (c) => { let at = 0; const cells = [...WORD.word].map((x) => h('div', {}, h('span', {}, String(x.codePointAt(0))), h('b', {}, '·'))); c.stage.append(h('div', { class: 'k0-tags' }, cells)); const k = rail(c, WORD.abc, [...WORD.abc].map((x) => x.codePointAt(0)), (i) => { if (at >= 3) return; if (WORD.abc[i] === WORD.word[at]) { cells[at].lastChild.textContent = WORD.abc[i]; at++; c.note(''); if (at === 3) c.win(); } else c.note(L(`Look for the tag ${WORD.word.codePointAt(at)}.`, `Ищи номер ${WORD.word.codePointAt(at)}.`), 'bad'); }); void k; } },
      { say: L('Now a colour. It has three dimmers. Turn the red one up to 255.', 'Теперь цвет. Его задают три регулятора. Поверни красный до упора, до 255.'), done: L('Pure red: <b>255, 0, 0</b>. A colour is three numbers.', 'Чистый красный: <b>255, 0, 0</b>. Цвет — это три числа.'), enter: (c) => mixer(c.stage, [0, 0, 0], ([r, g, b]) => { if (r === 255 && !g && !b) c.win(); else if (g || b) c.note(L('Green and blue should stay at 0 for now.', 'Зелёный и синий пока оставь на нуле.')); }) },
      { say: L('Add green, up to 255 as well. What colour comes out?', 'Добавь зелёный, тоже до 255. Какой цвет получится?'), done: L('Yellow! Red light and green light together look yellow: <b>255, 255, 0</b>.', 'Жёлтый! Красный и зелёный свет вместе дают жёлтый: <b>255, 255, 0</b>.'), enter: (c) => mixer(c.stage, [255, 0, 0], ([r, g, b]) => { if (r === 255 && g === 255 && !b) c.win(); }) },
      { say: L('A short name for four lamps. They count up to 15, but there are only ten digits. After 9 come letters: A = 10, B = 11, C = 12. Light up 12.', 'Четыре лампочки можно записать одним знаком. Они считают до 15, а цифр всего десять, поэтому после 9 идут буквы: A = 10, B = 11, C = 12. Зажги 12.'), done: L('8 + 4 = 12, written <b>C</b>. This writing is called <b>hex</b>: one sign for four lamps.', '8 + 4 = 12, это записывают буквой <b>C</b>. Такая запись называется <b>hex</b>: один знак на четыре лампочки (четыре бита).'),
        enter: (c) => { const on = [0, 0, 0, 0], sum = h('p', { class: 'k0-sum', role: 'status' }), row = h('div', { class: 'k0-lamps small', role: 'group', 'aria-label': L('Four lamps', 'Четыре лампочки') }, [8, 4, 2, 1].map((p, i) => { const b = K.lamp({ label: L(`lamp worth ${p}`, `лампочка с весом ${p}`), price: p, press: () => { on[i] ^= 1; b.set(on[i]); draw(); } }); return b; })); const draw = () => { const v = on.reduce((a, x) => a * 2 + x, 0), t = [8, 4, 2, 1].filter((_, i) => on[i]).join(' + ') || '0'; sum.textContent = `${t.includes('+') ? `${t} = ${v}` : v} → ${HEX[v]}`; if (v === 12) c.win(); }; c.stage.append(row, sum); draw(); } },
      { say: L('A byte is eight lamps, so two signs: 255 is FF. Turn blue until it reads 80.', 'В байте восемь лампочек, значит, для него нужны два знака: 255 — это FF. Поворачивай синий регулятор, пока под ним не появится 80.'), done: L('A bright pink: <b>FF 00 80</b>. The hex number 80 is 8 × 16 = 128.', 'Ярко-розовый: <b>FF 00 80</b>. Число 80 в hex — это 8 × 16 = 128.'), enter: (c) => mixer(c.stage, [255, 0, 0], ([r, g, b]) => { if (r === 255 && !g && b === 128) c.win(); else if (r !== 255 || g) c.note(L('Leave red at FF and green at 00.', 'Красный оставь на FF, зелёный — на 00.')); }, true) },
    ],
    bonus: (box) => {
      const rgb = [128, 255, 208], name = K.field(L('What is your colour called?', 'Как называется твой цвет?'), { maxlength: '24', placeholder: L('sea at midnight', 'море в полночь') }), out = h('div', { class: 'k0-out', role: 'status' }), draw = () => { out.textContent = `${name.input.value || name.input.placeholder}\n${rgb.join(', ')}\n#${rgb.map(hx).join('')}`; };
      box.append(h('p', {}, L('Mix a colour of your own and give it a name. Designers write colours like this: the sign # and three pairs in hex.', 'Смешай свой цвет и дай ему имя. Дизайнеры записывают цвета так: знак # и три пары знаков в hex.'))); mixer(box, rgb, draw, true); name.input.addEventListener('input', draw); box.append(name, out, K.copy(() => out.textContent)); draw();
    },
  });
}
