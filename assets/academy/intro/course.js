import {solve} from '../electronics/engine.js';
const ru=document.documentElement.lang==='ru',t=(r,e)=>ru?r:e,$=id=>document.getElementById(id);
const fmt=n=>Number(n.toFixed(5)).toLocaleString(ru?'ru':'en',{maximumFractionDigits:5});
const reading=$('ohm').dataset.lab==='symbols',key='vq.intro.1.'+(reading?'symbols':'numbers');
const names=[
 t('Откуда берётся напряжение?','Where does voltage come from?'),
 t('Найди нагрузку','Find the load'),
 t('Замкни ключ','Close the switch'),
 t('Пройди весь путь','Trace the path'),
 t('Поставь резистор','Insert a resistor'),
 t('Где один и тот же узел?','Find the same node'),
 t('Пересечение или контакт?','Crossing or junction?'),
 t('Две ветви','Two branches'),
 t('Измерь ток','Measure current'),
 t('Измерь напряжение','Measure voltage'),
 t('Почему погасла лампа?','Why did the lamp go dark?')
];
const skills=[t('Найти ток','Find current'),t('Найти напряжение','Find voltage'),t('Найти сопротивление','Find resistance'),t('Миллиамперы','Milliamperes'),t('Килоомы','Kilohms'),t('Два резистора подряд','Two in series'),t('Две ветви','Two in parallel'),t('Подобрать резистор','Choose a resistor')];
const topics=reading?names:skills;
let counts=topics.map(()=>0),index=0,complete=false;
try{const stored=JSON.parse(localStorage.getItem(key));if(stored?.length===counts.length&&stored.every(v=>Number.isInteger(v)&&v>=0&&v<=(reading?1:2)))counts=stored}catch{}
const target=reading?1:2,remaining=()=>counts.findIndex(n=>n<target);
function progress(){
 $('progress').textContent=t('Освоено ','Mastered ')+counts.filter(n=>n===target).length+' / '+topics.length;
 $('pick').replaceChildren(...topics.map((title,j)=>new Option((counts[j]===target?'✓ ':'')+(j+1)+'. '+title,j,false,j===index)));
}
function pass(text){
 if(complete)return;
 complete=true;
 counts[index]=Math.min(target,counts[index]+1);
 try{localStorage.setItem(key,JSON.stringify(counts))}catch{}
 progress();message('✓ '+text);
 $('forward').hidden=false;
 $('forward').textContent=counts[index]<target?t('Ещё один пример →','Another example →'):remaining()<0?$('exit').textContent:t('Следующий шаг →','Next step →');
}
function message(text){$('feedback').textContent=text}
function button(text,fn){
 const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;$('controls').append(b);return b
}
function open(n,focus=true){
 $('diagram').onclick=null;
 index=n;complete=false;progress();$('forward').hidden=true;
 $('topic').textContent=topics[n];$('controls').replaceChildren();message('');
 $('reading').textContent='';$('diagram').replaceChildren();
 $('counter').textContent=t('Шаг ','Step ')+(n+1)+' / '+topics.length;
 if(reading)symbols(n);else practice(n);
 if(focus){$('topic').focus({preventScroll:true});$('counter').scrollIntoView({block:'start'})}
}
$('pick').onchange=e=>open(+e.target.value);
$('again').onclick=()=>open(index);
$('forward').onclick=()=>{
 if(!complete)return;
 if(remaining()<0)return location.assign($('exit').href);
 const next=counts.findIndex((v,k)=>k>=index&&v<target);
 open(next<0?remaining():next)
};
const line=(d,cls='')=>'<path d="'+d+'" class="'+cls+'"/>',txt=(x,y,s)=>'<text x="'+x+'" y="'+y+'">'+s+'</text>';
const dot=(x,y,r=5)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" class="dot"/>';
const resistor=(x,y,label)=>'<rect x="'+(x-42)+'" y="'+(y-17)+'" width="84" height="34" rx="4"/>'+txt(x,y+6,label);
const lamp=(x,y,lit)=>'<circle cx="'+x+'" cy="'+y+'" r="23" class="'+(lit?'lit':'off')+'"/>'+line('M'+(x-16)+' '+(y-16)+'l32 32m0 -32l-32 32','filament');
const cell=line('M14 102H62 M26 120H50')+txt(13,90,'+')+txt(13,141,'−');
const live=d=>line(d,'flow');
function diagram(art,description){
 $('diagram').innerHTML=art;$('diagram').setAttribute('aria-label',description);
}
function symbols(n){
 const instructions=[
 [t('Две черты разной длины обозначают элемент питания. Длинная черта указывает на плюс. Источник поддерживает напряжение даже при разомкнутой цепи.','Two unequal lines represent a cell. The longer line marks positive. A source maintains voltage even with an open circuit.'),t('Нажми на источник питания.','Tap the power source.')],
 [t('Круг с крестом обозначает лампу. Она превращает электрическую энергию в свет и тепло. Такая деталь называется нагрузкой.','A circle with a cross represents a lamp. It converts electrical energy into light and heat. This makes it a load.'),t('Найди лампу на схеме.','Find the lamp in the diagram.')],
 [t('Линии схемы обозначают провода. У ключа S1 два контакта. Пока между ними зазор, непрерывного пути нет.','Lines represent wires. Switch S1 has two contacts. A gap between them breaks the path.'),t('Нажми на ключ, чтобы зажечь лампу.','Tap the switch to light the lamp.')],
 [t('Во внешней цепи условный ток идёт от плюса через нагрузку к минусу. Начни с длинной черты источника и следуй по проводу.','Conventional current in the external circuit flows from positive through the load to negative. Start at the long line and follow the wire.'),t('Выбери по порядку четыре точки от плюса до минуса.','Select the four points in order from positive to negative.')],
 [t('Прямоугольник R1 обозначает резистор. Он ограничивает ток. Для опыта считаем сопротивление лампы постоянным, 3 Ом.','A rectangle marked R1 is a resistor. It limits current. We model the lamp as a fixed 3 Ω resistance.'),t('Сравни ток без резистора и с ним. Подбери R1, чтобы ток стал вдвое меньше.','Compare the readings. Choose R1 to halve the original current.')],
 [t('Любые точки, соединённые идеальным проводом без деталей между ними, образуют один узел. При повороте провода узел не меняется.','Points joined by ideal wire without components in between form one node. Bending the wire does not change the node.'),t('Какая точка соединена с A без прохождения через деталь?','Which point connects to A without crossing a component?')],
 [t('Здесь дуга на пересечении означает, что один провод проходит над другим. Жирная точка означает электрическое соединение.','A bridge at a crossing means one wire passes over the other. A solid dot means an electrical junction.'),t('Выбери рисунок, где из A можно попасть в B по проводам.','Choose the drawing with a conducting path from A to B.')],
 [t('Обе лампы подключены к одним и тем же двум узлам. Ток может пройти по любой из двух ветвей. У каждой свой ключ.','Both lamps connect to the same two nodes. Current can flow along either branch. Each has its own switch.'),t('Оставь гореть только нижнюю лампу.','Keep only the lower lamp on.')],
 [t('Амперметр A измеряет ток через себя. Его вставляют в разрыв пути, последовательно с лампой. Его сопротивление в модели равно нулю.','An ammeter A measures the current through it. Insert it in the path in series with the lamp. Its model resistance is zero.'),t('Где поставить амперметр без обхода лампы?','Where can the ammeter go without bypassing the lamp?')],
 [t('Вольтметр V сравнивает потенциалы двух точек. Подключи его параллельно лампе. Идеальный прибор не отбирает ток.','A voltmeter V compares two potentials. Connect it across the lamp. An ideal meter draws no current.'),t('Нажми на два вывода лампы. Сначала выбери сторону, которая ближе к плюсу.','Tap both lamp terminals, starting on the side nearer positive.')],
 [t('На схеме есть источник, замкнутый ключ и исправная лампа. Проследи весь путь. Даже одного разрыва достаточно, чтобы ток исчез.','The circuit has a source, a closed switch and a working lamp. Trace the complete path. One break is enough to stop current.'),t('Найди и восстанови оборванный участок.','Find and repair the broken section.')]
 ];
 [$('info').textContent,$('question').textContent]=instructions[n];
 let on=n>=3,extra=0,lower=true,broken=n===10,probe=[],ammeter=false;
 
 let active=[];
 function point(x,y,id){
  const k=active.indexOf(id);
  return '<g data-id="'+id+'" class="hit '+(k>=0?'selected':'')+'"><circle cx="'+x+'" cy="'+y+'" r="25"/>'+txt(x,y+6,id)+'</g>'
 }
 function paint(){
  if(n===6){
   const pair=[80,260].map((x,j)=>line('M'+x+' 62V165M'+(x-55)+' 110h42'+(j?'h26':'a13 13 0 0 1 26 0')+'h42')+(j?dot(x,110,8):'')+txt(x-55,96,'A')+txt(x+16,64,'B')+point(x,201,''+(j+1))).join('');
   diagram(pair,t('1 — дуга, 2 — точка','1 bridge, 2 dot'));return
  }
  const par=n===7;
  const net=[['cell','V','p','0',3],['S1','S','p','a',on],['R1',extra?'R':'S','a',ammeter?'meter':'b',extra||true],['lamp','R','b','c',3],['return','S','c','0',!broken]];
  if(ammeter)net.push(['A','V','meter','b',0]);
  if(par)net.push(['S2','S','p','d',lower],['lamp2','R','d','0',3]);
  const m=solve(net),i=m.branches.get('lamp').i,j=par?m.branches.get('lamp2').i:0;
  const rail=par?'M38 102V28H90V64H118M166 64H267M313 64H336V215H38V120':'M38 102V46H95M149 46H290V88M290 134V202H204M146 202H38V120';
  let art=line(rail)+cell+txt(74,120,'3 V');
  if(par){
   art+=line('M90 64V155H118M166 155H267M313 155H336')+dot(90,64)+dot(336,155);
   [on,lower].forEach((closed,k)=>{
    const y=k?155:64;
    art+=line('M118 '+y+'l48 '+(closed?0:-25))+dot(118,y)+dot(166,y)+lamp(290,y,closed)+point(209,y,'S'+(k+1));
   })
  }else{
   if(i&&n!==3)art+=live(rail);
   art+=line('M95 46L149 '+(on?46:19))+dot(95,46)+dot(149,46)+lamp(290,111,!!i);
   if(!broken)art+=line('M204 202H146');
   if(n<=2){
    art+=txt(83,86,'G1')+txt(122,81,'S1')+txt(238,117,'H1');
    for(const [id,x,y] of [['G1',38,110],['S1',122,41],['H1',290,111]])art+='<rect class="tap" data-id="'+id+'" x="'+(x-36)+'" y="'+(y-34)+'" width="72" height="68"/>';
   }
   if(n===3)art+=point(44,46,'C')+point(215,46,'A')+point(290,202,'D')+point(44,202,'B');
   if(n===4)art+=(extra?resistor(215,46,extra+' Ω'):'')+txt(232,119,'3 Ω');
   if(n===5||n===9)art+=point(186,46,'A')+point(290,55,'B')+point(290,168,'C')+point(116,202,'D');
   if(n===8)art+=ammeter?point(212,46,'A'):point(212,46,'1')+line('M290 69H333V155H290','guide')+point(332,112,'2');
   if(n===9&&probe.length===2)art+=line('M264 55H207V168H264','guide')+point(207,111,'V');
   if(n===10)art+=point(211,46,'1')+point(334,111,'2')+(broken?point(175,162,'3'):'');
  }
  diagram(art,t('Схема 3 В. ','3 V circuit. ')+(on?t('Ключ замкнут','Switch closed'):t('Ключ разомкнут','Switch open'))+' · '+active.join(' → '));
  $('reading').textContent=ammeter?'A = '+fmt(m.branches.get('A').i)+' A':n===3?active.join(' → '):n===9&&probe.length===2?fmt(m.drop('b','c'))+' V':par?'I₁ = '+fmt(i)+' A   ·   I₂ = '+fmt(j)+' A':'I = '+fmt(i)+' A';
  return {i,j}
 }
 const ids=[['G1','S1','H1'],['G1','S1','H1'],['G1','S1','H1'],['A','B','C','D'],['1','3','6'],['B','C','D'],['1','2'],['S1','S2'],['1','2'],['A','B','C','D'],['1','2','3']][n];
 function choose(id){
  if(complete||!ids.includes(id))return;
  const retry=t('Проследи путь ещё раз.','Trace the path again.');
  if(n<=2){
   if(id!==['G1','H1','S1'][n])return message(id==='G1'?t('Это источник.','That is the source.'):id==='S1'?t('Это ключ.','That is the switch.'):t('Это лампа.','That is the lamp.'));
   if(n===2)on=true;paint();pass([t('Источник есть, но ключ открыт.','The source is present, but the switch is open.'),t('Лампа пока не горит. Ей нужен замкнутый путь.','The lamp needs a complete path to light.'),t('Путь замкнут. По всей цепи идёт ток 1 А.','The path is complete. Current is 1 A throughout.')][n])
  }else if(n===3){
   if(id!=='CADB'[active.length])return message(retry+' '+t('Иди от плюса через ключ и лампу.','Go from positive through the switch and lamp.'));
   active.push(id);paint();message(active.join(' → '));if(active.length===4)pass(t('Ток проходит и через обратный провод.','The return wire carries current too.'))
  }else if(n===4){
   extra=+id;const {i}=paint();
   if(i===.5)pass(t('3 Ом лампы и 3 Ом резистора вместе дают 6 Ом.','The 3 Ω lamp and 3 Ω resistor total 6 Ω.'));
   else message(t('Цель 0,5 А. Попробуй ','Target 0.5 A. Try ')+(i>.5?t('большее сопротивление.','more resistance.'):t('меньшее сопротивление.','less resistance.')))
  }else if(n===5||n===6){
   if(id===(n===5?'B':'2')){active=n===5?['A','B']:['2'];paint();pass(t('Между этими точками нет ни разрыва, ни детали.','There is no break or component between these points.'))}
   else message(n===5?t('На пути встретилась лампа.','The path crosses the lamp.'):t('Дуга проходит над другим проводом.','The bridge passes over the other wire.'))
  }else if(n===7){
   if(id==='S1')on=!on;else lower=!lower;
   const {i,j}=paint();if(!i&&j)pass(t('У нижней лампы свой замкнутый путь.','The lower lamp has its own closed path.'));else message(retry)
  }else if(n===8){
   if(id==='2')return message(t('Прибор обошёл бы лампу и замкнул источник накоротко. Симулятор не подключил его.','That would bypass the lamp and short the source. The simulator prevented the connection.'));
   ammeter=true;paint();pass(t('В этом месте проходит весь ток лампы.','All lamp current flows through this point.'))
  }else if(n===9){
   if(id!=='BC'[probe.length])return message(t('Выбери точку непосредственно у лампы. Сверху плюс.','Choose the point right beside the lamp. Positive is above.'));
   probe.push(id);active=probe;paint();message(t('Теперь второй вывод.','Now the other terminal.'));
   if(probe.length===2)pass(t('На лампе 3 В. Цепь осталась замкнутой.','The lamp has 3 V across it. The circuit stays closed.'))
  }else{
   if(id!=='3')return message(t('Здесь путь цел. Проверь обратный провод.','This section is intact. Check the return wire.'));
   broken=false;paint();pass(t('Обратный провод восстановлен. Ток снова идёт.','Return wire repaired. Current flows again.'))
  }
 }
 $('diagram').onclick=e=>choose(e.target.closest('[data-id]')?.dataset.id);
 ids.forEach(id=>button(id+(n===4?' Ω':''),()=>choose(id)));
 paint()
}
const previous=[];
const tasks=[[2,2],[3,6],[4,1],[6,3],[8,2],[12,4],[9,3],[10,5],[5,10],[12,12]];
function practice(n){
 const series=n===5,parallel=n===6,kilo=n===3||n===4;
 // Change both the givens and the answer, including after a reload.
 const id=key+'.last.'+n;
 let last=previous[n];
 try{last=JSON.parse(localStorage.getItem(id))}catch{}
 const metric=([u,r])=>n===1?u:n===2||n===7?r:u/r;
 const pool=tasks.filter(pair=>!Array.isArray(last)||metric(pair)!==metric(last));
 const pair=pool[Math.floor(Math.random()*pool.length)];
 previous[n]=pair;
 try{localStorage.setItem(id,JSON.stringify(pair))}catch{}
 const [U,base]=pair,R=base*(kilo?1000:1),r2=R;
 const calc=r=>solve([['V','V','p','0',U],['R1','R','p',series?'m':'0',r],
  ...(series||parallel?[['R2','R',series?'m':'p','0',r2]]:[])]);
 const net=calc(R),I=Number((-net.branches.get('V').i).toPrecision(10));
 const answer=[I,net.drop('p','0'),R,I*1000,I*1000,I,I,R][n];
 const unit=['A','V','Ω','mA','mA','A','A','Ω'][n];
 const hints=[
 t('Раздели напряжение на сопротивление.','Divide voltage by resistance.')+' I = U / R',
 t('Умножь ток на сопротивление.','Multiply current by resistance.')+' U = I × R',
 t('Раздели напряжение на ток.','Divide voltage by current.')+' R = U / I',
 t('Сначала найди ток в амперах, затем умножь на 1000.','Find current in amperes, then multiply by 1000.'),
 t('1 кОм = 1000 Ом. Если делить вольты на килоомы, сразу получишь миллиамперы.','1 kΩ = 1000 Ω. Volts divided by kilohms give milliamperes directly.'),
 t('Один путь. Сложи сопротивления, затем раздели напряжение на сумму.','One path. Add both resistances, then divide voltage by the sum.'),
 t('У каждой ветви полное напряжение. Найди токи обеих ветвей и сложи их.','Both branches see full voltage. Find each branch current and add them.'),
 t('Найди R = U / I. Если ток слишком большой, увеличь сопротивление.','Find R = U / I. If current is too high, increase resistance.')
 ];
 const example=['6 V / 2 Ω = 3 A','2 A × 3 Ω = 6 V','6 V / 2 A = 3 Ω','6 V / 2000 Ω = 0.003 A = 3 mA','6 V / 2 kΩ = 3 mA','6 V / (3 Ω + 3 Ω) = 1 A','6 V / 3 Ω + 6 V / 3 Ω = 4 A','6 V / 3 A = 2 Ω'];
 const first=counts[n]===0;
 $('counter').textContent+=first?t(' · С примером',' · Guided'):t(' · Самостоятельно',' · Independent');
 $('info').textContent=first?hints[n]+' '+t('Пример. ','Example. ')+(ru?example[n].replace('0.003','0,003'):example[n]):t('Теперь реши самостоятельно. На схеме новые значения.','Now solve independently using the new values.');
 $('question').textContent=[t('Какой ток идёт через резистор?','What current flows through the resistor?'),t('Какое напряжение у источника?','What is the source voltage?'),t('Сколько ом у резистора?','What is the resistance in ohms?'),t('Сколько миллиампер показывает прибор?','What is the reading in milliamperes?'),t('Найди ток в миллиамперах.','Find current in milliamperes.'),t('Какой ток проходит через оба резистора?','What current flows through both resistors?'),t('Какой ток отдаёт источник?','What total current does the source supply?'),t('Подбери сопротивление для тока ','Choose resistance for a current of ')+fmt(I)+' A.'][n];
 const rLabel=r=>n===4?fmt(r/1000)+' kΩ':fmt(r)+' Ω';
 function draw(show=false,val=R){
  const supply=!show&&n===1?'? V':U+' V',res=!show&&(n===2||n===7)?'? Ω':rLabel(val);
  const path='M38 102V49H315V190H38V120',branch='M108 49V130H282V49';
  const art=line(path)+cell+txt(68,86,supply)+(show?live(path):'')+
    (parallel?line(branch)+(show?live(branch):'')+dot(108,49)+dot(282,49)+resistor(195,130,rLabel(r2)):'')+
    resistor(series?141:195,49,res)+(series?resistor(245,49,rLabel(r2)):'');
  diagram(art,supply+' · '+res+((series||parallel)?' · '+rLabel(r2):''));
  const current=-calc(val).branches.get('V').i;
  $('reading').textContent=show?'I = '+fmt(current*(kilo?1000:1))+(kilo?' mA':' A'):n===1||n===2?'I = '+fmt(I)+' A':n===7?t('Цель ','Target ')+fmt(I)+' A':'I = ? '+unit;
 }
 draw();
 let usedHelp=false;
 const hint=()=>{usedHelp=true;message(hints[n]+' '+t('Пример. ','Example. ')+example[n])};
 function check(v){
  if(complete)return;
  if(n===7)draw(true,v);
  if(n===7?Math.abs(-calc(v).branches.get('V').i-I)>1e-7:Math.abs(v-answer)>1e-7){
   usedHelp=true;
   message(n===7?(-calc(v).branches.get('V').i>I?t('Ток слишком большой. Увеличь R.','Current too high. Increase R.'):t('Ток слишком мал. Уменьши R.','Current too low. Reduce R.')):kilo&&Math.abs(v*1000-answer)<1e-6?t('Это амперы. Умножь результат на 1000 для миллиампер.','That is in amperes. Multiply by 1000 for milliamperes.'):hints[n]);return
  }
  draw(true);
  const detail=[U+' / '+R,fmt(I)+' × '+R,U+' / '+fmt(I),U+' / '+R+' × 1000',U+' / '+fmt(R/1000),U+' / ('+R+' + '+r2+')',U+' / '+R+' + '+U+' / '+r2,U+' / '+fmt(I)][n]+' = '+fmt(answer)+' '+unit;
  if(!first&&usedHelp&&counts[n]<2){
   message('✓ '+detail+'. '+t('Для зачёта реши новый пример без подсказки.','Solve a fresh problem without help to finish.'));
   complete=true;$('forward').hidden=false;$('forward').textContent=t('Новый пример →','New problem →');return
  }
  pass(detail+'. '+(first?t('Теперь закрепи без подсказки.','Now try without help.'):t('Навык освоен.','Skill mastered.')))
 }
 if(n===7){
  const choices=[R/2,R,R*2];for(let j=2;j>0;j--){const k=Math.floor(Math.random()*(j+1));[choices[j],choices[k]]=[choices[k],choices[j]]}
  choices.forEach(r=>button(fmt(r)+' Ω',()=>check(r)))
 }else{
  const form=document.createElement('form');
  form.innerHTML='<label><input id="number" inputmode="decimal" autocomplete="off" required aria-label="'+t('Ответ в ','Answer in ')+unit+'"> '+unit+'</label><button>'+t('Проверить','Check')+'</button>';
  form.onsubmit=e=>{
   e.preventDefault();const v=$('number').value.trim().replace(',','.');
   if(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(v))return message(t('Введи число без единиц.','Enter a number without the unit.'));
   check(+v)
  };$('controls').append(form)
 }
 button(t('Подсказка','Hint'),()=>{if(!complete)hint()})
}
open(Math.max(0,remaining()),false);
