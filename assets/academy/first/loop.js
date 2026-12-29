// Fixed educational series circuit. Terminals are paired along the three wire runs.
export const pairs=[[0,1],[2,3],[4,5]];
export function join(wires,a,b){
 const run=pairs.findIndex(pair=>pair.includes(a)&&pair.includes(b)&&a!==b);
 if(run<0)return false;
 wires[run]=true;return true
}
export function measure(wires,closed,reverse,seconds){
 const complete=wires.length===3&&wires.every(Boolean),u=reverse?-3:3,r=3;
 const i=complete&&closed?u/r:0;
 return {complete,i,charge:Math.abs(i)*seconds,watts:i*i*r,gap:complete&&!closed?Math.abs(u):0}
}
