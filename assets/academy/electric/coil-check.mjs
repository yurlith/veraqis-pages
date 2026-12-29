// node coil-check.mjs [ngspice]
import {zero,read,advance} from './coil.js';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
const dir=mkdtempSync(tmpdir()+'/rl-'),file=dir+'/rl.cir';
let cases=0,points=0,maxError=0;
const near=(a,b,tol=1e-10)=>assert(Math.abs(a-b)<=tol,a+' vs '+b);
try{
 for(const u of [12,24,36])for(const r of [6,12,24])for(const l of [.06,.12,.24]){
  const p={u,r,l},tau=l/r,charged=advance(p,{...zero(),on:true},tau);
  near(charged.i,u/r*(1-Math.exp(-1)));
  near(advance(p,{...charged,on:false},tau).i,charged.i/Math.E);
  let state=zero();
  for(let k=0;k<50;k++){
   const before=read(p,state);
   state={...state,on:!state.on};
   near(read(p,state).field,before.field);
   near(read(p,state).vl-before.vl,state.on?u:-u);
   state=advance(p,state,tau*((k%7)+1)/4);
   const result=read(p,state);
   near(result.vl+result.vr,result.v);
   near(state.source,state.heat+result.field)
  }
  for(const on of [true,false]){
   cases++;
   const z=on?{...zero(),on:true}:{...charged,on:false};
   if(!process.argv[2])continue;
   writeFileSync(file,['RL reference','V1 a 0 '+(on?u:0),'R1 a b '+r,'L1 b 0 '+l+' ic='+z.i,
    '.options reltol=1e-9 abstol=1e-13','.control','set numdgt=15','tran '+tau/500+' '+5*tau+' uic',
    ...[.25,1,2,5].map((k,i)=>'meas tran result'+i+' find i(L1) at='+k*tau),'quit','.endc','.end'].join('\n')+'\n');
   const out=execFileSync(process.argv[2],['-b',file],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
   const rows=[...out.matchAll(/^result(\d+)\s+=\s+([\d.e+-]+)/gm)];
   assert.equal(rows.length,4,out);
   for(const [,i,value] of rows){
    const expected=advance(p,z,tau*[.25,1,2,5][+i]).i;
    const error=Math.abs(expected-Number(value));maxError=Math.max(maxError,error);
    near(expected,Number(value),1e-5);points++
   }
  }
 }
 console.log({cases,points,maxError})
}finally{rmSync(dir,{recursive:true})}
