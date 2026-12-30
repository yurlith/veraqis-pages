// Shows a Python program one line at a time: the line that runs, what is in every variable, what has been printed, and in words what
// happened. The runner has written the steps down beforehand (harness.py, watch), so one can go back as well as forward.
import { h } from './bench.js';
import { bulb } from '../live/kit.js';
import { tokens } from './highlight.js';
const KINDS = ['none', 'bool', 'num', 'str', 'row', 'map', 'other'], S = (v, n = 90) => String(v ?? '').slice(0, n), indent = (l) => (l.match(/^\s*/)[0].replace(/\t/g, '    ').length);
const val = (v) => (Array.isArray(v) && KINDS.includes(v[0]) ? v : ['other', '?']), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const short = (v) => { const [k, t, items, n] = val(v); if (k === 'row') { const a = (items || []).slice(0, 8).map(short).join(', ') + (n > 8 ? ', …' : ''); return t === 'tuple' ? `(${a})` : t === 'set' ? `{${a}}` : `[${a}]`; } if (k === 'map') return `{${(items || []).slice(0, 5).map(([a, b]) => `${S(a, 24)}: ${short(b)}`).join(', ')}${n > 5 ? ', …' : ''}}`; return S(t); };
/** A value as a thing one can look at: a lamp, a brass number, a row of boxes. */
function thing(v, was) {
  const [k, t, items, n] = val(v); if (k === 'bool') { const b = bulb(); b.set(t === 'True'); return h('span', { class: 'st-bool' }, b.el, h('code', {}, t)); }
  if (k === 'row') { const old = was && val(was)[0] === 'row' ? val(was)[2] || [] : null; return h('span', { class: 'st-row' }, (items || []).slice(0, 16).map((x, i) => h('span', { class: old && !same(old[i], x) ? 'new' : '' }, h('b', {}, short(x)), h('small', {}, String(i)))), n > 16 ? h('i', {}, `+${n - 16}`) : null, items?.length ? null : h('i', {}, '∅')); }
  if (k === 'map') return h('span', { class: 'st-map' }, (items || []).map(([a, b]) => h('span', {}, h('small', {}, S(a, 24)), h('b', {}, short(b)))), items?.length ? null : h('i', {}, '∅'));
  return h('b', { class: `st-val ${k}` }, S(t));
}
function paint(lines) { let state = ''; return lines.map((l) => { try { const r = tokens('py', l, state); state = r.state; return r.list.map(([c, x]) => (c ? h('span', { class: `t-${c}` }, x) : x)); } catch { return [l]; } }); }

/** steps: [[kind, line, function, depth, [[name, value]…], printed, extra]…]; result: what the runner returned; printed: the whole output */
export function player({ code, result, L, onClose }) {
  const lines = code.replace(/\r\n?/g, '\n').split('\n'), steps = (result.steps || []).filter((s) => Array.isArray(s) && Number.isInteger(s[1]) && Array.isArray(s[4])).filter((s, i, a) => !(s[0] === 'line' && /^\s*return\b/.test(lines[s[1] - 1] || '') && a[i + 1]?.[0] === 'return' && a[i + 1][1] === s[1] && a[i + 1][3] === s[3])), chars = Array.from(result.stdout || ''), skip = result.call ? Math.max(0, chars.length - (steps.at(-1)?.[5] || 0)) : 0; let at = 0, timer = 0;
  const list = h('ol', { class: 'st-code', translate: 'no', dir: 'ltr' }, paint(lines).map((l, i) => h('li', { 'data-n': i + 1 }, h('span', {}, l.length ? l : ' ')))), says = h('p', { class: 'st-say', role: 'status', 'aria-live': 'polite' }), vars = h('div', { class: 'st-vars' }), out = h('pre', { class: 'st-out', translate: 'no', dir: 'ltr' }), count = h('span', { class: 'st-n' }), slide = h('input', { type: 'range', min: '0', max: String(Math.max(0, steps.length - 1)), value: '0', 'aria-label': L('Step', 'Шаг') });
  const key = (t, name, f, c = '') => h('button', { type: 'button', class: `vc-btn ${c}`, 'aria-label': name, onclick: f }, t), play = key('▶', L('Play', 'Показать подряд'), () => (timer ? stop() : start())), prev = key('←', L('One step back', 'Шаг назад'), () => { stop(); go(at - 1); }), next = key(L('Next line →', 'Следующая строка →'), L('Next line', 'Следующая строка'), () => { stop(); go(at + 1); }, 'main');
  /** The same line with the values in place of the names: a + b → 3 + 4. */
  function filled(text, now) {
    const m = /^(?:return|if|elif|while)\b(.*?):?\s*(?:#.*)?$/.exec(text) || /^[\w\s,.[\]]*?(?:[-+*/%&|^]|\/\/|<<|>>)?=(?!=)(.*?)(?:#.*)?$/.exec(text); if (!m || !m[1].trim() || /\b(lambda|for)\b/.test(m[1])) return null;
    const v = Object.fromEntries(now); let n = 0; const out = m[1].trim().replace(/'[^']*'|"[^"]*"|(?<![\w.])[A-Za-z_]\w*(?!\w*\s*\()/g, (x) => { if (/^['"]/.test(x) || !(x in v)) return x; const y = short(v[x]); if (y.length > 26) return x; n++; return y; });
    return n && out.length < 90 && !/^[-\d.]+$/.test(out) ? h('span', { class: 'st-fill' }, h('code', {}, out)) : null;
  }
  /** What the step has done, in words: compares it with the next one. */
  function words(i) {
    const [kind, line, fn, depth, now, , extra] = steps[i], text = (lines[line - 1] || '').trim(), n = steps[i + 1]; if (kind === 'error') return [L('Here the program stumbles: ', 'Здесь программа остановилась с ошибкой: '), h('code', {}, short(extra))];
    const put = filled(text, now); if (kind === 'return') return [put && [L('With the values put in: ', 'Подставим значения: '), put, '. '], L(`The function ${S(fn, 40)} is ready and gives back `, `Функция ${S(fn, 40)} закончила и отдаёт `), h('code', {}, short(extra))].flat().filter(Boolean);
    if (!n) return [L('Last line.', 'Последняя строка.')]; const said = put ? [L('With the values put in: ', 'Подставим значения: '), put, '. '] : [], deeper = n[0] !== 'return' && n[3] === depth && indent(lines[n[1] - 1] || '') > indent(lines[line - 1] || '') && n[1] > line;
    if (/^(if|elif)\b/.test(text)) said.push(deeper ? L('Is it true? Yes: go inside.', 'Условие верно? Да: идём внутрь.') : L('Is it true? No: skip the inside.', 'Условие верно? Нет: пропускаем то, что внутри.')); else if (/^while\b/.test(text)) said.push(deeper ? L('Still true: one more round.', 'Условие ещё верно: новый круг.') : L('No longer true: the loop is over.', 'Условие больше не верно: цикл закончен.')); else if (/^for\b/.test(text)) said.push(deeper ? L('Next round. ', 'Следующий круг. ') : L('Nothing left to take: the loop is over.', 'Элементы закончились, и цикл тоже.'));
    if (n[3] > depth) said.push(L(`The function ${S(n[2], 40)} is called: go into it.`, `Вызвана функция ${S(n[2], 40)}: заходим в неё.`));
    if (n[3] === depth && n[0] !== 'error') { const old = Object.fromEntries(now); for (const [k, v] of n[4]) if (!same(old[k], v)) said.push(k in old ? [h('code', {}, S(k, 30)), L(' was ', ' было '), h('code', {}, short(old[k])), L(', becomes ', ', стало '), h('code', {}, short(v)), '. '] : [h('code', {}, S(k, 30)), L(' appears: ', ' появилось: '), h('code', {}, short(v)), '. ']); }
    const more = chars.slice(skip + steps[i][5], skip + n[5]).join(''); if (more.trim()) said.push(L('Printed: ', 'Напечатано: '), h('code', {}, more.trim().slice(0, 60)));
    return said.length ? said.flat() : [L('Done. No variable has changed.', 'Готово. Переменные не изменились.')];
  }
  function go(i) {
    if (!steps.length) return; at = Math.max(0, Math.min(steps.length - 1, i)); const [kind, line, fn, depth, before] = steps[at], then = steps[at + 1], after = kind === 'line' && then && then[3] === depth && then[2] === fn, now = after ? then[4] : before, was = Object.fromEntries(before), shown = after ? then[5] : steps[at][5];
    for (const li of list.children) { const on = Number(li.dataset.n) === line; li.className = on ? (kind === 'error' ? 'on bad' : 'on') : ''; if (on) { const a = li.offsetTop, H = list.clientHeight; if (a < list.scrollTop + 20 || a > list.scrollTop + H - 50) list.scrollTop = a - H / 2; } }
    says.replaceChildren(h('b', {}, L(`Line ${line}`, `Строка ${line}`), fn ? L(`, in ${S(fn, 40)}`, `, в функции ${S(fn, 40)}`) : '', '. '), ...words(at)); vars.replaceChildren(...(now.length ? now.map(([k, v]) => h('div', { class: !same(was[k], v) ? 'new' : '' }, h('small', {}, S(k, 30)), thing(v, was[k]))) : [h('p', {}, L('No variables yet.', 'Переменных пока нет.'))]));
    const text = chars.slice(skip, skip + shown).join(''); out.textContent = text; out.hidden = !text; count.textContent = `${at + 1} / ${steps.length}${result.more ? '+' : ''}`; slide.value = String(at); prev.disabled = at === 0; next.disabled = at === steps.length - 1;
  }
  const stop = () => { clearInterval(timer); timer = 0; play.textContent = '▶'; }, start = () => { if (at === steps.length - 1) go(0); play.textContent = '❚❚'; timer = setInterval(() => { if (!el.isConnected || at >= steps.length - 1) stop(); else go(at + 1); }, 1100); };
  slide.addEventListener('input', () => { stop(); go(Number(slide.value)); });
  const el = h('div', { class: 'st' }, h('div', { class: 'st-top' }, h('b', {}, result.call ? [L('Line by line: ', 'По строчкам: '), h('code', {}, S(result.call, 120))] : L('Line by line', 'По строчкам')), key('×', L('Close', 'Закрыть'), () => { stop(); el.remove(); onClose?.(); })), list, says, vars, out, h('div', { class: 'st-keys' }, prev, next, play, count), slide, result.more ? h('p', { class: 'st-note' }, L('Only the first 400 steps are shown.', 'Показаны первые 400 шагов.')) : null);
  if (!steps.length) says.textContent = L('There is nothing to go through yet: the program has no line that runs.', 'Пока показывать нечего: в программе нет строк, которые выполняются.'); else go(0);
  el.addEventListener('keydown', (e) => { if (e.target === slide) return; if (e.key === 'ArrowRight') { stop(); go(at + 1); } if (e.key === 'ArrowLeft') { stop(); go(at - 1); } }); return { el, stop };
}
