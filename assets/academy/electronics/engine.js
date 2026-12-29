// Electronics: SI units, passive sign convention, reference node '0'.
// [id, kind, positive node, negative node, value]. S uses a boolean.
// Omitting dt requests steady DC. Transient companion models use backward Euler.
import {MNAAssembler,solveLU} from '../cryo/spice.js';
import {wire} from '../electric/magnet.js';
export * as bench from '../electric/model.js';
export * as magnetic from '../electric/magnet.js';
export * as thermal from '../electric/thermal.js';
export * as coil from '../electric/coil.js';

function requireModel(ok,message){
 if(!ok)throw new RangeError(message);
}
const name=x=>typeof x==='string'&&x.length>0;
export function solve(parts,{dt,state=new Map()}={}){
 const step=dt!==undefined, nodes=new Map(),ids=new Set();
 requireModel(Array.isArray(parts)&&parts.length>0,'EMPTY');
 requireModel(!step||Number.isFinite(dt)&&dt>0,'TIME_STEP');
 for(const row of parts){
  requireModel(Array.isArray(row)&&row.length===5,'PART');
  const [id,k,a,b,v]=row;
  requireModel(name(id)&&!ids.has(id)&&name(a)&&name(b),'IDENTIFIER');
  ids.add(id);
  requireModel(['R','L','C','I','V','S'].includes(k),'UNSUPPORTED '+k);
  requireModel(k==='S'?typeof v==='boolean':Number.isFinite(v)&&(!'RLC'.includes(k)||v>0),'VALUE '+id);
  for(const n of [a,b])if(n!=='0'&&!nodes.has(n))nodes.set(n,nodes.size);
 }
 // Each branch gets a current unknown. Its row is the constitutive equation.
 const N=nodes.size,m=new MNAAssembler(N+parts.length,0);
 parts.forEach(([id,k,a,b,v],j)=>{
  const q=N+j,prev=state.get(id)??0;
  requireModel(Number.isFinite(prev),'INITIAL '+id);
  let voltage=1,impedance=0,rhs=0;
  if(k==='R')impedance=v;
  if(k==='V')rhs=v;
  if(k==='I'||k==='S'&&!v||k==='C'&&!step){
   voltage=0;impedance=-1;rhs=k==='I'?v:0;
  }
  if(step&&k==='C'){impedance=dt/v;rhs=prev}
  if(step&&k==='L'){impedance=v/dt;rhs=-impedance*prev}
  for(const [n,sign] of [[a,1],[b,-1]])if(n!=='0'){
   m.G.add(nodes.get(n),q,sign);
   m.G.add(q,nodes.get(n),sign*voltage);
  }
  m.G.add(q,q,-impedance);m.b[q]=rhs;
 });
 let x;
 try{x=solveLU(m.G,m.b.slice())}catch(e){
  if(e.code!=='SINGULAR_MATRIX')throw e;
  throw new RangeError('SINGULAR: floating node, conflicting sources or ideal loop',{cause:e});
 }
 requireModel(x.every(Number.isFinite),'NUMERIC');
 const potential=new Map([['0',0]]);
 for(const [n,j] of nodes)potential.set(n,x[j]);
 const drop=(a,b)=>{
  requireModel(potential.has(a)&&potential.has(b),'UNKNOWN_NODE');
  return potential.get(a)-potential.get(b)
 };
 const branches=new Map(),next=new Map();
 let powerError=0,scale=0,residual=0;
 parts.forEach(([id,k,a,b,v],j)=>{
  const u=drop(a,b),i=x[N+j]||0,p=u*i;
  const energy=k==='C'?v*u*u/2:k==='L'?v*i*i/2:0;
  if(k==='C'||k==='L')next.set(id,k==='C'?u:i);
  requireModel([u,p,energy].every(Number.isFinite),'NUMERIC '+id);
  branches.set(id,{u,i,p,energy});
  powerError+=p;scale+=Math.abs(p)
 });
 for(let j=0;j<x.length;j++){
  let error=-m.b[j],size=Math.abs(m.b[j]);
  for(const [col,v] of m.G.getRow(j)){error+=v*x[col];size+=Math.abs(v*x[col])}
  requireModel(Math.abs(error)<=1e-10+1e-8*size,'RESIDUAL');
  if(j<N)residual=Math.max(residual,Math.abs(error));
 }
 requireModel(Math.abs(powerError)<=1e-10+1e-8*scale,'POWER');
 return {branches,drop,potential,state:next,residual,powerError}
}
export function load(u,r,closed=true){
 const s=solve([['source','V','p','0',u],['switch','S','p','a',closed],['load','R','a','0',r]]);
 return {...s.branches.get('load'),gap:s.drop('p','a')}
}
// Signed field in teslas: tangential around a long wire or axial at the
// centre of coaxial, coincident circular turns. No ferromagnetic material.
export function fieldAt(kind,radius,currents){
 requireModel(Number.isFinite(radius)&&radius>0&&Array.isArray(currents)&&currents.length&&currents.every(Number.isFinite),'GEOMETRY');
 requireModel(kind==='wire'||kind==='loop','FIELD_MODEL');
 const result=wire(currents.reduce((a,b)=>a+b,0),radius)*(kind==='loop'?Math.PI:1);
 requireModel(Number.isFinite(result),'FIELD_RANGE');
 return result
}
