import {measure} from './circuit.js';

const root=document.getElementById('cryo-lab');
const ru=document.documentElement.lang==='ru', cool=root.dataset.lesson==='cooldown';
const L=(r,e)=>ru?r:e;
const $=s=>root.querySelector(s);
const fmt=(v,d=1)=>Number(v.toFixed(d)).toLocaleString(ru?'ru':'en',{maximumFractionDigits:d});
const units=L(['мВ','мкА','мкВт','мК','мс','мкФ'],['mV','µA','µW','mK','ms','µF']);
const [V,A,W,K,ms,F]=units;
const parts=cool?[
 [L('Пять ступеней','Five stages'),L('Вакуум уменьшает перенос тепла газом. Пульсационная трубка охлаждает верхние ступени до 50 и 4 K. Внизу работает смесь двух изотопов гелия.','Vacuum reduces heat flow through gas. A pulse tube cools the upper stages to 50 and 4 K. A helium mixture cools the lower ones.'),L('Где поставить чип?','Where should the chip go?'),['4 K','10 mK','50 K'],1,L('Камера смешения внизу холоднее всех. 10 мК — это 0,010 K.','The mixing chamber at the bottom is coldest. 10 mK equals 0.010 K.')],
 [L('Граница фаз','Phase boundary'),L('Верхняя фаза богата ³He. В нижней преобладает ⁴He. Когда ³He переходит вниз, он поглощает тепло Q у камеры. Циркуляция поддерживает этот поток.','The top phase is rich in ³He. The lower phase is mostly ⁴He. Crossing into it, ³He absorbs heat Q from the chamber. Circulation maintains the flow.'),L('Что поддерживает охлаждение?','What sustains cooling?'),L(['Поток ³He','Только вакуум'],['Flow of ³He','Vacuum alone']),0,L('Вакуум изолирует. Для постоянного отвода тепла нужен поток через границу фаз.','Vacuum insulates. Continuous cooling requires flow across the phase boundary.')],
 [L('Сколько тепла даёт ток','Heat from current'),L('Пропустим ток через нагреватель 1 кОм в камере смешения. При 50 мкА он выделяет 2,5 мкВт. Посмотри, что случится при удвоении тока.','Pass current through a 1 kΩ heater in the mixing chamber. At 50 µA it dissipates 2.5 µW. Watch what happens when the current doubles.'),L('Сколько выделится при 100 мкА?','How much heat at 100 µA?'),['5 '+W,'10 '+W,'20 '+W],1,L('При том же R удвоение тока увеличивает I²R в четыре раза.','At fixed R, doubling current quadruples I²R.')]
]:[
 [L('Делитель','Divider'),L('Напряжение создаёт ток в замкнутой цепи. Два одинаковых резистора делят напряжение поровну. Точки показывают условное направление тока.','Voltage drives current around a closed loop. Equal resistors split the voltage equally. Dots indicate conventional current.'),L('Что покажет вольтметр на нижнем резисторе?','What voltage appears across the lower resistor?'),['100 '+V,'0 '+V,'50 '+V],2,L('Оба сопротивления по 1 кОм. На каждом падает половина от 100 мВ.','Both resistors are 1 kΩ, so each drops half of 100 mV.')],
 [L('Вторая ветвь','Second branch'),L('Замыкаем ключ. Появляется второй путь к земле. Напряжение на общем узле падает, а ток источника растёт.','Closing the switch adds a second path to ground. The shared node voltage falls while the source current rises.'),L('Куда идёт ток источника?','Where does the source current go?'),L(['В обе ветви','Только в новую'],['Into both branches','Only the new one']),0,L('В установившемся режиме ток источника равен сумме токов обеих ветвей.','In steady state the two branch currents add up to the supply current.')],
 [L('Заряд','Charging'),L('Отключаем вторую ветвь и подключаем разряженный конденсатор параллельно нагрузке. За время τ он набирает около 63% конечного напряжения.','Remove the second resistor branch and place an uncharged capacitor across the load. In one time constant τ it reaches about 63% of its final voltage.'),L('Что удвоится при удвоении ёмкости?','What doubles when capacitance doubles?'),L(['Конечное напряжение','Время τ'],['Final voltage','Time constant τ']),1,L('τ = Rэкв C. В установившемся режиме идеальный конденсатор постоянный ток не проводит.','τ = Rₑq C. An ideal capacitor carries no steady DC current.')]
];
const clip=$('video'), chapter=$('.cl-chapters'), panel=$('.cl-caption');
let part=-1;
function show(n){
 if(n===part)return;
 part=n;
 const [title,caption,question,choices,answer,why]=parts[n];
 [...chapter.children].forEach((b,i)=>b.setAttribute('aria-pressed',i===n));
 panel.innerHTML='<strong>'+title+'</strong><p>'+caption+'</p><b>'+question+'</b><div class="cl-row"></div><p role="status"></p>';
 choices.forEach((value,i)=>{
  const b=document.createElement('button');b.type='button';b.textContent=value;
  b.onclick=()=>{clip.pause();panel.lastChild.textContent=(i===answer?L('Верно. ','Correct. '):L('Попробуй ещё. ','Try again. '))+why;
    b.dataset.correct=i===answer};
  panel.querySelector('div').append(b);
 });
}
parts.forEach(([title],i)=>{
 const b=document.createElement('button');b.type='button';b.textContent='0:'+String(i*8).padStart(2,'0')+'  '+title;
 b.onclick=()=>{clip.currentTime=i*8;show(i);clip.play().catch(()=>{})};chapter.append(b);
});
clip.ontimeupdate=()=>show(Math.min(2,Math.floor(clip.currentTime/8)));show(0);
const base={mv:100,rs:1000,rh:1000,uf:2,shunt:false,open:false};
let refreshStack;
let data,config,trial=0;
const key='veraqis.cryo.1.'+root.dataset.lesson;
const done=new Set();
try{for(const id of JSON.parse(localStorage.getItem(key)||'[]'))if(Number.isInteger(id)&&id>=0&&id<4)done.add(id)}catch{}
const close=(x,y)=>Math.abs(x-y)<1e-7;
const series=p=>!p.open&&!p.shunt;
const trials=cool?[
 [L('Первый замер','First reading'),L('Установи 100 мВ. В цепи два резистора по 1 кОм. Какой ток проходит через H? Введи показание в мкА.','Set 100 mV with both resistors at 1 kΩ. Enter the current through H in µA.'),{mv:0},(p,d)=>series(p)&&p.mv===100&&p.rs===p.rh&&p.rh===1000,A,d=>d.ih*1e6,L('Сложи два сопротивления и раздели напряжение на сумму.','Add the two resistances and divide the supply voltage by their sum.')],
 [L('Нагрев','Heating'),L('Удвой напряжение со 100 до 200 мВ. Оставь два резистора по 1 кОм, без утечки. Введи мощность H в мкВт.','Double the supply from 100 to 200 mV with two 1 kΩ resistors and no leak. Enter H power in µW.'),{},p=>series(p)&&p.mv===200&&p.rh===1000&&p.rs===1000,W,d=>d.heater,L('P = I²R. При удвоении тока мощность растёт в четыре раза.','P = I²R. Doubling current quadruples power.')],
 [L('Предел 20 мК','20 mK limit'),L('Найди наибольшее напряжение с шагом 10 мВ, при котором камера остаётся не теплее 20 мК. Оба резистора по 1 кОм, утечки нет.','Find the highest 10 mV step that keeps the chamber at or below 20 mK. Use two 1 kΩ resistors with no leak.'),{mv:230},(p,d)=>series(p)&&p.rs===1000&&p.rh===1000&&d.temp<=20&&measure({...p,mv:p.mv+10}).temp>20,null,null,L('Из 10 мкВт на нагреватель остаётся 8. Проверь соседний шаг ползунка.','After the background load, 8 of 10 µW remain. Test the next slider step.')],
 [L('Верни запас по температуре','Restore margin'),L('При 200 мВ и H = 1 кОм устрани утечку и выбери тёплый резистор S так, чтобы нагреватель выделял от 4 до 5 мкВт.','Keep 200 mV and H = 1 kΩ. Eliminate the leak and choose a warm resistor S to dissipate 4–5 µW in H.'),{mv:200,shunt:true},(p,d)=>series(p)&&p.mv===200&&p.rh===1000&&d.heater>=4&&d.heater<=5,null,null,L('Больший S ограничит ток. Мощность S выделяется вне камеры.','A larger S limits current. S dissipates its power outside the chamber.')]
]:[
 [L('Узел B','Node B'),L('Собери делитель из двух резисторов по 1 кОм при 100 мВ без утечки. Введи напряжение B относительно земли в мВ.','Make a divider with two 1 kΩ resistors at 100 mV, no leak. Enter the voltage at B relative to ground in mV.'),{rs:2000},p=>series(p)&&p.rs===1000&&p.rh===1000&&p.mv===100,V,d=>d.u*1000,L('Напряжение B равно падению напряжения на H.','B is the voltage across H.')],
 [L('Разветвление','Branch currents'),L('При 100 мВ и S = H = 1 кОм включи утечку. Введи общий ток в мкА с точностью до 0,1.','At 100 mV with S = H = 1 kΩ, enable leakage. Enter the supply current in µA to one decimal place.'),{},p=>!p.open&&p.shunt&&p.mv===100&&p.rh===1000&&p.rs===1000,A,d=>d.i*1e6,L('Токи через H и X складываются. Округляй только результат.','Add the H and X currents. Round only the result.')],
 [L('Обрыв','Open circuit'),L('При 100 мВ оставь H отключённым. Найди и отключи другой путь тока, чтобы ток источника стал нулевым.','At 100 mV keep H disconnected. Find and switch off the other path so the steady supply current becomes zero.'),{open:true,shunt:true},(p,d)=>p.open&&!p.shunt&&p.mv===100&&close(d.i,0),null,null,L('После зарядки C постоянный ток может идти через X.','Once C has charged, DC can still flow through X.')],
 [L('Осциллограф','Oscilloscope'),L('При S = H = 1 кОм, 100 мВ и без утечки подбери C для τ = 2 мс. Поставь курсор на 1τ и введи напряжение B в мВ с точностью до 0,1.','Set S = H = 1 kΩ, 100 mV, no leak. Choose C for τ = 2 ms. Set the cursor to 1τ and enter B in mV to one decimal place.'),{},(p,d)=>series(p)&&p.rs===1000&&p.rh===1000&&p.mv===100&&close(d.tau,.002)&&+$('#cl-time').value===50,V,d=>d.trace[50]*1000,L('Конденсатор видит 500 Ом. За 1τ напряжение вырастет до 63,2% от конечного.','The capacitor sees 500 Ω. At 1τ the voltage reaches 63.2% of its final value.')]
];

const controls=$('.cl-controls'), result=$('.cl-result'), input=$('#cl-answer'), cursor=$('#cl-time');
const feedback=$('.cl-feedback');
const options=(name,label,values,unit)=>'<label>'+label+'<select name="'+name+'">'+values.map(v=>'<option value="'+v+'">'+v+' '+unit+'</option>').join('')+'</select></label>';
controls.innerHTML='<label class="cl-volts">'+L('Источник','Supply')+' <output></output><input name="mv" type="range" min="0" max="300" step="10"></label>'+
 options('rs',L('S · тёплый','S · warm'),[500,1000,2000],'Ω')+options('rh',L('H · нагрев','H · heater'),[500,1000,2000],'Ω')+
 options('uf',L('C · фильтр','C · filter'),[1,2,4,10],F)+
 '<label><input type="checkbox" name="open">'+L('Обрыв H','Disconnect H')+'</label><label><input type="checkbox" name="shunt">'+L('Утечка X · 1 кОм','Leak X · 1 kΩ')+'</label>';
const fields=[...controls.querySelectorAll('input,select')];
function chart(){
 const n=+cursor.value;
 const point=j=>[46+420*j/250,144-119*data.trace[j]/(data.u||.01)];
 const [x,y]=point(n);
 $('.cl-curve').setAttribute('points',data.trace.map((v,j)=>point(j).join(',')).join(' '));
 $('.cl-cross').setAttribute('d','M'+x+' 17V144');
 $('.cl-dot').setAttribute('cx',x);$('.cl-dot').setAttribute('cy',y);
 $('.cl-max').textContent=fmt(data.u*1000)+' '+V;
 $('.cl-span').textContent=fmt(data.tau*5000,3)+' '+ms;
 $('.cl-cursor').textContent=fmt(n/50,2)+'τ · '+fmt(n/50*data.tau*1000,3)+' '+ms+' · B = '+fmt(data.trace[n]*1000,2)+' '+V;
 cursor.setAttribute('aria-valuetext',$('.cl-cursor').textContent);
}
function update(){
 const p=config=Object.fromEntries(fields.map(e=>[e.name,e.type==='checkbox'?e.checked:+e.value]));
 const d=data=measure(p);
 refreshStack?.(d);
 $('.cl-volts output').textContent=p.mv+' '+V;
 const svg=$('.cl-schematic');
 svg.classList.toggle('cl-open',p.open);svg.classList.toggle('cl-has-leak',p.shunt);
 for(const [id,i] of [['total',d.i],['heater',d.ih],['leak',d.ix]]){
   const line=$('.cl-'+id);
   line.classList.toggle('flow',i>1e-12);
   line.style.animationDuration=(.000055/Math.max(1e-6,i))+'s';
 }
 for(const [k,v] of Object.entries({s:p.rs+' Ω',h:p.open?L('обрыв','open'):p.rh+' Ω',b:fmt(d.u*1000,2)+' '+V,
    is:fmt(d.i*1e6,2)+' '+A,ih:fmt(d.ih*1e6,2)+' '+A,ix:fmt(d.ix*1e6,2)+' '+A,cap:p.uf+' '+F})){
   $('[data-cl="'+k+'"]').textContent=v;
 }
 const metrics=[[L('Ток источника','Supply current'),d.i*1e6,A],[L('Мощность H','Heater H'),d.heater,W],[L('Камера','Chamber'),d.temp,K],['τ',d.tau*1000,ms]];
 result.innerHTML=metrics.map(([label,value,unit])=>'<div>'+label+'<strong>'+fmt(value,3)+' '+unit+'</strong></div>').join('');
 const over=d.temp>20;
 $('.cl-power').textContent='H + X + '+L('фон','background')+' = '+fmt(d.heater,2)+' + '+fmt(d.leak,2)+' + 2 ≈ '+fmt(d.cold,2)+' '+W;
 $('.cl-limit').textContent=(over?L('Перегрузка','Over budget'):L('Запас','Margin'))+' · '+fmt(Math.abs(10-d.cold),2)+' '+W;
 $('.cl-limit').classList.toggle('over',over);
 $('.cl-bar').value=Math.min(10,d.cold);
 $('.cl-checks').textContent=L('Баланс токов и мощности соблюдён. На S выделяется ','Current and power balance verified. S dissipates ')+fmt(d.warm,2)+' '+W+'.';
 chart();feedback.textContent='';input.value='';
}
controls.oninput=update;cursor.oninput=()=>{chart();feedback.textContent='';input.value=''};
function tabs(){
 $('.cl-count').textContent=L('Выполнено ','Completed ')+done.size+' / 4';
 [...$('.cl-tabs').children].forEach((b,i)=>{b.textContent=(done.has(i)?'✓ ':'')+(i+1)+' · '+trials[i][0];b.setAttribute('aria-pressed',trial===i)});
}
function choose(n){
 trial=n;tabs();
 const [,description,values,,unit]=trials[n], setup={...base,...values};
 $('.cl-prompt').textContent=description;
 $('.cl-entry').hidden=!unit;$('.cl-unit').textContent=unit||'';
 for(const e of fields){if(e.type==='checkbox')e.checked=setup[e.name];else e.value=setup[e.name]}
 cursor.value=0;update();
}
trials.forEach((q,i)=>{const b=document.createElement('button');b.type='button';b.onclick=()=>choose(i);$('.cl-tabs').append(b)});
$('.cl-reset').onclick=()=>choose(trial);
$('.cl-hint').onclick=()=>{feedback.textContent=trials[trial][6]};
$('.cl-submit').onsubmit=e=>{
 e.preventDefault();
 const [,,,valid,unit,target,hint]=trials[trial],value=input.value.trim().replace(',','.');
 if(!valid(config,data)){feedback.textContent=L('Проверь настройки опыта. ','Check the setup. ')+hint;return}
 if(unit&&(!/^\d+(\.\d+)?$/.test(value)||Math.abs(+value-target(data))>.051)){
   feedback.textContent=L('Сверь показание и единицу измерения. ','Check the reading and unit. ')+hint;return
 }
 done.add(trial);tabs();
 try{localStorage.setItem(key,JSON.stringify([...done]))}catch{}
 feedback.textContent=(done.size===4?L('Все четыре опыта выполнены. ','All four experiments complete. '):L('Верно! ','Correct! '))+hint;
};
choose([0,1,2,3].find(i=>!done.has(i))??0);
root.closest('.ac-steps')?.addEventListener('step',e=>{
  if(e.detail!=='cryo-lab' && e.detail!=='*') clip.pause();
});

// Keep the circuit fully functional even on a device without the optional renderer.
import('./stack.js').then(({stack})=>{
 refreshStack=stack(root,L,controls.querySelector('[name=mv]'),fmt);
 refreshStack(data);
}).catch(e=>console.warn('Cryostat view',e));
