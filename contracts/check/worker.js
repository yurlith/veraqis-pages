// The checking itself, away from the page so that nothing freezes. The compiler lives in a second worker; the page passes its answers on.
import { build } from '/assets/contracts/check/compile.js';
import { Program } from '/assets/contracts/check/flow.js';
import { look } from '/assets/contracts/check/rules.js';
import { Lab } from '/assets/contracts/check/fuzz.js';
import { canExport, foundry, hardhat } from '/assets/contracts/check/export.js';
import { Story } from '/assets/contracts/check/story.js';
const json = (u) => fetch(u).then((r) => { if (!r.ok) throw Error('download ' + r.status); return r.json(); }); let library = null, helpers = null, now = null, lab = null, last = [], stop = false, asked = 0; const waiting = new Map();
const compile = (text) => new Promise((ok, no) => { const id = ++asked; waiting.set(id, [ok, no]); postMessage({ ev: 'solc', id, text }); });
const DO = {
  async build({ files }) {
    const wants = Object.values(files).some((t) => /@openzeppelin|openzeppelin-contracts/.test(t)); if (wants) library ||= (await json('/assets/contracts/check/openzeppelin-5.6.1.json')).files; const b = await build(files, library || {}, compile); lab = null; last = []; if (!b.ok) { now = null; return { ok: false, errors: b.errors, loosened: b.loosened }; }
    const own = Object.keys(files), p = new Program(b.output, b.sources, own), r = look(p), can = p.launchable().filter((c) => b.output.contracts[c.file]?.[c.name]?.evm?.bytecode?.object).map((c) => ({ name: c.name, file: c.file, checks: c.nodes.filter((n) => /^check_/.test(n.name || '')).length, size: c.nodes.length, used: p.contracts.some((x) => x !== c && x.linearizedBaseContracts.includes(c.id)), inputs: (b.output.contracts[c.file][c.name].abi.find((x) => x.type === 'constructor')?.inputs || []).map((i) => ({ name: i.name, type: i.type, internalType: i.internalType })) }));
    now = { b, p, r, own }; return { ok: true, errors: b.errors, loosened: b.loosened, deep: b.deep, found: r.found, facts: r.facts, contracts: can, assembly: [...r.looks.values()].some((l) => l.flow.assembly?.length), cut: [...r.looks.values()].some((l) => l.flow.cut) };
  },
  async open({ name, args, seed }) { helpers ||= await json('/assets/contracts/check/helpers.json'); lab = await Lab.open({ output: now.b.output, sources: now.b.sources, own: now.own, name, hints: now.r.looks.get(name).hints(), helpers, args }, seed); return { names: lab.names, args: lab.made[name].args, inputs: lab.made[name].inputs, initial: lab.initial, gifted: lab.gifted, token: lab.tokens.length > 0 }; },
  async attack({ budget }) { stop = false; const r = await lab.attack({ budget, tell: async (x) => { postMessage({ ev: 'progress', data: x }); await new Promise((ok) => setTimeout(ok)); return !stop; } }); last = [...r.broken]; for (const b of last) { b.play = await lab.replay(b); b.tests = canExport(lab, b); } const { stats, ...rest } = r; return { ...rest, names: lab.names, stats: { calls: stats.calls, sequences: stats.sequences, ms: stats.ms, fns: stats.fns } }; },
  stop() { stop = true; },
  replay: ({ index }) => lab.replay(last[index]),
  tests({ index, file }) { const b = last[index], t = new Story(lab.names, false).tell(b), about = { title: t.title, steps: t.steps, file }; return { foundry: foundry(lab, b, about), hardhat: hardhat(lab, b, about) }; },
};
onmessage = async ({ data }) => { if (data.solc) { const w = waiting.get(data.solc); waiting.delete(data.solc); if (data.error) w[1](Error(data.error)); else w[0](data.out); return; } const { id, cmd, args } = data; try { postMessage({ id, ok: true, data: await DO[cmd](args || {}) }); } catch (e) { postMessage({ id, ok: false, error: String(e.message || e), kind: e.kind || '', why: e.why || null, contract: e.contract || '' }); } };
