import {load,solve} from '../electronics/engine.js';
const $=id=>document.getElementById(id),box=$('trial'),step=Number($('ohm').dataset.step);
const T=(r,e)=>document.documentElement.lang==='ru'?r:e;
const node=(p,t,txt='',cls='')=>{const n=document.createElement(t);n.className=cls;n.textContent=txt;p.append(n);return n};
const btn=(p,label,fn)=>{const b=node(p,'button',label);b.type='button';b.onclick=fn;return b};
const marker='vq.measure.';
const tabs=document.querySelectorAll('#ohm nav a');
function update(){try{tabs.forEach((t,i)=>t.classList.toggle('solved',localStorage.getItem(marker+i)==='1'))}catch{}}
function result(text,ok=false){
 $('outcome').textContent=(ok?'✓ ':'')+text;
 if(ok){try{localStorage.setItem(marker+step,'1')}catch{}update()}
}
update();box.replaceChildren();
const board=node(box,'div','','meter'),display=node(board,'output'),fig=node(board,'div','','screen');
const bar=node(box,'div','','bar');
const read=txt=>{display.textContent=txt};
const svg=body=>{fig.innerHTML='<svg viewBox="0 0 360 180" aria-hidden="true">'+body+'</svg>'};
const label=(x,y,v,c='#fff')=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" text-anchor="middle" font-size="18">'+v+'</text>';
function draggable(b,onDrop){
 let drag;
 b.onpointerdown=e=>{if(e.isPrimary&&e.button===0){drag={x:e.clientX,y:e.clientY};b.setPointerCapture(e.pointerId)}};
 b.onpointermove=e=>{
  if(!drag)return;
  const x=e.clientX-drag.x,y=e.clientY-drag.y;
  if(!drag.moved&&Math.hypot(x,y)<6)return;
  drag.moved=true;b.style.transform='translate('+x+'px,'+y+'px)';b.classList.add('drag')
 };
 b.onpointercancel=()=>{drag=null;b.style.transform='';b.classList.remove('drag')};
 b.onpointerup=e=>{
  if(!drag)return;
  const moved=drag.moved;b.onpointercancel();
  if(!moved)return;
  const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-drop]');
  if(target)onDrop(target.dataset.drop);
  else result(T('Отпусти деталь над отмеченным местом.','Release over a marked target.'));
  const ignore=e=>{e.stopImmediatePropagation();b.removeEventListener('click',ignore,true)};
  b.addEventListener('click',ignore,true);setTimeout(()=>b.removeEventListener('click',ignore,true),250)
 }
}
if(step===0){
 let probes=[null,null],active=0,seen=false;
 const ends=node(board,'div','','ends');
 const names=T(['Красный щуп','Чёрный щуп'],['Red probe','Black probe']);
 const probesUI=names.map((name,i)=>{
  const b=btn(bar,name,()=>{active=i;render()});draggable(b,id=>place(i,Number(id)));return b
 });
 for(const [i,sign] of ['+','−'].entries()){
  const b=btn(ends,sign,()=>place(active,i));b.dataset.drop=i;
  b.setAttribute('aria-label',i?T('Минус','Negative'):T('Плюс','Positive'))
 }
 function place(i,j){
  probes[i]=j;active=1-i;render();
  const value=volts();
  if(value===6){seen=true;result(T('Есть +6 В. Теперь поменяй щупы местами.','You got +6 V. Now swap the probes.'))}
  else if(value===-6&&seen)result(T('Полюса батареи не менялись. Прибор теперь вычитает 6 из 0 и показывает −6 В.','The battery stayed the same. The meter now reads 0 minus 6, giving −6 V.'),true);
  else if(value===0)result(T('На одном полюсе разность равна нулю. Перенеси второй щуп на другой полюс.','Both probes are on the same terminal. Move one to the other terminal.'));
  else if(value===-6)result(T('Сейчас −6 В. Сначала получи +6 В, подключив красный к плюсу.','You have −6 V. Get +6 V first by placing red on positive.'));
  else result(T('Теперь подключи второй щуп.','Now connect the other probe.'))
 }
 const battery=solve([['V','V','p','0',6]]);
 function volts(){return probes.includes(null)?null:battery.drop(...probes.map(i=>i?'0':'p'))}
 function render(){
  const v=volts();read(v===null?'— V':(v>0?'+':v<0?'−':'')+Math.abs(v)+' V');
  svg(probes.map((j,i)=>{
   const x=i?260:100,y=j===null?85:164,X=j===null?x:(j?270:90)+(i?13:-13),c=i?'#b6c0d8':'#ff8066';
   return '<path d="M'+x+' 12 Q'+(i?365:-5)+' 90 '+X+' '+(y-24)+'" stroke="'+c+'" stroke-width="7" fill="none"/><path d="M'+X+' '+(y-24)+'v34" stroke="white" stroke-width="5"/><circle cx="'+X+'" cy="'+(y-24)+'" r="10" fill="'+c+'"/>'
  }).join(''));
  probesUI.forEach((b,i)=>b.setAttribute('aria-pressed',i===active))
 }
 btn(bar,T('Сброс','Reset'),()=>{probes=[null,null];seen=false;active=0;render();result('')});render()
}else{
 let r=step===1?3:6,closed=step===1,energy=0,time=0,selection=null;
 const slots=node(board,'div','','ends'),slot=btn(slots,'',()=>{if(selection!==null)fit(selection);else result(T('Сначала выбери резистор.','Select a resistor first.'))});
 slot.dataset.drop='r';slot.disabled=step===2;
 const components=[];
 function fit(v){
  selection=null;r=v;render();
  result(v===6?T('Сопротивление удвоилось, ток уменьшился вдвое. 6 В / 6 Ом = 1 А.','Twice the resistance gives half the current. 6 V / 6 Ω = 1 A.'):v===12?T('Получилось 0,5 А. Сопротивление слишком велико для цели 1 А.','0.5 A is too low. Reduce resistance to reach 1 A.'):T('Ток всё ещё 2 А. Увеличь сопротивление.','Still 2 A. Increase resistance.'),v===6)
 }
 function render(){
  const {i,p}=load(6,r,closed);
  read(step===1?'6 V / '+r+' Ω = '+i+' A':p+' W   ·   '+energy+' J');
  slot.textContent=r+' Ω';
  components.forEach(([b,v])=>b.setAttribute('aria-pressed',selection===v));
  const path='M143 35H42V142H317V35H217';
  svg('<path d="'+path+'" fill="none" stroke="#bdb6ea" stroke-width="5"/>'+
    (closed?'<path d="'+path+'" fill="none" class="flux rate-'+(i*2)+'" stroke="#70f4db" stroke-width="8" stroke-linecap="round" stroke-dasharray="1 22"/>':'')+
    '<rect x="11" y="63" width="65" height="51" rx="12" fill="#ffd16b"/>'+label(43,95,'6 V','#222041')+
    '<path d="M143 35L217 '+(closed?35:6)+'" stroke="#ffca6e" stroke-width="6"/>'+
    '<rect x="128" y="125" width="104" height="34" rx="8" fill="#ffaf82"/>'+label(180,149,r+' Ω','#222041')+
    label(188,93,step===1?i+' A':time+' s · '+i+' A','#78efd8'));
  if(step===2){slot.textContent=closed?T('Ключ замкнут','Closed'):T('Ключ разомкнут','Open');power.textContent=closed?T('Разомкнуть','Open switch'):T('Замкнуть','Close switch')}
 }
 let power;
 if(step===1){
  for(const v of [3,6,12]){
   const b=btn(bar,v+' Ω',()=>{selection=v;render();result(T('Нажми на жёлтый разъём под схемой.','Tap the yellow socket below the circuit.'))});
   components.push([b,v]);draggable(b,()=>fit(v))
  }
 }else{
  power=btn(bar,'',()=>{closed=!closed;render();result(closed?T('Теперь добавь секунду.','Now add one second.'):T('Ток исчез. Добавь секунду для проверки.','Current stopped. Advance one second to check.'))});
  btn(bar,'+ 1 s',()=>{
   time++;energy+=load(6,r,closed).p;render();
   if(!closed&&energy===18)result(T('За три секунды работы передано 18 Дж. После отключения мощность стала нулевой, а счётчик сохранил результат.','Three powered seconds delivered 18 J. Power fell to zero and the counter kept its reading.'),true);
   else result(energy>18?T('Энергии уже больше 18 Дж. Сбрось счётчик и остановись раньше.','Over 18 J. Reset and switch off earlier.'):energy===18?T('Цель достигнута. Разомкни ключ и добавь секунду.','Target reached. Open the switch and add a second.'):closed?T('За секунду добавилось 6 Дж.','6 J added this second.'):T('Без питания счётчик не растёт.','No source energy added.'))
  });
  btn(bar,T('Сброс','Reset'),()=>{time=energy=0;closed=false;render();result('')})
 }
 render()
}
