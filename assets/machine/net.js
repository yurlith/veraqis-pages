// A whole network in the page: computers with a real Linux, boxes, cables. And the judge of a lesson: it looks at the state of the machines and at what really went through the cables.
import { Computer, mac } from './plant.js';
import { Dumb, Modem, AtModem } from './boxes.js';
import { read } from './words.js';
const LINUX = new Set(['pc', 'server', 'switch', 'router', 'isp']), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** spec: { n: { name: { k: kind, p: ports or their names, s: script } }, w: ['anna.0 sw.1', ...] }. on: { text(node, t), frame(message, wire, from), wire(), lamp(node, port), fault(node, why), modem(node) } */
export class Net {
  constructor(spec, { on = {}, make } = {}) {
    this.spec = spec; this.on = on; this.nodes = {}; this.wires = []; this.up = false;
    for (const [n, d] of Object.entries(spec.n)) { const ports = Array.isArray(d.p) ? d.p : d.k === 'dumb' ? Array.from({ length: d.p || 5 }, (_, i) => String(i + 1)) : d.k === 'modem' ? ['line', 'lan'] : d.k === 'switch' ? Array.from({ length: d.p || 4 }, (_, i) => `p${i + 1}`) : d.p === 0 ? [] : ['eth0']; this.nodes[n] = { ...d, name: n, ports, linux: LINUX.has(d.k) }; }
    for (const [n, x] of Object.entries(this.nodes)) { if (x.linux) { x.pc = new Computer(n, x.ports.map((_, i) => (x.mac && !i ? x.mac.split(':').map((v) => parseInt(v, 16)) : mac())), { text: (t) => this.on.text?.(n, t), frame: (i, f) => this.carry(n, i, f), serial: (l, b) => { if (l === 2) x.at ? x.at.bytes(b) : this.dialled(n, b); }, fault: (e) => this.on.fault?.(n, e) }, make); if (x.at) { const far = x.at.to; x.at = new AtModem(x.at, (b) => x.pc.serial(2, b), (b) => this.nodes[far]?.pc.serial(2, b)); x.far = far; } } else x.box = new (x.k === 'modem' ? Modem : Dumb)({ ...x, p: ports_(x) }, (i, f) => this.carry(n, i, f)); }
  }
  dialled(n, b) { for (const x of Object.values(this.nodes)) if (x.far === n) x.at.back(b.slice()); }
  port(t) { const [n, p] = t.split('.'), x = this.nodes[n]; let i = x.ports.indexOf(p); if (i < 0) i = Number(p); if (!x || !(i >= 0 && i < x.ports.length)) throw new Error(`no socket ${t}`); return [n, i]; }
  /** The cable in a socket. A cable whose end has been pulled out (w.loose: which end) does not fill its socket any more; any: find it all the same. */
  at(n, i, any) { const hit = (w, loose) => w.ends.some(([m, j], e) => m === n && j === i && loose === (w.out && w.loose === e)); return this.wires.find((w) => hit(w, false)) || (any ? this.wires.find((w) => hit(w, true)) : undefined); }
  lit(n, i) { const w = this.at(n, i); return !!(w && !w.out); }
  /** The state of the cables has changed: tell the cards at both ends. */
  set(w) { for (const [n, i] of w.ends) this.link(n, i); this.on.wire?.(); }
  link(n, i) { const x = this.nodes[n], up = this.lit(n, i); if (x.pc) { if (this.up) x.pc.link(i, up); } else x.box.link(i, up); }
  join(a, b) { const A = this.port(a), B = this.port(b); if (this.at(...A) || this.at(...B)) return null; const w = { ends: [A, B], out: false, n: 0 }; this.wires.push(w); this.set(w); return w; }
  cut(t) { const w = typeof t === 'string' ? this.at(...this.port(t), true) : t; if (!w) return; this.wires.splice(this.wires.indexOf(w), 1); for (const [n, i] of w.ends) this.link(n, i); this.on.wire?.(); }
  /** Pulls an end of a cable out (on: false, k: which end) or puts it back. */
  plug(w, on, k = 1) { if (w.out === !on) return true; if (on && this.at(...w.ends[w.loose])) return false; w.out = !on; w.loose = on ? undefined : k; this.set(w); return true; }
  /** Puts the loose end into another socket. If the other end is at the same device, that one moves instead: nobody wants a cable from a switch into itself. The same if a computer is moved from one switch to another by the end at the computer. */
  move(w, t) { const p = this.port(t), k = w.loose; if (k === undefined || this.at(...p)) return false; const old = w.ends.map((e) => e); const box = (n) => ['switch', 'dumb'].includes(this.nodes[n].k); if (w.ends[1 - k][0] === p[0] || (box(w.ends[1 - k][0]) && box(p[0]) && !box(w.ends[k][0]))) { if (this.at(...w.ends[k])) return false; w.ends = k ? [p, w.ends[1]] : [w.ends[0], p]; } else w.ends = k ? [w.ends[0], p] : [p, w.ends[1]]; w.out = false; w.loose = undefined; for (const [n, i] of old) this.link(n, i); this.set(w); return true; }
  end(t) { const [n, i] = this.port(t), w = this.at(n, i, true); return [w, w ? w.ends.findIndex(([m, j]) => m === n && j === i) : -1]; }
  pull(t) { const [w, k] = this.end(t); if (w) this.plug(w, false, k); }
  push(t) { const [w] = this.end(t); if (w) this.plug(w, true); }
  linked(a, b) { const [n, i] = a.includes('.') ? this.port(a) : [a, -1], [m, j] = b.includes('.') ? this.port(b) : [b, -1]; return this.wires.some((w) => !w.out && [[0, 1], [1, 0]].some(([x, y]) => w.ends[x][0] === n && (i < 0 || w.ends[x][1] === i) && w.ends[y][0] === m && (j < 0 || w.ends[y][1] === j))); }
  /** One frame from a socket into the cable. A cable takes 2000 frames a second, so that a storm stays a storm and the page stays alive. */
  carry(n, i, f) { const w = this.at(n, i); if (!w || w.out) return; const now = performance.now(); if (!(now - w.t0 < 100)) { w.rate = w.c ? Math.round(w.c * 1000 / (now - w.t0)) : 0; w.t0 = now; w.c = 0; } if (++w.c > 200) { w.lost = (w.lost || 0) + 1; return; } const k = w.ends[0][0] === n && w.ends[0][1] === i ? 0 : 1, [m, j] = w.ends[1 - k]; w.n++; this.on.frame?.(read(f), w, k); const x = this.nodes[m]; if (x.pc) x.pc.frame(j, f); else x.box.frame(j, f); }
  async start(file, { rows = 16, cols = 80, done = () => {} } = {}) {
    await Promise.all(Object.entries(this.nodes).filter(([, x]) => x.pc).map(async ([n, x]) => { const names = x.ports, own = (i) => names[i] !== `eth${i}`; await x.pc.start(file, { up: names.map((_, i) => this.lit(n, i)), size: [rows, cols], v6: !!x.v6, script: [...names.map((p, i) => (own(i) ? `ip link set eth${i} down; ip link set eth${i} name ${p}; ip link set ${p} up` : '')), x.k === 'switch' && !x.bare ? `ip link add br0 type bridge; for p in ${names.join(' ')}; do ip link set $p master br0; done; ip link set br0 up` : '', x.k === 'router' && !x.bare ? 'echo 1 > /proc/sys/net/ipv4/ip_forward' : '', x.s || ''].filter(Boolean).join('\n') }); done(n); }));
    for (const w of this.spec.w || []) { const [a, b] = w.replace('!', '').split(' '), A = this.port(a), B = this.port(b); this.wires.push({ ends: [A, B], out: w.startsWith('!'), loose: w.startsWith('!') ? 1 : undefined, n: 0 }); } this.up = true; for (const w of this.wires) for (const [n, i] of w.ends) this.link(n, i); this.on.wire?.();
    const late = Object.entries(this.nodes).filter(([, x]) => x.pc && x.z); if (late.length) { await sleep(150); await Promise.all(late.map(([, x]) => x.pc.run(x.z))); }
  }
  stop() { this.up = false; for (const x of Object.values(this.nodes)) { x.pc?.stop(); x.box?.stop(); if (x.at?.stop) x.at.stop(); } }
}
const ports_ = (x) => x.ports.length;
// ------------------------------------------------------------------ the judge
const clean = (s) => String(s).trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.,;]+$/, ''), strip = (s) => s.replace(/\x1b(\[[\d;?]*[A-Za-z]|[()].|[78=>])/g, '').replace(/\r/g, '');
/** One goal as text: "sh anna: command" (must succeed), "saw call anna>sw 3 b=1.2.3.4", "said anna: pattern", "wire anna.0 sw", "nowire anna", "answer". */
export function goal(t) {
  let m; if (t === 'answer') return { k: 'answer' }; if ((m = t.match(/^(sh|said) (\w+): ([\s\S]+)$/))) return { k: m[1], n: m[2], x: m[1] === 'said' ? new RegExp(m[3], 'm') : m[3] }; if ((m = t.match(/^(no)?wire (\S+)(?: (\S+))?$/))) return { k: m[1] ? 'nowire' : 'wire', a: m[2], b: m[3] };
  if ((m = t.match(/^saw (\S+) (\S+)>(\S+)((?: \S+)*)$/))) { const o = { k: 'saw', kind: new Set(m[1].split('|')), from: m[2], to: m[3], need: 1, w: [] }; for (const p of m[4].trim().split(' ').filter(Boolean)) { if (/^\d+$/.test(p)) o.need = +p; else { const e = p.match(/^(\w+)([=!])(.+)$/); o.w.push([e[1], e[2] === '=', e[3]]); } } return o; } throw new Error(`goal: ${t}`);
}
export class Lesson {
  /** steps: [{ goals: [text, ...], sol: [line, ...], ask }]. tell() is called whenever the picture of the goals may have changed. */
  constructor(net, steps, tell = () => {}) { this.net = net; this.steps = steps; this.tell = tell; this.k = -1; this.now = []; this.said = {}; this.all = {}; this.goals = []; this.busy = false; for (const n of Object.keys(net.nodes)) { this.said[n] = ''; this.all[n] = ''; } }
  enter(k) { this.k = k; for (const n in this.said) this.said[n] = ''; this.goals = this.steps[k].goals.map(goal); this.now = this.goals.map(() => false); this.seen = this.goals.map(() => 0); this.answered = false; return this.look(); }
  heard(n, t) { this.said[n] = (this.said[n] + strip(t)).slice(-9000); this.goals.forEach((g, i) => { if (g.k === 'said' && g.n === n && !this.now[i] && g.x.test(this.said[n])) { this.now[i] = true; this.tell(); } }); }
  frame(m, w, k) { const a = w.ends[k][0], b = w.ends[1 - k][0]; this.goals.forEach((g, i) => { if (g.k !== 'saw' || this.now[i] || !g.kind.has(m.k) || (g.from !== '*' && g.from !== a) || (g.to !== '*' && g.to !== b) || !g.w.every(([f, eq, v]) => (String(m[f] ?? '') === v) === eq)) return; if (++this.seen[i] >= g.need) this.now[i] = true; this.tell(); }); }
  /** Looks at everything that is a state and not an event. */
  async look() { if (this.busy || !this.net.up) { this.later = true; return this.won(); } this.busy = true; const at = this.k; try { do { this.later = false; for (let i = 0; i < this.goals.length && at === this.k; i++) { const g = this.goals[i]; let v = this.now[i]; if (g.k === 'sh') { const r = await this.net.nodes[g.n].pc.run(g.x); if (r.code < 0) return false; v = r.code === 0; } else if (g.k === 'wire') v = this.net.linked(g.a, g.b); else if (g.k === 'nowire') v = g.b ? !this.net.linked(g.a, g.b) : !this.net.lit(...this.net.port(g.a.includes('.') ? g.a : `${g.a}.0`)); else if (g.k === 'answer') v = this.answered; if (at === this.k && v !== this.now[i]) { this.now[i] = v; this.tell(); } } } while (this.later && at === this.k); } finally { this.busy = false; } return this.won(); }
  won() { return this.now.length > 0 && this.now.every(Boolean); }
  /** The right answer of a question: a fixed text, what a command says at this moment ("sh anna: …"), or the computers on which a command succeeds ("who …"). */
  async truth(a) { if (a.startsWith('sh ')) { const g = a.match(/^sh (\w+): ([\s\S]+)$/); return (await this.net.nodes[g[1]].pc.run(g[2])).text.trim(); } if (a.startsWith('who ')) { const o = []; for (const [n, x] of Object.entries(this.net.nodes)) if (x.pc && (await x.pc.run(a.slice(4))).code === 0) o.push(n); return o.join('|'); } return a; }
  async answer(v) { const a = await this.truth(this.steps[this.k].ask.a), ok = a.split('|').some((x) => { const n = x.match(/^(-?[\d.]+)±([\d.]+)$/); return n ? Math.abs(parseFloat(String(v).replace(',', '.')) - n[1]) <= +n[2] && String(v).trim() !== '' : clean(x) === clean(v); }); if (ok) { this.answered = true; await this.look(); } return ok; }
  /** Does the steps before this one by itself, so that one can begin anywhere. */
  async jump(k) { for (let i = 0; i < k; i++) for (const l of this.steps[i].sol || []) { const s = line(l); if (s.k === 'wire') this.net.join(s.a, s.b) || this.net.push(s.a); else if (s.k === 'cut') this.net.cut(s.a); else if (s.k === 'out') this.net.pull(s.a); else if (s.k === 'in') this.net.push(s.a); else if (s.k === 'quiet' || (s.k === 'type' && !s.once)) await this.net.nodes[s.n].pc.run(`cd /root; ${s.x}`); } }
}
/** One line of a solution: "anna: ip link" is typed; "~anna: ping ..." is typed but leaves nothing behind; "anna&: tcpdump" runs on; "anna!C" presses Ctrl+C; "=anna: ..." is done unseen; "wire a b", "cut a", "out a", "in a", "wait 2". */
export function line(l) { let m; if ((m = l.match(/^wire (\S+) (\S+)$/))) return { k: 'wire', a: m[1], b: m[2] }; if ((m = l.match(/^(cut|out|in) (\S+)$/))) return { k: m[1], a: m[2] }; if ((m = l.match(/^wait ([\d.]+)$/))) return { k: 'wait', x: +m[1] }; if ((m = l.match(/^(\w+)!(.)$/))) return { k: 'press', n: m[1], x: m[2] }; if ((m = l.match(/^=(\w+): ([\s\S]+)$/))) return { k: 'quiet', n: m[1], x: m[2] }; if ((m = l.match(/^(~?)(\w+)(&?): ([\s\S]+)$/))) return { k: 'type', once: !!m[1] || !!m[3], n: m[2], on: !!m[3], x: m[4] }; throw new Error(`solution: ${l}`); }
