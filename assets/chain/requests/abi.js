// The small part of the contract language (ABI) that the page needs: writing arguments, reading answers.
import { concat, hex, unhex, utf8, Writer } from '../core/bytes.js';
import { keccak_256 } from '../vendor/crypto.js';

const word = (v) => new Writer().u256(BigInt.asUintN(256, BigInt(v))).done(), pad = (b) => concat(b, new Uint8Array((32 - (b.length % 32)) % 32)), dynamic = (t) => t === 'string' || t === 'bytes' || t.endsWith('[]');
function one(t, v) {
  if (t.endsWith('[]')) return concat(word(v.length), encode(v.map(() => t.slice(0, -2)), v)); if (t === 'string' || t === 'bytes') { const b = t === 'string' ? utf8(v) : unhex(v); return concat(word(b.length), pad(b)); }
  if (t === 'address') { const b = unhex(v); if (b.length !== 20) throw Error('address'); return concat(new Uint8Array(12), b); } if (t === 'bool') return word(v ? 1 : 0); if (/^bytes\d+$/.test(t)) { const b = unhex(v); if (b.length !== +t.slice(5)) throw Error(t); return pad(b); }
  if (/^uint/.test(t)) { const n = BigInt(v); if (n < 0n || n >= 1n << BigInt(t.slice(4) || 256)) throw Error(t); return word(n); } throw Error(t);
}
export function encode(types, values) { const head = [], tail = []; let at = 32 * types.length; types.forEach((t, i) => { const b = one(t, values[i]); if (dynamic(t)) { head.push(word(at)); tail.push(b); at += b.length; } else head.push(b); }); return concat(...head, ...tail); }
const num = (b) => BigInt(`0x${hex(b) || '0'}`);
export function decode(types, b) {
  const at = (i) => { if (i + 32 > b.length) throw Error('short'); return b.slice(i, i + 32); }, base = (t, w) => (t === 'address' ? `0x${hex(w.slice(12))}` : t === 'bool' ? num(w) === 1n : /^bytes\d+$/.test(t) ? `0x${hex(w.slice(0, +t.slice(5)))}` : num(w));
  return types.map((t, i) => { const w = at(32 * i); if (!dynamic(t)) return base(t, w); const p = Number(num(w)), n = Number(num(at(p))); if (n > 10000) throw Error('long'); if (t === 'string') return new TextDecoder().decode(b.slice(p + 32, p + 32 + n)); if (t === 'bytes') return `0x${hex(b.slice(p + 32, p + 32 + n))}`; return Array.from({ length: n }, (_, k) => base(t.slice(0, -2), at(p + 32 + 32 * k))); });
}
const types = (x) => x.inputs.map((i) => i.type), sig = (x) => keccak_256(utf8(`${x.name}(${types(x).join(',')})`));
export const callData = (f, values) => `0x${hex(concat(sig(f).slice(0, 4), encode(types(f), values)))}`;
export const launchData = (t, values) => `0x${hex(concat(unhex(t.bytecode), encode(types(t.abi.find((x) => x.type === 'constructor')), values)))}`;
export const refusal = (abi, data) => { const b = unhex(data || '0x'); if (b.length < 4) return ''; const e = abi.find((x) => x.type === 'error' && hex(sig(x).slice(0, 4)) === hex(b.slice(0, 4))); return e ? e.name : ''; };
export const events = (abi, logs) => logs.map((l) => { const e = abi.find((x) => x.type === 'event' && `0x${hex(sig(x))}` === l.topics[0]); if (!e) return null; const rest = decode(e.inputs.filter((i) => !i.indexed).map((i) => i.type), unhex(l.data)); let t = 1; return { name: e.name, values: e.inputs.map((i) => ({ name: i.name, type: i.type, value: i.indexed ? decode([i.type], unhex(l.topics[t++]))[0] : rest.shift() })) }; }).filter(Boolean);
