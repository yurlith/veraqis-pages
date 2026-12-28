import {MNAAssembler,VoltageSource,Resistor,solveLU} from '../cryo/spice.js';
const ru=document.documentElement.lang==='ru',L=(a,b)=>ru?a:b, home=ru?'/academy/ru/':'/academy/';
const $=id=>document.getElementById(id);
const f=n=>Number(n.toFixed(3)).toLocaleString(ru?'ru':'en');
const stages=[
['Ток и заряд','Charge and current','В металлическом проводе есть подвижные электроны. Каждый несёт отрицательный электрический заряд. Когда их движение становится направленным, возникает ток. Сила тока — это заряд, который проходит через сечение провода за секунду. Один ампер означает один кулон в секунду. Батарея поддерживает разность потенциалов между выводами. Пока ключ разомкнут, напряжение есть, а постоянного тока в этой цепи нет.','A metal wire contains mobile electrons. Each carries negative electric charge. Their directed motion creates current. Current measures how much charge passes a cross section of wire per second. One ampere means one coulomb per second. A battery maintains a voltage between its terminals. With the switch open there is voltage but no steady current in this loop.','Замкни ключ. Сколько миллиампер покажет амперметр?','Close the switch. How many milliamperes does the ammeter read?','Введи число рядом с I. Один миллиампер равен тысячной доле ампера.','Enter the number beside I. A milliampere is one thousandth of an ampere.'],
['Направление тока','Current direction','За положительное направление приняли движение положительного заряда. Во внешней цепи ток идёт от плюса к минусу. Электроны в металле дрейфуют в обратную сторону. Знак на приборе зависит от того, как подключены щупы.','Conventional current follows positive charge, from positive to negative through the external circuit. Electrons in metal drift the other way. The meter sign depends on the orientation of its leads.','Поменяй полярность источника. Введи ток в мА со знаком при прежнем подключении прибора.','Reverse the supply. Enter the signed current in mA with the meter leads unchanged.','Направление меняется, величина тока сохраняется.','The direction changes while the magnitude stays the same.'],
['Закон Ома','Ohm’s law','Напряжение U показывает, сколько энергии приходится на единицу заряда. Сопротивление R ограничивает ток. Для резистора I = U / R. Мощность P = U × I показывает, сколько энергии за секунду превращается в тепло. Если U в вольтах, а R в килоомах, ответ сразу в миллиамперах.','Voltage U is energy per unit charge. Resistance R limits current. A resistor follows I = U / R. Power P = U × I tells us how much energy becomes heat per second. Volts divided by kilohms give milliamperes.','Подбери U и R, чтобы получить ровно 2 мА. Введи мощность резистора в мВт.','Adjust U and R to get exactly 2 mA. Enter resistor power in mW.','Умножь вольты на миллиамперы. Например, 3 В × 1 мА = 3 мВт.','Multiply volts by milliamperes. For example, 3 V × 1 mA = 3 mW.'],
['Два пути для заряда','Two paths for charge','При последовательном соединении один ток проходит через оба резистора. При параллельном у каждой ветви одинаковое напряжение. Ток источника равен сумме токов ветвей. Заряд сохраняется, а энергия передаётся резисторам в виде тепла.','Series resistors carry the same current. Parallel branches have the same voltage. Their currents add up to the supply current. Charge is conserved while energy is transferred to the resistors as heat.','Сравни оба соединения при 4 В. Во сколько раз общий ток при параллельном соединении больше?','Compare both arrangements at 4 V. How many times larger is the total current in parallel?','Раздели общий ток в параллельной цепи на ток в последовательной.','Divide total parallel current by series current.'],
['Как напряжение становится битом','How voltage becomes a bit','Бит — это 0 или 1. Вход транзистора управляет проводимостью канала. Здесь канал заменён ключом. Резистор сверху подтягивает выход к 5 В. Когда ключ проводит, он соединяет выход с землёй. Получается инвертор. Для этой модели ниже 1 В означает 0, выше 4 В означает 1.','A bit is a 0 or a 1. A transistor input controls channel conduction. Here a switch models the channel. The resistor pulls the output up to 5 V. A conducting switch connects it to ground. This is an inverter. In this model below 1 V means 0 and above 4 V means 1.','Установи вход 1. Какой бит на выходе?','Set input to 1. What is the output bit?','Смотри на напряжение в точке B относительно земли.','Read node B relative to ground.'],
['Сложение двух битов','Adding two bits','Логические элементы можно собрать из транзисторов. XOR даёт 1, когда входы различны. AND даёт 1, когда оба входа равны 1. Вместе они образуют полусумматор. Справа записываем сумму, слева перенос в следующий разряд.','Transistors can form logic gates. XOR outputs 1 for different inputs. AND outputs 1 for two ones. Together they form a half adder. Write the sum on the right and the carry to its left.','Включи оба входа. Введи результат 1 + 1 двумя двоичными цифрами.','Turn on both inputs. Enter 1 + 1 as two binary digits.','Сначала перенос AND, затем сумма XOR.','Read the AND carry first, then the XOR sum.'],
['Как запомнить бит','Storing a bit','Провод сразу передаёт изменение. Регистр сохраняет данные между тактами. В этой модели по нажатию «Такт» регистр копирует вход D на выход Q. До следующего такта Q не изменится.','A wire passes on changes. A register holds data between clock edges. Here a clock pulse copies D into Q. Q holds its value until the next pulse.','Запиши 1, затем верни D в 0 без нового такта. Что осталось в Q?','Store 1, then return D to 0 without another clock pulse. What remains in Q?','Включи D, нажми «Такт», выключи D.','Turn D on, pulse the clock and turn D off.'],
['Как работает процессор','Running a processor','У процессора есть счётчик команд, регистры и блок арифметики. Наша модель выполняет за шаг одну целую команду. LOAD записывает число в регистр A, ADD прибавляет число, STORE копирует результат в память M. Все числа здесь четырёхбитные.','A processor has a program counter, registers and an arithmetic unit. This model completes one instruction per step. LOAD sets register A, ADD adds a number, STORE copies A into memory M. Values here use four bits.','Выполни три команды. Какое десятичное число записано в M?','Run the three instructions. Which decimal number is stored in M?','У четырёх разрядов веса 8, 4, 2 и 1. Сложи веса единиц.','The bit weights are 8, 4, 2 and 1. Add the weights of the ones.'],
['От бита к кубиту','From a bit to a qubit','Кубит — квантовая система с двумя базисными состояниями |0⟩ и |1⟩. Классический контроллер посылает импульс кубиту. В нашей идеальной модели поворот на угол θ из состояния |0⟩ даёт вероятность единицы sin²(θ/2). В каждом запуске мы заново готовим кубит, поворачиваем и измеряем. Один результат всегда 0 или 1.','A qubit is a quantum system with two basis states |0⟩ and |1⟩. A classical controller sends it a pulse. In this ideal model a rotation by θ from |0⟩ gives probability sin²(θ/2) of measuring 1. Each shot prepares a fresh state, rotates and measures it. Each result is 0 or 1.','Поставь 90° и проведи 100 измерений. Введи теоретическую вероятность единицы в процентах.','Set 90° and run 100 shots. Enter the theoretical probability of 1 as a percentage.','Частота в выборке колеблется. Вероятность модели при 90° равна половине.','Sample frequencies fluctuate. At 90° the model probability is one half.'],
['Почему важна фаза','Why phase matters','Амплитуда — число, которое может иметь знак или более общую фазу. Операция H создаёт из |0⟩ две равные амплитуды. Z меняет знак второй. После второго H амплитуды складываются или вычитаются. Вероятность равна квадрату модуля амплитуды. До последнего шага кубит не измеряется.','An amplitude is a number with a sign or, more generally, a phase. H creates two equal amplitudes from |0⟩. Z flips the sign of the second. A second H adds or subtracts the amplitudes. Probabilities are squared magnitudes of amplitudes. There is no measurement until the end.','Сравни H → H и H → Z → H. Какой бит всегда даёт вторая схема в идеальной модели?','Compare H → H with H → Z → H. Which bit does the second circuit always produce in this ideal model?','С противоположными знаками амплитуда нуля после второго H исчезает.','Opposite signs cancel the amplitude of zero after the second H.']
];
const key='vq.basics.v1', names=['current','direction','ohm','branches','switch','adder','memory','cpu','qubit','phase'];
let done=new Set(),i,s,answer,valid;
try{done=new Set(JSON.parse(localStorage.getItem(key)||'[]').filter(x=>names.includes(x)))}catch{}
const btn=(k,t,on=false)=>'<button type="button" data-act="'+k+'" aria-pressed="'+on+'">'+t+'</button>';
const label=(t,v)=>'<div>'+t+'<strong>'+v+'</strong></div>';
function net(v,branches){
 const nodes=branches.some(([a,b])=>a===1||b===1)?2:1;
 const m=new MNAAssembler(nodes,1),ctx=m.getStampContext();
 new VoltageSource('V',[0,-1],0,{type:'dc',value:v}).stamp(ctx);
 branches.forEach(([a,b,r],n)=>new Resistor('R'+n,[a,b],r).stamp(ctx));
 const solution=solveLU(m.G,m.b.slice()), b=solution[nodes-1], current=solution[nodes];
 if(!Number.isFinite(b+current))throw Error('DC');
 return {b,I:-current*1000};
}
function electrical(){
 const par=i===3&&s.on,inv=i===4,v=i===1&&s.on?-3:s.v;
 const r=s.r*1000, connected=i!==0||s.on;
 // For an open switch the load remains referenced to ground.
 const legs=par?[[0,-1,r],[0,-1,r]]:i===3?[[0,1,r],[1,-1,r]]:
 inv?[[0,1,r],...(s.on?[[1,-1,1]]:[])]:[[connected?0:1,-1,r]];
 const {b,I}=net(v,legs);
 const volt=L(' В',' V'),amp=L(' мА',' mA'),ohm=L(' кОм',' kΩ');
 let controls=i===2?['v','r'].map((k,n)=>'<label>'+k.toUpperCase()+' · '+s[k]+(n?ohm:volt)+'<input type="range" min="1" max="'+(n?4:6)+'" name="'+k+'" value="'+s[k]+'"></label>').join(''):
 btn('on',i===0?(s.on?L('Разомкнуть','Open switch'):L('Замкнуть','Close switch')):i===1?L('Сменить полярность','Reverse supply'):i===3?(par?L('Соединить последовательно','Connect in series'):L('Соединить параллельно','Connect in parallel')):'IN = '+Number(s.on),s.on);
 if(i===0){answer=Math.round(I);valid=s.on}
 if(i===1){answer=Math.round(I);valid=s.on}
 if(i===2){answer=Math.round(v*I);valid=Math.abs(I-2)<.0001}
 if(i===3){answer=4;valid=s.seen}
 if(inv){answer=Number(b>4);valid=s.on}
 const top=i>=3&&!par;
 const resistor=(x,y,t)=>'<rect x="'+(x-47)+'" y="'+(y-17)+'" width="94" height="34" rx="6"/><text x="'+x+'" y="'+(y+6)+'">'+t+'</text>';
 const path='M65 112V53H298V213H65V164';
 const drawing='<svg viewBox="0 0 400 252" role="img" aria-label="'+L('Электрическая цепь','Electric circuit')+'"><path d="'+path+'"/>'+
 (par?'<path d="M177 53V213"/>':'')+
 (Math.abs(I)>.00001?'<path class="flow '+(v<0?'reverse':'')+'" d="'+path+'"/>'+(par?'<path class="flow" d="M177 53V213"/>':''):'')+
 '<circle cx="65" cy="138" r="26"/><text x="65" y="133">'+(v<0?'−':'+')+'</text><text x="65" y="157">'+(v<0?'+':'−')+'</text><text x="65" y="99">'+f(v)+volt+'</text>'+
 (top?resistor(177,53,s.r+ohm):par?resistor(177,138,s.r+ohm):'<path class="gap" d="M148 53H207"/><path class="lever" d="M148 53L207 '+(connected?53:21)+'"/>')+
 (inv?'<path class="gap" d="M298 109V165"/><path class="lever" d="M298 109L'+(s.on?298:335)+' 165"/><text x="298" y="85">B</text><text x="225" y="144">IN '+Number(s.on)+'</text>':resistor(298,138,s.r+ohm))+
 '<text x="180" y="240">I = '+f(I)+amp+'</text></svg>';
 return [drawing,controls,label('U',v+volt)+label('I',f(I)+amp)+label(inv?'B':i===3?'I₁':'P',inv?f(b)+volt:i===3?f(par?v/s.r:I)+amp:f(I*v)+L(' мВт',' mW'))];
}
function digital(){
 const a=+s.on,b=+s.b,bit=n=>n.toString(2).padStart(4,'0');
 if(i===5){answer=10;valid=a&&b;return ['<div class="eq">'+a+' + '+b+' → '+(a&b)+(a^b)+'</div>',btn('on','A = '+a,a===1)+btn('b','B = '+b,b===1),label('AND',a&b)+label('XOR',a^b)]}
 if(i===6){answer=1;valid=!a&&s.q;return ['<div class="eq">'+a+' → [ D ] → '+s.q+'</div>',btn('on','D = '+a,s.on)+btn('clock',L('Такт','Clock')),label('D',a)+label('Q',s.q)]}
 if(i===7){answer=5;valid=s.pc===3;return ['<div class="code">'+['LOAD 3','ADD 2','STORE M','END'].map((x,j)=>'<div>'+ (j===s.pc?'► ':'　')+x+'</div>').join('')+'</div>',s.pc<3?btn('run',L('Выполнить команду','Step instruction')):'',label('PC',s.pc)+label('A',bit(s.acc))+label('M',bit(s.mem))]}
 const angle=s.theta*Math.PI/180;
 const p=i===8?Math.sin(angle/2)**2:((1-(a?-1:1))/2)**2;
 answer=i===8?50:1;valid=i===8?s.theta===90&&s.shots!==null:s.seen&&a;
 const title=i===8?'|0⟩ → Rᵧ('+s.theta+'°)':a?'H → Z → H':'H → H';
 return ['<div class="eq">'+title+'</div>'+(i===9?'<p>('+['1/√2',a?'−1/√2':'1/√2'].join(', ')+') → ('+(1-p)+', '+p+')</p>':'')+
 '<div class="bars"><span>0</span><progress max="1" value="'+(1-p)+'"></progress><span>1</span><progress max="1" value="'+p+'"></progress></div>',
 i===8?'<label>θ · '+s.theta+'°<input type="range" min="0" max="180" step="15" name="theta" value="'+s.theta+'"></label>'+btn('shots',L('100 измерений','100 shots')):btn('on',a?L('Убрать Z','Remove Z'):L('Добавить Z','Insert Z'),s.on),
 label('P(0)',f((1-p)*100)+'%')+label('P(1)',f(p*100)+'%')+(i===8?label(L('Единицы','Ones'),s.shots===null?'—':s.shots+'/100'):'')];
}
function draw(){
 const focus=document.activeElement?.dataset.act;
 const [image,controls,meters]=i<5?electrical():digital();
 $('board').innerHTML=image;$('buttons').innerHTML=controls;$('meters').innerHTML=meters;
 $('answer').value='';$('feedback').textContent='';
 if(focus)$('buttons').querySelector('[data-act="'+focus+'"]')?.focus({preventScroll:true});
}
function nav(){
 $('count').textContent=done.size+' / 10';
 $('steps').innerHTML=stages.map((v,n)=>'<a href="#'+names[n]+'" aria-current="'+(n===i?'step':'false')+'">'+(done.has(names[n])?'✓ ':n+1+'. ')+v[ru?0:1]+'</a>').join('');
}
function start(){
 i=Math.max(0,names.indexOf(location.hash.slice(1)));
 s={v:i===3?4:i===4?5:3,r:1,on:false,b:false,q:0,pc:0,mem:0,acc:0,theta:0,shots:null,seen:false};
 const data=stages[i],n=ru?0:1;
 $('section').textContent=(i+1)+' / 10   ·   '+(i<4?L('Электричество','Electricity'):i<8?L('Компьютер','Computer'):L('Кубит','Qubit'));
 $('title').textContent=data[n];$('explain').textContent=data[n+2];$('question').textContent=data[n+4];
 const next=$('next');
 next.href=i===9?home+'qc-lab/cooldown/#cryo-lab':'#'+names[i+1];
 next.textContent=i===9?L('Охлаждение кубита →','Cooling a qubit →'):stages[i+1][n]+' →';
 $('back').hidden=!i;$('back').href='#'+names[i-1];
 const link=$('more');
 link.href=home+['computer-zero/','computer-zero/','computer-zero/','qc-lab/wiring/#cryo-lab','computer-zero/railway-switch/','computer-zero/carry-the-one/','computer-zero/the-latch/','computer-zero/cook-and-recipe/','quantum-zero/arrow/','quantum-zero/two-roads/'][i];
 link.hidden=i<3;
 const predict=$('predict-link'); if(predict)predict.href=home+'predict/#'+['rc','diode','rl','rc','mos','cpu','ram','program','pulse','phase'][i];
 $('steps').parentElement.open=false;
 document.querySelector('.vactions a[hreflang]').hash=names[i];
 nav();draw();
}
$('buttons').onclick=e=>{
 const k=e.target.dataset.act;if(!k)return;
 if(k==='clock')s.q=+s.on;
 else if(k==='run'){if(s.pc===0)s.acc=3;else if(s.pc===1)s.acc+=2;else s.mem=s.acc;s.pc++}
 else if(k==='shots'){s.shots=0;for(let j=0;j<100;j++)s.shots+=Number(Math.random()<Math.sin(s.theta*Math.PI/360)**2)}
 else {s[k]=!s[k];s.seen=true}
 draw();
};
$('buttons').oninput=e=>{
 const el=e.target;if(!el.name)return;
 s[el.name]=+el.value;s.shots=null;
 const [image,,meters]=i<5?electrical():digital();
 $('board').innerHTML=image;$('meters').innerHTML=meters;
 el.parentNode.firstChild.textContent=(el.name==='theta'?'θ':el.name.toUpperCase())+' · '+el.value+(el.name==='theta'?'°':el.name==='v'?L(' В',' V'):L(' кОм',' kΩ'));
 $('answer').value='';$('feedback').textContent='';
};
$('check').onsubmit=e=>{
 e.preventDefault();
 const value=$('answer').value.trim().replace('−','-').replace(',','.');
 if(!valid){$('feedback').textContent=L('Сначала выполни действие в задании.','First complete the requested action.');return}
 if(!/^-?\d+(\.\d+)?$/.test(value)||Number(value)!==answer){$('feedback').textContent=L('Пока не совпадает. ','Not quite. ')+stages[i][ru?6:7];return}
 done.add(names[i]);nav();
 try{localStorage.setItem(key,JSON.stringify([...done]))}catch{}
 $('feedback').textContent=done.size===10?L('Все десять опытов пройдены!','All ten experiments complete!'):L('Верно! Переходи к следующему опыту.','Correct! Continue to the next experiment.');
};
$('hint').onclick=()=>$('feedback').textContent=stages[i][ru?6:7];
$('reset').onclick=start;
window.addEventListener('hashchange',()=>{start();$('section').scrollIntoView()});start();
