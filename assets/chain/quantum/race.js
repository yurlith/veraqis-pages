// The race between a quantum attacker and the next block.
// Proof-of-work chains find blocks at random moments (a Poisson process), so the waiting time is exponential:
// P(no block for t) = e^(−t/T). Chains with a fixed rhythm: a payment waits between 0 and T for its slot, never longer.
export const pAttack = (t, T, kind = 'random') => (kind === 'random' ? Math.exp(-t / T) : Math.max(0, 1 - t / T));
export const drawWait = (T, kind, rnd) => (kind === 'random' ? -T * Math.log(1 - rnd()) : T * rnd());

// Seconds. `pub` holds the published chance of a successful attack for the two designs below.
export const CHAINS = [
  { id: 'btc', name: 'Bitcoin', T: 600, kind: 'random', pub: { spring: { lt: 0.41 }, dec: { eq: 0.966 } } },
  { id: 'ltc', name: 'Litecoin', T: 150, kind: 'random', pub: { spring: { lt: 0.03 }, dec: { eq: 0.870 } } },
  { id: 'zec', name: 'Zcash', T: 75, kind: 'random', pub: { spring: { lt: 1 / 1300 }, dec: { eq: 0.757 } } },
  { id: 'doge', name: 'Dogecoin', T: 60, kind: 'random', pub: { spring: { lt: 1 / 8000 }, dec: { eq: 0.706 } } },
  { id: 'eth', name: 'Ethereum', T: 12, kind: 'fixed', pub: { dec: { eq: 0.098, measured: true } } },
  { id: 'sol', name: 'Solana', T: 0.2, kind: 'fixed', pub: {} },
  { id: 'test', name: null, T: 5, kind: 'fixed', pub: {} },
];
// Attack time from the moment the public key is seen, with the first half of the work done in advance ("primed").
export const DESIGNS = { spring: { t: 540 }, dec: { t: 21 } };
/** Does the formula agree with the published number? Upper bounds must hold and be close; table values within one point. */
export const agrees = (p, pub) => (pub.lt ? p < pub.lt && p > pub.lt * 0.8 : Math.abs(p - pub.eq) < 0.01);
