import {plan} from './physics-plan.js';
import {thermal} from '../electronics/engine.js';
const {advance,defaults,fresh,sample}=thermal;

export function copper({root,T,F,el,row,button,picker}){
 const menu=row(root,'row physics-links');
 root.querySelector('.intro').after(menu);
 const link=el(menu,'a',T('Медный провод · опыт с нагревом ↓','Copper wire · heating lab ↓'),'btn primary');
 link.href='#heat';
 const roadmap=el(root,'details');menu.after(roadmap);
 el(roadmap,'summary',T('Как устроен курс физики · 6 частей','Physics roadmap · 6 parts'));
 plan(T).forEach(([title,body,status],i)=>{
  el(roadmap,'h3',(i+1)+' · '+title);el(roadmap,'p',body);el(roadmap,'small',status)
 });
 const box=row(root,'panel');box.id='heat';root.querySelector("#rc-bench").before(box);
 el(box,'small',T('ПОСТОЯННЫЙ ТОК','DIRECT CURRENT'));
 el(box,'h2',T('Почему нагревается провод?','Why does a wire get hot?'));
 el(box,'p',T('Энергия идёт от источника к нагрузке по двум одинаковым медным проводам. Электроны по дороге отдают часть энергии атомам меди. Провода нагреваются, их сопротивление растёт, а ток при том же напряжении падает.','A source powers a load through two identical copper leads. Moving electrons transfer energy to the metal lattice. The leads heat up, resistance rises and current drops at fixed voltage.'));
 el(box,'p',T('Замкни ключ и добавь 60 секунд. Затем разомкни ключ. Что исчезнет сразу — ток или тепло? Продвинь время ещё на минуту.','Close the switch and add 60 seconds. Then open it. What disappears immediately, current or heat? Advance another minute.'),'note');
 const layout=row(box,'heat-layout'),left=row(layout),right=row(layout);
 let p=defaults(),z=fresh(p),history=[z],previous=null;
 const board=row(left,'board'),tiles=row(board,'readings'),graphic=row(board),caption=el(board,'small');
 const controls=row(left,'row'),toggle=button(controls,'',()=>{
  z={...z,on:!z.on};render()
 });
 const steps=[1,10,60].map(n=>button(controls,'+ '+n+T(' с',' s'),()=>{
  for(let k=0;k<n&&!z.stopped;k++){z=advance(p,z,1);history.push(z);if(history.length>1200)history=history.filter((_,i)=>i%2===0)}
  render()
 }));
 function reset(){if(z.t>0)previous=history;z=fresh(p);history=[z];render()}
 button(controls,T('Начать заново','Restart'),reset);
 const clear=button(controls,T('Убрать прошлую кривую','Clear previous curve'),()=>{previous=null;render()});
 const status=el(left,'p','','note');status.setAttribute('role','status');
 const readings=el(left,'p');
 el(right,'b',T('Условия опыта','Experiment settings'));
 el(right,'small',T('Это отдельная цепь. Если изменить условия, опыт начнётся заново. А если только щёлкнуть выключателем, температура сохранится.','Independent circuit. Changing settings restarts the experiment. Switching preserves temperature.'));
 const settings=[
  ['u',T('Источник','Supply'),[12,24,36],'V'],
  ['load',T('Нагрузка','Load'),[1,3,12],'Ω'],
  ['length',T('Длина одного провода','Length per lead'),[2,10,30],'m'],
  ['area',T('Сечение','Cross-section'),[.5,1,1.5,2.5],'mm²'],
  ['ambient',T('Воздух','Room'),[5,20,35],'°C'],
  ['G',T('Теплоотдача двух проводов','Pair conductance'),[.2,.5,2],'W/K']
 ];
 const selects=settings.map(([key,name,choices,unit])=>picker(right,name,choices.map(v=>F(v)+' '+unit),choices.indexOf(p[key]),i=>{
  p={...p,[key]:choices[i]};reset()
 }));
 button(right,T('Вернуть условия примера','Restore example settings'),()=>{
  p=defaults();selects.forEach((v,i)=>v.selectedIndex=settings[i][2].indexOf(p[settings[i][0]]));reset()
 });
 const energy=el(box,'details');energy.open=true;el(energy,'summary',T('Куда ушла энергия?','Where did the energy go?'));
 const balance=el(energy,'p'),balance2=el(energy,'p');
 el(energy,'small',T('В ваттах измеряют, как быстро передаётся энергия: один ватт — это один джоуль за секунду. Здесь энергию считаем от начала опыта.','Watts measure the rate of energy transfer. One watt for one second delivers one joule. Energy totals start at the beginning of this run.'));
 el(box,'h3',T('Проверь свой прогноз','Test your prediction'));
 el(box,'p',T('Какой провод нагреется сильнее за одно и то же время и при одном напряжении? Модель посчитает два случая по 60 секунд при 24 В и 3 Ом. Разница только в сечении провода.','Which wire gets hotter in the same time at the same voltage? Two independent 60-second runs at 24 V and 3 Ω. Only the cross-section changes.'));
 const choices=row(box,'row'),answer=el(box,'p');answer.setAttribute('role','status');
 for(const a of [1,2.5])button(choices,F(a)+' mm²',()=>{
  const runs=[1,2.5].map(area=>{
   const v={...defaults(),area};return advance(v,{...fresh(v),on:true},60).T
  });
  answer.textContent=(a===1?'✓ ':T('Посмотри на результат. ','Look at the result. '))+'1 mm² → '+F(runs[0])+' °C · '+F(2.5)+' mm² → '+F(runs[1])+' °C. '+T('У тонкого провода больше сопротивление и меньше масса. При этих условиях в нём выделилось больше энергии, а чтобы нагреть его на один градус, энергии нужно меньше.','The thin wire has higher resistance and less mass. Here it dissipated more energy and needed less energy per degree of warming.')
 });
 const info=el(box,'details');el(info,'summary',T('Модель, допущения и проверка','Model, assumptions and checks'));
 for(const text of [
  T('Для одного провода R = ρL/A · [1 + α(T − 20)]. L — длина, A — сечение. При 20 °C берём ρ = 0,01724 Ом·мм²/м и α = 0,00393 на градус.','Per lead R = ρL/A · [1 + α(T − 20)]. L is length and A is area. At 20 °C we use ρ = 0.01724 Ω·mm²/m and α = 0.00393 per degree.'),
  T('Для пары I = U/(R нагрузки + 2R), P = 2I²R. Скорость изменения температуры равна [P − G(T − T воздуха)]/C. Здесь C — теплоёмкость двух проводов, масса × 385 Дж/(кг·К). Плотность меди принята 8960 кг/м³.','For both leads I = U/(R load + 2R), P = 2I²R. Temperature changes at [P − G(T − T room)]/C. Here C is heat capacity of both wires, mass × 385 J/(kg·K). Assumed copper density is 8960 kg/m³.'),
  T('Теплоотдача G задана отдельно, сразу для двух проводов. Мы считаем, что температура по всему проводу одинаковая, нагрузка постоянная, а источник идеальный. Изоляции, перегрева в контактах и защиты в модели нет. При 100 °C расчёт останавливается: дальше модель не работает. Это не значит, что такая температура допустима. И выбирать по этому расчёту сечение для монтажа нельзя.','G is an independent heat transfer parameter for both wires. Temperature is uniform, load resistance fixed and the source ideal. Insulation, contact hot spots and protection are omitted. Computation stops at a model boundary of 100 °C. This is not a temperature rating or a wire sizing tool.'),
  T('Модель можно проверить, если отключить питание. Через время C/G разница температур провода и воздуха уменьшится до 36,8% от начальной.','Cooling check. With power off, the difference between wire and room temperature falls to 36.8% of its initial value after C/G seconds.')
 ])el(info,'p',text);
 function render(){
  const m=sample(p,z);
  tiles.replaceChildren();
  for(const [k,v] of [[T('Медь','Copper'),F(z.T)+' °C'],[T('Ток','Current'),F(m.I)+' A'],[T('Нагрев','Heating'),F(m.heat)+' W']]){
   const tile=row(tiles,'tile');el(tile,'small',k);el(tile,'b',v)
  }
  clear.hidden=!previous;
  const records=history.concat(previous||[]),low=Math.min(...records.map(v=>v.T));
  const end=Math.max(60,z.t,previous?.at(-1).t||0),high=Math.max(low+10,...records.map(x=>x.T));
  const x=v=>52+395*v.t/end,y=v=>151-116*(v.T-low)/(high-low);
  const points=series=>series.map(v=>x(v)+','+y(v)).join(' ');
  const path=points(history);
  const overlay=previous?'<polyline stroke="#b9adff" stroke-width="3" stroke-dasharray="6 4" fill="none" points="'+points(previous)+'"/>':'';
  graphic.innerHTML='<svg viewBox="0 0 470 194" aria-hidden="true"><g stroke="#69728e"><path d="M52 35H447 M52 151H447" /></g><g fill="#e2e5ff" font-size="16"><text x="3" y="40">'+Math.round(high)+'°</text><text x="3" y="156">'+F(low)+'°</text><text x="52" y="178">0</text><text x="447" y="178" text-anchor="end">'+F(end)+' s</text></g>'+overlay+'<polyline stroke="#ffcb6b"  stroke-width="4" fill="none" points="'+path+'"/><circle cx="'+x(z)+'" cy="'+y(z)+'" r="6" fill="#75efd2"/></svg>';
  caption.textContent=T('Температура меди во времени','Copper temperature over time')+' · '+F(z.t)+' s'+(previous?T(' · пунктир — прошлый опыт',' · dashed line = previous run'):'');
  toggle.textContent=z.on?T('Разомкнуть','Open switch'):T('Замкнуть','Close switch');toggle.setAttribute('aria-pressed',z.on);
  for(const b of [toggle,...steps])b.disabled=!!z.stopped;
  status.textContent=z.stopped?T('Провод нагрелся до 100 °C, дальше модель не работает. Расчёт остановлен, начни новый опыт.','Model boundary of 100 °C reached. Simulation stopped. Restart the experiment.'):z.on?T('Ключ замкнут. ','Circuit closed. ')+T('Нагрев минус теплоотдача','Heat input minus cooling')+' = '+F(m.heat-m.air)+' W.':z.T>p.ambient+.0005?T('Цепь разомкнута. Тока уже нет, но медь ещё отдаёт тепло воздуху.','Open circuit. Current is already zero but copper is still releasing heat.'):T('Цепь разомкнута. Температура равна комнатной.','Open circuit at room temperature.');
  readings.textContent=T('Два провода','Both leads')+' · '+F(2*m.R)+' Ω · '+T('падение','drop')+' '+F(2*m.R*m.I)+' V · '+T('остывание C/G','cooling C/G')+' '+F(m.C/p.G)+' s';
  balance.textContent=T('Источник ','Supply ')+F(z.source)+' J ≈ '+T('нагрузка ','load ')+F(z.load)+' J + '+T('нагрев проводов ','lead heating ')+F(z.heat)+' J';
  balance2.textContent=T('Нагрев проводов ','Lead heating ')+F(z.heat)+' J ≈ '+T('в меди ','stored ')+F(m.stored)+' J + '+T('в воздухе ','released ')+F(z.air)+' J'
 }
 render();
 if(location.hash==='#heat')requestAnimationFrame(()=>box.scrollIntoView())
}

