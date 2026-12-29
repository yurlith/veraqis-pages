import assert from 'node:assert/strict';
import {initial,solve} from './model.js';
import {advance,defaults,fresh,sample,limit} from './thermal.js';
const near=(x,y,tol=1e-8)=>assert(Math.abs(x-y)<tol, x+' vs '+y);
let count=0,err=0;
for(const area of [.5,1,1.5,2.5])for(const length of [2,10,30])
for(const load of [1,3,12])for(const u of [12,24,36])for(const G of [.2,.5,2]){
 const p={...defaults(),area,length,load,u,G},z={...fresh(p),on:true};
 for(const T of [5,20,80]){
  const m=sample(p,{...z,T}),a=solve({...initial(),u,r:[load,1,1],on:[true,false,false],line:m.R});
  near(a.peak,m.I);near(a.loss,m.heat)
 }
 const end=advance(p,z,60),ref=advance(p,z,60,.05);
 near(end.T,ref.T,.0001);err=Math.max(err,Math.abs(end.T-ref.T));
 near(end.source,end.load+end.heat,1e-6);
 near(end.heat,sample(p,end).stored+end.air,1e-6);
 const open={...end,on:false},m=sample(p,open);
 near(open.T,end.T);near(m.I,0);
 const cool=advance(p,open,30);
 near(cool.T,p.ambient+(open.T-p.ambient)*Math.exp(-G*30/m.C),.0001);
 near(cool.source,end.source);near(cool.heat,cool.air+sample(p,cool).stored,1e-6);
 count++
}
const p={...defaults(),u:36,area:.5,load:1};
const stop=advance(p,{...fresh(p),on:true},60);
assert(stop.stopped&&!stop.on&&stop.T===limit&&stop.t<60);
const d=defaults();for(const area of [1,2.5])console.log(area,advance({...d,area},{...fresh(d),on:true},60));
console.log({count,err})
