import assert from 'node:assert/strict';
import {wire,solenoid,core,relay,transformer,motor,rest,move} from './magnet.js';
let checks=0;
function near(a,b,e=1e-9){assert(Math.abs(a-b)<e,a+' vs '+b);checks++}
near(wire(1,.01),.00002);near(solenoid(1,100,.2),Math.PI*.0002);
for(const i of [-2,-1,0,1,2]){
 near(wire(i,.01),-wire(-i,.01));near(wire(i,.01),2*wire(i,.02));
 near(solenoid(i,400,.2),2*solenoid(i,200,.2))
}
for(let h=0;h<=3000;h+=50){
 const m=core(h);near(m.b,-core(-h).b);
 assert(m.magnetization<1.5&&m.slope>0&&m.slope>core(h+50).slope);
 near(m.slope,(core(h+.01).b-core(h-.01).b)/.02)
}
let was=false;
for(const [v,expected] of [[6,false],[9,true],[6,true],[3,false],[6,false],[12,true],[0,false]]){
 const m=relay(v,was);assert.equal(m.closed,expected);was=m.closed;
 near(m.load,expected?.2:0)
}
for(const v of [12,24,36,240,380])for(const n of [12,24,48,120,240,480])for(const closed of [true,false]){
 const a=transformer(v,n,closed);near(v*a.i1,a.p);near(a.out/v,n/240);near(a.i1*240,a.i2*n)
}
for(const u of [12,24,36])for(const d of [0,.002,.005,.01]){
 const p={u,d,on:true},s=rest(),a=motor(p,s);
 near(a.i,u/2);near(a.emf,0);
 const run=move(p,s,a.tau);
 near(run.w,a.equilibrium*(1-1/Math.E));
 near(move(p,run,a.tau).angle,move(p,s,2*a.tau).angle);
 near(motor(p,move(p,s,40*a.tau)).acceleration,0);
 for(const on of [true,false]){
  const q={...p,on};const m=motor(q,run);
  near(m.input,m.output+m.copper+m.friction+m.kineticRate);
  near(move(q,run,0).w,run.w);
  if(!on){near(m.i,0);near(move(q,run,m.tau).w,run.w/Math.E)}
  // Independent numerical integration, midpoint rule.
  let w=run.w,angle=run.angle;
  const acc=v=>((on?.1*(u-.1*v)/2:0)-(.001+d)*v)/.002;
  for(let i=0;i<10000;i++){const mid=w+.000005*acc(w);angle+=.00001*mid;w+=.00001*acc(mid)}
  near(move(q,run,.1).w,w,1e-6);near(move(q,run,.1).angle,angle,1e-6)
 }
}
console.log(checks,'numeric checks passed')
