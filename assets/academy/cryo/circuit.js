// All voltages in volts, time in seconds, resistance in ohms, capacitance in farads.
// Ground is node -1. The sign on the source branch is positive into the supply.
import {MNAAssembler,VoltageSource,Resistor,Capacitor,solveLU} from './spice.js';

export function measure({mv,rs,rh,shunt,open,uf}) {
  if (![mv,rs,rh,uf].every(Number.isFinite) || mv<0 || rs<=0 || rh<=0 || uf<=0)
    throw new RangeError('Invalid circuit parameters');
  const m=new MNAAssembler(2,1), ctx=m.getStampContext();
  const v=mv/1000, cap=uf*1e-6;
  new VoltageSource('V1',[0,-1],0,{type:'dc',value:v}).stamp(ctx);
  new Resistor('Rs',[0,1],rs).stamp(ctx);
  if(!open) new Resistor('Rh',[1,-1],rh).stamp(ctx);
  if(shunt) new Resistor('Rx',[1,-1],1000).stamp(ctx);
  new Capacitor('C1',[1,-1],cap).stampDynamic(ctx);
  const [,u,branch]=solveLU(m.G,m.b.slice());
  const i=-branch, ih=open?0:u/rh, ix=shunt?u/1000:0;
  const heater=ih*u*1e6, leak=ix*u*1e6, warm=rs*i*i*1e6;
  const cold=heater+leak+2; // assumed background, µW
  const temp=Math.sqrt(100+30*cold); // steady-state teaching curve in mK
  const kcl=i-ih-ix, balance=v*i*1e6-warm-heater-leak;
  if(!Number.isFinite(temp+i+balance) || Math.abs(kcl)>1e-11 || Math.abs(balance)>1e-7)
    throw new Error('Circuit balance failed');

  // One independent capacitor, initially discharged. Trapezoidal integration
  // of C dV/dt + G V = b for a voltage step at t=0, after the DC solve.
  const tau=cap/(1/rs+(open?0:1/rh)+(shunt?1/1000:0));
  const dt=tau/50, g=m.G.get(1,1), k=2*m.C.get(1,1)/dt;
  m.G.addMatrix(m.C,2/dt);
  const trace=[0];
  for(let n=1;n<=250;n++){
    m.b[1]=(k-g)*trace[n-1]+v/rs;
    trace.push(solveLU(m.G,m.b.slice())[1]);
  }
  return {v,u,i,ih,ix,heater,leak,warm,cold,temp,kcl,balance,tau,trace};
}
