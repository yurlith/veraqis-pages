// The toy processor of the course "Computers from zero": lessons 7 and 8 and the final mission share this one definition.
// A program is a list of lines [name, n]; lines are numbered from 1. Boxes are numbered from 0 and hold one byte, 0–255:
// a sum that does not fit starts again from 0, like a mileage counter. The bowl is the register. Every line is one tick.
export const OPS = {
  LOAD: { arg: 'box', en: 'copy the number from box n into the bowl', ru: 'скопировать число из ячейки n в регистр' },
  ADD: { arg: 'box', en: 'add the number from box n to the bowl', ru: 'прибавить к регистру число из ячейки n' },
  SUB: { arg: 'box', en: 'take the number in box n away from the bowl', ru: 'вычесть из регистра число из ячейки n' },
  STORE: { arg: 'box', en: 'copy the bowl into box n', ru: 'скопировать число из регистра в ячейку n' },
  OUT: { arg: null, en: 'show the bowl on the display', ru: 'показать число из регистра на табло' },
  JUMP: { arg: 'line', en: 'go to line n', ru: 'перейти на строку n' },
  JZ: { arg: 'line', en: 'if the bowl holds 0, go to line n; if not, go on', ru: 'если в регистре 0, перейти на строку n, иначе идти дальше' },
  HALT: { arg: null, en: 'stop', ru: 'остановиться' },
};
export const show = ([name, n]) => (OPS[name].arg === 'box' ? `${name} [${n}]` : OPS[name].arg === 'line' ? `${name} ${n}` : name);
const byte = (x) => ((x % 256) + 256) % 256;

export class Cpu {
  constructor(program, boxes) { this.load(program, boxes); }
  load(program, boxes) { this.program = program.map((l) => [l[0], l[1] ?? 0]); this.first = boxes.map(byte); return this.reset(); }
  reset() { this.boxes = [...this.first]; this.bowl = 0; this.line = 1; this.shown = []; this.ticks = 0; this.halted = false; this.lost = false; this.last = null; return this; }
  // One tick. Returns what happened, so that a widget can show it: { line, name, n, box?, jumped?, next }
  step() {
    if (this.halted || this.lost) return null;
    const line = this.line, cur = this.program[line - 1];
    if (!cur) { this.lost = true; return (this.last = { line, name: null }); }      // the recipe ended without HALT
    const [name, n] = cur, ev = { line, name, n }; this.ticks++; this.line = line + 1;
    if (name === 'LOAD') this.bowl = byte(this.boxes[n] ?? 0);
    else if (name === 'ADD') this.bowl = byte(this.bowl + (this.boxes[n] ?? 0));
    else if (name === 'SUB') this.bowl = byte(this.bowl - (this.boxes[n] ?? 0));
    else if (name === 'STORE') this.boxes[n] = this.bowl;
    else if (name === 'OUT') this.shown.push(this.bowl);
    else if (name === 'JUMP') { this.line = n; ev.jumped = true; }
    else if (name === 'JZ') { ev.jumped = this.bowl === 0; if (ev.jumped) this.line = n; }
    else if (name === 'HALT') { this.halted = true; this.line = line; }
    ev.next = this.line; return (this.last = ev);
  }
  run(max = 5000) { while (!this.halted && !this.lost && this.ticks < max) this.step(); return this; }
}

// the programs the lessons talk about
export const PROGRAMS = {
  sum: { program: [['LOAD', 1], ['ADD', 2], ['OUT'], ['HALT']], boxes: [0, 2, 3, 0] },
  ring: { program: [['LOAD', 1], ['OUT'], ['JZ', 7], ['SUB', 2], ['STORE', 1], ['JUMP', 1], ['HALT']], boxes: [0, 3, 1, 0] },
  times: { program: [['LOAD', 2], ['JZ', 9], ['SUB', 3], ['STORE', 2], ['LOAD', 0], ['ADD', 1], ['STORE', 0], ['JUMP', 1], ['LOAD', 0], ['OUT'], ['HALT']], boxes: [0, 6, 7, 1] },
};
