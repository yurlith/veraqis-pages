// SI units. Illustrative device parameters and assumptions in PHYSICS.md.
const mu=4*Math.PI*1e-7;
export const wire=(i,r)=>mu*i/(2*Math.PI*r);
export const solenoid=(i,n,length)=>mu*i*n/length;
export function core(h){
 const t=Math.tanh(h/500);
 return {b:mu*h+1.5*t,magnetization:1.5*t,slope:mu+.003*(1-t*t)}
}
export function relay(v,previous){
 const i=v/120,closed=i>=.075||(previous&&i>.025);
 return {i,closed,load:closed?12/60:0}
}
export function transformer(v,n,closed){
 const ratio=n/240,out=v*ratio,i2=closed?out/24:0;
 return {out,i2,i1:i2*ratio,p:out*i2}
}
const R=2,K=.1,J=.002,b=.001;
export const rest=()=>({w:0,angle:0,t:0});
export function motor(p,z){
 const {u,on,d}=p,{w}=z;
 const emf=K*w,i=on?(u-emf)/R:0,torque=K*i;
 const damping=b+d+(on?K*K/R:0);
 const equilibrium=on?K*u/R/damping:0;
 const acceleration=(torque-(b+d)*w)/J;
 return {emf,i,torque,acceleration,equilibrium,tau:J/damping,
  input:u*i,copper:i*i*R,friction:b*w*w,output:d*w*w,kineticRate:J*w*acceleration}
}
export function move(p,z,dt){
 if(!Number.isFinite(dt)||dt<0)throw RangeError('Invalid time');
 const {tau,equilibrium}=motor(p,z),f=-Math.expm1(-dt/tau);
 return {t:z.t+dt,w:z.w+(equilibrium-z.w)*f,
  angle:z.angle+equilibrium*dt+(z.w-equilibrium)*tau*f}
}
