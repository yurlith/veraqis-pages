// A 32-bit RISC-V processor (RV32IMA, supervisor and user mode, Sv32 pages) written in plain JavaScript: no WebAssembly, no generated code.
// It runs an unchanged Linux kernel. The firmware below the kernel (SBI: timer, console, power) is a few lines at the end of this file.
// Written from the RISC-V Instruction Set Manual (volumes I and II) and the SBI specification 2.0.
const M = 1024;      // instructions in a page, entries in a table of addresses
/* codes of the decoded instructions */
const O = Object.fromEntries('NONE ILL LUI AUIPC JAL JALR BEQ BNE BLT BGE BLTU BGEU LB LH LW LBU LHU SB SH SW ADDI SLTI SLTIU XORI ORI ANDI SLLI SRLI SRAI ADD SUB SLL SLT SLTU XOR SRL SRA OR AND MUL MULH MULHSU MULHU DIV DIVU REM REMU FENCE FENCEI SYS CSR LR SC AMO NOP MV LI'.split(' ').map((k, i) => [k, i]));
export function Cpu(ram, dev) {
  // ram: ArrayBuffer (its size a multiple of 4096), seen by the machine from 0x80000000 on.
  // dev: { read(addr, size), write(addr, value, size), pending() → true if a device asks for attention, now() → ticks of the clock (10 MHz), sbi(ext, fn, a) }
  const m8 = new Uint8Array(ram), s8 = new Int8Array(ram), m16 = new Uint16Array(ram), s16 = new Int16Array(ram), m32 = new Int32Array(ram), SIZE = ram.byteLength, PAGES = SIZE >>> 12;
  const x = new Int32Array(64);      // 0 … 31 the registers, 32 takes whatever is written to register 0
  // tables of translated addresses, for the kernel (first half) and for programs (second half): number of the page, and what to add to get the place in ram
  const tr = new Int32Array(2 * M).fill(-1), pr = new Int32Array(2 * M), tw = new Int32Array(2 * M).fill(-1), pw = new Int32Array(2 * M), tx = new Int32Array(2 * M).fill(-1), px = new Int32Array(2 * M);
  const code = new Array(PAGES).fill(null); let spare = [], codes = 0;      // decoded pages
  let pc = 0, user = false, MO = 0, resv = -1, steps = 0;
  const c = { sstatus: 0, sie: 0, stvec: 0, sscratch: 0, sepc: 0, scause: 0, stval: 0, satp: 0, scounteren: 0, senvcfg: 0, timer: Infinity, off: false };
  let cause = 0, tval = 0;      // of the trap that is just being raised
  const flush = () => { tr.fill(-1); tw.fill(-1); tx.fill(-1); };
  /** Virtual to physical. kind: 0 read, 1 write, 2 fetch. Returns the physical address as a number ≥ 0, or −1 with cause and tval set. */
  function walk(va, kind) {
    va >>>= 0; if (!(c.satp & 0x80000000)) return va; let a = (c.satp & 0x3fffff) * 4096;
    for (let level = 1; level >= 0; level--) {
      const at = a + ((level ? va >>> 22 : (va >>> 12) & 1023) * 4) - 0x80000000; if (at < 0 || at >= SIZE) break; const e = m32[at >> 2]; if (!(e & 1) || (e & 6) === 4) break;
      if (e & 10) {      // a leaf: readable or executable
        if (user ? !(e & 16) : (e & 16) && kind === 2) break; if (kind === 0 ? !(e & 2) : kind === 1 ? !(e & 4) : !(e & 8)) break; if (level && (e >>> 10) & 1023) break;
        const want = kind === 1 ? 0xc0 : 0x40; if ((e & want) !== want) m32[at >> 2] = e | want; const p = ((e >>> 10) & 0x3fffff) * 4096; return level ? p + (va & 0x3fffff) : p + (va & 4095);
      }
      a = ((e >>> 10) & 0x3fffff) * 4096;
    }
    cause = kind === 0 ? 13 : kind === 1 ? 15 : 12; tval = va | 0; return -1;
  }
  const drop = (p) => { const q = code[p]; if (q) { code[p] = null; codes--; spare.push(q); tx.fill(-1); gen++; } }; let gen = 0;
  /** A device has written to these bytes of ram. */
  const touched = (at, n) => { for (let p = at >>> 12, e = (at + n - 1) >>> 12; p <= e; p++) if (code[p]) drop(p); };
  // ---------------------------------------------------------------- the slow ways to memory
  let bad = false;
  function load(va, size) {      // size: 1, 2, 4 bytes; the value comes without a sign
    if (va & (size - 1)) { let v = 0; for (let i = 0; i < size; i++) { const b = load((va + i) | 0, 1); if (bad) return 0; v |= b << (8 * i); } return v; }
    const p = walk(va, 0); if (p < 0) { bad = true; return 0; } const at = p - 0x80000000;
    if (at >= 0 && at < SIZE) { const v = va >>> 12, i = (v & 1023) | MO; tr[i] = v; pr[i] = (at & ~4095) - (v << 12); return size === 4 ? m32[at >> 2] : size === 2 ? m16[at >> 1] : m8[at]; }
    const v = dev.read(p, size); if (v === null) { cause = 5; tval = va; bad = true; return 0; } return v | 0;
  }
  function store(va, value, size) {
    if (va & (size - 1)) { for (let i = 0; i < size; i++) { store((va + i) | 0, (value >>> (8 * i)) & 255, 1); if (bad) return; } return; }
    const p = walk(va, 1); if (p < 0) { bad = true; return; } const at = p - 0x80000000;
    if (at >= 0 && at < SIZE) { const q = at >>> 12; if (code[q]) drop(q); const v = va >>> 12, i = (v & 1023) | MO; tw[i] = v; pw[i] = (at & ~4095) - (v << 12); if (size === 4) m32[at >> 2] = value; else if (size === 2) m16[at >> 1] = value; else m8[at] = value; return; }
    if (!dev.write(p, value, size)) { cause = 7; tval = va; bad = true; }
  }
  // ---------------------------------------------------------------- decoding: a page of code becomes three tables
  function page(q) {
    let d = code[q]; if (d) return d; if (codes > 3000) { for (let i = 0; i < PAGES; i++) if (code[i]) { spare.push(code[i]); code[i] = null; } codes = 0; spare.length = Math.min(spare.length, 600); tx.fill(-1); }
    d = spare.pop(); if (d) d.o.fill(0); else d = { o: new Uint8Array(M), a: new Int32Array(M), i: new Int32Array(M) }; code[q] = d; codes++; tw.fill(-1); return d;      // from now on writes to this page go the slow way and are noticed
  }
  function decode(d, k, w) {
    const op = w & 127, f3 = (w >>> 12) & 7, f7 = w >>> 25, rd = (w >>> 7) & 31, r1 = (w >>> 15) & 31, r2 = (w >>> 20) & 31, iI = w >> 20; let o = O.ILL, i = 0;
    switch (op) {
      case 0x37: o = rd ? O.LI : O.NOP; i = w & ~4095; break; case 0x17: o = O.AUIPC; i = w & ~4095; break;
      case 0x6f: o = O.JAL; i = ((w >> 31) << 20) | (w & 0xff000) | ((w >>> 9) & 0x800) | ((w >>> 20) & 0x7fe); break; case 0x67: if (!f3) { o = O.JALR; i = iI; } break;
      case 0x63: o = [O.BEQ, O.BNE, O.ILL, O.ILL, O.BLT, O.BGE, O.BLTU, O.BGEU][f3]; i = ((w >> 31) << 12) | ((w << 4) & 0x800) | ((w >>> 20) & 0x7e0) | ((w >>> 7) & 0x1e); break;
      case 0x03: o = [O.LB, O.LH, O.LW, O.ILL, O.LBU, O.LHU, O.ILL, O.ILL][f3]; i = iI; break; case 0x23: o = [O.SB, O.SH, O.SW, O.ILL, O.ILL, O.ILL, O.ILL, O.ILL][f3]; i = ((w >> 25) << 5) | rd; break;
      case 0x13: i = iI; switch (f3) { case 0: o = !rd ? O.NOP : !r1 ? O.LI : !i ? O.MV : O.ADDI; break; case 1: o = f7 ? O.ILL : O.SLLI; i &= 31; break; case 2: o = O.SLTI; break; case 3: o = O.SLTIU; break; case 4: o = O.XORI; break; case 5: o = f7 === 0 ? O.SRLI : f7 === 32 ? O.SRAI : O.ILL; i &= 31; break; case 6: o = O.ORI; break; default: o = O.ANDI; } break;
      case 0x33: o = f7 === 0 ? [O.ADD, O.SLL, O.SLT, O.SLTU, O.XOR, O.SRL, O.OR, O.AND][f3] : f7 === 32 ? (f3 === 0 ? O.SUB : f3 === 5 ? O.SRA : O.ILL) : f7 === 1 ? [O.MUL, O.MULH, O.MULHSU, O.MULHU, O.DIV, O.DIVU, O.REM, O.REMU][f3] : O.ILL; break;
      case 0x0f: o = f3 === 1 ? O.FENCEI : O.FENCE; break; case 0x2f: if (f3 === 2) { const f = f7 >>> 2; o = f === 2 ? O.LR : f === 3 ? O.SC : [0, 1, 4, 8, 12, 16, 20, 24, 28].includes(f) ? O.AMO : O.ILL; i = f; } break;
      case 0x73: o = f3 ? O.CSR : O.SYS; i = w; break; default:
    }
    if (o === O.ILL) i = w; const wd = rd || 32; d.a[k] = wd | (r1 << 8) | (r2 << 16); d.i[k] = i; d.o[k] = o; return o;
  }
  // ---------------------------------------------------------------- traps, control registers
  const SIE = 2, SPIE = 32, SPP = 256;
  function trap(at, why, value) { c.sepc = at | 0; c.scause = why | 0; c.stval = value | 0; c.sstatus = (c.sstatus & ~(SPIE | SPP)) | (c.sstatus & SIE ? SPIE : 0) | (user ? 0 : SPP); c.sstatus &= ~SIE; user = false; MO = 0; pc = (c.stvec & ~3) + (why < 0 && c.stvec & 1 ? 4 * (why & 31) : 0) | 0; }
  const waiting = () => (dev.now() >= c.timer ? 32 : 0) | (dev.pending() ? 512 : 0);
  /** Takes an interrupt if one is waiting and allowed. */
  function interrupt() { if (!user && !(c.sstatus & SIE)) return false; const w = waiting() & c.sie; if (!w) return false; trap(pc, (w & 512 ? 9 : 5) | 0x80000000, 0); return true; }
  const KEEP = 0x000c0122 | 0;      // bits of sstatus that exist here: SIE SPIE SPP SUM MXR
  function csrRead(n) {
    switch (n) {
      case 0x100: return c.sstatus; case 0x104: return c.sie; case 0x105: return c.stvec; case 0x106: return c.scounteren; case 0x10a: return c.senvcfg; case 0x140: return c.sscratch; case 0x141: return c.sepc; case 0x142: return c.scause; case 0x143: return c.stval; case 0x144: return waiting(); case 0x180: return c.satp;
      case 0xc00: case 0xc02: return steps | 0; case 0xc80: case 0xc82: return Math.floor(steps / 4294967296) | 0; case 0xc01: return dev.now() % 4294967296 | 0; case 0xc81: return Math.floor(dev.now() / 4294967296) | 0; default: return null;
    }
  }
  function csrWrite(n, v) {
    switch (n) {
      case 0x100: c.sstatus = v & KEEP; return true; case 0x104: c.sie = v & 0x222; return true; case 0x105: c.stvec = v; return true; case 0x106: c.scounteren = v; return true; case 0x10a: c.senvcfg = v; return true; case 0x140: c.sscratch = v; return true; case 0x141: c.sepc = v & ~3; return true; case 0x142: c.scause = v; return true; case 0x143: c.stval = v; return true; case 0x144: return true;
      case 0x180: c.satp = v & 0x803fffff; flush(); return true; default: return false;
    }
  }
  const hi = (a, b) => { const A = a >>> 16, B = b >>> 16, C = a & 65535, D = b & 65535, t = (A * D) + ((C * D) / 65536 >>> 0), w = (C * B) + (t % 65536); return (A * B + Math.floor(t / 65536) + Math.floor(w / 65536)) | 0; };      // upper half of an unsigned product
  // ---------------------------------------------------------------- the engine. Runs until about `turns` jumps have been taken; returns true if the machine has gone to sleep (wfi)
  function run(turns) {
    if (c.off) return true; interrupt();
    page: for (;;) {
      if (--turns < 0) return false;
      const v = pc >>> 12, e = (v & 1023) | MO; if (tx[e] !== v) { const p = walk(pc, 2); if (p < 0) { trap(pc, cause, tval); continue; } if (p < 0x80000000 || p - 0x80000000 >= SIZE) { trap(pc, 1, pc); continue; } tx[e] = v; px[e] = (p - 0x80000000) >>> 12; }
      const q = px[e], d = code[q] || page(q), o = d.o, a = d.a, im = d.i, base = pc & ~4095, wbase = q << 10; let i = (pc & 4095) >> 2, g = gen;
      for (;;) {
        const y = a[i];
        switch (o[i]) {
          case 0: decode(d, i, m32[wbase + i]); continue;
          case 1: pc = base + (i << 2); trap(pc, 2, im[i]); continue page;
          case 2: case 56: x[y & 63] = im[i]; break;
          case 3: x[y & 63] = base + (i << 2) + im[i]; break;
          case 4: { const t = base + (i << 2); x[y & 63] = t + 4; const n = t + im[i] | 0; steps += 6; if ((n & ~4095) === base && --turns > 0) { i = (n & 4095) >> 2; continue; } pc = n; continue page; }
          case 5: { const n = (x[(y >> 8) & 63] + im[i]) & ~1; x[y & 63] = base + (i << 2) + 4; steps += 6; if (n & 2) { pc = base + (i << 2); trap(pc, 0, n); continue page; } pc = n | 0; continue page; }
          case 6: if (x[(y >> 8) & 63] === x[y >> 16]) { const n = base + (i << 2) + im[i] | 0; steps += 6; if ((n & ~4095) === base && --turns > 0) { i = (n & 4095) >> 2; continue; } pc = n; continue page; } break;
          case 7: if (x[(y >> 8) & 63] !== x[y >> 16]) { const n = base + (i << 2) + im[i] | 0; steps += 6; if ((n & ~4095) === base && --turns > 0) { i = (n & 4095) >> 2; continue; } pc = n; continue page; } break;
          case 8: if (x[(y >> 8) & 63] < x[y >> 16]) { const n = base + (i << 2) + im[i] | 0; steps += 6; if ((n & ~4095) === base && --turns > 0) { i = (n & 4095) >> 2; continue; } pc = n; continue page; } break;
          case 9: if (x[(y >> 8) & 63] >= x[y >> 16]) { const n = base + (i << 2) + im[i] | 0; steps += 6; if ((n & ~4095) === base && --turns > 0) { i = (n & 4095) >> 2; continue; } pc = n; continue page; } break;
          case 10: if (x[(y >> 8) & 63] >>> 0 < x[y >> 16] >>> 0) { const n = base + (i << 2) + im[i] | 0; steps += 6; if ((n & ~4095) === base && --turns > 0) { i = (n & 4095) >> 2; continue; } pc = n; continue page; } break;
          case 11: if (x[(y >> 8) & 63] >>> 0 >= x[y >> 16] >>> 0) { const n = base + (i << 2) + im[i] | 0; steps += 6; if ((n & ~4095) === base && --turns > 0) { i = (n & 4095) >> 2; continue; } pc = n; continue page; } break;
          case 12: { const t = x[(y >> 8) & 63] + im[i] | 0, n = t >>> 12, k = (n & 1023) | MO; if (tr[k] === n) x[y & 63] = s8[pr[k] + t | 0]; else { const r = load(t, 1); if (bad) { bad = false; pc = base + (i << 2); trap(pc, cause, tval); continue page; } x[y & 63] = r << 24 >> 24; } break; }
          case 13: { const t = x[(y >> 8) & 63] + im[i] | 0, n = t >>> 12, k = (n & 1023) | MO; if (tr[k] === n && !(t & 1)) x[y & 63] = s16[(pr[k] + t) >> 1]; else { const r = load(t, 2); if (bad) { bad = false; pc = base + (i << 2); trap(pc, cause, tval); continue page; } x[y & 63] = r << 16 >> 16; } break; }
          case 14: { const t = x[(y >> 8) & 63] + im[i] | 0, n = t >>> 12, k = (n & 1023) | MO; if (tr[k] === n && !(t & 3)) x[y & 63] = m32[(pr[k] + t) >> 2]; else { const r = load(t, 4); if (bad) { bad = false; pc = base + (i << 2); trap(pc, cause, tval); continue page; } x[y & 63] = r; } break; }
          case 15: { const t = x[(y >> 8) & 63] + im[i] | 0, n = t >>> 12, k = (n & 1023) | MO; if (tr[k] === n) x[y & 63] = m8[pr[k] + t | 0]; else { const r = load(t, 1); if (bad) { bad = false; pc = base + (i << 2); trap(pc, cause, tval); continue page; } x[y & 63] = r & 255; } break; }
          case 16: { const t = x[(y >> 8) & 63] + im[i] | 0, n = t >>> 12, k = (n & 1023) | MO; if (tr[k] === n && !(t & 1)) x[y & 63] = m16[(pr[k] + t) >> 1]; else { const r = load(t, 2); if (bad) { bad = false; pc = base + (i << 2); trap(pc, cause, tval); continue page; } x[y & 63] = r & 65535; } break; }
          case 17: { const t = x[(y >> 8) & 63] + im[i] | 0, n = t >>> 12, k = (n & 1023) | MO; if (tw[k] === n) m8[pw[k] + t | 0] = x[y >> 16]; else { store(t, x[y >> 16] & 255, 1); if (bad) { bad = false; pc = base + (i << 2); trap(pc, cause, tval); continue page; } if (g !== gen) { pc = base + (i << 2) + 4; continue page; } } break; }
          case 18: { const t = x[(y >> 8) & 63] + im[i] | 0, n = t >>> 12, k = (n & 1023) | MO; if (tw[k] === n && !(t & 1)) m16[(pw[k] + t) >> 1] = x[y >> 16]; else { store(t, x[y >> 16] & 65535, 2); if (bad) { bad = false; pc = base + (i << 2); trap(pc, cause, tval); continue page; } if (g !== gen) { pc = base + (i << 2) + 4; continue page; } } break; }
          case 19: { const t = x[(y >> 8) & 63] + im[i] | 0, n = t >>> 12, k = (n & 1023) | MO; if (tw[k] === n && !(t & 3)) m32[(pw[k] + t) >> 2] = x[y >> 16]; else { store(t, x[y >> 16], 4); if (bad) { bad = false; pc = base + (i << 2); trap(pc, cause, tval); continue page; } if (g !== gen) { pc = base + (i << 2) + 4; continue page; } } break; }
          case 20: x[y & 63] = x[(y >> 8) & 63] + im[i]; break;
          case 21: x[y & 63] = x[(y >> 8) & 63] < im[i] ? 1 : 0; break; case 22: x[y & 63] = x[(y >> 8) & 63] >>> 0 < im[i] >>> 0 ? 1 : 0; break;
          case 23: x[y & 63] = x[(y >> 8) & 63] ^ im[i]; break; case 24: x[y & 63] = x[(y >> 8) & 63] | im[i]; break; case 25: x[y & 63] = x[(y >> 8) & 63] & im[i]; break;
          case 26: x[y & 63] = x[(y >> 8) & 63] << im[i]; break; case 27: x[y & 63] = x[(y >> 8) & 63] >>> im[i]; break; case 28: x[y & 63] = x[(y >> 8) & 63] >> im[i]; break;
          case 29: x[y & 63] = x[(y >> 8) & 63] + x[y >> 16]; break; case 30: x[y & 63] = x[(y >> 8) & 63] - x[y >> 16]; break; case 31: x[y & 63] = x[(y >> 8) & 63] << x[y >> 16]; break;
          case 32: x[y & 63] = x[(y >> 8) & 63] < x[y >> 16] ? 1 : 0; break; case 33: x[y & 63] = x[(y >> 8) & 63] >>> 0 < x[y >> 16] >>> 0 ? 1 : 0; break; case 34: x[y & 63] = x[(y >> 8) & 63] ^ x[y >> 16]; break;
          case 35: x[y & 63] = x[(y >> 8) & 63] >>> x[y >> 16]; break; case 36: x[y & 63] = x[(y >> 8) & 63] >> x[y >> 16]; break; case 37: x[y & 63] = x[(y >> 8) & 63] | x[y >> 16]; break; case 38: x[y & 63] = x[(y >> 8) & 63] & x[y >> 16]; break;
          case 39: x[y & 63] = Math.imul(x[(y >> 8) & 63], x[y >> 16]); break;
          case 40: { const A = x[(y >> 8) & 63], B = x[y >> 16]; x[y & 63] = hi(A, B) - (A < 0 ? B : 0) - (B < 0 ? A : 0); break; } case 41: { const A = x[(y >> 8) & 63], B = x[y >> 16]; x[y & 63] = hi(A, B) - (A < 0 ? B : 0); break; } case 42: x[y & 63] = hi(x[(y >> 8) & 63], x[y >> 16]); break;
          case 43: { const A = x[(y >> 8) & 63], B = x[y >> 16]; x[y & 63] = B === 0 ? -1 : (A / B) | 0; break; } case 44: { const A = x[(y >> 8) & 63] >>> 0, B = x[y >> 16] >>> 0; x[y & 63] = B === 0 ? -1 : (A / B) >>> 0; break; }
          case 45: { const A = x[(y >> 8) & 63], B = x[y >> 16]; x[y & 63] = B === 0 ? A : B === -1 ? 0 : A % B; break; } case 46: { const A = x[(y >> 8) & 63] >>> 0, B = x[y >> 16] >>> 0; x[y & 63] = B === 0 ? A : A % B; break; }
          case 47: case 48: case 54: break;
          case 49: {      // ecall, ebreak, sret, wfi, sfence.vma
            const w = im[i]; pc = base + (i << 2); if (w === 0x73) { if (user) { trap(pc, 8, 0); continue page; } if (c.off = dev.sbi(x, c) === 'off') return true; pc = pc + 4 | 0; continue page; } if (w === 0x100073) { trap(pc, 3, pc); continue page; } if (user) { trap(pc, 2, w); continue page; }
            if (w === 0x10200073) { user = !(c.sstatus & SPP); MO = user ? M : 0; c.sstatus = (c.sstatus & ~(SIE | SPP)) | (c.sstatus & SPIE ? SIE : 0) | SPIE; pc = c.sepc; resv = -1; interrupt(); continue page; }
            if (w === 0x10500073) { pc = pc + 4 | 0; if (waiting() & c.sie) { interrupt(); continue page; } return true; } if (w >>> 25 === 9) { flush(); pc = pc + 4 | 0; continue page; } trap(pc, 2, w); continue page;
          }
          case 50: {
            const w = im[i], n = w >>> 20, f = (w >>> 12) & 7, r = (w >>> 15) & 31, u = f & 4 ? r : x[r]; pc = base + (i << 2); if (user && n < 0xc00) { trap(pc, 2, w); continue page; } const old = csrRead(n); if (old === null) { trap(pc, 2, w); continue page; }
            if ((f & 3) === 1 || r) { if (!csrWrite(n, (f & 3) === 1 ? u : (f & 3) === 2 ? old | u : old & ~u)) { trap(pc, 2, w); continue page; } } x[y & 63] = old; if (n === 0x180 || ((n === 0x100 || n === 0x104) && (pc = pc + 4 | 0, interrupt() || (pc = pc - 4 | 0, false)))) { if (n === 0x180) pc = pc + 4 | 0; continue page; } break;
          }
          case 51: { const t = x[(y >> 8) & 63], n = t >>> 12, k = (n & 1023) | MO, r = tr[k] === n && !(t & 3) ? m32[(pr[k] + t) >> 2] : load(t, 4); if (bad) { bad = false; pc = base + (i << 2); trap(pc, cause, tval); continue page; } x[y & 63] = r; resv = t; break; }
          case 52: { const t = x[(y >> 8) & 63]; if (resv === t) { resv = -1; const n = t >>> 12, k = (n & 1023) | MO; if (tw[k] === n) m32[(pw[k] + t) >> 2] = x[y >> 16]; else store(t, x[y >> 16], 4); if (bad) { bad = false; pc = base + (i << 2); trap(pc, cause, tval); continue page; } x[y & 63] = 0; if (g !== gen) { pc = base + (i << 2) + 4; continue page; } } else x[y & 63] = 1; break; }
          case 53: {
            const t = x[(y >> 8) & 63], B = x[y >> 16], n = t >>> 12, k = (n & 1023) | MO; let at = pw[k] + t | 0, r = B; if (tw[k] !== n || t & 3) { const p = walk(t, 1); at = p - 0x80000000; if (p < 0 || at < 0 || at >= SIZE || t & 3) { pc = base + (i << 2); trap(pc, p < 0 ? cause : 7, t); continue page; } if (code[at >>> 12]) drop(at >>> 12); tw[k] = n; pw[k] = (at & ~4095) - (n << 12); } const A = m32[at >> 2];
            switch (im[i]) { case 0: r = A + B; break; case 4: r = A ^ B; break; case 8: r = A | B; break; case 12: r = A & B; break; case 16: r = A < B ? A : B; break; case 20: r = A > B ? A : B; break; case 24: r = A >>> 0 < B >>> 0 ? A : B; break; case 28: r = A >>> 0 > B >>> 0 ? A : B; break; default: } m32[at >> 2] = r; x[y & 63] = A; if (g !== gen) { pc = base + (i << 2) + 4; continue page; } break;
          }
          case 55: x[y & 63] = x[(y >> 8) & 63]; break; default: throw new Error(`no such code ${o[i]}`);
        }
        if (++i === M) { pc = base + 4096 | 0; continue page; }
      }
    }
  }
  return { x, c, run, flush, touched, m8, m32, walk, get pc() { return pc; }, set pc(v) { pc = v | 0; }, get user() { return user; }, get steps() { return steps; }, waiting,
    state: () => ({ x: [...x.slice(0, 32)], c: { ...c, timer: c.timer === Infinity ? -1 : c.timer }, pc, user, steps }), restore(s) { x.fill(0); x.set(s.x); Object.assign(c, s.c, { timer: s.c.timer < 0 ? Infinity : s.c.timer }); pc = s.pc; user = s.user; MO = user ? M : 0; steps = s.steps; resv = -1; flush(); for (let i = 0; i < PAGES; i++) code[i] = null; codes = 0; gen++; } };
}
