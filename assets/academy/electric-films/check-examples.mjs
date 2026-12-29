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
import {circuit,divider as pot,leads,pack,fuse,meter} from '../electronics/components.js';
import {lessons} from '../components/lessons.js';
const round=(a,b)=>assert.ok(Math.abs(a-b)<.0005,a+' ≠ '+b);
eq(circuit(6,100).i,.06);eq(circuit(6,100).p,.36);eq(pot(25).u,1.5);
const ntc=lessons.find(l=>l[1]==='ntc')[7];
eq(ntc([25]).i*1000,.6);round(ntc([40]).i*1000,1.132);
for(const [length,u] of [[20,4.879],[5,5.674]])round(leads('Cu',length,1).u,u);
for(const [area,drop] of [[1.5,.668],[2.5,.420]])round(leads('Al',10,area).drop,drop);
eq(pack(3,false,6).u,4);eq(pack(4,false,5).u,5);
const pair=pack(2,true,3);eq(pair.cellI,.24);eq(pair.i,.48);eq(pair.u,1.44);
eq(2/circuit(6,12).i,4);
for(const [tau,trip] of [[1,.693],[.3,.208],[2,1.386]])round(fuse(3,tau,.5).trip,trip);
assert.ok(fuse(3,1,.6).closed&&!fuse(3,1,.7).closed);
eq(meter('V','across',true).value,6);eq(meter('A','series',true).value,1);eq(meter('Ω','across',false).value,6);
console.log('DC component examples and fuse thresholds passed');
