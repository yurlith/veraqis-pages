// VERAQIS contract check: writes a broken rule down as a test, for Foundry (Solidity) and for Hardhat 3 (JavaScript). The test fails
// as long as the contract has the fault. Everything it needs is in the file itself.
import * as A from './abi.js';
import { PEOPLE } from './fuzz.js';
import { START } from './world.js';
const ETHER = 10n ** 18n, MAX = 2n ** 256n - 1n, STRANGERS = ['alice', 'bob', 'mallory'];
const sol = (v) => (v >= ETHER && v % ETHER === 0n && v < 10n ** 30n ? `${v / ETHER} ether` : v === MAX ? 'type(uint256).max' : String(v));

/** The steps as plain transactions: { from, to: 'target' | address, data, value, seconds, say } */
function plan(lab, bad, say) {
  const f = (h, n) => lab.helpers[h].abi.find((x) => x.name === n), out = [], act = (to, v, d) => A.hex(A.call(f('Visitor', 'act'), [to, v, d])); let wait = 0n;
  for (const [i, s] of bad.steps.entries()) {
    const note = say[i]; if (s.kind === 'wait') { wait += s.seconds; out.push({ wait: s.seconds, say: note }); continue; } const base = { say: note, step: s, value: 0n };
    if (s.kind === 'send') { out.push({ ...base, from: PEOPLE[s.who], to: lab.at, data: '0x', value: s.value }); continue; } if (s.kind === 'gift') { out.push({ ...base, from: PEOPLE[s.who], to: lab.tokens[s.token || 0], data: A.hex(A.call(f('TestToken', 'transfer'), [lab.at, s.value])) }); continue; }
    const data = A.hex(A.call(s.f, s.args)); if (s.kind === 'lure') { out.push({ ...base, from: PEOPLE.owner, to: lab.evil, data: act(lab.at, 0n, data), inner: data }); continue; } if (!s.via) { out.push({ ...base, from: PEOPLE[s.who], to: lab.at, data, value: s.value || 0n }); continue; }
    const me = s.who === 'grumpy' ? lab.shy : lab.evil, g = s.again; out.push({ prepare: true, value: 0n, from: PEOPLE[s.who], to: me, data: A.hex(A.call(f('Visitor', 'plan'), g ? [lab.at, g.value || 0n, BigInt(g.times), A.hex(A.call(g.f, g.args))] : [lab.at, 0n, 0n, '0x'])), again: g }); out.push({ ...base, from: PEOPLE[s.who], to: me, data: act(lab.at, s.value || 0n, data), inner: data });
  } return out;
}
/** What is asked at the end, in a form both test files can use. */
function question(lab, bad) {
  const row = (id, a) => A.hex(A.keccak(A.join(A.word(a), A.word(lab.slots[id].slot)))), book = lab.books.find((g) => g.name === (bad.name || bad.key)), role = lab.roles.find((r) => r.var === bad.name);
  switch (bad.id) {
    case 'profit': return { kind: 'wealth', who: lab.wallets(bad.who), token: bad.asset ? lab.tokens[bad.asset - 1] : null, first: bad.steps.findIndex((s) => s.who === bad.who), text: 'a stranger took out more than he put in' };
    case 'owner': return role && { kind: 'slot', slots: role.simple ? [A.hex(A.word(lab.slots[role.id].slot))] : lab.wallets(bad.to).map((a) => row(role.id, a)), text: `a stranger changed ${bad.name}` };
    case 'freecoins': return { kind: 'coins', who: lab.wallets(bad.who), up: true, first: bad.steps.findIndex((s) => s.who === bad.who), text: 'a stranger made himself new coins' };
    case 'taken': return bad.key === 'coin' ? { kind: 'coins', who: lab.wallets(bad.from), up: false, text: 'a stranger lowered the balance of somebody else' } : book && { kind: 'rows', slots: lab.wallets(bad.from).map((a) => row(book.id, a)), text: 'a stranger lowered the balance of somebody else' };
    case 'owes': return book && { kind: 'bank', slot: row(book.id, PEOPLE[bad.victim]), from: PEOPLE[bad.victim], f: lab.acts.find((x) => x.name === bad.f), text: `${bad.victim} cannot take the money out` };
    case 'assert': return { kind: 'panic', text: 'an assert failed' }; case 'check': return { kind: 'check', f: lab.checks.find((x) => x.name === bad.name), text: `${bad.name} says no` };
    case 'blocked': return { kind: 'last', text: 'one participant stops the others' }; default: return null;
  }
}
const deployed = (lab) => Object.values(lab.made).filter((m) => m.name !== lab.name);
export const canExport = (lab, bad) => !!question(lab, bad) && !deployed(lab).length && !/__\$/.test(lab.unit.evm.bytecode.object) && lab.start !== undefined;

export function foundry(lab, bad, { title, steps, file }) {
  const names = { ...Object.fromEntries(Object.entries(PEOPLE).map(([k, v]) => [v, k])), [lab.evil]: 'evil', [lab.shy]: 'norman', ...Object.fromEntries(lab.tokens.map((t, i) => [t, 'token' + (i || '')])) }, ask = question(lab, bad), ops = plan(lab, bad, steps), extra = Object.entries(lab.names).filter(([, n]) => n === 'answers').map(([a]) => a); extra.forEach((a, i) => { names[a] = 'answers' + (i || ''); });
  const uses = (a) => JSON.stringify([ops, lab.made[lab.name].args, lab.initial?.args], (k, v) => (typeof v === 'bigint' ? String(v) : k === 'f' || k === 'again' || k === 'step' ? undefined : v)).includes(a.slice(2)) || (ask.who || []).includes(a) || ask.from === a, visitors = ops.some((o) => o.to === lab.evil || o.to === lab.shy);
  if (!visitors && ask.who) ask.who = ask.who.filter((a) => a !== lab.evil && a !== lab.shy);
  const text = (s) => s.replace(/[^\x20-\x7e]/g, (c) => ({ '\u00a0': ' ', '“': "'", '”': "'", '’': "'", '−': '-', '…': '...', '×': 'x', '¹': '1', '⁸': '8' })[c] || c), lit = (p, v) => { if (/^u?int/.test(p.type)) return v < 0n ? `int256(${v})` : /amount|value|price|uint256/.test(p.name + p.type) ? sol(v) : String(v); if (p.type === 'address') return /^0x0{40}$/.test(v) ? 'address(0)' : v === lab.at ? 'address(target)' : names[v] || `address(uint160(${BigInt(v)}))`; if (p.type === 'bool') return String(v); if (p.type === 'string') return `unicode${JSON.stringify(v)}`; if (p.type === 'bytes') return `bytes(hex"${v.slice(2)}")`; if (/^bytes\d+$/.test(p.type)) return `${p.type}(hex"${v.slice(2)}")`; return null; };
  const code = (f, args) => { const l = f.inputs.map((p, i) => lit(p, args[i])); return l.every((x) => x !== null) ? `abi.encodeWithSignature("${A.signature(f)}"${l.map((x) => ', ' + x).join('')})` : `hex"${A.hex(A.call(f, args)).slice(2)}"`; };
  const ctor = lab.made[lab.name], raw = ctor.inputs.map((p, i) => lit(p, ctor.args[i])), args = raw.every((x) => x !== null) ? (raw.length ? `abi.encode(${raw.join(', ')})` : '""') : `hex"${A.hex(A.encode(ctor.inputs, ctor.args)).slice(2)}"`, body = []; let k = 0, last = ops.length - 1;
  const read = { wealth: () => (ask.token ? ask.who.map((a) => `TestToken(${names[ask.token]}).balanceOf(${names[a]})`).join(' + ') : ask.who.map((a) => `${names[a]}.balance`).join(' + ')), slot: () => ask.slots.map((s) => `uint256(vm.load(address(target), ${s}))`).join(' + '), rows: () => ask.slots.map((s) => `uint256(vm.load(address(target), ${s}))`).join(' + '), coins: () => ask.who.map((a) => `coins(${names[a]})`).join(' + ') }[ask.kind], firstOp = ask.first > 0 ? ops.findIndex((o) => o.step === bad.steps[ask.first]) : 0, begin = ask.kind === 'rows' || (ask.kind === 'coins' && !ask.up) || ask.kind === 'slot' ? ops.findLastIndex((o) => o.step) : Math.max(0, firstOp);
  ops.forEach((o, i) => { if (i === begin && read) body.push(`uint256 before = ${read()};`); if (o.say) body.push(`// ${++k}. ${text(o.say)}`); if (o.wait) { body.push(`pass(${o.wait});`); return; } if (!o.prepare) body.push('pass(12);'); const s = o.step, inner = o.prepare ? null : s.f ? code(s.f, s.args) : '""'; const call = o.prepare ? `abi.encodeCall(Visitor.plan, (address(target), ${o.again?.value ? sol(o.again.value) : 0}, ${o.again?.times || 0}, ${o.again ? code(o.again.f, o.again.args) : '""'}))` : o.inner ? `abi.encodeCall(Visitor.act, (address(target), ${sol(s.value || 0n)}, ${inner}))` : s.kind === 'gift' ? `abi.encodeCall(TestToken.transfer, (address(target), ${sol(s.value)}))` : inner; const end = i === last; body.push(`${end && ['last', 'panic'].includes(ask.kind) ? '(bool ok, bytes memory why) = ' : ''}send(${names[o.from]}, ${o.to === lab.at ? 'address(target)' : names[o.to]}, ${sol(o.value)}, ${call});`); });
  if (read) body.push(`uint256 afterwards = ${read()};`, `require(afterwards ${ask.kind === 'slot' ? '==' : ask.kind === 'rows' || (ask.kind === 'coins' && !ask.up) ? '>=' : '<='} before, "${ask.text}");`); if (ask.kind === 'last') body.push('why;', `require(ok, "${ask.text}");`); if (ask.kind === 'panic') body.push(`require(ok || keccak256(why) != keccak256(abi.encodeWithSignature("Panic(uint256)", 1)), "${ask.text}");`);
  if (ask.kind === 'check') body.push(`(bool fine, bytes memory answer) = address(target).staticcall(abi.encodeWithSignature("${ask.f.name}()"));`, `require(fine${ask.f.outputs?.length ? ' && abi.decode(answer, (bool))' : ''}, "${ask.text}");`, ...(ask.f.outputs?.length ? [] : ['answer;'])); if (ask.kind === 'bank') body.push(`uint256 due = uint256(vm.load(address(target), ${ask.slot}));`, `(bool ok, ) = send(${names[ask.from]}, address(target), 0, abi.encodeWithSignature("${A.signature(ask.f)}"${ask.f.inputs.map((p) => (p.type === 'address' ? ', ' + names[ask.from] : ', due')).join('')}));`, `require(due == 0 || ok, "${ask.text}");`);
  const people = Object.entries(PEOPLE).filter(([n]) => n !== 'grumpy' || visitors), token = lab.tokens, folk = [...people.map(([n]) => n), ...(visitors ? ['evil', 'norman'] : [])]; const helper = (n) => lab.helpers[n].source;
  return `// SPDX-License-Identifier: MIT
// ${text(title)}
// Written by the VERAQIS contract check. The test fails as long as ${lab.name} has this fault, and passes when it is repaired.
// Put the contract into src/${file} and this file into test/, then run: forge test
pragma solidity ^0.8.20;

import {${lab.name}} from "../src/${file}";

interface Vm {
    function deal(address who, uint256 coins) external;
    function prank(address sender, address origin) external;
    function warp(uint256 time) external;
    function roll(uint256 block_) external;
    function setNonce(address who, uint64 number) external;
    function etch(address where, bytes calldata code) external;
    function load(address where, bytes32 slot) external view returns (bytes32);
}

${[visitors && helper('Visitor'), token.length && helper('TestToken'), extra.length && helper('Answers')].filter(Boolean).join('\n\n')}${visitors || token.length || extra.length ? '\n\n' : ''}contract ${lab.name}AttackTest {
    Vm private constant vm = Vm(0x7109709ECfa91a80626fF3989D68f67F5b1DD12D);
${Object.entries(names).filter(([a]) => (people.some(([, v]) => v === a) || token.includes(a) || extra.includes(a) || (visitors && (a === lab.evil || a === lab.shy)))).map(([a, n]) => `    address payable private constant ${n} = payable(address(uint160(${BigInt(a)})));`).join('\n')}
    ${lab.name} private target;

    function send(address from, address to, uint256 coins, bytes memory data) private returns (bool ok, bytes memory answer) {
        vm.prank(from, from);
        (ok, answer) = to.call{value: coins}(data);
    }

    function pass(uint256 time) private {
        vm.warp(block.timestamp + time);
        vm.roll(block.number + 1);
    }
${ask.kind === 'coins' ? `\n    function coins(address who) private view returns (uint256) {\n        (, bytes memory answer) = address(target).staticcall(abi.encodeWithSignature("balanceOf(address)", who));\n        return abi.decode(answer, (uint256));\n    }\n` : ''}
    function setUp() public {
        vm.warp(${START});
        address[${folk.length}] memory folk = [${folk.map((n) => `address(${n})`).join(', ')}];
        for (uint256 i; i < folk.length; i++) vm.deal(folk[i], 1000 ether);
${visitors ? '        vm.etch(evil, type(Visitor).runtimeCode);\n        vm.etch(norman, type(Visitor).runtimeCode);\n' : ''}${token.map((t) => `        vm.etch(${names[t]}, type(TestToken).runtimeCode);\n        for (uint256 i; i < folk.length; i++) TestToken(${names[t]}).give(folk[i], 1000000 ether);\n`).join('')}${extra.map((a) => `        vm.etch(${names[a]}, type(Answers).runtimeCode);\n${answers(lab, a).map(([q, r]) => `        Answers(${names[a]}).prepare(${q}, hex"${r.slice(2)}");\n`).join('')}`).join('')}        bytes memory code = bytes.concat(type(${lab.name}).creationCode, ${args});
        address made;
        vm.deal(address(this), 1000 ether);
        vm.setNonce(owner, ${ctor.nonce}); // gives the contract the same address as in the browser
        vm.prank(owner, owner);
        assembly {
            made := create(${ctor.value}, add(code, 32), mload(code))
        }
        require(made != address(0), "the contract did not start");
        target = ${lab.name}(payable(made));
${lab.gifted ? '        vm.deal(made, 10 ether);\n' : ''}${lab.initial ? `        send(owner, made, 0, ${code(lab.initial.f, lab.initial.args)});\n` : ''}${token.map((t) => `        for (uint256 i; i < ${people.length}; i++) send(folk[i], ${names[t]}, 0, abi.encodeCall(TestToken.approve, (made, type(uint256).max)));\n${visitors ? `        send(mallory, evil, 0, abi.encodeCall(Visitor.act, (${names[t]}, 0, abi.encodeCall(TestToken.approve, (made, type(uint256).max)))));\n        send(grumpy, norman, 0, abi.encodeCall(Visitor.act, (${names[t]}, 0, abi.encodeCall(TestToken.approve, (made, type(uint256).max)))));\n` : ''}`).join('')}${bad.mode ? token.map((t) => `        TestToken(${names[t]}).setMode(${bad.mode});\n`).join('') : ''}${bad.id === 'blocked' ? '        send(grumpy, norman, 0, abi.encodeCall(Visitor.refuse, (true)));\n' : ''}    }

    function test_${bad.id}() public {
        ${body.join('\n        ')}
    }
}
`;
}
const answers = (lab, at) => { const out = []; for (const u of Object.values(lab.units)) for (const f of u.abi || []) if (f.type === 'function' && f.outputs?.length) { const q = A.selector(f), len = lab.w.slot(at, A.keccak(A.join(A.join(A.unhex(q), new Uint8Array(28)), A.word(0)))); if (len) out.push([q, A.hex(A.encode(f.outputs, f.outputs.map((o) => lab.answer(o, f.name))))]); } return [...new Map(out).entries()]; };

export function hardhat(lab, bad, { title, steps }) {
  const ask = question(lab, bad), ops = plan(lab, bad, steps), extra = Object.entries(lab.names).filter(([, n]) => n === 'answers').map(([a]) => a), runtime = (a) => A.hex(lab.w.ledger.getCodeSync(A.unhex(a))), f = (h, n) => lab.helpers[h].abi.find((x) => x.name === n), T = '${T}', q = (s) => JSON.stringify(s).replaceAll(lab.at.slice(2), T), hexed = (s) => '`' + s.replaceAll(lab.at.slice(2), T) + '`';
  const visitors = ops.some((o) => o.to === lab.evil || o.to === lab.shy), folk = Object.values(PEOPLE).concat(visitors ? [lab.evil, lab.shy] : []); if (!visitors && ask.who) ask.who = ask.who.filter((a) => a !== lab.evil && a !== lab.shy); const ctor = lab.made[lab.name], body = [], first = ask.first > 0 ? ops.findIndex((o) => o.step === bad.steps[ask.first]) : 0, begin = ask.kind === 'rows' || (ask.kind === 'coins' && !ask.up) || ask.kind === 'slot' ? ops.findLastIndex((o) => o.step) : Math.max(0, first); let k = 0;
  const of = lab.tokens.length ? A.selector('balanceOf(address)') : '', pad = (a) => a.slice(2).padStart(64, '0'), read = { wealth: () => (ask.token ? `await sum(${JSON.stringify(ask.who)}, (a) => read('${ask.token}', '${of}' + a.slice(2).padStart(64, '0')))` : `await sum(${JSON.stringify(ask.who)}, (a) => rpc('eth_getBalance', [a, 'latest']))`), slot: () => `await sum(${JSON.stringify(ask.slots)}, (s) => rpc('eth_getStorageAt', [target, s, 'latest']))`, rows: () => `await sum(${JSON.stringify(ask.slots)}, (s) => rpc('eth_getStorageAt', [target, s, 'latest']))`, coins: () => `await sum(${JSON.stringify(ask.who)}, (a) => read(target, '${A.selector('balanceOf(address)')}' + a.slice(2).padStart(64, '0')))` }[ask.kind];
  ops.forEach((o, i) => { if (i === begin && read) body.push(`const before = ${read()};`); if (o.say) body.push(`// ${++k}. ${o.say}`); if (o.wait) { body.push(`await pass(${o.wait});`); return; } body.push(`${i === ops.length - 1 && ['last', 'panic'].includes(ask.kind) ? 'const end = ' : ''}await send('${o.from}', ${o.to === lab.at ? 'target' : `'${o.to}'`}, ${o.value}n, ${hexed(o.data)});`); });
  if (read) body.push(`const afterwards = ${read()};`, `assert.ok(afterwards ${ask.kind === 'slot' ? '===' : ask.kind === 'rows' || (ask.kind === 'coins' && !ask.up) ? '>=' : '<='} before, ${JSON.stringify(ask.text)});`); if (ask.kind === 'last') body.push(`assert.ok(end.ok, ${JSON.stringify(ask.text)});`); if (ask.kind === 'panic') body.push(`assert.ok(!/4e487b710{63}1|assertion error|0x01/i.test(end.why || ''), ${JSON.stringify(ask.text)});`);
  if (ask.kind === 'check') body.push(`assert.ok(${ask.f.outputs?.length ? '(await read(target, ' + `'${ask.f.selector}'` + ')) === 1n' : `await rpc('eth_call', [{ to: target, data: '${ask.f.selector}' }, 'latest']).then(() => true, () => false)`}, ${JSON.stringify(ask.text)});`); if (ask.kind === 'bank') body.push(`const due = await rpc('eth_getStorageAt', [target, '${ask.slot}', 'latest']);`, `const out = await send('${ask.from}', target, 0n, '${ask.f.selector}'${ask.f.inputs.map((p) => (p.type === 'address' ? ` + '${pad(ask.from)}'` : ` + due.slice(2).padStart(64, '0')`)).join('')});`, `assert.ok(BigInt(due) === 0n || out.ok, ${JSON.stringify(ask.text)});`);
  const approve = lab.tokens.length ? A.hex(A.call(f('TestToken', 'approve'), [lab.at, MAX])) : '', pre = []; for (const t of lab.tokens) { pre.push(`await rpc('hardhat_setCode', ['${t}', '${runtime(t)}']);`, `for (const a of folk) await send(a, '${t}', 0n, '${A.selector('give(address,uint256)')}' + a.slice(2).padStart(64, '0') + '${A.hex(A.word(1_000_000n * ETHER)).slice(2)}');`); } for (const a of extra) { pre.push(`await rpc('hardhat_setCode', ['${a}', '${runtime(a)}']);`); for (const [s, r] of answers(lab, a)) pre.push(`await send(folk[0], '${a}', 0n, '${A.hex(A.call(f('Answers', 'prepare'), [s, r]))}');`); } if (visitors) for (const a of [lab.evil, lab.shy]) pre.push(`await rpc('hardhat_setCode', ['${a}', '${runtime(a)}']);`);
  const post = []; if (lab.gifted) post.push(`await rpc('hardhat_setBalance', [target, '0x${(10n * ETHER).toString(16)}']);`); if (lab.initial) post.push(`await send('${PEOPLE.owner}', target, 0n, ${hexed(A.hex(A.call(lab.initial.f, lab.initial.args)))});`); for (const t of lab.tokens) { post.push(`for (const a of folk.slice(0, ${Object.values(PEOPLE).length})) await send(a, '${t}', 0n, ${hexed(approve)});`); if (visitors) for (const [b, v] of [[PEOPLE.mallory, lab.evil], [PEOPLE.grumpy, lab.shy]]) post.push(`await send('${b}', '${v}', 0n, ${hexed(A.hex(A.call(f('Visitor', 'act'), [t, 0n, approve])))});`); if (bad.mode) post.push(`await send('${PEOPLE.owner}', '${t}', 0n, '${A.hex(A.call(f('TestToken', 'setMode'), [BigInt(bad.mode)]))}');`); } if (bad.id === 'blocked') post.push(`await send('${PEOPLE.grumpy}', '${lab.shy}', 0n, '${A.hex(A.call(f('Visitor', 'refuse'), [true]))}');`); void q;
  return `// ${title}
// Written by the VERAQIS contract check for Hardhat 3. The test fails as long as ${lab.name} has this fault, and passes when it is repaired.
// Needs the plugin @nomicfoundation/hardhat-node-test-runner in hardhat.config. Put the contract into contracts/ and this\n// file into test/, then run: npx hardhat test
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { artifacts, network } from 'hardhat';

describe(${JSON.stringify(lab.name)}, () => {
  it(${JSON.stringify(`holds: ${ask.text}`)}, async () => {
    const { provider } = await network.connect({ override: { initialDate: new Date(${START}000), allowUnlimitedContractSize: true, blockGasLimit: 60_000_000 } });
    const rpc = (method, params = []) => provider.request({ method, params });
    const folk = ${JSON.stringify(folk)};
    const pass = async (seconds) => { await rpc('evm_increaseTime', [seconds]); await rpc('evm_mine'); };
    const send = async (from, to, value, data) => {      // a refused call is not an error of the test
      try {
        const id = await rpc('eth_sendTransaction', [{ from, to, value: '0x' + value.toString(16), data, gas: '0x7a1200', maxFeePerGas: '0x77359400', maxPriorityFeePerGas: '0x0' }]), r = await rpc('eth_getTransactionReceipt', [id]);
        for (const a of new Set([from])) { const spent = BigInt(r.gasUsed) * BigInt(r.effectiveGasPrice), has = BigInt(await rpc('eth_getBalance', [a, 'latest'])); await rpc('hardhat_setBalance', [a, '0x' + (has + spent).toString(16)]); }      // the fee is given back, so that only the contract counts
        return { ok: r.status === '0x1', address: r.contractAddress };
      } catch (e) { return { ok: false, why: String(e.data?.data || e.data || '') + ' ' + e.message }; }
    };
    const read = async (to, data) => BigInt(await rpc('eth_call', [{ to, data }, 'latest']));
    const sum = async (list, get) => { let s = 0n; for (const x of list) s += BigInt(await get(x)); return s; };
    for (const a of folk) { await rpc('hardhat_setBalance', [a, '0x${(1000n * ETHER).toString(16)}']); await rpc('hardhat_impersonateAccount', [a]); }
    ${pre.join('\n    ')}
    await rpc('hardhat_setNonce', ['${PEOPLE.owner}', '0x3e8']);
    const { bytecode } = await artifacts.readArtifact(${JSON.stringify(lab.name)});
    const made = await send('${PEOPLE.owner}', undefined, ${ctor.value}n, bytecode + '${A.hex(A.encode(ctor.inputs, ctor.args)).slice(2)}');
    assert.ok(made.ok, 'the contract did not start ' + (made.why || ''));
    const target = made.address, T = target.slice(2).toLowerCase();
    ${post.join('\n    ')}

    ${body.join('\n    ')}
  });
});
`;
}
