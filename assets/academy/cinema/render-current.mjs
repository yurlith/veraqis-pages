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
const rows=[
['Что внутри провода?','Inside a wire','В меди уже есть электроны.|Каждый несёт отрицательный заряд.|Батарейка для этого не нужна.','Copper already contains electrons.|Each carries a negative charge.|No battery is needed for that.'],
['Движение без тока','Motion without current','В среднем в обе стороны проходит|одинаковый заряд. Через сечение|нет суммарного переноса заряда.','On average, equal charge crosses|the line in opposite directions.|The net current is zero.'],
['Откуда напряжение?','Where does voltage come from?','Химические реакции в батарейке|поддерживают разность потенциалов|между её полюсами.','Chemical reactions in the battery|maintain a difference in electric|potential between its terminals.'],
['Почему лампа не горит?','Why is the lamp dark?','Выключатель разомкнут.|Напряжение есть. Постоянного тока|через лампу нет.','The switch is open. The battery|has voltage, but no steady current|passes through the lamp.'],
['Замыкаем цепь','Close the loop','В проводе устанавливается поле.|Оно вызывает медленное направленное|смещение электронов — дрейф.','An electric field is established.|It causes a slow net motion of|electrons called drift.'],
['Почему свет сразу?','Why does it light so fast?','Поле меняется по всей цепи намного|быстрее дрейфа. Лампа получает|энергию от батарейки.','The field changes around the circuit|much faster than electrons drift.|The battery supplies energy to the lamp.'],
['Куда идёт ток?','Which way is current?','В металле электроны дрейфуют от − к +.|За направление тока приняли путь|положительного заряда, от + к −.','In the external metal wire electrons|drift from − to +. Conventional current|points from + to −.'],
['Что измеряет ампер?','What is an ampere?','Считаем заряд, прошедший через сечение.|Один кулон за одну секунду|означает ток в один ампер.','Measure net charge across a section.|One coulomb in one second|means one ampere of current.']
];
function arrow(x,y,X,col){const d=Math.sign(X-x);line(x,y,X,y,col,9);line(X,y,X-22*d,y-18,col,9);line(X,y,X-22*d,y+18,col,9)}
function metal(){
 box(80,352,920,280,'#864232',40,orange,6);
 for(let j=0;j<3;j++)for(let i=0;i<8;i++){disc(150+i*112,392+j*99,29,'#cd7250');label('+',150+i*112,390+j*99,38,ink)}
 for(let j=0;j<2;j++)for(let i=0;i<8;i++){
 const x=142+i*111+48*Math.sin(2.6*t+i*3.5+j*1.5),y=442+j*99+19*Math.cos(4*t+i*7+j);
 disc(x,y,23,mint);label('−',x,y-2,31,ink)
 }
 if(s){line(540,305,540,680,paper,4);arrow(360,292,505,gold);arrow(720,292,575,gold);tag('I = 0 A',540,694,320,paper)}
 else {tag(L('Ионы','Ions'),301,695,310,orange);tag(L('Электроны','Electrons'),733,695,342,mint)}
}
function battery(x,y,z){group(x,y,z,0,()=>{
 box(-190,-92,380,184,paper,28);box(-218,-39,32,78,gold,7);box(-178,-80,148,160,orange,20);box(31,-80,147,160,lilac,20);
 label('+',-102,-4,90,ink);label('−',102,-4,90,ink);label('3 V',0,2,34,ink,62)
})}
function loop(){
 const v=s===3?0:s===4?phase(.08,.24):1,on=v>.995;
 const x=827,y=492;
 line(180,464,180,334,dim,15);line(180,334,410,334,dim,15);line(572,334,x,334,dim,15);line(x,334,x,652,dim,15);line(x,652,180,652,dim,15);line(180,652,180,521,dim,15);
 
 box(132,429,96,126,navy,5);line(117,464,243,464,gold,16);line(148,521,212,521,gold,14);label('+',86,457,46);label('−',86,519,46);label('3 V',312,493,48);
 disc(410,334,19,mint);disc(572,334,19,mint);line(410,334,572,334-95*(1-v),mint,13);
 if(on)for(let j=4;j>0;j--)disc(x,y,109+j*14,'#ffcd6118');
 disc(x,y,99,on?gold:navy,paper,8);line(x-68,y-68,x+68,y+68,on?ink:paper,9);line(x+68,y-68,x-68,y+68,on?ink:paper,9);
 if(on){
 for(let i=0;i<9;i++){let dx=(i*66+t*39)%590;disc(208+dx,652,12,mint);disc(798-dx,334,12,mint)}
 arrow(320,390,621,gold);arrow(621,280,320,mint);
 label(L('Ток','Current'),470,437,35,gold);label(L('Электроны','Electrons'),798,277,34,mint)
 }else tag('I = 0 A',519,505,260,lilac)
}
function frame(){
 box(0,0,1080,1080,navy);c.lineCap='round';
 label('VERAQIS   /   '+L('ФИЗИКА','PHYSICS')+'     +     0'+(part+1),62,68,31,mint,800,'left');
 box(690,59,322,10,deep,4);box(690,59,322*(s%2+u)/2,10,mint,4);
 label(rows[s][+en],540,163,66,paper,968);box(45,234,990,518,deep,44);
 if(s<2)metal();
 else if(s===2){battery(540,472,1.69);tag(L('Химическая энергия','Chemical energy'),540,687,640,gold,39);for(let i=0;i<4;i++){star(250+185*i,289,12+7*Math.sin(3*t+i),mint)}}
 else if(s===7){box(117,372,846,157,'#864232',35,orange,5);for(let i=0;i<9;i++){const x=135+(i*93+t*88)%801;disc(x,450,28,gold);label('+',x,450,40,ink)}line(540,325,540,566,mint,7);arrow(342,287,744,gold);tag(L('1 Кл / 1 с = 1 А','1 C / 1 s = 1 A'),540,635,692,paper,55);label(L('Условное направление тока','Conventional current'),540,710,32,mint)}
 else loop();
 rows[s][2+Number(en)].split('|').forEach((v,i)=>label(v,540,817+i*74,45,paper,972))
}
for(let n=0;n<18*24;n++){t=n/24;u=t/9%1;s=2*part+Math.floor(t/9);frame();if(!process.stdout.write(canvas.data()))await once(process.stdout,'drain')}
