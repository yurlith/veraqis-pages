// Parameterised examples for the introductory DC workbench. SI except where named.
import {solve} from './engine.js';
export function circuit(volts,ohms,series=0,closed=true){
 if(!Number.isFinite(series)||series<0)throw RangeError('SERIES');
 const m=solve([['cell','V','p','0',volts],['key','S','p','a',closed],
  series?['series','R','a','b',series]:['link','S','a','b',true],['load','R','b','0',ohms]]);
 const {u,i,p}=m.branches.get('load');
 return {u,i,p,volts,ohms,series,loss:series*i*i,drop:m.drop('a','b'),closed}
}
export function divider(percent){
 if(!Number.isFinite(percent)||percent<0||percent>100)throw RangeError('POSITION');
 // Two ends of the track have zero segment resistance; model them as links.
 const top=1000-10*percent,bottom=10*percent;
 const part=(id,a,b,r)=>r?[id,'R',a,b,r]:[id,'S',a,b,true];
 const m=solve([['source','V','p','0',6],part('top','p','w',top),part('bottom','w','0',bottom)]);
 return {u:m.drop('w','0'),volts:6,i:-m.branches.get('source').i,percent,top,bottom}
}
export function leads(material,length,area){
 // Approximate resistivity at 20 C, ohm mm²/m. Length is one-way.
 const rho={Cu:.01724,Al:.0282}[material];
 if(!rho||!(length>0&&area>0))throw RangeError('WIRE');
 return {...circuit(6,3,rho*2*length/area),length,area,material}
}
export function pack(count,parallel,load){
 // Identical cells, each 1.5 V with 0.25 ohm internal resistance.
 if(!Number.isSafeInteger(count)||count<1||count>64||typeof parallel!=='boolean')throw RangeError('CELLS');
 const parts=[['load','R','p','0',load]];
 for(let n=0;n<count;n++){
  const high=parallel||!n?'p':'n'+n,low=parallel||n===count-1?'0':'n'+(n+1);
  parts.push(['r'+n,'R',high,'x'+n,.25],['v'+n,'V','x'+n,low,1.5])
 }
 const m=solve(parts),{i,u,p}=m.branches.get('load');
 return {i,u,p,count,parallel,volts:1.5*(parallel?1:count),cellI:-m.branches.get('r0').i,ohms:load}
}
// Dimensionless thermal state h. Exact update under constant current.
// 1 A reference, equilibrium h=0.5 at 1 A. h=1 opens and latches.
// This illustrative model is not a manufacturer's time-current curve.
export function fuse(ohms,tau,seconds){
 if(!(tau>0&&seconds>=0&&[tau,seconds].every(Number.isFinite)))throw RangeError('TIME');
 const m=circuit(6,ohms),limit=.5*m.i**2;
 const trip=limit>1?-tau*Math.log1p(-1/limit):Infinity;
 const closed=seconds<trip;
 const h=closed?limit*(-Math.expm1(-seconds/tau)):1;
 return {...circuit(6,ohms,0,closed),h,trip,seconds,initial:m.i,tau}
}
export function meter(mode,position,powered,reversed=false){
 if(!['Ω','V','A'].includes(mode)||!['across','series'].includes(position)||typeof powered!=='boolean'||typeof reversed!=='boolean')throw RangeError('METER');
 // Ideal instruments. Isolated resistor when testing resistance.
 if(mode==='Ω'){
  if(powered||position!=='across')return {blocked:true};
  const m=solve([['test','I','0','p',.001],['load','R','p','0',6]]);
  return {value:m.drop('p','0')/.001,unit:'Ω',i:.001}
 }
 if(mode==='A'&&position==='across')return {blocked:true};
 const m=circuit(powered?6:0,6,0,mode==='A'||position==='across');
 const value=mode==='A'?m.i:position==='across'?m.u:m.volts-m.u;
 return {value:value===0?0:mode==='V'&&reversed?-value:value,unit:mode,i:m.i}
}

