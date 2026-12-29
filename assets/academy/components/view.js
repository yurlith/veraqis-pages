import {mountFilm,stopFilm} from '../electric-films/film.js?v=2';
import {lessons,labels,chapters} from './lessons.js?v=3';
const $=id=>document.getElementById(id),ru=document.documentElement.lang==='ru';
const t=s=>s.split('|')[ru?0:1]??s,f=n=>n.toLocaleString(ru?'ru':'en',{maximumFractionDigits:3});
const text=(x,y,v,c='')=>'<text x="'+x+'" y="'+y+'" class="'+c+'">'+v+'</text>';
const rect=(x,y,w,h,color,r=5)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+color+'"/>';
const path=(d,c='')=>'<path class="'+c+'" d="'+d+'"/>';
const aqua='#64e5c2',gold='#ffd077',ink='#171837',orange='#ff9f6a';
function picture(kind,m){
 let a='',out='';
 const r=(x,y,s)=>rect(x-38,y-15,76,30,orange)+text(x,y+5,s,'dark');
 if(kind.startsWith('meter')){
  const symbol=(x,y)=>'<circle cx="'+x+'" cy="'+y+'" r="21" fill="'+ink+'" stroke="'+aqua+'" stroke-width="3"/>'+text(x,y+6,m.mode);
  a=path('M87 130V89H260V130')+r(174,89,m.mode==='Ω'?'R ?':'6 Ω');
  if(m.powered&&!m.blocked)a+=path('M87 130V172H156 M190 172H260V130 M156 149V195 M190 159V185')+text(174,218,'6 V')+text(138,167,'+');
  else a+=text(174,175,t('Источник отключён|Supply isolated'));
  if(m.across)a+=path('M110 89V31H240V89','probe')+symbol(175,31);
  else a+=symbol(87,89);
  if(m.mode==='V'&&m.across){
   const dot=(x,c)=>'<circle cx="'+x+'" cy="89" r="6" fill="'+c+'" stroke="#fff" stroke-width="1.5"/>';
   a+=dot(110,m.reversed?ink:'#ed4035')+dot(240,m.reversed?'#ed4035':ink)
  }
  if(m.blocked)a+=text(174,130,t('Блокировка|Blocked'),'warn');
  out=m.blocked?t('Нет измерения|No reading'):(m.mode==='V'&&m.value>0?'+':'')+f(m.value)+' '+m.unit;
  if(kind==='meter0'&&m.mode==='V'&&m.across){
   const high=Math.abs(m.value),red=m.reversed?0:high,black=m.reversed?high:0;
   out=t('Красный − чёрный|Red − black')+'\n'+f(red)+' V − '+f(black)+' V = '+out;
  }
 }else if(kind==='pot'){
  const x=65+2.2*m.percent;
  a=path('M26 103H325')+rect(65,88,220,30,'#555680')+rect(65,88,x-65,30,aqua)+path('M'+x+' 47V83l-8 -13m8 13l8 -13','probe')+text(x,33,'U')+text(33,80,'−')+text(316,80,'+')+text(175,158,f(m.bottom)+' Ω + '+f(m.top)+' Ω')+text(175,198,'1 kΩ · 6 V');
  out='U = '+f(m.u)+' V';
 }else if(m.count){
  const n=m.count;
  function cell(x,y){return rect(x-24,y-15,48,30,aqua)+rect(x+24,y-6,4,12,gold)+text(x,y+5,'−  +','dark')}
  if(m.parallel){
   a=path('M50 51H300V175H50Z M50 102H300')+cell(175,51)+cell(175,102);
  }else{
   a=path('M31 76H319V175H31Z');
   for(let j=0;j<n;j++)a+=cell(175+(j-(n-1)/2)*68,76)
  }
  a+=r(175,175,m.ohms+' Ω')+text(175,24,n+' × '+f(1.5)+' V')+text(175,216,t('Ток элемента |Cell current ')+f(m.cellI)+' A');
  out=t('Без нагрузки |Unloaded ')+f(m.volts)+' V\n'+t('Под нагрузкой |Loaded ')+f(m.u)+' V   ·   '+f(m.i)+' A';
 }else if(m.tau){
  a=path('M35 105V46H116 M234 46H315V150H35V123 M15 105H55 M24 123H46')+text(70,120,'6 V')+r(175,150,m.ohms+' Ω');
  if(m.closed)a+=path('M116 46H234','fuselink')+path('M35 105V46H315V150H218 M132 150H35V123','dash');
  else a+=path('M116 46H144L157 36 M193 56L206 46H234','broken');
  a+=text(175,25,m.closed?t('Цепь замкнута|Closed'):t('Вставка перегорела|Blown'),'warn')+text(175,100,f(m.seconds)+' s')+rect(34,183,282,10,'#434268')+rect(34,183,282*m.h,10,m.closed?gold:orange)+text(175,216,t('Нагрев |Heating ')+f(m.h*100)+' %');
  out=f(m.initial)+' A → '+f(m.i)+' A';
 }else if(m.material){
  const w=10+7*m.area,l=90+6*m.length;
  a=text(175,28,m.material+' · '+f(m.area)+' mm²');
  for(let y of [65,128])a+=rect(32,y,l,w,m.material==='Cu'?'#ed976c':'#dae1f5')+rect(43,y+2,l-22,w-4,'#7060d3')+path('M48 '+(y+w/2)+'h'+(l-32),y===65?'dash':'dash back');
  a+=text(175,111,'2 × '+m.length+' m')+text(175,202,'R = '+f(m.series)+' Ω   ·   '+f(m.loss)+' W');
  out=t('Потери |Lead drop ')+f(m.drop)+' V\n'+t('Нагрузка |Load ')+f(m.u)+' V';
 }else if(kind==='bands'){
  a=path('M12 97H338')+rect(68,63,214,68,'#eed5ae',28);
  ['#803d19','#10101b','#dc2828','#c39728'].forEach((color,j)=>{a+=rect([96,133,170,238][j],63,15,68,color,1)});
  a+=text(175,40,t('Коричневый · чёрный|Brown · black'))+text(175,164,t('Красный · золотой|Red · gold'))+text(175,203,'±5 %');
  out=t('Твой выбор |Your choice ')+f(m.ohms)+' Ω';
 }else{
  a=path('M38 94V52H110 M240 52H312V167H38V112 M20 94H56 M29 112H47')+text(69,109,'6 V');
  if(m.closed)a+=path('M38 94V52H110 M240 52H312V167H38V112','dash');
  if(kind==='insulator'){
   a+=rect(110,39,130,26,m.closed?orange:'#8587b8')+r(175,167,'3 Ω')+text(175,122,m.closed?t('Есть ток|Current flows'):t('Разрыв|Open'));
  }else{
   a+=rect(110,31,130,42,orange)+text(175,58,f(m.ohms)+' Ω','dark');
   if(kind==='ntc')a+=path('M109 87L131 13H145','probe')+text(175,125,m.c+' °C');
   if(kind==='rating')a+=text(175,125,'P = '+f(m.p)+' W');
   if(kind==='capacity')a+=text(175,125,f(m.ah)+' Ah');
  }
  out=kind==='capacity'?f(m.i)+' A   ·   '+f(m.hours)+' h':kind==='rating'?f(m.w)+' W   ·   '+f(m.w/m.p)+' ×':'I = '+f(1000*m.i)+' mA';
 }
 $('art').innerHTML=a;$('value').textContent=out;$('art').setAttribute('aria-label',out+' '+[...$('art').querySelectorAll('text')].map(v=>v.textContent).join(' '));
}
const key='vq.parts.dc.v1',done=new Set();
try{for(const j of JSON.parse(localStorage.getItem(key)||'[]'))if(lessons[j])done.add(j)}catch{}
let index,values,model,checked;
const jump=j=>{
 const hash='#'+lessons[j][1];
 if(location.hash===hash)route();else location.hash=hash
};
function update(){
 $('progress').textContent=t('Пройдено |Completed ')+done.size+' / '+lessons.length;
 $('pick').replaceChildren(...lessons.map(([group,slug,title],j)=>new Option((done.has(j)?'✓ ':'')+(j+1)+'. '+t(title),j,false,j===index)));
 for(const [g,b] of [...$('groups').children].entries())b.setAttribute('aria-pressed',String(g===lessons[index][0]));
}
function draw(){
 const [g,slug,,,,,controls,calculate]=lessons[index];
 model=calculate(values);picture(slug,model);
 $('feedback').textContent='';checked=false;$('forward').hidden=true;
 for(const [i,el] of [...$('settings').children].entries()){
  if(slug==='meter0'&&i===3)el.hidden=model.mode!=='V'||!model.across;
  const [label,opts,unit,range]=controls[i];
  if(range)el.querySelector('b').textContent=f(values[i])+' '+unit;
  else [...el.querySelectorAll('button')].forEach((b,j)=>b.setAttribute('aria-pressed',String(opts[j]===values[i])))
 }
 if(model.mode==='V'&&!model.across)$('feedback').textContent=t('В разрыве вольтметр показывает напряжение источника с учётом полярности. Ток нагрузки равен нулю. Измерь напряжение на самой детали.|In series the voltmeter reads the supply voltage. Load current is zero. Measure across the component instead.');
 if(model.blocked)$('feedback').textContent=t(model.mode==='A'?'Амперметр создал бы путь почти без сопротивления. Поставь его в разрыв цепи.|An ammeter would create a near-zero resistance bypass. Insert it in series.':'Для измерения Ω отсоедини источник и выбери оба вывода резистора.|To measure Ω isolate the source and select both resistor terminals.')
}
function show(j){
 index=j;const [group,slug,title,info,task,why,controls]=lessons[j];update();
 const overview=$('parts-overview');
 if(overview)stopFilm(overview);
 mountFilm($('part-film'),'part-'+slug);
 $('topic').textContent=t(title);$('info').textContent=t(info);$('question').textContent=t(task);
 $('counter').textContent=t(labels[group])+' · '+(j+1)+' / '+lessons.length;
 $('settings').replaceChildren();values=[];
 controls.forEach(([label,opts,unit,range],k)=>{
  const line=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=t(label)+' ';line.append(legend);$('settings').append(line);
  values.push(range?opts[3]:opts[0]);
  if(range){
   const x=document.createElement('input');x.type='range';[x.min,x.max,x.step,x.value]=opts;x.setAttribute('aria-label',t(label));
   x.oninput=()=>{values[k]=+x.value;draw()};line.append(x);legend.append(document.createElement('b'))
  }else for(const v of opts){
   const b=document.createElement('button');b.type='button';b.textContent=(typeof v==='string'?t(v):f(v))+' '+unit;
   b.onclick=()=>{values[k]=v;draw()};line.append(b)
  }
 });
 draw();
}
$('checkPart').onclick=()=>{
 const l=lessons[index];
 if(model.blocked||checked)return;
 if(model.mode==='V'&&!model.across&&index===15)return;
 if(!l[8](model)){
  $('feedback').textContent=t(hints[index]);return
 }
 done.add(index);checked=true;update();
 try{localStorage.setItem(key,JSON.stringify([...done]))}catch{}
 $('feedback').textContent='✓ '+t(l[5]);$('forward').hidden=false;
 $('forward').textContent=index<lessons.length-1?t('Следующий опыт →|Next experiment →'):t('К началу курса|Course overview');
};
$('forward').onclick=()=>{if(index<lessons.length-1)jump(index+1);else location.assign('../')};
$('pick').onchange=e=>jump(+e.target.value);$('again').onclick=()=>show(index);
labels.forEach((label,k)=>{
 const b=document.createElement('button');b.textContent=t(label);b.onclick=()=>jump(lessons.findIndex(l=>l[0]===k));$('groups').append(b)
});
function route(){
 const hash=location.hash.slice(1);
 let j=lessons.findIndex(([g,id])=>id===hash||chapters[g]===hash);
 if(j<0)j=lessons.findIndex((l,k)=>!done.has(k));show(Math.max(j,0));
 const language=document.querySelector('.vactions a[hreflang]');
 if(language)language.hash=lessons[index][1];
}
const hints=[
 '20 мА = 0,02 А. Раздели 6 на 0,02.|20 mA = 0.02 A. Divide 6 by 0.02.',
 'Первые две цифры дают 10. Умножь на 100.|The first digits give 10. Multiply by 100.',
 '1,5 В составляет четверть напряжения питания.|1.5 V is one quarter of the supply.',
 'Увеличь температуру и следи за миллиамперами.|Increase temperature and watch milliamperes.',
 'Удвой 0,36 Вт и найди ближайший номинал сверху.|Double 0.36 W and find the next rating up.',
 'Нужен материал со свободными носителями заряда.|Choose a material with mobile charges.',
 'Уменьшай длину. Следи за напряжением на нагрузке.|Reduce length. Watch the load voltage.',
 'Выбери Al. Увеличивай сечение по одному шагу от 1 мм².|Choose Al. Increase the area one step at a time from 1 mm².',
 'Сложи напряжения по 1,5 В.|Add the 1.5 V contributions.',
 'Требуется потерять 1 В внутри батареи. При 1 Ом это ток 1 А.|The battery must drop 1 V internally. At 1 Ω that takes 1 A.',
 'При последовательном соединении весь ток идёт через оба элемента.|In series the full current passes through both cells.',
 'Умножь 0,5 А на четыре часа.|Multiply 0.5 A by four hours.',
 'Чем меньше сопротивление, тем быстрее нагревается вставка.|Lower resistance heats the link faster.',
 'Найди границу между последним целым и первым перегоревшим состоянием.|Find the boundary between the last intact and first blown state.',
 'Сравни нагрев двух вставок за 0,5 с.|Compare both links after 0.5 s.',
 'Выбери V, подключи к выводам нагрузки и включи питание.|Select V, connect across the load and turn the supply on.',
 'Выбери А, поставь прибор в разрыв и затем включи виртуальный источник.|Select A, insert in series, then enable the simulated source.',
 'Убери источник. Выбери Ω и оба вывода.|Isolate the source. Select Ω and both terminals.'
];
$('parts-overview')?.addEventListener('toggle',e=>{if(!e.currentTarget.open)stopFilm(e.currentTarget)});
window.addEventListener('hashchange',()=>{route();$('counter').scrollIntoView({block:'start'})});route();

