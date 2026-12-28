// node check.mjs [path to ngspice binary]
import {initial,solve,charge,mag,protect,deck} from './model.js';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
const dir=mkdtempSync(tmpdir()+'/vq-'),file=dir+'/ref.cir';
let tested=0,count=0,error=0;
try{
for(const kind of ['dc','ac','three'])for(const layout of kind==='three'?['star','delta']:['parallel','series'])
for(const neutral of layout==='star'?[false,true]:[true])for(const mask of Array.from({length:kind==='three'?8:4},(_,i)=>i))
for(const [l,c] of kind==='dc'?[[0,0]]:[[0,0],[70,0],[0,60],[180,100]])
for(const u of kind==='dc'?[12,24,36]:kind==='ac'?[12,24,36,230,240]:[380,400]){
 const s={...initial(),kind,layout,u,l,c,neutral,on:[1,2,4].map(k=>!!(mask&k))};
 const a=solve(s);tested++;
 assert(a.error<1e-6&&a.residual<1e-7);
 if(!process.argv[2])continue;
 writeFileSync(file,deck(s));
 const out=execFileSync(process.argv[2],['-b',file],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
 const lines=out.split('\n').filter(x=>x.startsWith('i(v'));
 assert.equal(lines.length,a.phase.length,JSON.stringify(s)+out);
 lines.forEach((row,i)=>{
  const [x,y=0]=row.split('=')[1].split(',').map(Number);
  const diff=Math.hypot(x+a.phase[i].i[0],y+a.phase[i].i[1]);
  assert(diff<1e-7,JSON.stringify([s,row,diff]));error=Math.max(error,diff);count++
 })
}
const s={...initial(),on:[true,true,true],limit:1};
assert.equal(protect(s).peak,0);assert(s.tripped>1);
assert(Math.abs(charge(0,12,1000,1000,1).v-7.5854467)<1e-6);
assert(Math.abs(charge(12,0,1000,1000,1).v-4.4145533)<1e-6);
const base={...initial(),kind:'three',layout:'star',u:380,on:[true,true,true],r:[50,50,50]};
assert(mag(solve(base).ret.i)<1e-9);
assert(Math.abs(mag(solve(base).emf[0])-380/Math.sqrt(3))<1e-9);
console.log({tested,count,error})
}finally{rmSync(dir,{recursive:true})}
