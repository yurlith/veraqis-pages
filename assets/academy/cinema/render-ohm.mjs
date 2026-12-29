import {createCanvas,GlobalFonts} from '@napi-rs/canvas';
import {writeFileSync} from 'node:fs';
import {once} from 'node:events';
for(const w of ['400Regular','700Bold'])GlobalFonts.registerFromPath('/usr/share/fonts/truetype/artifacts/manrope/Manrope_'+w+'.ttf','Manrope');
const canvas=createCanvas(1080,1080),c=canvas.getContext('2d');
const navy='#161837',ink='#19183d',paper='#fff8e9',mint='#77efd0',lilac='#b7a6ff',gold='#ffcf62',orange='#ff805d',dim='#c9c3f5',deep='#282454',pi=Math.PI;
const en=process.argv[2].endsWith("en"),L=(r,e)=>en?e:r;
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
const part=Number(process.argv[2].split('-')[1])-1;
const scenes=[
 ['Что измеряют два щупа?','Why two probes?','Напряжение — разность потенциалов.|Чтобы сравнить две точки,|вольтметру нужны два щупа.','Voltage is a difference in potential.|A voltmeter needs two probes|to compare two points.'],
 ['Поменяй щупы местами','Swap the probes','Прибор вычитает показание чёрного|щупа из показания красного.|Знак изменился. Батарейка та же.','The reading is red minus black.|Swap the probes and the sign changes.|The battery stays the same.'],
 ['Сколько течёт?','How much current?','Напряжение делим на сопротивление.|Шесть вольт делим на три ома.|Получаем два ампера.','Divide voltage by resistance.|Six volts divided by three ohms|gives two amperes.'],
 ['Удвой сопротивление','Double the resistance','У источника всё ещё 6 В.|Сопротивление удвоилось.|Ток уменьшился вдвое.','The source still supplies 6 V.|Resistance has doubled.|Current has halved.'],
 ['От тока к мощности','From current to power','Напряжение умножаем на силу тока.|Мощность показывает, сколько энергии|передаётся за секунду.','Multiply voltage by current.|Power tells us how much energy|is transferred each second.'],
 ['Сколько тепла за 3 секунды?','How much heat in 3 seconds?','Каждую секунду прибавляется 6 Дж.|Через 3 секунды резистор превратил|в тепло 18 Дж энергии.','Another 6 J each second.|After 3 seconds the resistor|has turned 18 J into heat.']
];
function panel(){
 const row=scenes[s];box(0,0,1080,1080,navy);c.lineCap='round';
 label('VERAQIS   /   '+L('ФИЗИКА','PHYSICS')+'    +    0'+(part+5),60,65,31,mint,850,'left');
 box(695,58,310,9,deep,6);box(695,58,310*(u+s%2)/2,9,mint,6);
 label(row[+en],540,163,63,paper,980);box(44,230,992,502,deep,45);
 if(s<2){
 const f=s?phase(.39,.58):0,spread=s?Math.sin(pi*f):1-phase(.1,.85),connected=spread<.001;
 box(268,555,544,140,lilac,26);box(264,555,278,140,gold,26);
 label('+',393,624,74,ink);label('−',685,624,74,ink);
 for(let j=0;j<2;j++){
 const a=j?1-f:f,x=393+292*a,y=554-(j?96:56)*spread,k=j?'#a4b4d5':orange;
 c.beginPath();c.moveTo(j?786:294,302);c.bezierCurveTo(j?997:83,292,j?957:123,460,x,y-79);fill(null,k,14);
 line(x,y-80,x,y-7,paper,9);line(x,y-94,x,y-47,k,33);disc(x,y,10,paper)
 }
 tag(connected?(f>.5?'−6 V':'+6 V'):'— V',540,312,443,mint,55)
 }else if(s<4){
 const high=s===3&&u>.34,I=high?1:2;
 box(141,331,794,273,null,38,lilac,11);
 for(let i=0;i<15;i++)disc(908-(i*50+95*(s===3?Math.min(t,12.06)*2+Math.max(t-12.06,0):t*2))%750,604,9,mint);
 tag('6 V',143,465,130,gold,37);box(373,286,334,96,orange,18);
 label(high?'6 Ω':'3 Ω',540,335,51,ink);
 label('I = 6 / '+(high?6:3)+' = '+I+' A',540,463,62,mint);
 tag(I+' A',934,466,140,mint,38)
 }else{
 const time=s===4?0:Math.min(3,Math.floor(u*4));
 label('6 V × 1 A = 6 W',540,313,62,mint);
 if(s===4){
 tag('6 J',540,467,254,gold,52);label(L('каждую секунду','every second'),540,605,50,lilac)
 }else{
 for(let i=0;i<3;i++){box(167+257*i,423,231,124,i<time?gold:navy,20);label('6 J',282+257*i,485,51,i<time?ink:dim)}
 label('6 W × '+time+' s = '+time*6+' J',540,629,55,paper)
 }}
 row[2+Number(en)].split('|').forEach((v,i)=>label(v,540,788+i*70,44,paper,964))
}
for(let n=0;n<18*24;n++){t=n/24;u=t/9%1;s=2*part+Math.floor(t/9);panel();if(!process.stdout.write(canvas.data()))await once(process.stdout,'drain')}
