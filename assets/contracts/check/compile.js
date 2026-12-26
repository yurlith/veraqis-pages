// VERAQIS contract check: puts together the task for the Solidity compiler and turns its answer into something the page can show.
// The compiler itself is handed in as a function text → text, so the same file works in the browser and in the tests.
export const SOLC = '0.8.39';
const OUTPUT = { '': ['ast'], '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object', 'evm.deployedBytecode.sourceMap', 'storageLayout'] };
const IMPORT = /^\s*import\s+(?:[^"';]*?\bfrom\s+)?["']([^"'\n]+)["']/gm;

const clean = (p) => { const out = []; for (const x of p.split('/')) if (x === '..') out.pop(); else if (x !== '.' && x !== '') out.push(x); return out.join('/'); };
/** Address of an import: './A.sol' next to `from`, '@openzeppelin/contracts@5.6.1/…' without the version. */
export function resolve(target, from) { if (/^\.\.?\//.test(target)) return clean(from.split('/').slice(0, -1).join('/') + '/' + target); return target.replace(/^(?:npm:|lib\/)?/, '').replace(/^(@openzeppelin\/[\w-]+)@[^/]+\//, '$1/').replace(/^openzeppelin-contracts(-upgradeable)?\/(?:contracts\/)?/, '@openzeppelin/contracts$1/'); }
/** Own files plus everything they import from the library. */
export function gather(files, library = {}) {
  const sources = {}, missing = [], maps = new Set(), names = Object.keys(files), base = (p) => p.split('/').pop(); const add = (name, content) => { if (sources[name]) return; sources[name] = { content }; for (const m of content.matchAll(IMPORT)) { const raw = m[1], to = resolve(raw, name); if (/^\.\.?\//.test(raw)) { if (files[to] !== undefined) add(to, files[to]); else if (library[to]) add(to, library[to]); else { const near = names.find((f) => base(f) === base(to)); if (near) { maps.add(`${to}=${near}`); add(near, files[near]); } else missing.push({ file: name, path: raw, line: content.slice(0, m.index + m[0].indexOf('import')).split('\n').length }); } continue; } if (to !== raw) maps.add(`${raw}=${to}`); if (files[to] !== undefined) add(to, files[to]); else if (library[to]) add(to, library[to]); else { const near = names.find((f) => base(f) === base(to)); if (near) { maps.add(`${raw}=${near}`); add(near, files[near]); } else missing.push({ file: name, path: raw, line: content.slice(0, m.index + m[0].indexOf('import')).split('\n').length }); } } };
  for (const f of names) add(f, files[f]); return { sources, missing, remappings: [...maps] };
}
/** `pragma solidity 0.8.20;` asks for another 0.8 compiler. The rules of the language are the same, so the line may be loosened. */
export function pragmaOf(text) { const m = /\bpragma\s+solidity\s+([^;]+);/.exec(text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (x) => x.replace(/[^\n]/g, ' '))); return m ? { range: m[1].trim(), at: m.index, whole: m[0] } : null; }
export function fits(range, version = SOLC) {
  const num = (s) => { const p = s.split('.').map((x) => (/^\d+$/.test(x) ? Number(x) : 0)); return (p[0] || 0) * 1e6 + (p[1] || 0) * 1e3 + (p[2] || 0); }, v = num(version);
  const one = (t) => { const m = /^(\^|~|>=|<=|>|<|=)?\s*v?(\d+(?:\.(?:\d+|x|\*))*)$/.exec(t.trim()); if (!m) return true; const [, op, w] = m, x = num(w), parts = w.split('.'); if (!op || op === '=') return parts.length < 3 || /[x*]/.test(w) ? String(version).startsWith(parts.filter((p) => /^\d+$/.test(p)).join('.') + '.') : v === x; if (op === '^' || op === '~') { const top = parts[0] === '0' ? Math.floor(x / 1e3) * 1e3 + 1e3 : op === '^' ? Math.floor(x / 1e6) * 1e6 + 1e6 : Math.floor(x / 1e3) * 1e3 + 1e3; return v >= x && v < top; } return op === '>=' ? v >= x : op === '<=' ? v <= x : op === '>' ? v > x : v < x; };
  return range.split('||').some((alt) => { const dash = /^\s*(\S+)\s+-\s+(\S+)\s*$/.exec(alt); if (dash) return v >= num(dash[1]) && v <= num(dash[2]); return (alt.replace(/(\^|~|>=|<=|>|<|=)\s+/g, '$1').match(/(?:\^|~|>=|<=|>|<|=)?v?\d[\w.*]*/g) || []).every(one); });
}
/** Changes the version line without moving any other character of the file. */
export function loosen(text) { const p = pragmaOf(text); if (!p || fits(p.range) || !/0\.8/.test(p.range)) return { text, changed: null }; const room = p.whole.length - 'pragma solidity ;'.length, now = '>=0.8'.length <= room ? '>=0.8' : '*'; return { text: text.slice(0, p.at) + 'pragma solidity ' + now.padEnd(room) + ';' + text.slice(p.at + p.whole.length), changed: p.range }; }

export function task(sources, { remappings = [], deep = false } = {}) { return JSON.stringify({ language: 'Solidity', sources, settings: { remappings, evmVersion: 'osaka', ...(deep ? { viaIR: true, optimizer: { enabled: true, runs: 200 } } : { optimizer: { enabled: false } }), metadata: { bytecodeHash: 'none', appendCBOR: false }, outputSelection: { '*': OUTPUT } } }); }

/** Compiles. Returns { ok, errors: [{ level, file, line, column, text, code }], output, sources, loosened, deep } */
export async function build(files, library, run) {
  const given = {}, loosened = []; for (const [n, t] of Object.entries(files)) { const l = loosen(t); given[n] = l.text; if (l.changed) loosened.push({ file: n, range: l.changed }); }
  const own = Object.keys(files), old = own.map((n) => ({ n, p: pragmaOf(given[n]) })).filter((x) => x.p && !fits(x.p.range)); if (old.length) return { ok: false, errors: old.map(({ n, p }) => ({ level: 'error', kind: 'version', file: n, line: given[n].slice(0, p.at).split('\n').length, column: 1, text: p.range })), output: null, sources: null, loosened, deep: false };
  const g = gather(given, library); if (g.missing.length) return { ok: false, errors: g.missing.map((m) => ({ level: 'error', kind: 'import', file: m.file, line: m.line, column: 1, text: m.path })), output: null, sources: null, loosened, deep: false };
  let deep = false, out = JSON.parse(await run(task(g.sources, { remappings: g.remappings }))); if ((out.errors || []).some((e) => e.severity === 'error' && /stack too deep/i.test(e.message + e.type))) { deep = true; out = JSON.parse(await run(task(g.sources, { remappings: g.remappings, deep }))); }
  const enc = new TextEncoder(), bytes = {}, errors = (out.errors || []).filter((e) => e.severity === 'error' || (own.includes(e.sourceLocation?.file) && !/SPDX/.test(e.message))).map((e) => { const at = e.sourceLocation, b = at && g.sources[at.file] && (bytes[at.file] ||= enc.encode(g.sources[at.file].content)); let line = 0, column = 0; if (b) { line = 1; column = 1; for (let i = 0; i < Math.max(0, at.start); i++) if (b[i] === 10) { line++; column = 1; } else column++; } return { level: e.severity, kind: 'solc', code: e.errorCode || '', file: at?.file || '', line, column, text: e.message }; });
  return { ok: !errors.some((e) => e.level === 'error'), errors, output: out, sources: g.sources, loosened, deep };
}
