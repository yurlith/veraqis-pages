// VERAQIS test chain — bytes. One value has exactly one encoding, and one encoding has exactly one value:
// numbers have a fixed width, byte strings carry a 4-byte length, nothing may be left over at the end.
// Two encodings for the same thing would mean two hashes for the same payment, a classic source of attacks.

/** A rule of the chain was broken. `code` is stable, tests and the page's texts refer to it. */
export class Reject extends Error {
  constructor(code, detail = '') { super(detail ? `${code}: ${detail}` : code); this.name = 'Reject'; this.code = code; this.detail = detail; }
}
export const need = (ok, code, detail) => { if (!ok) throw new Reject(code, detail); };

export const ZERO32 = new Uint8Array(32), EMPTY = new Uint8Array(0);
export const hex = (b) => { let s = ''; for (const x of b) s += x.toString(16).padStart(2, '0'); return s; };
export const unhex = (s) => { need(typeof s === 'string', 'encoding/hex'); if (s.startsWith('0x')) s = s.slice(2); need(/^([0-9a-f]{2})*$/i.test(s), 'encoding/hex'); const b = new Uint8Array(s.length / 2); for (let i = 0; i < b.length; i++) b[i] = parseInt(s.substr(2 * i, 2), 16); return b; };
export const utf8 = (s) => new TextEncoder().encode(s);
export const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };
export const compare = (a, b) => { const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i] - b[i]; return a.length - b.length; };
export const concat = (...p) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };

const MAX = { 1: 0xffn, 2: 0xffffn, 4: 0xffffffffn, 8: (1n << 64n) - 1n, 16: (1n << 128n) - 1n, 32: (1n << 256n) - 1n };
export class Writer {
  parts = [];
  uint(v, width) {
    const n = typeof v === 'bigint' ? v : BigInt(Number.isSafeInteger(v) ? v : -1); need(n >= 0n && n <= MAX[width], 'encoding/number', `${v} does not fit ${width} bytes`);
    const b = new Uint8Array(width); let x = n; for (let i = width - 1; i >= 0; i--) { b[i] = Number(x & 255n); x >>= 8n; } this.parts.push(b); return this;
  }
  u8(v) { return this.uint(v, 1); } u16(v) { return this.uint(v, 2); } u32(v) { return this.uint(v, 4); } u64(v) { return this.uint(v, 8); } u128(v) { return this.uint(v, 16); } u256(v) { return this.uint(v, 32); }
  fixed(b, length) { need(b instanceof Uint8Array && b.length === length, 'encoding/length', `expected ${length} bytes`); this.parts.push(b); return this; }
  bytes(b) { need(b instanceof Uint8Array, 'encoding/bytes'); this.u32(b.length); this.parts.push(b); return this; }
  list(items, write) { this.u32(items.length); for (const x of items) write(this, x); return this; }
  done() { return concat(...this.parts); }
}
export class Reader {
  constructor(b) { need(b instanceof Uint8Array, 'encoding/bytes'); this.b = b; this.i = 0; }
  take(n) { need(this.i + n <= this.b.length, 'encoding/short'); const r = this.b.slice(this.i, this.i + n); this.i += n; return r; }
  uint(width) { let x = 0n; for (const v of this.take(width)) x = (x << 8n) | BigInt(v); return x; }
  u8() { return Number(this.uint(1)); } u16() { return Number(this.uint(2)); } u32() { return Number(this.uint(4)); } u64() { return this.uint(8); } u128() { return this.uint(16); } u256() { return this.uint(32); }
  num64() { const x = this.uint(8); need(x <= BigInt(Number.MAX_SAFE_INTEGER), 'encoding/number'); return Number(x); }
  fixed(n) { return this.take(n); }
  bytes(max = 1 << 24) { const n = this.u32(); need(n <= max, 'encoding/too-long', `${n} > ${max}`); return this.take(n); }
  list(read, max = 1 << 16) { const n = this.u32(); need(n <= max, 'encoding/too-long', `${n} > ${max}`); const out = []; for (let i = 0; i < n; i++) out.push(read(this)); return out; }
  end() { need(this.i === this.b.length, 'encoding/trailing', `${this.b.length - this.i} extra bytes`); }
}
