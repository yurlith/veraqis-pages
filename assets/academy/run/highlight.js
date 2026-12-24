// VERAQIS Code — small tokenizers for Python and JavaScript: enough to colour a beginner's program and to find a bracket
// without its pair. Line by line, with a state that carries open strings and comments to the next line.
//   tokens(lang, line, state) → { list: [[kind, text], …], state }      kinds: k keyword, b built-in, s string, n number, c comment, f name being defined, o sign, '' other

const set = (s) => new Set(s.trim().split(/\s+/));
const PY = {
  words: set(`False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield`),
  builtins: set(`abs all any ascii bin bool bytearray bytes chr complex dict dir divmod enumerate eval exec exit filter float format frozenset getattr globals hasattr hash help hex id input int isinstance issubclass iter len list locals map max memoryview min next object oct open ord pow print property quit range repr reversed round set setattr slice sorted staticmethod str sum super tuple type vars zip self`),
};
const JS = {
  words: set(`async await break case catch class const continue debugger default delete do else export extends false finally for function get if import in instanceof let new null of return set static super switch this throw true try typeof undefined var void while with yield`),
  builtins: set(`Array BigInt Boolean Date Error Infinity Intl JSON Map Math NaN Number Object Promise RegExp Set String Symbol TextDecoder TextEncoder Uint8Array URL console crypto globalThis input isFinite isNaN parseFloat parseInt print setInterval setTimeout clearInterval clearTimeout structuredClone`),
};
const PY_NUMBER = /(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?)[jJ]?/y;
const JS_NUMBER = /0[xX][\da-fA-F_]+n?|0[bB][01_]+n?|0[oO][0-7_]+n?|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?n?/y;
const NAME = /[\p{L}_$][\p{L}\p{N}\p{M}_$]*/uy;
const at = (re, s, i) => { re.lastIndex = i; const m = re.exec(s); return m ? m[0] : ''; };

function maker() {
  const list = []; const add = (kind, text) => { if (!text) return; const last = list[list.length - 1]; if (last && last[0] === kind && kind !== 'o') last[1] += text; else list.push([kind, text]); };
  return { list, add };
}

function python(line, state) {      // state: '' or the quotes of an open triple string
  const { list, add } = maker(); let i = 0, before = '';
  const string = (quote, from) => {      // reads up to the closing quote; returns false when the line ends first
    while (i < line.length) {
      if (line[i] === '\\') { i += 2; continue; }
      if (line.startsWith(quote, i)) { i += quote.length; add('s', line.slice(from, i)); return true; }
      i++;
    }
    i = line.length; add('s', line.slice(from)); return false;
  };
  if (state && !string(state, 0)) return { list, state };
  while (i < line.length) {
    const c = line[i];
    if (c === '#') { add('c', line.slice(i)); break; }
    const q = at(/[rRbBuUfFtT]{0,2}(?:"""|'''|"|')/y, line, i);
    if (q && !/[\p{L}\p{N}_]/u.test(before)) {
      const quote = q.replace(/^[a-zA-Z]+/, ''), from = i; i += q.length;
      if (!string(quote, from) && quote.length === 3) return { list, state: quote };
      before = '"'; continue;
    }
    const n = /[\d.]/.test(c) && !/[\p{L}\p{N}_]/u.test(before) ? at(PY_NUMBER, line, i) : '';
    if (n && /\d/.test(n)) { add('n', n); i += n.length; before = n[n.length - 1]; continue; }
    const w = at(NAME, line, i);
    if (w) {
      const prev = list.filter((t) => t[1].trim()).at(-1)?.[1].trim(), start = !line.slice(0, i).trim();
      const soft = (w === 'match' || w === 'case') && start && /:\s*(#.*)?$/.test(line) && /\s/.test(line[i + w.length] || '');
      add(PY.words.has(w) || soft ? 'k' : prev === 'def' || prev === 'class' ? 'f' : PY.builtins.has(w) && before !== '.' ? 'b' : '', w);
      i += w.length; before = w[w.length - 1]; continue;
    }
    if (c === '@' && !line.slice(0, i).trim()) { const d = at(/@[\p{L}\p{N}_.]+/uy, line, i) || c; add('f', d); i += d.length; before = 'a'; continue; }
    if (/\s/.test(c)) { add('', c); i++; before = ' '; continue; }
    add('o', c); i++; before = c;
  }
  return { list, state: '' };
}

function javascript(line, state) {      // state: a stack as text — '*' open comment, '`' inside a template, '{n' inside ${…} with n open braces
  const { list, add } = maker(); let i = 0, value = false;      // value: the previous token can end an expression, so '/' divides
  const top = () => state[state.length - 1];
  while (i < line.length) {
    if (top() === '*') { const e = line.indexOf('*/', i); if (e < 0) { add('c', line.slice(i)); return { list, state }; } add('c', line.slice(i, e + 2)); i = e + 2; state = state.slice(0, -1); continue; }
    if (top() === '`') {
      const from = i;
      while (i < line.length && line[i] !== '`' && !line.startsWith('${', i)) i += line[i] === '\\' ? 2 : 1;
      if (i >= line.length) { add('s', line.slice(from)); return { list, state }; }
      if (line[i] === '`') { add('s', line.slice(from, ++i)); state = state.slice(0, -1); value = true; } else { add('s', line.slice(from, i)); add('o', '${'); i += 2; state += '{0'; value = false; }
      continue;
    }
    const c = line[i], two = line.slice(i, i + 2);
    if (two === '//') { add('c', line.slice(i)); break; }
    if (two === '/*') { state += '*'; continue; }
    if (c === '`') { add('s', c); i++; state += '`'; continue; }
    if (c === '"' || c === "'") { const from = i++; while (i < line.length && line[i] !== c) i += line[i] === '\\' ? 2 : 1; i = Math.min(i + 1, line.length); add('s', line.slice(from, i)); value = true; continue; }
    if (c === '/' && !value) { const r = at(/\/(?![*/])(?:\\.|\[(?:\\.|[^\]\\])*\]|[^/\\[])+\/[a-z]*/y, line, i); if (r) { add('s', r); i += r.length; value = true; continue; } }
    const n = /[\d.]/.test(c) ? at(JS_NUMBER, line, i) : '';
    if (n && /\d/.test(n)) { add('n', n); i += n.length; value = true; continue; }
    const w = at(NAME, line, i);
    if (w) {
      const prev = list.filter((t) => t[1].trim()).at(-1)?.[1].trim(), dot = prev === '.';
      const key = JS.words.has(w) && !dot; add(key ? 'k' : prev === 'function' || prev === 'class' ? 'f' : JS.builtins.has(w) && !dot ? 'b' : '', w);
      i += w.length; value = !key || /^(this|super|null|true|false|undefined)$/.test(w); continue;
    }
    if (/\s/.test(c)) { add('', c); i++; continue; }
    const depth = /\{(\d+)$/.exec(state);
    if (depth && (c === '{' || c === '}')) {
      const d = Number(depth[1]); if (c === '}' && d === 0) { add('o', c); i++; state = state.slice(0, -2); value = true; continue; }
      state = state.slice(0, depth.index) + '{' + (c === '{' ? d + 1 : d - 1);
    }
    add('o', c); i++; value = c === ')' || c === ']' || c === '}';
  }
  return { list, state };
}

export const tokens = (lang, line, state = '') => (lang === 'py' ? python : javascript)(line, state);

/** The first closing bracket without a pair, or the last one that was opened and never closed: { ch, line, open } or null. */
export function unbalanced(lang, code) {
  const stack = [], pair = { ')': '(', ']': '[', '}': '{' }; let state = '';
  const lines = code.split('\n');
  for (let n = 0; n < lines.length; n++) {
    const r = tokens(lang, lines[n], state); state = r.state;
    for (const [kind, text] of r.list) {
      if (kind !== 'o') continue;
      for (const ch of text) {
        if ('([{'.includes(ch)) stack.push({ ch, line: n + 1, open: true });
        else if (pair[ch]) { if (stack.at(-1)?.ch === pair[ch]) stack.pop(); else return { ch, line: n + 1, open: false, against: stack.at(-1) || null }; }
      }
    }
  }
  return stack.at(-1) || null;
}
