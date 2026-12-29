# Electronics Engine

Use engine.js for new electrical experiments. Keep a circuit declaration and the learner's controls in the lesson. Calculate readings and grade measurements from the same solution. A lesson should state what is held constant, which quantity is observed and which approximations apply. Avoid using the answer text as a simulator.

## General circuits

Each element is [unique ID, type, node A, node B, value]. Use string node names with "0" as reference. Positive current flows A to B. Positive power means absorption. SI units apply. R, C and L must be positive. V and I are independent sources. S is an ideal switch with a boolean state.

```js
import {solve,fieldAt} from './engine.js'
const parts = [
  ['supply','V','p','0',6],
  ['key','S','p','a',true],
  ['winding','R','a','b',3],
  ['coil','L','b','0',0.03]
]
const dc = solve(parts)
const amps = dc.branches.get('coil').i
const teslas = fieldAt('loop',0.02,[amps,amps])
let state = new Map()
for(let n=0;n<1000;n++){
  const result = solve(parts,{dt:0.00001,state})
  state = result.state
}
```

DC treats inductors as shorts and capacitors as opens. With dt in seconds, backward Euler advances one step. State keys are stable part IDs storing capacitor volts and inductor amperes. Initial values default to zero. Compare against a smaller time step before relying on the waveform. Keep a physical discharge path when switching inductors. The ideal linear model cannot predict arcs, breakdown or parasitics. Undefined potential, inconsistent or redundant ideal constraints and unsupported components can throw. Surface that diagnostic to the learner. Never substitute a plausible number for a failed solve.

The linear system has one KCL equation per non-reference node and one element equation per branch. The existing SPICE sparse LU backend solves it. The engine checks residuals and signed total power. These checks do not validate the chosen physical model.

## Specialised models

The engine also exposes bench (legacy RMS DC/AC/three-phase presets and RC), thermal (copper heating), coil (exact switched RL) and magnetic (field and device approximations). These retain their own integration methods and original input units documented in electric/PHYSICS.md. They are separate models, not arbitrary coupled netlist elements. fieldAt accepts one long-wire current or a list of signed currents in nearly coincident air-core loops. It computes an isolated field component, ignoring finite wire thickness, nearby leads, saturation and feedback into the circuit.

Run node check.mjs with an optional path to ngspice for bridge comparisons. Run the sibling electric/*check.mjs suites for specialised models and first/check.mjs for the introductory circuit.
