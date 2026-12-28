import {mag} from './model.js';
const colors=['#70eed1','#ffcc69','#b7aeff'],line=(x,y,X,Y,color='#8d9abb',w=4)=>'<path d="M'+x+' '+y+' L'+X+' '+Y+'" stroke="'+color+'" stroke-width="'+w+'"/>',text=(x,y,t,col='white',size=17)=>'<text x="'+x+'" y="'+y+'" fill="'+col+'" font-size="'+size+'" text-anchor="middle">'+t+'</text>';
export function diagram(s,a,F){
 const {three,star}=a,series=s.layout==='series';
 let g='',h=three?324:236;
 const rail=(x,y,Y)=>line(x,y,x,Y);
 const branch=(i,x,y,len)=>{
  const b=a.loads[i],color=mag(b.i)>1e-8?colors[i]:'#a4afcb',p=len*.68;
  return '<g transform="translate('+x+' '+y+')">'+line(0,0,20,0,color)+line(20,0,63,b.closed?0:-23,color,5)+line(63,0,len,0,color)+
  '<circle cx="20" r="6" fill="'+color+'"/><circle cx="63" r="6" fill="'+color+'"/>'+
  particles(i,b,len)+'<rect x="'+(p-32)+'" y="-15" width="64" height="30" rx="4" fill="#191b38" stroke="'+color+'" stroke-width="3"/>'+
  text(p,6,'Z'+(i+1),color)+text(p,39,F(s.r[i])+' Ω',color)+
  '<g data-key="'+i+'" class="touch"><rect x="0" y="-51" width="81" height="78" fill="transparent"/>'+text(40,-30,'S'+(i+1),color)+'</g>'+'</g>'
 };
 if(!three){
  g+=text(58,31,s.u+' V',colors[0],21)+rail(58,67,94)+rail(58,144,186)+line(58,67,106,67)+
   '<circle cx="58" cy="119" r="25" fill="#252748" stroke="#c5cbea" stroke-width="3"/>'+text(58,127,a.ac?'∿':'±',colors[0],26)+text(22,81,a.ac?'L':'+')+text(22,184,a.ac?'N':'−');
  if(series)g+=branch(0,106,67,176)+branch(1,282,67,176)+rail(458,67,186)+line(458,186,58,186);
  else g+=rail(106,67,169)+branch(0,106,67,340)+branch(1,106,169,340)+rail(446,67,216)+line(446,216,58,216)+rail(58,186,216);
 }else{
  for(let i=0;i<3;i++){
   const y=57+90*i;
   g+=text(28,y+6,'L'+(i+1),colors[i],20)+line(50,y,97,y,colors[i])+branch(i,97,y,290);
   if(!star)g+=line(387,y,427,y,colors[(i+1)%3])+text(455,y+6,'L'+((i+1)%3+1),colors[(i+1)%3],20);
  }
  if(star)g+=rail(387,57,300)+line(387,300,145,300)+text(27,307,'N')+line(48,300,91,300)+line(91,300,145,s.neutral?300:276,'#c9d3ec',5)+'<rect class="touch" data-key="3" x="51" y="263" width="112" height="58" fill="transparent"/>';
  else g+=text(240,308,'L1 → L2     L2 → L3     L3 → L1','#c3c9ea')
 }
 return '<svg viewBox="0 0 480 '+h+'" aria-hidden="true">'+g+'</svg>'
}
export function scope(s,a,F,T){
 const scale=[mag(a.emf[0]),Math.max(mag(a.phase[0].i),1e-10)];
 const waves=a.three?a.emf:[a.emf[0],a.phase[0].i];
 const val=([x,y],t)=>Math.SQRT2*(x*Math.sin(t)+y*Math.cos(t));
 let g=line(26,94,454,94);
 for(let i=0;i<=4;i++)g+=line(26+i*107,19,26+i*107,167,'#51567b',1);
 waves.forEach((v,k)=>{
  let p='';for(let j=0;j<=180;j++)p+=(j?'L':'M')+(26+428*j/180)+' '+(94-48*val(v,j*Math.PI/90)/scale[a.three?0:k]);
  g+='<path d="'+p+'" stroke="'+colors[k]+'" stroke-width="3" fill="none"/>';
  g+=text(a.three?85+k*155:122+k*234,190,(a.three?'L'+(k+1):k?'I':'U')+' '+F(val(v,s.angle*Math.PI/180))+(a.three||!k?' V':' A'),colors[k],16)
 });
 const x=26+428*s.angle/360;
 return '<svg viewBox="0 0 480 207" aria-hidden="true">'+g+line(x,12,x,167,'white',2)+'</svg>'
}
function particles(i,b,len){
 if(mag(b.i)<1e-9)return '';
 return [0,1,2].map(k=>'<circle class="flow" data-flow="'+i+'" data-offset="'+k+'" data-len="'+len+'" cy="0" cx="'+(k+0.5)*len/3+'" r="4.7" fill="#fff"/>').join('')
}
