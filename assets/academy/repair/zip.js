// Reads the structure of a ZIP file (APPNOTE.TXT by PKWARE), checks every file in it, and builds small ones. No page code in here.
import { crc32 } from './crc.js';
import { inflate } from './inflate.js';

export const LIMIT = { file: 64 << 20, member: 64 << 20, stored: 128 << 10, packed: 8 << 10, work: 24e6 }; // measured: a few seconds of work on a slow device
const CP437 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0';
const utf8 = new TextDecoder('utf-8', { fatal: true });
function nameOf(bytes, flags) {
  try { return utf8.decode(bytes); } catch { return flags & 0x800 ? new TextDecoder().decode(bytes) : Array.from(bytes, (b) => (b < 128 ? String.fromCharCode(b) : CP437[b - 128])).join(''); }
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/** → { error } or { members, notes }. Every member: name, method, csize, usize, start, crc: [{ at, value }…] (all copies of the check number), status
    ok     the contents fit the number
    copy   the contents fit one copy of the number, another copy is wrong
    bad    the contents do not fit
    header the two descriptions of the file contradict each other, or do not lead to it (intact: the contents could still be proven)
    locked, method, big: not checked here */
export function read(buf) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.length), u16 = (p) => v.getUint16(p, true), u32 = (p) => v.getUint32(p, true), size = buf.length;
  if (size > LIMIT.file) return { error: 'big' };
  const looks = size >= 4 && [0x04034b50, 0x06054b50, 0x02014b50].includes(u32(0));
  let e = -1; for (let p = size - 22; p >= 0 && p >= size - 22 - 65535; p--) if (u32(p) === 0x06054b50 && p + 22 + u16(p + 20) <= size) { e = p; break; }
  if (e < 0) { let inside = looks; for (let p = 0; !inside && p < Math.min(size - 4, 1 << 20); p++) inside = buf[p] === 80 && u32(p) === 0x04034b50; return { error: inside ? 'end' : 'nozip' }; }
  const count = u16(e + 10), cdSize = u32(e + 12), cdAt = u32(e + 16);
  if ((e >= 20 && u32(e - 20) === 0x07064b50) || count === 0xFFFF || cdSize === 0xFFFFFFFF || cdAt === 0xFFFFFFFF) return { error: 'zip64' };
  if (u16(e + 4) || u16(e + 6)) return { error: 'parts' };
  const notes = []; if (e === 0 || (!count && !cdSize)) return { members: [], notes };
  const sig = (p) => p >= 0 && p + 46 <= e && u32(p) === 0x02014b50;
  let cd = e - cdSize, base = cd - cdAt; if (!sig(cd)) { cd = cdAt; base = 0; } if (!sig(cd)) return { error: 'index' };
  if (base && u32(cd + 42) + 4 <= size && u32(u32(cd + 42)) === 0x04034b50) base = 0; // the end record is a little off, the addresses are right
  const found = []; let p = cd;
  while (sig(p)) {
    const nl = u16(p + 28), xl = u16(p + 30), kl = u16(p + 32); if (p + 46 + nl + xl + kl > e) break;
    const c = { flags: u16(p + 8), method: u16(p + 10), crc: u32(p + 16), csize: u32(p + 20), usize: u32(p + 24), local: u32(p + 42) }, raw = buf.subarray(p + 46, p + 46 + nl);
    if (c.csize === 0xFFFFFFFF || c.usize === 0xFFFFFFFF || c.local === 0xFFFFFFFF) return { error: 'zip64' };
    found.push([c, raw, p, base + c.local]); p += 46 + nl + xl + kl;
  }
  if (!found.length) return { error: 'index' };
  const starts = [...found.map((f) => f[3]), cd].sort((a, b) => a - b), members = found.map((f) => member(...f)); if (members.includes('zip64')) return { error: 'zip64' };
  if (p !== e && !(p < e && u32(p) === 0x05054b50)) notes.push('index'); if (members.length !== count || u16(e + 8) !== count) notes.push('count');
  return { members, notes };

  function member(c, raw, central, at) {
    const m = { name: nameOf(raw, c.flags), method: c.method, csize: c.csize, usize: c.usize, start: 0, crc: [], actual: null, status: '', why: [] };
    const end = (s, why) => { m.status = s; if (why) m.why.push(why); return m; };
    if (at < 0 || at + 30 > size || u32(at) !== 0x04034b50) return end('header', 'place');
    const l = { flags: u16(at + 6), method: u16(at + 8), crc: u32(at + 14), csize: u32(at + 18), usize: u32(at + 22), nl: u16(at + 26), xl: u16(at + 28) }, later = !!(c.flags & 8);
    if (l.csize === 0xFFFFFFFF || l.usize === 0xFFFFFFFF) return 'zip64';
    if (c.flags & l.flags & 0x2041 || c.method === 99) return end('locked');
    if (l.nl !== raw.length || !same(buf.subarray(at + 30, at + 30 + raw.length), raw)) m.why.push('name');
    if (l.method !== c.method) m.why.push('method'); if (l.flags !== c.flags) m.why.push('flags');
    if (!later && (l.csize !== c.csize || l.usize !== c.usize)) m.why.push('size'); if (c.method === 0 && c.csize !== c.usize) m.why.push('size');
    m.start = at + 30 + raw.length + l.xl; m.crc.push({ at: central + 16, value: c.crc }); if (!later) m.crc.push({ at: at + 14, value: l.crc });
    const next = starts.find((x) => x > at) ?? cd; let D = null;
    if (later) for (const d of [next - 12, m.start + c.csize, m.start + c.csize + 4]) { // the third description stands behind the data; two of its three numbers have to agree
      if (D || d < at + 30 || d + 12 > size) continue; const [x, a, b] = [u32(d), u32(d + 4), u32(d + 8)]; if ((x === c.crc) + (a === c.csize) + (b === c.usize) < 2) continue;
      D = [a, b]; m.crc.push({ at: d, value: x }); if (a !== c.csize || b !== c.usize) m.why.push('size');
    }
    if (c.method !== 0 && c.method !== 8 && !m.why.length) return end('method');
    if (Math.max(c.usize, c.csize) > LIMIT.member) return end('big');
    // Contradicting descriptions: is there one that leads to contents which fit?
    const views = [[c.method, c.csize, c.usize, m.start]]; if (D) views.push([c.method, ...D, m.start]);
    if (m.why.length) for (const M of new Set([c.method, l.method])) for (const S of [[c.csize, c.usize], [l.csize, l.usize], [l.csize, l.csize], [c.csize, c.csize]]) views.push([M, ...S, m.start]);
    for (const tail of later ? [16, 12] : [0]) if (next - tail - c.csize !== m.start) views.push([c.method, c.csize, c.usize, next - tail - c.csize]);
    let fits = false;
    for (const [method, csize, usize, start] of views) {
      if (start < at + 30 || start + csize > size || usize > LIMIT.member || (method !== 0 && method !== 8)) continue;
      const data = unpack(buf, { method, csize, usize, start }), x = data && crc32(data); if (m.actual === null) m.actual = x;
      if (data && data.length === usize && m.crc.some((k) => k.value === x)) { fits = true; m.actual = x; if (start !== m.start) m.why.push('extra'); break; }
    }
    if (m.why.length) { m.intact = fits; return end('header'); }
    if (m.start + c.csize > size) return end('header', 'place');
    if (!fits) return end('bad');
    return end(m.crc.every((k) => k.value === m.actual) ? 'ok' : 'copy');
  }
}
/** The contents of a member, or null if the packed data contradicts itself. */
export function unpack(buf, m) {
  if (m.method === 0) return buf.subarray(m.start, m.start + m.csize);
  const out = new Uint8Array(m.usize), n = inflate(buf, m.start, m.start + m.csize, out); return n < 0 ? null : out.subarray(0, n);
}
/** Writes the proven number over every wrong copy of it. */
export function mendCopies(buf, m) { const out = buf.slice(), v = new DataView(out.buffer); for (const k of m.crc) v.setUint32(k.at, m.actual, true); return out; }
/** May the search start? '' or the reason why not. */
export const tooMuch = (m) => (m.status !== 'bad' ? 'fine' : !m.csize ? 'empty' : m.method === 0 ? (m.csize > LIMIT.stored ? 'long' : '') : m.csize > LIMIT.packed || m.csize * m.usize > LIMIT.work ? 'work' : '');

/** A small ZIP. files: { name, data, packed? } — packed is the deflated data, if the file is to be stored that way. */
export function build(files, date = [2026, 12, 25]) {
  const parts = [], index = []; let at = 0; const day = ((date[0] - 1980) << 9) | (date[1] << 5) | date[2];
  const put = (list, sizes) => { const b = new Uint8Array(sizes.reduce((s, x) => s + x, 0)), v = new DataView(b.buffer); let p = 0; list.forEach((x, i) => { if (sizes[i] === 2) v.setUint16(p, x, true); else v.setUint32(p, x, true); p += sizes[i]; }); return b; };
  for (const f of files) {
    const name = new TextEncoder().encode(f.name), body = f.packed || f.data, common = [20, 0x800, f.packed ? 8 : 0, 0, day, crc32(f.data), body.length, f.data.length, name.length, 0], s = [2, 2, 2, 2, 2, 4, 4, 4, 2, 2];
    parts.push(put([0x04034b50, ...common], [4, ...s]), name, body); index.push(put([0x02014b50, 20, ...common, 0, 0, 0, 0, at], [4, 2, ...s, 2, 2, 2, 4, 4]), name); at += 30 + name.length + body.length;
  }
  const size = index.reduce((s, x) => s + x.length, 0), all = [...parts, ...index, put([0x06054b50, 0, 0, files.length, files.length, size, at, 0], [4, 2, 2, 2, 2, 4, 4, 2])];
  const out = new Uint8Array(all.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of all) { out.set(x, p); p += x.length; } return out;
}
