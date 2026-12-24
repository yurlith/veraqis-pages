// VERAQIS Code — output of a running program on its way from the worker to the page: joined into batches, so that a loop
// printing a million lines cannot flood the page, and cut off at a limit.
export const LIMIT = 200_000;      // characters per run
const SOON = 50, BATCH = 16_384;   // milliseconds, characters

/** send(message) posts to the page. stream: 'out', 'err' or 'in' (what input() read, echoed as in a terminal). */
export function createSink(send) {
  const { setTimeout } = globalThis, clock = performance, now = () => clock.now();
  let parts = [], size = 0, total = 0, sentAt = -1e9, waiting = false, full = false, printed = '';
  const flush = () => { if (parts.length) { send({ t: 'out', parts }); parts = []; size = 0; } sentAt = now(); };
  return {
    flush,
    get full() { return full; },
    get text() { return printed; },      // standard output only: what a {"stdout": …} check compares
    reset() { parts = []; size = 0; total = 0; sentAt = -1e9; full = false; printed = ''; },
    write(stream, text) {
      if (full || !text) return;
      if (total + text.length > LIMIT) { text = text.slice(0, LIMIT - total); full = true; }
      total += text.length; size += text.length; if (stream === 'out') printed += text;
      const last = parts[parts.length - 1]; if (last && last[0] === stream) last[1] += text; else parts.push([stream, text]);
      if (full) { flush(); send({ t: 'limit' }); return; }                                    // the page stops the program
      if (size > BATCH || now() - sentAt > SOON) flush();
      else if (!waiting) { waiting = true; setTimeout(() => { waiting = false; flush(); }, SOON); }      // a program that waits (await, timers)
    },
  };
}
