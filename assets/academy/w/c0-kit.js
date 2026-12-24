// Shared parts of the "Cryptography from zero" widgets: one step at a time, one sentence per step, visible progress,
// things that can be dragged, tapped or used from the keyboard, and a take-away bonus after the goal.
const DIR = '/assets/academy/zero/crypto/';
export const pic = (n) => `${DIR}s-${n}.webp`;
export const EN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', RU = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ';
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const wait = (ms) => new Promise((r) => setTimeout(r, calm() ? Math.min(ms, 30) : ms));
export const buzz = (n = 8) => { try { navigator.vibrate?.(n); } catch { /* no haptics */ } };
export const shiftText = (s, k, abc) => [...s].map((c) => { const i = abc.indexOf(c); return i < 0 ? c : abc[(((i + k) % abc.length) + abc.length) % abc.length]; }).join('');
export const powClock = (b, n, h) => { let r = 1; for (let i = 0; i < n; i++) r = (r * b) % h; return r; };
export const bits = (n, w) => n.toString(2).padStart(w, '0');
export const group4 = (s) => s.replace(/(.{4})(?=.)/g, '$1 ');
export function rand(n) { const a = new Uint32Array(1), lim = Math.floor(2 ** 32 / n) * n; do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; }
export const thin = (n, o) => n.toLocaleString(o.lang === 'ru' ? 'ru-RU' : 'en-US');
export async function sha(s) { return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))); }
export const hex = (u) => [...u].map((x) => x.toString(16).padStart(2, '0')).join('');
export function svg(tag, attrs = {}, ...kids) { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) if (v != null) { if (k === 'text') e.textContent = v; else e.setAttribute(k, v); } e.append(...kids.flat().filter(Boolean)); return e; }

function css() { if (document.querySelector('link[data-c0]')) return; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `${DIR}c0.css`; l.dataset.c0 = ''; document.head.append(l); }

export function bench(el, o, api, total) {
  css(); const { h, L } = o; let done = false, bonusBuilt = false;
  const dots = Array.from({ length: total }, () => h('i')), num = h('b'), say = h('p', { class: 'c0-say', 'aria-live': 'polite' }), stage = h('div', { class: 'c0-stage' }), tools = h('div', { class: 'c0-tools' }), note = h('p', { class: 'c0-note', role: 'status' }), extra = h('div', { class: 'c0-bonus', hidden: true });
  const root = h('div', { class: 'c0' }, h('div', { class: 'c0-top' }, num, h('span', { class: 'c0-dots', 'aria-hidden': 'true' }, dots)), say, stage, tools, note, extra); el.append(root);
  const ui = {
    root, stage, tools, extra, L, h,
    img: (n, alt = '', cls) => h('img', { src: pic(n), alt, class: cls, draggable: 'false' }),
    btn: (text, fn, cls = '') => h('button', { type: 'button', class: `c0-btn ${cls}`, onclick: fn }, text),
    step(i, text) { num.textContent = L(`Step ${i} of ${total}`, `Шаг ${i} из ${total}`); dots.forEach((d, k) => d.classList.toggle('on', k < i - 1)); say.textContent = text; },
    use(...nodes) { const had = tools.contains(document.activeElement); tools.replaceChildren(...nodes.filter(Boolean)); if (had) tools.querySelector('button:not(:disabled),input')?.focus({ preventScroll: true }); },
    ok(text) { note.className = 'c0-note good'; note.textContent = text; buzz(14); },
    no(text) { note.className = 'c0-note'; note.textContent = text; },
    finish(text, last) {
      num.textContent = L('Done', 'Готово'); dots.forEach((d) => d.classList.add('on')); say.textContent = text; if (last) ui.ok(last);
      const again = h('button', { type: 'button', class: 'c0-bare c0-again', onclick: () => { el.replaceChildren(); ui.redo(); el.querySelector('button')?.focus({ preventScroll: true }); } }, L('Start again', 'Начать сначала'));
      const had = tools.contains(document.activeElement) || stage.contains(document.activeElement); tools.replaceChildren(again); if (had) { say.tabIndex = -1; say.focus({ preventScroll: true }); }
      showBonus(); if (!done) { done = true; if (!api.isSolved()) api.solved(); }
    },
    bonus(title, text, build) { ui.makeBonus = () => { extra.append(h('h3', {}, title), h('p', {}, text)); build(extra); }; if (api.isSolved()) showBonus(); },
    // read-only result and a button that copies it
    out(get) { const box = h('output', { class: 'c0-out', style: 'display:block' }), b = ui.btn(L('Copy', 'Скопировать'), async () => { try { await navigator.clipboard.writeText(box.textContent); b.textContent = L('Copied', 'Скопировано'); } catch { const s = getSelection(), r = document.createRange(); r.selectNodeContents(box); s.removeAllRanges(); s.addRange(r); b.textContent = L('Selected: copy it by hand', 'Выделено, скопируй вручную'); } setTimeout(() => { b.textContent = L('Copy', 'Скопировать'); }, 1800); }); const draw = () => { box.textContent = get(); }; draw(); return { nodes: [box, b], draw }; },
  };
  function showBonus() { if (!ui.makeBonus || bonusBuilt) return; bonusBuilt = true; ui.makeBonus(); extra.hidden = false; }
  return ui;
}

// A thing that is used on a target: drag it there, tap it, or press Enter on it.
export function carry(item, target, use) {
  item.classList.add('c0-carry'); let sx, sy, moved = false, live = false;
  const over = () => { const a = item.getBoundingClientRect(), b = target().getBoundingClientRect(); return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; };
  item.addEventListener('pointerdown', (e) => { if (item.disabled) return; live = true; moved = false; sx = e.clientX; sy = e.clientY; item.setPointerCapture(e.pointerId); });
  item.addEventListener('pointermove', (e) => { if (!live) return; const dx = e.clientX - sx, dy = e.clientY - sy; if (!moved && Math.hypot(dx, dy) < 6) return; moved = true; item.classList.add('drag'); item.style.transform = `translate(${dx}px,${dy}px)`; target().classList.toggle('c0-over', over()); });
  const end = (e) => { if (!live) return; live = false; const hit = moved && e.type === 'pointerup' && over(); item.classList.remove('drag'); item.style.transform = ''; target().classList.remove('c0-over'); if (hit) use(); };
  item.addEventListener('pointerup', end); item.addEventListener('pointercancel', end);
  item.addEventListener('click', () => { if (moved) { moved = false; return; } use(); });
}

// One digit or letter wheel drawn as a real cylinder. pos may be fractional while it turns.
export function dial(o, { glyphs = '0123456789', w = 58, hgt = 116, metal = 'steel', label = '', value = 0, change = () => {} } = {}) {
  const D = 2, n = glyphs.length, step = Math.PI / 5.4, cv = o.h('canvas', { class: 'c0-dial', width: w * D, height: hgt * D, role: 'spinbutton', tabindex: '0', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': String(n - 1) }), g = cv.getContext('2d'); cv.style.width = `${w}px`; cv.style.height = `${hgt}px`;
  const tone = metal === 'steel' ? [205, 211, 219] : [224, 168, 70]; let pos = value, locked = false;
  const light = (a) => 0.2 + 0.86 * Math.exp(-(((a + 0.5) / 0.34) ** 2)) + 0.42 * Math.exp(-(((a - 0.12) / 0.5) ** 2)) + 0.16 * Math.exp(-(((a - 0.95) / 0.25) ** 2));
  function draw() {
    const W = w * D, H = hgt * D, R = H / 2; g.setTransform(1, 0, 0, 1, 0, 0);
    for (let y = 0; y < H; y++) { const a = Math.asin(Math.max(-1, Math.min(1, (y + 0.5 - R) / R))), f = a / step + pos, k = Math.round(f), d = Math.abs(f - k) * 2, c = (k - pos) * step, v = light(a * 0.3 + c * 0.7) * (1 - 0.82 * d ** 12); g.fillStyle = `rgb(${tone.map((t) => Math.min(255, Math.round(t * v))).join()})`; g.fillRect(0, y, W, 1); }
    const e = g.createLinearGradient(0, 0, W, 0); e.addColorStop(0, 'rgba(0,0,0,.6)'); e.addColorStop(0.07, 'rgba(255,255,255,.14)'); e.addColorStop(0.14, 'rgba(0,0,0,0)'); e.addColorStop(0.86, 'rgba(0,0,0,0)'); e.addColorStop(0.95, 'rgba(0,0,0,.18)'); e.addColorStop(1, 'rgba(0,0,0,.65)'); g.fillStyle = e; g.fillRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${Math.min(W * 0.74, R * step * 0.98)}px system-ui,"Segoe UI",Roboto,Arial,sans-serif`;
    for (let k = Math.floor(pos) - 2; k <= Math.ceil(pos) + 2; k++) { const c = (k - pos) * step; if (Math.abs(c) > 1.45) continue; g.setTransform(1, 0, 0, Math.cos(c), W / 2, R + R * Math.sin(c)); const ch = glyphs[((k % n) + n) % n]; g.fillStyle = 'rgba(255,255,255,.35)'; g.fillText(ch, 0, 3 * D); g.fillStyle = '#12161c'; g.fillText(ch, 0, 1.5 * D); }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  const val = () => ((Math.round(pos) % n) + n) % n;
  const api = { el: cv, get value() { return val(); }, lock(x) { locked = x; cv.tabIndex = x ? -1 : 0; cv.style.cursor = x ? 'default' : ''; }, set(v, quiet = true) { pos = v; cv.setAttribute('aria-valuenow', String(val())); cv.setAttribute('aria-valuetext', glyphs[val()]); draw(); if (!quiet) change(val()); },
    turn(d) { if (locked) return; const from = pos, to = Math.round(pos) + d, t0 = performance.now(); buzz(6); if (calm()) { api.set(to, false); return; } pos = to; cv.setAttribute('aria-valuenow', String(val())); cv.setAttribute('aria-valuetext', glyphs[val()]); change(val()); const run = (t) => { const k = Math.min(1, (t - t0) / 140), end = pos; pos = from + (to - from) * k; draw(); pos = end; if (k < 1 && end === to) requestAnimationFrame(run); else draw(); }; requestAnimationFrame(run); } };
  let y0 = null, p0 = 0, last = 0; cv.addEventListener('pointerdown', (e) => { if (locked) return; y0 = e.clientY; p0 = pos; last = val(); cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (y0 == null) return; pos = p0 - (e.clientY - y0) / (hgt * 0.29); draw(); if (val() !== last) { last = val(); buzz(6); } });
  const up = () => { if (y0 == null) return; y0 = null; const was = ((Math.round(p0) % n) + n) % n; api.set(Math.round(pos)); if (val() !== was) change(val()); }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('keydown', (e) => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); api.turn(d); } }); api.set(value); return api;
}

// A fingerprint grown from the bytes of a hash: noise is filtered along a field of ridges, so every file gets its own whorl.
export function drawPrint(cv, bytes, ink = [28, 34, 58]) {
  const W = 92, H = 116; cv.width = W * 2; cv.height = H * 2; const b = (i) => bytes[i % bytes.length] / 255; let r = 1 + bytes.slice(0, 6).reduce((s, x) => (s * 257 + x) % 2147483646, 7); const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const cx = 0.42 + 0.16 * b(6), cy = 0.36 + 0.12 * b(7), gap = 0.02 + 0.2 * b(8), lean = (b(9) - 0.5) * 0.16, cores = [[cx - lean / 2, cy], [cx + lean / 2, cy + gap]], deltas = [[0.02 + 0.2 * b(10), 0.78 + 0.2 * b(11)], [0.8 + 0.2 * b(12), 0.78 + 0.2 * b(13)]], per = 5.6 + 1.5 * b(14), R = 5, D = 2 * R + 1, N = 16, bank = [];
  for (let q = 0; q < N; q++) { const a = (q / N) * Math.PI, k = new Float32Array(D * D); let m = 0; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const v = Math.exp(-(i * i + j * j) / 11) * Math.cos((2 * Math.PI * (i * Math.sin(a) + j * Math.cos(a))) / per); k[(j + R) * D + i + R] = v; m += v; } m /= D * D; for (let i = 0; i < D * D; i++) k[i] -= m; bank.push(k); }
  const dir = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0; for (const [u, v] of cores) a += Math.atan2(v * H - y, x - u * W); for (const [u, v] of deltas) a -= Math.atan2(v * H - y, x - u * W); a = (((a / 2) % Math.PI) + Math.PI) % Math.PI; dir[y * W + x] = Math.floor((a / Math.PI) * N) % N; }
  let im = Float32Array.from({ length: W * H }, () => rnd() * 2 - 1);
  for (let t = 0; t < 6; t++) { const out = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = bank[dir[y * W + x]]; let s = 0; for (let j = Math.max(-R, -y); j <= R && y + j < H; j++) for (let i = Math.max(-R, -x); i <= R && x + i < W; i++) s += im[(y + j) * W + x + i] * k[(j + R) * D + i + R]; out[y * W + x] = Math.max(-1, Math.min(1, s * 0.5)); } im = out; }
  const g = cv.getContext('2d'), id = g.createImageData(W * 2, H * 2), at = (x, y) => im[Math.min(H - 1, y) * W + Math.min(W - 1, x)];
  for (let y = 0; y < H * 2; y++) for (let x = 0; x < W * 2; x++) { const X = x / 2, Y = y / 2, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, f = (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v, e = Math.max(0, Math.min(1, (1 - Math.hypot((x / W / 2 - 0.5) / 0.48, (y / H / 2 - 0.5) / 0.49)) * 8)), k = (y * W * 2 + x) * 4; id.data[k] = ink[0]; id.data[k + 1] = ink[1]; id.data[k + 2] = ink[2]; id.data[k + 3] = 255 * e * Math.max(0, Math.min(1, 0.5 + f * 2.6)) * 0.9; }
  g.putImageData(id, 0, 0); return cv;
}
