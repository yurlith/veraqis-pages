// starts the machine in node: node boot.mjs [seconds] [text to type]
import { readFileSync, writeFileSync } from 'node:fs'; import { execSync } from 'node:child_process';
import { Machine } from '../../assets/machine/machine.js';
const V = new URL('./', import.meta.url).pathname, secs = +(process.argv[2] || 20), say = process.argv[3] || '', mb = +(process.env.MB || 32), img = readFileSync(V + 'linux-6.12/arch/riscv/boot/Image'), rd = readFileSync(V + 'initrd.cpio');
const load = 0x80000000 + (+(process.env.OFF ?? 0x400000)); const top = 0x80000000 + (mb << 20), rdAt = (top - rd.length - 0x100000) & ~0xfff, dtAt = (top - 0x10000) >>> 0, hx = (n) => '0x' + (n >>> 0).toString(16);
let dts = readFileSync(V + 'dt/vq.dts', 'utf8').replace('linux,initrd-start = <0x81800000>', `linux,initrd-start = <${hx(rdAt)}>`).replace('linux,initrd-end = <0x81800000>', `linux,initrd-end = <${hx(rdAt + rd.length)}>`).replace('0x02000000', hx(mb << 20)); if (process.env.APP) dts = dts.replace('quiet loglevel=4', process.env.APP); writeFileSync('/tmp/vq.dts', dts); execSync('dtc -q -I dts -O dtb -o /tmp/vq.dtb /tmp/vq.dts');
let text = ''; const M = Machine({ mb, out: (l, b) => { const s = Buffer.from(b).toString('latin1'); if (l === 0) { text += s; process.stdout.write(s); } else process.stdout.write('[ctl] ' + s); } });
M.put(img, load); M.put(rd, rdAt >>> 0); M.put(readFileSync('/tmp/vq.dtb'), dtAt); M.start(load | 0, dtAt);
const t0 = performance.now(); let typed = !say, slept = 0, mark = 0;
while (performance.now() - t0 < secs * 1000) { const z = M.work(20); if (z === Infinity) break; if (z > 0) { await new Promise((r) => setTimeout(r, z)); slept += z; } if (!mark && /machine: up/.test(text)) { mark = performance.now() - t0; } if (!typed && /# $/.test(text)) { typed = true; M.type(0, Buffer.from(say + '\n')); } }
console.log('\n--- up after', (mark / 1000).toFixed(2), 's; slept', (slept / 1000).toFixed(1), 's; pc', hx(M.cpu.pc));
