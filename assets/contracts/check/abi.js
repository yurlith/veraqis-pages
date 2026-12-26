// VERAQIS contract check: the few parts of the Ethereum ABI that the page needs. Values: bigint for numbers, '0x…' text for
// addresses and bytes, true/false, text, arrays for arrays and tuples.
import { keccak_256 } from '../../chain/vendor/crypto.js';

const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));
export const hex = (b) => { let s = '0x'; for (let i = 0; i < b.length; i++) s += HEX[b[i]]; return s; };
export const unhex = (s) => { const t = s.startsWith('0x') ? s.slice(2) : s, o = new Uint8Array(t.length >> 1); for (let i = 0; i < o.length; i++) o[i] = parseInt(t.substr(2 * i, 2), 16); return o; };
export const utf8 = (s) => new TextEncoder().encode(s);
export const keccak = (b) => keccak_256(typeof b === 'string' ? utf8(b) : b);
export const word = (n) => { const o = new Uint8Array(32); let x = BigInt.asUintN(256, BigInt(n)); for (let i = 31; x > 0n; i--) { o[i] = Number(x & 255n); x >>= 8n; } return o; };
export const toBig = (b) => { let x = 0n; for (let i = 0; i < b.length; i += 6) { let v = 0; const e = Math.min(b.length, i + 6); for (let j = i; j < e; j++) v = v * 256 + b[j]; x = (x << BigInt(8 * (e - i))) | BigInt(v); } return x; };
export const join = (...parts) => { const o = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { o.set(p, at); at += p.length; } return o; };

/** 'tuple(uint256,address)[]' for an ABI input */
export const typeOf = (p) => (p.type.startsWith('tuple') ? `(${p.components.map(typeOf).join(',')})${p.type.slice(5)}` : p.type);
export const signature = (f) => `${f.name}(${(f.inputs || []).map(typeOf).join(',')})`;
export const selector = (f) => hex(keccak(typeof f === 'string' ? f : signature(f)).slice(0, 4));

const arrayOf = (t) => { const m = /^(.*)\[(\d*)\]$/s.exec(t); return m ? { of: m[1], n: m[2] === '' ? null : Number(m[2]) } : null; };
const dynamic = (p) => { const a = arrayOf(p.type); if (a) return a.n === null || dynamic({ ...p, type: a.of }); if (p.type === 'tuple') return p.components.some(dynamic); return p.type === 'string' || p.type === 'bytes'; };
const headSize = (p) => { if (dynamic(p)) return 32; const a = arrayOf(p.type); if (a) return a.n * headSize({ ...p, type: a.of }); if (p.type === 'tuple') return p.components.reduce((n, c) => n + headSize(c), 0); return 32; };
const padded = (b) => { const o = new Uint8Array(Math.ceil(b.length / 32) * 32); o.set(b); return o; };
function one(p, v) {
  const a = arrayOf(p.type); if (a) { const items = encode(v.map(() => ({ ...p, type: a.of })), v); return a.n === null ? join(word(v.length), items) : items; }
  if (p.type === 'tuple') return encode(p.components, v);
  if (p.type === 'string' || p.type === 'bytes') { const b = p.type === 'string' ? utf8(v) : unhex(v); return join(word(b.length), padded(b)); }
  if (/^bytes\d/.test(p.type)) { const o = new Uint8Array(32); o.set(unhex(v)); return o; }
  if (p.type === 'function') { const o = new Uint8Array(32); o.set(unhex(v)); return o; }
  if (p.type === 'bool') return word(v ? 1 : 0);
  return word(BigInt(v));
}
export function encode(params, values) {
  const head = [], tail = []; let at = params.reduce((n, p) => n + headSize(p), 0);
  params.forEach((p, i) => { const b = one(p, values[i]); if (dynamic(p)) { head.push(word(at)); tail.push(b); at += b.length; } else head.push(b); });
  return join(...head, ...tail);
}
export function decode(params, b, start = 0) {
  let at = start; const read = (o) => { if (o + 32 > b.length) throw Error('abi: too short'); return toBig(b.subarray(o, o + 32)); };
  const small = (x) => { if (x > 1_000_000n) throw Error('abi: too long'); return Number(x); };
  const value = (p, o) => {
    const a = arrayOf(p.type);
    if (a) { let n = a.n, from = o; if (n === null) { n = small(read(o)); from = o + 32; } if (n > 4096) throw Error('abi: too long'); return decode(Array.from({ length: n }, () => ({ ...p, type: a.of })), b.subarray(from), 0); }
    if (p.type === 'tuple') return decode(p.components, b.subarray(o), 0);
    if (p.type === 'string' || p.type === 'bytes') { const n = small(read(o)); if (o + 32 + n > b.length) throw Error('abi: too short'); const x = b.slice(o + 32, o + 32 + n); return p.type === 'string' ? new TextDecoder().decode(x) : hex(x); }
    const x = read(o);
    if (p.type === 'address') return hex(b.slice(o + 12, o + 32));
    if (p.type === 'bool') return x !== 0n;
    if (/^bytes\d/.test(p.type)) return hex(b.slice(o, o + Number(p.type.slice(5))));
    if (p.type.startsWith('int')) return BigInt.asIntN(256, x);
    return x;
  };
  return params.map((p) => { let v; if (dynamic(p)) v = value(p, start + small(read(at))); else v = value(p, at); at += headSize(p); return v; });
}
export const call = (f, args = []) => join(unhex(f.selector || selector(f)), encode(f.inputs || [], args));

const ERROR = '0x08c379a0', PANIC = '0x4e487b71';
/** What a failed call says: { kind: 'panic' | 'text' | 'custom' | 'empty', … } */
export function reason(data, errors = {}) {
  if (!data || data.length < 4) return { kind: 'empty' }; const s = hex(data.subarray(0, 4)), body = data.subarray(4);
  try { if (s === PANIC) return { kind: 'panic', code: Number(toBig(body.subarray(0, 32))) }; if (s === ERROR) return { kind: 'text', text: decode([{ type: 'string' }], body)[0] }; const e = errors[s]; if (e) return { kind: 'custom', name: e.name, args: decode(e.inputs || [], body) }; } catch { /* not in the usual form */ }
  return { kind: 'custom', name: s, args: [] };
}
