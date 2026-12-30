// SHA-256 avalanche: change one character, watch about half of the 256 bits change.
export function mount(el, o, api) {
  const { h, L } = o;
  const a = h('input', { class: 'ac-input', value: o.text, 'aria-label': L('Text A', 'Текст A') });
  const b = h('input', { class: 'ac-input', value: o.text, 'aria-label': L('Text B', 'Текст B') });
  const ha = h('p', { class: 'w-hex' }), hb = h('p', { class: 'w-hex' });
  const cv = h('canvas', { class: 'w-canvas', width: '512', height: '256', style: 'max-width:512px', role: 'img', 'aria-label': L('256 bits: changed bits light up', '256 битов: изменившиеся подсвечены') });
  const info = h('p', { class: 'w-mono' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: change exactly one character in text B and see how much of the fingerprint changes.', 'Цель: измени ровно один символ в тексте B и посмотри, какая часть хеша изменится.'));
  el.append(h('p', { class: 'w-title' }, 'SHA-256'), h('p', { class: 'w-small' }, 'A'), a, ha, h('p', { class: 'w-small' }, 'B'), b, hb, cv, info, goal);
  const dig = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const hx = (u) => [...u].map((x) => x.toString(16).padStart(2, '0')).join('');
  function oneCharApart(x, y) {
    const p = [...x], q = [...y];
    if (p.length === q.length) return p.filter((c, i) => c !== q[i]).length === 1;
    const [s, l] = p.length < q.length ? [p, q] : [q, p];
    if (l.length - s.length !== 1) return false;
    for (let i = 0; i < l.length; i++) if (l.slice(0, i).concat(l.slice(i + 1)).join('') === s.join('')) return true;
    return false;
  }
  async function draw() {
    const [da, db] = await Promise.all([dig(a.value), dig(b.value)]);
    ha.textContent = hx(da); hb.textContent = hx(db);
    const g = cv.getContext('2d'); g.fillStyle = '#110b24'; g.fillRect(0, 0, 512, 256);
    let diff = 0;
    for (let i = 0; i < 256; i++) { const bit = (x) => (x[i >> 3] >> (7 - (i & 7))) & 1; const d = bit(da) !== bit(db); diff += d; g.fillStyle = d ? '#a78bfa' : '#2a1a53'; g.fillRect((i % 32) * 16 + 1, Math.floor(i / 32) * 32 + 1, 14, 30); }
    info.textContent = L(`${diff} of 256 bits differ`, `Отличается ${diff} из 256 битов`);
    if (oneCharApart(a.value, b.value) && diff > 64) { goal.classList.add('ok'); goal.textContent = L(`One character changed → ${diff} bits changed. Nothing in the hash tells you which character, or how close the texts are.`, `Изменился один символ → изменилось ${diff} битов. По хешу не понять, какой символ изменился и насколько тексты похожи.`); if (!api.isSolved()) api.solved(); }
  }
  a.addEventListener('input', draw); b.addEventListener('input', draw);
  draw();
}
