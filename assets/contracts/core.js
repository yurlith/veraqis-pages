// VERAQIS contract builder: pure logic, no DOM, no network. The page and the test suite import this same file.
// One description file -> plain-language passport, constructor values, launch data and the address on every EVM network.

export const FORMAT = 'veraqis.contract/1';
export const PROOF_FORMAT = 'veraqis.proof/1';
export const ZERO = '0x' + '0'.repeat(40);
// Deterministic CREATE2 factory, EIP-7997. Call data = 32-byte salt + creation code.
export const FACTORY = '0x4e59b44847b379578588920cA78FbF26c0B4956C';

const enc = new TextEncoder();
export const utf8 = s => enc.encode(s);
export const toHex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
export function fromHex(h) {
  h = h.replace(/^0x/, '');
  if (h.length % 2 || /[^0-9a-fA-F]/.test(h)) throw Error('HEX');
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
  return out;
}

/* ---------- SHA-256 (FIPS 180-4), incremental, so files of any size fit ---------- */
const K = new Uint32Array(64), H0 = new Uint32Array(8);
{ // constants: fractional parts of cube and square roots of the first primes, computed exactly with integers
  const root = (n, p) => { let lo = 0n, hi = 1n << 40n; while (hi - lo > 1n) { const m = (lo + hi) / 2n; if (m ** p <= n) lo = m; else hi = m; } return lo; };
  let c = 0;
  for (let n = 2; c < 64; n++) {
    let prime = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
    if (!prime) continue;
    K[c] = Number(root(BigInt(n) << 96n, 3n) & 0xffffffffn);
    if (c < 8) H0[c] = Number(root(BigInt(n) << 64n, 2n) & 0xffffffffn);
    c++;
  }
}
export class Sha256 {
  constructor() { this.h = Uint32Array.from(H0); this.buf = new Uint8Array(64); this.n = 0; this.len = 0; this.w = new Uint32Array(64); }
  update(d) {
    this.len += d.length;
    let i = 0;
    if (this.n) { while (this.n < 64 && i < d.length) this.buf[this.n++] = d[i++]; if (this.n < 64) return this; this.block(this.buf, 0); this.n = 0; }
    for (; i + 64 <= d.length; i += 64) this.block(d, i);
    while (i < d.length) this.buf[this.n++] = d[i++];
    return this;
  }
  block(p, o) {
    const w = this.w, h = this.h;
    for (let i = 0; i < 16; i++, o += 4) w[i] = p[o] << 24 | p[o + 1] << 16 | p[o + 2] << 8 | p[o + 3];
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      w[i] = w[i - 16] + w[i - 7] + ((a >>> 7 | a << 25) ^ (a >>> 18 | a << 14) ^ a >>> 3) + ((b >>> 17 | b << 15) ^ (b >>> 19 | b << 13) ^ b >>> 10);
    }
    let [a, b, c, d, e, f, g, k] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = k + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + K[i] + w[i] | 0;
      const t2 = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c) | 0;
      k = g; g = f; f = e; e = d + t1 | 0; d = c; c = b; b = a; a = t1 + t2 | 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += k;
  }
  hex() {
    const bits = this.len * 8, pad = new Uint8Array((this.n < 56 ? 64 : 128) - this.n), v = new DataView(pad.buffer);
    pad[0] = 0x80; v.setUint32(pad.length - 8, Math.floor(bits / 2 ** 32)); v.setUint32(pad.length - 4, bits >>> 0);
    this.update(pad);
    return Array.from(this.h, x => x.toString(16).padStart(8, '0')).join('');
  }
}
export const sha256 = data => new Sha256().update(typeof data === 'string' ? utf8(data) : data).hex();

/* ---------- Keccak-256, the hash of Ethereum addresses ---------- */
const RC = [], ROT = [], PI = [];
{
  let r = 1;
  for (let i = 0; i < 24; i++) { let lo = 0, hi = 0; for (let j = 0; j < 7; j++) { const bit = (1 << j) - 1; if (r & 1) { if (bit < 32) lo |= 1 << bit; else hi |= 1 << bit - 32; } r = r << 1 ^ (r & 0x80 ? 0x171 : 0); } RC.push([lo, hi]); }
  let x = 1, y = 0;
  for (let t = 0; t < 24; t++) { ROT.push((t + 1) * (t + 2) / 2 % 64); [x, y] = [y, (2 * x + 3 * y) % 5]; PI.push(x + 5 * y); }
}
export function keccak256(data) {
  const rate = 136, msg = new Uint8Array(Math.ceil((data.length + 1) / rate) * rate);
  msg.set(data); msg[data.length] ^= 1; msg[msg.length - 1] ^= 0x80;
  const s = new Int32Array(50), c = new Int32Array(10), v = new DataView(msg.buffer);
  for (let o = 0; o < msg.length; o += rate) {
    for (let i = 0; i < 34; i++) s[i] ^= v.getInt32(o + i * 4, true);
    for (let n = 0; n < 24; n++) {
      for (let x = 0; x < 10; x++) c[x] = s[x] ^ s[x + 10] ^ s[x + 20] ^ s[x + 30] ^ s[x + 40];
      for (let x = 0; x < 5; x++) {
        const l = c[(x + 4) % 5 * 2], h = c[(x + 4) % 5 * 2 + 1], rl = c[(x + 1) % 5 * 2], rh = c[(x + 1) % 5 * 2 + 1];
        const dl = l ^ (rl << 1 | rh >>> 31), dh = h ^ (rh << 1 | rl >>> 31);
        for (let y = 0; y < 50; y += 10) { s[y + x * 2] ^= dl; s[y + x * 2 + 1] ^= dh; }
      }
      let l = s[2], h = s[3];
      for (let t = 0; t < 24; t++) {
        const p = PI[t] * 2, r = ROT[t] % 32, tl = s[p], th = s[p + 1];
        if (ROT[t] >= 32) [l, h] = [h, l];
        s[p] = r ? l << r | h >>> 32 - r : l; s[p + 1] = r ? h << r | l >>> 32 - r : h;
        l = tl; h = th;
      }
      for (let y = 0; y < 50; y += 10) {
        const row = s.slice(y, y + 10);
        for (let x = 0; x < 10; x++) s[y + x] = row[x] ^ ~row[(x + 2) % 10] & row[(x + 4) % 10];
      }
      s[0] ^= RC[n][0]; s[1] ^= RC[n][1];
    }
  }
  return toHex(new Uint8Array(s.buffer, 0, 32));
}

/* ---------- addresses, amounts, dates ---------- */
export function checksum(addr) { // EIP-55
  const a = addr.replace(/^0x/i, '').toLowerCase(), h = keccak256(utf8(a));
  return '0x' + Array.from(a, (c, i) => parseInt(h[i], 16) > 7 ? c.toUpperCase() : c).join('');
}
export function readAddress(text) {
  const t = String(text ?? '').trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(t)) throw Error('ADDRESS');
  const good = checksum(t), plain = t.slice(2);
  if (plain !== plain.toLowerCase() && plain !== plain.toUpperCase() && t !== good) throw Error('ADDRESS_TYPO');
  if (good === ZERO) throw Error('ADDRESS_ZERO');
  return good;
}
export function readAmount(text, decimals) {   // -> canonical decimal text
  const t = String(text ?? '').trim().replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  if (!/^\d{1,30}(\.\d+)?$/.test(t)) throw Error('AMOUNT');
  let [whole, frac = ''] = t.split('.'); frac = frac.replace(/0+$/, ''); whole = whole.replace(/^0+(?=\d)/, '');
  if (frac.length > decimals) throw Error('AMOUNT_FINE');
  if (!/[1-9]/.test(whole + frac)) throw Error('AMOUNT_ZERO');
  return frac ? whole + '.' + frac : whole;
}
export const toUnits = (text, decimals) => { const [w, f = ''] = text.split('.'); return BigInt(w + f.padEnd(decimals, '0')); };
export function readDate(text, endOfDay) {     // 2027-03-01 -> 2027-03-01T23:59:59Z
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(text ?? '').trim());
  if (!m) throw Error('DATE');
  const iso = `${m[1]}-${m[2]}-${m[3]}T${endOfDay ? '23:59:59' : '00:00:00'}Z`, d = new Date(iso);
  if (isNaN(d) || d.toISOString().slice(0, 10) !== iso.slice(0, 10)) throw Error('DATE');
  return iso;
}
export const seconds = iso => Math.floor(Date.parse(iso) / 1000);

/* ---------- canonical JSON (RFC 8785 for the strings, integers, booleans and nulls used here) ---------- */
export function canonical(v) {
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'number') { if (!Number.isSafeInteger(v)) throw Error('NUMBER'); return String(v); }
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
}

/* ---------- description file ---------- */
// "a", "!a" or "a=x" against the clean field values
export const holds = (cond, v) => !cond || cond.split('&').every(c => c[0] === '!' ? !v[c.slice(1)] : c.includes('=') ? String(v[c.split('=')[0]]) === c.split('=')[1] : !!v[c]);
const TEXT_OK = s => !/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff0-\uffff]/.test(s);
const FAMOUS = new Set('BTC ETH USDT USDC DAI EURC EURT BNB SOL TON GRAM XRP ADA DOGE SHIB TRX DOT LTC AVAX LINK MATIC POL WBTC WETH STETH BUSD PYUSD USDE FDUSD TUSD'.split(' '));

export function readField(f, raw, values, now) {
  const empty = raw === null || raw === undefined || String(raw).trim() === '';
  if (empty && f.optional) return null;
  switch (f.input) {
    case 'address': return readAddress(raw);
    case 'amount': { const d = f.scaledBy ? values[f.scaledBy] : 0; const t = readAmount(raw, d); if (toUnits(t, d) >= 1n << 128n) throw Error('AMOUNT_BIG'); if (f.max && Number(t) > f.max) throw Error('RANGE'); return t; }
    case 'int': case 'choice': { const t = String(raw ?? '').trim(); if (!/^\d{1,9}$/.test(t)) throw Error('INT'); const n = Number(t); if (f.choices ? !f.choices.some(c => c.value === n) : n < f.min || n > f.max) throw Error('RANGE'); return n; }
    case 'date': {
      const iso = /T/.test(raw) ? readDate(String(raw).slice(0, 10), f.endOfDay) : readDate(raw, f.endOfDay);
      if (/T/.test(raw) && raw !== iso) throw Error('DATE');
      if (now !== null) { if (seconds(iso) <= now + 3600) throw Error('DATE_PAST'); if (seconds(iso) > now + f.maxDays * 86400) throw Error('DATE_FAR'); }
      return iso;
    }
    case 'bool': { const b = raw === true || raw === 'true' ? true : raw === false || raw === 'false' ? false : null; if (b === null) throw Error('RANGE'); return b; }
    case 'text': {
      const t = String(raw ?? '').trim().normalize('NFC');
      if (!t) throw Error('TEXT_EMPTY');
      if (utf8(t).length > f.max || (f.min && t.length < f.min) || !TEXT_OK(t) || (f.pattern && !new RegExp(f.pattern, 'u').test(t))) throw Error(f.pattern ? 'SYMBOL' : 'TEXT');
      if (f.pattern && FAMOUS.has(t)) throw Error('SYMBOL_TAKEN');
      return t;
    }
  }
  throw Error('FIELD');
}
export const userFields = t => t.fields.filter(f => f.input !== 'passport');
/** Raw form values -> { values, errors }. `now` in seconds, or null to skip the "date is in the future" check. */
export function check(t, raw, now) {
  const values = {}, errors = {};
  for (const f of userFields(t)) {
    if (f.when && !holds(f.when, values)) { values[f.id] = f.fallback ?? null; continue; }
    try { values[f.id] = readField(f, raw[f.id], values, now); } catch (e) { errors[f.id] = e.message; }
  }
  const seen = new Map();
  for (const f of userFields(t)) if (f.group === 'parties' && values[f.id]) { if (seen.has(values[f.id])) errors[f.id] = 'SAME_ADDRESS'; seen.set(values[f.id], f.id); }
  return { values, errors, ok: !Object.keys(errors).length };
}
const powersOf = (t, v) => Object.fromEntries(t.powers.filter(p => holds(p.when, v)).map(p => [p.who, p.may]));
export function readTitle(s) { const t = String(s ?? '').trim().normalize('NFC'); if (t.length > 120 || !TEXT_OK(t)) throw Error('TEXT'); return t; }
export function describe(t, values, title, nonce) {
  if (!/^[0-9a-f]{16}$/.test(nonce)) throw Error('NONCE');
  const d = { format: FORMAT, template: t.id, title: readTitle(title), nonce, parties: {}, conditions: {}, deadlines: {}, powers: powersOf(t, values), never: t.never.map(n => n.code) };
  for (const f of userFields(t)) d[f.group][f.id] = values[f.id];
  return d;
}
/** Reads a description file back. Anything unexpected is refused, so a file cannot promise what the code does not do. */
export function readDescription(text, templates) {
  let d; try { d = JSON.parse(text); } catch { throw Error('JSON'); }
  if (d?.format !== FORMAT) throw Error('FORMAT');
  const t = templates.find(x => x.id === d.template);
  if (!t) throw Error('TEMPLATE');
  const r = check(t, { ...d.parties, ...d.conditions, ...d.deadlines }, null);
  if (!r.ok) throw Error('VALUES');
  if (canonical(describe(t, r.values, d.title, d.nonce)) !== canonical(d)) throw Error('CHANGED');
  return { t, values: r.values, d };
}

/* ---------- constructor values, launch data, address ---------- */
export const passportId = d => sha256(canonical(d));
export function constructorArgs(t, values, id) {
  return t.fields.map(f => {
    const v = values[f.id];
    if (f.input === 'passport') return { name: f.id, type: f.type, value: '0x' + id };
    if (f.input === 'address') return { name: f.id, type: f.type, value: v ?? ZERO };
    if (f.input === 'amount') return { name: f.id, type: f.type, value: toUnits(v, f.scaledBy ? values[f.scaledBy] : 0).toString() };
    if (f.input === 'date') return { name: f.id, type: f.type, value: String(seconds(v)) };
    if (f.input === 'bool' || f.input === 'text') return { name: f.id, type: f.type, value: v };
    return { name: f.id, type: f.type, value: String(v ?? 0) };
  });
}
const word = n => BigInt(n).toString(16).padStart(64, '0');
export function encodeArgs(args) {            // Solidity ABI encoding for the types used in the templates
  let head = '', tail = '';
  for (const { type, value } of args) {
    if (type === 'string') { const b = utf8(value); head += word(args.length * 32 + tail.length / 2); tail += word(b.length) + toHex(b).padEnd(Math.ceil(b.length / 32) * 64, '0'); }
    else if (type === 'bytes32') head += value.slice(2);
    else if (type === 'address') head += value.slice(2).toLowerCase().padStart(64, '0');
    else if (type === 'bool') head += word(value ? 1 : 0);
    else if (/^uint/.test(type)) head += word(value);
    else throw Error('TYPE ' + type);
  }
  return head + tail;
}
export const create2 = (salt, initCode, factory = FACTORY) => checksum(keccak256(fromHex('ff' + factory.slice(2) + salt + keccak256(fromHex(initCode)))).slice(24));
/** Everything needed to launch: one description gives one address on every EVM network that has the factory. */
export function plan(t, d) {
  const { values } = readDescription(canonical(d), [t]);
  const id = passportId(d), args = constructorArgs(t, values, id), encoded = encodeArgs(args), initCode = t.bytecode.replace(/^0x/, '') + encoded;
  return {
    id, values, args, encoded, initCode, address: create2(id, initCode), callData: '0x' + id + initCode,
    remixArgs: args.map(a => a.type === 'bool' ? String(a.value) : a.type === 'string' || a.type === 'address' || a.type === 'bytes32' ? JSON.stringify(a.value) : a.value).join(', '),
    sameEverywhere: !values.token
  };
}

/* ---------- TON: the address is the hash of code and first data, so it is known before the launch as well ---------- */
const b64ToBytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const toB64Url = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_');
export function tonAddress(hash, { test = false, bounce = false } = {}) { // the form that wallets show
  const b = new Uint8Array(36); b[0] = (bounce ? 0x11 : 0x51) | (test ? 0x80 : 0); b[1] = 0; b.set(fromHex(hash), 2);
  let crc = 0; for (const x of b.subarray(0, 34)) { crc ^= x << 8; for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? crc << 1 ^ 0x1021 : crc << 1; crc &= 0xffff; }
  b[34] = crc >> 8; b[35] = crc & 255; return toB64Url(b);
}
/** For file-proof@1 without a keeper: the same description file, launched on TON. `ton` is /assets/contracts/ton.json. */
export function tonPlan(ton, id) {
  const cell = (bits, bytes, refs) => { const b = [refs.length, Math.floor(bits / 8) + Math.ceil(bits / 8), ...bytes]; for (const r of refs) b.push(r.depth >> 8, r.depth & 255); for (const r of refs) b.push(...fromHex(r.hash)); return { hash: sha256(new Uint8Array(b)), depth: refs.length ? 1 + Math.max(...refs.map(r => r.depth)) : 0 }; };
  // first data: passport (256 bits), total = 0 (64 bits), two empty lists (2 bits) and the closing bit
  const data = cell(322, [...fromHex(id), 0, 0, 0, 0, 0, 0, 0, 0, 0x20], []), hash = cell(5, [0x34], [{ hash: ton.codeHash, depth: ton.codeDepth }, data]).hash;
  const init = b64ToBytes(ton.initTemplate); init.set(fromHex(id), ton.passportAt);
  return { raw: '0:' + hash, main: tonAddress(hash), test: tonAddress(hash, { test: true }), init: toB64Url(init) };
}
export const tonLink = (address, init, fingerprint, amount) => `ton://transfer/${address}?amount=${amount}&text=${fingerprint}&init=${encodeURIComponent(init)}`;

/* ---------- words ---------- */
const MONTHS = { en: 'January February March April May June July August September October November December'.split(' '), ru: 'января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split(' ') };
const NB = '\u00a0';
export const plural = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a > 1 && a < 5 && (b < 12 || b > 14) ? few : many; };
export const sayDate = (iso, lang) => { const d = new Date(iso); return `${d.getUTCDate()}${NB}${MONTHS[lang][d.getUTCMonth()]} ${d.getUTCFullYear()}, ${iso.slice(11, 16)}${NB}UTC`; };
export const sayDays = (n, lang) => lang === 'ru' ? `${n}${NB}${plural(n, 'день', 'дня', 'дней')}` : `${n}${NB}day${n === 1 ? '' : 's'}`;
export const sayNumber = (t, lang) => { const [w, f] = String(t).split('.'); const g = w.length > 4 ? w.replace(/\B(?=(\d{3})+$)/g, lang === 'ru' ? NB : ',') : w; return f ? g + (lang === 'ru' ? ',' : '.') + f : g; };
export function sayMoney(text, values, lang) {
  const n = sayNumber(text, lang), whole = !text.includes('.'), k = Number(text.slice(-2));
  if (lang === 'ru') return values.token ? `${n}${NB}${whole ? plural(k, 'единица', 'единицы', 'единиц') : 'единицы'} токена` : `${n}${NB}${whole ? plural(k, 'монета', 'монеты', 'монет') : 'монеты'} сети`;
  return values.token ? `${n} token unit${text === '1' ? '' : 's'}` : `${n} network coin${text === '1' ? '' : 's'}`;
}
export function say(f, values, lang) {
  const v = values[f.id];
  if (v === null || v === undefined) return '';
  if (f.input === 'amount') return f.scaledBy ? sayMoney(v, values, lang) : sayNumber(v, lang);
  if (f.input === 'date') return sayDate(v, lang);
  if (f.input === 'choice') return f.choices.find(c => c.value === v).label[lang];
  if (f.input === 'bool') return v ? (lang === 'ru' ? 'да' : 'yes') : (lang === 'ru' ? 'нет' : 'no');
  if (f.unit === 'days') return sayDays(v, lang);
  return String(v);
}
export function derived(t, values) { // totals that the texts mention
  if (!values.parts || !values.partAmount) return {};
  const dec = values.tokenDecimals ?? 18, sum = toUnits(values.partAmount, dec) * BigInt(values.parts), s = sum.toString().padStart(dec + 1, '0');
  const frac = s.slice(s.length - dec).replace(/0+$/, ''), total = s.slice(0, s.length - dec) + (dec && frac ? '.' + frac : '');
  return { total, lastDate: new Date((seconds(values.firstDate) + (values.parts - 1) * values.everyDays * 86400) * 1000).toISOString().replace('.000', '') };
}
export function fill(text, t, values, lang) {
  const extra = derived(t, values);
  return text.replace(/\{(\w+)\}/g, (_, k) => {
    if (k === 'total') return sayMoney(extra.total, values, lang);
    if (k === 'lastDate') return sayDate(extra.lastDate, lang);
    if (k === 'backupFrom') return sayDate(new Date((seconds(values.opensAt) + values.backupAfterDays * 86400) * 1000).toISOString().replace('.000', ''), lang);
    const f = t.fields.find(x => x.id === k); if (!f) throw Error('PLACEHOLDER ' + k);
    return say(f, values, lang);
  });
}
/** The passport as data: [{ id, title, items: [text] }]. Built only from the description and the template. */
export function passport(t, d, sections, lang) {
  const { values } = readDescription(canonical(d), [t]);
  return sections.map(s => ({ id: s.id, title: s.title[lang], items: (t.passport[s.id] || []).filter(l => holds(l.when, values)).map(l => fill(l[lang], t, values, lang)) })).filter(s => s.items.length);
}
export const terms = (t, values, lang) => userFields(t).filter(f => !(f.when && !holds(f.when, values)) && (values[f.id] !== null || f.empty)).map(f => { const none = values[f.id] === null; return { label: (none && f.emptyLabel ? f.emptyLabel : f.label)[lang], value: none ? f.empty[lang] : say(f, values, lang), mono: f.input === 'address' && !none, extra: !!f.extra }; });
export function passportText(t, d, sections, lang) {
  const p = plan(t, d), L = lang === 'ru', out = [];
  out.push(`${L ? 'ПАСПОРТ КОНТРАКТА' : 'CONTRACT PASSPORT'} · VERAQIS`, t.name[lang] + (d.title ? ` · ${d.title}` : ''), '');
  for (const r of terms(t, p.values, lang)) out.push(`${r.label}: ${r.value}`);
  for (const s of passport(t, d, sections, lang)) { out.push('', s.title.toUpperCase()); for (const i of s.items) out.push('- ' + i); }
  out.push('', L ? 'ПРОВЕРКА' : 'CHECK', `${L ? 'Отпечаток описания (SHA-256)' : 'Description fingerprint (SHA-256)'}: ${p.id}`, `${L ? 'Адрес в сетях EVM' : 'Address on EVM networks'}: ${p.address}`, `${L ? 'Шаблон' : 'Template'}: ${t.id}, Solidity ${t.compiler.version}, OpenZeppelin Contracts ${t.compiler.openzeppelin}`, '');
  return out.join('\n').replace(/\u00a0/g, ' ');
}

/* ---------- ready tests: the visitor's own values inside ---------- */
export function testFile(t, d) {
  const p = plan(t, d), v = Object.fromEntries(p.args.map(a => [a.name, a.type === 'string' ? `unicode"${a.value.replace(/[\\"]/g, '\\$&')}"` : a.type === 'bytes32' ? a.value : String(a.value)]));
  return t.test.filter(l => holds(l.when, p.values)).map(l => l.code).join('\n').replace(/\$ARGS\$/g, p.args.map(a => v[a.name]).join(', ')).replace(/\$(\w+)\$/g, (_, k) => { if (!(k in v)) throw Error('TEST ' + k); return v[k]; }) + '\n';
}

/* ---------- universal file proof ---------- */
// Anchor kinds and the value a reader has to find there. Checking the fingerprint is offline; the anchor needs an explorer or a node.
export const ANCHORS = {
  evm: { id: /^eip155:\d{1,18}$/, ref: /^0x[0-9a-f]{64}$/ },
  ton: { id: /^tvm:-?\d{1,10}$/, ref: /^[0-9a-f]{64}$/ },
  solana: { id: /^solana:[1-9A-HJ-NP-Za-km-z]{32}$/, ref: /^[1-9A-HJ-NP-Za-km-z]{64,88}$/ },
  bitcoin: { id: /^bip122:[0-9a-f]{32}$/, ref: /^\d{1,9}$/ }
};
export const chainKind = chain => Object.keys(ANCHORS).find(k => ANCHORS[k].id.test(chain));
export function readProof(text) {
  let p; try { p = JSON.parse(text); } catch { throw Error('JSON'); }
  if (p?.format !== PROOF_FORMAT) throw Error('FORMAT');
  if (!/^[0-9a-f]{64}$/.test(p.sha256 ?? '')) throw Error('VALUES');
  if (!Array.isArray(p.anchors) || p.anchors.length > 20) throw Error('VALUES');
  for (const a of p.anchors) { const k = chainKind(String(a?.chain)); if (!k || !ANCHORS[k].ref.test(String(a.ref)) || Object.keys(a).some(x => !['chain', 'ref', 'contract', 'author'].includes(x))) throw Error('ANCHOR'); for (const x of ['contract', 'author']) if (x in a && !(typeof a[x] === 'string' && /^[\w:+/=-]{1,80}$/.test(a[x]))) throw Error('ANCHOR'); }
  if (Object.keys(p).some(k => !['format', 'sha256', 'size', 'anchors'].includes(k)) || !Number.isSafeInteger(p.size) || p.size < 0) throw Error('VALUES');
  return p;
}
export const makeProof = (sha, size, anchors = []) => readProof(canonical({ format: PROOF_FORMAT, sha256: sha, size, anchors }));
/** Offline part of the check. */
export const matches = (proof, sha, size) => proof.sha256 === sha && proof.size === size;

/* ---------- ZIP without compression, for "download everything" ---------- */
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xedb88320 : n >>> 1; return n; });
const crc32 = b => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ c >>> 8; return (c ^ -1) >>> 0; };
export function zip(files) {                  // { path: text }
  const parts = [], dir = []; let at = 0;
  const head = (sig, extra) => { const b = new Uint8Array(extra), v = new DataView(b.buffer); v.setUint32(0, sig, true); return [b, v]; };
  for (const [name, text] of Object.entries(files)) {
    const n = utf8(name), body = utf8(text), crc = crc32(body);
    const [l, lv] = head(0x04034b50, 30); [20, 0x800, 0, 0, 0x21].forEach((x, i) => lv.setUint16(4 + i * 2, x, true)); lv.setUint32(14, crc, true); lv.setUint32(18, body.length, true); lv.setUint32(22, body.length, true); lv.setUint16(26, n.length, true);
    const [c, cv] = head(0x02014b50, 46); [20, 20, 0x800, 0, 0, 0x21].forEach((x, i) => cv.setUint16(4 + i * 2, x, true)); cv.setUint32(16, crc, true); cv.setUint32(20, body.length, true); cv.setUint32(24, body.length, true); cv.setUint16(28, n.length, true); cv.setUint32(42, at, true);
    parts.push(l, n, body); dir.push(c, n); at += 30 + n.length + body.length;
  }
  const size = dir.reduce((s, x) => s + x.length, 0), [e, ev] = head(0x06054b50, 22), count = dir.length / 2;
  ev.setUint16(8, count, true); ev.setUint16(10, count, true); ev.setUint32(12, size, true); ev.setUint32(16, at, true);
  const out = new Uint8Array(at + size + 22); let o = 0; for (const x of [...parts, ...dir, e]) { out.set(x, o); o += x.length; }
  return out;
}
/** Files of the kit. `verifyInput` is the published compiler input of the template. */
export function kit(t, d, sections, lang, verifyInput) {
  const p = plan(t, d), files = {
    'description.json': canonical(d), 'passport.txt': passportText(t, d, sections, lang), [`src/${t.contract}.sol`]: t.source, [`test/${t.contract}.t.sol`]: testFile(t, d),
    'foundry.toml': `[profile.default]\nsrc = "src"\ntest = "test"\nlibs = ["node_modules"]\nsolc = "${t.compiler.version}"\nevm_version = "${t.evmVersion}"\noptimizer = true\noptimizer_runs = ${t.compiler.settings.optimizer.runs}\nremappings = ["@openzeppelin/contracts@${t.compiler.openzeppelin}/=node_modules/@openzeppelin/contracts/"]\n`,
    'package.json': JSON.stringify({ private: true, scripts: { test: 'forge test -vv' }, devDependencies: { '@foundry-rs/forge': '1.7.1', '@openzeppelin/contracts': t.compiler.openzeppelin } }, null, 2) + '\n',
    'launch.txt': [`Factory: ${FACTORY}`, `Contract address: ${p.address}`, `Constructor values: ${p.remixArgs}`, '', 'Call data for the factory (salt + creation code + constructor values):', p.callData, ''].join('\n')
  };
  if (verifyInput) files['verify-input.json'] = verifyInput;
  files['SHA256SUMS'] = Object.keys(files).sort().map(k => `${sha256(files[k])}  ${k}\n`).join('');
  return files;
}
