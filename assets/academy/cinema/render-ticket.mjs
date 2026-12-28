// Run in Node 24 with @napi-rs/canvas 1.2.1 and Manrope. Pass en for English or sample for a storyboard. Pipe RGBA stdout into FFmpeg at 1080x1080, 24 fps. The RU narration is mixed separately.
import {createCanvas,GlobalFonts} from '@napi-rs/canvas';
import {script,starts,indexAt,length} from './ticket.js'
import {writeFileSync} from 'node:fs';
import {once} from 'node:events';
for(const w of ['400Regular','700Bold'])GlobalFonts.registerFromPath((process.env.MANROPE_DIR || '/usr/share/fonts/truetype/artifacts/manrope')+'/Manrope_'+w+'.ttf','Manrope');
const canvas=createCanvas(1080,1080),c=canvas.getContext('2d');
const navy='#161837',ink='#19183d',paper='#fff8e9',mint='#77efd0',lilac='#b7a6ff',gold='#ffcf62',orange='#ff805d',dim='#c9c3f5',deep='#282454',pi=Math.PI;
const en=process.argv.includes('en'),L=(r,e)=>en?e:r;
let s,u,t;
function group(x,y,scale,angle,fn){c.save();c.translate(x,y);c.rotate(angle);c.scale(scale,scale);fn();c.restore()}
function box(x,y,w,h,f,r=0,stroke=null,b=3){c.beginPath();c.roundRect(x,y,w,h,r);fill(f,stroke,b)}
function fill(f,k,b=3){if(f){c.fillStyle=f;c.fill()}if(k){c.strokeStyle=k;c.lineWidth=b;c.stroke()}}
function disc(x,y,r,f,k,b){c.beginPath();c.arc(x,y,r,0,2*pi);fill(f,k,b)}
function line(x,y,X,Y,f,b=5){c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);fill(null,f,b)}
function path(a,f,k,b=3){c.beginPath();a.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();fill(f,k,b)}
function label(v,x,y,size,f=paper,w=1000,align='center',weight=700){c.fillStyle=f;c.font=weight+' '+size+'px Manrope';c.textAlign=align;c.textBaseline='middle';c.fillText(String(v),x,y,w)}
function star(x,y,r,f){path([[x,y-r],[x+r*.26,y-r*.26],[x+r,y],[x+r*.26,y+r*.26],[x,y+r],[x-r*.26,y+r*.26],[x-r,y],[x-r*.26,y-r*.26]],f)}
const ease=(v)=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v)};
const phase=(a,b)=>ease((u-a)/(b-a));
function tag(v,x,y,w,f=paper,sz=36){box(x-w/2,y-34,w,68,f,34);label(v,x,y,sz,ink,w-30)}
function check(x,y,ok,r=39){
 disc(x,y,r,ok?mint:orange,ink,5);
 if(ok){line(x-r*.47,y,x-r*.11,y+r*.34,ink,8);line(x-r*.11,y+r*.34,x+r*.49,y-r*.34,ink,8)}
 else for(const i of [-1,1])line(x-r*.36,y-r*.36*i,x+r*.36,y+r*.36*i,ink,8)
}
function arrow(x,y,X,Y,k=mint){
 const a=Math.atan2(Y-y,X-x);line(x,y,X,y+(Y-y),k,7);
 group(X,Y,1,a,()=>{line(-18,-16,0,0,k,7);line(-18,16,0,0,k,7)})
}
const names=L(['Аня','Лена','Макс'],['Anya','Lena','Max']);
function person(i,x,y,z=1){
 group(x,y,z,0,()=>{
 const skin=['#ffc292','#bb7053','#f7b98c'][i],hair=['#522844','#291c38','#9b4226'][i],cloth=[lilac,mint,gold][i];
 disc(0,0,119,'#393169',cloth,4);
 c.save();c.beginPath();c.arc(0,0,116,0,pi*2);c.clip();
 if(i!==2){disc(0,-22,83,hair);box(-82,-25,164,132,hair,35)}
 if(i===1)disc(-43,-79,44,hair);
 box(-107,58,214,150,cloth,72);
 box(-24,20,48,62,skin,20);
 group(0,Math.sin(t*2+i)*3,1,.055*Math.sin(t*1.4+i),()=>{
 for(const sign of [-1,1])disc(62*sign,-6,14,skin);
 box(-60,-84,120,140,skin,53);
 if(i===2){for(let j=0;j<5;j++)disc(j*26-52,-75+Math.abs(j-2)*6,26,hair)}
 else {group(-31,-69,1,-.52,()=>{box(-53,-23,106,46,hair,23)});group(38,-69,1,.82,()=>box(-44,-20,88,40,hair,20))}
 for(const a of [-1,1]){
  line(30*a-9,-36,30*a+8,-37,hair,5);
  if((t+i*1.37)%4<.14)line(30*a-5,-15,30*a+5,-15,ink,4);else disc(30*a,-15,6,ink);
  if(i===2)disc(29*a,-13,22,null,ink,4)
 }
 if(i===2)line(-7,-13,7,-13,ink,4);
 c.beginPath();c.arc(0,6,19,.2*pi,.8*pi);fill(null,ink,5);
 });c.restore();
 tag(names[i],0,132,176,cloth,38)
 })
}
function ticket(x,y,z=1,a=0){
 group(x,y,z,a,()=>{
 box(-165,-84,330,184,'#08092177',20);box(-165,-92,330,184,gold,20);
 box(-154,-81,308,162,null,15,ink,3);
 for(let j=-75;j<80;j+=17)line(78,j,78,j+6,ink,3);
 for(let j=0;j<14;j++)box(95,-62+9*j,40,3+(j%3),ink);
 label(L('КОНЦЕРТ','CONCERT'),-38,-48,31,ink,195);
 label('№ 17',-38,26,72,ink,192);
 for(const d of [-1,1])disc(165*d,0,13,navy)
 })
}
function node(x,y,z=1,text='',ok){
 group(x,y,z,0,()=>{
 box(-135,-99,270,173,'#0d102f',23,lilac,5);box(-120,-84,240,143,deep,13);
 line(0,76,0,94,lilac,13);line(-64,99,64,99,lilac,10);
 if(text)label(text,0,-13,43,paper,216);
 else for(let i=0;i<3;i++){disc(-85,-55+i*42,8,i===2?mint:lilac);line(-55,-55+i*42,74-i*16,-55+i*42,i===2?mint:dim,10)}
 if(ok!==undefined)check(108,54,ok,42)
 })
}
function book(x,y,z=1,owner=1){
 group(x,y,z,-.045,()=>{
 for(let i=2;i>=0;i--)box(-164+8*i,-157+9*i,328,314,i===0?paper:lilac,22,ink,4);
 for(let i=0;i<5;i++)line(-177,-106+i*53,-143,-106+i*53,ink,13);
 label(L('ЖУРНАЛ','LEDGER'),8,-101,36,ink);
 for(let i=0;i<3;i++){
 const y=-37+i*66;
 box(-118,y-26,248,57,i===1?mint:'#e8e0fb',9);
 label('№ '+(16+i),-64,y,29,ink);
 label(i===1?names[owner]:i===0?L('Ира','Ira'):L('Том','Tom'),57,y,31,ink,119)
 }
 })
}
function network(){
 const pts=[[195,366],[885,366],[540,660]];
 for(let i=0;i<3;i++){
  let [x,y]=pts[i],[X,Y]=pts[(i+1)%3];line(x,y,X,Y,'#62579c',5);
  const p=(t*.37+i/3)%1;disc(x+(X-x)*p,y+(Y-y)*p,11,mint)
 }
 pts.forEach(([x,y],i)=>{
  const bad=s===8&&i===1&&u>.24;
  node(x,y,.93,s===8?'17 · '+names[bad?2:1]:'',s===1?undefined:u>.3+i*.14?!bad:undefined)
 });
 if(s===1)book(540,360,.66,0);
 if(s===4)tag(L('Подпись + право','Signature + owner'),540,356,355,mint,32);
 if(s===8)tag(L('Консенсус','Consensus'),540,356,288,lilac,35)
}
function block(x,y,n,hash,prev,name,f=paper){
 group(x,y,1,0,()=>{
 box(-202,-157,404,332,'#09092588',29);
 box(-202,-169,404,332,f,29);
 label(L('БЛОК ','BLOCK ')+n,0,-115,38,ink);
 box(-180,-69,360,81,'#151637',16);
 label(name,0,-29,42,paper,321);
 label(L('Ссылка','Previous')+'   '+prev,0,54,34,ink,351);
 label(L('Хеш','Hash')+'   '+hash,0,116,37,ink,351)
 })
}
function art(){
 const p=phase(.14,.63),w=Math.sin(t*2);
 switch(s){
 case 0:case 11:{
  for(let j=0;j<2;j++){
   const x=j?830:250;
   path([[x-6,196],[x+6,196],[x+220+35*w,763],[x-200+35*w,763]],'#ffde8a12');
   person(j+1,x,385,1.06);
   if(s===11&&!j){
    box(x-138,568,276,160,deep,28,mint,4);
    box(x-116,587,232,120,mint,14);
    label(L('Кошелёк','Wallet'),x,619,38,ink);
    label('№ 17',x,672,43,ink)
   }else ticket(x+(1-p)*(540-x),657,.84,.06*(2*j-1));
   if(s===11&&u>.24+j*.24)check(x+105,610,!j)
  }
  label(s===0?'?':L('ВХОД','ENTRY'),540,419,s===0?155:49,gold);
  break}
 case 1:case 4:case 8:network();break;
 case 2:
  person(0,238,390);ticket(235,655,.95,-.08);book(745,489,1.23,0);
  arrow(398,631,518,549,mint);break;
 case 3:case 9:case 10:{
  const bad=s===10;
  person(0,204,465);person(s===3?1:2,876,465);
  arrow(360,470,715,470,bad?orange:mint);
  ticket(405+270*(bad?p*.5:p),294,.77,-.07+.14*p);
  if(s===9)tag(L('Можно передать?','Transfer again?'),540,702,481,gold,42);
  if(s===3){
   tag(L('Аня → Лена','Anya → Lena'),540,566,322,paper,38);
   if(u>.35){tag(L('Подпись Ани','Anya’s signature'),540,699,404,mint);check(748,695,true,31)}
  }
  if(bad){check(540,470,false,57);tag(L('Владелец · Лена','Owner · Lena'),540,701,468,orange)}
  break}
 case 5:
  box(480,259,490,449,lilac,38);label(L('БЛОК 42','BLOCK 42'),725,322,45,ink);
  for(let j=0;j<3;j++){
   const q=phase(.03+j*.15,.39+j*.15);
   const x=228+q*498,y=395+100*j;
   box(x-190,y-38,380,82,j===1?mint:paper,15);
   label(['16    →    '+L('Ира','Ira'),'17    →    '+names[1],'18    →    '+L('Том','Tom')][j],x,y,39,ink)
  }
  if(u>.7)check(940,680,true,51);
  if(u>.47){label(L('Операции','Transactions'),222,456,48,mint,380);arrow(125,532,394,532)}break;
 case 6:case 7:{
  const bad=s===7&&u>.24;
  block(255,444,42,bad?'C91':'A72','F13','17 → '+names[bad?2:1],bad?'#ffb195':paper);
  block(823,444,43,'B86','A72','18 → '+L('Том','Tom'),lilac);
  const k=bad?orange:mint;
  if(!bad)arrow(461,548,614,498,k);else check(540,521,false,44);
  if(!bad)disc(468+131*((t*.55)%1),545-44*((t*.55)%1),10,paper);
  tag(bad?'C91  ≠  A72':'A72  =  A72',540,681,386,k,45);
  label(L('Условные хеши','Illustrative hashes'),540,753,30,dim);break}
 case 12:{
  node(218,396,1,'BTC');node(863,396,1,'BTC');arrow(370,394,715,394);
  const x=411+258*p;disc(x,395,56,gold,ink,5);label('₿',x,395,68,ink);
  label('Bitcoin',540,583,76,gold);
  tag(L('Повторная трата','Double spend'),522,708,474,paper);if(u>.58)check(766,708,false);break}
 case 13:
  group(540,353,1+.035*w,0,()=>{
   path([[0,-117],[75,3],[0,46],[-75,3]],lilac);
   path([[0,-117],[75,3],[0,46]],'#8464ee');
   path([[-75,20],[0,63],[75,20],[0,120]],mint);
  });
  tag('name.eth',540,561,531,paper,58);
  label('Ethereum  /  ENS',540,702,55,mint);break;
 case 14:
  line(540,259,540,718,'#554e85',3);
  box(113,359,318,217,paper,21);box(89,319,366,91,orange,15);
  label(L('КАССА','TICKETS'),272,365,43,ink);
  ticket(272,491,.62,-.07);
  label(L('Одна база','One database'),272,680,39,paper,440);
  group(798,465,.84,0,()=>{
   line(0,-85,-136,83,mint);line(0,-85,136,83,mint);line(-136,83,136,83,mint);
   for(let [x,y] of [[0,-98],[-138,90],[138,90]])node(x,y,.75,'',u>.47?true:undefined)
  });
  label(L('Общий журнал','Shared ledger'),797,680,39,mint,445);break;
 case 15:
  for(let i=0;i<3;i++){
   const x=203+i*337;
   if(i)arrow(x-191,399,x-133,399);
   group(x,395+10*Math.sin(t*2-i),.61,0,()=>block(0,0,41+i,['F13','A72','B86'][i],['D75','F13','A72'][i],['16','17','18'][i]+' → '+[L('Ира','Ira'),names[1],L('Том','Tom')][i]));
   node(x,679,.72,'',u>.35+.1*i?true:undefined)
  }
 }
}
function draw(time){
 t=time;s=indexAt(t);const row=script[s];u=(time-starts[s])/row[0];
 c.lineCap='round';c.lineJoin='round';
 const g=c.createLinearGradient(0,0,960,1000);g.addColorStop(0,'#372966');g.addColorStop(.56,'#1c1b42');g.addColorStop(1,'#10132c');
 box(0,0,1080,1080,g);for(let x=36;x<1080;x+=48)for(let y=196;y<808;y+=48)disc(x,y,1.6,'#c4affe38');
 for(let i=0;i<7;i++)star(63+(i*157)%965,222+((i*123)%520),8+5*Math.sin(i*8+t*1.9),i%2?gold:lilac);
 label('VERAQIS   /   ACADEMY',54,52,27,mint,540,'left');
 label(String(s+1).padStart(2,'0')+'   /   16',1025,52,27,dim,300,'right');
 label(row[en?2:1],540,139,64,paper,990);
 const zoom=1-.04*(1-phase(0,.105));
 group(540,495,zoom,0,()=>{c.translate(-540,-495);art()});
 box(28,797,1024,253,paper,35);
 const text=row[en?4:3];
 let size=47,lines;
 do{
  c.font='700 '+size+'px Manrope';lines=[''];
  for(const word of text.split(' ')){
   const v=(lines.at(-1)+' '+word).trim();
   if(c.measureText(v).width>946)lines.push(word);else lines[lines.length-1]=v;
  }
  if(lines.length<=3||size<=39)break;size--;
 }while(true);
 lines.forEach((v,i)=>label(v,540,919+(i-(lines.length-1)/2)*size*1.24,size,ink,954));
 box(52,1061,976,6,'#463d6f',3);box(52,1061,Math.max(6,976*t/length),6,mint,3)
}
if(process.argv.includes('sample')){
 starts.forEach((a,i)=>{draw(a+script[i][0]*.79);writeFileSync('still'+String(i).padStart(2,'0')+'.png',canvas.toBuffer('image/png'))})
}else{
 for(let n=0;n<length*24;n++){
  draw(n/24);if(!process.stdout.write(canvas.data()))await once(process.stdout,'drain')
 }
}
