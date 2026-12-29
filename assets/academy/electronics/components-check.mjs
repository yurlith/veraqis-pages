import assert from 'node:assert/strict';
import {lessons} from '../components/lessons.js';
import {circuit,divider,leads,pack,fuse,meter} from './components.js';
const near=(a,b)=>assert(Math.abs(a-b)<1e-8);
for(let p=0;p<=100;p++)near(divider(p).u,6*p/100);
for(const n of [1,2,3,4])for(const par of [true,false]){
 const m=pack(n,par,3);
 near(m.i,m.volts/(3+.25*(par?1/n:n)));
 near(m.cellI,m.i/(par?n:1))
}
near(circuit(6,100).p,.36);near(leads('Cu',10,1).series,.3448);
near(fuse(3,1,1).trip,Math.log(2));assert(fuse(3,1,.6).closed);assert(!fuse(3,1,.7).closed);
assert(meter('A','across',true).blocked);assert(meter('Ω','across',true).blocked);
near(meter('Ω','across',false).value,6);near(meter('A','series',true).value,1);near(meter('V','across',true).value,6);
let total=0;
for(const [g,id,,,task,,settings,solve,ok] of lessons){
 const cases=settings.reduce((rows,[name,opts,u,range])=>{
 const values=range?Array.from({length:Math.round((opts[1]-opts[0])/opts[2])+1},(_,i)=>+(opts[0]+opts[2]*i).toFixed(4)):opts;
 return rows.flatMap(row=>values.map(v=>[...row,v]))
 },[[]]);
 assert(!ok(solve(settings.map(([,v,,range])=>range?v[3]:v[0]))),id+' initially solved');
 const winners=cases.filter(opts=>ok(solve(opts)));
 assert(winners.length>0,id+' unsolvable');
 console.log(id,cases.length,winners.length);
 total+=cases.length;
}
console.log(total+' settings tested');
