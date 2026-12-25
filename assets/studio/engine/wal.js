// VERAQIS Studio — join a SQLite database with its -wal file.
//
// A fallback: the engine applies the -wal itself, but builds up to November 2026
// refuse every real one. When the engine says it ignored the file, the worker
// joins the two here and asks again. This does what SQLite's own checkpoint does:
// it takes every frame up to the last completed transaction whose checksum chain
// is unbroken and puts those pages into place. The result is a new Blob made of
// slices; the two files are not changed.
// Format: https://www.sqlite.org/fileformat2.html#the_write_ahead_log

const be = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

/** SQLite's running checksum. `little` is true for the mark 0x377f0682, false for 0x377f0683. */
function sum(b, from, to, little, s) {
  let a = s[0]; let c = s[1];
  for (let i = from; i < to; i += 8) {
    const x = little ? b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24) : be(b, i);
    const y = little ? b[i + 4] | (b[i + 5] << 8) | (b[i + 6] << 16) | (b[i + 7] << 24) : be(b, i + 4);
    a = (a + x + c) | 0; c = (c + y + a) | 0;
  }
  s[0] = a; s[1] = c;
}

/**
 * @param {Blob} db @param {Blob} wal
 * status: joined (committed pages put in place), nothing (valid, but no completed transaction), empty (no content),
 * damaged (the start is not a valid WAL), mismatch (it belongs to a database with another page size).
 * broken: something after the last good transaction is damaged.
 */
export async function joinWal(db, wal) {
  const out = { status: 'empty', blob: db, frames: 0, used: 0, pages: 0, transactions: 0, broken: false };
  if (!wal.size) return out;
  const read = async (o, n) => new Uint8Array(await wal.slice(o, o + n).arrayBuffer());
  const h = await read(0, 32); const magic = h.length === 32 ? be(h, 0) : 0;
  if ((magic !== 0x377f0682 && magic !== 0x377f0683) || be(h, 4) !== 3007000) return { ...out, status: 'damaged' };
  const little = magic === 0x377f0682; const page = be(h, 8); const s = [0, 0]; sum(h, 0, 24, little, s);
  if (page < 512 || page > 65536 || (page & (page - 1)) || s[0] >>> 0 !== be(h, 24) || s[1] >>> 0 !== be(h, 28)) return { ...out, status: 'damaged' };
  const head = new Uint8Array(await db.slice(0, 100).arrayBuffer());
  if (head.length === 100 && String.fromCharCode(...head.subarray(0, 15)) === 'SQLite format 3') { const p = (head[16] << 8) | head[17]; if ((p === 1 ? 65536 : p) !== page) return { ...out, status: 'mismatch' }; }
  const size = 24 + page; const total = Math.floor((wal.size - 32) / size); let pending = new Map(); const done = new Map(); let dbPages = 0;
  const step = Math.max(1, Math.floor(4194304 / size)); let good = true;
  for (let i = 0; i < total && good; i += step) {
    const n = Math.min(step, total - i); const b = await read(32 + i * size, n * size);
    for (let k = 0; k < n; k++) {
      const o = k * size; const no = be(b, o); const commit = be(b, o + 4);
      // A different salt is the ordinary leftover of an earlier round, not damage —
      // unless frames of this round follow it.
      if (be(b, o + 8) !== be(h, 16) || be(b, o + 12) !== be(h, 20)) {
        good = false;
        for (let j = i + k + 1; j < Math.min(total, i + k + 400); j++) { const q = await read(32 + j * size, 16); if (be(q, 8) === be(h, 16) && be(q, 12) === be(h, 20)) { out.broken = true; break; } }
        break;
      }
      sum(b, o, o + 8, little, s); sum(b, o + 24, o + size, little, s);
      if (!no || s[0] >>> 0 !== be(b, o + 16) || s[1] >>> 0 !== be(b, o + 20)) { good = false; out.broken = true; break; }
      out.frames++; pending.set(no, 32 + (i + k) * size + 24);
      if (commit) { for (const [p, q] of pending) done.set(p, q); pending = new Map(); dbPages = commit; out.used = out.frames; out.transactions++; }
    }
  }
  if (total * size + 32 < wal.size && good) out.broken = true;
  if (!done.size) return { ...out, status: out.broken ? 'damaged' : 'nothing' };
  const parts = []; let at = 0; const zero = new Uint8Array(page);
  for (const p of [...done.keys()].filter((x) => x <= dbPages).sort((x, y) => x - y)) {
    const o = (p - 1) * page; if (o > at) { const e = Math.min(o, db.size); if (e > at) parts.push(db.slice(at, e)); for (let g = Math.max(at, e); g < o; g += page) parts.push(zero); }
    parts.push(wal.slice(done.get(p), done.get(p) + page)); at = o + page; out.pages++;
  }
  const end = dbPages * page; if (end > at && db.size > at) parts.push(db.slice(at, Math.min(end, db.size)));
  return { ...out, status: 'joined', blob: new Blob(parts, { type: 'application/octet-stream' }) };
}
