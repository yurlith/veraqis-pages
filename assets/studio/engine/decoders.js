// VERAQIS Studio — small, independent decoders for the page's own check.
//
// The engine says whether a file is healthy or repaired; this file lets the page
// find out for itself. Everything here only computes checksums over what it
// decodes — nothing is stored, nothing is written, nothing touches the network.
// Every decoder takes the packed bytes and a sink(chunk) and throws DecodeError
// on the first contradiction. Plain JavaScript: runs in a worker and in Node.

export class DecodeError extends Error {}
/** Thrown by a sink that has seen enough; says nothing about the file. */
export class TooLarge extends Error {}
const fail = (m) => { throw new DecodeError(m); };

/* ---------------------------------------------------------------- checksums */
const T32 = new Uint32Array(256 * 8);
for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; T32[i] = c >>> 0; }
for (let i = 256; i < 2048; i++) T32[i] = (T32[i - 256] >>> 8) ^ T32[T32[i - 256] & 255];
export function crc32(bytes, crc = 0) {
  let c = ~crc; let i = 0; const n = bytes.length; const e = n - 7;
  for (; i < e; i += 8) {
    c ^= bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 16) | (bytes[i + 3] << 24);
    c = T32[1792 + (c & 255)] ^ T32[1536 + ((c >>> 8) & 255)] ^ T32[1280 + ((c >>> 16) & 255)] ^ T32[1024 + (c >>> 24)]
      ^ T32[768 + bytes[i + 4]] ^ T32[512 + bytes[i + 5]] ^ T32[256 + bytes[i + 6]] ^ T32[bytes[i + 7]];
  }
  for (; i < n; i++) c = (c >>> 8) ^ T32[(c ^ bytes[i]) & 255];
  return ~c >>> 0;
}

// CRC-64/XZ as two 32-bit halves.
const T64H = new Uint32Array(256); const T64L = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let h = 0; let l = i;
  for (let k = 0; k < 8; k++) { const b = l & 1; l = ((l >>> 1) | (h << 31)) >>> 0; h >>>= 1; if (b) { h ^= 0xc96c5795; l ^= 0xd7870f42; } }
  T64H[i] = h >>> 0; T64L[i] = l >>> 0;
}
export class Crc64 {
  constructor() { this.h = 0xffffffff; this.l = 0xffffffff; }
  update(b) { let { h, l } = this; for (let i = 0; i < b.length; i++) { const t = (l ^ b[i]) & 255; l = ((l >>> 8) | (h << 24)) ^ T64L[t]; h = (h >>> 8) ^ T64H[t]; } this.h = h >>> 0; this.l = l >>> 0; }
  matches(b, o) { const l = ~this.l >>> 0; const h = ~this.h >>> 0; for (let i = 0; i < 4; i++) if (b[o + i] !== ((l >>> (8 * i)) & 255) || b[o + 4 + i] !== ((h >>> (8 * i)) & 255)) return false; return true; }
}

const K = new Uint32Array(64);
{ let n = 0; const frac = (x) => ((x - Math.floor(x)) * 4294967296) >>> 0; for (let p = 2; n < 64; p++) { let ok = true; for (let q = 2; q * q <= p; q++) if (p % q === 0) { ok = false; break; } if (ok) K[n++] = frac(Math.cbrt(p)); } }
export class Sha256 {
  constructor() { this.s = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]); this.b = new Uint8Array(64); this.n = 0; this.len = 0; this.w = new Uint32Array(64); }
  block(d, o) {
    const { s, w } = this;
    for (let i = 0; i < 16; i++, o += 4) w[i] = (d[o] << 24) | (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3];
    for (let i = 16; i < 64; i++) { const x = w[i - 15]; const y = w[i - 2]; w[i] = (w[i - 16] + w[i - 7] + (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10))) | 0; }
    let [a, b, c, e, f, g, h, k] = [s[0], s[1], s[2], s[4], s[5], s[6], s[3], s[7]];
    // names: a b c h(=d) e f g k(=h)
    for (let i = 0; i < 64; i++) {
      const t1 = (k + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      k = g; g = f; f = e; e = (h + t1) | 0; h = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    s[0] += a; s[1] += b; s[2] += c; s[3] += h; s[4] += e; s[5] += f; s[6] += g; s[7] += k;
  }
  update(d) { this.len += d.length; let i = 0; if (this.n) { while (this.n < 64 && i < d.length) this.b[this.n++] = d[i++]; if (this.n < 64) return this; this.block(this.b, 0); this.n = 0; } for (; i + 64 <= d.length; i += 64) this.block(d, i); while (i < d.length) this.b[this.n++] = d[i++]; return this; }
  hex() { return Array.from(this.bytes(), (x) => x.toString(16).padStart(2, '0')).join(''); }
  bytes() { const bits = this.len * 8; const pad = new Uint8Array(((this.n < 56 ? 56 : 120) - this.n) + 8); pad[0] = 128; const v = new DataView(pad.buffer); v.setUint32(pad.length - 8, Math.floor(bits / 4294967296)); v.setUint32(pad.length - 4, bits >>> 0); this.update(pad); const o = new Uint8Array(32); const q = new DataView(o.buffer); this.s.forEach((x, i) => q.setUint32(i * 4, x)); return o; }
}
export function adler32(bytes, a0 = 1) { let a = a0 & 65535; let b = a0 >>> 16; for (let i = 0; i < bytes.length;) { const e = Math.min(i + 3800, bytes.length); for (; i < e; i++) { a += bytes[i]; b += a; } a %= 65521; b %= 65521; } return ((b << 16) | a) >>> 0; }

/* ------------------------------------------------------------------ window */
// Output window shared by the dictionary decoders: hands finished pieces to the
// sink, so memory stays at the dictionary size however large the output is.
class Window {
  constructor(size, sink) { this.buf = new Uint8Array(size); this.size = size; this.pos = 0; this.from = 0; this.total = 0; this.sink = sink; }
  put(b) { this.buf[this.pos++] = b; this.total++; if (this.pos === this.size) this.wrap(); }
  wrap() { this.flush(); this.pos = 0; this.from = 0; }
  flush() { if (this.pos > this.from) { this.sink(this.buf.subarray(this.from, this.pos)); this.from = this.pos; } }
  copy(dist, len) { if (dist > this.total || dist > this.size) fail('a reference points before the start of the data'); const { buf, size } = this; let s = this.pos - dist; if (s < 0) s += size; while (len--) { buf[this.pos++] = buf[s++]; if (s === size) s = 0; this.total++; if (this.pos === size) this.wrap(); } }
  bytes(d, i, e) { for (; i < e; i++) this.put(d[i]); }
}

/* ----------------------------------------------------------------- deflate */
const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
function huff(lens, n) {
  const count = new Uint16Array(16); const offs = new Uint16Array(16); const sym = new Uint16Array(n);
  for (let i = 0; i < n; i++) count[lens[i]]++;
  count[0] = 0; let left = 1; let used = 0;
  for (let i = 1; i < 16; i++) { left = left * 2 - count[i]; if (left < 0) fail('impossible code table'); used += count[i]; }
  for (let i = 1; i < 15; i++) offs[i + 1] = offs[i] + count[i];
  for (let i = 0; i < n; i++) if (lens[i]) sym[offs[lens[i]]++] = i;
  return { count, sym, incomplete: left > 0 && used !== 1 };
}
let fixedL; let fixedD;
/** Raw DEFLATE from d[pos…end). Returns the position just after the stream. */
export function inflate(d, pos, end, sink) {
  const w = new Window(32768, sink); let hold = 0; let nb = 0;
  const bits = (n) => { while (nb < n) { if (pos >= end) fail('the compressed data ends too early'); hold |= d[pos++] << nb; nb += 8; } const v = hold & ((1 << n) - 1); hold >>>= n; nb -= n; return v; };
  const decode = (h) => { let code = 0; let first = 0; let index = 0; for (let l = 1; l < 16; l++) { if (!nb) { if (pos >= end) fail('the compressed data ends too early'); hold = d[pos++]; nb = 8; } code |= hold & 1; hold >>>= 1; nb--; const c = h.count[l]; if (code - c < first) return h.sym[index + (code - first)]; index += c; first = (first + c) << 1; code <<= 1; } return fail('an unknown code in the compressed data'); };
  let last;
  do {
    last = bits(1); const type = bits(2);
    if (type === 0) {
      hold = 0; nb = 0; if (pos + 4 > end) fail('the compressed data ends too early');
      const len = d[pos] | (d[pos + 1] << 8); if (len !== ((~(d[pos + 2] | (d[pos + 3] << 8))) & 65535)) fail('a stored block contradicts its own length'); pos += 4;
      if (pos + len > end) fail('the compressed data ends too early'); w.bytes(d, pos, pos + len); pos += len;
    } else if (type === 3) fail('an impossible block type');
    else {
      let hl; let hd;
      if (type === 1) { if (!fixedL) { const l = new Uint8Array(288); l.fill(8, 0, 144); l.fill(9, 144, 256); l.fill(7, 256, 280); l.fill(8, 280, 288); fixedL = huff(l, 288); fixedD = huff(new Uint8Array(30).fill(5), 30); } hl = fixedL; hd = fixedD; } else {
        const nl = bits(5) + 257; const ndist = bits(5) + 1; const nc = bits(4) + 4; if (nl > 286 || ndist > 30) fail('impossible code table');
        const l = new Uint8Array(320); for (let i = 0; i < nc; i++) l[ORDER[i]] = bits(3);
        const hc = huff(l, 19); if (hc.incomplete) fail('impossible code table'); l.fill(0); let i = 0;
        while (i < nl + ndist) { const s = decode(hc); if (s < 16) l[i++] = s; else { let v = 0; let r; if (s === 16) { if (!i) fail('impossible code table'); v = l[i - 1]; r = 3 + bits(2); } else r = s === 17 ? 3 + bits(3) : 11 + bits(7); if (i + r > nl + ndist) fail('impossible code table'); while (r--) l[i++] = v; } }
        if (!l[256]) fail('impossible code table'); hl = huff(l.subarray(0, nl), nl); hd = huff(l.slice(nl, nl + ndist), ndist); if (hl.incomplete || hd.incomplete) fail('impossible code table');
      }
      for (;;) {
        const s = decode(hl); if (s < 256) w.put(s); else if (s === 256) break;
        else { const k = s - 257; if (k >= 29) fail('an unknown code in the compressed data'); const len = LB[k] + bits(LE[k]); const ds = decode(hd); if (ds > 29) fail('an unknown code in the compressed data'); w.copy(DB[ds] + bits(DE[ds]), len); }
      }
    }
  } while (!last);
  w.flush(); return pos;
}

/* ------------------------------------------------------------------- bzip2 */
const BT = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i << 24; for (let k = 0; k < 8; k++) c = c & 0x80000000 ? (c << 1) ^ 0x04c11db7 : c << 1; BT[i] = c >>> 0; }
/** One bzip2 stream from d[pos…]. Checks every block checksum and the stream checksum. Returns { pos, blocks }. */
export function bunzip2(d, pos, end, sink, onBlock = null) {
  if (pos + 4 > end || d[pos] !== 0x42 || d[pos + 1] !== 0x5a || d[pos + 2] !== 0x68 || d[pos + 3] < 0x31 || d[pos + 3] > 0x39) fail('no bzip2 start mark');
  const max = (d[pos + 3] - 48) * 100000; pos += 4; let hold = 0; let nb = 0; let combined = 0; let blocks = 0;
  const bit = () => { if (!nb) { if (pos >= end) fail('the compressed data ends too early'); hold = d[pos++]; nb = 8; } return (hold >>> --nb) & 1; };
  const bits = (n) => { let v = 0; while (n > 0) { if (!nb) { if (pos >= end) fail('the compressed data ends too early'); hold = d[pos++]; nb = 8; } const t = Math.min(n, nb); v = v * (1 << t) + ((hold >>> (nb - t)) & ((1 << t) - 1)); nb -= t; n -= t; } return v; };
  const tt = new Uint32Array(max); const out = new Uint8Array(65536);
  for (;;) {
    const a = bits(24); const b = bits(24);
    if (a === 0x177245 && b === 0x385090) { const want = bits(32); if ((combined >>> 0) !== want) fail('the checksum of the whole stream does not match'); return { pos, blocks }; }
    if (a !== 0x314159 || b !== 0x265359) fail('a block does not start where it should');
    const want = bits(32); if (bit()) fail('an old bzip2 variant that is not read here'); const orig = bits(24);
    const m16 = bits(16); const seq = []; for (let i = 0; i < 16; i++) if (m16 & (0x8000 >> i)) { const m = bits(16); for (let j = 0; j < 16; j++) if (m & (0x8000 >> j)) seq.push(i * 16 + j); }
    if (!seq.length) fail('an empty symbol table'); const ns = seq.length + 2;
    const ng = bits(3); const nsel = bits(15); if (ng < 2 || ng > 6 || !nsel) fail('impossible code table');
    const mtf = []; for (let i = 0; i < ng; i++) mtf[i] = i; const sel = new Uint8Array(nsel);
    for (let i = 0; i < nsel; i++) { let j = 0; while (bit()) if (++j >= ng) fail('impossible code table'); const v = mtf.splice(j, 1)[0]; mtf.unshift(v); sel[i] = v; }
    const tables = [];
    for (let t = 0; t < ng; t++) {
      const len = new Uint8Array(ns); let l = bits(5); for (let i = 0; i < ns; i++) { for (;;) { if (l < 1 || l > 20) fail('impossible code table'); if (!bit()) break; l += bit() ? -1 : 1; } len[i] = l; }
      const base = new Int32Array(22); const lim = new Int32Array(22).fill(-1); const perm = []; let mn = 32; let mx = 0; for (const x of len) { if (x < mn) mn = x; if (x > mx) mx = x; }
      let code = 0; for (let x = mn; x <= mx; x++) { base[x] = perm.length - code; for (let i = 0; i < ns; i++) if (len[i] === x) { perm.push(i); code++; } lim[x] = code - 1; code <<= 1; }
      tables.push({ base, lim, perm, mn, mx });
    }
    const list = Uint8Array.from(seq); let n = 0; let gi = 0; let left = 0; let tb; let run = 0; let rb = 1; const eob = ns - 1; const cnt = new Uint32Array(256);
    for (;;) {
      if (!left) { if (gi >= nsel) fail('the compressed data does not fit its table'); tb = tables[sel[gi++]]; left = 50; } left--;
      let l = tb.mn; let v = 0; for (let i = 0; i < l; i++) v = (v << 1) | bit(); while (v > tb.lim[l]) { if (++l > tb.mx) fail('an unknown code in the compressed data'); v = (v << 1) | bit(); }
      const s = tb.perm[v + tb.base[l]]; if (s === undefined) fail('an unknown code in the compressed data');
      if (s < 2) { run += rb << s; rb <<= 1; if (run > max) fail('a block is larger than allowed'); continue; }
      if (run) { if (n + run > max) fail('a block is larger than allowed'); const c = list[0]; cnt[c] += run; while (run--) tt[n++] = c; run = 0; } rb = 1;
      if (s === eob) break; if (n >= max) fail('a block is larger than allowed');
      const c = list[s - 1]; list.copyWithin(1, 0, s - 1); list[0] = c; cnt[c]++; tt[n++] = c;
    }
    if (orig >= n) fail('a block points outside itself');
    let sum = 0; const start = new Uint32Array(256); for (let i = 0; i < 256; i++) { start[i] = sum; sum += cnt[i]; } for (let i = 0; i < n; i++) tt[start[tt[i] & 255]++] |= i << 8;
    let p = tt[orig] >>> 8; let crc = 0xffffffff; let o = 0; let prev = -1; let same = 0; const emit = (c) => { crc = ((crc << 8) ^ BT[((crc >>> 24) ^ c) & 255]) >>> 0; out[o++] = c; if (o === 65536) { sink(out); o = 0; } };
    for (let i = 0; i < n; i++) { const e = tt[p]; const c = e & 255; p = e >>> 8; if (same === 4) { for (let k = 0; k < c; k++) emit(prev); same = 0; prev = -1; continue; } if (c === prev) same++; else { prev = c; same = 1; } emit(c); }
    if (o) sink(out.subarray(0, o));
    crc = ~crc >>> 0; if (crc !== want) fail('the checksum of a block does not match'); combined = (((combined << 1) | (combined >>> 31)) ^ crc) >>> 0; blocks++; if (onBlock) onBlock(blocks);
  }
}

/* ------------------------------------------------------------ LZMA, LZMA2 */
class Lzma {
  constructor(dict, sink) { this.w = new Window(Math.max(4096, dict), sink); this.probs = null; this.state = 0; this.r0 = this.r1 = this.r2 = this.r3 = 0; }
  props(b) { if (b >= 225) fail('impossible LZMA settings'); this.lc = b % 9; b = Math.floor(b / 9); this.lp = b % 5; this.pb = Math.floor(b / 5); this.probs = new Uint16Array(1984 + (0x300 << (this.lc + this.lp))); }
  reset() { this.probs.fill(1024); this.state = 0; this.r0 = this.r1 = this.r2 = this.r3 = 0; }
  // layout: isMatch 0(192) isRep 192 isRepG0 204 G1 216 G2 228 isRep0Long 240(192) posSlot 432(256) spec 688(128) align 816(16) lenM 832 (2+8*8... see len()) literal 1984
  run(d, pos, end, size, exact) {
    const { w, probs } = this; if (!probs) fail('data before its settings');
    if (pos + 5 > end) fail('the compressed data ends too early'); if (d[pos] !== 0) fail('a compressed part does not start as it should');
    let code = ((d[pos + 1] << 24) | (d[pos + 2] << 16) | (d[pos + 3] << 8) | d[pos + 4]) >>> 0; let range = 0xffffffff; pos += 5;
    const bit = (i) => { const p = probs[i]; const bound = (range >>> 11) * p; let r; if (code < bound) { range = bound; probs[i] = p + ((2048 - p) >>> 5); r = 0; } else { range -= bound; code -= bound; probs[i] = p - (p >>> 5); r = 1; } if (range < 16777216) { if (pos >= end) fail('the compressed data ends too early'); range = (range * 256) >>> 0; code = (code * 256 + d[pos++]) >>> 0; } return r; };
    const direct = (n) => { let v = 0; while (n--) { range >>>= 1; if (code >= range) { code -= range; v = v * 2 + 1; } else v *= 2; if (range < 16777216) { if (pos >= end) fail('the compressed data ends too early'); range = (range * 256) >>> 0; code = (code * 256 + d[pos++]) >>> 0; } } return v; };
    const tree = (b, n) => { let m = 1; for (let i = 0; i < n; i++) m = (m << 1) | bit(b + m); return m - (1 << n); };
    const rev = (b, n) => { let m = 1; let v = 0; for (let i = 0; i < n; i++) { const x = bit(b + m); m = (m << 1) | x; v |= x << i; } return v; };
    const len = (b, ps) => (!bit(b) ? tree(b + 2 + ps * 8, 3) : !bit(b + 1) ? 8 + tree(b + 130 + ps * 8, 3) : 16 + tree(b + 258, 8));
    const pm = (1 << this.pb) - 1; const lm = (1 << this.lp) - 1; const { lc } = this; const goal = w.total + size; let { state, r0, r1, r2, r3 } = this; const LEN = 832; const REP = 1408; const LIT = 1984;
    while (w.total < goal) {
      const ps = w.total & pm;
      if (!bit(state * 16 + ps)) {
        const prev = w.total ? w.buf[(w.pos || w.size) - 1] : 0; const b = LIT + 0x300 * (((w.total & lm) << lc) + (prev >>> (8 - lc))); let s = 1;
        if (state >= 7) { if (r0 >= w.total || r0 >= w.size) fail('a reference points before the start of the data'); let i = w.pos - r0 - 1; if (i < 0) i += w.size; let mb = w.buf[i]; do { const x = (mb >>> 7) & 1; mb <<= 1; const y = bit(b + ((1 + x) << 8) + s); s = (s << 1) | y; if (x !== y) break; } while (s < 256); }
        while (s < 256) s = (s << 1) | bit(b + s); w.put(s & 255); state = state < 4 ? 0 : state < 10 ? state - 3 : state - 6; continue;
      }
      let l;
      if (bit(192 + state)) {
        if (!w.total) fail('a repeat before any data');
        if (!bit(204 + state)) { if (!bit(240 + state * 16 + ps)) { state = state < 7 ? 9 : 11; w.copy(r0 + 1, 1); continue; } } else { let x; if (!bit(216 + state)) x = r1; else { if (!bit(228 + state)) x = r2; else { x = r3; r3 = r2; } r2 = r1; } r1 = r0; r0 = x; }
        l = len(REP, ps); state = state < 7 ? 8 : 11;
      } else {
        r3 = r2; r2 = r1; r1 = r0; l = len(LEN, ps); state = state < 7 ? 7 : 10;
        const slot = tree(432 + Math.min(l, 3) * 64, 6);
        if (slot < 4) r0 = slot; else { const n = (slot >>> 1) - 1; r0 = (2 | (slot & 1)) * 2 ** n; if (slot < 14) r0 += rev(688 + r0 - slot, n); else { r0 += direct(n - 4) * 16; r0 += rev(816, 4); } }
        if (r0 === 0xffffffff) { if (exact) fail('the data ends before its declared size'); break; }
      }
      l += 2; if (w.total + l > goal) fail('the data is longer than declared'); w.copy(r0 + 1, l);
    }
    if (exact === 'end' && pos < end && code !== 0) { /* an optional end mark may follow */ if (bit(state * 16 + (w.total & pm)) && !bit(192 + state)) { const l = len(LEN, w.total & pm); const slot = tree(432 + Math.min(l, 3) * 64, 6); if (slot === 63) { direct(26); rev(816, 4); } } }
    if (code !== 0) fail('a compressed part does not end cleanly');
    Object.assign(this, { state, r0, r1, r2, r3 }); return pos;
  }
}
/** LZMA with 5 bytes of settings, exactly `size` bytes of output. */
export function unlzma(props, d, pos, end, size, sink) {
  const dict = (props[1] | (props[2] << 8) | (props[3] << 16) | (props[4] << 24)) >>> 0;
  const z = new Lzma(Math.min(dict, Math.max(4096, size)), sink); z.props(props[0]); z.reset(); const p = z.run(d, pos, end, size, 'end'); z.w.flush(); return p;
}
export const lzma2Dict = (b) => (b > 40 ? fail('impossible LZMA2 settings') : b === 40 ? 0xffffffff : (2 | (b & 1)) * 2 ** ((b >> 1) + 11));
/** LZMA2 chunks until the end mark. Returns the position after it. */
export function unlzma2(dictByte, d, pos, end, sink, size = Infinity) {
  const z = new Lzma(Math.min(lzma2Dict(dictByte), Math.max(4096, size), 1 << 28), sink); let needDict = true; let needProps = true; let needState = true;
  for (;;) {
    if (pos >= end) fail('the compressed data ends too early'); const c = d[pos++]; if (c === 0) break;
    if (c === 1 || c >= 0xe0) { needDict = false; z.w.wrap(); z.w.total = 0; } else if (needDict) fail('a part refers to data that is not there');
    if (c >= 0x80) {
      if (pos + 5 > end) fail('the compressed data ends too early'); const un = ((c & 31) << 16) + (d[pos] << 8) + d[pos + 1] + 1; const pk = (d[pos + 2] << 8) + d[pos + 3] + 1; pos += 4; const how = (c >> 5) & 3;
      if (how >= 2) { z.props(d[pos++]); if (z.lc + z.lp > 4) fail('impossible LZMA settings'); needProps = false; } else if (needProps) fail('data before its settings');
      if (how >= 1) { z.reset(); needState = false; } else if (needState) fail('data before its settings');
      if (pos + pk > end) fail('the compressed data ends too early'); const q = z.run(d, pos, pos + pk, un, true); if (q !== pos + pk) fail('a compressed part has the wrong length'); pos = q;
    } else { if (c > 2) fail('an unknown part in the compressed data'); if (pos + 2 > end) fail('the compressed data ends too early'); const n = (d[pos] << 8) + d[pos + 1] + 1; pos += 2; if (pos + n > end) fail('the compressed data ends too early'); z.w.bytes(d, pos, pos + n); pos += n; }
  }
  z.w.flush(); return pos;
}

/** The x86 branch filter 7-Zip puts in front of programs (.exe, .dll). Works on the whole data in place. */
export function unbcj(d) {
  let i = 0; let mask = 0; let last = -5; const n = d.length - 4; const bad = (b) => b === 0 || b === 255;
  while (i < n) {
    if ((d[i] & 254) !== 0xe8) { i++; continue; }
    const gap = i - last; last = i; if (gap > 5) mask = 0; else { for (let k = 0; k < gap; k++) { mask = (mask & 0x77) << 1; } }
    const b = d[i + 4];
    if (bad(b) && [1, 1, 1, 0, 1, 0, 0, 0][(mask >>> 1) & 7] && (mask >>> 1) < 16) {
      let src = (d[i + 1] | (d[i + 2] << 8) | (d[i + 3] << 16) | (b << 24)) >>> 0; let dst;
      for (;;) { dst = (src - (i + 5)) >>> 0; if (mask === 0) break; const k = [0, 1, 2, 2, 3, 3, 3, 3][mask >>> 1]; const c = (dst >>> (24 - k * 8)) & 255; if (!bad(c)) break; src = (dst ^ ((2 ** (32 - k * 8)) - 1)) >>> 0; }
      dst = (dst & 0x01ffffff) | (0 - (dst & 0x01000000)); d[i + 1] = dst; d[i + 2] = dst >>> 8; d[i + 3] = dst >>> 16; d[i + 4] = dst >>> 24; i += 5; last = i - 5; mask = 0; last = i - 1; continue;
    }
    i++; mask |= 1; if (bad(b)) mask |= 16;
  }
  return d;
}
