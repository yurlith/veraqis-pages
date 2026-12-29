import assert from 'node:assert/strict';
import {load,solve,fieldAt} from '../electronics/engine.js';
const eq=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<=eps*Math.max(1,Math.abs(b)),a+' ≠ '+b);
let count=0;
for(const [u,r,i] of [[3,3,1],[6,3,2],[6,6,1],[6,12,.5],[6,300,.02]]){
 eq(load(u,r).i,i);eq(load(u,r).p,u*i);count+=2
}
eq(load(3,3,false).i,0);eq(load(-3,3).i,-1);count+=2
let v=solve([['V','V','p','0',6]]);eq(v.drop('p','0'),6);eq(v.drop('0','p'),-6);eq(v.drop('p','p'),0);count+=3
let series=solve([['V','V','p','0',6],['R1','R','p','a',3],['R2','R','a','0',3]]);
eq(series.branches.get('R1').i,1);eq(series.branches.get('R2').u,3);count+=2
let parallel=solve([['V','V','p','0',6],['R1','R','p','0',3],['R2','R','p','0',3]]);
eq(parallel.branches.get('R1').i,2);eq(-parallel.branches.get('V').i,4);count+=2
let cell=solve([['V','V','p','0',6],['internal','R','p','a',1],['load','R','a','0',2]]);
eq(cell.branches.get('load').u,4);eq(cell.branches.get('load').i,2);count+=2
eq(load(6,6).p*3,18);count++;
let divider=solve([['V','V','p','0',6],['R1','R','p','a',750],['R2','R','a','0',250]]);
eq(divider.drop('a','0'),1.5);count++;
eq(fieldAt('wire',.01,[1]),20e-6);eq(fieldAt('wire',.02,[1]),10e-6);eq(fieldAt('loop',.02,[1]),Math.PI*10e-6);eq(fieldAt('loop',.02,[1,1]),Math.PI*20e-6);eq(fieldAt('loop',.02,[1,-1]),0);eq(fieldAt('loop',.02,[.5,.5]),fieldAt('loop',.02,[1]));count+=6
console.log(count,'film examples verified against the Electronics Engine')
