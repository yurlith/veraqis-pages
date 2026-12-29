// U in volts, R in ohms, L in henries, time in seconds. Passive sign convention.
export const zero=()=>({i:0,t:0,source:0,heat:0,on:false});
export function read(p,z){
 const {u,r,l}=p;
 if(![u,r,l].every(v=>Number.isFinite(v)&&v>0))throw RangeError('Invalid RL parameters');
 const v=z.on?u:0;
 return {v,tau:l/r,vr:r*z.i,vl:v-r*z.i,field:l*z.i*z.i/2}
}
export function advance(p,z,dt){
 if(!Number.isFinite(dt)||dt<0)throw RangeError('Invalid time');
 if(dt===0)return z;
 const {v,tau}=read(p,z),a=v/p.r,b=z.i-a;
 const x=dt/tau,f=-Math.expm1(-x),g=-Math.expm1(-2*x);
 const charge=a*dt+b*tau*f;
 const heat=p.r*(a*a*dt+2*a*b*tau*f+b*b*tau*g/2);
 return {...z,i:z.on?z.i-b*f:z.i*Math.exp(-x),t:z.t+dt,
  source:z.source+Math.max(0,v*charge),heat:z.heat+Math.max(0,heat)}
}
