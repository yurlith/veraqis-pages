// All heavy work of the page runs here, so that the page stays quick. Nothing is sent anywhere; the only request is the sample photo of the site itself.
import { crc32, askAll, oneByOne, direct, leaps, place, change } from './crc.js';
import { inflate } from './inflate.js';
import { Search, best, qubits, cells } from './grover.js';
import { read, unpack, build, mendCopies, tooMuch, LIMIT } from './zip.js';

let buf = null, stop = 0, last = null; // the archive in work, a counter that ends a running search, the last search
const pool = new Uint32Array(256); let left = 0;
const word = () => { if (!left) { crypto.getRandomValues(pool); left = 256; } return pool[--left]; }, chance = () => word() / 4294967296, below = (n) => Math.floor(chance() * n);
const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
const flip = (b, start, i) => { b[start + (i >> 3)] ^= 1 << (i & 7); };

/** The list for the page: without the raw data, with what a search would need. */
function report() {
  const r = read(buf); if (r.error) return r;
  r.members = r.members.map((m, index) => ({ ...m, index, reason: tooMuch(m), able: m.status === 'ok' && tooMuch({ ...m, status: 'bad' }) === '', ...sizes(m) })); r.size = buf.length; return r;
}
const sizes = (m) => { if (!m.csize) return {}; const n = qubits(8 * m.csize); return { candidates: 8 * m.csize, n, N: 2 ** n, steps: best(2 ** n) }; };
const at = (index) => read(buf).members[index];

/** Which candidates fit? The simulation has to ask about every one of them before it can take the first step. */
function oracle(m) {
  const t = performance.now(), marked = [], targets = [...new Set(m.crc.map((k) => k.value))]; let fails = 0;
  if (m.method === 0) { const now = crc32(unpack(buf, m)); askAll(m.csize, targets.map((x) => x ^ now), (i) => marked.push(i)); } else {
    const body = buf.slice(m.start, m.start + m.csize), out = new Uint8Array(m.usize);
    for (let i = 0; i < 8 * body.length; i++) { flip(body, 0, i); const n = inflate(body, 0, body.length, out); if (n < 0) fails++; else if (n === m.usize && targets.includes(crc32(out))) marked.push(i); flip(body, 0, i); }
  }
  return { marked: marked.sort((a, b) => a - b), targets, fails, ms: performance.now() - t };
}
/** The ordinary check of one candidate: turn the bit, unpack, compare the number. */
function check(m, targets, i) { if (i >= 8 * m.csize) return false; const c = buf.slice(m.start, m.start + m.csize); flip(c, 0, i); const d = unpack(c, { ...m, start: 0 }); return !!d && d.length === m.usize && targets.includes(crc32(d)); }

async function search(index, { quick = false } = {}, send = () => {}) {
  const mine = ++stop, m = at(index), { marked, targets, fails, ms } = oracle(m), n = qubits(8 * m.csize), N = 2 ** n, K = best(N), tries = [];
  let calc = 0, questions = 0, s; const small = n <= 7;
  const picture = () => (small ? { levels: null, probs: Float64Array.from(s.v, (x) => x * x), each: 1 } : cells(s));
  const run = async (k, frames, shown) => {
    s = new Search(n, marked); if (shown) send({ k: 0, K: k, p: s.success, ...picture() });
    for (let f = 1; f <= frames; f++) {
      const to = Math.round((f * k) / frames), t = performance.now(); while (s.k < to) s.step(); const used = performance.now() - t; calc += used;
      if (shown) send({ k: s.k, K: k, p: s.success, ...picture() });
      await pause(shown && !quick ? Math.max(0, Math.min(450, 4200 / frames) - used) : 0); if (mine !== stop) return false;
    }
    questions += k; return true;
  };
  const frames = quick ? Math.max(1, Math.ceil(K / 100)) : Math.min(K, 70); if (!(await run(K, Math.max(1, frames), true))) return { stopped: true };
  const p = s.success; let found = -1;
  for (let t = 0; t < 10 && found < 0; t++) {
    // A second try: with no fitting candidate the state never changes, so another draw is enough. With several, the number of steps is drawn anew (Boyer, Brassard, Høyer, Tapp).
    if (t) { const k = marked.length > 1 ? below(K + 1) : K; if (!marked.length) questions += k; else if (!(await run(k, 1, false))) return { stopped: true }; }
    const i = s.measure(chance()), fits = check(m, targets, i); tries.push({ i, ...place(i), inside: i < 8 * m.csize, fits }); if (fits) found = i;
  }
  last = { index, method: m.method, csize: m.csize, n, N, candidates: 8 * m.csize, K, p, tries, found, ...(found < 0 ? {} : place(found)), fitting: marked.length, fails, questions, ms: { ask: ms, steps: calc } };
  if (marked.length > 1) { const all = marked.slice(0, 50).map((i) => { const c = buf.slice(m.start, m.start + m.csize); flip(c, 0, i); return unpack(c, { ...m, start: 0 }); }); last.alike = all.every((d) => d.every((x, j) => x === all[0][j])); }
  return last;
}

const many = (f) => { const t = performance.now(); let n = 0, r; do { for (let i = 0; i < 20; i++) r = f(); n += 20; } while (performance.now() - t < 60); return { ...r, ms: (performance.now() - t) / n }; };
/** Runs f and takes the time. What is too short for the clock is run many times, and the time is divided. */
const timed = (f) => { const t = performance.now(), r = f(), ms = performance.now() - t; return ms >= 5 ? { ...r, ms } : many(f); };
async function ordinary(index) {
  const m = at(index), targets = [...new Set(m.crc.map((k) => k.value))], grover = last && last.index === index ? last : await search(index, { quick: true }); if (grover.stopped) return grover;
  let one, way = null, jump = null; if (grover.ms.ask + grover.ms.steps < 10) { const { marked, ms } = timed(() => oracle(m)); grover.ms = { ask: ms, steps: timed(() => ({ s: new Search(grover.n, marked).run(grover.K) && 0 })).ms }; }
  if (m.method === 0) {
    const data = unpack(buf, m), now = crc32(data); one = timed(() => oneByOne(data, targets, undefined, performance.now() + 3000));
    const first = (f) => many(() => { let r; for (const x of targets) { r = f(m.csize, x ^ now); if (r.found >= 0) break; } return r; }); way = first(direct); jump = first(leaps);
  } else {
    const body = buf.slice(m.start, m.start + m.csize), out = new Uint8Array(m.usize), all = 8 * body.length; one = timed(() => {
      const until = performance.now() + 3000; for (let i = 0; i < all; i++) { flip(body, 0, i); const n = inflate(body, 0, body.length, out), fits = n === m.usize && targets.includes(crc32(out)); flip(body, 0, i); if (fits) return { found: i, checks: i + 1 }; if (!(i & 63) && performance.now() > until) return { found: -1, checks: i + 1, stopped: true }; }
      return { found: -1, checks: all };
    });
  }
  return { grover, one, direct: way, leaps: jump, candidates: 8 * m.csize, method: m.method, csize: m.csize, usize: m.usize };
}

/** Second opinion on the finished archive: the browser's own unpacker, where there is one. */
async function secondOpinion(b, m) {
  if (m.method !== 8 || typeof DecompressionStream === 'undefined') return null;
  try { const s = new Blob([b.subarray(m.start, m.start + m.csize)]).stream().pipeThrough(new DecompressionStream('deflate-raw')), d = new Uint8Array(await new Response(s).arrayBuffer()); return d.length === m.usize && m.crc.every((k) => k.value === crc32(d)); } catch { return false; }
}

async function sample(kind, files) {
  const enc = new TextEncoder(), list = files.map((f) => ({ name: f.name, data: enc.encode(f.text || '') })), target = list.at(-1); let method = 0;
  if (kind === 'photo') target.data = new Uint8Array(await (await fetch(new URL('./photo.jpg', import.meta.url))).arrayBuffer());
  if (kind === 'packed') { target.packed = new Uint8Array(await new Response(new Blob([target.data]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); method = 8; }
  buf = build(list); const m = read(buf).members.at(-1); if (m.method !== method) throw new Error('sample');
  // One bit at a random place (two for the sample that cannot be repaired). In packed data a few bits do not matter: then another place is drawn.
  for (;;) { const c = buf, bits = new Set(); buf = c.slice(); while (bits.size < (kind === 'two' ? 2 : 1)) bits.add(below(8 * m.csize)); for (const i of bits) flip(buf, m.start, i); const st = read(buf).members.at(-1).status; if (st === 'bad') break; buf = c; }
}

const COMMANDS = {
  async sample({ kind, files }) { stop++; last = null; await sample(kind, files); return report(); },
  load({ bytes }) { stop++; last = null; buf = new Uint8Array(bytes); return report(); },
  /** For whole archives: turn over one random bit of the copy in memory. */
  damage({ index }) { stop++; last = null; const m = at(index), c = buf; for (let i = 0; i < 200; i++) { buf = c.slice(); flip(buf, m.start, below(8 * m.csize)); const r = report(); if (r.members?.[index]?.status === 'bad') return r; } buf = c; return report(); },
  search: ({ index, quick }, send) => search(index, { quick }, send),
  stop() { stop++; return {}; },
  ordinary: ({ index }) => ordinary(index),
  /** For stored files that are too long for the search: the direct way alone. */
  shortcut({ index }) { const m = at(index), now = crc32(unpack(buf, m)); for (const k of m.crc) { const r = direct(m.csize, now ^ k.value); if (r.found >= 0) return { index, method: 0, csize: m.csize, candidates: 8 * m.csize, found: r.found, ...place(r.found), looks: r.looks, how: 'direct', fitting: 1 }; } return { index, found: -1, how: 'direct' }; },
  /** The contents now, and with candidate i turned over; both only up to `most` bytes from `from`. */
  peek({ index, i = -1, from = 0, most = LIMIT.stored }) {
    const m = at(index), now = unpack(buf, m); let then = null;
    if (i >= 0) { const c = buf.slice(m.start, m.start + m.csize); flip(c, 0, i); then = unpack(c, { ...m, start: 0 }); }
    const part = (d) => d && d.slice(from, from + most); return { now: part(now), then: part(then), size: m.usize };
  },
  /** Writes the repaired archive and reads it again from the beginning. */
  async mend({ index, i = -1 }) {
    const m = at(index); let b; if (i >= 0) { b = buf.slice(); flip(b, m.start, i); } else b = mendCopies(buf, m);
    const again = read(b), x = again.members[index], own = await secondOpinion(b, x), old = buf; buf = b; const r = report(); buf = old;
    return { bytes: b, ok: x.status === 'ok', own, list: r };
  },
  /** The next file of the same archive: go on with the repaired copy. */
  keep({ bytes }) { stop++; last = null; buf = new Uint8Array(bytes); return report(); },
  change: ({ length, i }) => change(length, i),
};
onmessage = async ({ data: { id, cmd, ...rest } }) => {
  try { const r = await COMMANDS[cmd](rest, (frame) => postMessage({ id, frame })); postMessage({ id, done: r }); } catch (e) { postMessage({ id, failed: String(e?.message || e) }); }
};
