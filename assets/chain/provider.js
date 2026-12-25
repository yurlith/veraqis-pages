// VERAQIS test chain for your own page or program: a whole network inside your tab, asked like any Ethereum node (EIP-1193).
//   import { startNetwork } from 'https://veraqis.tech/assets/chain/provider.js';
//   const net = await startNetwork();
//   await net.request({ method: 'eth_blockNumber' });            // ethers: new BrowserProvider(net) · viem: custom(net)
// Nothing leaves the tab. The coins are play money, the keys are open. The network ends when you call net.stop().
import { Live } from './app/live.js';

export async function startNetwork({ wallets = 5, blockMs = 2000, seed = null, templates = [] } = {}) {
  const live = new Live({ templates }), about = await live.open({ wallets, blockMs, delay: [60, 200], timeouts: { propose: 1800, vote: 900, step: 600, repeat: 1500 }, ...(seed ? { seedBytes: seed } : {}) }), ears = new Map(); let last = performance.now();
  const clock = setInterval(async () => { const now = performance.now(), ms = Math.min(now - last, 1000); last = now; if (live.running) await live.tick(ms); else if (!live.busy) live.skip(ms); }, 40);
  const tell = (name, v) => { for (const f of ears.get(name) || []) f(v); }, push = (subscription, result) => tell('message', { type: 'eth_subscription', data: { subscription, result } });
  return { live, about, chainId: await live.rpc.ask('eth_chainId').catch(() => null), accounts: () => live.rpc.tools.vq_accounts(),
    request: ({ method, params }) => live.rpc.ask(method, params || [], push), text: (body) => live.rpc.text(body, push), on(name, f) { (ears.get(name) || ears.set(name, new Set()).get(name)).add(f); return this; }, removeListener(name, f) { ears.get(name)?.delete(f); return this; }, stop() { clearInterval(clock); live.running = false; } };
}
