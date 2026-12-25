// Unpacks "deflated" data (RFC 1951). Own code instead of DecompressionStream, because the search has to unpack the same small file
// thousands of times, one after another, and stop at the first contradiction.
const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15], FAST = 9;
const REV = new Uint16Array(1 << FAST); for (let i = 0; i < 1 << FAST; i++) { let r = 0; for (let b = 0; b < FAST; b++) if (i & (1 << b)) r |= 1 << (FAST - 1 - b); REV[i] = r; }

class Code { // a Huffman code: a table for words of up to 9 bits, counting for longer ones
  constructor(size) { this.count = new Uint16Array(16); this.symbol = new Uint16Array(size); this.fast = new Uint16Array(1 << FAST); this.offs = new Uint16Array(16); }
  /** 0 = complete, > 0 = incomplete, < 0 = impossible */
  build(len, from, n) {
    const { count, symbol, fast, offs } = this; count.fill(0); fast.fill(0);
    for (let i = 0; i < n; i++) count[len[from + i]]++;
    if (count[0] === n) return 0;
    let left = 1; for (let l = 1; l < 16; l++) { left = (left << 1) - count[l]; if (left < 0) return left; }
    offs[1] = 0; for (let l = 1; l < 15; l++) offs[l + 1] = offs[l] + count[l];
    for (let i = 0; i < n; i++) if (len[from + i]) symbol[offs[len[from + i]]++] = i;
    let word = 0, index = 0;
    for (let l = 1; l <= FAST; l++) { for (let j = 0; j < count[l]; j++, index++, word++) { const entry = (symbol[index] << 4) | l; for (let k = REV[word << (FAST - l)]; k < 1 << FAST; k += 1 << l) fast[k] = entry; } word <<= 1; }
    return left;
  }
}
const lit = new Code(288), dist = new Code(32), lens = new Code(19), L = new Uint8Array(320), fixedLit = new Code(288), fixedDist = new Code(32);
L.fill(8, 0, 144); L.fill(9, 144, 256); L.fill(7, 256, 280); L.fill(8, 280, 288); fixedLit.build(L, 0, 288); L.fill(5, 0, 30); fixedDist.build(L, 0, 30);

let src, pos, end, hold, bits;
const need = (n) => { while (bits < n) { if (pos >= end) return false; hold |= src[pos++] << bits; bits += 8; } return true; };
const take = (n) => { const v = hold & ((1 << n) - 1); hold >>>= n; bits -= n; return v; };
function word(code) {
  while (bits < 15 && pos < end) { hold |= src[pos++] << bits; bits += 8; }
  const e = code.fast[hold & 511]; if (e) { const l = e & 15; if (l > bits) return -1; hold >>>= l; bits -= l; return e >>> 4; }
  let c = 0, first = 0, index = 0, h = hold;
  for (let l = 1; l < 16; l++) { if (l > bits) return -1; c |= h & 1; h >>>= 1; const n = code.count[l]; if (c - n < first) { hold >>>= l; bits -= l; return code.symbol[index + (c - first)]; } index += n; first = (first + n) << 1; c <<= 1; }
  return -1;
}
/** Unpacks data[from … to) into out. Returns the number of bytes written, or -1 as soon as the data contradicts itself or does not fit into out. */
export function inflate(data, from, to, out) {
  src = data; pos = from; end = to; hold = 0; bits = 0; let o = 0; const max = out.length;
  for (let final = 0; !final;) {
    if (!need(3)) return -1; final = take(1); const type = take(2); let A = fixedLit, B = fixedDist;
    if (type === 3) return -1;
    if (type === 0) {
      pos -= bits >> 3; hold = 0; bits = 0; if (pos + 4 > end) return -1; // back to the start of a byte
      const n = src[pos] | (src[pos + 1] << 8); if ((n ^ 0xFFFF) !== (src[pos + 2] | (src[pos + 3] << 8))) return -1; pos += 4;
      if (pos + n > end || o + n > max) return -1; out.set(src.subarray(pos, pos + n), o); o += n; pos += n; continue;
    }
    if (type === 2) {
      if (!need(14)) return -1; const nl = take(5) + 257, nd = take(5) + 1, nc = take(4) + 4; if (nl > 286 || nd > 30) return -1;
      L.fill(0, 0, 19); for (let i = 0; i < nc; i++) { if (!need(3)) return -1; L[ORDER[i]] = take(3); }
      if (lens.build(L, 0, 19) !== 0) return -1;
      for (let i = 0; i < nl + nd;) {
        const s = word(lens); if (s < 0) return -1; if (s < 16) { L[i++] = s; continue; }
        let v = 0, n; if (s === 16) { if (!i || !need(2)) return -1; v = L[i - 1]; n = 3 + take(2); } else if (s === 17) { if (!need(3)) return -1; n = 3 + take(3); } else { if (!need(7)) return -1; n = 11 + take(7); }
        if (i + n > nl + nd) return -1; while (n--) L[i++] = v;
      }
      if (!L[256]) return -1;
      let e = lit.build(L, 0, nl); if (e && (e < 0 || nl !== lit.count[0] + lit.count[1])) return -1;
      e = dist.build(L, nl, nd); if (e && (e < 0 || nd !== dist.count[0] + dist.count[1])) return -1;
      A = lit; B = dist;
    }
    for (;;) {
      let s = word(A); if (s < 0) return -1;
      if (s < 256) { if (o === max) return -1; out[o++] = s; continue; }
      if (s === 256) break;
      s -= 257; if (s > 28 || !need(LX[s])) return -1; const n = LB[s] + take(LX[s]), t = word(B); if (t < 0 || t > 29 || !need(DX[t])) return -1;
      const back = DB[t] + take(DX[t]); if (back > o || o + n > max) return -1;
      for (let i = 0; i < n; i++, o++) out[o] = out[o - back];
    }
  }
  return o;
}
