// Tries things out on real machines: node net_try.mjs file.mjs   (file exports net and lines; a line is "node: command", "wait n", "wire a b", "out a", "in a")
import { readFileSync } from 'node:fs';
import { Net, line } from '/home/claude/wt/all/assets/machine/net.js';
import { words } from '/home/claude/wt/all/assets/machine/words.js';
import { Worker as W } from 'node:worker_threads';
const src = await import(process.argv[2]), make = globalThis.__make || (await import('./net_node.mjs')).make, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const buf = readFileSync('/home/claude/wt/all/assets/machine/net.bin'), file = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), seen = process.argv.includes('-f');
const net = new Net(src.net, { make, on: { frame: (m, w, k) => { if (!seen) return; const t = words(m, false); console.log(`      ${w.ends[k][0]} > ${w.ends[1 - k][0]}: ${t ? t[1] : m.k}`); }, text: () => {}, fault: (n, e) => console.log('FAULT', n, e) } });
await net.start(file, { rows: 24, cols: 100 });
for (const l of src.lines) { const c = line(l); if (c.k === 'wait') { await wait(c.x * 1000); continue; } if (c.k === 'wire') { net.join(c.a, c.b); continue; } if (c.k === 'out') { net.pull(c.a); continue; } if (c.k === 'in') { net.push(c.a); continue; } const t = Date.now(), r = await net.nodes[c.n].pc.run(`cd /root; ${c.x}`); console.log(`\x1b[1m${c.n}: ${c.x}\x1b[0m  [${r.code}, ${Date.now() - t} ms]\n${r.text.trimEnd()}`); }
net.stop(); process.exit(0);
