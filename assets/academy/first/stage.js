import {course} from './course.js?v=parts2';
import {pairs,join,measure} from './loop.js?v=engine1';
const ru=document.documentElement.lang==='ru',T=(a,b)=>ru?a:b,data=course(T);
const get=id=>document.getElementById(id),root=get('first'),old=get('regular');
const make=(p,t,label='',cls='')=>{const e=document.createElement(t);e.className=cls;e.textContent=label;p.append(e);return e};
const btn=(p,label,work,cls)=>{const b=make(p,'button',label,cls);b.type='button';b.onclick=work;return b};
const go=(p,label,url)=>{const a=make(p,'a',label);a.href=url;return a};
const names=T(['Батарейка','Выключатель','Лампа'],['Battery','Switch','Lamp']);
const brief=T(['Источник энергии · 3 В','Управляет путём тока','Свет и тепло · модель 3 Ом'],['Energy source · 3 V','Controls the current path','Light and heat · 3 Ω model']);
const short=T(['Заряд','Детали','Провода','Ток'],['Charge','Parts','Wires','Current']);
const coords=[[64,91],[168,49],[274,49],[378,91],[378,203],[64,203]];
const routes=['M64 91V49H168','M274 49H378V91','M378 203V255H64V203'];
let step=0,passed=new Set(),key='vq.first.v1',timer,frame;
try{
 const saved=JSON.parse(localStorage.getItem(key));
 if(saved&&Array.isArray(saved.done)){passed=new Set(saved.done.filter(i=>Number.isInteger(i)&&i>=0&&i<4));if(data[saved.step])step=saved.step}
}catch{}
function save(){try{localStorage.setItem(key,JSON.stringify({step,done:[...passed]}))}catch{}}
const top=make(root,'div','','f-top'),progress=make(top,'b');
go(top,T('Все опыты →','All labs →'),'#current');
const nav=make(root,'nav');nav.setAttribute('aria-label',T('Шаги урока','Lesson steps'));
const tabs=short.map((v,i)=>btn(nav,v,()=>open(i)));
const title=make(root,'h2'),layout=make(root,'div','','f-layout'),media=make(layout,'div','','f-media');
const movie=make(media,'video');movie.controls=true;movie.playsInline=true;movie.preload='metadata';
const sub=make(media,'small',T('18 секунд · можно смотреть без звука','18 seconds · on-screen explanations'));
const lead=make(media,'p'),lab=make(layout,'div','','f-lab'),task=make(lab,'p','','f-task');
const work=make(lab,'div'),feedback=make(lab,'p','','f-msg');feedback.setAttribute('role','status');
const actions=make(lab,'div','','f-actions');
const next=btn(actions,'',()=>{if(step<3)open(step+1);else location.href='schematics/'},'f-primary');
btn(actions,T('Повторить','Retry'),()=>open(step,false));
const foot=make(root,'div','','f-top');
go(foot,T('Чтение схем →','Read circuits →'),'schematics/');
go(foot,T('Лаборатория электричества','Electricity workbench'),'electricity/');
const reset=btn(foot,T('С начала урока','From the start'),()=>open(0));
function paint(){
 progress.textContent=T('Первые шаги','First steps')+' · '+passed.size+' / 4';
 tabs.forEach((e,i)=>{e.textContent=(passed.has(i)?'✓ ':i+1+' ')+short[i];e.setAttribute('aria-pressed',step===i)});
}
function message(t){feedback.textContent=t}
function success(){
 passed.add(step);save();paint();message('✓ '+data[step][3]);next.disabled=false
}
function stop(){
 cancelAnimationFrame(frame);clearInterval(timer);movie.pause();
}
function open(i,scroll=true){
 stop();step=i;save();paint();work.replaceChildren();message('');next.disabled=true;
 title.textContent=data[i][0];lead.textContent=data[i][1];task.textContent=data[i][2];
 movie.src='/assets/academy/films/current-'+(i+1)+'-'+(ru?'ru':'en')+'.mp4'+(ru?'?voice=ru2':'')+'#t=0.01';
 movie.setAttribute('aria-label',title.textContent);
 next.textContent=i<3?T('Дальше →','Next →'):T('Научиться читать схемы →','Read circuit diagrams →');
 if(i===0)micro();else circuit(i);
 if(scroll)root.scrollIntoView({block:'start'})
}
function micro(){
 const box=make(work,'div','','f-panel');
 const canvas=make(box,'canvas');canvas.width=840;canvas.height=396;
 canvas.setAttribute('role','img');canvas.setAttribute('aria-label',T('Электроны движутся вокруг ионов меди в обе стороны','Electrons move both ways around copper ions'));
 const ctx=canvas.getContext('2d');ctx.scale(2,2);
 let t=0,prev=0,running=false,started=false;
 function draw(){
  ctx.clearRect(0,0,420,198);ctx.fillStyle='#713e39';ctx.fillRect(12,37,396,131);
  function dot(x,y,c,sign,r){
   ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();ctx.fillStyle='#171637';
   ctx.font='bold 16px system-ui';ctx.textAlign='center';ctx.fillText(sign,x,y+5)
  }
  for(let j=0;j<3;j++)for(let n=0;n<8;n++)dot(35+50*n,55+47*j,'#ffab74','+',13);
  for(let j=0;j<2;j++)for(let n=0;n<8;n++){
   const x=30+49*n+Math.sin(t*2.6+n*4)*18,y=78+j*47+8*Math.cos(t*4+n*3);
   dot(j?420-x:x,y,'#7ef4d6','−',9)
  }
  ctx.fillStyle='white';ctx.fillRect(209,30,2,148);
  ctx.font='bold 16px system-ui';ctx.fillText(T('Сечение провода','Wire cross-section'),210,20);
  ctx.fillStyle='#7ef4d6';ctx.fillText(T('− электроны','− electrons'),106,193);
  ctx.fillStyle='#ffab74';ctx.fillText(T('+ ионы меди','+ copper ions'),310,193)
 }
 function tick(now){if(!running)return;t+=Math.min(50,now-prev)/1000;prev=now;draw();frame=requestAnimationFrame(tick)}
 draw();
 const play=btn(work,T('Запустить движение','Start motion'),()=>{
  started=true;running=!running;cancelAnimationFrame(frame);
  if(running){prev=performance.now();frame=requestAnimationFrame(tick)}
  play.textContent=running?T('Пауза','Pause'):T('Продолжить движение','Resume motion')
 },'f-primary');
 make(work,'p',T('Провод не подключён. Что происходит с зарядом?','This wire is disconnected. What happens to charge?'));
 T(['Уходит вправо','В среднем потоки равны','Все частицы стоят'],['Flows right','Both flows balance','Particles stand still']).forEach((label,i)=>btn(work,label,()=>{
  if(!started)return message(T('Сначала запусти движение.','Start the motion first.'));
  if(i===1){running=false;play.textContent=T('Продолжить движение','Resume motion');success()}
  else message(i===0?T('Посмотри на второй ряд. Есть и встречные пересечения.','Watch the other row. There are also crossings the other way.'):T('Даже без батарейки электроны движутся.','Even without the battery electrons move.'))
 }))
}
const shape=(x,y,i,lit,closed,rev)=>{
 const part=[
 '<rect x="-33" y="-47" width="66" height="94" rx="10" fill="#ffd16a"/><rect x="-33" y="-3" width="66" height="50" rx="8" fill="#c7b8ff"/><text y="-15">'+(rev?'−':'+')+'</text><text y="30">'+(rev?'+':'−')+'</text>',
 '<path d="M-52 0H-30M30 0H54 M-30 0L30 '+(closed?0:-26)+'" stroke="#7ceccd" stroke-width="7"/><circle cx="-30" r="7" fill="#7ceccd"/><circle cx="30" r="7" fill="#7ceccd"/>',
 (lit?'<circle r="55" fill="#ffd37533"/>':'')+'<circle r="37" stroke="#fff" stroke-width="4" fill="'+(lit?'#ffd169':'#403876')+'"/><path d="M-25 -25L25 25M-25 25L25 -25" stroke="'+(lit?'#251c46':'#fff')+'" stroke-width="4"/>'
 ];
 return '<g transform="translate('+x+' '+y+')" fill="#201844" font-size="26" font-weight="700" text-anchor="middle">'+part[i]+'</g>'
};
function circuit(stage){
 let placed=[false,false,false].map(()=>stage>1),wires=[false,false,false].map(()=>stage>2);
 let closed=stage>2,reverse=false,view=false,seen=false,flipped=false,seconds=0,selected=null,moving=null;
 const tray=make(work,'div','','f-tray');
 const panel=make(work,'div','','f-panel'),svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 442 302');panel.append(svg);
 const meters=make(panel,'div','','f-meters'),bar=make(work,'div','','f-bar');
 const partBtns=[];
 if(stage===1)names.forEach((v,i)=>{
  const b=btn(tray,'',()=>select('item',i));
  b.innerHTML='<svg viewBox="0 0 120 104" aria-hidden="true">'+shape(60,53,i,false,false,false)+'</svg>'+v;
  b.dataset.item=i;partBtns.push(b)
 });
 let power,change,clock,quiz;
 if(stage===1){
  power=btn(bar,T('Запустить','Start'),toggle,'f-primary f-run');
  power.setAttribute('aria-pressed','false');
  meters.setAttribute('role','status')
 }
 if(stage===2){
  power=btn(bar,T('Замкнуть ключ','Close switch'),toggle,'f-primary');
  btn(bar,T('Убрать провода','Remove wires'),()=>{wires.fill(false);closed=false;selected=null;message('');draw()})
 }
 if(stage===3){
  change=btn(bar,T('Показать ток','Show current'),()=>{view=!view;seen=true;draw();guide()});
  btn(bar,T('Перевернуть батарейку','Reverse battery'),()=>{reverse=!reverse;flipped=true;draw();guide()});
  clock=btn(bar,T('Измерить за 3 с','Measure over 3 s'),()=>{
   clock.disabled=true;seconds=0;draw();clearInterval(timer);quiz.hidden=true;message(T('Измеряем заряд…','Measuring charge…'));
   change.disabled=true;bar.children[1].disabled=true;
   timer=setInterval(()=>{seconds++;draw();if(seconds===3){clearInterval(timer);change.disabled=false;bar.children[1].disabled=false;clock.disabled=false;quiz.hidden=false;message('')}},1000)
  },'f-primary');
  quiz=make(work,'div');quiz.hidden=true;
  make(quiz,'p',T('Прошло 3 Кл за 3 с. Какова сила тока?','3 C passed in 3 s. What was the current?'));
  for(const n of [3,1,9])btn(quiz,n+' A',()=>n===1?success():message(T('Раздели заряд на число секунд. Сколько приходится на одну секунду?','Divide charge by elapsed seconds. How much passed per second?')));
  guide()
 }
 function guide(){
  clock.disabled=!seen||!flipped||seconds>0&&seconds<3;
  if(seconds===3)return;
  message(!seen?T('Сейчас показаны электроны. Включи вид «Ток».','You see electrons. Switch to current.'):!flipped?T('Теперь поменяй полюса батарейки.','Now reverse the battery terminals.'):T('Теперь измерь заряд за 3 секунды.','Now measure charge over 3 seconds.'))
 }
 function toggle(){
  if(stage===1&&!placed.every(Boolean)){
   message(T('Добавь на схему ещё детали. ','Add the remaining parts. ')+names.filter((_,i)=>!placed[i]).join(', '));return
  }
  if(stage!==1&&stage!==2)return;
  if(!wires.every(Boolean))return message(T('Сначала соедини все три пары контактов.','Connect all three pairs first.'));
  closed=!closed;draw();
  if(closed)success();else message(T('Цепь прервана. Ток исчез, напряжение батарейки осталось.','The path is broken. Current stopped but battery voltage remains.'))
 }
 function select(type,i){
  if(type==='item'||type==='slot'){
   if(placed[i])return;
   placed[i]=true;selected=null;
   const ready=placed.every(Boolean);
   if(ready)wires.fill(true);
   draw();
   message(ready?T('Все детали соединены. Нажми «Запустить» или на выключатель в схеме.','All parts connected. Press Start or tap the switch in the diagram.'):names[i]+' · '+brief[i]);
   return
  }
  if(type==='terminal'){
   if(selected===null){
    if(wires[Math.floor(i/2)]){wires[Math.floor(i/2)]=false;closed=false;message(T('Провод снят.','Wire removed.'));draw();return}
    selected=i;message(T('Выбери второй контакт.','Select the second terminal.'));draw();return
   }
   if(selected===i){selected=null;message('');draw();return}
   if((selected===0&&i===5)||(selected===5&&i===0))return message(T('Это два полюса батарейки. Прямое соединение обошло бы лампу и создало короткое замыкание. Выбери контакт другой детали.','Those are the battery terminals. A direct wire would bypass the lamp and create a short circuit. Choose another component.'));
   if(!join(wires,selected,i))return message(T('В этой схеме соедини контакты вдоль одной пунктирной линии.','In this diagram follow one dashed path between two terminals.'));
   selected=null;draw();
   if(wires.every(Boolean))message(T('Провода на месте. На разомкнутом ключе 3 В, ток равен нулю. Замкни ключ.','All wires are in place. There are 3 V across the open switch and zero current. Close the switch.'));
   else message(T('Соединено проводов','Wires connected')+' · '+wires.filter(Boolean).length+' / 3')
  }
 }
 function draw(){
  const m=measure(wires,closed,reverse,seconds);
  partBtns.forEach((b,i)=>{b.disabled=placed[i];b.setAttribute('aria-pressed',selected===i)});
  let html=routes.map((d,i)=>'<path d="'+d+'" stroke="'+(wires[i]?'#a3e9dd':'#9297bd')+'" stroke-width="'+(wires[i]?7:3)+'" fill="none" '+(wires[i]?'':'stroke-dasharray="7 8"')+'/>').join('');
  [[64,147],[220,49],[378,147]].forEach(([x,y],i)=>{
   const label=names[i],clickable=(stage===1||stage===2)&&i===1;
   if(placed[i])html+='<g '+(clickable?'data-toggle="1" tabindex="0" role="button" aria-label="'+(closed?T('Разомкнуть','Open switch'):T('Замкнуть','Close switch'))+'"':'')+'>'+shape(x,y,i,m.i,closed,reverse)+(clickable?(stage===1?'<rect x="135" y="0" width="172" height="102" fill="transparent"/>':'<rect x="182" y="10" width="76" height="80" fill="transparent"/>'):'')+'</g>';
   else html+='<g data-slot="'+i+'" tabindex="0" role="button" aria-label="'+label+'"><rect x="'+(x-(i===1?84:60))+'" y="'+(y-45)+'" width="'+(i===1?168:120)+'" height="90" rx="12" fill="#302c58" stroke="#bbaff3" stroke-width="2" stroke-dasharray="6 5"/><text text-anchor="middle" x="'+x+'" y="'+(y+6)+'" font-size="17" fill="#f3efff">'+label+'</text></g>'
  });
  const base=html;html='';
  if(stage>=2||placed.every(Boolean)){
   html+='<path d="M64 91v10M64 194v9M378 91v19M378 184v19" stroke="#b8d3e8" stroke-width="6"/>';
   if(stage===2)coords.forEach(([x,y],i)=>{
    html+='<g data-terminal="'+i+'" role="button" tabindex="0" aria-label="'+T('Контакт ','Terminal ')+(i+1)+'"><circle cx="'+x+'" cy="'+y+'" r="29" fill="transparent"/><circle cx="'+x+'" cy="'+y+'" r="14" fill="'+(selected===i?'#ffcc70':wires[Math.floor(i/2)]?'#7ef4d6':'#f3eeff')+'"/><text x="'+x+'" y="'+(y+6)+'" font-weight="bold" font-size="16" text-anchor="middle" fill="#191637">'+(i+1)+'</text></g>'
   })
  }
  const contacts=html;html=base;
  if(m.i){
   const right=view!==reverse,col=view?'#ffcb69':'#78efd6';
   html+='<g fill="'+col+'" font-size="20" text-anchor="middle"><text x="221" y="126">'+(view?T('Ток','Current'):T('Электроны','Electrons'))+'</text><text x="221" y="179" font-size="50">'+(right?'⟶':'⟵')+'</text><text x="221" y="216">3 V · 3 Ω</text></g>';
   for(const [i,d] of routes.entries())html+='<path class="f-flow '+(right?'':'f-rev')+'" d="'+d+'" stroke="'+col+'" stroke-width="10" stroke-linecap="round" fill="none" stroke-dasharray="1 35" pointer-events="none"/>'
  }
  const focus=svg.contains(document.activeElement)?document.activeElement:null;
  svg.innerHTML=html+contacts;
  if(focus){for(const a of ['slot','terminal','toggle'])if(focus.dataset[a]!=null)svg.querySelector('[data-'+a+'="'+focus.dataset[a]+'"]')?.focus({preventScroll:true})}
  meters.textContent=stage===1&&!m.complete?T('Установлено ','Placed ')+placed.filter(Boolean).length+' / 3':stage<=2?'3 V   ·   '+Math.abs(m.i)+' A   ·   '+m.watts+' W':seconds+' s   ·   '+m.charge+' '+T('Кл','C');
  if(stage===1){
   power.disabled=!m.complete;power.setAttribute('aria-pressed',closed);
   power.textContent=closed?T('Выключить','Switch off'):T('Запустить','Start')+(m.complete?'':' · '+placed.filter(Boolean).length+'/3');
   if(m.complete){
    const hint=document.createElementNS(svg.namespaceURI,'text');
    hint.setAttribute('x','221');hint.setAttribute('y','84');hint.setAttribute('text-anchor','middle');
    hint.setAttribute('fill','#ffce6e');hint.setAttribute('font-size','19');hint.setAttribute('pointer-events','none');
    hint.textContent=closed?T('Включено','On'):T('Нажми на ключ','Tap switch');svg.append(hint)
   }
  }else if(power)power.textContent=closed?T('Разомкнуть ключ','Open switch'):T('Замкнуть ключ','Close switch');
  if(change)change.textContent=view?T('Показать электроны','Show electrons'):T('Показать ток','Show current')
 }
 const target=node=>node?.closest('[data-terminal],[data-item],[data-slot],[data-toggle]');
 function activate(t){
  if(!t)return;
  if(t.dataset.toggle)return toggle();
  for(const k of ['terminal','slot','item'])if(t.dataset[k]!=null)return select(k,+t.dataset[k])
 }
 svg.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();activate(target(e.target))}};
 svg.onclick=e=>activate(target(e.target));
 if(stage>=1)make(work,'small',T('Учебная модель. Лампа заменена сопротивлением 3 Ом, провода и ключ идеальные. Маркеры показывают направление, их скорость условная.','Teaching model. The lamp is a fixed 3 Ω load with ideal wires and switch. Markers show direction, not actual speed.'));
 const ghost=make(work,'div','','f-ghost');ghost.hidden=true;ghost.setAttribute('aria-hidden','true');
 function down(e){
  const a=target(e.target);
  if(!a||a.disabled||!e.isPrimary||e.button!==0||!(a.dataset.item!=null||a.dataset.terminal!=null))return;
  moving={a,x:e.clientX,y:e.clientY,id:e.pointerId,drag:false};
  a.setPointerCapture(e.pointerId)
 }
 function move(e){
  if(!moving||moving.id!==e.pointerId)return;
  if(!moving.drag&&Math.hypot(e.clientX-moving.x,e.clientY-moving.y)<7)return;
  moving.drag=true;
  if(moving.a.dataset.item!=null){
   panel.classList.add('f-target');
   ghost.hidden=false;ghost.textContent=names[+moving.a.dataset.item];ghost.style.left=e.clientX+'px';ghost.style.top=e.clientY+'px'
  }else{
   const line=svg.querySelector('.f-lead')||document.createElementNS(svg.namespaceURI,'line');
   const [x,y]=coords[+moving.a.dataset.terminal],point=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
   for(const [a,v] of Object.entries({x1:x,y1:y,x2:point.x,y2:point.y,class:'f-lead'}))line.setAttribute(a,v);
   svg.append(line)
  }
 }
 function finish(e){
  if(!moving||moving.id!==e.pointerId)return;
  const {a,drag}=moving;moving=null;ghost.hidden=true;panel.classList.remove('f-target');svg.querySelector('.f-lead')?.remove();
  if(!drag||e.type==='pointercancel')return;
  if(a.hasPointerCapture(e.pointerId))a.releasePointerCapture(e.pointerId);
  const b=target(document.elementFromPoint(e.clientX,e.clientY));
  const type=a.dataset.item!=null?'item':'terminal';
  if(type==='item'){
   const rect=panel.getBoundingClientRect(),pad=22;
   if(e.clientX>=rect.left-pad&&e.clientX<=rect.right+pad&&e.clientY>=rect.top-pad&&e.clientY<=rect.bottom+pad)select('item',+a.dataset.item);
   else message(T('Нажми один раз на деталь — она встанет на место.','Tap a part once to install it.'))
  }else{
   selected=+a.dataset.terminal;
   if(b&&b.dataset.terminal!=null)activate(b);
   else{draw();message(T('Отпусти над нужным контактом.','Release on a terminal.'))}
  }
  const block=ev=>{if(!tray.contains(ev.target)&&!svg.contains(ev.target))return;ev.preventDefault();ev.stopPropagation();work.removeEventListener('click',block,true)};
  work.addEventListener('click',block,true);setTimeout(()=>work.removeEventListener('click',block,true),100)
 }
 for(const area of [tray,svg]){area.onpointerdown=down;area.onpointermove=move;area.onpointerup=finish;area.onpointercancel=finish}
 draw()
}
function route(){
 const first=!location.hash||location.hash==='#first'||location.hash==='#parts';
 if(location.hash==='#parts')step=1;
 old.hidden=first;root.hidden=!first;
 if(first){open(step,false);document.querySelector('.vactions a[hreflang]').hash=location.hash==='#parts'?'parts':'first';if(location.hash)root.scrollIntoView()}
 else {stop();if(location.hash==='#current')get('section').scrollIntoView()}
}
window.addEventListener('hashchange',route);route();
