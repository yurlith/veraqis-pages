import {bench} from '../electronics/engine.js';
const {initial,protect,mag,deck,charge}=bench;
import {lessons} from './lessons.js';
import {diagram,scope} from './draw.js';
const ru=document.documentElement.lang==='ru',T=(r,e)=>ru?r:e;
const F=n=>Number(n.toFixed(3)).toLocaleString(ru?'ru':'en',{maximumFractionDigits:3});
const el=(parent,tag,txt='',cls='')=>{const x=document.createElement(tag);parent.append(x);x.className=cls;x.textContent=txt;return x};
const row=(p,c='row')=>el(p,'div','',c);
const button=(p,t,fn)=>{const b=el(p,'button',t);b.type='button';b.onclick=fn;return b};
const picker=(p,label,items,index,fn)=>{
 const x=el(el(p,'label',label),'select');items.forEach(v=>el(x,'option',v));
 x.selectedIndex=index;x.onchange=()=>fn(x.selectedIndex);return x
};
function slider(p,label,min,max,step,val,unit,fn){
 const l=el(p,'label',label+' '),o=el(l,'b'),x=el(l,'input');x.type='range';x.min=min;x.max=max;x.step=step;x.value=val;
 const sync=()=>o.textContent=F(+x.value)+' '+unit;sync();x.oninput=()=>{sync();fn(+x.value)};return x
}
const tasks=lessons(T),root=document.getElementById('bench');root.replaceChildren();
el(root,'p',T('Размыкай ключи, меняй нагрузку и смотри, что покажут приборы. Всё происходит в браузере. Никогда не повторяй эти опыты с настоящей электросетью.','Open a switch, change the load and measure the result. Everything runs in the browser. Never try these experiments on live mains.'),'intro');
let idx=0,s,done=new Set(),probe=0;
try{done=new Set(JSON.parse(localStorage.getItem('vq.electric.1')||'[]').filter(n=>tasks[n]))}catch{}
const task=row(root,'lesson'),nav=row(task,'nav');
const pick=picker(nav,T('Опыт','Experiment'),tasks.map(([t],k)=>(k+1)+' · '+t),0,i=>start(i));
const progress=el(nav,'b');
const question=el(task,'p'),stage=row(root,'grid'),left=row(stage,'bench-left'),right=row(stage,'panel');
const board=row(left,'board'),display=row(board,'readings'),fig=row(board,'diagram'),switches=row(board,'row');
const note=el(left,'p','','note');note.setAttribute('role','status');
const instruments=row(left,'instrument'),bottom=row(left,'actions');
const feedback=el(left,'p','','feedback');feedback.setAttribute('role','status');
function start(i){
 idx=i;pick.selectedIndex=i;s={...initial(),angle:0,...structuredClone(tasks[i][1])};probe=0;question.textContent=tasks[i][2];feedback.textContent='';controls()
}
function mark(){progress.textContent=done.size+' / '+tasks.length}
button(bottom,T('Проверить опыт','Check experiment'),()=>{
 const a=protect(s),ok=s.kind===(tasks[idx][1].kind||'dc')&&tasks[idx][3](s,a)&&(idx===10||s.layout===(tasks[idx][1].layout||'parallel'));
 if(ok){done.add(idx);mark();try{localStorage.setItem('vq.electric.1',JSON.stringify([...done]))}catch{}}
 feedback.textContent=ok?'✓ '+tasks[idx][4]:T('Пока не получилось. Сверь положения ключей и параметры с заданием.','Not yet. Compare the switches and settings with the task.')
}).className='accent';
button(bottom,T('Заново','Reset'),()=>start(idx));
button(bottom,T('Следующий опыт →','Next experiment →'),()=>idx===tasks.length-1?document.getElementById('rc-bench').scrollIntoView():start(idx+1));
function controls(){
 right.replaceChildren();switches.replaceChildren();instruments.replaceChildren();mark();
 const three=s.kind==='three',ac=s.kind!=='dc';
 const mirror=row(right,"mirror");mirror.id="mirror";
 const modes=row(right,'modes');
 for(const [i,k] of ['dc','ac','three'].entries()){
  const b=button(modes,[T('Постоянный','DC'),T('Переменный','AC'),T('3 фазы','3 phases')][i],()=>{
   if(k===s.kind)return;
   s={...initial(),kind:k,layout:k==='three'?'star':'parallel',u:[12,240,380][i],angle:0,r:i?[120,120,120]:[12,24,36],on:[true,i===2,i===2]};probe=0;controls()
  });b.setAttribute('aria-pressed',s.kind===k)
 }
 const volts=three?[380,400]:ac?[12,24,36,230,240]:[12,24,36];
 el(right,'small',three?T('Между фазами · действующее','Line to line · RMS'):ac?T('Действующее напряжение','RMS voltage'):T('Напряжение источника','Source voltage'));
 const vs=row(right,'row volts');
 for(const u of volts){
  const b=button(vs,u+' V',()=>{s.u=u;for(const v of vs.children)v.setAttribute('aria-pressed',v===b);render()});b.setAttribute('aria-pressed',s.u===u)
 }
 const layouts=three?['star','delta']:['parallel','series'];
 picker(right,T('Соединение','Connection'),three?T(['Звезда Y','Треугольник Δ'],['Star Y','Delta Δ']):T(['Параллельно','Последовательно'],['Parallel','Series']),layouts.indexOf(s.layout),i=>{s.layout=layouts[i];probe=0;controls()});
 const n=three?3:2;
 for(let i=0;i<n;i++){
  button(switches,'S'+(i+1),()=>toggle(i));
  slider(right,'R'+(i+1),1,360,1,s.r[i],'Ω',v=>{s.r[i]=v;render()})
 }
 if(s.layout==='star')button(switches,'N',()=>toggle(3));
 slider(right,T('Один провод','Each lead'),.01,2,.01,s.line,'Ω',v=>{s.line=v;render()});
 if(ac){
  picker(right,T('Частота','Frequency'),['50 Hz','60 Hz'],s.f===50?0:1,i=>{s.f=i?60:50;render()});
  slider(right,T('Катушка L','Inductor L'),0,500,5,s.l,'mH',v=>{s.l=v;render()});
  slider(right,T('Конденсатор C','Capacitor C'),0,500,5,s.c,'µF',v=>{s.c=v;render()});
  el(right,'small',T('L и C стоят последовательно с каждым R. Поставь ноль, и этой детали в цепи не будет.','L and C are in series with every R. Zero bypasses the component.'))
 }
 const limits=[0,1,2,5,10,16,25];
 picker(right,T('Учебная защита','Teaching cutoff'),limits.map(v=>v?v+' A':T('Отключена','Off')),limits.indexOf(s.limit),i=>{s.limit=limits[i];render()});
 const reset=button(right,T('Сброс защиты','Reset cutoff'),()=>{s.tripped=false;render()});reset.id='trip-reset';
 button(right,T('Скачать схему ngspice','Export ngspice circuit'),()=>{
  const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([deck(s)],{type:'text/plain'}));link.download='veraqis.cir';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000)
 });
 const probes=[three?"L1 – L2 (EMF)":T('Источник','Source'),...Array.from({length:n},(_,i)=>T('Ключ S','Switch S')+(i+1)),...Array.from({length:n},(_,i)=>T('Нагрузка Z','Load Z')+(i+1))];
 if(three)probes.push('L1 – L2','L2 – L3','L3 – L1',...(s.layout==='star'?[T('Смещение нейтрали','Neutral displacement')]:[]));
 picker(instruments,T('Вольтметр','Voltmeter'),probes,probe,i=>{probe=i;render()});
 el(instruments,'output').id='voltmeter';
 el(instruments,'div','','values').id='branches';
 if(ac){
  const chart=row(instruments,'osc');chart.id='osc';
  slider(instruments,T('Метка времени','Time cursor'),0,360,1,s.angle,'°',v=>{s.angle=v;render()});
  el(instruments,'small').id='cursor';
 }
 render()
}
function toggle(i){
 if(i===3)s.neutral=!s.neutral;else s.on[i]=!s.on[i];render()
}
fig.onclick=e=>{const g=e.target.closest('[data-key]');if(g)toggle(+g.dataset.key)};
const get=id=>document.getElementById(id);
function render(){
 const a=protect(s);fig.model=a;if(s.tripped)s.wasTripped=true;
 feedback.textContent='';display.replaceChildren();fig.innerHTML=diagram(s,a,F);
 [...switches.children].forEach((b,i)=>{
  const on=i===a.n?s.neutral:s.on[i];b.setAttribute('aria-pressed',on);
  b.textContent=(i===a.n?'N':'S'+(i+1))+(on?T(' замкнут',' closed'):T(' разомкнут',' open'));
  b.disabled=!!s.tripped&&i!==a.n&&!on; if(s.tripped&&on&&i<a.n)b.textContent='S'+(i+1)+T(' отключён · снять',' tripped · clear')
 });
 get('trip-reset').disabled=!s.tripped;
 const tile=(k,v,u)=>{const d=row(display,'tile');el(d,'small',k);el(d,'b',F(v)+' '+u)};
 tile(a.three?T('Фаза источника','Source phase'):T('Источник','Supply'),mag(a.emf[0]),'V');
 tile(a.three?T('Макс. ток линии','Max line'):T('Ток','Current'),a.peak,'A');
 tile(T('Нагрузки','Loads'),Math.max(0,a.watts-a.loss),'W');
 get('mirror').textContent=F(s.u)+' V   ·   '+F(a.peak)+' A   ·   '+F(Math.max(0,a.watts-a.loss))+' W';
 const values=[s.u,...a.loads.map(b=>b.gap&&mag(b.gap)),...a.loads.map(b=>mag(b.u))];
 if(a.three){for(let i=0;i<3;i++)values.push(mag(a.drop('P'+i,'P'+(i+1)%3)));if(a.star)values.push(a.V.has('N')?mag(a.V.get('N')):null)}
 get('voltmeter').textContent=values[probe]==null?T('Точка не подключена','Floating node'):F(values[probe])+' V';
 const list=get('branches');list.replaceChildren();
 for(const [i,b] of a.loads.entries())el(list,'p','Z'+(i+1)+'   ·   '+F(mag(b.u))+' V   ·   '+F(mag(b.i))+' A   ·   '+F(mag(b.i)**2*s.r[i])+' W');
 if(a.three)el(list,'p',a.phase.map((p,i)=>'L'+(i+1)+' '+F(mag(p.i))+' A').join('  ·  ')+(a.ret?'  ·  N '+F(mag(a.ret.i))+' A':''));
 el(list,'p',T('Источник ','Supply ')+F(a.watts)+' W  ·  '+T('потери ','loss ')+F(a.loss)+' W'+(a.ac?'  ·  Q '+F(a.vars)+' var':''));
 if(a.ac){
  get('osc').innerHTML=scope(s,a,F,T);
  get('cursor').textContent=F(s.angle*1000/(360*s.f))+' ms · '+(a.three?T('Фазы источника относительно N','Source phases relative to N'):T('Напряжение и ток источника. Масштабы разные.','Supply voltage and current. Separate scales.'))
 }
 note.textContent=s.tripped?T('Защита сработала при ','Cutoff tripped at ')+F(s.tripped)+T(' А. Устрани перегрузку и нажми «Сброс защиты».',' A. Reduce the load and reset the cutoff.'):a.peak<1e-9?T('Ток не течёт. Измерь напряжение на разомкнутом ключе.','No current. Measure the voltage across an open switch.'):a.star&&!a.ret?T('Нейтраль N отключена. Напряжение в общей точке может сместиться.','N is open. The star point may move.'):!a.ac?T('Ток источника','Supply current')+' = '+s.u+' V / '+F(s.u/a.peak)+' Ω = '+F(a.peak)+' A':T('Приборы показывают действующие значения, а график — мгновенные.','Meters show RMS values. The graph shows instantaneous values.')
}
start(0);
const rc=row(root,'panel');rc.id='rc-bench';
el(rc,'h2',T('Ещё один опыт · где хранится энергия?','One more experiment · where is energy stored?'));
el(rc,'p',T('Конденсатор хранит энергию в электрическом поле. Выбери «Заряд» и продвинь время на одну постоянную времени τ. Потом выбери «Разряд». Что стало со знаком тока?','A capacitor stores energy in its electric field. Switch to charge and advance by one time constant τ. Then select discharge. What happens to the sign of current?'));
let v=0,target=0,time=0,r=1000,c=1000;
const rcControls=row(rc,'row'),rcOut=el(rc,'p','','note'),bar=el(rc,'progress'),rcText=el(rc,'p');
bar.max=12;bar.setAttribute('aria-label',T('Напряжение конденсатора','Capacitor voltage'));
function update(dt=0){
 const a=charge(v,target,r,c,dt);time+=dt;v=a.v;bar.value=v;
 rcOut.textContent='t = '+F(time)+' s  ·  τ = '+F(a.tau)+' s  ·  U = '+F(v)+' V  ·  I = '+F(1000*a.i)+' mA  ·  E = '+F(1000*a.j)+' mJ';
 rcText.textContent=target?T('Конденсатор заряжается. За время τ напряжение проходит около 63,2% пути, который остался до 12 В.','Charging. In τ the voltage closes about 63.2% of the remaining gap to 12 V.'):T('Конденсатор разряжается через резистор. Через время τ остаётся примерно 36,8% напряжения. Скачком оно не меняется.','Discharging through the resistor. After τ about 36.8% of the voltage remains. Voltage cannot jump here.');
 [...rcControls.children].slice(0,2).forEach((b,i)=>b.setAttribute('aria-pressed',i===Number(!target)))
}
button(rcControls,T('Заряд · 12 В','Charge · 12 V'),()=>{target=12;update()});
button(rcControls,T('Разряд','Discharge'),()=>{target=0;update()});
button(rcControls,'+ 0.1 s',()=>update(.1));button(rcControls,'+ τ',()=>update(r*c*1e-6));button(rcControls,T('Сброс','Reset'),()=>{time=v=target=0;update()});
slider(rc,'R',100,5000,100,r,'Ω',n=>{r=n;update()});
picker(rc,T('Ёмкость','Capacitance'),['100 µF','470 µF','1000 µF'],2,i=>{c=[100,470,1000][i];v=time=target=0;update()});update();
const more=el(root,'details');el(more,'summary',T('Формулы, проверка и ограничения','Equations, validation and limits'));
for(const t of [
 T('1 А — один кулон заряда за секунду. 1 В — один джоуль на кулон. Мощность в ваттах показывает, сколько джоулей в секунду получает нагрузка.','1 A is one coulomb per second. 1 V is one joule per coulomb. Power in watts tells how many joules a load receives per second.'),
 T('Z на схеме — вся нагрузка ветви. Для постоянного тока Z = R. Для синусоиды Z = R + j(2πfL − 1/(2πfC)), где j означает поворот на 90°. Если катушки или конденсатора нет, их слагаемое убираем. P = I²R, Q = I²X. В цепи RC τ = RC, E = CU²/2.','Z represents the branch load. For DC, Z = R. For sinusoids, Z = R + j(2πfL − 1/(2πfC)), where j represents a 90° rotation. Bypassed terms are omitted. P = I²R, Q = I²X. For RC, τ = RC and E = CU²/2.'),
 T('У каждого провода питания и у подключённой нейтрали сопротивление одинаковое. В расчёте оно учтено, а на схеме нарисована просто линия. На схеме треугольника одинаковые метки обозначают одну и ту же точку цепи. Защита размыкает все ветви, как бы ни стояли ключи S1–S3.','Each supply lead and connected neutral has the same resistance, shown as a line. Repeated delta labels mean the same node. A trip forces all branches open regardless of switch commands.'),
 T('Считает программа Spice-TS, результаты проверены в ngspice. Файл .cir описывает схему в её нынешнем состоянии. Если в ней есть C, в файл добавлена утечка 1 ТОм, она нужна для опорного расчёта. Источники и ключи здесь идеальные, режимы установившиеся, а заряд и разряд RC считаются отдельно.','Computed with Spice-TS and cross-checked with ngspice. The .cir file describes the present state. It includes a 1 TΩ leakage path across each capacitor for the reference solver. Sources and switches are ideal. Models cover steady states plus a separate RC transient.'),
 T('Симулятор не учитывает тело человека, дугу, пробой изоляции, насыщение, рост сопротивления от нагрева и настоящую времятоковую характеристику защиты. По нему нельзя выбирать проводку, рассчитывать защиту и решать, безопасно ли что-то.','No body, arcing, insulation breakdown, saturation, thermal resistance drift or real breaker trip curve is modelled. Do not use this lab to size wiring or protection or to decide whether an installation is safe.')
])el(more,'p',t);
el(more,'a','Spice-TS · MIT').href='/assets/academy/cryo/LICENSE.txt';
// Show conventional current direction. AC motion uses the same phase as the scope.
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let animate=!reduced.matches,frame=0,last=0;
const motion=button(board,'',()=>{animate=!animate;stateMotion()});
function stateMotion(){
 motion.textContent=animate?T('Пауза','Pause'):T('Пуск','Play');
 motion.setAttribute('aria-pressed',animate);
 if(animate&&!frame)frame=requestAnimationFrame(move)
}
function move(t){
 frame=0;
 if(!animate)return;
 if(t-last>=40&&fig.getBoundingClientRect().bottom>0&&fig.getBoundingClientRect().top<innerHeight){
  last=t;
  const a=fig.model;
  for(const dot of fig.querySelectorAll('.flow')){
   const [x,y]=a.loads[+dot.dataset.flow].i;
   const d=a.ac?-.135*Math.cos(t/500+Math.atan2(y,x)):t/3200;
   dot.setAttribute('cx',(((+dot.dataset.offset+.5)/3+d)%1)*dot.dataset.len)
  }
 }
 frame=requestAnimationFrame(move)
}
stateMotion();
el(board,'small',T('Точки показывают условное направление тока. При переменном токе они качаются туда и обратно. Скорость точек условная и не связана с меткой на графике.','Markers show conventional current. They oscillate for AC. Speed is illustrative and independent of the scope cursor.'));
import {copper} from './copper.js?v=films2';
copper({root,T,F,el,row,button,picker});
import {coil} from './coil-lab.js?v=films2';
coil({root,T,F,el,row,button,picker});
import {magnets} from './magnet-lab.js?v=engine1';
magnets({root,T,F,el,row,button,picker});
// One experiment at a time. The page used to be one strip of almost eleven thousand pixels.
{
 const box=document.createElement('div');root.before(box);
 const step=(id,title,...nodes)=>{const d=row(root,'');d.dataset.step=id;d.dataset.title=title;d.append(...nodes.filter(Boolean))};
 const get=q=>root.querySelector(q),plan=[...root.children].filter(e=>e.matches('details'));
 get('.physics-links')?.remove();
 step('circuit',T('Цепи и три фазы','Circuits and three phases'),get('.intro'),task,stage);
 step('copper',T('Нагрев провода','Heat in a wire'),get('#heat'));
 step('capacitor',T('Конденсатор','Capacitor'),get('#rc-bench'));
 step('winding',T('Катушка','Coil'),get('#coil'));
 step('motors',T('Поле и двигатель','Field and motor'),get('#magnets'));
 step('formulas',T('Формулы','Formulas'),...plan);
 const l=document.createElement('link');l.rel='stylesheet';l.href='/assets/steps.css';document.head.append(l);
 import('../../steps.js').then(m=>m.steps(root,{after:{href:ru?'/academy/ru/electricity-zero/':'/academy/electricity-zero/',title:T('к курсу','to the course')}}));
}
