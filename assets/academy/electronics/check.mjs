// node check.mjs [path to ngspice]
import {solve,load,fieldAt} from './engine.js';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
const close=(a,b,tol=1e-9)=>assert(Math.abs(a-b)<tol, a+' != '+b);
for(const u of [-12,0,3,6,12,24,36,240,380])for(const r of [1,3,12,100,1e6])for(const closed of [true,false]){
 const m=load(u,r,closed);
 close(m.i,closed?u/r:0);close(m.gap,closed?0:u);close(m.p,closed?u*u/r:0)
}
const v=['V','V','p','0',6],r=['R','R','p','a',3];
for(const c of [[v,['S','S','p','0',true]],[v,['V2','V','p','0',5]],[v,['R','R','a','b',4]]])assert.throws(()=>solve(c),/SINGULAR/);
for(const c of [[v,v],[['R','R','a','0',0]],[['Z','X','p','0',3]],[['S','S','p','0',1]],[['C','C','a','0',NaN]]])assert.throws(()=>solve(c),RangeError);
close(solve([['I','I','0','a',2],['R','R','a','0',5]]).drop('a','0'),10);
for(const k of ['L','C']){
 const parts=[v,r,[k,k,'a','0',k==='L'?3:1/3]];
 const dc=solve(parts);
 close(dc.branches.get('R').i,k==='L'?2:0);
 let state;
 for(let j=0;j<2000;j++)state=solve(parts,{state,dt:.0005}).state;
 close(state.get(k),(k==='L'?2:6)*(1-Math.exp(-1)),.0006);
 const decay=[['R','R','a','0',3],parts[2]];
 const last=state.get(k);
 for(let j=0;j<2000;j++)state=solve(decay,{state,dt:.0005}).state;
 close(state.get(k),last*Math.exp(-1),.0006)
}
close(fieldAt('wire',.01,[1]),2e-5);
close(fieldAt('loop',.02,[1,1]),2*Math.PI*1e-5);
close(fieldAt('loop',.02,[1,-1]),0);
console.log('DC, switching, invalid circuits, RC/RL and fields passed');
if(process.argv[2]){
 const dir=mkdtempSync(tmpdir()+'/electronics-'),file=dir+'/ref.cir';
 let max=0,count=0;
 try{
  for(let j=0;j<48;j++){
   const parts=[['V1','V','p','0',[12,24,36,240,380,-6][j%6]],['R1','R','p','a',j+1],['R2','R','a','0',10+j%5],['R3','R','p','b',5+j%7],['R4','R','b','0',2+j%9],['R5','R','a','b',10+j],['I1','I','0','a',j/10]];
   const s=solve(parts);
   writeFileSync(file,['Bridge',...parts.map(([id,k,a,b,v])=>[id,a,b,v].join(' ')),'.control','set numdgt=14','op','print v(a) v(b) i(v1)','quit','.endc','.end',''].join('\n'));
   const out=execFileSync(process.argv[2],['-b',file],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
   const values=out.split('\n').filter(x=>/^(v\([ab]\)|i\(v1\)) =/.test(x)).map(x=>Number(x.split('=')[1]));
   assert.equal(values.length,3);
   [s.drop('a','0'),s.drop('b','0'),s.branches.get('V1').i].forEach((x,k)=>{close(values[k],x,1e-8);max=Math.max(max,Math.abs(x-values[k]));count++})
  }
  console.log({count,max})
 }finally{rmSync(dir,{recursive:true})}
}
