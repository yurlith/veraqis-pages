// The network of the page lives in this worker; a second copy of the worker runs the attacks and the file check.
import { Live, checkFile } from './live.js';
import { ATTACKS, runAttack } from './lab.js';
import { REFUSALS, SCENES } from './scenes.js';

const post = (m, move = []) => self.postMessage(m, move), load = (url) => fetch(url).then((r) => { if (!r.ok) throw Error(`${url}: ${r.status}`); return r.json(); });
const plain = (v) => JSON.parse(JSON.stringify(v, (k, x) => (typeof x === 'bigint' ? x.toString() : x instanceof Uint8Array ? undefined : x)));
let live = null, probe = null, last = 0, clock = null;
const pulse = async () => { const now = performance.now(), ms = Math.min(250, now - last); last = now; if (live && (await live.tick(ms))) post({ ev: 'state', data: live.state() }); };
/** Everything that changes the network waits until the clock stands still for a moment. */
const quiet = async () => { while (live?.busy) await new Promise((r) => setTimeout(r, 5)); };
const follow = (r, id) => { r.final.then((f) => post({ ev: 'final', data: plain({ call: id, ...f, tx: r.id }) })); return { id: r.id, size: r.size }; };
const DO = {
  async open() { const { templates } = await load('/assets/contracts/templates.json'); clearInterval(clock); await quiet(); live = new Live({ templates, emit: (ev, data) => post({ ev, data: plain(data) }) }); const about = await live.open(); last = performance.now(); clock = setInterval(pulse, 40); return { ...about, state: live.state(), balances: live.balances() }; },
  run({ on }) { live.running = on; live.idle = 0; last = performance.now(); return live.state(); }, speed({ x }) { live.speed = x; live.touch(); return live.state(); }, hush({ on }) { if (on) { this.was = live.running; live.running = false; } else if (this.was) live.running = true; last = performance.now(); return live.state(); },
  balances: () => live.balances(), pay: (a, id) => follow(live.pay(a), id), play: async (a, id) => follow(await live.play(a), id), step: (a, id) => follow(live.step(a), id), launch: (a, id) => follow(live.launch(a), id), call: (a, id) => follow(live.call(a), id), raw: (a, id) => follow(live.raw(a), id),
  sleep: (a) => { live.sleep(a); return live.state(); }, lie: (a) => { live.lie(a); return live.state(); }, cut: (a) => { live.cut(a); return live.state(); }, forgeHex: (a) => live.forgeHex(a), block: (a) => live.block(a), prove: (a) => live.prove(a), checkProof: (a) => live.checkProof(a), file: () => live.file(),
  async attack({ id }, call) { probe ||= await load('/assets/chain/node/probe.json'); return (await runAttack(id, (step) => post({ ev: 'step', data: { call, ...step } }), { probe })).held; },
  check: ({ file }, call) => checkFile(new Uint8Array(file), (height) => post({ ev: 'checked', data: { call, height } })),
};
self.onmessage = async ({ data: { id, cmd, args = {} } }) => {
  try { await quiet(); const r = await DO[cmd](args, id); if (r instanceof Uint8Array) post({ id, ok: true, data: r }, [r.buffer]); else post({ id, ok: true, data: r === undefined ? null : plain(r) }); } catch (e) { post({ id, ok: false, code: e.name === 'Reject' ? e.code : '', detail: e.name === 'Reject' ? String(e.detail || '') : String(e.message || e), height: e.height || null }); }
};
post({ ev: 'ready', data: { attacks: ATTACKS.map(({ id, group, limit, ru, en }) => ({ id, group, limit: !!limit, ru, en })), scenes: SCENES.map(({ id, ru, en, text, steps }) => ({ id, ru, en, text: !!text, steps: steps.map((x) => ({ ru: x.ru, en: x.en, refuse: !!x.refuse })) })), refusals: REFUSALS } });
