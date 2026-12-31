// node check.mjs [ngspice]  — the engine against formulas from the textbook and, if ngspice is installed, against ngspice on the same netlist.
import { Sim, freqs } from './core.js';
import { deck, parse } from './spice.js';
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const has = spawnSync('ngspice', ['-v']).status === 0, dir = mkdtempSync(join(tmpdir(), 'vq-')); let bad = 0; const rows = [];
const near = (name, got, want, tol) => { const e = Math.abs(got - want) / Math.max(Math.abs(want), 1e-12); if (!(e <= tol)) bad++; rows.push([e <= tol ? 'ok ' : 'BAD', name, `got ${got.toPrecision(7)}, formula ${want.toPrecision(7)}, off by ${(e * 100).toPrecision(2)} %`]); };
const V = (id, n, v, x = {}) => ({ k: 'V', id, n, v, ...x }), R = (id, n, v) => ({ k: 'R', id, n, v }), C = (id, n, v, x = {}) => ({ k: 'C', id, n, v, ...x }), L = (id, n, v, x = {}) => ({ k: 'L', id, n, v, ...x });
const sin = (a, f, o = 0) => ({ w: { k: 'sin', o, a, f } }), sq = (v1, v2, per, d = 0.5, e = per / 1e3) => ({ w: { k: 'pulse', v1, v2, td: 0, tr: e, tf: e, pw: per * d - e, per } });
const Dn = { is: 4.352e-9, nf: 1.906 }, NPN = { is: 1.8e-14, bf: 200, br: 4, va: 80 }, PNP = { ...NPN, s: -1 }, NM = { vt: 2, kp: 0.05, la: 0.02 };
export const SET = {
  'RC charged by a square wave': { d: [V('1', ['a', '0'], undefined, sq(0, 5, 4e-3)), R('1', ['a', 'b'], 1000), C('1', ['b', '0'], 1e-6)], tran: 8e-3, see: ['b'] },
  'RLC ringing': { d: [V('1', ['a', '0'], undefined, { w: { k: 'pulse', v1: 0, v2: 5, td: 1e-4, tr: 1e-7, tf: 1e-7, pw: 1, per: 2 } }), R('1', ['a', 'b'], 20), L('1', ['b', 'c'], 1e-3), C('1', ['c', '0'], 1e-6)], tran: 2e-3, see: ['c'] },
  'diode bridge with a smoothing capacitor': { d: [V('1', ['a', 'b'], undefined, sin(12, 50)), { k: 'D', id: '1', n: ['a', 'p'], ...Dn }, { k: 'D', id: '2', n: ['b', 'p'], ...Dn }, { k: 'D', id: '3', n: ['0', 'a'], ...Dn }, { k: 'D', id: '4', n: ['0', 'b'], ...Dn }, C('1', ['p', '0'], 470e-6), R('1', ['p', '0'], 220)], tran: 0.06, see: ['p'] },
  'Zener stabiliser': { d: [V('1', ['a', '0'], undefined, sin(2, 100, 9)), R('1', ['a', 'z'], 330), { k: 'D', id: '1', n: ['0', 'z'], is: 1e-14, nf: 1, bv: 5.1, ibv: 5e-3 }, R('2', ['z', '0'], 2200)], tran: 0.02, see: ['z'] },
  'transistor as a switch': { d: [V('1', ['v', '0'], 9), V('2', ['g', '0'], undefined, sq(0, 5, 2e-3, 0.5, 1e-5)), R('b', ['g', 'b'], 10000), R('c', ['v', 'c'], 470), { k: 'Q', id: '1', n: ['c', 'b', '0'], ...NPN }], tran: 4e-3, see: ['c', 'b'] },
  'one-transistor amplifier': { d: [V('1', ['v', '0'], 12), V('2', ['in', '0'], undefined, sin(0.02, 1000)), C('1', ['in', 'b'], 1e-5), R('1', ['v', 'b'], 47000), R('2', ['b', '0'], 10000), R('c', ['v', 'c'], 4700), R('e', ['e', '0'], 1000), C('e', ['e', '0'], 1e-4), { k: 'Q', id: '1', n: ['c', 'b', 'e'], ...NPN }], tran: 5e-3, see: ['c'], op: true },
  'complementary pair': { d: [V('1', ['p', '0'], 12), V('2', ['m', '0'], -12), V('3', ['in', '0'], undefined, sin(5, 1000)), { k: 'Q', id: '1', n: ['p', 'in', 'o'], ...NPN }, { k: 'Q', id: '2', n: ['m', 'in', 'o'], ...PNP }, R('1', ['o', '0'], 100)], tran: 2e-3, see: ['o'] },
  'MOSFET drives a coil with a flyback diode': { d: [V('1', ['v', '0'], 12), V('2', ['g', '0'], undefined, sq(0, 10, 1e-3, 0.5, 1e-6)), { k: 'M', id: '1', n: ['d', 'g', '0'], ...NM }, L('1', ['v', 'x'], 5e-3), R('1', ['x', 'd'], 24), { k: 'D', id: '1', n: ['d', 'v'], ...Dn }], tran: 3e-3, see: ['d'], tol: 0.02 },
  'CMOS inverter': { d: [V('1', ['v', '0'], 5), V('2', ['in', '0'], undefined, { w: { k: 'pwl', p: [[0, 0], [1e-3, 5], [2e-3, 0]] } }), { k: 'M', id: '1', n: ['o', 'in', '0'], vt: 1, kp: 1e-3, la: 0.02 }, { k: 'M', id: '2', n: ['o', 'in', 'v'], s: -1, vt: 1, kp: 1e-3, la: 0.02 }, R('1', ['o', '0'], 1e6)], tran: 2e-3, see: ['o'], tol: 0.02 },
  'operational amplifier, gain 11': { d: [V('1', ['p', '0'], 12), V('2', ['m', '0'], -12), V('3', ['in', '0'], undefined, sin(1.5, 1000)), { k: 'A', id: '1', n: ['in', 'f', 'o', 'p', 'm'] }, R('1', ['f', '0'], 1000), R('2', ['o', 'f'], 10000), R('3', ['o', '0'], 2000)], tran: 3e-3, see: ['o'], tol: 0.01 },
  'transformer': { d: [V('1', ['a', '0'], undefined, sin(17, 50)), R('1', ['a', 'b'], 2), L('1', ['b', '0'], 1), L('2', ['c', '0'], 0.0625, { with: [['1', 0.999]] }), R('2', ['c', '0'], 47)], tran: 0.1, see: ['c'] },
  'lamp switched on': { d: [V('1', ['a', '0'], 12), { k: 'B', id: '1', n: ['a', '0'], un: 12, pn: 5 }], tran: 0.3, see: ['i:1'], uic: true, tol: 0.01 },
  'timer 555': { d: [V('1', ['v', '0'], 9), R('1', ['v', 'd'], 1000), R('2', ['d', 't'], 10000), C('1', ['t', '0'], 1e-6), { k: 'T', id: '1', n: ['0', 't', 'o', 'v', 'c', 't', 'd', 'v'] }, R('3', ['o', '0'], 1000)], tran: 0.06, see: ['t'], uic: true, tol: 0.03 },
};
function mine(c, times) {
  const s = new Sim(c.d), out = c.see.map(() => []), get = (n) => (n.startsWith('i:') ? s.amps(n.slice(2))[0] : s.volts(n)); if (!c.uic) s.op(); let k = 0, t0 = 0, last = c.see.map(get);
  s.advance(c.tran, c.tran / 200, () => { const now = c.see.map(get); while (k < times.length && times[k] <= s.t * (1 + 1e-12)) { const u = s.t > t0 ? (times[k] - t0) / (s.t - t0) : 1; now.forEach((v, j) => out[j].push(last[j] + (v - last[j]) * u)); k++; } last = now; t0 = s.t; }); while (k < times.length) { last.forEach((v, j) => out[j].push(v)); k++; } return { out, s };
}
function theirs(c, name) {
  const f = join(dir, 'a.cir'), o = join(dir, 'o'), see = c.see.map((n) => (n.startsWith('i:') ? null : `v(${n})`)), d = c.d.slice(); let vs = see; if (c.see.some((n) => n.startsWith('i:'))) vs = ['-i(v1)'];
  const { text } = deck(d, name, [`.options reltol=1e-5 abstol=1e-12 vntol=1e-8`, '.control', `tran ${c.tran / 2000} ${c.tran} 0 ${c.tran / 4000}${c.uic ? ' uic' : ''}`, 'set wr_singlescale', `wrdata ${o} ${vs.join(' ')}`, 'quit', '.endc']);
  writeFileSync(f, text); execFileSync('ngspice', ['-b', f], { stdio: 'pipe' }); const m = readFileSync(o, 'utf8').trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number)); return m;
}
{ // formulas
  let s = new Sim([V('1', ['a', '0'], 5), R('1', ['a', 'b'], 1000), C('1', ['b', '0'], 1e-6)]); s.advance(1e-3, 2e-5); near('RC after one time constant: 5·(1 − 1/e)', s.volts('b'), 5 * (1 - Math.exp(-1)), 1e-4);
  s = new Sim([V('1', ['a', '0'], 12), R('1', ['a', 'b'], 1000), R('2', ['b', '0'], 2000)]).op(); near('voltage divider', s.volts('b'), 8, 1e-8);
  s = new Sim([V('1', ['a', '0'], 0, { ac: 1 }), R('1', ['a', 'b'], 1000), C('1', ['b', '0'], 1e-6)]).op(); near('RC low-pass at its corner: 1/√2', Math.hypot(...s.ac([1 / (2 * Math.PI * 1e-3)], (v) => v('b'))[0]), Math.SQRT1_2, 1e-6);
  s = new Sim([V('1', ['a', '0'], 0, { ac: 1 }), R('1', ['a', 'b'], 10), L('1', ['b', 'c'], 1e-3), C('1', ['c', '0'], 1e-6)]).op(); near('resonance at 1/(2π√LC): Q = √(L/C)/R', Math.hypot(...s.ac([1 / (2 * Math.PI * Math.sqrt(1e-9))], (v) => v('c'))[0]), Math.sqrt(1000) / 10, 1e-5);
  s = new Sim([C('1', ['a', '0'], 1e-6, { ic: 5 }), L('1', ['a', '0'], 1e-3), R('1', ['a', '0'], 1e9)]); let up = 0, was = 5, first = 0, last = 0; s.advance(20e-3, 2e-6, (q) => { const v = q.volts('a'); if (was < 0 && v >= 0) { if (!first) first = q.t; last = q.t; up++; } was = v; }); near('LC swing: 2π√LC', (last - first) / (up - 1), 2 * Math.PI * Math.sqrt(1e-9), 2e-4);
  const T = []; let on = false; s = new Sim(SET['timer 555'].d); s.advance(0.2, 1e-3, (q) => { const o = q.volts('o') > 4.5; if (o && !on && q.t > 0.001) T.push(q.t); on = o; }); near('timer 555: ln 2·(R1 + 2·R2)·C', (T.at(-1) - T[0]) / (T.length - 1), Math.LN2 * 21000 * 1e-6, 0.012);
  s = new Sim([V('1', ['a', '0'], 12), { k: 'B', id: '1', n: ['a', '0'], un: 12, pn: 5 }]).op(); near('lamp at its printed voltage: printed power', 12 * s.amps('1')[0], 5, 1e-3);
}
if (has) for (const [name, c] of Object.entries(SET)) {
  const m = theirs(c, name), times = Array.from({ length: 400 }, (_, i) => c.tran * (i + 1) / 401), g = mine(c, times); let worst = 0;
  c.see.forEach((n, j) => { const y = m.map((r) => r[j + 1]), hi = Math.max(...y), lo = Math.min(...y), size = Math.max(hi - lo, Math.abs(hi) * 1e-2, 1e-9); let i = 0, sum = 0; times.forEach((t, k) => { while (i < m.length - 1 && m[i + 1][0] < t) i++; const a = m[i], b = m[Math.min(i + 1, m.length - 1)], v = a[j + 1] + (b[0] > a[0] ? (b[j + 1] - a[j + 1]) * (t - a[0]) / (b[0] - a[0]) : 0); sum += (v - g.out[j][k]) ** 2; }); worst = Math.max(worst, Math.sqrt(sum / times.length) / size); });
  const tol = c.tol ?? 0.003; if (!(worst <= tol)) bad++; rows.push([worst <= tol ? 'ok ' : 'BAD', `${name}, beside ngspice`, `typical difference ${(worst * 100).toPrecision(2)} % of the swing, ${g.s.stats.steps} steps`]);
  const back = parse(deck(c.d, name).text.replace(/^B.*$/gm, '').replace(/^\* .*$/gm, '')).dev.length; if (!back) bad++;
}
rmSync(dir, { recursive: true, force: true }); for (const r of rows) console.log(r.join('  ')); console.log(bad ? `${bad} of ${rows.length} are off` : `all ${rows.length} agree`, has ? '' : '(ngspice is not installed, only the formulas were checked)'); process.exitCode = bad ? 1 : 0;
