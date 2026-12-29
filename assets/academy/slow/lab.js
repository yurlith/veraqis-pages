import {solve,fieldAt,load} from '../electronics/engine.js';
import {ohm,field} from './steps.js';
const $=s=>document.getElementById(s),ru=document.documentElement.lang==='ru';
const t=s=>s.split('|')[ru?0:1]??s,num=n=>n.toLocaleString(ru?'ru':'en',{maximumFractionDigits:1});
const magnetic=$('ohm').dataset.lab==='field',steps=magnetic?field:ohm,key='vq.slow.'+$('ohm').dataset.lab;
const done=new Set();
try{for(const j of JSON.parse(localStorage.getItem(key)||'[]'))if(steps[j])done.add(j)}catch{}
let i=0,choice=-1,ran=false;
const label=(x,y,v)=>'<text x="'+x+'" y="'+y+'">'+v+'</text>';
const line=(d,c='')=>'<path d="'+d+'" class="'+c+'"/>';
const arrow=(y,right)=>'<path class="arrow" transform="translate(168 '+y+') scale('+(right?1:-1)+' 1)" d="M-14 -9 L10 0 L-14 9Z"/>';
const ring=(r,c='')=>'<circle cx="168" cy="105" r="'+r+'" class="'+c+'"/>';
function circuit(on){
 const series=i===5&&on,parallel=i===6&&on,loss=i===7&&on;
 const [u,r]=[[1,on?1:2],[on?6:3,3],[6,on?6:3],[on?12:6,6],[12,4],[6,3],[6,3],[6,2],[on?6:3,on?4:3]][i];
 const parts=[['battery','V','p','0',u],['load','R',series||loss?'m':'p','0',r]];
 if(series||loss)parts.push(['extra','R','p','m',loss?1:r]);
 if(parallel)parts.push(['branch','R','p','0',r]);
 const result=solve(parts).branches,current=-result.get('battery').i;
 const resistor=(x,y,v)=>'<rect x="'+(x-33)+'" y="'+(y-17)+'" width="66" height="34" rx="6"/>'+label(x,y+6,v+' Ω');
 const wire='M45 91V46H292V164H45V119';
 const flow=d=>line(d)+line(d,'flow '+(current>=2?'quick':''));
 let svg=flow(wire)+line('M25 91H65 M34 119H56')+label(17,84,'+')+label(17,132,'−')+label(82,111,u+' V');
 if(parallel)svg+=flow('M116 46V113H260V46')+resistor(188,113,3);
 svg+=resistor(series||loss?221:188,46,i===4&&!on?'?':r);
 if(series||loss)svg+=resistor(114,46,loss?'r=1':3);
 if(i===8)svg+=label(182,109,t(on?'Горячая нить|Hot filament':'Холодная нить|Cool filament'));
 if(loss)svg+=label(192,108,'U = '+num(result.get('load').u)+' V');
 svg+=label(165,201,'I = '+num(current)+' A');
 return [svg,u+' V   ·   '+num(current)+' A'+(parallel?'   ·   '+num(result.get('load').i)+' A + '+num(result.get('branch').i)+' A':''),i===3?u:i===4?result.get('load').u/current:current];
}
function magnet(on){
 const straight=i<3,reverse=i===1&&on,far=i===2&&on,opposed=i===5&&on;
 const turns=i<4?1:i===4||i===7?1+Number(on):2;
 const amps=(i===0||i===3)&&!on?0:i===7?load(2,2*turns).i:i===6&&on?2:1;
 // B in microteslas. Long wire or coincident circular turns of radius 2 cm.
 const currents=Array.from({length:turns},(_,j)=>(reverse||opposed&&j)?-amps:amps);
 const signed=fieldAt(straight?'wire':'loop',straight && !far ? .01 : .02,currents)*1e6,B=Math.abs(signed);
 let svg='',desc='';
 if(straight){
  const x=far?252:210;
  if(amps)for(const r of [42,84])svg+=ring(r,'field')+arrow(105-r,reverse);
  svg+=ring(18,'copper')+label(168,111,amps?reverse?'×':'●':'')+label(66,111,t('Ток|Current'));
  svg+='<circle class="sensor" cx="'+x+'" cy="105" r="15"/>'+label(x,111,!amps?'–':reverse?'↓':'↑')+label(286,155,far?'2 cm':'1 cm');
  desc=!amps?t('Нет тока|No current'):t(reverse?'Ток от тебя · поле вниз|Current away · field down':'Ток к тебе · поле вверх|Current towards you · field up');
 }else{
  for(let j=0;j<turns;j++){
   const r=60+j*26;
   svg+=ring(r,'turn');
   if(amps)svg+=ring(r,'flow '+(opposed&&j?'back':'' )+(amps>1?' quick':''))+arrow(105-r,opposed&&j);
  }
  svg+=ring(21,'sensor')+label(168,111,B?'●':'0')+label(168,150,'B');
  desc=t(B?'Поле к тебе|Field towards you':'Поле в центре равно нулю|Zero field at centre');
 }
 return [svg+label(168,211,desc),(straight?'':turns+' × ')+num(amps)+' A   ·   B ≈ '+num(B)+t(' мкТл| µT'),signed];
}
let before,after;
function draw(){
 const [art,reading,value]=(magnetic?magnet:circuit)(ran);
 if(ran)after=value;else before=value;
 $('diagram').innerHTML=art;
 $('reading').textContent=reading;
 $('diagram').setAttribute('aria-label',reading+' '+[...$('diagram').querySelectorAll('text')].map(el=>el.textContent).join(' '));
}
function open(j,scroll=true){
 i=j;ran=false;choice=-1;
 const [title,info,question,action,options]=steps[i];
 $('counter').textContent=t('Шаг |Step ')+(i+1)+' / '+steps.length;
 $('topic').textContent=t(title);$('info').textContent=t(info);$('question').textContent=t(question);
 $('answers').replaceChildren();$('feedback').textContent='';$('again').hidden=true;$('forward').hidden=true;
 const run=$('run');run.textContent=t(action);run.disabled=true;
 options.forEach((v,k)=>{
  const b=document.createElement('button');b.textContent=t(v);b.setAttribute('aria-pressed','false');
  b.onclick=()=>{choice=k;for(const item of $('answers').children)item.setAttribute('aria-pressed',String(item===b));run.disabled=false};
  $('answers').append(b)
 });
 draw();update();
 if(scroll){$('topic').focus({preventScroll:true});$('counter').scrollIntoView({block:'start'})}
}
function update(){
 $('progress').textContent=t('Пройдено |Completed ')+done.size+' / '+steps.length;
 $('pick').replaceChildren(...steps.map(([name],k)=>new Option((done.has(k)?'✓ ':'')+(k+1)+'. '+t(name),k,false,k===i)));
}
$('run').onclick=()=>{
 if(choice<0||ran)return;
 ran=true;draw();$('run').disabled=true;
 for(const item of $('answers').children)item.disabled=true;
 // Grade the measured quantity, never a memorised option number.
 const factor=Math.abs(after/before);
 const predictions=magnetic?[
  [after!==0,after===0],[after>0,after<0],[factor>1,factor===1,factor<1],
  [after>0,after<0],[factor===0,factor===2,factor===1],[factor===0,factor===2],
  [factor===1,factor<1,factor===2],[factor===2,factor===1]
 ][i]:steps[i][4].map(option=>Math.abs(parseFloat(option)-after)<1e-8);
 const ok=predictions[choice];
 $('feedback').textContent=t(ok?'✓ Верно. |✓ Correct. ':'Сравни прогноз с показанием. |Compare your prediction with the reading. ')+t(steps[i][5]);
 $('again').hidden=false;
 if(ok){
  done.add(i);update();try{localStorage.setItem(key,JSON.stringify([...done]))}catch{}
  $('forward').hidden=false;
  $('forward').textContent=i+1<steps.length?t('Дальше →|Next →'):$('exit').textContent
 }
};
$('again').onclick=()=>open(i);
$('forward').onclick=()=>i+1<steps.length?open(i+1):location.assign($('exit').href);
$('pick').onchange=e=>open(+e.target.value);
open(steps.findIndex((_,k)=>!done.has(k))<0?0:steps.findIndex((_,k)=>!done.has(k)),false);

// Shared sandbox. R1 includes the winding resistance. S2 is a series
// disconnect in parallel mode, and a bypass across R2 in series mode.
const free=document.createElement('details');
free.id='sandbox';
free.open=location.hash==='#sandbox';
$('ohm').querySelector('.lesson-grid').after(free);
const control=(id,name,items,initial)=>'<label>'+name+'<select id="'+id+'">'+items.map(([v,n])=>'<option value="'+v+'" '+(v===initial?'selected':'')+'>'+n+'</option>').join('')+'</select></label>';
const values=(id,unit,arr,val)=>control(id,id,arr.map(n=>[n,num(n)+' '+unit]),val);
free.innerHTML='<summary>'+t('Свободный опыт · собери свою цепь|Open lab · build a circuit')+'</summary>'+
 '<p>'+t('Меняй по одному параметру. Следи за током в каждой ветви и полем в центре одного витка радиусом 2 см. Виток входит в R1. Показан установившийся режим.|Change one setting at a time. Watch branch currents and the field at the centre of one turn of radius 2 cm included in R1. Readings are steady-state.')+'</p>'+
 '<div class="choices">'+control('layout',t('Схема|Circuit'),[[0,t('Параллельно|Parallel')],[1,t('Последовательно|Series')]],0)+
 values('U','V',[-12,0,3,6,12,24,36,240,380],6)+values('R1','Ω',[1,2,3,6,12,24,48,100,1000],3)+values('R2','Ω',[1,2,3,6,12,24,48,100,1000],6)+'</div>'+
 '<div class="choices"><button id="mainKey"></button><button id="secondKey"></button></div>'+
 '<div class="meter"><svg id="freeDiagram" viewBox="0 0 336 192" aria-hidden="true"></svg><output id="data"></output></div><p id="explainFree"></p>';
let enabled=true,second=true;
function sandbox(){
 const series=+$('layout').value,u=+$('U').value,r=+$('R1').value,r2=+$('R2').value;
 const parts=[['source','V','p','0',u],['S1','S','p','a',enabled],
  ['R1','R','a',series?'b':'0',r],['R2','R','b','0',r2],
  series?['S2','S','b','0',!second]:['S2','S','a','b',second]];
 const result=solve(parts),a=result.branches.get('R1'),b=result.branches.get('R2'),total=result.branches.get('S1').i;
 const fmt=v=>v.toLocaleString(ru?'ru':'en',{maximumSignificantDigits:5});
 const key=(id,on,yes,no)=>{
  $(id).textContent=t(on?yes:no);$(id).setAttribute('aria-pressed',String(on))
 };
 key('mainKey',enabled,'Отключить источник|Disconnect supply','Подключить источник|Connect supply');
 key('secondKey',second,'Убрать R2|Remove R2','Вернуть R2|Restore R2');
 const segment=(d,i)=>line(d)+(!i?'':line(d,'flow '+(i<0?'back':'')));
 const R=(x,y,id)=>'<rect x="'+(x-25)+'" y="'+(y-14)+'" width="50" height="28" rx="5"/>'+label(x,y+5,id);
 let art=segment('M35 85V40H68M108 40H132M282 40H306V158H35V107',total)+line('M16 85H54 M25 107H45')+label(67,100,u+' V')+line('M68 40L108 '+(enabled?40:16));
 if(series){
  art+=segment('M132 40H282',total)+R(154,40,'R1');
  if(second)art+=R(238,40,'R2');
 }else{
  art+=segment('M132 40H282',a.i)+R(207,40,'R1');
  if(second)art+=segment('M132 40V111H282V40',b.i)+R(207,111,'R2');
 }
 $('freeDiagram').innerHTML=art;
 const B=fieldAt('loop',.02,[a.i])*1e6;
 $('data').textContent='I = '+fmt(total)+' A   ·   P = '+fmt(a.p+b.p)+' W\nR1   '+fmt(a.u)+' V   '+fmt(a.i)+' A\nR2   '+fmt(b.u)+' V   '+fmt(b.i)+' A\nB₁ = '+fmt(B)+' µT';
 $('explainFree').textContent=t(!enabled?'Цепь разомкнута. Напряжение на ключе |Open circuit. Switch voltage ':!second?'Остался один резистор. Ток |One resistor left. Current ':series?'Через оба резистора идёт один ток. Сумма падений напряжения |One current through both resistors. Voltage drops add to ':'Напряжение на ветвях одинаковое. Сумма токов |Both branches have equal voltage. Currents add to ')+(!enabled?fmt(result.drop('p','a'))+' V':second&&series?fmt(a.u+b.u)+' V':fmt(total)+' A')+'. '+t('Знак B показывает направление. Только компьютерная модель.|The sign of B indicates direction. Simulation only.');
}
$('mainKey').onclick=()=>{enabled=!enabled;sandbox()};
$('secondKey').onclick=()=>{second=!second;sandbox()};
free.onchange=sandbox;
sandbox();

if(free.open)free.scrollIntoView();
