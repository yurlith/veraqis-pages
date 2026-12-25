Predictions, written down 2026-12-25 06:21 UTC before the first measurement.
1 cost: a payment with both signatures is about 25 times larger than one with Ed25519 only; checking takes about 3 times longer; the time per block hardly changes (under 5 %), because the messages travel much longer than the signatures take.
2 loss: four validators keep working up to 40 % lost messages, about twice as slow; at 60 % about five times slower; at 80 % the network practically stands still.
3 delay: the time per block grows evenly with the delay until the delay is close to the waiting times, then suddenly much more.
4 size: with 4, 7, 10 and 13 validators the time per block stays about the same; the number of messages grows with the cube of the number of validators, because everyone passes on every vote.
5 liar: a validator that votes twice is caught in the same block in most cases, and always within three blocks.
