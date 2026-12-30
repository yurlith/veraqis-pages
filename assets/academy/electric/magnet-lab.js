import {magnetic} from '../electronics/engine.js';
const {wire,solenoid,core,relay,transformer,motor,rest,move}=magnetic;
import {draw} from './magnet-draw.js';
export function magnets({root,T,F,el,row,button,picker}){
 const link=el(root.querySelector('.physics-links'),'a',T('От поля до двигателя · 6 опытов ↓','Fields to motors · 6 labs ↓'),'btn ghost');
 link.href='#magnets';
 const box=row(root,'panel');box.id='magnets';root.querySelector('#coil').after(box);
 el(box,'small',T('ЭЛЕКТРОМАГНЕТИЗМ','ELECTROMAGNETISM'));
 el(box,'h2',T('От поля до двигателя','From fields to motors'));
 const names=T(['Провод','Витки','Сердечник','Реле','Трансформатор','Двигатель'],['Wire','Turns','Core','Relay','Transformer','Motor']);
 const nav=row(box,'mag-nav'),title=el(box,'h3'),intro=el(box,'p'),task=el(box,'p','','note');
 const layout=row(box,'mag-layout'),board=row(layout,'board'),tiles=row(board,'readings'),fig=row(board,'mag-art'),caption=el(board,'small');
 const controls=row(layout,'mag-controls'),values=el(box,'p','','mag-values'),actions=row(box,'row'),feedback=el(box,'p');
 feedback.setAttribute('role','status');
 const info=el(box,'details');el(info,'summary',T('Как считается и что упрощено','Equations and assumptions'));const limits=el(info,'p');
 let k,s,check,frame=0,play;
 const buttons=names.map((name,i)=>button(nav,(i+1)+' · '+name,()=>start(i)));
 const press=(name,fn)=>button(controls,name,()=>{fn();render()});
 const pick=(name,key,items,labels=items)=>picker(controls,name,labels,items.indexOf(s[key]),i=>{s[key]=items[i];render()});
 const q=(v,unit)=>F(v)+' '+unit;
 function configure(head,body,goal,model){
  title.textContent=head;intro.textContent=body;task.textContent=goal;limits.textContent=model
 }
 function start(i){
  cancelAnimationFrame(frame);frame=0;play=null;
  k=i;buttons.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
  controls.replaceChildren();info.open=false;
  if(k===0){
   s={i:1,r:10};
   configure(T('Куда направлено поле?','Which way does the field point?'),
    T('Смотри вдоль провода. Точка означает ток к тебе, крест — от тебя. Направь большой палец правой руки по току. Согнутые пальцы покажут направление магнитного поля.','Look along the wire. A dot means current toward you and a cross means away. Point your right thumb along the current. Curled fingers indicate field direction.'),
    T('Начни с поля 20 мкТл. Увеличь расстояние от оси вдвое и разверни ток. Как изменятся длина и направление стрелки B?','Start at 20 µT. Double the distance from the axis and reverse the current. What happens to the length and direction of arrow B?'),
    T('B = μ₀I/(2πr). Так считают поле длинного тонкого прямого провода. Стрелка справа показывает поле у датчика. 1 мкТл — миллионная часть тесла.','B = μ₀I/(2πr). Long thin straight wire. The arrow on the right shows the sensor reading. A microtesla is one millionth of a tesla.'));
   pick(T('Расстояние от оси · мм','Distance from axis · mm'),'r',[5,10,20,30,40]);
   pick(T('Сила тока · А','Current magnitude · A'),'i',[1,2]);
   s.reverse=false;press(T('Развернуть ток','Reverse current'),()=>s.reverse=!s.reverse);
   check=()=>s.reverse&&s.r===20&&s.i===1
  }else if(k===1){
   s={n:100};
   configure(T('Что дают дополнительные витки?','What do extra turns do?'),
    T('Внутри длинной катушки поля соседних витков складываются. Источник поддерживает ток 1 А. Число витков обозначено N.','Inside a long coil the fields of nearby turns add. A source maintains 1 A. N is the turn count.'),
    T('Сделай поле вдвое сильнее, но длину катушки оставь прежней, 20 см.','Double the field while keeping the coil 20 cm long.'),
    T('B ≈ μ₀NI/ℓ в середине длинной воздушной катушки. Ослабление поля у краёв и нагрев не учитываем. Одна петля на рисунке — это 20 витков.','B ≈ μ₀NI/ℓ near the middle of a long air coil. End effects and heating are omitted. Each drawn loop represents 20 turns.'));
   pick(T('Витки N','Turns N'),'n',[100,200,300,400,600]);check=()=>s.n===200
  }else if(k===2){
   s={h:500};
   configure(T('Почему поле растёт всё медленнее?','Why does field growth slow down?'),
    T('У магнитного материала есть предел намагничивания. Горизонтальная ось H показывает, насколько сильно катушка намагничивает материал. Вертикальная ось B показывает результат в теслах.','Magnetization has a limit. Horizontal H measures the magnetizing field applied by the coil. Vertical B shows the resulting flux density in teslas.'),
    T('Увеличивай H и найди первое значение, при котором следующие 100 А/м прибавят к B меньше 5 мТл.','Find the first available H where another 100 A/m adds less than 5 mT.'),
    T('H = NI/ℓ. Сердечник замкнутый, без воздушного зазора. B = μ₀H + 1,5 tanh(H/500) Тл. Это учебная кривая, гистерезиса в ней нет. Кривую настоящей стали нужно измерять.','H = NI/ℓ for a closed magnetic path without a gap. B = μ₀H + 1.5 tanh(H/500) T. Synthetic curve without hysteresis. Real steel needs measured data.'));
   const fields=[0,250,500,750,1000,1250,1500,1750,2000,2500];
   pick('H · A/m','h',fields);check=()=>s.h===fields.find(h=>core(h+100).b-core(h).b<.005)
  }else if(k===3){
   s={v:0,closed:false};
   configure(T('Почему реле помнит прошлое?','Why does a relay remember?'),
    T('Слева катушка управляет контактом, справа отдельная батарея питает лампу. Чтобы контакт замкнулся, на катушке нужно 9 В. А разомкнётся он, только когда напряжение упадёт до 3 В и ниже.','The left coil controls a contact. A separate battery powers the lamp on the right. The coil needs 9 V to pull in. Once closed, it releases at 3 V or less.'),
    T('Сначала подай 6 В, потом 12 В и снова 6 В. Убедись, что при 6 В лампа может и гореть, и не гореть.','Try 6 V, then 12 V and back to 6 V. Obtain two different lamp states at 6 V.'),
    T('Пороги срабатывания учебные: 75 и 25 мА. Сопротивление катушки 120 Ом. Вместо лампы в расчёте стоит сопротивление 60 Ом при 12 В. Ток считаем уже установившимся, без задержек и дребезга контактов.','Illustrative thresholds of 75 and 25 mA. Coil 120 Ω. Lamp represented by 60 Ω at 12 V. Steady currents without mechanical delays or contact bounce.'));
   pick(T('Питание катушки · В','Coil voltage · V'),'v',[0,3,6,9,12]);check=()=>s.seenOff&&s.seenOn
  }else if(k===4){
   s={u:240,n:120,closed:true};
   configure(T('Меньше вольт — больше ампер?','Fewer volts, more amps?'),
    T('Переменный ток создаёт магнитный поток, который всё время меняется и поэтому наводит напряжение во второй обмотке. Слева 240 витков. Справа ты задаёшь число витков и подключаешь нагрузку.','AC produces changing magnetic flux, inducing voltage in the second winding. The left winding has 240 turns. Set the right turn count and connect the load.'),
    T('Получи 24 В из 240 В при подключённой нагрузке 24 Ом. Сравни токи обеих обмоток.','Produce 24 V from 240 V with the 24 Ω load connected. Compare the two winding currents.'),
    T('U₂/U₁ = N₂/N₁. Для идеального трансформатора с активной нагрузкой U₁I₁ = U₂I₂. Значения действующие, частота 50 Гц. Нет потерь и тока намагничивания. Витки показаны условно.','U₂/U₁ = N₂/N₁. For an ideal transformer with resistive load U₁I₁ = U₂I₂. RMS at 50 Hz. No losses or magnetizing current. Turns are schematic.'));
   pick('U₁ · V AC','u',[12,24,36,240,380]);pick('N₂','n',[12,24,48,120,240,480]);
   press(T('Переключить нагрузку','Toggle load'),()=>s.closed=!s.closed);
   check=()=>s.u===240&&s.n===24&&s.closed
  }else{
   s={u:12,d:0,on:false,z:rest()};
   configure(T('Почему при пуске двигателя ток больше?','Why is starting current higher?'),
    T('Ток создаёт вращающий момент. Когда двигатель крутится, он сам создаёт напряжение, направленное против питания. Оно называется противо-ЭДС. Чем быстрее вращение, тем меньше ток при том же питании.','Current produces torque. The spinning motor generates a voltage opposing the supply, called back EMF. At fixed voltage, faster rotation means less current.'),
    T('Включи 12 В без нагрузки. Продвинь время на 2 с. Запомни обороты, включи тяжёлую нагрузку и добавь ещё 2 с.','Switch on 12 V at no load. Advance 2 s. Note the speed, select heavy load and advance another 2 s.'),
    T('Двигатель постоянного тока. I = (U − Kω)/R, J·dω/dt = KI − (b + d)ω. R = 2 Ом, K = 0,1 в СИ, J = 0,002 кг·м², b = 0,001. Момент нагрузки равен dω. Индуктивность якоря не учитываем. Если отключить питание, ток равен нулю, а ротор крутится по инерции.','DC motor. I = (U − Kω)/R, J·dω/dt = KI − (b + d)ω. R = 2 Ω, K = 0.1 in SI, J = 0.002 kg·m², b = 0.001. Load torque is dω. Armature inductance omitted. With the circuit open current is zero and the rotor coasts.'));
   pick('U · V DC','u',[12,24,36]);
   pick(T('Нагрузка','Load'),'d',[0,.002,.005,.01],T(['Нет','Лёгкая','Средняя','Тяжёлая'],['None','Light','Medium','Heavy']));
   press(T('Питание вкл / выкл','Power on / off'),()=>s.on=!s.on);
   const tick=t=>{
    s.z=move(s,s.z,t);
    if(s.on&&s.u===12&&!s.d&&s.z.w>99)s.base=s.z.w;
    if(s.base&&s.on&&s.u===12&&s.d===.01&&s.z.w<38)s.result=s.z.w
   };
   for(const t of [.1,.5,2])press('+ '+q(t,'s'),()=>tick(t));
   play=button(controls,T('Запустить время × 0,1','Run clock × 0.1'),()=>{
    if(frame){cancelAnimationFrame(frame);frame=0;render();return}
    let last=performance.now();
    function animate(now){
     const dt=Math.min(100,Math.max(0,now-last));last=now;
     tick(dt/10000);frame=requestAnimationFrame(animate);render(true)
    }
    frame=requestAnimationFrame(animate);render()
   });
   el(controls,'small',T('Время в модели идёт в 10 раз медленнее. Зелёная точка отмечает положение ротора.','Clock runs at one tenth speed. The green dot marks rotor position.'));
   check=()=>!!s.result
  }
  render()
 }
 function render(running=false){
  if(!running)feedback.textContent='';
  if(play)play.textContent=frame?T('Пауза','Pause'):T('Запустить время × 0,1','Run clock × 0.1');
  let m,items,text,detail;
  if(k===0){
   m=wire(s.reverse?-s.i:s.i,s.r/1000)*1e6;
   items=[['I',q(s.i,'A')],['r',q(s.r,'mm')],['B',q(Math.abs(m),'µT')]];
   text=s.reverse?T('Ток от тебя · поле по часовой стрелке','Current away · clockwise field'):T('Ток к тебе · поле против часовой стрелки','Current toward you · counterclockwise field');
   detail='|B| = μ₀I / (2πr) = '+q(Math.abs(m),'µT')
  }else if(k===1){
   m=solenoid(1,s.n,.2)*1000;
   items=[['I','1 A'],['N',s.n],['B',q(m,'mT')]];
   text=T('Поле вдоль оси воздушной катушки','Axial field of the air coil');
   detail='N / ℓ = '+F(s.n/.2)+' m⁻¹ · B = '+q(m,'mT')
  }else if(k===2){
   m=core;const b=core(s.h).b,delta=core(s.h+100).b-b;
   items=[['H',q(s.h,'A/m')],['B',q(b,'T')],['ΔB',q(delta*1000,'mT')]];
   text=T('Точка на кривой намагничивания','Operating point on the magnetization curve');
   detail='H + 100 A/m → B = '+q(b+delta,'T')+' · ΔB = '+q(delta*1000,'mT')
  }else if(k===3){
   m=relay(s.v,s.closed);s.closed=m.closed;
   if(s.v===6)s[m.closed?'seenOn':'seenOff']=true;
   items=[['U',q(s.v,'V')],['I₁',q(m.i*1000,'mA')],['I₂',q(m.load,'A')]];
   text=m.closed?T('Контакт замкнут · лампа горит','Contact closed · lamp on'):T('Контакт разомкнут · лампа погашена','Contact open · lamp off');
   detail=T('При 6 В проверено состояний','States observed at 6 V')+' · '+(+!!s.seenOff + +!!s.seenOn)+' / 2'
  }else if(k===4){
   m=transformer(s.u,s.n,s.closed);
   items=[['U₂',q(m.out,'V')],['I₁',q(m.i1,'A')],['I₂',q(m.i2,'A')]];
   text=s.closed?T('Нагрузка подключена','Load connected'):T('Холостой ход · на выходе есть напряжение','Open secondary · voltage remains');
   detail='P₁ = P₂ = '+q(m.p,'W')+' · U₂ / U₁ = '+F(s.n/240)
  }else{
   m=motor(s,s.z);
   const rpm=w=>q(w*30/Math.PI,T('об/мин','rpm'));
   items=[['t',q(s.z.t,'s')],['I',q(m.i,'A')],['E',q(m.emf,'V')]];
   text=(s.on?T('Включён','Powered'):T('Без питания','Disconnected'))+' · '+rpm(s.z.w)+' · '+q(m.torque,'N·m');
   detail=T('Питание ','Input ')+q(m.input,'W')+T(' · нагрузка ',' · load ')+q(m.output,'W')+T(' · потери ',' · losses ')+q(m.friction+m.copper,'W')+T(' · изменение энергии ротора ',' · rotor energy rate ')+q(m.kineticRate,'W')+(s.base?T(' · без нагрузки ',' · unloaded ')+rpm(s.base):'')
  }
  tiles.replaceChildren();for(const [name,v] of items){const d=row(tiles,'tile');el(d,'small',name);el(d,'b',v)}
  fig.innerHTML=draw(k,s,m);caption.textContent=text;values.textContent=detail
 }
 button(actions,T('Проверить','Check'),()=>{
  const hints=T(['Расстояние удвоилось, поле стало вдвое слабее и сменило направление.','Ток прежний, витков N вдвое больше, и поле стало вдвое сильнее.','Сердечник близок к насыщению. Он добавляет к полю всё меньше.','При 6 В ток равен 50 мА. Этого хватает, чтобы удержать контакт замкнутым, но не хватает, чтобы его замкнуть.','Во второй обмотке ток 1 А, в первой 0,1 А. Мощность в обеих одинаковая, 24 Вт.','Под нагрузкой обороты и противо-ЭДС упали, поэтому ток вырос.'],['Doubling distance halved the field. Reversing current reversed its direction.','At fixed current, doubling turns doubled the field.','Near saturation, magnetization grows more slowly.','At 6 V, 50 mA holds a closed relay but cannot pull it in.','Secondary current is 1 A and primary current 0.1 A. Both powers are 24 W.','Under load the speed and back EMF fell, increasing current.']);
  feedback.textContent=check()?'✓ '+hints[k]:T('Пока не совпало. Сравни показания с условием выше.','Not yet. Compare your readings with the task above.')
 }).className='accent';
 button(actions,T('Сброс','Reset'),()=>start(k));
 button(actions,T('Дальше →','Next →'),()=>{start((k+1)%6);box.scrollIntoView()});
 start(0);if(location.hash==='#magnets')requestAnimationFrame(()=>box.scrollIntoView())
}
