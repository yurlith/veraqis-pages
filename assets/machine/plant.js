// Computers and the cables between them. Everything happens inside this page: no frame ever leaves it.
import { read } from './words.js';
const enc = new TextEncoder(), dec = new TextDecoder(), b64 = (s) => btoa(String.fromCharCode(...enc.encode(s))), hex = (b, sep = '') => [...b].map((x) => x.toString(16).padStart(2, '0')).join(sep);
export const mac = () => [0x52, 0x54, 0, ...crypto.getRandomValues(new Uint8Array(3))], macText = (m) => hex(m, ':');
export class Computer {
  /** on: { text(string), frame(card, bytes), fault(why) } */
  constructor(name, macs, on = {}, make = () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })) { this.name = name; this.macs = macs; this.on = on; this.jobs = new Map(); this.no = 0; this.ctl = ''; this.back = new TextDecoder(); this.w = make(); this.w.onmessage = ({ data: d }) => this.hear(d); this.w.onerror = (e) => this.on.fault?.(e.message || 'worker'); this.woken = new Promise((ok, no) => { this.ok = ok; this.no_ = no; }); }
  hear(d) {
    if (d.k === 'frame') this.on.frame?.(d.card, d.f); else if (d.k === 'up') this.ok(); else if (d.k === 'fault') { this.no_(new Error(d.why)); this.on.fault?.(d.why); } else if (d.line === 0) this.on.text?.(this.back.decode(d.bytes, { stream: true })); else if (d.line > 1) this.on.serial?.(d.line, d.bytes);
    else { this.ctl += dec.decode(d.bytes); for (let i; (i = this.ctl.indexOf('\n')) >= 0;) { const m = this.ctl.slice(0, i).match(/@(\d+) (\d+) ?(\S*)/); this.ctl = this.ctl.slice(i + 1); if (m && this.jobs.has(+m[1])) { const go = this.jobs.get(+m[1]); this.jobs.delete(+m[1]); go({ code: +m[2], text: dec.decode(Uint8Array.from(atob(m[3]), (c) => c.charCodeAt(0))) }); } } }
  }
  /** Runs a command beside the screen, as the teacher looking over your shoulder. */
  run(cmd) { const id = ++this.no; return new Promise((ok) => { this.jobs.set(id, ok); this.w.postMessage({ k: 'type', line: 1, bytes: enc.encode(`${id} ${b64(cmd)}\n`) }); }); }
  async start(file, { up = [], size = [24, 80], script = '', v6 = false } = {}) {
    this.w.postMessage({ k: 'boot', file, cards: this.macs.map((m, i) => ({ mac: m, up: !!up[i] })) }); await this.woken; const seed = hex(crypto.getRandomValues(new Uint8Array(64)));
    const r = await this.run([`date -s @${Math.floor(Date.now() / 1000)} > /dev/null`, `vqseed ${seed}`, `hostname ${this.name}; echo ${this.name} > /etc/hostname; printf '127.0.0.1\\tlocalhost ${this.name}\\n' > /etc/hosts`, v6 ? '' : 'echo 1 > /proc/sys/net/ipv6/conf/all/disable_ipv6; echo 1 > /proc/sys/net/ipv6/conf/default/disable_ipv6', ...this.macs.map((_, i) => `echo ${(0x10001000 + i * 0x1000).toString(16)}.virtio_mmio > /sys/bus/platform/drivers/virtio-mmio/bind; ip link set eth${i} up`), script, `echo 'rows ${size[0]} cols ${size[1]}' > /run/size; touch /run/ready; echo > /run/go`].filter(Boolean).join('\n')); return r;
  }
  type(text) { this.w.postMessage({ k: 'type', line: 0, bytes: enc.encode(text) }); }
  size(rows, cols) { return this.run(`echo 'rows ${rows} cols ${cols}' > /run/size; stty -F /dev/ttyS0 rows ${rows} cols ${cols}`); }
  serial(line, bytes) { this.w.postMessage({ k: 'type', line, bytes }); }
  frame(card, f) { this.w.postMessage({ k: 'frame', card, f }, [f.buffer]); }
  link(card, up) { this.w.postMessage({ k: 'link', card, up }); }
  stop() { this.w.terminate(); for (const go of this.jobs.values()) go({ code: -1, text: '' }); this.jobs.clear(); }
}
/** A cable from one card to another: what goes in at one end comes out at the other, but only while both plugs are in. */
export class Cable {
  constructor(a, b, seen = () => {}) { this.ends = [a, b]; this.in = false; this.seen = seen; }
  plug(on) { if (this.in === on) return; this.in = on; for (const [c, i] of this.ends) c.link(i, on); }
  carry(c, i, f) { const k = this.ends.findIndex(([x, j]) => x === c && j === i); if (k < 0 || !this.in) return; this.seen(read(f), k); const [d, j] = this.ends[1 - k]; d.frame(j, f); }
}
