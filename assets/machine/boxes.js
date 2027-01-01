// Devices without a screen of their own: a small switch that learns, a modem with a slow line, a telephone modem that obeys AT commands.
const key = (f, p) => f[p] * 1099511627776 + f[p + 1] * 4294967296 + f[p + 2] * 16777216 + f[p + 3] * 65536 + f[p + 4] * 256 + f[p + 5];
/** The small switch from the shop: remembers at which socket it has seen which MAC address. send(port, frame) */
export class Dumb {
  constructor(spec, send) { this.ports = spec.p; this.hub = !!spec.hub; this.send = send; this.table = new Map(); }
  frame(i, f) { const now = Date.now(); if (!(f[6] & 1)) this.table.set(key(f, 6), [i, now]); const t = f[0] & 1 || this.hub ? null : this.table.get(key(f, 0)); if (t && now - t[1] < 300000) { if (t[0] !== i) this.send(t[0], f); return; } for (let k = 0; k < this.ports; k++) if (k !== i) this.send(k, f.slice()); }
  link(i, up) { if (!up) for (const [k, v] of this.table) if (v[0] === i) this.table.delete(k); }
  stop() { /* nothing runs by itself */ }
}
/** A modem between the line of the provider (socket 0) and the house (socket 1). Each way has a speed and a queue, as the real box has: what does not fit into the queue is thrown away. */
export class Modem {
  constructor(spec, send) { this.send = send; this.ms = spec.ms ?? 0; this.way = [spec.up, spec.down].map((kbit) => ({ kbit: kbit || 0, max: spec.buf ?? 64000, size: 0, free: 0, lost: 0 })); this.timers = new Set(); this.on = true; }
  frame(i, f) { if (!this.on) return; const w = this.way[i === 1 ? 0 : 1], now = performance.now(), out = 1 - i; if (!w.kbit && !this.ms) { this.send(out, f); return; } if (w.kbit && w.size + f.length > w.max) { w.lost++; return; } w.size += f.length; const t = w.kbit ? f.length * 8 / w.kbit : 0; w.free = Math.max(now, w.free) + t; const id = setTimeout(() => { this.timers.delete(id); w.size -= f.length; if (this.on) this.send(out, f); }, w.free - now + this.ms); this.timers.add(id); }
  link() { /* the lamps are painted by the page */ }
  stop() { for (const t of this.timers) clearTimeout(t); this.timers.clear(); }
}
/** A modem on a serial line, as in every LTE stick and every telephone. Hayes commands (V.250) and a few from 3GPP TS 27.007. write(text or bytes) goes to its computer; the far end is the provider's serial line. */
export class AtModem {
  constructor(spec, write, far) { this.write = write; this.far = far; Object.assign(this, { echo: true, line: '', busy: false, online: false, apn: '', signal: spec.signal ?? 17, pin: spec.pin || '', open: !spec.pin, want: spec.apn || 'internet', plus: 0, last: 0, radio: 1, on: true }); this.enc = new TextEncoder(); this.timers = new Set(); }
  say(t) { this.write(this.enc.encode(`\r\n${t}\r\n`)); }
  later(ms, f) { const id = setTimeout(() => { this.timers.delete(id); if (this.on) f(); }, ms); this.timers.add(id); }
  reg() { return !this.radio || !this.open ? 0 : this.signal < 2 ? 2 : 1; }
  /** Bytes from the computer. */
  bytes(b) {
    if (this.online) { const now = performance.now(); if (b.length <= 3 && b.every((x) => x === 43) && (this.plus || now - this.last > 900)) { this.plus += b.length; if (this.plus >= 3) { this.plus = 0; this.later(900, () => { this.online = false; this.say('OK'); }); } return; } this.plus = 0; this.last = now; this.far(b); return; }
    for (const x of b) { if (this.busy) { this.busy = false; this.dial = 0; this.say('NO CARRIER'); return; } if (x === 13) { if (this.echo) this.write(new Uint8Array([13])); const l = this.line.trim(); this.line = ''; if (l) this.obey(l); } else if (x === 8 || x === 127) { this.line = this.line.slice(0, -1); if (this.echo) this.write(new Uint8Array([8, 32, 8])); } else if (x >= 32) { this.line += String.fromCharCode(x); if (this.echo) this.write(new Uint8Array([x])); } }
  }
  /** Bytes from the provider. */
  back(b) { if (this.online) this.write(b); }
  drop() { if (this.online) { this.online = false; this.say('NO CARRIER'); } }
  obey(l) {
    const u = l.toUpperCase(), ok = (t) => { if (t) this.say(t); this.say('OK'); }, no = (t = 'ERROR') => this.say(t); if (!u.startsWith('AT')) { no(); return; } const c = u.slice(2), raw = l.slice(2); let m;
    if (c === '' || c === 'Z' || c === '&F' || c === 'Q0' || c === 'V1') { if (c === 'Z' || c === '&F') this.echo = true; ok(); } else if (c === 'E0' || c === 'E1') { this.echo = c === 'E1'; ok(); } else if (c === 'I') ok('VERAQIS LTE-1\r\nRevision 1.4'); else if (c === '+CGMI') ok('VERAQIS'); else if (c === '+CGMM') ok('LTE-1'); else if (c === '+CGSN') ok('001010123456781');
    else if (c === '+CPIN?') ok(`+CPIN: ${this.open ? 'READY' : 'SIM PIN'}`); else if ((m = c.match(/^\+CPIN="?(\d{4,8})"?$/))) { if (this.open) no('+CME ERROR: operation not allowed'); else if (m[1] === this.pin) { this.open = true; ok(); } else no('+CME ERROR: incorrect password'); }
    else if (c === '+CSQ') ok(`+CSQ: ${this.radio ? this.signal : 99},99`); else if (c === '+CREG?' || c === '+CEREG?') ok(`${c.slice(0, -1)}: 0,${this.reg()}`); else if (c === '+COPS?') ok(this.reg() === 1 ? '+COPS: 0,0,"Polar Mobile",7' : '+COPS: 0'); else if (c === '+CFUN?') ok(`+CFUN: ${this.radio}`); else if ((m = c.match(/^\+CFUN=([01])/))) { this.radio = +m[1]; ok(); }
    else if (c === '+CGDCONT?') ok(this.apn ? `+CGDCONT: 1,"IP","${this.apn}"` : ''); else if ((m = raw.match(/^\+CGDCONT=1,"IP(?:V4V6|V6)?","([^"]*)"/i))) { this.apn = m[1]; ok(); } else if (c === 'H' || c === 'H0') { this.online = false; ok(); }
    else if ((m = c.match(/^D(?:T|P)?([*#\d,]+);?$/))) { if (this.reg() !== 1) { no('NO CARRIER'); return; } if (m[1] !== '*99#' && m[1] !== '*99***1#') { this.busy = true; this.later(1500, () => { if (this.busy) { this.busy = false; no('NO ANSWER'); } }); return; } if (this.apn !== this.want) { this.later(600, () => no('NO CARRIER')); return; } this.busy = true; const turn = this.dial = Math.random(); this.later(900, () => { if (!this.busy || this.dial !== turn) return; this.busy = false; this.online = true; this.last = performance.now(); this.say('CONNECT 100000000'); this.up?.(); }); } else no();
  }
  stop() { this.on = false; for (const t of this.timers) clearTimeout(t); }
}
