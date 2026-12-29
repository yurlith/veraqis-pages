import {mountFilm} from '../electric-films/film.js?v=1';
import {coil as coilModel} from '../electronics/engine.js';
const {zero,read,advance}=coilModel;

export function coil({root,T,F,el,row,button,picker}){
 const link=el(root.querySelector('.physics-links'),'a',T('Катушка и магнитное поле ↓','Coil and magnetic field ↓'),'btn ghost');
 link.href='#coil';
 const box=row(root,'panel');box.id='coil';root.querySelector('#rc-bench').after(box);
 el(box,'small',T('ЧАСТЬ 3  /  МАГНИТНОЕ ПОЛЕ','PART 3  /  MAGNETIC FIELD'));
 el(box,'h2',T('Батарею отключили. Почему ток ещё течёт?','Battery disconnected. Why is current still flowing?'));
 el(box,'p',T('Провод, свёрнутый в витки, образует катушку. Когда по нему течёт ток, вокруг витков возникает магнитное поле. Чтобы увеличить ток, источник должен передать полю энергию. Чем больше индуктивность L, тем медленнее растёт ток при том же напряжении на катушке.','A coil is a wire wound into turns. Current creates a magnetic field around them. Increasing the current requires energy from the source to build the field. Higher inductance L means slower current change for the same coil voltage.'));
 el(box,'p',T('Выбери «Батарея» и нажми «+ τ». Затем переведи ключ на «Контур». Сравни ток и напряжение до и после переключения. Нажми «+ τ» ещё раз.','Select Battery and press + τ. Then switch to Loop. Compare current and voltage on both sides of the changeover. Press + τ once more.'),'note');
 mountFilm(row(box,'film'),'coil');
 const layout=row(box,'coil-grid'),left=row(layout,'coil-left'),right=row(layout,'coil-right');
 const board=row(left,'board'),tiles=row(board,'readings'),schematic=row(board,'coil-switch'),chart=row(board,'trace');
 el(board,'small',T('Нажми на схему, чтобы перевести ключ. Золотая линия — ток во времени. Бирюзовое свечение показывает относительную силу поля при неизменной катушке.','Tap the circuit to switch. Gold shows current over time. The turquoise glow shows relative field strength for the same coil.'));
 const controls=row(left,'row');
 schematic.setAttribute('role','button');schematic.tabIndex=0;
 schematic.onclick=()=>change(!z.on);
 schematic.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!e.repeat)change(!z.on)}};
 const p={u:12,r:12,l:.12};
 let z=zero(),points=[z],report='',offAt=null;
 const value=(v,unit)=>F(v)+' '+unit;
 const source=button(controls,T('Батарея','Battery'),()=>change(true));
 const loop=button(controls,T('Контур','Loop'),()=>change(false));
 for(const f of [.25,1,5])button(controls,'+ '+(f===1?'':F(f))+'τ',()=>{
  const tau=read(p,z).tau;
  for(let k=0;k<Math.round(f*40);k++){z=advance(p,z,tau/40);points.push(z)}
  points=points.slice(-401);render()
 });
 button(controls,T('Сброс','Reset'),reset);
 const status=el(left,'p','','note');status.setAttribute('role','status');
 const before=el(left,'p');
 el(right,'b',T('Параметры цепи','Circuit settings'));
 for(const [key,name,items] of [['u',T('Батарея · В','Battery · V'),[12,24,36]],['r',T('Сопротивление · Ом','Resistance · Ω'),[6,12,24]],['l',T('Индуктивность · мГн','Inductance · mH'),[60,120,240]]]){
  const factor=key==='l'?1000:1;
  picker(right,name,items,items.indexOf(p[key]*factor),i=>{p[key]=items[i]/factor;reset()})
 }
 el(right,'small',T('Смена параметров начинает новый опыт. Переключение ключа сохраняет ток.','Changing a component restarts the experiment. Moving the switch preserves current.'));
 const scale=el(right,'p'),energy=el(right,'p','','note');
 el(right,'p',T('Постоянная времени τ = L/R. За одну τ ток проходит 63,2 % пути к новому значению. В контуре без источника через τ остаётся 36,8 % начального тока.','Time constant τ = L/R. In one τ current moves 63.2% of the way to its new value. In the loop without a source, 36.8% of the initial current remains after one τ.'));
 el(box,'h3',T('Что произойдёт с энергией поля?','What happens to field energy?'));
 el(box,'p',T('Включи батарею, дай току вырасти и выбери «Контур». Сколько энергии поля останется через одну τ? Выбери прогноз, затем проверь его на своей схеме.','Connect the battery, let current rise and select Loop. How much field energy remains after one τ? Choose a prediction and check it on your circuit.'));
 const options=row(box,'row'),answer=el(box,'p');answer.setAttribute('role','status');
 const guesses=[13.5,36.8,63.2].map((n,k)=>button(options,F(n)+' %',()=>{
  if(z.on||offAt===null){answer.textContent=T('Сначала накопи энергию, затем выбери «Контур».','Store energy first, then select Loop.');return}
  const start=read(p,offAt),end=read(p,advance(p,offAt,start.tau));
  answer.textContent=(k===0?'✓ ':T('Сравни ток и энергию. ','Compare current and energy. '))+value(start.field*1000,'mJ')+' → '+value(end.field*1000,'mJ')+' · '+F(100*end.field/start.field)+' %. '+T('Энергия зависит от квадрата тока. В поле остаётся около 13,5 %, остальное переходит в тепло резистора.','Energy scales with current squared. About 13.5% remains in the field and the resistor dissipates the rest as heat.');
  guesses.forEach((g,i)=>g.setAttribute('aria-pressed',k===i))
 }));
 const info=el(box,'details');el(info,'summary',T('Направление тока, формулы и границы модели','Current direction, equations and limits'));
 for(const t of [
 T('В положении «Контур» ключ соединяет резистор с обратным проводом. Батарея больше не питает цепь. Изменение магнитного поля поддерживает прежнее направление тока через резистор, пока поле отдаёт энергию.','Loop connects the resistor to the return path. The battery no longer supplies the circuit. The changing magnetic field sustains current through the resistor in its original direction while releasing energy.'),
 T('В отличие от катушки, у конденсатора в предыдущем опыте сохраняется напряжение в момент переключения. Здесь непрерывен ток, а напряжение на катушке может измениться сразу.','In the preceding capacitor experiment, voltage is continuous at the switching instant. Here current is continuous and coil voltage can change immediately.'),
 T('Напряжение катушки измеряем слева направо. Uᴸ = L·dI/dt = U − IR. В контуре U = 0. Энергия поля W = LI²/2. Ток через время t равен U/R + (I₀ − U/R)·exp(−t/τ).','We measure coil voltage left to right. Uᴸ = L·dI/dt = U − IR. In Loop, U = 0. Field energy W = LI²/2. Current after time t is U/R + (I₀ − U/R)·exp(−t/τ).'),
 T('Ключ идеальный, путь для тока есть всегда. L постоянна. Все потери отнесены к R. Разрыв цепи без обратного пути, искрение, насыщение сердечника и паразитная ёмкость здесь не моделируются.','The ideal switch always leaves a current path. L is constant. R represents all losses. This model excludes an interrupted path, arcing, core saturation and stray capacitance.')
 ])el(info,'p',t);
 function clearAnswer(){answer.textContent='';guesses.forEach(b=>b.removeAttribute('aria-pressed'))}
 function reset(){z=zero();points=[z];offAt=null;report='';clearAnswer();render()}
 function change(on){
  if(z.on===on)return;
  const old=read(p,z);z={...z,on};const now=read(p,z);
  offAt=!on&&old.field>=.00001?z:null;
  report=T('В момент переключения при ','At changeover at ')+value(z.t*1000,'ms')+' · I = '+value(z.i,'A')+' · Uᴸ '+value(old.vl,'V')+' → '+value(now.vl,'V');
  clearAnswer();render()
 }
 function render(){
  const m=read(p,z),full=p.u/p.r,k=z.i/full;
  schematic.setAttribute('aria-label',z.on?T('Перейти на замкнутый контур','Switch to loop'):T('Подключить батарею','Connect battery'));
  source.setAttribute('aria-pressed',z.on);loop.setAttribute('aria-pressed',!z.on);
  tiles.replaceChildren();
  for(const [name,v] of [[T('Ток','Current'),value(z.i,'A')],['Uᴸ',value(m.vl,'V')],[T('Поле','Field'),value(m.field*1000,'mJ')]]){
   const d=row(tiles,'tile');el(d,'small',name);el(d,'b',v)
  }
  schematic.innerHTML='<svg viewBox="0 0 460 184" aria-hidden="true"><g stroke-width="4" fill="none" stroke-linejoin="round" stroke="#aebcdf">'+
   '<path d="M37 69V44H98 M37 119V151H424V78H393 M98 111V151 M147 78H174 M240 78H265"/>'+
   '<circle cx="37" cy="94" r="25"/><circle cx="98" cy="44" r="5"/><circle cx="98" cy="111" r="5"/>'+
   '<path stroke="#ffcb6b" d="M147 78L103 '+(z.on?44:111)+'"/><rect x="174" y="62" width="66" height="32" rx="4"/>'+
   '<g stroke="#71efd6" opacity="'+k+'"><ellipse cx="329" cy="70" rx="78" ry="38"/><ellipse cx="329" cy="70" rx="86" ry="49"/></g>'+
   '<path stroke="#71efd6" d="M265 78'+('a16 24 0 0 1 32 0').repeat(4)+'"/>'+
   (z.i>.0005?'<path stroke="#ffcb6b" d="M248 151h-52l11 -9m-11 9l11 9"/>':'')+
   '</g><g font-size="19" fill="white" text-anchor="middle"><text x="37" y="100">±</text><text x="47" y="26">'+p.u+' V</text><text x="207" y="84">R</text><text x="329" y="106">L</text><text x="280" y="48">'+(m.vl<-.0005?'−':m.vl>.0005?'+':'')+'</text><text x="377" y="48">'+(m.vl<-.0005?'+':m.vl>.0005?'−':'')+'</text></g></svg>';
  const from=points[0].t,end=Math.max(5*m.tau,z.t);
  const x=v=>55+376*(v.t-from)/(end-from),y=v=>121-100*v.i/full;
  chart.innerHTML='<svg viewBox="0 0 460 160" aria-hidden="true"><path stroke="#8391ba" fill="none" d="M55 21V121H431 M55 21H431"/><polyline stroke="#ffcb6b" stroke-width="4" fill="none" points="'+points.map(v=>x(v)+','+y(v)).join(' ')+'"/><circle cx="'+x(z)+'" cy="'+y(z)+'" r="5" fill="#71efd6"/><g font-size="17" fill="white"><text x="5" y="27">'+F(full)+' A</text><text x="5" y="125">0</text><text x="55" y="146">'+F(from*1000)+' ms</text><text x="431" text-anchor="end" y="146">'+F(end*1000)+' ms</text></g></svg>';
  status.textContent='t = '+value(z.t*1000,'ms')+' · '+(z.on?T('Батарея питает цепь. Ток стремится к ','Battery connected. Current approaches ')+value(full,'A'):z.i>.0005?T('Ток сохраняет направление и убывает. Поле отдаёт энергию.','Current keeps its direction and falls. The field releases energy.'):T('Контур замкнут без батареи. Ток практически нулевой.','Loop closed without battery. Current is effectively zero.'));
  before.textContent=report;
  scale.textContent='τ = '+value(m.tau*1000,'ms')+' · Uᴿ = '+value(m.vr,'V');
  energy.textContent=T('От батареи ','Battery ')+value(1000*z.source,'mJ')+' ≈ '+T('тепло ','heat ')+value(1000*z.heat,'mJ')+' + '+T('поле ','field ')+value(1000*m.field,'mJ')
 }
 render();if(location.hash==='#coil')requestAnimationFrame(()=>box.scrollIntoView())
}

