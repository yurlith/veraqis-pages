// Lesson 1: a brass letter wheel. Turn the inner ring by the key, lock CAT, then open a friend's note.
import { bench, svg, EN, RU, shiftText, wait, buzz } from './c0-kit.js';
export function mount(el, o, api) {
  const { h, L } = o, ru = o.lang === 'ru', abc = ru ? RU : EN, N = abc.length, ui = bench(el, o, api, 4); ui.redo = () => mount(el, o, api);
  let key = 0, want = 1, free = true, turn = 0;
  const ring = (R, size) => { const s = svg('svg', { viewBox: '-100 -100 200 200', 'aria-hidden': 'true' }), gs = [...abc].map((c, i) => svg('g', { transform: `rotate(${(i * 360) / N}) translate(0 ${-R})` }, svg('circle', { r: size * 0.72 }), svg('text', { 'font-size': size, text: c }))); s.append(...gs); return [s, gs]; };
  const [outS, outG] = ring(84.5, ru ? 11 : 12.5), [inS, inG] = ring(76, ru ? 11.5 : 13.5);
  const inner = h('div', { class: 'c0-inner', role: 'slider', tabindex: '0', 'aria-label': L('Inner ring: the key', 'Внутреннее кольцо: ключ'), 'aria-valuemin': '0', 'aria-valuemax': String(N - 1) }, ui.img('wheel-in'), inS);
  const wheel = h('div', { class: 'c0-wheel' }, ui.img('wheel-out'), outS, inner), tag = h('p', { class: 'c0-tag' }), tiles = h('div', { class: 'c0-tiles' }), box = ui.img('box-open', ''), right = h('div', { class: 'c0-col' }, tag, tiles, h('div', { class: 'c0-boxed' }, box));
  ui.stage.append(wheel, right);
  const light = (a = -1, b = -1) => { outG.forEach((x, i) => x.classList.toggle('hot', i === a)); inG.forEach((x, i) => x.classList.toggle('hot', i === b)); };
  const show = () => { inS.style.transform = `rotate(${(-turn * 360) / N}deg)`; inner.setAttribute('aria-valuenow', String(key)); inner.setAttribute('aria-valuetext', L(`key ${key}: A becomes ${abc[key]}`, `ключ ${key}: А превращается в ${abc[key]}`)); tag.innerHTML = ''; tag.append(L('key ', 'ключ '), h('b', {}, String(key)), ` · ${abc[0]} → ${abc[key]}`); };
  const set = (t) => { if (!free) return; const was = key; turn = t; key = ((Math.round(t) % N) + N) % N; if (key !== was) buzz(6); show(); if (free && Number.isInteger(t) && key === want) hit(); };
  let hit = () => {}, a0 = null, t0 = 0; const ang = (e) => { const r = inner.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); };
  inner.addEventListener('pointerdown', (e) => { if (!free) return; a0 = ang(e); t0 = turn; inner.setPointerCapture(e.pointerId); inner.classList.add('drag'); });
  inner.addEventListener('pointermove', (e) => { if (a0 == null) return; const a = ang(e); let d = a - a0; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; a0 = a; t0 -= (d * N) / (2 * Math.PI); turn = t0; key = ((Math.round(turn) % N) + N) % N; show(); });
  const up = () => { if (a0 == null) return; a0 = null; inner.classList.remove('drag'); set(Math.round(turn)); }; inner.addEventListener('pointerup', up); inner.addEventListener('pointercancel', up);
  inner.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); set(Math.round(turn) + d); } });
  const plusMinus = () => [ui.btn('−1', () => set(Math.round(turn) - 1)), ui.btn('+1', () => set(Math.round(turn) + 1), 'c0-go')].map((b, i) => { b.setAttribute('aria-label', i ? L('One step forward', 'На шаг вперёд') : L('One step back', 'На шаг назад')); return b; });
  function letters(word, k, then) {      // tap every letter: forward (k > 0) reads outside → inside, backward the other way
    free = false; inner.classList.add('off'); let left = word.length; ui.use();
    tiles.replaceChildren(...[...word].map((c, i) => { const b = h('button', { type: 'button', class: 'c0-tile' + (i ? '' : ' c0-go'), 'aria-label': L(`Letter ${c}`, `Буква ${c}`), onclick: () => { const d = shiftText(c, k, abc), out = k > 0 ? c : d, inn = k > 0 ? d : c; light(abc.indexOf(out), abc.indexOf(inn)); b.textContent = d; b.disabled = true; b.classList.remove('c0-go'); b.classList.add('done'); b.setAttribute('aria-label', `${c} → ${d}`); ui.ok(`${c} → ${d}`); const nx = tiles.querySelector('button:not(:disabled)'); if (nx) { nx.classList.add('c0-go'); nx.focus({ preventScroll: true }); } if (!--left) then(); } }, c); return b; }));
  }
  const first = ru ? 'КОТ' : 'CAT', friend = ru ? 'ПРИВЕТ' : 'HELLO', secret = shiftText(friend, 3, abc);
  tiles.append(...[...first].map((c) => h('span', { class: 'c0-tile', style: 'display:grid;place-items:center;cursor:default' }, c)));
  ui.step(1, L('Press the button. The inner ring moves by one step.', 'Нажми кнопку. Внутреннее кольцо повернётся на один шаг.')); ui.use(ui.btn(L('Turn by one step', 'Повернуть на шаг'), () => set(Math.round(turn) + 1), 'c0-go')); show();
  hit = () => {
    ui.ok(L(`${abc[0]} now stands above ${abc[1]}. This is the key 1.`, `Теперь под ${abc[0]} стоит ${abc[1]}. Это ключ 1.`)); ui.step(2, L(`Tap the letters of the note ${first} one by one.`, `Нажми по очереди на буквы записки ${first}.`)); hit = () => {};
    letters(first, 1, async () => { await wait(600); box.src = box.src.replace('box-open', 'box-shut'); ui.ok(L(`${first} → ${shiftText(first, 1, abc)}. The note is locked.`, `${first} → ${shiftText(first, 1, abc)}. Записка зашифрована.`));
      ui.step(3, L('A box from a friend has arrived. The tag says: key 3. Turn the wheel to 3.', 'Пришла коробка от друга. На бирке написано: ключ 3. Поверни колесо на 3.')); light(); tiles.replaceChildren(h('span', { class: 'c0-chip' }, L('key 3', 'ключ 3'))); want = 3; free = true; inner.classList.remove('off'); ui.use(...plusMinus());
      hit = () => { ui.step(4, L('Tap the letters. Find each one on the inner ring and read the letter above it.', 'Нажимай на буквы записки. Каждую ищем на внутреннем кольце, а настоящая стоит прямо над ней.')); ui.ok(L('The wheel is set to the key 3.', 'Колесо стоит на ключе 3.')); box.src = box.src.replace('box-shut', 'box-open'); letters(secret, -3, () => { ui.finish(L(`The note says: ${friend}.`, `Расшифрованная записка: ${friend}.`), L('You have locked one note and opened another. That is a cipher.', 'Одну записку удалось зашифровать, другую расшифровать. Это и есть шифр.')); }); }; });
  };
  ui.bonus(L('Your own secret note', 'Своя секретная записка'), L('Write a few words and choose a key. Send the locked text to a friend, and tell them the key in person.', 'Напиши несколько слов и выбери ключ. Зашифрованный текст отправь другу сообщением, а ключ скажи при встрече.'), (x) => {
    const inp = h('input', { type: 'text', maxlength: '40', value: ru ? 'ЖДУ У РЕКИ' : 'MEET ME' }), k = h('input', { type: 'range', min: '1', max: String(N - 1), value: '5' }), kv = h('b', { class: 'c0-num' }), out = ui.out(() => { kv.textContent = k.value; return shiftText(inp.value.toUpperCase(), Number(k.value), abc); }); inp.addEventListener('input', out.draw); k.addEventListener('input', out.draw);
    x.append(h('div', { class: 'c0-form' }, h('label', {}, L('Your note', 'Твоя записка'), inp), h('label', {}, h('span', {}, L('Key: ', 'Ключ: '), kv), k)), ...out.nodes);
  });
}
