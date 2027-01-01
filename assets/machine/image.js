// The saved machine: a Linux that has already started. File: length of the heading, heading (which pages of memory follow, state of the processor and devices), pages; all packed with gzip.
import { Machine } from './machine.js';
export async function unpack(file) { return new Response(new Blob([file]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
/** Wakes a machine from the unpacked image. */
export function wake(raw, opt) { const n = new DataView(raw).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))), M = Machine({ ...opt, mb: head.mb }); let at = 4 + n; for (const [p, k] of head.runs) { M.ram.set(new Uint8Array(raw, at, k << 12), p << 12); at += k << 12; } M.load(head.state); return M; }
