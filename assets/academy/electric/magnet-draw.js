// SVG illustrations, sampled at the lab time. Only numeric state reaches the markup.
const gold='#ffcd70',mint='#77efd3',dim='#b8b7eb',navy='#191933';
const circle=(x,y,r,c,f='none',w=3)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+f+'" stroke="'+c+'" stroke-width="'+w+'"/>';
const path=(d,c,w=3)=>'<path d="'+d+'" stroke="'+c+'" stroke-width="'+w+'" fill="none" stroke-linejoin="round"/>';
const label=(x,y,t,c=dim)=>'<text text-anchor="middle" x="'+x+'" y="'+y+'" fill="'+c+'" font-size="19">'+t+'</text>';
const turns=(x,y,n,dx,dy)=>Array.from({length:n},(_,i)=>'<ellipse cx="'+(x+dx*i)+'" cy="'+(y+dy*i)+'" rx="'+(dx?12:39)+'" ry="'+(dx?55:9)+'" stroke="'+gold+'" fill="none" stroke-width="3"/>').join('');
const rotation=(x,y,d,body)=>'<g transform="rotate('+d+' '+x+' '+y+')">'+body+'</g>';
export function draw(k,s,m){
 let g='';
 if(k===0){
  const r=20+s.r*3;
  for(const radius of [40,70,100]){
   g+=circle(180,120,radius,'#575782');
   if(s.i)g+=rotation(180,120,-90,rotation(180+radius,120,s.reverse?180:0,path('M'+(180+radius-8)+' 128l8 -15 8 15',dim)))
  }
  g+=circle(180,120,20,gold,navy);
  if(!s.reverse)g+=circle(180,120,5,gold,gold);
  if(s.reverse)g+=path('M171 111l18 18 M189 111l-18 18',gold);
  g+=path('M200 120h'+(r-20),dim,2)+circle(180+r,120,5,mint,mint);
  const a=180+r,d=Math.sign(m),b=120-d*Math.min(100,Math.abs(m)*2.4);
  if(s.i)g+=path('M'+a+' 120V'+b+'m-7 '+d*10+'l7 '+(-d*10)+' 7 '+d*10,mint,4);
  g+=label(362,111,s.r+' mm')+label(362,140,'B',mint)
 }else if(k===1){
  g+=path('M42 120H398',dim,1)+turns(84,120,s.n/20,272/(s.n/20-1),0);
  const end=132+172*s.n/600;
  g+=path('M132 120H'+end+'l-12 -9m12 9l-12 9',mint,6)+label(220,40,'N = '+s.n,gold)+label(220,210,'ℓ = 0.2 m')
 }else if(k===2){
  let d='M';
  for(let i=0;i<=100;i++)d+=(i?'L':'')+(52+i*3.35)+' '+(197-100*m(i*30).b);
  const x=52+s.h*335/3000,y=197-100*m(s.h).b;
  g+=path('M52 20V197H408',dim,2)+path(d,mint,4)+path('M'+x+' 197V'+y+'H52',gold,2)+circle(x,y,6,gold,gold)+label(30,25,'B')+label(397,222,'H')+label(26,54,'1.5')+label(324,222,'3000')
 }else if(k===3){
  const c=m.closed?mint:dim;
  g+=path('M40 71H94V75M94 174V177H40 M40 71V102M40 148V177',dim)+circle(40,125,23,dim)+label(40,131,'±');
  g+=turns(96,83,8,0,12)+label(94,215,s.v+' V',gold);
  g+=path('M229 78H177V177H307M367 177H404V78H325',c)+path(m.closed?'M229 78H325':'M229 78L315 38',gold,5);
  g+=circle(229,78,5,c,c)+circle(325,78,5,c,c)+circle(337,177,30,c,m.closed?gold:navy);
  g+=path('M319 159l36 36M355 159l-36 36',m.closed?navy:dim);
  g+=circle(177,130,21,c,navy)+label(177,136,'±')+label(250,209,'12 V')
 }else if(k===4){
  g+=path('M135 43H305V192H135Z','#595d89',31)+turns(135,55,12,0,11)+turns(305,55,Math.max(2,Math.round(s.n/20)),0,125/(Math.max(2,Math.round(s.n/20))-1));
  g+=label(66,115,s.u+' V')+label(66,141,'∿')+label(382,124,Number(m.out.toFixed(1))+' V',mint);
  g+=label(135,231,'240',gold)+label(305,231,s.n,gold)+label(220,115,m.i2?'24 Ω':'∞')
 }else{
  g+=circle(216,119,103,'#53557c','none',11)+circle(216,119,77,mint);
  g+=label(69,129,'N',gold)+label(365,129,'S',dim);
  g+=rotation(216,119,-s.z.angle*180/Math.PI,path('M148 119H284',gold,15)+circle(275,119,10,mint,mint)+circle(216,119,16,dim,navy))
 }
 return '<svg viewBox="0 0 440 244" aria-hidden="true">'+g+'</svg>'
}
