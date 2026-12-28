import {strict as assert} from 'node:assert';
import {existsSync} from 'node:fs';
import {ids,simulate,shots} from './model.js';
import {lessons} from './lessons.js';
const en=lessons((a,b)=>b),ru=lessons(a=>a);
let cases=0;
assert.equal(en.length,ids.length);
for(const [i,id] of ids.entries()){
 const conf=en[i];
 for(const lang of ['','ru/']){
  const path=conf[1].split('#')[0];
  assert(existsSync(new URL('../../../academy/'+lang+path+'index.html',import.meta.url)),path);
 }
 assert.equal(conf[1],ru[i][1]);
 assert.deepEqual(conf[6].map(c=>c[1]),ru[i][6].map(c=>c[1]));
 for(const x of conf[6][0][1])for(const y of conf[6][1]?.[1]??[0])for(const z of conf[6][2]?.[1]??[0]){
  const pair=[0,1].map(link=>simulate(id,x,y,z,link));
  for(const r of pair){
   cases++;
   assert(Number.isFinite(r.value));
   if(r.points)assert(r.at>=0&&r.at<=r.axis&&r.points.every(Number.isFinite));
   if(i>=8&&i!==9)assert(r.value>=0&&r.value<=100);
  }
  const [a,b]=pair.map(r=>r.value);
  if(i<2)assert(Math.abs(a+b-5)<1e-10);
  if(id==='diode')assert(b===0&&Math.abs(a*y+.7-x)<1e-10);
  if(id==='cpu')assert(a===(x+y)%16&&b===(x^y));
  if(['thermal','phase'].includes(id))assert(Math.abs(a+b-100)<1e-10);
  if(id==='resonance')assert(Math.abs(a/b-Math.SQRT2)<1e-10);
 }
}
assert.equal(shots(0,100),0);assert.equal(shots(100,100),100);
assert(Math.abs(simulate('calibrate',3,2,0,0).value-20.6107373854)<1e-8);
console.log(cases+' configurations passed');
