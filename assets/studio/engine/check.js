// VERAQIS Studio — the page's own look at a file, independent of the engine.
//
// The engine gives some files a full health score that it never looked into, and
// some repairs only make a damaged file look whole. So the page checks for
// itself: it reads the file's structure, decodes what it can and compares every
// stored checksum. It never repairs, never guesses, and says "whole" about
// nothing — only which contents matched their own checksums, which did not, and
// what a format has no checksum for.
//
// Verdicts:  confirmed  every file inside matched its checksum, nothing contradicts
//            clean      nothing wrong found, but this format has no checksum for its contents
//            damaged    at least one contradiction, gap or cut
//            locked     encrypted: the contents cannot be checked without the password
//            partial    some contents were confirmed, others use something not read here
//            unchecked  not a format this page can check (or too large for it)
// Text never lives here: every finding is an id with values, worded in messages.js.
import { crc32, Crc64, Sha256, adler32, inflate, bunzip2, unlzma, unlzma2, unbcj, DecodeError, TooLarge } from './decoders.js';
import { identification, whole } from '../../zip-checker/format-id.js';

export const MAX_CHECK = 300 * 1024 * 1024;   // read into memory at once
const MAX_OUT = 2 * 1024 * 1024 * 1024;       // decoded bytes for one file inside
const MAX_FOUND = 40;

const u16 = (d, o) => d[o] | (d[o + 1] << 8);
const u32 = (d, o) => (d[o] | (d[o + 1] << 8) | (d[o + 2] << 16) | (d[o + 3] << 24)) >>> 0;
const u64 = (d, o) => u32(d, o) + u32(d, o + 4) * 4294967296;
const b16 = (d, o) => (d[o] << 8) | d[o + 1];
const b32 = (d, o) => ((d[o] << 24) | (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3]) >>> 0;
const utf8 = new TextDecoder('utf-8', { fatal: true });
const text = (b) => { try { return utf8.decode(b); } catch { let s = ''; for (const c of b) s += String.fromCharCode(c); return s; } };
const latin = (d, a, b) => { let s = ''; for (let i = Math.max(0, a); i < Math.min(b, d.length); i++) s += String.fromCharCode(d[i]); return s; };
const at = (d, o, sig) => { for (let i = 0; i < sig.length; i++) if (d[o + i] !== sig[i]) return false; return o >= 0 && o + sig.length <= d.length; };
const find = (d, sig, from, to = d.length) => { const e = Math.min(to, d.length) - sig.length; for (let i = d.indexOf(sig[0], from); i >= 0 && i <= e; i = d.indexOf(sig[0], i + 1)) if (at(d, i, sig)) return i; return -1; };
const isZero = (d, a, b) => { for (let i = a; i < b; i++) if (d[i]) return false; return true; };

class Report {
  constructor(format) { this.format = format; this.verdict = null; this.files = []; this.problems = []; this.notes = []; this.traps = []; this.more = 0; }
  /** Bytes that do not belong to the archive, in front of it or behind it. */
  foreign(id, n, d) { this.note(id, { n }); const f = (this.extra ||= { front: 0, behind: 0 }); if (id === 'zip.after') f.behind += n; else { f.front += n; f.program = d[0] === 0x4d && d[1] === 0x5a || d[0] === 0x7f && d[1] === 0x45 || d[0] === 0x23 && d[1] === 0x21; } return this; }
  bad(id, v = {}) { if (this.problems.length < MAX_FOUND) this.problems.push({ id, v }); else this.more++; return this; }
  note(id, v = {}) { if (this.notes.length < MAX_FOUND) this.notes.push({ id, v }); return this; }
  trap(id, v = {}) { if (this.traps.length < MAX_FOUND) this.traps.push({ id, v }); return this; }
  file(name, size, state, why = null, extra = null) { const f = { name, size, state, why, ...extra }; this.files.push(f); return f; }
  done(hasSums = true) {
    const c = { files: 0, ok: 0, bad: 0, cut: 0, lost: 0, locked: 0, open: 0 };
    for (const f of this.files) { if (f.dir) continue; c.files++; c[f.state]++; }
    this.counts = c;
    if (!this.verdict) {
      this.verdict = this.problems.length || c.bad || c.cut || c.lost ? 'damaged' : c.locked ? 'locked'
        : !hasSums ? 'clean' : c.open ? (c.ok ? 'partial' : 'unchecked') : 'confirmed';
    }
    return this;
  }
}
/** Runs a decoder and says how it went: { n, crc } or { error } or { big }. */
function run(fn, most = MAX_OUT) {
  let n = 0; let crc = 0;
  try { const pos = fn((b) => { crc = crc32(b, crc); n += b.length; if (n > most) throw new TooLarge(); }); return { n, crc, pos }; } catch (e) {
    if (most < MAX_OUT && e instanceof TooLarge) return { error: 'it unpacks to more than it says', over: true, n, crc };
    if (e instanceof TooLarge) return { big: true, n, crc }; if (e instanceof DecodeError) return { error: e.message, n, crc }; if (e instanceof RangeError) return { big: true, n, crc }; throw e;
  }
}

/* --------------------------------------------------------------------- ZIP */
const LFH = [0x50, 0x4b, 3, 4]; const CDH = [0x50, 0x4b, 1, 2];
const zipName = (b) => text(b);
const readable = (m) => m === 0 || m === 8 || m === 12 || m === 14;

function zipData(d, a, e, method, most) {
  if (method === 0) return run((s) => { for (let i = a; i < e; i += 1 << 20) s(d.subarray(i, Math.min(e, i + (1 << 20)))); return e; });
  if (method === 8) return run((s) => inflate(d, a, e, s), most);
  if (method === 12) return run((s) => { let p = a; do p = bunzip2(d, p, e, s).pos; while (p < e); return p; }, most);
  return null;
}
const zipLzma = (d, a, e, size) => run((s) => { const p = u16(d, a + 2); return unlzma(d.subarray(a + 4, a + 4 + p), d, a + 4 + p, e, size, s); });

function localHeader(d, o) {
  if (o < 0 || o + 30 > d.length || !at(d, o, LFH)) return null;
  const n = u16(d, o + 26); const x = u16(d, o + 28); if (o + 30 + n > d.length) return null;
  const h = { offset: o, version: u16(d, o + 4), flags: u16(d, o + 6), method: u16(d, o + 8), time: u32(d, o + 10), crc: u32(d, o + 14), csize: u32(d, o + 18), usize: u32(d, o + 22), nameBytes: d.subarray(o + 30, o + 30 + n), data: o + 30 + n + x };
  if (h.csize === 0xffffffff || h.usize === 0xffffffff) zip64(d, o + 30 + n, x, h, ['usize', 'csize']);
  return h;
}
function zip64(d, o, len, h, keys) {
  for (let i = o; i + 4 <= o + len && i + 4 <= d.length;) { const id = u16(d, i); const n = u16(d, i + 2); if (id === 1) { let p = i + 4; for (const k of keys) if (h[k] === 0xffffffff && p + 8 <= i + 4 + n && p + 8 <= d.length) { h[k] = u64(d, p); p += 8; } h.zip64 = true; return; } i += 4 + n; }
}
/** A trailing data descriptor right after the data, with or without its mark. */
function descriptor(d, o, res, csize) {
  for (const p of at(d, o, [0x50, 0x4b, 7, 8]) ? [o + 4, o] : [o]) {
    if (p + 12 <= d.length && u32(d, p + 4) === csize && u32(d, p + 8) === (res.n >>> 0)) return { crc: u32(d, p), end: p + 12 };
    if (p + 20 <= d.length && u64(d, p + 4) === csize && u64(d, p + 12) === res.n) return { crc: u32(d, p), end: p + 20 };
  }
  return null;
}

/** Everything the page knows about a ZIP. Also used to compare a repaired copy with the original. */
export function readZip(d) {
  const r = new Report('zip'); const size = d.length;
  // The end record: the last one whose comment fits; otherwise the last one at all.
  let eo = -1; for (let i = size - 22; i >= Math.max(0, size - 65557); i--) if (d[i] === 0x50 && at(d, i, [0x50, 0x4b, 5, 6])) { if (i + 22 + u16(d, i + 20) === size) { eo = i; break; } if (eo < 0) eo = i; }
  const cds = []; let shift = 0; let cdStart = size; let end = null;
  if (eo >= 0) {
    end = { disk: u16(d, eo + 4), here: u16(d, eo + 8), count: u16(d, eo + 10), cdSize: u32(d, eo + 12), cdOffset: u32(d, eo + 16), comment: u16(d, eo + 20) }; let top = eo;
    if (eo >= 20 && at(d, eo - 20, [0x50, 0x4b, 6, 7])) { const z = u64(d, eo - 12); let q = z; if (!at(d, q, [0x50, 0x4b, 6, 6])) q = eo - 76; if (at(d, q, [0x50, 0x4b, 6, 6])) { end.count = u64(d, q + 32); end.cdSize = u64(d, q + 40); end.cdOffset = u64(d, q + 48); top = q; if (q !== z) shift = q - z; } else r.bad('zip.end64'); }
    if (eo + 22 + end.comment > size) r.bad('zip.cutEnd'); else if (eo + 22 + end.comment < size) r.foreign('zip.after', size - eo - 22 - end.comment, d);
    if (end.disk !== 0 && end.disk !== 0xffff) r.note('zip.split');
    let p = end.cdOffset; if (!at(d, p, CDH) && end.count) { p = top - end.cdSize; if (at(d, p, CDH)) shift = p - end.cdOffset; else p = -1; }
    if (p >= 0 && end.count) {
      const first = p; cdStart = p;
      while (p + 46 <= size && at(d, p, CDH)) {
        const n = u16(d, p + 28); const x = u16(d, p + 30); const c = u16(d, p + 32); if (p + 46 + n + x + c > size) { r.bad('zip.index.cut'); break; }
        const h = { made: d[p + 5], version: u16(d, p + 6), flags: u16(d, p + 8), method: u16(d, p + 10), time: u32(d, p + 12), crc: u32(d, p + 16), csize: u32(d, p + 20), usize: u32(d, p + 24), attr: u32(d, p + 38), offset: u32(d, p + 42), nameBytes: d.subarray(p + 46, p + 46 + n) };
        zip64(d, p + 46 + n, x, h, ['usize', 'csize', 'offset']); h.offset += shift; cds.push(h); p += 46 + n + x + c;
      }
      if (cds.length !== end.count && !(end.count === (cds.length & 0xffff))) r.bad('zip.count', { has: cds.length, says: end.count });
      else if (p !== first + end.cdSize) r.bad('zip.index.length');
      else if (p < top) { if (at(d, p, [0x50, 0x4b, 5, 5])) r.note('zip.signed'); else r.bad('zip.index.gap', { n: top - p }); }
      if (end.here !== end.count && end.here !== 0xffff && end.disk === 0 && end.count < 0xffff) r.bad('zip.index.length');
    } else if (end.count) r.bad('zip.index.lost', { n: end.count }); else { if (end.cdSize) r.bad('zip.index.length'); cdStart = top; }
  } else {
    // The end record is gone. The list of files before it may survive, whole or in part: it is the chain of
    // list records that runs up to the end of the file, or up to what is left of the end record.
    let piece = null; for (let i = find(d, CDH, 0); i >= 0; i = find(d, CDH, i + 1)) { let p = i; let n = 0; while (p + 46 <= size && at(d, p, CDH)) { const z = p + 46 + u16(d, p + 28) + u16(d, p + 30) + u16(d, p + 32); if (z > size) break; p = z; n++; } const whole2 = p === size || at(d, p, [0x50, 0x4b, 5, 6].slice(0, size - p)); if (whole2 || (at(d, p, CDH.slice(0, size - p)) && size - p < 1200)) { piece = { at: i, end: p, n, whole: whole2 && p < size }; break; } }
    if (piece && (piece.n || piece.at)) {
      cdStart = piece.at; for (let p = piece.at, k = 0; k < piece.n; k++) { const n = u16(d, p + 28); const x = u16(d, p + 30); const h = { made: d[p + 5], version: u16(d, p + 6), flags: u16(d, p + 8), method: u16(d, p + 10), time: u32(d, p + 12), crc: u32(d, p + 16), csize: u32(d, p + 20), usize: u32(d, p + 24), attr: u32(d, p + 38), offset: u32(d, p + 42), nameBytes: d.subarray(p + 46, p + 46 + n) }; zip64(d, p + 46 + n, x, h, ['usize', 'csize', 'offset']); cds.push(h); p += 46 + n + x + u16(d, p + 32); }
      r.piece = piece; r.bad(piece.whole ? 'zip.end.missing' : 'zip.index.cutoff', { n: piece.n });
    } else r.bad('zip.index.missing');
  }
  if (shift) { if (at(d, 0, LFH) || shift < 0) r.bad('zip.shift', { n: Math.abs(shift) }); else r.foreign('zip.prefix', shift, d); }

  const ranges = []; const seen = new Map(); const entries = [];
  const examine = (h, l) => {
    const src = h || l; const name = zipName(src.nameBytes); const e = { name, size: src.usize, state: 'open', why: null, offset: src.offset, stored: [], listed: !!h, dir: name.endsWith('/') && !src.usize, method: src.method, attr: h ? h.attr : 0, made: h ? h.made : 0 }; entries.push(e); r.files.push(e);
    if (h) e.stored.push(h.crc);
    if (!l) { e.state = 'lost'; e.why = { id: src.offset >= size ? 'file.beyond' : 'file.noHeader' }; return e; }
    const stream = (l.flags & 8) !== 0; if (!stream || l.crc) e.stored.push(l.crc);
    const off = []; // where the two copies of the description disagree
    if (h) {
      if (h.nameBytes.length !== l.nameBytes.length || !h.nameBytes.every((c, i) => c === l.nameBytes[i])) off.push('name'); if (h.method !== l.method) off.push('method'); if ((h.flags ^ l.flags) & 0x0849) off.push('flags');
      if (!stream || l.crc || l.csize || l.usize) { if (h.crc !== l.crc && !(stream && !l.crc)) off.push('checksum'); if (h.csize !== l.csize && !(stream && !l.csize)) off.push('packed size'); if (h.usize !== l.usize && !(stream && !l.usize)) off.push('size'); }
      if (h.time !== l.time) off.push('date'); e.local = l;
    }
    const locked = ((h ? h.flags & l.flags : l.flags) & 1) !== 0; let cs = src.csize; let us = src.usize; const a = l.data; const limit = h ? cdStart : size;
    if (!h && stream && !cs) { // sizes come after the data: decode to find the end
      if (locked) { e.state = 'locked'; ranges.push([l.offset, a, e]); return e; }
      const q = l.method === 8 ? run((s) => inflate(d, a, size, s)) : null;
      if (!q) { const p = find(d, [0x50, 0x4b, 7, 8], a); const nx = find(d, LFH, a); if (p > 0 && (nx < 0 || p < nx)) { cs = p - a; us = cs; } else { e.state = 'cut'; e.why = { id: 'file.cut' }; ranges.push([l.offset, a, e]); return e; } } else if (q.error) { e.state = /too early/.test(q.error) ? 'cut' : 'bad'; e.why = { id: 'file.undecodable', v: { why: q.error } }; e.got = q.n; ranges.push([l.offset, a, e]); return e; } else { cs = q.pos - a; us = q.n; }
      e.size = us;
    }
    if (a + cs > size) { e.state = 'cut'; e.missing = a + cs - size; e.why = { id: 'file.cutBy', v: { n: e.missing } }; ranges.push([l.offset, size, e]); return e; }
    e.from = a; e.to = a + cs; let stop = a + cs; if (locked) { e.state = 'locked'; ranges.push([l.offset, stop + (!stream ? 0 : at(d, stop, [0x50, 0x4b, 7, 8]) ? 16 : 12), e]); return e; }
    if (!readable(l.method) && !(h && readable(h.method))) { e.why = { id: 'file.method', v: { m: src.method } }; ranges.push([l.offset, stop, e]); if (off.length) mismatch(e, off); return e; }
    let q; for (const m of h && h.method !== l.method ? [h.method, l.method] : [src.method]) { if (!readable(m)) continue; q = m === 14 ? zipLzma(d, a, a + cs, us) : zipData(d, a, a + cs, m, Math.max(us, l.usize) + (1 << 20)); if (!q.error && (m === 0 || m === 14 || q.pos === a + cs)) break; }
    e.actual = q.crc; e.got = q.n; e.sumOk = !q.error && !q.big; if (q.over || (!q.error && !q.big && q.n > Math.max(us, l.usize))) { e.lies = true; r.trap('trap.size', { name: e.name, says: us }); }
    if (q.big) { e.why = { id: 'file.big' }; ranges.push([l.offset, stop, e]); return e; }
    const ds = stream ? descriptor(d, stop, q, cs) : null; if (ds) { e.stored.push(ds.crc); stop = ds.end; }
    const sums = new Set(e.stored); e.sumOk = e.sumOk && sums.has(q.crc);
    if (q.error) { e.state = 'bad'; e.why = { id: 'file.undecodable', v: { why: q.error } }; } else if (src.method !== 0 && src.method !== 14 && q.pos !== a + cs) { e.state = 'bad'; e.why = { id: 'file.leftover' }; } else if (!sums.has(q.crc)) { e.state = 'bad'; e.why = { id: 'file.checksum' }; } else {
      e.state = 'ok'; if (q.n !== us) { if (off.includes('size') && q.n === l.usize) e.size = q.n; else { e.state = 'bad'; e.why = { id: 'file.size', v: { has: q.n, says: us } }; } }
      if (sums.size > 1 && !off.includes('checksum')) off.push('checksum');
    }
    if (stream && !ds && h) off.push('closing record');
    ranges.push([l.offset, stop, e]); if (off.length) mismatch(e, off); return e;
  };
  const mismatch = (e, off) => { e.differs = off; if (off.length === 1 && off[0] === 'date') r.note('zip.date', { name: e.name }); else r.bad('zip.header', { name: e.name, what: off.filter((x) => x !== 'date') }); };
  for (const h of cds) { const l = localHeader(d, h.offset); if (!l) r.bad('zip.noHeader', { name: zipName(h.nameBytes) }); examine(h, l); }

  // Files that the index does not name: read what lies between the known ones.
  const taken = () => ranges.map((x) => [x[0], x[1]]).sort((a, b) => a[0] - b[0]);
  const gaps = () => { const g = []; let p = 0; for (const [a, b] of taken()) { if (a > p) g.push([p, a]); p = Math.max(p, b); } if (p < cdStart) g.push([p, cdStart]); return g; };
  const holes = []; let guard = 0;
  for (const [ga, gb] of gaps()) {
    let p = ga; let from = ga;
    while (p < gb && guard < 200000) {
      const q = find(d, LFH, p, gb); if (q < 0) break; const l = localHeader(d, q); guard++;
      if (!l || l.nameBytes.length === 0 || l.version > 100 && l.method > 99) { p = q + 4; continue; }
      if (q > from) holes.push([from, q]); const e = examine(null, l); const last = ranges[ranges.length - 1]; p = Math.max(q + 30, last[0] === l.offset ? last[1] : l.data); 
      if (e.state === 'cut' || e.state === 'bad') { const nx = find(d, LFH, q + 4, gb); if (nx > 0 && nx < p) { p = nx; } if (e.state === 'cut' && nx < 0) { from = gb; p = gb; break; } }
      from = p; if (cds.length && eo >= 0) r.bad('zip.unlisted', { name: e.name });
    }
    if (from < gb) holes.push([from, gb]);
  }
  for (const [a, b] of holes) {
    if (isZero(d, a, b)) { if (b - a > 4096 && !cds.length) r.bad('zip.hole', { n: b - a, at: a }); continue; }
    if (b === cdStart && b - a > 32 && latin(d, b - 16, b) === 'APK Sig Block 42') { r.note('zip.apk'); continue; }
    if (a === 0 && shift > 0 && b === shift) continue;
    r.hole = (r.hole || 0) + b - a; if (cds.length && a > 0) r.note('zip.unknownBytes', { n: b - a, at: a }); else if (cds.length) r.foreign('zip.prefix', b - a, d); else r.bad('zip.hole', { n: b - a, at: a });
  }
  // Traps: things that are legal to store and unkind to unpack.
  ranges.sort((a, b) => a[0] - b[0]); for (let i = 1, top = ranges[0]; i < ranges.length; i++) { if (ranges[i][0] < top[1]) { r.trap('trap.overlap', { a: top[2].name, b: ranges[i][2].name }); } if (ranges[i][1] > top[1]) top = ranges[i]; }
  for (const e of entries) {
    const mode = (e.attr >>> 16) & 0xf000; if (e.listed && (e.made === 3 || e.made === 19) && mode === 0xa000) { e.link = true; r.trap('trap.link', { name: e.name }); } else if (e.listed && e.made === 3 && mode && ![0x8000, 0x4000].includes(mode)) { e.link = true; r.trap('trap.device', { name: e.name }); }
    const k = e.name.replace(/\\/g, '/').normalize('NFC'); const low = k.toLowerCase(); if (seen.has(k)) { e.twin = true; r.trap('trap.twin', { name: e.name }); } else if (seen.has('\0' + low)) r.trap('trap.case', { a: seen.get('\0' + low), b: e.name }); seen.set(k, 1); seen.set('\0' + low, e.name);
    nameTraps(r, e.name);
  }
  r.end = end; r.shift = shift; r.entries = entries; r.indexed = cds.length; if (!entries.length && end && !end.count && !r.problems.length) { r.note('empty.archive'); r.verdict = 'confirmed'; }
  if (!entries.length && eo < 0) r.bad('zip.nothing');
  return r.done();
}
function nameTraps(r, n) {
  if (/(^|[\\/])\.\.([\\/]|$)/.test(n)) r.trap('trap.escape', { name: n }); if (/^([\\/]|[A-Za-z]:)/.test(n)) r.trap('trap.absolute', { name: n });
  if (/[\u202a-\u202e\u2066-\u2069]/.test(n)) r.trap('trap.bidi', { name: n });
}

/* --------------------------------------------------------------------- TAR */
const oct = (d, o, n) => { if (d[o] & 0x80) { let v = d[o] & 0x3f; for (let i = 1; i < n; i++) v = v * 256 + d[o + i]; return v; } const s = latin(d, o, o + n).replace(/\0[\s\S]*$/, '').trim(); return s === '' ? 0 : /^[0-7]+$/.test(s) ? parseInt(s, 8) : NaN; };
const tarSum = (d, o) => { let s = 256; let t = 256; for (let i = 0; i < 512; i++) if (i < 148 || i > 155) { s += d[o + i]; t += (d[o + i] << 24) >> 24; } return [s, t]; };
const tarOk = (d, o) => { if (o + 512 > d.length) return false; const v = oct(d, o + 148, 8); const s = tarSum(d, o); return v === s[0] || v === s[1]; };
const cstr = (d, o, n) => { let e = o; while (e < o + n && d[e]) e++; return text(d.subarray(o, e)); };
export function readTar(d) {
  const r = new Report('tar'); let p = 0; let long = null; let pax = {}; let ended = false; const seen = new Set(); r.headers = [];
  while (p < d.length) {
    if (p + 512 > d.length) { if (isZero(d, p, d.length)) break; r.bad('tar.cutHeader'); break; }
    if (isZero(d, p, p + 512)) { ended = true; let q = p; while (q < d.length && !d[q]) q++; if (q < d.length) { const n = Math.floor(q / 512) * 512; if (tarOk(d, n)) { r.bad('tar.hole', { n: n - p, at: p }); p = n; ended = false; continue; } r.bad('tar.after', { at: q }); } else if (d.length - p < 1024) r.bad('tar.shortEnd'); break; }
    const good = tarOk(d, p); const magic = latin(d, p + 257, p + 262) === 'ustar'; let n = oct(d, p + 124, 12); const type = String.fromCharCode(d[p + 156] || 48);
    if (!good) {
      const nm = cstr(d, p, 100); let q = p + 512; while (q + 512 <= d.length && !(tarOk(d, q) && !isZero(d, q, q + 512))) q += 512; const have = q + 512 <= d.length;
      r.bad('tar.header', { name: magic && nm ? nm : null, at: p }); r.headers.push({ name: nm, size: n, good: false, at: p }); r.file(magic && nm ? nm : '?', Number.isFinite(n) ? n : null, 'bad', { id: 'tar.headerWhy' }); 
      if (magic && Number.isFinite(n) && (p + 512 + Math.ceil(n / 512) * 512 === q || (!have && p + 512 + n <= d.length))) { p += 512 + Math.ceil(n / 512) * 512; } else if (have) p = q; else { p = d.length; ended = true; } long = null; pax = {}; continue;
    }
    if (!Number.isFinite(n)) { r.bad('tar.header', { name: cstr(d, p, 100), at: p }); break; }
    if (pax.size && 'xgLK'.indexOf(type) < 0) n = Number(pax.size); const body = p + 512; const next = body + Math.ceil(n / 512) * 512;
    if (type === 'L' || type === 'K') { if (type === 'L') long = cstr(d, body, n); } else if (type === 'x' || type === 'g') { const s = d.subarray(body, Math.min(d.length, body + n)); let i = 0; while (i < s.length) { const sp = s.indexOf(32, i); const len = sp < 0 ? 0 : Number(latin(s, i, sp)); if (!(len > 0)) break; const kv = text(s.subarray(sp + 1, i + len - 1)); const eq = kv.indexOf('='); pax[kv.slice(0, eq)] = kv.slice(eq + 1); i += len; } if (type === 'g') { pax = {}; } } else {
      const prefix = magic && d[p + 263] === 48 ? cstr(d, p + 345, 155) : ''; const name = pax.path || long || (prefix ? prefix + '/' : '') + cstr(d, p, 100); long = null; pax = {}; const link = type === '1' || type === '2'; const has = !link && type !== '5' ? n : 0;
      if (type === '4' && 0) return r; r.headers.push({ name, size: has, good: true, at: p });
      const f = r.file(name, has, 'open', null, { dir: type === '5', offset: p, from: body, link }); if (link) r.trap('trap.link', { name }); else if ('346'.includes(type)) r.trap('trap.device', { name }); if (seen.has(name) && type !== '5') { f.twin = true; r.trap('trap.twin', { name }); } seen.add(name); nameTraps(r, name);
      if (link) { p += 512; continue; } if (body + n > d.length) { f.state = 'cut'; f.missing = body + n - d.length; f.why = { id: 'file.cutBy', v: { n: f.missing } }; ended = true; p = d.length; break; }
    }
    if (next > d.length && body + n > d.length) { r.bad('tar.cutHeader'); break; } p = next;
  }
  if (!ended && !r.problems.length) r.bad('tar.noEnd'); r.note('sums.tar'); return r.done(false);
}

/* -------------------------------------------------------------- GZIP, bzip2 */
export function readGzip(d) {
  const r = new Report('gzip'); let p = 0; let k = 0; let total = 0;
  while (p < d.length) {
    if (k && isZero(d, p, d.length)) { r.note('gz.padding'); break; }
    if (d[p] !== 0x1f || d[p + 1] !== 0x8b) { if (k) r.bad('gz.junk', { n: d.length - p }); else if (!at(d, p + 2, [8])) { r.bad('sig.lost'); break; } else r.bad('sig.lost'); if (k) break; }
    if (d[p + 2] !== 8) { r.bad('gz.method'); break; } const fl = d[p + 3]; if (fl & 0xe0) r.bad('gz.flags'); let q = p + 10; let name = null;
    if (fl & 4) q += 2 + u16(d, q); if (fl & 8) { const e = d.indexOf(0, q); if (e < 0) { r.bad('gz.cut'); break; } name = text(d.subarray(q, e)); q = e + 1; } if (fl & 16) { const e = d.indexOf(0, q); if (e < 0) { r.bad('gz.cut'); break; } q = e + 1; } if (fl & 2) { if ((crc32(d.subarray(p, q)) & 0xffff) !== u16(d, q)) r.bad('gz.headerSum'); q += 2; }
    k++; const f = r.file(name, null, 'open', null, { stored: null }); if (q >= d.length) { f.state = 'cut'; f.why = { id: 'file.cut' }; break; }
    const x = run((s) => inflate(d, q, d.length, s)); f.size = x.n; f.actual = x.crc; total += x.n;
    if (x.big) { f.why = { id: 'file.big' }; break; } if (x.error) { f.state = /too early/.test(x.error) ? 'cut' : 'bad'; f.why = f.state === 'cut' ? { id: 'file.cut' } : { id: 'file.undecodable', v: { why: x.error } }; const nx = find(d, [0x1f, 0x8b, 8], q); if (nx > 0 && f.state === 'bad') { p = nx; if (d[p + 3] < 32 && u32(d, p + 4) < 0x7fffffff) continue; } break; }
    if (x.pos + 8 > d.length) { f.state = 'cut'; f.why = { id: 'file.cut' }; break; } f.stored = u32(d, x.pos); if (f.stored !== x.crc) { f.state = 'bad'; f.why = { id: 'file.checksum' }; } else if (u32(d, x.pos + 4) !== x.n >>> 0) { f.state = 'bad'; f.why = { id: 'file.size', v: { has: x.n, says: u32(d, x.pos + 4) } }; } else f.state = 'ok'; p = x.pos + 8;
  }
  if (!k && !r.problems.length) r.bad('gz.cut'); r.total = total; return r.done();
}
export function readBzip2(d) {
  const r = new Report('bzip2'); let p = 0; let k = 0; let n = 0; const f = r.file(null, null, 'open');
  const x = run((s) => { while (p < d.length) { if (k && !at(d, p, [0x42, 0x5a, 0x68])) break; p = bunzip2(d, p, d.length, s, (i) => { n = i; }).pos; k++; } return p; }); f.size = x.n;
  if (x.big) f.why = { id: 'file.big' }; else if (x.error) { f.state = /too early/.test(x.error) ? 'cut' : 'bad'; f.why = { id: k || n ? 'bz.after' : 'file.undecodable', v: { why: x.error, k: n, n: x.n } }; if (!at(d, 0, [0x42, 0x5a, 0x68])) r.bad('sig.lost'); } else { f.state = 'ok'; if (x.pos < d.length) { if (isZero(d, x.pos, d.length)) r.note('gz.padding'); else r.bad('gz.junk', { n: d.length - x.pos }); } }
  return r.done();
}

/* ---------------------------------------------------------------------- xz */
class Cursor { // bounded reader: running over the end is a DecodeError, never a wrong value
  constructor(d, p, e) { this.d = d; this.p = p; this.e = e; }
  byte() { if (this.p >= this.e) throw new DecodeError('a table ends too early'); return this.d[this.p++]; }
  take(n) { if (!(n >= 0) || this.p + n > this.e) throw new DecodeError('a table ends too early'); this.p += n; return this.d.subarray(this.p - n, this.p); }
  vint() { let v = 0; let m = 1; for (let i = 0; i < 9; i++) { const b = this.byte(); v += (b & 127) * m; if (b < 128) return v; m *= 128; } throw new DecodeError('an impossible number'); }
  num7() { const b = this.byte(); let v = 0; for (let i = 0, m = 128; i < 8; i++, m >>= 1) { if (!(b & m)) return v + (b & (m - 1)) * 256 ** i; v += this.byte() * 256 ** i; } return v; }
  u32() { const b = this.take(4); return u32(b, 0); }
}
export function readXz(d) {
  const r = new Report('xz'); let p = 0; let streams = 0; let blocksOk = 0; let total = 0; let open = null; const f = r.file(null, null, 'open'); const MAGIC = [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0];
  try {
    while (p < d.length) {
      if (streams) { let q = p; while (q < d.length && !d[q]) q++; if (q > p) { if ((q - p) % 4) r.bad('gz.junk', { n: d.length - p }); p = q; if (p >= d.length) break; } }
      if (!at(d, p, MAGIC)) { if (streams) { r.bad('gz.junk', { n: d.length - p }); break; } r.bad('sig.lost'); }
      if (p + 12 > d.length) throw new DecodeError('the compressed data ends too early'); if (d[p + 6] || d[p + 7] > 15 || crc32(d.subarray(p + 6, p + 8)) !== u32(d, p + 8)) throw new DecodeError('the start record does not match its checksum');
      const check = d[p + 7]; const clen = [0, 4, 4, 4, 8, 8, 8, 16, 16, 16, 32, 32, 32, 64, 64, 64][check]; p += 12; const base = p; const recs = [];
      for (;;) {
        if (p >= d.length) throw new DecodeError('the compressed data ends too early'); if (d[p] === 0) break;
        const hs = (d[p] + 1) * 4; if (p + hs > d.length) throw new DecodeError('the compressed data ends too early'); if (crc32(d.subarray(p, p + hs - 4)) !== u32(d, p + hs - 4)) throw new DecodeError('a block description does not match its checksum');
        const c = new Cursor(d, p + 1, p + hs - 4); const fl = c.byte(); const cs = fl & 64 ? c.vint() : null; const us = fl & 128 ? c.vint() : null; const filters = []; for (let i = 0; i <= (fl & 3); i++) { const id = c.vint(); filters.push({ id, props: c.take(c.vint()) }); }
        const a = p + hs; const last = filters[filters.length - 1]; let end; let n = 0; let c4 = 0; const c8 = check === 4 ? new Crc64() : null; const sh = check === 10 ? new Sha256() : null; const pre = filters.slice(0, -1); const can = last.id === 0x21 && !pre.length;
        const eat = (b) => { n += b.length; total += b.length; if (total > MAX_OUT) throw new TooLarge(); if (c8) c8.update(b); else if (sh) sh.update(b); else c4 = crc32(b, c4); };
        if (last.id !== 0x21) throw new TooLarge('filter');
        if (can) end = unlzma2(last.props[0], d, a, d.length, eat, us === null ? Infinity : us); else { const parts = []; let q = 0; end = unlzma2(last.props[0], d, a, d.length, (b) => { q += b.length; if (q > 1 << 27) throw new TooLarge(); parts.push(b.slice()); }); if (pre.length === 1 && pre[0].id === 4) { const all = new Uint8Array(q); let o = 0; for (const b of parts) { all.set(b, o); o += b.length; } eat(unbcj(all)); } else throw new TooLarge('filter'); }
        if (cs !== null && end - a !== cs) throw new DecodeError('a block has the wrong length'); if (us !== null && n !== us) throw new DecodeError('a block has the wrong length');
        const un = end - p + clen; let q = end; while ((q - p) % 4) { if (d[q++]) throw new DecodeError('filler bytes that should be zero are not'); }
        if (q + clen > d.length) throw new DecodeError('the compressed data ends too early'); const ok = check === 0 ? null : check === 1 ? c4 === u32(d, q) : check === 4 ? c8.matches(d, q) : check === 10 ? sh.bytes().every((x, i) => x === d[q + i]) : null; if (ok === false) throw new DecodeError('the checksum of a block does not match'); if (ok === null) open = 'xz.noSum'; else blocksOk++;
        recs.push([un, n]); p = q + clen;
      }
      const c = new Cursor(d, p + 1, d.length); if (c.vint() !== recs.length) throw new DecodeError('the closing table does not fit the data'); for (const [a, b] of recs) if (c.vint() !== a || c.vint() !== b) throw new DecodeError('the closing table does not fit the data'); while ((c.p - p) % 4) if (c.byte()) throw new DecodeError('filler bytes that should be zero are not');
      if (crc32(d.subarray(p, c.p)) !== c.u32()) throw new DecodeError('the closing table does not match its checksum'); const isize = c.p - p; p = c.p; if (p + 12 > d.length) throw new DecodeError('the compressed data ends too early');
      if (crc32(d.subarray(p + 4, p + 10)) !== u32(d, p) || (u32(d, p + 4) + 1) * 4 !== isize || d[p + 8] || d[p + 9] !== check || d[p + 10] !== 0x59 || d[p + 11] !== 0x5a) throw new DecodeError('the end record is damaged'); p += 12; streams++; void base;
    }
    f.size = total; if (open) f.why = { id: open }; else f.state = 'ok'; if (!streams) r.bad('gz.cut');
  } catch (e) {
    f.size = total; if (e instanceof TooLarge || e instanceof RangeError) f.why = { id: e.message === 'filter' ? 'xz.filter' : 'file.big' }; else if (e instanceof DecodeError) { f.state = /too early/.test(e.message) ? 'cut' : 'bad'; f.why = { id: blocksOk ? 'bz.after' : 'file.undecodable', v: { why: e.message, k: blocksOk, n: total } }; } else throw e;
  }
  return r.done();
}

/* ---------------------------------------------------------------------- 7z */
const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
function bitsOf(c, n) { const v = []; let b = 0; let m = 0; for (let i = 0; i < n; i++) { if (!m) { b = c.byte(); m = 128; } v.push(!!(b & m)); m >>= 1; } return v; }
const digests = (c, n) => { const def = c.byte() ? new Array(n).fill(true) : bitsOf(c, n); return def.map((x) => (x ? c.u32() : null)); };
function streams7(c) {
  const s = { packPos: 0, pack: [], folders: [], subs: [] };
  for (;;) {
    const id = c.num7(); if (id === 0) break;
    if (id === 6) { s.packPos = c.num7(); const n = c.num7(); if (n > 1e6) throw new DecodeError('an impossible number'); for (;;) { const t = c.num7(); if (t === 0) break; if (t === 9) for (let i = 0; i < n; i++) s.pack.push(c.num7()); else if (t === 10) digests(c, n); else throw new DecodeError('an unknown table'); } } else if (id === 7) {
      if (c.num7() !== 11) throw new DecodeError('an unknown table'); const n = c.num7(); if (n > 1e6 || c.byte()) throw new DecodeError('an unknown table');
      for (let i = 0; i < n; i++) {
        const f = { coders: [], bind: [], packed: [], sizes: [], crc: null }; const k = c.num7(); if (!k || k > 32) throw new DecodeError('an impossible number'); let ins = 0; let outs = 0;
        for (let j = 0; j < k; j++) { const b = c.byte(); const id2 = hex(c.take(b & 15)); const x = { id: id2, ins: 1, outs: 1, props: null, in0: ins, out0: outs }; if (b & 16) { x.ins = c.num7(); x.outs = c.num7(); if (x.ins > 32 || x.outs > 32) throw new DecodeError('an impossible number'); } if (b & 32) x.props = c.take(c.num7()); ins += x.ins; outs += x.outs; f.coders.push(x); }
        for (let j = 0; j < outs - 1; j++) f.bind.push([c.num7(), c.num7()]); const np = ins - (outs - 1); if (np === 1) { for (let j = 0; j < ins; j++) if (!f.bind.some((b) => b[0] === j)) f.packed.push(j); } else for (let j = 0; j < np; j++) f.packed.push(c.num7()); f.outs = outs; s.folders.push(f);
      }
      for (;;) { const t = c.num7(); if (t === 0) break; if (t === 12) for (const f of s.folders) for (let j = 0; j < f.outs; j++) f.sizes.push(c.num7()); else if (t === 10) digests(c, n).forEach((x, i) => { s.folders[i].crc = x; }); else throw new DecodeError('an unknown table'); }
    } else if (id === 8) {
      let t = c.num7(); for (const f of s.folders) f.n = 1; if (t === 13) { for (const f of s.folders) { f.n = c.num7(); if (f.n > 1e6) throw new DecodeError('an impossible number'); } t = c.num7(); }
      for (const f of s.folders) { f.parts = []; if (!f.n) continue; let left = main7(f).size; if (t === 9) for (let i = 1; i < f.n; i++) { const z = c.num7(); f.parts.push(z); left -= z; } if (left < 0) throw new DecodeError('sizes that do not add up'); f.parts.push(left); } if (t === 9) t = c.num7();
      let need = 0; for (const f of s.folders) need += f.n === 1 && f.crc !== null ? 0 : f.n; let ds = []; for (; t !== 0; t = c.num7()) { if (t === 10) ds = digests(c, need); else throw new DecodeError('an unknown table'); } let k = 0; for (const f of s.folders) f.sums = f.n === 1 && f.crc !== null ? [f.crc] : f.parts.map(() => (k < ds.length ? ds[k++] : null));
    } else throw new DecodeError('an unknown table');
  }
  for (const f of s.folders) { if (!f.sizes.length) throw new DecodeError('a table is missing'); if (!f.parts) { f.n = 1; f.parts = [main7(f).size]; f.sums = [f.crc]; } } return s;
}
/** The coder whose output is the final data, and the chain that leads to it. */
function main7(f) {
  let out = 0; while (f.bind.some((b) => b[1] === out)) out++; const chain = []; let o = out; let ok = f.packed.length === 1;
  for (let g = 0; g < 32 && ok; g++) { const k = f.coders.findIndex((x) => o >= x.out0 && o < x.out0 + x.outs); const x = f.coders[k]; if (!x || x.ins !== 1 || x.outs !== 1) { ok = false; break; } chain.unshift({ ...x, size: f.sizes[x.out0] }); const b = f.bind.find((q) => q[0] === x.in0); if (!b) break; o = b[1]; }
  return { size: f.sizes[out], chain: ok ? chain : null };
}
const NAMES7 = { '06f10701': 'AES', '030401': 'PPMd', '0303011b': 'BCJ2', '04f71101': 'Zstandard', '04f71104': 'LZ4', '040109': 'Deflate64' };
function decode7(d, a, e, m, sink) {
  const one = (x, i, j, s) => { const p = x.id; if (p === '00') { for (let k = i; k < j; k += 1 << 20) s(d2.subarray(k, Math.min(j, k + (1 << 20)))); return j; } if (p === '21') return unlzma2(x.props[0], d2, i, j, s, x.size); if (p === '030101') return x.size ? unlzma(x.props, d2, i, j, x.size, s) : j; if (p === '040108') return inflate(d2, i, j, s); if (p === '040202') { let q = i; do q = bunzip2(d2, q, j, s).pos; while (q < j); return q; } return null; };
  let d2 = d; const c = m.chain; if (c.length === 1) { const q = one(c[0], a, e, sink); if (q !== e) throw new DecodeError('a packed part has the wrong length'); return; }
  let i = a; let j = e;
  for (let k = 0; k < c.length; k++) { const x = c[k]; if (x.id === '03030103') { const b = d2.slice(i, j); unbcj(b); d2 = b; i = 0; j = b.length; } else if (x.id === '03') { const b = d2.slice(i, j); const n = (x.props ? x.props[0] : 0) + 1; for (let q = n; q < b.length; q++) b[q] = b[q] + b[q - n]; d2 = b; i = 0; j = b.length; } else { if (x.size > 1 << 28) throw new TooLarge(); const b = new Uint8Array(x.size); let o = 0; const q = one(x, i, j, (z) => { if (o + z.length > b.length) throw new DecodeError('the data is longer than declared'); b.set(z, o); o += z.length; }); if (q !== j || o !== b.length) throw new DecodeError('a packed part has the wrong length'); d2 = b; i = 0; j = b.length; } }
  sink(d2.subarray(i, j));
}
const known7 = (c) => c && c.every((x) => ['00', '21', '030101', '040108', '040202', '03030103', '03'].includes(x.id));
export function read7z(d, keep) {
  const r = new Report('7z'); if (!at(d, 0, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) r.bad('sig.lost'); if (d.length < 32) return r.bad('7z.cutStart').done();
  if (d[6] !== 0) r.bad('7z.version'); if (crc32(d.subarray(12, 32)) !== u32(d, 8)) return r.bad('7z.start').done();
  const off = u64(d, 12); const size = u64(d, 20); if (!size) { if (d.length > 32) r.bad('7z.after', { n: d.length - 32 }); else r.note('empty.archive'); if (!r.problems.length) r.verdict = 'confirmed'; return r.done(); }
  const p = 32 + off; if (p + size > d.length) return r.bad('7z.cut', { n: p + size - d.length }).done(); if (p + size < d.length) r.foreign('zip.after', d.length - p - size, d);
  let h = d.subarray(p, p + size); if (crc32(h) !== u32(d, 28)) return r.bad('7z.index').done();
  try {
    for (let g = 0; h[0] === 23 && g < 4; g++) { const s = streams7(new Cursor(h, 1, h.length)); const f = s.folders[0]; const m = main7(f); if (m.chain && m.chain.some((x) => x.id === '06f10701')) { r.note('7z.lockedNames'); r.verdict = r.problems.length ? 'damaged' : 'locked'; return r.done(); } if (!known7(m.chain)) { r.note('7z.method', { m: 'index' }); r.verdict = 'unchecked'; return r.done(); } const o = new Uint8Array(m.size); let k = 0; const a = 32 + s.packPos; decode7(d, a, a + s.pack[0], m, (z) => { o.set(z, k); k += z.length; }); if (k !== m.size || (f.crc !== null && crc32(o) !== f.crc)) throw new DecodeError('the list of files does not match its checksum'); h = o; }
    if (h[0] !== 1) throw new DecodeError('an unknown table'); const c = new Cursor(h, 1, h.length); let s = null; let files = []; 
    for (let id = c.num7(); id !== 0; id = c.num7()) {
      if (id === 4) s = streams7(c); else if (id === 2) { for (let t = c.num7(); t !== 0; t = c.num7()) c.take(c.num7()); } else if (id === 5) {
        const n = c.num7(); if (n > 5e6) throw new DecodeError('an impossible number'); files = Array.from({ length: n }, () => ({ name: '?', stream: true })); let empty = [];
        for (let t = c.num7(); t !== 0; t = c.num7()) { const z = c.num7(); const q = new Cursor(h, c.p, c.p + z); c.take(z); if (t === 14) { bitsOf(q, n).forEach((x, i) => { files[i].stream = !x; }); empty = files.filter((x) => !x.stream); } else if (t === 15) bitsOf(q, empty.length).forEach((x, i) => { empty[i].file = x; }); else if (t === 17) { if (q.byte()) throw new DecodeError('an unknown table'); for (const x of files) { let w = ''; for (;;) { const b = q.take(2); const u = b[0] | (b[1] << 8); if (!u) break; w += String.fromCharCode(u); } x.name = w; } } else if (t === 21) { const def = q.byte() ? files.map(() => true) : bitsOf(q, n); q.byte(); files.forEach((x, i) => { if (def[i]) x.attr = q.u32(); }); } }
      } else throw new DecodeError('an unknown table');
    }
    const withData = files.filter((x) => x.stream); let k = 0; let pk = 0; let a = 32 + (s ? s.packPos : 0);
    for (const f of s ? s.folders : []) {
      const packs = s.pack.slice(pk, pk + f.packed.length); const start = a; for (const z of packs) a += z; pk += f.packed.length; const m = main7(f); const mine = f.parts.map((z, i) => { const x = withData[k++]; if (!x) throw new DecodeError('more data than files'); return r.file(x.name, z, 'open', null, { stored: f.sums[i] }); });
      if (a > p) { for (const x of mine) { x.state = 'cut'; x.why = { id: 'file.beyond' }; } continue; }
      if (f.coders.some((x) => x.id === '06f10701')) { for (const x of mine) x.state = 'locked'; continue; }
      if (!known7(m.chain)) { const w = f.coders.map((x) => NAMES7[x.id]).filter(Boolean)[0] || f.coders[0].id; for (const x of mine) x.why = { id: 'file.method', v: { m: w } }; continue; }
      let parts = []; let i = 0; let left = mine.length ? mine[0].size : 0; let crc = 0; const close = () => { const x = mine[i]; if (x.stored === null) { x.why = { id: 'xz.noSum' }; } else if (x.stored === crc) { x.state = 'ok'; if (keep) { const b = new Uint8Array(x.size); let n = 0; for (const q of parts) { b.set(q, n); n += q.length; } keep(x, b); } } else { x.state = 'bad'; x.why = { id: 'file.checksum' }; } parts = []; i++; crc = 0; left = i < mine.length ? mine[i].size : 0; };
      const q = run((sk) => decode7(d, start, a, m, (z) => { let o = 0; while (i < mine.length && left === 0) close(); while (o < z.length) { if (i >= mine.length) throw new DecodeError('the data is longer than declared'); const t = Math.min(left, z.length - o); crc = crc32(z.subarray(o, o + t), crc); if (keep) parts.push(z.slice(o, o + t)); left -= t; o += t; while (i < mine.length && left === 0) close(); } sk(z); }));
      while (i < mine.length && left === 0 && !q.error && !q.big) close(); if (q.error || q.big || i < mine.length) for (; i < mine.length; i++) { mine[i].state = q.big ? 'open' : 'bad'; mine[i].why = q.big ? { id: 'file.big' } : { id: '7z.chain', v: { why: q.error || 'the data ends before its declared size' } }; }
      if (q.error && mine.every((x) => x.state === 'ok')) r.bad('7z.tail', { why: q.error });
    }
    for (const x of files) if (!x.stream) { const y = r.file(x.name, 0, 'ok', null, { dir: !x.file }); if (keep && x.file) keep(y, new Uint8Array(0)); } if (k < withData.length) r.bad('7z.fewer', { n: withData.length - k });
    if (a < p - size * 0 && s && s.folders.length && a < p && !r.problems.length && h.buffer === d.buffer) r.note('zip.unknownBytes', { n: p - a, at: a });
    for (const x of files) { if (x.attr !== undefined && (x.attr & 0x8000) && ((x.attr >>> 16) & 0xf000) === 0xa000) r.trap('trap.link', { name: x.name }); nameTraps(r, x.name); }
  } catch (e) { if (e instanceof TooLarge || e instanceof RangeError) { r.verdict = 'unchecked'; r.note('big'); } else if (e instanceof DecodeError) r.bad('7z.tables', { why: e.message }); else throw e; }
  return r.done();
}

/* --------------------------------------------------------------------- RAR */
const RAR5 = [0x52, 0x61, 0x72, 0x21, 0x1a, 7, 1, 0]; const RAR4 = [0x52, 0x61, 0x72, 0x21, 0x1a, 7, 0];
function rar5Block(d, p) {
  const c = new Cursor(d, p + 4, d.length); const n = c.vint(); const a = c.p; if (n > 2097152 || !n) throw new DecodeError('an impossible number'); if (a + n > d.length) throw new DecodeError('a table ends too early'); const ok = crc32(d.subarray(p + 4, a + n)) === u32(d, p); const h = new Cursor(d, a, a + n); const type = h.vint(); const flags = h.vint(); const extra = flags & 1 ? h.vint() : 0; const data = flags & 2 ? h.vint() : 0; return { ok, type, flags, extra, data, h, end: a + n, next: a + n + data, at: p };
}
/** The headers of a RAR, walked and checksummed. Contents are tested by UnRAR (see `rar` in checkFile). */
export function readRar(d) {
  const r = new Report('rar'); let p = find(d, RAR5.slice(0, 6), 0, Math.min(d.length, 1 << 20)); let v5; r.need = 'unrar';
  if (p < 0) { r.bad('sig.lost'); let guess = false; try { guess = d.length > 20 && rar5Block(d, 8).ok; } catch { /* no */ } v5 = guess; p = v5 ? 8 : 7; } else { if (p) r.foreign('zip.prefix', p, d); v5 = d[p + 6] === 1; if (!v5 && d[p + 6] !== 0) { r.bad('sig.lost'); } p += v5 ? 8 : 7; }
  r.v5 = v5; let ended = false; let more = false; let volume = false; const names = [];
  try {
    if (v5) while (p < d.length) {
      const b = rar5Block(d, p); if (!b.ok) { r.bad('rar.header', { at: p }); break; } if (b.next > d.length) { let nm = null; if (b.type === 2) { try { nm = name5(b); } catch { /* unreadable */ } } if (nm) names.push({ name: nm.name, size: nm.size, cut: b.next - d.length }); r.bad('rar.cut', { n: b.next - d.length }); ended = true; more = null; break; }
      if (b.type === 4) { r.verdict = r.problems.length ? 'damaged' : 'locked'; r.note('7z.lockedNames'); return r.done(); } if (b.type === 1) volume = (b.h.vint() & 1) !== 0; if (b.type === 2) names.push(name5(b)); if (b.type === 3) { const x = name5(b); if (x.crc !== null && !x.method && !x.locked && crc32(d.subarray(b.end, b.next)) !== x.crc) r.bad('rar.helper', { name: x.name === 'RR' ? 'RR' : x.name === 'QO' ? 'QO' : 'CMT' }); } if (b.type === 5) { ended = true; more = (b.h.vint() & 1) !== 0; p = b.next; if (p < d.length && !isZero(d, p, d.length)) r.note('zip.after', { n: d.length - p }); break; } p = b.next;
    } else while (p < d.length) {
      if (p + 7 > d.length) { r.bad('rar.header', { at: p }); break; } const type = d[p + 2]; const fl = u16(d, p + 3); const n = u16(d, p + 5); if (n < 7 || p + n > d.length) { r.bad(n < 7 ? 'rar.header' : 'rar.cut', { at: p, n: p + n - d.length }); ended = true; break; }
      if ((crc32(d.subarray(p + 2, p + (type === 0x73 ? 13 : n))) & 0xffff) !== u16(d, p)) { r.bad('rar.header', { at: p }); break; } let add = fl & 0x8000 ? u32(d, p + 7) : 0;
      if (type === 0x73) { volume = (fl & 1) !== 0; if (fl & 0x80) { r.verdict = r.problems.length ? 'damaged' : 'locked'; r.note('7z.lockedNames'); return r.done(); } } if (type === 0x74 || type === 0x7a) { if (fl & 0x100) add += u32(d, p + 32) * 4294967296; if (type === 0x74) { const nl = u16(d, p + 26); const o = p + (fl & 0x100 ? 40 : 32); const nb = d.subarray(o, o + nl); names.push({ name: (fl & 0x200 ? name4(nb) : text(nb)).replace(/\\/g, '/'), size: u32(d, p + 11) + (fl & 0x100 ? u32(d, p + 36) * 4294967296 : 0), before: !!(fl & 1), after: !!(fl & 2), dir: (fl & 0xe0) === 0xe0 }); } }
      if (type === 0x7b) { ended = true; more = (fl & 1) !== 0; break; } p += n + add; if (p > d.length) { r.bad('rar.cut', { n: p - d.length }); ended = true; const x = names[names.length - 1]; if (x) x.cut = p - d.length; break; }
    }
  } catch (e) { if (e instanceof DecodeError) { r.bad('rar.cutHeader'); ended = true; } else throw e; }
  if (!ended && !r.problems.length) { if (v5) r.bad('rar.noEnd'); else r.note('rar.noEnd4'); } r.names = names; r.volume = volume; r.moreVolumes = more; if (volume) r.note('rar.volume'); return r;
}
function name5(b) { const h = b.h; const ff = h.vint(); const size = h.vint(); h.vint(); if (ff & 2) h.take(4); const crc = ff & 4 ? h.u32() : null; const comp = h.vint(); h.vint(); const nm = text(h.take(h.vint())); return { crc, method: (comp >> 7) & 7, locked: b.extra > 0 && h.p < h.e && (() => { try { const q = new Cursor(h.d, h.e - b.extra, h.e); while (q.p < q.e) { const n = q.vint(); const z = q.p + n; if (q.vint() === 1) return true; q.p = z; } } catch { /* unreadable */ } return false; })(), name: nm, size, dir: !!(ff & 1), before: !!(b.flags & 8), after: !!(b.flags & 16) }; }
/** Joins the walked headers with UnRAR's own test of every file (its JSON answer). */
export function finishRar(r, t) {
  if (r.verdict) return r; const used = new Map(); const got = (t && t.entries) || [];
  for (const x of got) { if (x.dir) { r.file(x.name, 0, 'ok', null, { dir: true }); continue; } const c = x.result_code; const cut = r.names.find((q) => q.name === x.name && q.cut); const part = r.volume && c && (x.split_before || x.split_after || t.missing_volume); const f = r.file(x.name, x.size, c === 0 ? 'ok' : c === 22 || c === 24 || (x.encrypted && c) ? 'locked' : part ? 'open' : cut ? 'cut' : 'bad'); if (f.state === 'bad') f.why = { id: 'file.checksum' }; if (part) f.why = { id: 'rar.other' }; if (cut) f.why = { id: 'file.cutBy', v: { n: cut.cut } }; if (x.link) { f.link = true; r.trap('trap.link', { name: x.name }); } nameTraps(r, x.name); used.set(x.name, (used.get(x.name) || 0) + 1); }
  for (const n of r.names) { const k = used.get(n.name) || 0; if (k) { used.set(n.name, k - 1); continue; } if (n.dir) continue; r.file(n.name, n.size, n.cut ? 'cut' : t && t.need_password ? 'locked' : r.volume || !t ? 'open' : 'lost', { id: n.cut ? 'file.cutBy' : r.volume ? 'rar.other' : 'file.unread', v: { n: n.cut } }); }
  if (t && t.missing_volume) r.note('rar.missing', { name: String(t.missing_volume).split('/').pop() }); if (!r.files.length && !r.problems.length && !r.verdict) { if (t && t.error_code && t.error_code !== 22) r.bad('rar.unread'); else r.note('empty.archive'); }
  r.done(); if (r.verdict === 'confirmed' && (r.volume || r.moreVolumes) && !r.setComplete) r.verdict = 'partial'; return r;
}
/** RAR5 archives name a shortcut to a second list of files at their end. In a cut-off archive it points past
 *  the end, and UnRAR gives up before reading a single file. Zero means "no shortcut", so a view of the file with
 *  that one number cleared (and the header's checksum renewed) is read from the front, file by file. */
export async function withoutShortcut(blob) {
  const d = new Uint8Array(await blob.slice(0, 4096).arrayBuffer()); if (!at(d, 0, RAR5)) return blob;
  try {
    const b = rar5Block(d, 8); if (!b.ok || b.type !== 1 || !b.extra) return blob; const e = new Cursor(d, b.end - b.extra, b.end);
    while (e.p < e.e) { const n = e.vint(); const stop = e.p + n; const type = e.vint(); if (type === 1) { const f = e.vint(); if (!(f & 1)) return blob; const a = e.p; const v = e.vint(); if (!v) return blob; for (let i = a; i < e.p - 1; i++) d[i] = 128; d[e.p - 1] = 0; const crc = crc32(d.subarray(12, b.end)); for (let i = 0; i < 4; i++) d[8 + i] = crc >>> (8 * i); return new Blob([d.subarray(0, b.end), blob.slice(b.end)]); } e.p = stop; }
  } catch { /* not a header this understands: leave the file alone */ }
  return blob;
}
/** RAR 3/4 keep a name twice: in the old character set, then packed as differences to it. */
function name4(raw) {
  const z = raw.indexOf(0); if (z < 0) return text(raw); const A = raw.subarray(0, z); const E = raw.subarray(z + 1); const w = []; let p = 1; const hi = E[0] << 8; let bits = 0; let fl = 0;
  while (p < E.length && w.length < 4096) {
    if (!bits) { fl = E[p++]; bits = 8; } const k = (fl >> 6) & 3; fl = (fl << 2) & 255; bits -= 2;
    if (k === 0) w.push(E[p++]); else if (k === 1) w.push(E[p++] + hi); else if (k === 2) { w.push(E[p] + (E[p + 1] << 8)); p += 2; } else { let n = E[p++]; if (n & 128) { const c = E[p++]; for (n = (n & 127) + 2; n > 0 && w.length < A.length; n--) w.push(((A[w.length] + c) & 255) + hi); } else for (n += 2; n > 0 && w.length < A.length; n--) w.push(A[w.length]); }
  } return String.fromCharCode(...w.filter((x) => x));
}
/** A RAR as UnRAR gets it here: signature restored, no shortcut past the end, plain names. */
export async function rarForReading(file) {
  if (file.size > MAX_CHECK) return { file: await withoutShortcut(file), files: [] };
  const { files, patches } = rarNames(new Uint8Array(await file.arrayBuffer())); let out = file; if (patches.length) { const parts = []; let p = 0; for (const x of patches) { parts.push(file.slice(p, x.at), x.bytes); p = x.at + x.bytes.length; } parts.push(file.slice(p)); out = new Blob(parts); }
  return { file: await withoutShortcut(out), files };
}
/** The files a RAR names, and a copy of its headers in which names outside ASCII are replaced by plain ones of the
 *  same length: UnRAR cannot create files with such names here and stops at the first one. The real names go back
 *  onto the results. @returns {{files:{real:string,plain:string,dir:boolean,size:number}[], patches:{at:number,bytes:Uint8Array}[]}} */
export function rarNames(d) {
  const files = []; const patches = []; const used = new Set(); let p = find(d, RAR5.slice(0, 6), 0, Math.min(d.length, 1 << 20)); let v5 = d[p + 6] === 1; if (p < 0) { try { v5 = d.length > 20 && rar5Block(d, 8).ok; } catch { v5 = false; } if (!v5) return { files, patches }; patches.push({ at: 0, bytes: new Uint8Array(RAR5) }); p = 0; /* only the first eight bytes are lost, and they are always the same */ } p += v5 ? 8 : 7; let k = 0; const enc = new TextEncoder();
  const neutral = (real, n) => { if (/^[\x20-\x7e]+$/.test(real) && !used.has(real)) { used.add(real); return real; } for (;;) { const x = (k++).toString(36); if (x.length > n) return real; const q = x.padStart(Math.min(n, 60), '0').padEnd(n, '_'); if (!used.has(q)) { used.add(q); return q; } } };
  try {
    while (p + 7 < d.length) {
      if (v5) {
        const b = rar5Block(d, p); if (!b.ok || b.type === 4 || b.type === 5) break; if (b.type === 2) { const h = b.h; const ff = h.vint(); const size = h.vint(); h.vint(); if (ff & 2) h.take(4); if (ff & 4) h.take(4); h.vint(); h.vint(); const n = h.vint(); const at0 = h.p; const real = text(h.take(n)); const plain = neutral(real, n); files.push({ real, plain, dir: !!(ff & 1), size, split: !!(b.flags & 24) }); if (plain !== real) { const c = d.slice(p, b.end); c.set(enc.encode(plain), at0 - p); new DataView(c.buffer).setUint32(0, crc32(c.subarray(4)), true); patches.push({ at: p, bytes: c }); } } p = b.next;
      } else {
        const type = d[p + 2]; const fl = u16(d, p + 3); const n = u16(d, p + 5); if (n < 7 || p + n > d.length || type === 0x7b || (type === 0x73 && fl & 0x80)) break; if ((crc32(d.subarray(p + 2, p + (type === 0x73 ? 13 : n))) & 0xffff) !== u16(d, p)) break; let add = fl & 0x8000 ? u32(d, p + 7) : 0; if ((type === 0x74 || type === 0x7a) && fl & 0x100) add += u32(d, p + 32) * 4294967296;
        if (type === 0x74) { const nl = u16(d, p + 26); const o = p + (fl & 0x100 ? 40 : 32); const raw = d.subarray(o, o + nl); const real = (fl & 0x200 ? name4(raw) : text(raw)).replace(/\\/g, '/'); const plain = neutral(real, nl); files.push({ real, plain, dir: (fl & 0xe0) === 0xe0, size: u32(d, p + 11), split: !!(fl & 3) }); if (plain !== real) { const c = d.slice(p, p + n); c.set(enc.encode(plain), o - p); const f2 = fl & ~0x200; c[3] = f2 & 255; c[4] = f2 >> 8; const s = crc32(c.subarray(2)) & 0xffff; c[0] = s & 255; c[1] = s >> 8; patches.push({ at: p, bytes: c }); } } p += n + add;
      }
    }
  } catch (e) { if (!(e instanceof DecodeError || e instanceof RangeError)) throw e; }
  return { files, patches };
}

/* ------------------------------------------------------------------ SQLite */
const varint = (d, p) => { let v = 0; for (let i = 0; i < 8; i++) { const b = d[p + i]; if (b === undefined) return [NaN, p]; if (b < 128) return [v * 128 + b, p + i + 1]; v = v * 128 + (b & 127); } return [v * 256 + d[p + 8], p + 9]; };
const serialLen = (t) => (t < 5 ? t : t === 5 ? 6 : t < 8 ? 8 : t < 10 ? 0 : t < 12 ? NaN : (t - (t & 1 ? 13 : 12)) / 2);
export function readSqlite(d) {
  const r = new Report('sqlite'); r.note('sums.sqlite'); const good = latin(d, 0, 15) === 'SQLite format 3' && d[15] === 0; if (!good) r.bad('sig.lost'); if (d.length < 512) return r.bad('sq.tiny').done(false); if (!good) { const f = find(d, SQ3, 1, Math.min(d.length, 1 << 20)); if (f > 0) return r.bad('sq.front', { n: f }).done(false); if (isZero(d, 0, 100)) return r.bad('sq.headZero').done(false); }
  let ps = b16(d, 16); if (ps === 1) ps = 65536; if (ps < 512 || ps & (ps - 1)) return r.bad('sq.pageSize').done(false); const res = d[20]; const u = ps - res; if (u < 480 || d[21] !== 64 || d[22] !== 32 || d[23] !== 32) r.bad('sq.head'); if (d[18] > 2 || d[19] > 2 || !d[18] || !d[19]) r.bad('sq.head'); if (!isZero(d, 72, 92)) r.bad('sq.head'); if (d[18] === 2) r.note('sq.wal'); if (b32(d, 44) > 4 || b32(d, 56) > 3 || (!b32(d, 56) && b32(d, 44))) r.bad('sq.head');
  const pages = Math.floor(d.length / ps); const says = b32(d, 28); const trust = says && b32(d, 24) === b32(d, 92); if (d.length % ps) r.bad('sq.odd'); if (trust && says !== pages) r.bad(says > pages ? 'sq.cut' : 'sq.extra', { n: Math.abs(says - pages), says, has: pages }); if (b32(d, 24) !== b32(d, 92)) r.note('sq.old');
  const N = pages; const used = new Uint8Array(N + 2); const roots = []; let hurt = 0; let budget = 4e6; const bad = (id, n, v = {}) => { hurt++; r.bad(id, { page: n, ...v }); }; const lock = Math.floor(1073741824 / ps) + 1;
  const claim = (n, from) => { if (!(n >= 1 && n <= N)) { bad('sq.pointer', from, { to: n }); return false; } if (used[n]) { bad('sq.twice', n); return false; } used[n] = 1; return true; };
  const payload = (p, len, index, base, pg) => { // returns end of the local part, after following the overflow chain
    const X = index ? Math.floor(((u - 12) * 64) / 255) - 23 : u - 35; if (len <= X) return p + len; const M = Math.floor(((u - 12) * 32) / 255) - 23; const K2 = M + ((len - M) % (u - 4)); const local = K2 <= X ? K2 : M; let left = len - local; if (p + local + 4 > base + u) return NaN; let n = b32(d, p + local);
    while (left > 0) { if (!claim(n, pg)) return p + local + 4; left -= u - 4; n = b32(d, (n - 1) * ps); if (left <= 0 && n) { bad('sq.chain', pg); break; } } return p + local + 4;
  };
  r.tableList = []; const record = (p, len, end, pg) => { const [h, q0] = varint(d, p); if (!(h >= 1 && h <= len)) { bad('sq.record', pg); return null; } let q = q0; let body = 0; const types = []; const stop = p + h; if (stop > end) return null; while (q < stop) { const [t, q2] = varint(d, q); const s = serialLen(t); if (Number.isNaN(s)) { bad('sq.record', pg); return null; } types.push(t); body += s; q = q2; } if (q !== stop || h + body !== len) { bad('sq.record', pg); return null; } return { types, body: stop }; };
  const tree = (root, collect) => {
    const stack = [[root, 0, -Infinity, Infinity]]; let kind = null; const depth = new Set();
    while (stack.length) {
      const [n, dep, lo0, hi] = stack.pop(); const base = (n - 1) * ps; const o = base + (n === 1 ? 100 : 0); const t = d[o]; const leaf = t === 13 || t === 10; const table = t === 13 || t === 5; if (!leaf && t !== 5 && t !== 2) { bad('sq.page', n); continue; } if (kind === null) kind = table; else if (kind !== table) { bad('sq.page', n); continue; }
      if (leaf) { depth.add(dep); if (depth.size > 1) bad('sq.page', n); } const cells = b16(d, o + 3); let start = b16(d, o + 5) || 65536; const hd = leaf ? 8 : 12; const ptr = o + hd; if (ptr + cells * 2 > base + start || start > u) { bad('sq.page', n); continue; } const spans = []; let lo = lo0; let broken = false; const kids = [];
      for (let i = 0; i < cells && budget-- > 0; i++) {
        const c = base + b16(d, ptr + i * 2); if (c < base + start || c + 4 > base + u) { broken = true; break; } let p = c; if (!leaf) p += 4; let e;
        if (t === 5) { const [k, q] = varint(d, p); e = q; kids.push([b32(d, c), lo, k]); if (!(k >= lo)) broken = true; lo = k; } else { const [len, q] = varint(d, p); p = q; if (t === 13) { const [k, q2] = varint(d, p); p = q2; const key = k; if (key < 2 ** 53 && lo < 2 ** 53 && !(key > lo)) { if (!(key >= 2 ** 63 || lo >= 2 ** 63)) broken = true; } if (key < 2 ** 53) lo = key; if (key < 2 ** 53 && hi < 2 ** 53 && key > hi) broken = true; } else if (!leaf) kids.push([b32(d, c), -Infinity, Infinity]); if (!(len <= 1e10)) { broken = true; break; } e = payload(p, len, t !== 13, base, n); if (!(e <= base + u)) { broken = true; break; } const rec = record(p, len, e, n); if (collect && rec && t === 13) collect(rec, p, len, e); }
        spans.push([c, Math.max(e, c + 4)]);
      }
      if (broken) { bad('sq.page', n); } else {
        let fb = b16(d, o + 1); let guard = 0; while (fb && guard++ < 20000) { const q = base + fb; const z = b16(d, q + 2); if (fb < start || z < 4 || fb + z > u) { broken = true; break; } spans.push([q, q + z]); const nx = b16(d, q); if (nx && nx <= fb) { broken = true; break; } fb = nx; } spans.sort((x, y) => x[0] - y[0]); let end = base + start; let frag = 0; for (const [x, y] of spans) { if (x < end) { broken = true; break; } frag += x - end; end = y; } frag += base + u - end; if (broken || frag !== d[o + 7]) bad('sq.page', n);
      }
      if (!leaf) { kids.push([b32(d, o + 8), lo, hi]); for (const [k, a, b] of kids) if (claim(k, n)) stack.push([k, dep + 1, a, b]); }
    }
  };
  used[1] = 1; let tables = 0;
  tree(1, (rec, p, len, e) => { const v = []; let q = rec.body; for (const t of rec.types) { const n = serialLen(t); if (q + n > e) { v.push(null); q += n; continue; } if (t >= 12) v.push(text(d.subarray(q, q + n))); else if (t === 8 || t === 9) v.push(t - 8); else if (t === 0) v.push(null); else { let x = 0; for (let i = 0; i < n; i++) x = x * 256 + d[q + i]; v.push(x); } q += n; } if (v[0] === 'table') { tables++; if (v[1] && !/^sqlite_/.test(v[1])) r.tableList.push({ name: String(v[1]), noRowid: /\bWITHOUT\s+ROWID\b/i.test(String(v[4] || '').replace(/'(?:[^']|'')*'/g, '').split(')').pop()), virtual: /^\s*CREATE\s+VIRTUAL/i.test(String(v[4] || '')) }); } if (v[3]) roots.push([v[3], v[1]]); else if (['table', 'index'].includes(v[0]) && v[3] === null) r.bad('sq.schema'); if (v[0] !== null && !['table', 'index', 'view', 'trigger'].includes(v[0])) r.bad('sq.schema'); });
  for (const [n] of roots) if (claim(n, 1)) tree(n, null);
  let trunk = b32(d, 32); let free = b32(d, 36); while (trunk && free > 0) { if (!claim(trunk, 1)) break; free--; const b = (trunk - 1) * ps; const k = b32(d, b + 4); if (k > u / 4 - 2) { bad('sq.free', trunk); break; } for (let i = 0; i < k; i++) { if (!claim(b32(d, b + 8 + i * 4), trunk)) break; free--; } trunk = b32(d, b); } if (free !== 0 && !hurt) bad('sq.free', 1);
  if (b32(d, 52)) { const every = Math.floor(u / 5) + 1; for (let n = 2; n <= N; n += every) { const q = n === lock ? n + 1 : n; if (q <= N) used[q] = 1; } } if (lock <= N) used[lock] = 1; let lone = 0; for (let n = 1; n <= N; n++) if (!used[n]) lone++; if (lone && !hurt) r.bad('sq.lone', { n: lone });
  r.tables = tables; r.pages = pages; return r.done(false);
}

/* --------------------------------------------------------------------- PDF */
const WS = new Set([0, 9, 10, 12, 13, 32]);
/** True when the file says it is encrypted. Used to refuse before the engine is asked. */
export function pdfLocked(d) { for (let i = find(d, [0x2f, 0x45, 0x6e, 0x63, 0x72, 0x79, 0x70, 0x74], 0); i >= 0; i = find(d, [0x2f, 0x45, 0x6e, 0x63, 0x72, 0x79, 0x70, 0x74], i + 1)) if (/^\/Encrypt\s*(\d+\s+\d+\s+R|<<)/.test(latin(d, i, i + 40))) return true; return false; }
export function readPdf(d) {
  const r = new Report('pdf'); r.note('sums.pdf'); const N = d.length; const h = find(d, [0x25, 0x50, 0x44, 0x46, 0x2d], 0, 1024); if (h < 0) r.bad('sig.lost'); const base = Math.max(0, h);
  const ws = (p) => { while (p < N && WS.has(d[p])) p++; return p; }; const num = (p) => { p = ws(p); let v = 0; const a = p; while (d[p] >= 48 && d[p] <= 57) v = v * 10 + d[p++] - 48; return p === a ? null : [v, p]; };
  /* the end of the value starting at p; understands names, strings, arrays, dictionaries */
  const skip = (p) => { p = ws(p); const c = d[p]; if (c === undefined) return -1; if (c === 60 && d[p + 1] === 60) { p += 2; for (;;) { p = ws(p); while (d[p] === 37) { while (p < N && d[p] !== 10 && d[p] !== 13) p++; p = ws(p); } if (d[p] === 62 && d[p + 1] === 62) return p + 2; if (p >= N) return -1; const q = skip(p); if (q <= p) return -1; p = q; } } if (c === 91) { p++; for (;;) { p = ws(p); if (d[p] === 93) return p + 1; if (p >= N) return -1; const q = skip(p); if (q <= p) return -1; p = q; } } if (c === 40) { let k = 0; for (; p < N; p++) { if (d[p] === 92) p++; else if (d[p] === 40) k++; else if (d[p] === 41 && !--k) return p + 1; } return -1; } if (c === 60) { const e = d.indexOf(62, p); return e < 0 ? -1 : e + 1; } p++; while (p < N && !WS.has(d[p]) && !'/<>[]()%'.includes(String.fromCharCode(d[p]))) p++; return p; };
  const dict = (p) => { p = ws(p); if (d[p] !== 60 || d[p + 1] !== 60) return null; const e = skip(p); if (e < 0) return null; const m = new Map(); let q = p + 2; for (;;) { q = ws(q); if (q >= e - 2) break; if (d[q] !== 47) { const z = skip(q); if (z <= q) break; q = z; continue; } const k = skip(q); const a = ws(k); let b = skip(a); if (b < 0) break; const s = latin(d, a, Math.min(b, a + 200)); if (/^\d+$/.test(s)) { const m2 = /^\s+\d+\s+R/.exec(latin(d, b, b + 24)); if (m2) b += m2[0].length; } m.set(latin(d, q + 1, k), latin(d, a, Math.min(b, a + 400000))); q = b; } return { m, end: e, at: p }; };
  const eof = (() => { for (let i = N - 5; i >= Math.max(0, N - 2048); i--) if (at(d, i, [0x25, 0x25, 0x45, 0x4f, 0x46])) return i; return -1; })(); if (eof < 0) r.bad('pdf.noEnd'); else if (N - ws(eof + 5) > 0) r.foreign('zip.after', N - eof - 5, d); if (base) r.foreign('zip.prefix', base, d);
  const xref = new Map(); const seenX = new Set(); let trailer = null; let locked = false; const obj = (o) => { const a = num(o); const b = a && num(a[1]); if (!b) return null; const q = ws(b[1]); return at(d, q, [0x6f, 0x62, 0x6a]) ? { id: a[0], gen: b[0], p: q + 3 } : null; };
  const streamAt = (o) => { const x = dict(o); if (!x) return null; let q = ws(x.end); if (!at(d, q, [0x73, 0x74, 0x72, 0x65, 0x61, 0x6d])) return { x }; q += 6; if (d[q] === 13) q++; if (d[q] === 10) q++; return { x, a: q }; };
  const lengthOf = (x) => { const s = x.m.get('Length'); if (!s) return null; const m = /^(\d+)(?:\s+(\d+)\s+R)?/.exec(s); if (!m) return null; if (m[2] === undefined) return Number(m[1]); const o = xref.get(Number(m[1])); if (!o || o.t !== 1) return null; const b = obj(o.o + base); const v = b && num(b.p); return v ? v[0] : null; };
  const zlib = (a, e) => { if (((d[a] << 8) | d[a + 1]) % 31 || (d[a] & 15) !== 8) return { error: 'x' }; let ad = 1; const x = run((s) => inflate(d, a + 2, e, (b) => { ad = adler32(b, ad); s(b); })); if (x.error || x.big) return x; if (x.pos + 4 > e) return { ...x, noSum: true }; return b32(d, x.pos) === ad ? x : { ...x, error: 'checksum' }; };
  const readX = (o) => {
    if (seenX.has(o) || seenX.size > 500) return true; seenX.add(o); let p = ws(o + base); if (o + base >= N || o < 0) return false; let t; const prevs = [];
    if (at(d, p, [0x78, 0x72, 0x65, 0x66])) { p += 4; for (;;) { const a = num(p); if (!a) break; const n = num(a[1]); if (!n) return false; p = ws(n[1]); for (let i = 0; i < n[0]; i++) { const m = /^(\d{10}) (\d{5}) ([nf])/.exec(latin(d, p, p + 18)); if (!m) return false; const id = a[0] + i; if (!xref.has(id)) xref.set(id, m[3] === 'n' ? { t: 1, o: Number(m[1]), g: Number(m[2]) } : { t: 0 }); p += 18; let k = 0; while (k < 2 && WS.has(d[p])) { p++; k++; } } } p = ws(p); if (!at(d, p, [0x74, 0x72, 0x61, 0x69, 0x6c, 0x65, 0x72])) return false; t = dict(p + 7); if (!t) return false; const xs = t.m.get('XRefStm'); if (xs) prevs.push(Number(xs)); } else {
      const b = obj(p); if (!b) return false; const s = streamAt(b.p); if (!s || s.a === undefined || s.x.m.get('Type') !== '/XRef') return false; t = s.x; const W = (t.m.get('W') || '').match(/\d+/g); if (!W || W.length !== 3) return false; const w = W.map(Number); const row = w[0] + w[1] + w[2]; const L = lengthOf(t); if (L === null || s.a + L > N) return false; let data = d.subarray(s.a, s.a + L);
      if (/FlateDecode/.test(t.m.get('Filter') || '')) { const parts = []; const q = run((k) => { let ad = 1; const e = inflate(d, s.a + 2, s.a + L, (z) => { ad = adler32(z, ad); parts.push(z.slice()); k(z); }); if (e + 4 <= s.a + L && b32(d, e) !== ad) throw new DecodeError('checksum'); return e; }); if (q.error || q.big) return false; data = new Uint8Array(q.n); let k = 0; for (const z of parts) { data.set(z, k); k += z.length; } const P = t.m.get('DecodeParms') || ''; const pr = Number((/Predictor\s+(\d+)/.exec(P) || [0, 1])[1]); if (pr >= 10) { const c = Number((/Columns\s+(\d+)/.exec(P) || [0, 1])[1]); const rows = Math.floor(data.length / (c + 1)); const o2 = new Uint8Array(rows * c); for (let y = 0; y < rows; y++) { const f = data[y * (c + 1)]; for (let i = 0; i < c; i++) { const v = data[y * (c + 1) + 1 + i]; const up = y ? o2[(y - 1) * c + i] : 0; const le = i ? o2[y * c + i - 1] : 0; const ul = y && i ? o2[(y - 1) * c + i - 1] : 0; const pa = le + up - ul; const A = Math.abs(pa - le); const B = Math.abs(pa - up); const C = Math.abs(pa - ul); o2[y * c + i] = v + (f === 0 ? 0 : f === 1 ? le : f === 2 ? up : f === 3 ? (le + up) >> 1 : A <= B && A <= C ? le : B <= C ? up : ul); } } data = o2; } } else if (t.m.get('Filter')) return false;
      const ix = ((t.m.get('Index') || `0 ${t.m.get('Size')}`).match(/\d+/g) || []).map(Number); let k = 0; const g = (n) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + data[k++]; return v; }; for (let i = 0; i + 1 < ix.length; i += 2) for (let j = 0; j < ix[i + 1]; j++) { if (k + row > data.length) return false; const ty = w[0] ? g(w[0]) : 1; const a = g(w[1]); const b2 = g(w[2]); if (!xref.has(ix[i] + j)) xref.set(ix[i] + j, { t: ty, o: a, g: b2 }); }
    }
    if (!trailer) trailer = t.m; if (t.m.has('Encrypt')) locked = true; const pv = t.m.get('Prev'); if (pv) prevs.push(Number(/\d+/.exec(pv)?.[0])); for (const q of prevs) if (!readX(q)) return false; return true;
  };
  let sx = -1; for (let i = (eof < 0 ? N : eof) - 9; i >= Math.max(0, N - 4096); i--) if (at(d, i, [0x73, 0x74, 0x61, 0x72, 0x74, 0x78, 0x72, 0x65, 0x66])) { sx = i; break; } const v = sx >= 0 ? num(sx + 9) : null; const okX = v ? readX(v[0]) : false; if (!v) r.bad('pdf.noPointer'); else if (!okX) r.bad('pdf.index'); if (pdfLocked(d)) locked = true;
  let objs = 0; let streams = 0; let summed = 0;
  if (okX) {
    if (!trailer || !/^\d+\s+\d+\s+R/.test(trailer.get('Root') || '')) r.bad('pdf.root'); else { const o = xref.get(Number(/\d+/.exec(trailer.get('Root'))[0])); if (!o || !o.t) r.bad('pdf.root'); }
    for (const [id, x] of xref) {
      if (x.t !== 1 || !x.o) continue; const b = obj(x.o + base); if (!b || b.id !== id) { r.bad('pdf.object', { n: id }); continue; } objs++; const first = ws(b.p); if (d[first] !== 60 || d[first + 1] !== 60) { const e = skip(first); if (e < 0) r.bad('pdf.object', { n: id }); else { let q = ws(e); if (/^\d+\s+R/.test(latin(d, q, q + 20))) q = ws(q + /^\d+\s+R/.exec(latin(d, q, q + 20))[0].length); if (!at(d, q, [0x65, 0x6e, 0x64, 0x6f, 0x62, 0x6a])) r.bad('pdf.object', { n: id }); } continue; }
      const s = streamAt(b.p); if (!s) { r.bad('pdf.object', { n: id }); continue; } if (s.a === undefined) { if (!at(d, ws(s.x.end), [0x65, 0x6e, 0x64, 0x6f, 0x62, 0x6a])) r.note('pdf.sloppy', { n: id }); continue; }
      streams++; const L = lengthOf(s.x); if (L === null || s.a + L > N) { r.bad('pdf.stream', { n: id }); continue; } const q = ws(s.a + L); if (!at(d, q, [0x65, 0x6e, 0x64, 0x73, 0x74, 0x72, 0x65, 0x61, 0x6d])) { r.bad('pdf.stream', { n: id }); continue; }
      if (!locked && /^(\[\s*)?\/FlateDecode/.test(s.x.m.get('Filter') || '')) { const z = zlib(s.a, s.a + L); if (z.error) r.bad('pdf.data', { n: id }); else if (!z.big && !z.noSum) summed++; } else if (!locked && /^(\[\s*)?\/DCTDecode/.test(s.x.m.get('Filter') || '') && !(at(d, s.a, [0xff, 0xd8]))) r.bad('pdf.data', { n: id });
    }
    const get = (ref) => { const n = Number((/^(\d+)\s+\d+\s+R/.exec(ref || '') || [])[1]); const o = xref.get(n); if (!o || !o.t) return null; if (o.t === 2) return 'packed'; const b = obj(o.o + base); return b && b.id === n ? dict(b.p) : null; };
    const root = trailer && get(trailer.get('Root')); let pages = null; let packed = root === 'packed'; const been = new Set();
    const count = (ref, depth) => { if (been.has(ref) || depth > 60 || been.size > 100000) return NaN; been.add(ref); const o = get(ref); if (o === 'packed') { packed = true; return 0; } if (!o) return NaN; const kids = o.m.get('Kids'); if (!kids) return o.m.get('Type') === '/Page' || o.m.has('MediaBox') || o.m.has('Contents') ? 1 : NaN; if (o.m.has('Type') && o.m.get('Type') !== '/Pages') return NaN; if (/^\d/.test(kids)) return 0; let n = 0; for (const k of kids.match(/\d+\s+\d+\s+R/g) || []) n += count(k, depth + 1); const says = Number(o.m.get('Count')); if (!packed && says !== n) r.short = true; return n; };
    if (root && root !== 'packed') { const top = root.m.get('Pages'); if (!top || (root.m.has('Type') && root.m.get('Type') !== '/Catalog')) r.bad('pdf.root'); else { pages = count(top, 0); if (!packed && (Number.isNaN(pages) || r.short)) r.bad('pdf.pages'); } } else if (root === null && !r.problems.length) r.bad('pdf.root');
    if (packed) r.note('pdf.packed'); r.pages = packed || Number.isNaN(pages) ? null : pages; r.note('pdf.streams', { n: streams, ok: summed, objects: objs });
  } r.locked = locked; r.objects = objs; if (locked && !r.problems.length) { r.verdict = 'locked'; } return r.done(false);
}

/* ---------------------------------------------------------------- ISO 9660 */
export function readIso(d) {
  const r = new Report('iso9660'); r.note('sums.iso'); const S = 2048; const both4 = (o) => u32(d, o) === b32(d, o + 4); const both2 = (o) => u16(d, o) === b16(d, o + 2); let p = 16 * S; let main = -1; let ended = false; const roots = []; if (d.length < 17 * S) return r.bad('iso.cut', { n: 17 * S - d.length }).done(false);
  for (; p + S <= d.length && p < 64 * S; p += S) { if (latin(d, p + 1, p + 6) !== 'CD001') { if (p === 16 * S) { r.bad('sig.lost'); continue; } r.bad('iso.descriptor', { at: p / S }); break; } const t = d[p]; if (t === 255) { ended = true; break; } if (t === 1 || t === 2) { if (t === 1 && main < 0) main = p; for (const [o, f] of [[80, both4], [120, both2], [124, both2], [128, both2], [132, both4]]) if (!f(p + o)) r.bad('iso.twice', { at: p / S }); if (!both4(p + 158) || !both4(p + 166)) r.bad('iso.twice', { at: p / S }); roots.push([p, u32(d, p + 158), u32(d, p + 166)]); } }
  if (!ended) r.bad('iso.noEnd'); if (main < 0) return r.bad('iso.noMain').done(false); const bs = u16(d, main + 128); if (bs !== 2048 && bs !== 512 && bs !== 1024) return r.bad('iso.twice', { at: main / S }).done(false); const vol = u32(d, main + 80) * bs; if (vol > d.length) r.bad('iso.cut', { n: vol - d.length });
  const seen = new Set(); let files = 0; let budget = 200000; const walk = (ext, len, path, list) => { if (seen.has(ext) || budget < 0) return; seen.add(ext); const a = ext * bs; if (a + len > d.length) { r.bad('iso.outside', { name: path || '/' }); return; } if (d[a] < 34 || d[a + 32] !== 1 || d[a + 33] !== 0 || u32(d, a + 2) !== ext) { r.bad('iso.entry', { name: path || '/' }); return; } for (let o = a; o < a + len;) { const n = d[o]; if (!n) { o = a + Math.ceil((o - a + 1) / S) * S; continue; } if (budget-- < 0) return; if (n < 34 || o + n > a + len || d[o + 32] + 33 > n || !both4(o + 2) || !both4(o + 10)) { r.bad('iso.entry', { name: path || '/' }); return; } const e = u32(d, o + 2); const z = u32(d, o + 10); const nl = d[o + 32]; const nm = nl === 1 && d[o + 33] < 2 ? null : text(d.subarray(o + 33, o + 33 + nl)).replace(/\0/g, '').replace(/;1$/, ''); if (nm !== null) { if (d[o + 25] & 2) walk(e, z, `${path}/${nm}`, list); else { files++; if (list) r.file(`${path}/${nm}`.slice(1), z, e * bs + z > d.length ? 'cut' : 'open'); else if (e * bs + z > d.length) r.bad('iso.outside', { name: nm }); } } o += n; } };
  const table = (o, big) => { const n = u32(d, o + 132); const at0 = (big ? b32(d, o + 148) : u32(d, o + 140)) * bs; if (!at0 || at0 + n > d.length) return null; const out = []; for (let q = at0; q < at0 + n;) { const l = d[q]; if (!l) return null; out.push([big ? b32(d, q + 2) : u32(d, q + 2), big ? b16(d, q + 6) : u16(d, q + 6), hex(d.subarray(q + 8, q + 8 + l))].join()); q += 8 + l + (l & 1); } return out; };
  roots.forEach(([o, e, l], i) => { seen.clear(); walk(e, l, '', i === roots.length - 1); const L = table(o, false); const M = table(o, true); const inTree = (T) => T && T.length === seen.size && T.every((x) => seen.has(Number(x.split(',')[0]))); if (r.problems.length || budget < 0) return; if (!L || !M || L.join('|') !== M.join('|')) r.bad('iso.paths'); else if (!inTree(L)) r.note('iso.pathsOther'); }); void files; return r.done(false);
}

/* ------------------------------------------------------------------- front */
const READERS = { zip: readZip, tar: readTar, gzip: readGzip, bzip2: readBzip2, xz: readXz, '7z': read7z, rar: readRar, sqlite: readSqlite, pdf: readPdf, iso9660: readIso };
/** Many programs name their files .db. Without its first bytes, only a SQLite-like first page makes it one. */
const pagesLikeSqlite = (d) => [4096, 1024, 2048, 512, 8192, 16384, 32768, 65536].some((ps) => { const n = Math.floor(d.length / ps); if (n < 3) return false; let k = 0; let seen = 0; for (let i = 1; i < n && seen < 400; i++) { const o = i * ps; seen++; const t = d[o]; if (t !== 13 && t !== 10 && t !== 5 && t !== 2) continue; const cells = b16(d, o + 3); const start = b16(d, o + 5); if (cells && start >= 8 + cells * 2 && start < ps && start + 4 <= ps && d[o + 7] < 61 && b16(d, o + 8 + (t < 6 && t !== 13 && t !== 10 ? 4 : 0)) >= start) k++; } return k >= 2 && k * 3 >= seen; });
const SQ3 = Array.from('SQLite format 3\0', (c) => c.charCodeAt(0));
const looksSqlite = (d) => find(d, SQ3, 0, Math.min(d.length, 1 << 20)) >= 0 || pagesLikeSqlite(d) || firstPageLikeSqlite(d);
const firstPageLikeSqlite = (d) => { const p = b16(d, 16); return d.length >= 512 && (latin(d, 0, 15).split('').filter((c, i) => c === 'SQLite format 3'[i]).length > 9 || ((p === 1 || (p >= 512 && !(p & (p - 1)))) && d[21] === 64 && d[22] === 32) || (d[21] === 64 && d[22] === 32 && d[23] === 32)); };
/** What the file is: by its bytes, then by what survives of it, then by its name. */
export function detect(d, name) {
  const id = identification(whole(d), name); let f = id.byContent; const by = id.byName; const lost = !f; if (!f) {
    if (d.length > 22 && find(d, [0x50, 0x4b, 5, 6], Math.max(0, d.length - 65557)) >= 0) f = 'zip'; else if (d.length >= 32 && crc32(d.subarray(12, 32)) === u32(d, 8)) f = '7z'; else if (d.length >= 512 && !isZero(d, 0, 512) && tarOk(d, 0)) f = 'tar'; else if (d.length >= 12 && d[d.length - 2] === 0x59 && d[d.length - 1] === 0x5a && crc32(d.subarray(d.length - 8, d.length - 2)) === u32(d, d.length - 12)) f = 'xz'; else if (by === 'zip' || (!by && find(d, LFH, 0) >= 0)) f = 'zip'; else if (by === 'sqlite' && !looksSqlite(d)) f = null; else f = READERS[by] ? by : null;
  } return { format: f, byName: by, lost, id };
}
/**
 * @param {Uint8Array} d  the whole file
 * @param {{rar?:()=>Promise<object>}} tools  how to test the contents of a RAR (UnRAR's answer)
 */
export async function checkFile(d, name, tools = {}) {
  if (!d.length) { const r = new Report(null); r.empty = true; return r.bad('empty').done(); }
  const { format, byName, id } = detect(d, name); let r;
  if (!format || !READERS[format]) { r = new Report(format); r.verdict = 'unchecked'; r.done(); if (format) r.note('format.notRead'); else if (byName && READERS[byName]) r.note('format.lost', { by: byName }); else { let k = 0; const n = Math.min(d.length, 4096); for (let i = 0; i < n; i++) if (d[i] === 9 || d[i] === 10 || d[i] === 13 || (d[i] >= 32 && d[i] !== 127)) k++; const t = (() => { try { utf8.decode(d.subarray(0, n), { stream: true }); return k / n > 0.97; } catch { return false; } })(); r.note(t ? 'format.text' : 'format.unknown'); } return r; }
  try { r = READERS[format](d, tools.keep); } catch (e) { if (!(e instanceof DecodeError || e instanceof RangeError || e instanceof TypeError)) throw e; r = new Report(format); r.bad('unreadable'); r.done(); }
  if (r.need === 'unrar' && !r.verdict) { let t = null; if (tools.rar) t = await tools.rar(); r = finishRar(r, t); }
  if (byName && byName !== format && READERS[byName] && id.byContent) r.note('format.other', { by: byName }); r.byName = byName; return r;
}

/* -------------------------------------------------- archives in the archive */
const MAX_INNER = 150 * 1024 * 1024; const NESTED = new Set(['zip', 'tar', 'gzip', 'bzip2', 'xz', '7z']);
const gather = (fn) => { const parts = []; let n = 0; try { fn((b) => { n += b.length; if (n > MAX_INNER) throw new TooLarge(); parts.push(b.slice()); }); } catch { return null; } const o = new Uint8Array(n); let p = 0; for (const x of parts) { o.set(x, p); p += x.length; } return o; };
/** The contents of one entry whose checksum was found right. */
const openZip = (d, e) => (e.method === 0 ? d.subarray(e.from, e.to) : gather((s) => (e.method === 8 ? inflate(d, e.from, e.to, s) : e.method === 12 ? (() => { let p = e.from; do p = bunzip2(d, p, e.to, s).pos; while (p < e.to); })() : unlzma(d.subarray(e.from + 4, e.from + 4 + u16(d, e.from + 2)), d, e.from + 4 + u16(d, e.from + 2), e.to, e.size, s))));
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;
/** A name that stays inside the folder it is unpacked into, on every system, and shows no hidden marks. */
export const safePath = (name) => String(name).split(/[\\/]+/).map((x) => x.replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff<>:"|?*]/g, '_').replace(/[. ]+$/, '')).filter((x) => x && !/^\.+$/.test(x)).map((x) => (RESERVED.test(x) ? '_' + x : x).slice(0, 200)).join('/') || 'unnamed';
/** Every file that can be taken out: from a ZIP or 7z those that match their stored checksum, whether the list of the
 *  archive names them or not; from a TAR those with an intact header (it has no checksums of contents). */
export function* goodFiles(d, r, kept) {
  // A name that stands there twice belongs to the last version, as in every other program; earlier ones say what they are.
  const used = new Set(); const last = new Map(); (r.format === 'zip' ? r.entries : r.files).forEach((e, i) => { if (!e.dir && !e.link) last.set(e.name, i); }); const some = r.format === 'zip' && r.entries.some((e) => e.listed); const name = (raw, folder = '', old = false) => { const p = folder + (old ? safePath(raw).replace(/(\.[^./]*)?$/, (x) => ` (older)${x}`) : safePath(raw)); let path = p; for (let i = 2; used.has(path.toLowerCase()); i++) path = p.replace(/(\.[^./]*)?$/, (x) => ` (${i})${x}`); used.add(path.toLowerCase()); return path; };
  if (r.format === '7z') { for (const [f, b] of kept) yield { name: f.name, path: name(f.name), bytes: b, listed: true }; return; }
  if (r.format === 'tar') { for (const [i, f] of r.files.entries()) if (f.state === 'open' && !f.dir && !f.link) yield { name: f.name, path: name(f.name, '', last.get(f.name) !== i), old: last.get(f.name) !== i, bytes: d.slice(f.from, f.from + f.size), listed: true }; return; }
  if (r.format !== 'zip') return;
  for (const [i, e] of r.entries.entries()) {
    if (!(e.state === 'ok' || (e.sumOk && !(e.lies && e.got > 64 << 20))) || e.dir || e.link) continue; const b = openZip(d, e); const old = last.get(e.name) !== i && (e.listed || !some); if (b) yield { name: e.name, old, path: name(e.name, some && !e.listed ? 'not-in-the-list/' : '', old), bytes: b, listed: e.listed || !some };
  }
}
/** Checks the archives inside an archive, and those inside them. A file can be stored without a fault and still be damaged itself. */
export async function lookInside(d, r, path = '', out = [], left = { bytes: MAX_INNER, depth: 4 }) {
  if (!left.depth) return out; const list = r.format === 'zip' ? r.entries.filter((e) => e.state === 'ok').map((e) => [e.name, e.size, () => openZip(d, e)])
    : r.format === 'tar' ? r.files.filter((f) => f.state === 'open' && !f.dir && !f.link).map((f) => [f.name, f.size, () => d.subarray(f.offset + 512, f.offset + 512 + f.size)]) : r.format === 'gzip' && r.files.length === 1 && r.files[0].state === 'ok' ? [[r.files[0].name || '', r.files[0].size, () => gather((s) => inflate(d, gzStart(d), d.length, s))]] : [];
  for (const [name, size, read] of list) {
    if (!(size > 20) || size > left.bytes) continue; const b = read(); if (!b) continue; left.bytes -= b.length; const kind = detect(b, name); if (!NESTED.has(kind.format)) continue; const x = await checkFile(b, name); const full = path + (name || kind.format);
    const hurt = x.files.filter((f) => ['bad', 'cut', 'lost'].includes(f.state)).map((f) => f.name || ''); out.push({ name: full, format: x.format, verdict: x.verdict, hurt: hurt.slice(0, 50), problems: x.problems.slice(0, 20) }); left.depth--; await lookInside(b, x, full + ' › ', out, left); left.depth++;
  }
  return out;
}
const gzStart = (d) => { const f = d[3]; let q = 10; if (f & 4) q += 2 + u16(d, q); if (f & 8) q = d.indexOf(0, q) + 1; if (f & 16) q = d.indexOf(0, q) + 1; return f & 2 ? q + 2 : q; };

/* ------------------------------------------------- a repaired copy, compared */
const ext = (n) => { const m = /\.(tar\.(gz|bz2|xz)|[A-Za-z0-9]{1,8})$/.exec(n || ''); return m ? m[0] : ''; };
/** "report.zip" + "-DAMAGED" → "report-DAMAGED.zip" */
export const renamed = (name, tail) => { const e = ext(name); return name.slice(0, name.length - e.length) + tail + e; };
const same = (a, b) => a.actual !== undefined && a.actual === b.actual && a.got === b.got;

/**
 * What a repair really did, from the two files alone — the engine's own summary is not asked.
 * level: 'good'      every file inside still matches the checksum it had before the repair, and nothing is missing
 *        'unproven'  nothing contradicts, but something cannot be known (no checksums, or the list was lost)
 *        'damaged'   content was lost, is wrong, or only "fits" because a checksum was rewritten
 * rows: one per file that was inside before, with what became of it.
 */
export function compareRepair(before, after) {
  const rows = []; const lines = []; const row = (name, state, v = {}) => rows.push({ name, state, ...v }); const say = (id, v = {}) => lines.push({ id, v }); let level = 'good'; const worse = (l) => { if (l === 'damaged' || (l === 'unproven' && level === 'good')) level = l; };
  if (before.format === 'zip' && after.format === 'zip') {
    const left = after.entries.filter((e) => !e.dir); const take = (f) => { const i = left.findIndex(f); return i < 0 ? null : left.splice(i, 1)[0]; };
    for (const e of before.entries) {
      if (e.dir) continue; const alt = e.local ? zipName(e.local.nameBytes) : e.name; const n = take((x) => (x.name === e.name || x.name === alt) && (e.actual === undefined || same(x, e))) || take((x) => x.name === e.name || x.name === alt); const size = e.size;
      if (!n) { if (e.state !== 'ok' && take((x) => x.name === e.name + '.partial' || x.name === alt + '.partial')) { row(e.name, 'partial', { size, missing: e.missing }); worse('damaged'); continue; } row(e.name, e.state === 'ok' ? 'dropped' : e.state === 'cut' ? 'cutOff' : 'gone', { size, missing: e.missing }); worse('damaged'); continue; }
      if (e.state === 'cut') { row(e.name, 'cutOff', { size, missing: e.missing }); worse('damaged'); continue; }
      if (n.actual === undefined) { row(e.name, 'untested', { size }); worse('unproven'); continue; }
      if (n.state === 'ok' && e.stored.includes(n.actual)) { const fixed = e.state === 'bad' && e.actual !== undefined && e.actual !== n.actual; row(e.name, fixed ? 'corrected' : 'intact', { size }); if (fixed) worse('unproven'); continue; }
      if (n.state === 'ok') { row(e.name, 'rewritten', { size, was: e.stored, now: n.stored }); worse('damaged'); say('cmp.rewritten', { name: e.name }); continue; }
      row(e.name, 'wrong', { size }); worse('damaged');
    }
    for (const n of left) row(n.name, 'new', { size: n.size });
    if (before.hole) { say('cmp.hole', { n: before.hole }); worse('damaged'); } const says = before.end ? before.end.count : 0; if (says > before.entries.length && says < 65535) { say('cmp.count', { says, has: before.entries.length }); worse('damaged'); }
    if (!before.end && !(before.piece && before.piece.whole)) { say('cmp.listLost', { n: rows.filter((x) => x.state === 'intact').length }); worse('unproven'); } if (after.problems.some((p) => !['zip.header'].includes(p.id))) { say('cmp.still'); worse('damaged'); }
  } else if (before.format === 'tar' && after.format === 'tar') {
    const guessed = before.headers.filter((h) => !h.good); const now = after.headers.filter((h) => h.good);
    for (const h of guessed) { row(h.name || '?', 'header', { size: Number.isFinite(h.size) ? h.size : null }); worse('damaged'); } if (guessed.length) say('cmp.tarHeader', { n: guessed.length });
    for (const f of before.files) { if (f.dir || f.state === 'bad') continue; if (f.state === 'cut') { row(f.name, 'cutOff', { size: f.size, missing: f.missing }); worse('damaged'); } else { const i = now.findIndex((h) => h.name === f.name && h.size === f.size); if (i < 0) { row(f.name, 'dropped', { size: f.size }); worse('damaged'); } else { now.splice(i, 1); row(f.name, 'noSum', { size: f.size }); } } }
    if (before.problems.some((p) => ['tar.hole', 'tar.cutHeader', 'tar.after'].includes(p.id))) { say('cmp.tarGap'); worse('damaged'); } if (before.problems.some((p) => p.id === 'tar.noEnd' || p.id === 'tar.shortEnd')) say('cmp.tarEnd'); if (after.problems.length) { say('cmp.still'); worse('damaged'); } worse('unproven'); say('sums.tar');
  } else if (before.format === 'gzip' && after.format === 'gzip') {
    const got = after.files.slice(); before.files.forEach((f, i) => { const k = got.findIndex((x) => same(x, f)); const n = k < 0 ? null : got.splice(k, 1)[0]; const name = f.name || '#' + (i + 1); if (n && n.state === 'ok' && f.stored === n.actual) row(name, 'intact', { size: n.size }); else if (!n && before.files.length === after.files.length && after.files[i].state === 'ok') { got.splice(got.indexOf(after.files[i]), 1); row(name, 'corrected', { size: after.files[i].size }); worse('unproven'); } else if (n && n.state === 'ok') { row(name, 'rewritten', { size: n.size, was: [f.stored], now: [n.stored] }); say('cmp.rewritten', { name }); worse('damaged'); } else { row(name, f.state === 'cut' ? 'cutOff' : n ? 'wrong' : 'gone', { size: f.size }); worse('damaged'); } });
    for (const n of got) { row(n.name || '?', n.state === 'ok' ? 'new' : 'wrong', { size: n.size }); worse('damaged'); } if (before.problems.some((p) => p.id === 'gz.junk' || p.id === 'gz.cut')) { say('cmp.gzRest'); worse('damaged'); } if (!before.files.length && after.verdict !== 'confirmed') worse('damaged'); if (after.problems.length) { say('cmp.still'); worse('damaged'); }
  } else if (before.format === 'sqlite' && after.format === 'sqlite') {
    if (after.pages < before.pages || before.problems.some((p) => p.id === 'sq.cut')) { const c = before.problems.find((p) => p.id === 'sq.cut'); say('cmp.pages', { n: c ? c.v.n : before.pages - after.pages, says: c ? c.v.says : before.pages }); worse('damaged'); } if (after.problems.length) { say('cmp.still'); worse('damaged'); } worse('unproven'); say('sums.sqlite');
  } else {
    for (const f of after.files) if (!f.dir) row(f.name, f.state === 'ok' ? 'intact' : f.state === 'open' || f.state === 'locked' ? 'untested' : f.state === 'cut' ? 'cutOff' : f.state === 'lost' ? 'gone' : 'wrong', { size: f.size });
    if (after.verdict === 'damaged') { say('cmp.still'); worse('damaged'); } else if (after.verdict !== 'confirmed') { worse('unproven'); const n = after.notes.find((x) => /^sums\./.test(x.id)); if (n) say(n.id); }
  }
  return { level, rows, lines, before: before.verdict, after: after.verdict };
}

/** A report without its working data, small enough to hand from the worker to the page. */
export function slim(r) {
  if (!r) return r; const keep = (f) => ({ name: f.name, size: f.size ?? null, state: f.state, why: f.why || null, dir: !!f.dir, link: !!f.link, twin: !!f.twin, lies: !!f.lies, missing: f.missing || 0 });
  const rank = { bad: 0, cut: 0, lost: 0, locked: 1, open: 2, ok: 3 }; const files = r.files.filter((f) => !f.dir).sort((a, b) => rank[a.state] - rank[b.state]);
  return { format: r.format, byName: r.byName || null, empty: !!r.empty, verdict: r.verdict, counts: r.counts, files: files.slice(0, 5000).map(keep), problems: r.problems, more: r.more, notes: r.notes, traps: r.traps, hole: r.hole || 0, locked: !!r.locked, volume: !!r.volume, inner: r.inner || null, extra: r.extra || null, tableList: r.tableList || null, pages: r.pages ?? null };
}
