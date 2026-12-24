// VERAQIS Code — console.log for the JavaScript sandbox. Prints values the way Node.js does ("[ 1, 2, 3 ]", "Map(1) { 'a' => 1 }"),
// so a program shows the same text here and on the learner's own computer, and printed answers can be checked against Node.
// The layout rules follow lib/internal/util/inspect.js of Node.js 22 (MIT licence, © Node.js contributors), rewritten for a
// browser worker. Not possible from outside the engine: the state of a promise and the contents of an iterator.

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const enumerable = (o, k) => Object.prototype.propertyIsEnumerable.call(o, k);
const tagOf = (v) => Object.prototype.toString.call(v).slice(8, -1);
const brand = (get) => (v) => { try { get.call(v); return true; } catch { return false; } };
const getter = (C, k) => Object.getOwnPropertyDescriptor(C.prototype, k).get;
const isMap = brand(getter(Map, 'size')), isSet = brand(getter(Set, 'size')), isDate = brand(Date.prototype.getTime);
const isWeakMap = brand(function () { WeakMap.prototype.has.call(this, {}); }), isWeakSet = brand(function () { WeakSet.prototype.has.call(this, {}); });
const isTyped = (v) => ArrayBuffer.isView(v) && !(v instanceof DataView);
const isPromise = brand(function () { if (!(this instanceof Promise)) throw 0; });
export const isError = (v) => (typeof Error.isError === 'function' ? Error.isError(v) : tagOf(v) === 'Error') || v instanceof Error;
const isRegExp = (v) => v !== RegExp.prototype && brand(getter(RegExp, 'source'))(v);
const BOXED = [['Number', Number.prototype.valueOf], ['String', String.prototype.valueOf], ['Boolean', Boolean.prototype.valueOf], ['BigInt', BigInt.prototype.valueOf], ['Symbol', Symbol.prototype.valueOf]];
const boxed = (v) => BOXED.find(([, f]) => brand(f)(v));
const KIND = { AsyncFunction: 'AsyncFunction', GeneratorFunction: 'GeneratorFunction', AsyncGeneratorFunction: 'AsyncGeneratorFunction' };

// ---- text
const ESC = { '\b': '\\b', '\t': '\\t', '\n': '\\n', '\f': '\\f', '\r': '\\r', '\\': '\\\\' };
const escapeText = (s, quote) => s.replace(/[\x00-\x1f\x27\x5c\x7f-\x9f]|[\ud800-\udbff](?![\udc00-\udfff])|[\udc00-\udfff]/g, (c, i) => {
  if (c === "'") return quote === "'" ? "\\'" : c;
  if (c >= '\udc00' && c <= '\udfff' && i > 0 && s[i - 1] >= '\ud800' && s[i - 1] <= '\udbff') return c;                    // second half of a pair
  if (c > '\x9f') return `\\u${c.charCodeAt(0).toString(16)}`;
  return ESC[c] || `\\x${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`;
});
function quoted(s) {
  const q = !s.includes("'") ? "'" : !s.includes('"') ? '"' : !s.includes('`') && !s.includes('${') ? '`' : "'";
  return q + escapeText(s, q) + q;
}
const WIDE = [[0x1100, 0x115f], [0x2329, 0x232a], [0x2e80, 0x303e], [0x3040, 0x3247], [0x3250, 0x4dbf], [0x4e00, 0xa4c6], [0xa960, 0xa97c], [0xac00, 0xd7a3], [0xf900, 0xfaff], [0xfe30, 0xfe6b], [0xff01, 0xff60], [0xffe0, 0xffe6], [0x1f300, 0x1f64f], [0x1f900, 0x1f9ff], [0x20000, 0x3fffd]];
function width(s) {
  let w = 0;
  for (const ch of s.normalize('NFC')) {
    const c = ch.codePointAt(0);
    if (c < 32 || (c >= 0x7f && c <= 0x9f) || (c >= 0x300 && c <= 0x36f) || (c >= 0x200b && c <= 0x200f) || (c >= 0x20d0 && c <= 0x20ff) || (c >= 0xfe00 && c <= 0xfe0f)) continue;
    w += c >= 0x1100 && WIDE.some(([a, b]) => c >= a && c <= b) ? 2 : 1;
  }
  return w;
}
const more = (n, what = 'item') => `... ${n} more ${what}${n > 1 ? 's' : ''}`;
const num = (n) => (Object.is(n, -0) ? '-0' : `${n}`);

function primitive(v, c) {
  if (typeof v === 'string') {
    let tail = '';
    if (v.length > c.maxString) { tail = more(v.length - c.maxString, 'character'); v = v.slice(0, c.maxString); }
    if (v.length > 16 && v.length > c.breakLength - c.indent - 4) return v.split(/(\n)/).reduce((a, p, i) => { if (i % 2) a[a.length - 1] += p; else if (p || !a.length) a.push(p); return a; }, []).map(quoted).join(` +\n${' '.repeat(c.indent + 2)}`) + tail;
    return quoted(v) + tail;
  }
  if (typeof v === 'number') return num(v);
  if (typeof v === 'bigint') return `${v}n`;
  return typeof v === 'symbol' ? Symbol.prototype.toString.call(v) : `${v}`;
}

// ---- names and prefixes
function className(v, c, level) {
  let first; let o = v;
  while (o) {
    const d = Object.getOwnPropertyDescriptor(o, 'constructor');
    let is = false; try { is = !!d && typeof d.value === 'function' && d.value.name !== '' && v instanceof d.value; } catch { /* not a class */ }
    if (is) return String(d.value.name);
    o = Object.getPrototypeOf(o); if (first === undefined) first = o;
  }
  if (first === null) return null;
  if (level > c.depth) return 'Object <Complex prototype>';
  const p = className(first, c, level + 1);
  return p === null ? `Object <${inspect(first, { ...c.options, depth: -1 })}>` : `Object <${p}>`;
}
function prefix(name, tag, fallback, size = '') {
  if (name === null) return tag !== '' && fallback !== tag ? `[${fallback}${size}: null prototype] [${tag}] ` : `[${fallback}${size}: null prototype] `;
  const at = tag === '' ? 0 : name.indexOf(tag), next = name[at + tag.length];
  return `${name}${size} ${tag !== '' && (at === -1 || (next !== undefined && next === next.toLowerCase())) ? `[${tag}] ` : ''}`;
}
const style = (v, name, tag) => { let f = name === null ? 'Object' : ''; if (f && tag === f) f = 'Object'; return prefix(name, tag, f); };

function functionBase(f, name, tag, c) {
  const src = Function.prototype.toString.call(f);
  if (src.startsWith('class') && src.endsWith('}')) {
    const head = src.slice(5, -1).replace(/(\/\/.*?\n)|(\/\*(.|\n)*?\*\/)/g, ''); const brace = head.indexOf('{');
    if (brace !== -1 && (!head.slice(0, brace).includes('(') || /^(\s+[^(]*?)\s*{/.test(head))) {
      let s = `class ${(own(f, 'name') && f.name) || '(anonymous)'}`;
      if (name !== 'Function' && name !== null) s += ` [${name}]`;
      if (tag !== '' && name !== tag) s += ` [${tag}]`;
      if (name === null) s += ' extends [null prototype]'; else { const up = Object.getPrototypeOf(f).name; if (up) s += ` extends ${up}`; }
      return `[${s}]`;
    }
  }
  const type = KIND[tagOf(f)] || 'Function';
  let s = `[${type}`; if (name === null) s += ' (null prototype)';
  s += f.name === '' ? ' (anonymous)' : `: ${typeof f.name === 'string' ? f.name : value(f.name, c, 0)}`;
  s += ']'; if (name !== type && name !== null) s += ` ${name}`;
  return tag !== '' && name !== tag ? `${s} [${tag}]` : s;
}

function errorBase(e, name, tag, keys, c) {
  let stack; try { stack = c.stackOf(e); } catch { return Object.prototype.toString.call(e); }
  const drop = (k, v) => { const i = keys.indexOf(k); if (i !== -1 && (k === 'stack' || typeof v !== 'string' || stack.includes(v))) keys.splice(i, 1); };
  drop('stack'); drop('message', e.message); drop('name', e.name);
  if (own(e, 'cause') && !keys.includes('cause')) keys.push('cause');
  if (Array.isArray(e.errors) && own(e, 'errors') && !keys.includes('errors')) keys.push('errors');
  // "class MyError extends Error": the class name replaces the plain "Error" in front
  const label = typeof e.name === 'string' ? e.name : 'Error';
  if (name === null || (label.endsWith('Error') && stack.startsWith(label) && (stack.length === label.length || ':\n'.includes(stack[label.length])))) {
    const p = prefix(name, tag, 'Error').slice(0, -1);
    if (label !== p) stack = p.includes(label) ? `${p}${stack.slice(label.length)}` : `${p} [${label}]${stack.slice(label.length)}`;
  }
  const from = (e.message && stack.indexOf(e.message)) || -1;
  if (stack.indexOf('\n    at', from === -1 ? 0 : from + String(e.message).length) === -1) stack = `[${stack}]`;
  return c.indent ? stack.replaceAll('\n', `\n${' '.repeat(c.indent)}`) : stack;
}

// ---- contents
const nested = (c, by, f) => { c.indent += by; try { return f(); } finally { c.indent -= by; } };
function property(v, k, c, level, inArray, d = Object.getOwnPropertyDescriptor(v, k)) {
  let s;
  if (d.value !== undefined) s = nested(c, 2, () => value(d.value, c, level));
  else if (d.get) s = d.set ? '[Getter/Setter]' : '[Getter]'; else s = d.set ? '[Setter]' : 'undefined';
  if (inArray) return s;
  if (typeof k === 'symbol') return `[${escapeText(k.toString(), "'")}]: ${s}`;
  if (k === '__proto__') return `['__proto__']: ${s}`;
  if (!d.enumerable) return `[${escapeText(k, "'")}]: ${s}`;
  return `${/^[a-zA-Z_][a-zA-Z_0-9]*$/.test(k) ? k : quoted(k)}: ${s}`;
}
function arrayItems(a, c, level) {
  const len = Math.min(c.maxArray, a.length), out = [];
  for (let i = 0; i < len; i++) {
    if (!own(a, i)) return sparseItems(a, c, level, len, out, i);
    out.push(property(a, i, c, level, true));
  }
  if (a.length > len) out.push(more(a.length - len));
  return out;
}
function sparseItems(a, c, level, max, out, i) {
  const keys = Object.keys(a); let at = i; const empty = (n) => `<${n} empty item${n > 1 ? 's' : ''}>`;
  for (; i < keys.length && out.length < max; i++) {
    const k = keys[i], n = +k; if (n > 2 ** 32 - 2) break;
    if (`${at}` !== k) { if (!/^(0|[1-9][0-9]*)$/.test(k)) break; out.push(empty(n - at)); at = n; if (out.length === max) break; }
    out.push(property(a, k, c, level, true)); at++;
  }
  const rest = a.length - at; if (rest > 0) out.push(out.length !== max ? empty(rest) : more(rest));
  return out;
}
function firstOf(it, size, c, show) {
  const max = Math.min(c.maxArray, size), out = []; let i = 0;
  nested(c, 2, () => { for (const x of it) { if (i++ >= max) break; out.push(show(x)); } });
  if (size > max) out.push(more(size - max));
  return out;
}

// ---- layout
function group(out, c, v) {
  let total = 0, longest = 0; const n = c.maxArray < out.length ? out.length - 1 : out.length, len = [];
  for (let i = 0; i < n; i++) { len[i] = width(out[i]); total += len[i] + 2; longest = Math.max(longest, len[i]); }
  const cell = longest + 2;
  if (!(cell * 3 + c.indent < c.breakLength && (total / cell > 5 || longest <= 6))) return out;
  const biased = Math.max(cell - 3 - Math.sqrt(cell - total / out.length), 1);
  const cols = Math.min(Math.round(Math.sqrt(2.5 * biased * n) / biased), Math.floor((c.breakLength - c.indent) / cell), 12, 15);
  if (cols <= 1) return out;
  const widths = []; for (let i = 0; i < cols; i++) { let w = 0; for (let j = i; j < out.length; j += cols) if (len[j] > w) w = len[j]; widths.push(w + 2); }
  let left = false; if (v !== undefined) for (let i = 0; i < out.length; i++) if (typeof v[i] !== 'number' && typeof v[i] !== 'bigint') { left = true; break; }
  const rows = [];
  for (let i = 0; i < n; i += cols) {
    const end = Math.min(i + cols, n); let row = '', j = i;
    for (; j < end - 1; j++) { const w = widths[j - i] + out[j].length - len[j], s = `${out[j]}, `; row += left ? s.padEnd(w) : s.padStart(w); }
    rows.push(row + (left ? out[j] : out[j].padStart(widths[j - i] + out[j].length - len[j] - 2)));
  }
  if (c.maxArray < out.length) rows.push(out[n]);
  return rows;
}
function layout(out, base, open, close, isArray, level, c, v) {
  const entries = out.length, lead = base ? `${base} ` : '';
  if (isArray && entries > 6) out = group(out, c, v);
  if (c.current - level < 3 && entries === out.length) {
    let total = out.length + (out.length + c.indent + open.length + base.length + 10), fits = total + out.length <= c.breakLength;
    for (let i = 0; fits && i < out.length; i++) { total += out[i].length; fits = total <= c.breakLength; }
    if (fits && !base.includes('\n')) { const one = out.join(', '); if (!one.includes('\n')) return `${lead}${open} ${one} ${close}`; }
  }
  const nl = `\n${' '.repeat(c.indent)}`;
  return `${lead}${open}${nl}  ${out.join(`,${nl}  `)}${nl}${close}`;
}

function value(v, c, level) {
  if (v === null) return 'null';
  if (typeof v !== 'object' && typeof v !== 'function') return primitive(v, c);
  if (c.seen.includes(v)) { if (!c.circular.has(v)) c.circular.set(v, c.circular.size + 1); return `[Circular *${c.circular.get(v)}]`; }

  const name = className(v, c, level);
  let tag = v[Symbol.toStringTag]; if (typeof tag !== 'string' || (tag !== '' && enumerable(v, Symbol.toStringTag))) tag = '';
  const keysOf = () => [...Object.keys(v), ...Object.getOwnPropertySymbols(v).filter((s) => enumerable(v, s))];
  const extra = () => keysOf().filter((k) => typeof k === 'symbol' || !/^(0|[1-9][0-9]*)$/.test(k) || +k > 2 ** 32 - 2);
  let keys, base = '', open = '{', close = '}', isArray = false, items = () => [], after = [];

  if (Array.isArray(v)) {
    open = `${name !== 'Array' || tag !== '' ? prefix(name, tag, 'Array', `(${v.length})`) : ''}[`; close = ']'; keys = extra();
    if (v.length === 0 && !keys.length) return `${open}]`;
    isArray = true; items = () => arrayItems(v, c, level + 1);
  } else if (isSet(v)) {
    const p = prefix(name, tag, 'Set', `(${v.size})`); keys = keysOf(); open = `${p}{`; if (!v.size && !keys.length) return `${p}{}`;
    items = () => firstOf(Set.prototype.values.call(v), v.size, c, (x) => value(x, c, level + 1));
  } else if (isMap(v)) {
    const p = prefix(name, tag, 'Map', `(${v.size})`); keys = keysOf(); open = `${p}{`; if (!v.size && !keys.length) return `${p}{}`;
    items = () => firstOf(Map.prototype.entries.call(v), v.size, c, ([k, x]) => `${value(k, c, level + 1)} => ${value(x, c, level + 1)}`);
  } else if (isTyped(v)) {
    open = `${prefix(name, tag, tagOf(v), `(${v.length})`)}[`; close = ']'; keys = extra(); if (!v.length && !keys.length) return `${open}]`;
    isArray = true; items = () => { const n = Math.min(c.maxArray, v.length), out = Array.from({ length: n }, (_, i) => primitive(v[i], c)); if (v.length > n) out.push(more(v.length - n)); return out; };
  } else {
    keys = keysOf(); let b;
    if (typeof v === 'function') { base = functionBase(v, name, tag, c); if (!keys.length) return base; }
    else if (name === 'Object') { if (tagOf(v) === 'Arguments') open = '[Arguments] {'; else if (tag !== '') open = `${prefix(name, tag, 'Object')}{`; if (!keys.length) return `${open}}`; }
    else if (isRegExp(v)) { base = RegExp.prototype.toString.call(v); const p = prefix(name, tag, 'RegExp'); if (p !== 'RegExp ') base = p + base; if (!keys.length || level > c.depth) return base; }
    else if (isDate(v)) { const t = Date.prototype.getTime.call(v); base = Number.isNaN(t) ? String(new Date(NaN)) : new Date(t).toISOString(); const p = prefix(name, tag, 'Date'); if (p !== 'Date ') base = p + base; if (!keys.length) return base; }
    else if (isError(v)) { base = errorBase(v, name, tag, keys, c); if (!keys.length) return base; }
    else if (v instanceof ArrayBuffer) {
      open = `${prefix(name, tag, 'ArrayBuffer')}{`; after = ['byteLength'];
      items = () => { const u = new Uint8Array(v), n = Math.min(c.maxArray, u.length); return [`[Uint8Contents]: <${Array.from(u.subarray(0, n), (x) => x.toString(16).padStart(2, '0')).join(' ')}${u.length > n ? ` ${more(u.length - n, 'byte')}` : ''}>`]; };
    } else if (v instanceof DataView) { open = `${prefix(name, tag, 'DataView')}{`; after = ['byteLength', 'byteOffset', 'buffer']; }
    else if (isPromise(v)) { open = `${prefix(name, tag, 'Promise')}{`; items = () => ['<pending>']; }
    else if (isWeakSet(v) || isWeakMap(v)) { open = `${prefix(name, tag, isWeakSet(v) ? 'WeakSet' : 'WeakMap')}{`; items = () => ['<items unknown>']; }
    else if ((b = boxed(v))) {
      const raw = b[1].call(v); if (b[0] === 'String') keys.splice(0, raw.length);
      base = `[${b[0]}${name !== b[0] ? (name === null ? ' (null prototype)' : ` (${name})`) : ''}: ${primitive(raw, { ...c, indent: 0, breakLength: Infinity })}]${tag !== '' && tag !== name ? ` [${tag}]` : ''}`;
      if (!keys.length) return base;
    } else if (v instanceof URL && level <= c.depth) return v.href;
    else { open = `${style(v, name, tag)}{`; if (!keys.length) return `${open}}`; }
  }
  if (level > c.depth) { const s = style(v, name, tag).slice(0, -1); return name === null ? s : `[${s}]`; }

  c.seen.push(v); c.current = level + 1;
  const out = items();
  for (const k of after) out.push(`[${k}]: ${nested(c, 2, () => value(v[k], c, level + 1))}`);
  for (const k of keys) out.push(property(v, k, c, level + 1, false));
  if (c.circular.has(v)) { const ref = `<ref *${c.circular.get(v)}>`; base = base === '' ? ref : `${ref} ${base}`; }
  c.seen.pop();
  return layout(out, base, open, close, isArray, level + 1, c, v);
}

/** One value as text. Options: depth (2), maxArray (100), maxString (10000), breakLength (80), stackOf (error → text of its stack). */
export function inspect(v, options = {}) {
  const c = { depth: 2, maxArray: 100, maxString: 10000, breakLength: 80, stackOf: (e) => (typeof e.stack === 'string' && e.stack) || Error.prototype.toString.call(e), ...options, options, seen: [], circular: new Map(), indent: 0, current: 0 };
  return value(v, c, 0);
}

function ownText(v) {      // does String(v) mean something for this object, or is it only "[object Object]"?
  if (typeof v.toString !== 'function' && typeof v[Symbol.toPrimitive] !== 'function') return false;
  let o = v; while (o && !own(o, 'toString') && !own(o, Symbol.toPrimitive)) o = Object.getPrototypeOf(o);
  if (o === v) return true;
  const d = o && Object.getOwnPropertyDescriptor(o, 'constructor');
  return !(d && typeof d.value === 'function' && /^[A-Z][a-zA-Z0-9]+$/.test(d.value.name) && d.value === globalThis[d.value.name]);
}
/** console.log(...args) as text, with the %s %d %i %f %j %o %O %c placeholders. */
export function format(args, options = {}) {
  const [first] = args; if (typeof first === 'string' && args.length === 1) return first;
  let a = 0, s = '', glue = '';
  const int = (v, f) => (typeof v === 'bigint' ? `${v}n` : typeof v === 'symbol' ? 'NaN' : num(f(v)));
  if (typeof first === 'string') {
    let last = 0;
    for (let i = 0; i < first.length - 1; i++) {
      if (first[i] !== '%') continue;
      const ch = first[++i]; let t;
      if (a + 1 === args.length) { if (ch === '%') { s += first.slice(last, i); last = i + 1; } continue; }
      if (ch === '%') { s += first.slice(last, i); last = i + 1; continue; }
      if (!'sjdOoifc'.includes(ch)) continue;
      const v = args[++a];
      if (ch === 's') t = typeof v === 'number' ? num(v) : typeof v === 'bigint' ? `${v}n` : typeof v !== 'object' || v === null || ownText(v) ? String(v) : inspect(v, { ...options, depth: 0 });
      else if (ch === 'j') { try { t = JSON.stringify(v); } catch (e) { if (!/circular|cyclic/i.test(e.message)) throw e; t = '[Circular]'; } }
      else if (ch === 'd') t = int(v, Number); else if (ch === 'i') t = int(v, parseInt); else if (ch === 'f') t = typeof v === 'symbol' ? 'NaN' : num(parseFloat(v));
      else t = ch === 'c' ? '' : inspect(v, ch === 'o' ? { ...options, depth: 4 } : options);
      if (last !== i - 1) s += first.slice(last, i - 1);
      s += t; last = i + 1;
    }
    if (last !== 0) { a++; glue = ' '; if (last < first.length) s += first.slice(last); }
  }
  for (; a < args.length; a++) { s += glue + (typeof args[a] === 'string' ? args[a] : inspect(args[a], options)); glue = ' '; }
  return s;
}

function table(head, columns) {
  const w = head.map(width), rows = []; const height = Math.max(...columns.map((x) => x.length));
  head.forEach((_, i) => { for (let j = 0; j < height; j++) { const s = ((rows[j] ??= [])[i] = own(columns[i], j) ? columns[i][j] : ''); w[i] = Math.max(w[i], width(s)); } });
  const line = (r) => `│ ${r.map((s, i) => s + ' '.repeat(w[i] - width(s))).join(' │ ')} │`, bar = w.map((n) => '─'.repeat(n + 2));
  return [`┌${bar.join('┬')}┐`, line(head), `├${bar.join('┼')}┤`, ...rows.map(line), `└${bar.join('┴')}┘`].join('\n');
}

/** A console that writes text: write('out' | 'err', text). */
export function createConsole(write, options = {}) {
  let indent = ''; const counts = new Map(), times = new Map(), now = () => performance.now();
  const line = (stream, args) => { const s = format(args, options); write(stream, `${indent}${indent ? s.replaceAll('\n', `\n${indent}`) : s}\n`); };
  const log = (...a) => line('out', a), warn = (...a) => line('err', a);
  const took = (label) => { const ms = now() - times.get(label); return ms >= 1000 ? `${(ms / 1000).toFixed(3)}s` : `${ms.toFixed(3)}ms`.replace(/\.000ms$/, 'ms'); };
  const group_ = (...a) => { if (a.length) log(...a); indent += '  '; };
  return {
    log, info: log, debug: log, dirxml: log, warn, error: warn,
    dir: (v, o) => log(inspect(v, { ...options, ...(o && 'depth' in o ? { depth: o.depth ?? Infinity } : {}) })),
    trace: (...a) => warn(`Trace${a.length ? `: ${format(a, options)}` : ''}`),
    assert: (ok, ...a) => { if (!ok) { if (typeof a[0] === 'string') a[0] = `Assertion failed: ${a[0]}`; else a.unshift('Assertion failed'); warn(...a); } },
    group: group_, groupCollapsed: group_, groupEnd: () => { indent = indent.slice(2); },
    count: (label = 'default') => { const n = (counts.get(`${label}`) || 0) + 1; counts.set(`${label}`, n); log(`${label}: ${n}`); },
    countReset: (label = 'default') => { counts.delete(`${label}`); },
    time: (label = 'default') => { if (!times.has(`${label}`)) times.set(`${label}`, now()); },
    timeLog: (label = 'default', ...a) => { if (times.has(`${label}`)) log(`${label}: ${took(`${label}`)}`, ...a); },
    timeEnd: (label = 'default') => { if (times.has(`${label}`)) { log(`${label}: ${took(`${label}`)}`); times.delete(`${label}`); } },
    clear: () => {},
    table: (data, columns) => {
      if (data === null || typeof data !== 'object') return log(data);
      const show = (v) => inspect(v, { ...options, breakLength: Infinity, maxArray: 3, depth: v !== null && typeof v === 'object' && !Array.isArray(v) && !isTyped(v) && Object.keys(v).length > 2 ? -1 : 0 });
      const index = (n) => Array.from({ length: n }, (_, i) => show(i));
      if (isMap(data)) return log(table(['(iteration index)', 'Key', 'Values'], [index(data.size), [...data.keys()].map(show), [...data.values()].map(show)]));
      if (isSet(data)) return log(table(['(iteration index)', 'Values'], [index(data.size), [...data].map(show)]));
      const cols = Object.create(null), plain = [], rows = Object.keys(data); let hasPlain = false;
      rows.forEach((r, i) => {
        const item = data[r], prim = item === null || (typeof item !== 'object' && typeof item !== 'function');
        if (prim && columns === undefined) { hasPlain = true; plain[i] = show(item); return; }
        for (const k of columns || Object.keys(item)) (cols[k] ??= [])[i] = prim || !own(item, k) ? '' : show(item[k]);
      });
      return log(table(['(index)', ...Object.keys(cols), ...(hasPlain ? ['Values'] : [])], [rows, ...Object.values(cols), ...(hasPlain ? [plain] : [])]));
    },
  };
}
