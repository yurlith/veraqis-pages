// Two identical copper leads at a shared temperature. All energies refer to the pair.
export const limit=100;
export const defaults=()=>({u:24,load:3,length:10,area:1,ambient:20,G:0.5});
export const fresh=p=>({t:0,T:p.ambient,source:0,load:0,heat:0,air:0,on:false});
export function sample(p,z){
 const R=.01724*p.length/p.area*(1+.00393*(z.T-20));
 const C=2*8960*385*p.length*p.area*1e-6;
 const I=z.on?p.u/(p.load+2*R):0;
 const heat=2*I*I*R,air=p.G*(z.T-p.ambient);
 return {R,C,I,heat,air,rate:(heat-air)/C,source:p.u*I,load:p.load*I*I,stored:C*(z.T-p.ambient)}
}
function step(p,z,h){
 const at=(k,t)=>sample(p,{...z,T:z.T+t*k.rate});
 const a=sample(p,z),b=at(a,h/2),c=at(b,h/2),d=at(c,h);
 const integral=k=>h*(a[k]+2*b[k]+2*c[k]+d[k])/6;
 const next={...z,t:z.t+h,T:z.T+integral('rate')};
 for(const k of ['source','load','heat','air'])next[k]+=integral(k);
 return next
}
export function advance(p,z,seconds,dt=.25){
 if(![p.u,p.load,p.length,p.area,p.G,dt].every(x=>Number.isFinite(x)&&x>0)||
 !Number.isFinite(seconds)||seconds<0||seconds>600||dt<.001||dt>1||
 !Number.isFinite(p.ambient)||p.ambient<0||p.ambient>40)throw RangeError('Invalid lab parameters');
 let next=z;
 const count=Math.ceil(seconds/dt);
 for(let i=0;i<count;i++){
  const h=seconds/count,trial=step(p,next,h);
  if(trial.T>=limit){
   let low=0,high=h;
   for(let j=0;j<40;j++){
    const mid=(low+high)/2;
    if(step(p,next,mid).T<limit)low=mid;else high=mid
   }
   return {...step(p,next,low),T:limit,on:false,stopped:true}
  }
  next=trial
 }
 return next
}
