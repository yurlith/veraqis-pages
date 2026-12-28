import {MNAAssembler,VoltageSource,Resistor,solveLU} from '../cryo/spice.js';
export const ids=['rc','rl','diode','mos','clock','ram','cpu','program','thermal','resonance','pulse','phase','calibrate'];
// DC operating point of a two-resistor network. R in ohms, U in volts.
function divider(u,r,load){
 const m=new MNAAssembler(2,1),ctx=m.getStampContext();
 new VoltageSource('V',[0,-1],0,{type:'dc',value:u}).stamp(ctx);
 new Resistor('R',[0,1],r).stamp(ctx);
 new Resistor('D',[1,-1],load).stamp(ctx);
 const [s,out,branch]=solveLU(m.G,m.b);
 if(!Number.isFinite(out)||Math.abs(out/load+branch)>1e-10)throw Error('KCL');
 return out;
}
export function simulate(id,x,y,z,route){
 const b=route===1;
 let wave,axis,steps=100,bits=false;
 switch(id){
 case 'rc':
 case 'rl': {
   const rc=id==='rc',tau=rc?x*y:y/x; // kΩ·µF or mH/Ω, both in ms
   axis=Math.max(z,5*tau);
   wave=t=>{const a=Math.exp(-t/tau);return 5*((rc!==b)?1-a:a)};
   break;
 }
 case 'diode':
   axis=5;wave=v=>b?0:Math.max(0,v-.7)/y;break;
 case 'mos':
   axis=5;wave=v=>divider(5,y*1000,(b?5-v:v)>=2?10:1e8);break;
 case 'clock':
   axis=10;wave=t=>((t*x/1000+(b?.5:0))%1)<y/100?1:0;bits=true;break;
 case 'ram':{
   const mem=[3,12];mem[y]=x;
   return {value:mem[+b],rows:[['M0',mem[0]],['M1',mem[1]],['OUT',mem[+b]]]};
 }
 case 'cpu':
 case 'program':{
   const op=b?'XOR':'ADD',a=b?x^y:(x+y)&15;
   const rows=[['LOAD '+x,x],[op+' '+y,a],['STORE M',a]];
   if(id==='cpu')return {rows,value:a};
   rows.push(['DAC',a/15*5]);
   return {rows,value:a/15*5};
 }
 case 'thermal':
   axis=300;wave=t=>{const p=t===0?0:1/(1+Math.exp(47.99243*x/t));return 100*(b?1-p:p)};break;
 case 'resonance':{
   const c=y*(b?2:1);
   const freq=l=>1e3/(2*Math.PI*Math.sqrt(l*c)); // nH and fF to GHz
   return {value:freq(x),rows:[['L / nH',x],['C / fF',c],['f / GHz',freq(x)]]};
 }
 case 'calibrate':{
   // 4-bit LOAD / ADD / STORE → ideal DAC → calibrated resonant drive.
   const code=(x+y)%16, volts=code/3, gain=.90, duration=b?30:20;
   const theta=Math.PI*gain*volts/5*duration/20;
   return {value:100*Math.sin(theta/2)**2,rows:[['M',code],['DAC / V',volts],['t / ns',duration],['θ / π',theta/Math.PI]]};
 }
 case 'pulse':
   axis=2*x;wave=t=>100*Math.sin(Math.PI*t/(2*x)*(b?2:1))**2;break;
 case 'phase':
   axis=360;wave=t=>50*(1-(b?-1:1)*Math.cos(t*Math.PI/180));break;
 default:throw Error('unknown experiment');
 }
 const at=id==='diode'||id==='mos'||id==='phase'?x:id==='thermal'||id==='pulse'?y:z;
 const value=wave(at);
 return {value,at,axis,bits,points:Array.from({length:steps+1},(_,n)=>wave(n*axis/steps))};
}
export function shots(p,n,random=Math.random){
 let ones=0;
 for(let i=0;i<n;i++)if(random()<p/100)ones++;
 return ones;
}
