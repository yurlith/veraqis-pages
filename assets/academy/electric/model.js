// RMS phasors (DC uses real values). SI except mH and µF at the UI boundary.
import {MNAAssembler,solveLU} from '../cryo/spice.js';
const Z=[0,0],add=([x,y],[u,v])=>[x+u,y+v];
export const sub=([x,y],[u,v])=>[x-u,y-v],mag=([x,y])=>Math.hypot(x,y);
const mul=([x,y],[u,v])=>[x*u-y*v,y*u+x*v];
const inv=([x,y])=>[x/(x*x+y*y),-y/(x*x+y*y)];
const polar=(r,t)=>[r*Math.cos(t),r*Math.sin(t)];
export const initial=()=>({kind:'dc',u:12,f:50,layout:'parallel',on:[false,false,true],neutral:true,r:[12,24,36],l:0,c:0,line:0.1,limit:0,tripped:false});
export function solve(s){
 const three=s.kind==='three',ac=s.kind!=='dc',star=s.layout==='star',series=s.layout==='series';
 const n=three?3:2,w=ac?2*Math.PI*s.f:0;
 if(![s.u,s.line,s.f,...s.r].every(x=>Number.isFinite(x)&&x>0)||![s.l,s.c].every(x=>Number.isFinite(x)&&x>=0))throw RangeError('Invalid component');
 const emf=Array.from({length:three?3:1},(_,i)=>polar(s.u/(three?Math.sqrt(3):1),-i*2*Math.PI/3));
 const fixed=new Map([['0',Z],...emf.map((v,i)=>['E'+i,v])]),edges=[];
 function connect(a,b,r,x=0){const e={a,b,r,x,y:inv([r,x])};edges.push(e);return e}
 const phase=emf.map((_,i)=>connect('E'+i,'P'+i,s.line));
 const ret=(!three||star&&s.neutral)?connect('N','0',s.line):null;
 const react=w?(w*s.l/1000-(s.c?1e6/(w*s.c):0)):0;
 const loads=Array.from({length:n},(_,i)=>{
  const a=three?'P'+i:series&&i?'M':'P0';
  const b=three?(star?'N':'P'+(i+1)%3):series&&!i?'M':'N';
  const closed=s.on[i]&&!s.tripped;
  return {a,b,closed,e:closed?connect(a,b,s.r[i],react):null}
 });
 // Floating islands have no defined absolute potential. Exclude them instead of adding leakage.
 const active=new Set(fixed.keys());
 for(let k=0;k<edges.length;k++)for(const {a,b} of edges){
  if(active.has(a))active.add(b);if(active.has(b))active.add(a)
 }
 const nodes=[...active].filter(x=>!fixed.has(x)),d=nodes.length;
 const m=new MNAAssembler(2*d,0);
 function stamp(a,b,[g,h]){
  const i=nodes.indexOf(a),j=nodes.indexOf(b);if(i<0)return;
  if(j<0){const v=mul([g,h],fixed.get(b));m.b[i]-=v[0];m.b[i+d]-=v[1];return}
  m.G.add(i,j,g);m.G.add(i,j+d,-h);m.G.add(i+d,j,h);m.G.add(i+d,j+d,g)
 }
 for(const {a,b,y} of edges)for(const [i,j] of [[a,b],[b,a]]){stamp(i,i,y);stamp(i,j,sub(Z,y))}
 const result=solveLU(m.G,m.b.slice());
 const V=new Map(fixed);nodes.forEach((n,i)=>V.set(n,[result[i],result[i+d]]));
 const drop=(a,b)=>V.has(a)&&V.has(b)?sub(V.get(a),V.get(b)):null;
 const balance=new Map(nodes.map(n=>[n,Z]));
 for(const e of edges){
  e.i=mul(drop(e.a,e.b)||Z,e.y);
  if(balance.has(e.a))balance.set(e.a,add(balance.get(e.a),e.i));
  if(balance.has(e.b))balance.set(e.b,sub(balance.get(e.b),e.i))
 }
 for(const b of loads){b.i=b.e?.i||Z;b.u=b.closed?drop(b.a,b.b)||Z:Z;b.gap=b.closed?Z:drop(b.a,b.b)}
 const sum=fn=>edges.reduce((a,b)=>a+fn(b),0),watts=sum(e=>mag(e.i)**2*e.r),vars=sum(e=>mag(e.i)**2*e.x);
 const loss=[...phase,ret].reduce((a,e)=>a+(e?mag(e.i)**2*s.line:0),0);
 const supplied=emf.reduce((a,[x,y],i)=>a+x*phase[i].i[0]+y*phase[i].i[1],0);
 const peak=Math.max(...phase.map(e=>mag(e.i)));
 return {three,star,ac,n,emf,edges,loads,phase,ret,V,drop,watts,vars,loss,peak,
  residual:Math.max(...[...balance.values()].map(mag)),error:Math.abs(supplied-watts)}
}
export function protect(s){
 let a=solve(s);
 if(s.limit&&a.peak>s.limit+1e-9&&!s.tripped){s.tripped=a.peak;a=solve(s)}
 return a
}
// Ideal changeover: capacitor remains connected through R to either U or 0.
export function charge(v0,u,r,uf,t){
 const c=uf*1e-6,tau=c*r,v=u+(v0-u)*Math.exp(-t/tau);
 return {v,i:(u-v)/r,tau,j:c*v*v/2}
}
export function deck(s){
 const a=solve(s),lines=['VERAQIS steady state'];
 a.emf.forEach((v,i)=>lines.push('V'+i+' E'+i+' 0 DC '+v[0]+' AC '+mag(v)+' '+(-120*i)));
 a.edges.forEach(({a:from,b,r},i)=>{
  const load=a.loads.some(l=>l.e===a.edges[i]);
  const L=load&&a.ac&&s.l,C=load&&a.ac&&s.c;
  lines.push('R'+i+' '+from+' '+(L||C?'X'+i:b)+' '+r);
  if(L)lines.push('L'+i+' X'+i+' '+(C?'Y'+i:b)+' '+L+'m');
  if(C)lines.push('C'+i+' '+(L?'Y':'X')+i+' '+b+' '+C+'u')
  if(C)lines.push('Rleak'+i+' '+(L?'Y':'X')+i+' '+b+' 1e12'); // Reference only: give isolated AC nodes a DC path
 });
 lines.push('.control','set numdgt=14',a.ac?'ac lin 1 '+s.f+' '+s.f:'op',
  ...a.emf.map((_,i)=>'print i(v'+i+')'),'quit','.endc','.end');
 return lines.join('\n')+'\n'
}
