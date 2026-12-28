import assert from 'node:assert/strict';
import {measure} from './circuit.js';
let samples=0, largest=0;
function near(a,b,tol=1e-10){assert.ok(Math.abs(a-b)<tol, [a,b].join(' vs '))}
for(const mv of [0,10,80,100,160,200,300])
for(const rs of [500,1000,2000])
for(const rh of [500,1000,2000])
for(const uf of [1,2,4,10])
for(const shunt of [false,true])
for(const open of [false,true]){
  let r=measure({mv,rs,rh,uf,shunt,open});
  let load=1/((open?0:1/rh)+(shunt?0.001:0));
  let i=mv/1000/(rs+load), u=mv/1000-i*rs;
  near(r.i,i);near(r.u,u);near(r.ih,open?0:u/rh);near(r.ix,shunt?u/1000:0);
  near(r.heater+r.leak,i*u*1e6); near(r.temp,Math.sqrt(160+30*i*u*1e6));
  near(r.tau,uf*1e-6/(1/rs+1/load));near(r.kcl,0);near(r.balance,0);
  assert.equal(r.trace.length,251);
  r.trace.forEach((v,k)=>{
    const err=Math.abs(v-u*(1-Math.exp(-k/50)));
    largest=Math.max(largest,err);assert.ok(err<4e-6);assert.ok(!k || v>=r.trace[k-1]-1e-13);
  });
  samples++;
}
console.log({samples,largestVoltageError:largest});
