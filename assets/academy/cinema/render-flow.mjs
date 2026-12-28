// Pass flow-ru, flow-en, launch-ru or launch-en. Pipe 1080x1080 RGBA at 24 fps to ffmpeg.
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
const launch=process.argv[2].includes('launch');
const scenes=launch?[
['Что попадёт в сеть?','What goes on chain?','В проекте есть имена и правила.|В сеть отправим только адреса ролей|и номера переходов.','Our project has names and rules.|Only role addresses and numbered|transitions go into the contract.'],
['Как читать правило','Reading a rule','0 — дрель свободна. Роль 0 — клуб.|Действие 0 — выдать. Последняя|цифра 1 означает «на руках».','State 0 means available. Role 0 is the club.|Action 0 means lend. The last digit, 1,|means the drill is on loan.'],
['Программа и данные','Program and data','Компилятор переводит код в команды.|К ним добавляем адреса и правила.|Так получается задание для сети.','A compiler turns code into instructions.|We append addresses and rules.|This is what we ask the network to run.'],
['Проверь сеть','Check the network','Для опыта выбери Ethereum Sepolia.|Сверь номер сети в кошельке.|Если он равен 1, остановись.','Choose Ethereum Sepolia for this lab.|Check the network ID in your wallet.|Stop if the ID is 1.'],
['Почему есть комиссия?','Why is there a fee?','Газ измеряет работу сети. Даже если|отправляем ноль монет, за выполнение|нужен тестовый эфир.','Gas measures the work done.|Even when the transfer value is zero,|execution costs test ETH.'],
['Где мой контракт?','Where is my contract?','После подписи получаем номер заявки.|Это хеш транзакции. Пока квитанции|нет, результат неизвестен.','After signing we get a tracking ID,|the transaction hash. Until a receipt|arrives, the outcome is unknown.'],
['Проверяем результат','Check the result','В квитанции ищем успех и адрес.|Читаем код по этому адресу|и сравниваем с нашей сборкой.','Find success and a contract address|in the receipt. Read the deployed code|and compare it with our build.'],
['Твой ход','Your turn','Код совпал. Дрель свободна.|Кто может перевести её в состояние 1?|Проверь ответ в мастерской.','The code matches. The drill is available.|Who can move it to state 1?|Try your answer in the workshop.']
]:[
['Одна дрель на двоих','One drill, two requests','Аня и Макс одновременно видят|свободную дрель в каталоге клуба.|Могут ли оба её получить?','Anya and Max see the same drill|listed as available at the club.|Can both of them take it?'],
['Сначала выбери хранилище','Choose where to store it','Если выдачей управляет один клуб,|хватит общей базы. Важно проверить|и изменить запись за один шаг.','If one club manages loans, a shared|database is enough. Check and change|the record in one operation.'],
['А если клубов три?','What if three clubs share it?','У клубов нет общего администратора.|Если все согласны на открытый учёт,|правило можно записать в блокчейн.','The clubs share no administrator.|If public records are acceptable, they|could put the rule on a blockchain.'],
['Кто имеет право?','Who has permission?','Лена действует от имени клуба.|Только клуб может выдать дрель.|Аня может попросить, но не выдать.','Lena represents the club. Only the club|can issue a loan. Anya can ask for one,|but cannot approve it herself.'],
['Первую заявку приняли','First request accepted','Клуб выдаёт дрель Ане. Запись|меняется со «свободна» на «на руках».|Теперь очередь Макса.','The club lends the drill to Anya.|The record changes from available|to on loan. Max is next.'],
['Что увидит Макс?','What will Max see?','Клуб повторяет выдачу. Право есть,|но дрель уже на руках. Поэтому|вторая попытка отклонена.','The club tries again. It has permission,|but the drill is already out. The second|request is rejected.'],
['Запись и реальность','A record and the real world','Аня отмечает возврат. Программа|видит её команду. Проверить дрель|на полке должен человек.','Anya marks the drill returned.|The program sees her command.|Someone must still check the shelf.'],
['Улучши правило','Improve the rule','Добавь в мастерской ещё один шаг.|После возврата клуб проверяет дрель|и только потом разрешает выдачу.','Add one more step in the workshop.|After a return, have the club inspect|the drill before lending it again.']
];
function drill(x,y,z){group(x,y,z,-.07,()=>{
 box(-67,0,75,143,gold,14);box(-95,105,135,43,orange,10);box(-5,15,33,33,paper,6);
 box(66,-59,63,82,lilac,15);box(122,-26,90,17,paper,6);box(-137,-90,230,142,gold,38);
 for(let j=0;j<3;j++)line(-107+j*17,-52,-107+j*17,-14,ink,9);
 label('05',31,-18,50,ink)
})}
function frame(){
 const row=scenes[s],q=phase(.18,.65),v=phase(.53,.69);
 box(0,0,1080,1080,navy);c.lineCap='round';
 label('VERAQIS   /   '+(launch?'02':'01')+'     +     '+(s+1)+' / 8',65,68,31,mint,800,'left');
 for(let i=0;i<8;i++){box(621+i*51,63,43,9,deep,4);if(i<=s)box(621+i*51,63,43*(i<s?1:u),9,mint,4)}
 label(row[+en],540,165,68,paper,964);
 box(45,246,990,493,deep,44);
 const tr=(a,b)=>L(a,b),pair=(a,b,ok=true)=>{tag(a,285,483,375,lilac,42);arrow(494,483,496+90*q,483,ok?mint:orange);if(q>.5)tag(b,799,483,371,ok?mint:orange,42)};
 if(!launch){
 if(s===0||s===4||s===5||s===6){
 person(0,226,448,.97);person(s===6?1:2,855,448,.97);
 drill(s===5?468+q*30:s===6?390+q*274:540-(s===4?q*143:0),423+9*Math.sin(t*3),.70);
 if(s===5&&v)check(682,425,false,57*v);
 tag([tr('Свободна','Available'),'','','',q<.6?'0':'0  →  1',tr('На руках','On loan'),tr('Возвращена?','Returned?')][s],540,653,440,s===5?orange:mint)
 }else if(s===3||s===7){
 person(1,540,402,.87);drill(253,420,.62);check(786,410,s===7,Math.max(1,q*55));
 tag(s===3?tr('Выдать может клуб','Club can lend'):tr('Осмотр → допуск','Inspect → approve'),540,637,706,mint,42)
 }else{
 for(let i=0;i<3;i++){
 const x=234+305*i;box(x-102,319,204,107,lilac,18);label((s===1?tr('Заявка ','Request '):tr('Клуб ','Club '))+(i+1),x,372,33,ink);
 line(x,428,540,589,dim,4);disc(x+(540-x)*q,428+161*q,12,gold)}
 tag(s===1?tr('Одна база','One database'):tr('Общее правило','Shared rule'),540,604,570,mint,45)}
 }else{
 if(s===1){for(let i=0;i<4;i++){let x=205+i*223;box(x-91,390,182,166,i===Math.floor(u*4)?gold:lilac,24);label(i===3?1:0,x,472,85,ink);label(L(['Было','Роль','Команда','Стало'],['Before','Role','Action','After'])[i],x,608,32)}}
 else if(s===7){person(0,220,452);person(1,860,452);drill(534,422+12*Math.sin(t*2),.87);tag('0   →   1  ?',540,644,314,gold)}
 else{
 const [a,b,h]=[ [tr('Клуб','Club'),'0x52…8a','0  0  0  1'],[],['Solidity','0x6080…','+  00000001'],['ID  1','11155111','Ethereum Sepolia'],['0 ETH','+ gas',tr('Тестовый ETH','Test ETH')],['0x3a…2f','?','pending …'],['status  1','0x52…8a','code = code'] ][s];
 pair(a,b,s!==5);tag(h,540,641,580,s===5?gold:mint,42);
 if(s===3)check(279,354,false);if(s===6&&v)check(804,354,true,40*v);
 if(s===4||s===5)for(let i=0;i<10;i++)box(317+i*46,336,33,39,(i+1)/10<=u?gold:navy,7)
 }}
 row[2+(+en)].split('|').forEach((l,i)=>label(l,540,818+i*76,46,paper,971))
}
for(let n=0;n<8*7*24;n++){
 t=n/24;s=Math.floor(t/7);u=t/7-s;frame();if(!process.stdout.write(canvas.data()))await once(process.stdout,'drain')
}
