import {load} from '../electronics/engine.js';
// Fixed educational series circuit. Terminals are paired along the three wire runs.
export const pairs=[[0,1],[2,3],[4,5]];
export function join(wires,a,b){
 const run=pairs.findIndex(pair=>pair.includes(a)&&pair.includes(b)&&a!==b);
 if(run<0)return false;
 wires[run]=true;return true
}
export function measure(wires,closed,reverse,seconds){
 const complete=wires.length===3&&wires.every(Boolean),u=reverse?-3:3,r=3;
 const {i,p,gap}=load(u,r,complete&&closed);
 return {complete,i,charge:Math.abs(i)*seconds,watts:p,gap:complete?Math.abs(gap):0}
}
