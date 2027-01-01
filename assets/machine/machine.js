// The computer round the processor: memory, four serial lines (the screen, the helper of the lesson, a modem, one spare), an interrupt controller (PLIC), eight network cards (virtio-net) and the firmware the kernel asks for time, text and switching off.
// Addresses as on QEMU's "virt" board, so the same kernel runs there too. Written from the PLIC, 16550 and virtio 1.2 documents.
import { Cpu } from './cpu.js';
export const RAM = 0x80000000, UART = [0x10000000, 0x10009000, 0x1000a000, 0x1000b000], NETS = 8;
/** out(line, text bytes), frame(card, Uint8Array) are called when the machine says something on a serial line or sends a frame. */
export function Machine({ mb = 32, macs = [], out = () => {}, frame = () => {}, clock = () => performance.now() }) {
  const ram = new ArrayBuffer(mb << 20), m8 = new Uint8Array(ram), m16 = new Uint16Array(ram), m32 = new Uint32Array(ram); let t0 = clock(), ticks0 = 0; const now = () => ticks0 + Math.floor((clock() - t0) * 1e4);
  // ---------------------------------------------------------------- interrupt controller: 32 sources, one listener
  const plic = { prio: new Uint32Array(32), enable: 0, limit: 0, level: 0, busy: 0 }; let hot = false;
  const best = () => { let k = 0, p = plic.limit; const w = plic.level & plic.enable & ~plic.busy; if (w) for (let i = 1; i < 32; i++) if (w >>> i & 1 && plic.prio[i] > p) { p = plic.prio[i]; k = i; } return k; }, ask = () => { hot = best() > 0; }, line = (irq, on) => { const l = on ? plic.level | 1 << irq : plic.level & ~(1 << irq); if (l !== plic.level) { plic.level = l; ask(); } };
  const plicRead = (a) => { if (a < 0x80) return plic.prio[a >> 2]; if (a === 0x1000) return plic.level; if (a === 0x2000) return plic.enable; if (a === 0x200000) return plic.limit; if (a === 0x200004) { const k = best(); if (k) { plic.busy |= 1 << k; ask(); } return k; } return 0; };
  const plicWrite = (a, v) => { if (a < 0x80) plic.prio[a >> 2] = v; else if (a === 0x2000) plic.enable = v; else if (a === 0x200000) plic.limit = v; else if (a === 0x200004) plic.busy &= ~(1 << v); ask(); };
  // ---------------------------------------------------------------- serial lines
  const uart = UART.map((_, i) => ({ i, irq: 10 + i, in: [], buf: [], ier: 0, lcr: 0, mcr: 0, scr: 0, dl: 1, thre: false }));
  const uartIrq = (u) => line(u.irq, (u.ier & 1 && u.in.length > 0) || (u.ier & 2 && u.thre)), uartOut = (u) => { if (u.buf.length) { out(u.i, Uint8Array.from(u.buf)); u.buf = []; } };
  const uartRead = (u, a) => { switch (a) { case 0: if (u.lcr & 128) return u.dl & 255; { const v = u.in.length ? u.in.shift() : 0; uartIrq(u); return v; } case 1: return u.lcr & 128 ? u.dl >> 8 : u.ier; case 2: if (u.ier & 1 && u.in.length) return 0xc4; if (u.ier & 2 && u.thre) { u.thre = false; uartIrq(u); return 0xc2; } return 0xc1; case 3: return u.lcr; case 4: return u.mcr; case 5: return 0x60 | (u.in.length ? 1 : 0); case 6: return 0xb0; default: return u.scr; } };
  const uartWrite = (u, a, v) => { switch (a) { case 0: if (u.lcr & 128) u.dl = (u.dl & 0xff00) | v; else { u.buf.push(v); u.thre = true; uartIrq(u); if (u.buf.length > 4000) uartOut(u); } break; case 1: if (u.lcr & 128) u.dl = (u.dl & 255) | v << 8; else { if (v & 2 && !(u.ier & 2)) u.thre = true; u.ier = v & 15; uartIrq(u); } break; case 3: u.lcr = v; break; case 4: u.mcr = v; break; case 7: u.scr = v; break; default: } };
  // ---------------------------------------------------------------- network cards
  const FEAT = [1 << 5 | 1 << 16 | 1 << 3, 1];      // MAC, STATUS, MTU; VERSION_1
  const nets = Array.from({ length: NETS }, (_, i) => ({ i, irq: i + 1, mac: macs[i] || [2, 0, 0, 0, 0, i + 1], up: true, here: false, status: 0, fsel: 0, dsel: 0, drv: [0, 0], q: 0, isr: 0, gen: 0, wait: [], qs: [0, 1].map(() => ({ num: 0, ready: 0, desc: 0, avail: 0, used: 0, last: 0 })) }));
  const at = (p) => p - RAM, ok = (p, n) => p >= RAM && at(p) + n <= ram.byteLength;
  const give = (n, q, id, len) => { const Q = n.qs[q], u = at(Q.used), k = m16[(u + 2) >> 1]; m32[(u + 4 + (k % Q.num) * 8) >> 2] = id; m32[(u + 8 + (k % Q.num) * 8) >> 2] = len; m16[(u + 2) >> 1] = k + 1; cpu.touched(u, 8 + Q.num * 8); if (!(m16[at(Q.avail) >> 1] & 1)) { n.isr |= 1; line(n.irq, true); } };
  const chain = (Q, id) => { const l = []; for (let k = id, g = 0; g < 40; g++) { const d = at(Q.desc) + k * 16, p = m32[d >> 2], len = m32[(d + 8) >> 2], f = m16[(d + 12) >> 1]; if (!ok(p, len)) break; l.push([at(p), len, f & 2]); if (!(f & 1)) break; k = m16[(d + 14) >> 1]; } return l; };
  const next = (Q) => { if (!Q.ready || !Q.num) return -1; const a = at(Q.avail); if (m16[(a + 2) >> 1] === (Q.last & 65535)) return -1; const id = m16[(a + 4 + (Q.last % Q.num) * 2) >> 1]; Q.last = (Q.last + 1) & 65535; return id; };
  const send = (n) => { const Q = n.qs[1]; for (let id; (id = next(Q)) >= 0;) { const L = chain(Q, id); let len = 0; for (const [, k] of L) len += k; const f = new Uint8Array(Math.max(0, len - 12)); let pos = -12; for (const [p, k] of L) { const cut = Math.max(0, -pos); if (k > cut) f.set(m8.subarray(p + cut, p + k), pos + cut); pos += k; } give(n, 1, id, 0); if (n.up && f.length) frame(n.i, f); } };
  const fill = (n) => { const Q = n.qs[0]; while (n.wait.length) { const id = next(Q); if (id < 0) { if (n.wait.length > 200) n.wait.splice(0, n.wait.length - 200); return; } const f = n.wait.shift(), b = new Uint8Array(12 + f.length); b[10] = 1; b.set(f, 12); let pos = 0; for (const [p, k, w] of chain(Q, id)) { if (!w || pos >= b.length) break; const s = b.subarray(pos, pos + k); m8.set(s, p); cpu.touched(p, s.length); pos += s.length; } give(n, 0, id, pos); } };
  const reset = (n) => { n.status = 0; n.isr = 0; n.drv = [0, 0]; n.wait = []; for (const Q of n.qs) Object.assign(Q, { num: 0, ready: 0, desc: 0, avail: 0, used: 0, last: 0 }); line(n.irq, false); };
  const config = (n, a) => (a < 6 ? n.mac[a] : a === 6 ? (n.up ? 1 : 0) : a === 7 ? 0 : a === 10 ? 1500 & 255 : a === 11 ? 1500 >> 8 : 0);
  const netRead = (n, a, size) => { if (a >= 0x100) { let v = 0; for (let k = 0; k < size; k++) v |= config(n, a - 0x100 + k) << (8 * k); return v; } const Q = n.qs[n.q]; switch (a) { case 0: return 0x74726976; case 4: return 2; case 8: return n.here ? 1 : 0; case 12: return 0x56515251; case 0x10: return FEAT[n.fsel] || 0; case 0x34: return Q ? 256 : 0; case 0x44: return Q ? Q.ready : 0; case 0x60: return n.isr; case 0x70: return n.status; case 0xfc: return n.gen; default: return 0; } };
  const netWrite = (n, a, v) => { const Q = n.qs[n.q]; switch (a) { case 0x14: n.fsel = v; break; case 0x20: n.drv[n.dsel & 1] = v; break; case 0x24: n.dsel = v; break; case 0x30: n.q = v; break; case 0x38: if (Q) Q.num = v; break; case 0x44: if (Q) Q.ready = v & 1; break; case 0x50: if (v === 1) send(n); else fill(n); break; case 0x64: n.isr &= ~v; if (!n.isr) line(n.irq, false); break; case 0x70: if (!v) reset(n); else n.status = v; break; case 0x80: if (Q) Q.desc = v >>> 0; break; case 0x90: if (Q) Q.avail = v >>> 0; break; case 0xa0: if (Q) Q.used = v >>> 0; break; default: } };
  // ---------------------------------------------------------------- the bus and the firmware
  const dev = {
    now, pending: () => hot,
    read(p, size) { if (p >= 0x10000000 && p < 0x10000008) return uartRead(uart[0], p & 7); if (p >= 0x10009000 && p < 0x1000c000) return (p & 0xfff) < 8 ? uartRead(uart[(p >>> 12) - 0x10008], p & 7) : 0; if (p >= 0x10001000 && p < 0x10001000 + NETS * 0x1000) return netRead(nets[(p >>> 12) - 0x10001], p & 0xfff, size); if (p >= 0x0c000000 && p < 0x10000000) return plicRead(p - 0x0c000000) | 0; return p >= 0x10001000 && p < 0x10009000 ? 0 : null; },
    write(p, v, size) { if (p >= 0x10000000 && p < 0x10000008) uartWrite(uart[0], p & 7, v & 255); else if (p >= 0x10009000 && p < 0x1000c000) { if ((p & 0xfff) < 8) uartWrite(uart[(p >>> 12) - 0x10008], p & 7, v & 255); } else if (p >= 0x10001000 && p < 0x10001000 + NETS * 0x1000) netWrite(nets[(p >>> 12) - 0x10001], p & 0xfff, v); else if (p >= 0x0c000000 && p < 0x10000000) plicWrite(p - 0x0c000000, v >>> 0); else return p >= 0x10001000 && p < 0x10009000; void size; return true; },
    sbi(x, c) {
      const ext = x[17], fn = x[16], a0 = x[10], a1 = x[11]; let err = 0, val = 0;
      if (ext === 0x10) { val = [0x02000000, 0x5651, 1, [0x10, 0x54494d45, 0x53525354, 0x4442434e].includes(a0) ? 1 : 0, 0, 0, 0][fn] ?? 0; } else if (ext === 0x54494d45) { c.timer = (a1 >>> 0) * 4294967296 + (a0 >>> 0); } else if (ext === 0x53525354) { dev.off?.(a0); return 'off'; }
      else if (ext === 0x4442434e) { if (fn === 0) { const p = at(a1 === undefined ? 0 : a1 >>> 0); for (let k = 0; k < a0; k++) uart[0].buf.push(m8[p + k]); val = a0; } else if (fn === 2) uart[0].buf.push(a0 & 255); else err = -2; } else if (ext === 1) uart[0].buf.push(a0 & 255); else err = -2;
      x[10] = err; x[11] = val; return '';
    },
  };
  const cpu = Cpu(ram, dev), M = {
    cpu, ram: m8, nets, plic, now, uart,
    put(bytes, p) { m8.set(bytes, at(p)); },
    start(pc, dtb) { cpu.x.fill(0); cpu.x[11] = dtb | 0; cpu.pc = pc; },
    /** Lets the machine work for at most ms milliseconds. Returns how long it may sleep: 0 if it still has something to do. */
    work(ms) { const end = clock() + ms; let idle = false; do { idle = cpu.run(4000); if (idle && !cpu.c.off && cpu.waiting() & cpu.c.sie) idle = false; } while (!idle && clock() < end); for (const u of uart) uartOut(u); return !idle ? 0 : cpu.c.off ? Infinity : Math.max(0.05, Math.min(1000, (cpu.c.timer - now()) / 1e4)); },
    type(l, bytes) { const u = uart[l]; for (const b of bytes) u.in.push(b); uartIrq(u); },
    receive(i, f) { const n = nets[i]; if (!n.up || !(n.status & 4)) return; n.wait.push(f); fill(n); },
    link(i, up) { const n = nets[i]; if (n.up === up) return; n.up = up; n.gen++; if (n.status & 4) { n.isr |= 2; line(n.irq, true); } },
    /** Puts a network card into the computer. The kernel looks for it when the lesson tells it to. */
    card(i, mac, up) { Object.assign(nets[i], { mac, up, here: true }); },
    save() { const s = { cpu: cpu.state(), ticks: now(), plic: { ...plic, prio: [...plic.prio] }, uart: uart.map(({ ier, lcr, mcr, scr, dl, thre }) => ({ ier, lcr, mcr, scr, dl, thre })), nets: nets.map(({ status, drv, isr, qs, q, fsel, dsel }) => ({ status, drv, isr, qs, q, fsel, dsel })) }; return JSON.parse(JSON.stringify(s)); },
    load(s) { cpu.restore(s.cpu); t0 = clock(); ticks0 = s.ticks; Object.assign(plic, s.plic, { prio: Uint32Array.from(s.plic.prio) }); s.uart.forEach((u, i) => Object.assign(uart[i], u, { in: [], buf: [] })); s.nets.forEach((n, i) => Object.assign(nets[i], JSON.parse(JSON.stringify(n)), { wait: [] })); ask(); },
  }; return M;
}
