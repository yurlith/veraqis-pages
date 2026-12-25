// The check number of a ZIP file (CRC-32) and three ordinary ways to find one flipped bit. No page code in here: the tests run it in Node.
const POLY = 0xEDB88320, T = Array.from({ length: 8 }, () => new Uint32Array(256));
for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ POLY : c >>> 1; T[0][i] = c >>> 0; }
for (let t = 1; t < 8; t++) for (let i = 0; i < 256; i++) T[t][i] = (T[t - 1][i] >>> 8) ^ T[0][T[t - 1][i] & 255];
const [T0, T1, T2, T3, T4, T5, T6, T7] = T, LOG = new Map(Array.from({ length: 8 }, (_, b) => [1 << b, b]));

/** CRC-32 of buf[from … to): the whole file is read, eight bytes at a time. */
export function crc32(buf, from = 0, to = buf.length) {
  let c = -1, i = from; const last = to - 7;
  for (; i < last; i += 8) {
    c ^= buf[i] | (buf[i + 1] << 8) | (buf[i + 2] << 16) | (buf[i + 3] << 24);
    c = T7[c & 255] ^ T6[(c >>> 8) & 255] ^ T5[(c >>> 16) & 255] ^ T4[c >>> 24] ^ T3[buf[i + 4]] ^ T2[buf[i + 5]] ^ T1[buf[i + 6]] ^ T0[buf[i + 7]];
  }
  for (; i < to; i++) c = T0[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}
export const hex = (x) => (x >>> 0).toString(16).toUpperCase().padStart(8, '0');

// Candidate number i means: bit (i mod 8) of byte ⌊i / 8⌋ of the file is wrong.
export const place = (i) => ({ byte: Math.floor(i / 8), bit: i % 8 });

/** CRC-32 is linear: turning one bit over changes the number by an amount that depends only on where the bit stands, not on the text.
    Calls found(i) for every candidate whose amount is one of the wanted ones. This asks about all 8 × length candidates. */
export function askAll(length, wanted, found) {
  const d = new Uint32Array(8), w = [...new Set(wanted.map((x) => x >>> 0))]; for (let b = 0; b < 8; b++) d[b] = T0[1 << b];
  for (let p = length - 1; p >= 0; p--) for (let b = 0; b < 8; b++) { const x = d[b]; for (let j = 0; j < w.length; j++) if (x === w[j]) found(p * 8 + b); d[b] = T0[x & 255] ^ (x >>> 8); }
}
/** The amount by which the number changes if candidate i is turned over. */
export function change(length, i) { let d = T0[1 << (i % 8)]; for (let p = length - 1 - Math.floor(i / 8); p > 0; p--) d = T0[d & 255] ^ (d >>> 8); return d >>> 0; }

/** Way 1, one after another: turn a bit, read the whole file, compare. Stops at `until` (a performance.now() value). */
export function oneByOne(data, targets, now = () => performance.now(), until = Infinity) {
  const copy = data.slice(), all = 8 * data.length; let i = 0;
  for (; i < all; i++) {
    const p = i >> 3, m = 1 << (i & 7); copy[p] ^= m; const c = crc32(copy); copy[p] ^= m;
    if (targets.includes(c)) return { found: i, checks: i + 1 };
    if ((data.length > 4096 || (i & 255) === 255) && now() > until) return { found: -1, checks: i + 1, stopped: i + 1 < all };
  }
  return { found: -1, checks: all };
}

/** Way 2, the direct way: walk back through the file with the difference of the two numbers. One table look-up per byte. */
const BACK = new Uint8Array(256); for (let i = 0; i < 256; i++) BACK[T0[i] >>> 24] = i;
export function direct(length, difference) {
  let d = difference >>> 0;
  for (let p = length - 1, looks = 1; p >= 0; p--, looks++) {
    const k = BACK[d >>> 24]; d = (((d ^ T0[k]) << 8) | k) >>> 0;
    if (d < 256 && LOG.has(d)) return { found: p * 8 + LOG.get(d), looks };
  }
  return { found: -1, looks: length };
}

/** Way 3, small and large steps: about 2·√N steps for N places. One step back by a bit is a division by x, m of them are one matrix. */
const back1 = (d) => (d & 0x80000000 ? (((d ^ POLY) << 1) | 1) >>> 0 : (d << 1) >>> 0);
const apply = (cols, d) => { let r = 0; for (let b = 0; d; b++, d >>>= 1) if (d & 1) r ^= cols[b]; return r >>> 0; };
export function leaps(length, difference) {
  const N = 8 * length, m = Math.ceil(Math.sqrt(N)), small = new Map(); let d = POLY >>> 0, steps = 0;
  for (let j = 0; j < m; j++, steps++) { small.set(d, j); d = (d & 1 ? (d >>> 1) ^ POLY : d >>> 1) >>> 0; }
  const cols = Array.from({ length: 32 }, (_, b) => { let c = (1 << b) >>> 0; for (let j = 0; j < m; j++) c = back1(c); return c; });
  let x = difference >>> 0;
  for (let a = 0; a * m < N; a++, steps++) {
    const j = small.get(x);
    if (j !== undefined) { const back = a * m + j; if (back < N) return { found: 8 * (length - 1 - (back >> 3)) + (7 - (back & 7)), steps: steps + 1 }; }
    x = apply(cols, x);
  }
  return { found: -1, steps };
}
