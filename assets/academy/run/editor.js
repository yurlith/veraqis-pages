// VERAQIS Code — the editor: a transparent <textarea> exactly on top of a coloured <pre>. Both live in one sheet that the
// surrounding box scrolls, so the two can never slide apart. All changes go through the browser's own editing commands,
// which is what keeps Undo working.
import { tokens } from './highlight.js';

const UNIT = { py: '    ', js: '  ' };
const KEYS = ['Tab', '(', ')', '[', ']', ':', '=', '"', "'", '#'];

function el(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v);
  e.append(...kids); return e;
}

/**
 * options: { lang: 'py' | 'js', value, label, describedBy, keysLabel, onInput(text), onRun() }
 * returns { el, value, set(text, { undoable }), setLang(lang, text), mark(line), goto(line), focus() }
 */
export function createEditor({ lang, value = '', label, describedBy, keysLabel = '', onInput = () => {}, onRun = () => {} }) {
  const pre = el('pre', { class: 'vc-pre', 'aria-hidden': 'true', translate: 'no' });
  const area = el('textarea', { class: 'vc-area', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', translate: 'no', dir: 'ltr', 'aria-label': label, 'aria-describedby': describedBy });
  const sheet = el('div', { class: 'vc-sheet' }, pre, area), box = el('div', { class: 'vc-box' }, sheet);
  const keys = el('div', { class: 'vc-keys', role: 'group', 'aria-label': keysLabel }, ...KEYS.map((k) => el('button', { type: 'button', class: 'vc-key', 'data-key': k }, k)));
  const root = el('div', { class: 'vc-editor' }, box, keys);

  // ---- colouring: only the lines that changed are built again
  let shown = [], marked = 0;      // [{ text, state, node }]
  const lineNode = (text, state) => {
    const code = el('code'); let next = '';
    if (text.length < 2000) { const r = tokens(lang, text, state); next = r.state; for (const [kind, t] of r.list) code.append(kind ? el('span', { class: `t-${kind}` }, t) : t); } else code.append(text);
    return { text, state, next, node: el('div', { class: 'vc-line' }, code) };
  };
  function draw() {
    const lines = area.value.split('\n');
    let a = 0; while (a < lines.length && a < shown.length && shown[a].text === lines[a]) a++;
    let b = 0; while (b < lines.length - a && b < shown.length - a && shown[shown.length - 1 - b].text === lines[lines.length - 1 - b]) b++;
    let state = a ? shown[a - 1].next : ''; const fresh = [];
    for (const text of lines.slice(a, lines.length - b)) { const l = lineNode(text, state); state = l.next; fresh.push(l); }
    const old = shown.splice(a, shown.length - a - b, ...fresh), after = shown[a + fresh.length]?.node || null;
    for (const l of old) l.node.remove();
    for (const l of fresh) pre.insertBefore(l.node, after);
    for (let i = a + fresh.length; i < shown.length && shown[i].state !== state; i++) { const l = lineNode(shown[i].text, state); shown[i].node.replaceWith(l.node); shown[i] = l; state = l.next; }      // an opened string or comment changes what follows
    root.style.setProperty('--vc-digits', String(Math.max(2, String(lines.length).length)));
  }
  function mark(line) {
    shown[marked - 1]?.node.classList.remove('vc-bad'); marked = line > 0 && line <= shown.length ? line : 0;
    shown[marked - 1]?.node.classList.add('vc-bad');
  }

  // ---- changing text through editing commands, so that Ctrl+Z can take it back
  function type(text) {
    area.focus();
    if (text === '' && area.selectionStart !== area.selectionEnd ? document.execCommand('delete') : document.execCommand('insertText', false, text)) return;
    area.setRangeText(text, area.selectionStart, area.selectionEnd, 'end'); changed();
  }
  function changed() { if (marked) mark(0); draw(); onInput(area.value); }
  const lineStart = (at) => area.value.lastIndexOf('\n', at - 1) + 1;
  const before = () => area.value.slice(lineStart(area.selectionStart), area.selectionStart);

  function shift(back) {      // Tab and Shift+Tab
    const unit = UNIT[lang], { value: v, selectionStart: s, selectionEnd: e } = area;
    if (!back && !v.slice(s, e).includes('\n')) { type(' '.repeat(unit.length - (before().length % unit.length))); return; }
    const from = lineStart(s), last = e > s && v[e - 1] === '\n' ? e - 1 : e, to = v.indexOf('\n', last) < 0 ? v.length : v.indexOf('\n', last);
    const old = v.slice(from, to).split('\n'), now = old.map((l) => (back ? l.replace(new RegExp(`^(?: {1,${unit.length}}|\\t)`), '') : l && unit + l));
    if (now.join('\n') === old.join('\n')) return;
    area.setSelectionRange(from, to); type(now.join('\n'));
    const first = now[0].length - old[0].length, all = now.join('\n').length - old.join('\n').length;
    if (s === e) area.setSelectionRange(Math.max(from, s + first), Math.max(from, s + first)); else area.setSelectionRange(Math.max(from, s + (s > from ? first : 0)), Math.max(from, e + all));
  }
  function newLine() {
    const line = before(), indent = /^[ \t]*/.exec(line)[0], next = area.value[area.selectionEnd] || '';
    let code = ''; for (const [kind, t] of tokens(lang, line, shown[area.value.slice(0, area.selectionStart).split('\n').length - 1]?.state || '').list) if (kind !== 'c') code += kind === 's' ? '"' : t;      // brackets and colons inside texts and comments do not count
    const deeper = (lang === 'py' ? /[:([{]\s*$/ : /[{([]\s*$/).test(code) ? UNIT[lang] : '';
    type(`\n${indent}${deeper}`);
    if (deeper && /[)\]}]/.test(next)) { const at = area.selectionStart; type(`\n${indent}`); area.setSelectionRange(at, at); }
  }

  let leaving = false, own = false;      // after Esc the next Tab moves on instead of indenting
  area.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey, free = area.selectionStart === area.selectionEnd;
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onRun(); }
    else if (e.key === 'Escape') { leaving = true; return; }
    else if (e.key === 'Tab' && plain) { if (leaving) { leaving = false; return; } e.preventDefault(); shift(e.shiftKey); }
    else if (e.key === 'Backspace' && plain && free && /^ {2,}$/.test(before())) {      // one press takes back one step of indentation
      e.preventDefault(); const n = UNIT[lang].length, w = before().length; area.setSelectionRange(area.selectionStart - (w % n || n), area.selectionStart); type('');
    } else if (e.key === '}' && plain && lang === 'js' && free && /^ {2,}$/.test(before())) { e.preventDefault(); area.setSelectionRange(area.selectionStart - 2, area.selectionStart); type('}'); }
    if (e.key !== 'Shift') leaving = false;
  });
  area.addEventListener('beforeinput', (e) => {      // Enter, also from an on-screen keyboard
    if (own || e.isComposing || (e.inputType !== 'insertLineBreak' && e.inputType !== 'insertParagraph')) return;
    e.preventDefault(); own = true; try { newLine(); } finally { own = false; }
  });
  area.addEventListener('input', changed);
  keys.addEventListener('pointerdown', (e) => e.preventDefault());      // the text keeps the focus and the on-screen keyboard stays open
  keys.addEventListener('click', (e) => { const k = e.target.closest('[data-key]')?.dataset.key; if (!k) return; area.focus(); if (k === 'Tab') shift(false); else type(k); });

  area.value = value; draw();
  return {
    el: root, area,
    get value() { return area.value; },
    get lang() { return lang; },
    /** undoable: the old text comes back with Ctrl+Z (up to 300 lines). */
    set(text, { undoable = false } = {}) {
      const long = Math.max(area.value.split('\n').length, text.split('\n').length) > 300;      // Chrome's insertText takes seconds for thousands of lines
      if (undoable && !long && area.value !== text) { area.focus(); area.select(); type(text); } else { area.value = text; mark(0); draw(); }
      area.setSelectionRange(0, 0); box.scrollTo(0, 0);
    },
    setLang(next, text) { lang = next; for (const l of shown) l.node.remove(); shown = []; marked = 0; area.value = text; draw(); box.scrollTo(0, 0); },
    setLabel(text) { area.setAttribute('aria-label', text); },
    mark(line) { mark(line); },
    goto(line) {
      const lines = area.value.split('\n'), at = lines.slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0);
      area.focus({ preventScroll: true }); area.setSelectionRange(at + /^\s*/.exec(lines[line - 1] || '')[0].length, at + (lines[line - 1] || '').length);
      shown[line - 1]?.node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    },
    focus() { area.focus(); },
  };
}
