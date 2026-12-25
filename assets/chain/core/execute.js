// VERAQIS test chain — running transactions. Contracts run on the Ethereum virtual machine (@ethereumjs/evm, rules "Osaka"),
// so ordinary Solidity contracts work. Fees are burned: nobody earns more by reordering other people's payments.
import { createEVM, createCustomCommon, Mainnet, Account, Address } from '../vendor/evm.js';
import { EMPTY, Reader, Reject, Writer, ZERO32, hex, need, unhex } from './bytes.js';
import { SCHEME, commitment, hash, verify } from './crypto.js';
import { CHAIN_NUMBER, ETHEREUM, NEWKEY, baseGas, checkTx, ethBinding, floorGas, isCreate, txId } from './tx.js';

export { CHAIN_NUMBER };
// There are no blobs here, so the proof check of the precompile 0x0a always says no: a call to it fails and costs its gas, as with a wrong proof.
const common = createCustomCommon({ chainId: CHAIN_NUMBER, name: 'veraqis-test' }, Mainnet, { hardfork: 'osaka', customCrypto: { kzg: { verifyProof: () => false } } });
const PRECOMPILES = [...Array.from({ length: 17 }, (_, i) => i + 1), 256].map((n) => { const b = new Uint8Array(20); b[18] = n >> 8; b[19] = n & 255; return b; });

const big = (b) => { let x = 0n; for (const v of b) x = (x << 8n) | BigInt(v); return x; };
const header = (c) => ({ number: BigInt(c.height), timestamp: BigInt(Math.floor(c.time / 1000)), coinbase: new Address(new Uint8Array(20)), difficulty: 0n, prevRandao: hash('VQ/random/1', c.parent), gasLimit: BigInt(c.gasLimit), baseFeePerGas: 0n, getBlobGasPrice: () => 1n, getNextBlobGasPrice: () => 1n });
const why = (e) => (e ? String(e.error || e.message || e) : '');

/** Runs one checked transaction. Returns { ok, gas, created, output, logs, error }; the fee is paid in every case. `watch` gets the machine before it starts. */
export async function runTx(state, t, block, watch = null) {
  const from = new Address(t.from), a = (await state.getAccount(from)) || new Account(); a.nonce += 1n; a.balance -= t.gas * t.price; await state.putAccount(from, a);
  if (!state.key(t.from)) state.setKey(t.from, t.kind === ETHEREUM ? ethBinding(t.from) : commitment(t.scheme, t.pub));      // from now on the account is bound to the full 32 bytes
  const base = baseGas(t); let out = { ok: true, gas: base, created: null, output: EMPTY, logs: [], error: '' };
  if (t.kind === NEWKEY) {
    try {
      const r = new Reader(t.data), scheme = r.u8(), pub = r.bytes(2048), sig = r.bytes(4096); r.end(); need(SCHEME[scheme], 'key/scheme');
      need(verify(scheme, pub, sig, 'new-key', hash('VQ/new-key/1', t.from, new Writer().u64(t.nonce).done())), 'key/proof'); state.setKey(t.from, commitment(scheme, pub));
    } catch (e) { out = { ...out, ok: false, error: e instanceof Reject ? e.code : 'key/proof' }; }
  } else {
    // Whatever goes wrong inside the machine is a failed payment, the same on every node. It must never stop a node.
    const before = state.save(); try {
      const evm = await createEVM({ common, stateManager: state }); for (const p of [t.from, new Uint8Array(20), ...PRECOMPILES, ...(t.to.length ? [t.to] : [])]) evm.journal.addWarmedAddress(p); for (const a of t.access || []) { evm.journal.addWarmedAddress(a.address); for (const k of a.keys) evm.journal.addWarmedStorage(a.address, k); } if (watch) watch(evm);
      const r = await evm.runCall({ block: { header: header(block) }, gasPrice: t.price, origin: from, caller: from, gasLimit: t.gas - base, to: t.to.length ? new Address(t.to) : undefined, value: t.value, data: t.data, skipNonceIncrement: true }), x = r.execResult;
      let used = base + x.executionGasUsed; const back = x.gasRefund || 0n; if (!x.exceptionError) used -= back < used / 5n ? back : used / 5n;
      const floor = floorGas(t); if (used < floor) used = floor;
      for (const dead of (x.selfdestruct || new Map()).keys()) if (x.createdAddresses?.has(dead)) await state.deleteAccount(new Address(unhex(dead)));      // only contracts born in the same transaction disappear (EIP-6780)
      await evm.journal.cleanup(); state.originalStorageCache.clear();
      out = { ok: !x.exceptionError, gas: used > t.gas ? t.gas : used, created: isCreate(t) && !x.exceptionError ? r.createdAddress.bytes : null, output: x.returnValue || EMPTY, logs: (x.logs || []).map(([ad, topics, data]) => ({ address: ad, topics, data })), error: x.exceptionError ? why(x.exceptionError) : '' };
    } catch (e) { state.restore(before); out = { ok: false, gas: t.gas, created: null, output: EMPTY, logs: [], error: 'machine' }; }
  }
  const b = await state.getAccount(from); b.balance += (t.gas - out.gas) * t.price; await state.putAccount(from, b); return out;
}

export function receiptBytes(id, r) { return new Writer().fixed(id, 32).u8(r.ok ? 1 : 0).u64(r.gas).bytes(r.created || EMPTY).fixed(hash('VQ/output/1', r.output), 32).list(r.logs, (w, l) => { w.fixed(l.address, 20).list(l.topics, (v, x) => v.fixed(x, 32)).bytes(l.data); }).done(); }

/** Checks and runs all transactions of a block on `state`. Any broken rule throws. */
export async function runBlock(state, txs, ctx) {
  let gas = 0n; const receipts = [];
  for (const t of txs) { need(gas + t.gas <= BigInt(ctx.gasLimit), 'block/gas-limit'); checkTx(t, state, ctx); const r = await runTx(state, t, ctx); gas += r.gas; receipts.push({ id: txId(t), ...r }); }
  return { gas, receipts };
}
/** Reads from a contract without a transaction and without changing anything. */
export async function readContract(state, { from = new Uint8Array(20), to, data, value = 0n, block }) {
  const copy = state.fork(), evm = await createEVM({ common, stateManager: copy }), r = await evm.runCall({ block: { header: header(block) }, gasPrice: 0n, origin: new Address(from), caller: new Address(from), gasLimit: 10_000_000n, to: new Address(to), data, value, isStatic: true });
  return { ok: !r.execResult.exceptionError, output: r.execResult.returnValue, error: why(r.execResult.exceptionError), gas: r.execResult.executionGasUsed };
}
export { big, ZERO32, hex };
