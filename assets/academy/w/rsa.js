// Toy RSA with tiny primes: encrypt with (n, e), decrypt with d, see the clock of remainders.
export function mount(el, o, api) {
  const { h, L } = o;
  const { p, q, e } = o; const n = p * q, phi = (p - 1) * (q - 1);
  const egcd = (a, b) => (b === 0 ? [a, 1, 0] : (([g, x, y]) => [g, y, x - Math.floor(a / b) * y])(egcd(b, a % b)));
  const d = ((egcd(e, phi)[1] % phi) + phi) % phi;
  const pow = (b, x, m) => { let r = 1n, B = BigInt(b) % BigInt(m), X = BigInt(x), M = BigInt(m); while (X > 0n) { if (X & 1n) r = (r * B) % M; B = (B * B) % M; X >>= 1n; } return Number(r); };
  const m = h('input', { class: 'ac-input', value: '42', inputmode: 'numeric', 'aria-label': L('Message number', 'Число-сообщение') });
  const out = h('div', { class: 'w-mono' });
  const cv = h('canvas', { class: 'w-canvas', width: '420', height: '420', style: 'max-width:420px', role: 'img', 'aria-label': L('Clock of remainders modulo n', 'Циферблат остатков по модулю n') });
  const goal = h('p', { class: 'w-goal' }, L('Goal: encrypt a number, then decrypt it back with the private key d.', 'Цель: зашифруй число и расшифруй его обратно закрытым ключом d.'));
  let enc = null;
  const encB = h('button', { type: 'button', class: 'btn', onclick: () => { const x = clamp(); enc = { m: x, c: pow(x, e, n) }; draw(); } }, L('Encrypt', 'Зашифровать'));
  const decB = h('button', { type: 'button', class: 'btn ghost', onclick: () => { if (!enc) return; const back = pow(enc.c, d, n); enc.back = back; draw(); if (back === enc.m && !api.isSolved()) { goal.classList.add('ok'); goal.textContent = L(`${enc.c}^${d} mod ${n} = ${back}: the message is back.`, `${enc.c}^${d} mod ${n} = ${back}: сообщение вернулось.`); api.solved(); } } }, L('Decrypt', 'Расшифровать'));
  el.append(h('p', { class: 'w-title' }, L(`Keys: p=${p}, q=${q} → n=${n}, φ=${phi}, public e=${e}, private d=${d}`, `Ключи: p=${p}, q=${q} → n=${n}, φ=${phi}, открытый e=${e}, закрытый d=${d}`)), h('div', { class: 'w-row' }, m, encB, decB), out, cv, goal);
  function clamp() { const v = Math.max(0, Math.min(n - 1, Math.floor(Number(m.value) || 0))); m.value = String(v); return v; }
  function draw() {
    out.textContent = enc ? `c = ${enc.m}^${e} mod ${n} = ${enc.c}` + (enc.back != null ? `    m = ${enc.c}^${d} mod ${n} = ${enc.back}` : '') : L(`Pick a number below ${n}.`, `Выбери число меньше ${n}.`);
    const g = cv.getContext('2d'); g.fillStyle = '#110b24'; g.fillRect(0, 0, 420, 420);
    const R = 180, cx = 210, cy = 210;
    g.strokeStyle = '#2a1a53'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
    const at = (k) => [cx + R * Math.sin((2 * Math.PI * k) / n), cy - R * Math.cos((2 * Math.PI * k) / n)];
    for (let k = 0; k < n; k++) { const [x, y] = at(k); g.fillStyle = '#4c3a7a'; g.fillRect(x - 1.5, y - 1.5, 3, 3); }
    if (enc) {
      // the path of repeated multiplication: m, m², m³ … mod n
      g.strokeStyle = 'rgba(167,139,250,.7)'; g.beginPath(); let v = enc.m % n; let [x0, y0] = at(v); g.moveTo(x0, y0);
      for (let i = 2; i <= e; i++) { v = (v * enc.m) % n; const [x, y] = at(v); g.lineTo(x, y); }
      g.stroke();
      for (const [k, col] of [[enc.m, '#ffd166'], [enc.c, '#ef476f']].concat(enc.back != null ? [[enc.back, '#06d6a0']] : [])) { const [x, y] = at(k); g.fillStyle = col; g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill(); g.fillText(String(k), x + 10, y - 10); }
    }
  }
  draw();
}
