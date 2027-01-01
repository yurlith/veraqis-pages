// A task of the type "net": a small network of its own, the goal is said, the commands are not.
import { bench, css } from './bench.js';
export async function mountNet(slot, task, { lang, finish, solved }) { await css(); let won = solved(); slot.table = bench(slot, { net: task.b.net, steps: [{ goals: task.goals.map((g) => g[0]), goal_text: task.goals.map((g) => g[1]), sol: [], done: '' }], lang, task: true, was: false, won: () => { if (!won) { won = true; finish(true, 'done'); } } }); return slot.table; }
