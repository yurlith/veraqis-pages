// Orthographic projection of circular plates, supports and coaxial lines.
// Only the chamber temperature is computed. Plate spacing is illustrative.
export function stack(root,L,supply,fmt){
 const el=(p,tag,txt='')=>{const n=document.createElement(tag);n.textContent=txt;p.append(n);return n};
 const view=document.createElement('div');view.className='cl-stack';
 root.querySelector('.cl-grid').before(view);
 const jump=el(root.querySelector('.cl-chapters'),'button',L('К модели ↓','Explore model ↓'));
 jump.type='button';
 jump.onclick=()=>{
  root.querySelector('.cl-film video').pause();
  view.tabIndex=-1;view.focus({preventScroll:true});view.scrollIntoView({block:'start'});
 };
 const canvas=el(view,'canvas'), c=canvas.getContext('2d');
 canvas.width=960;canvas.height=920;c.scale(2,2);
 canvas.setAttribute('role','img');
 const panel=el(view,'div'), title=el(panel,'strong',L('Криостат · 3D','Cryostat · 3D'));
 const hint=el(panel,'p',L('Поверни модель и выбери ступень. Измени напряжение и сравни нагрев камеры.','Rotate the model and select a stage. Change the supply voltage and compare chamber temperatures.'));
 const actions=el(panel,'div');actions.className='cl-row';
 let angle=.34,gap=0,selected=4,data,drag,frame;
 const names=L(['Экран 50 K','Экран 4 K','Испаритель','Холодная плита','Камера смешения'],['50 K shield','4 K shield','Still','Cold plate','Mixing chamber']);
 const notes=L(['Экран перехватывает тепловое излучение от корпуса.','Здесь охлаждают кабели, чтобы меньше тепла дошло до нижних ступеней.','Отсюда откачивают преимущественно ³He, поддерживая циркуляцию.','Промежуточная ступень отводит часть тепла от проводки.','Здесь находится чип. При неизменном сопротивлении удвоение тока через H увеличит нагрев H в четыре раза.'],['The shield intercepts thermal radiation from the enclosure.','Cooling the cables here reduces heat reaching the lower stages.','Primarily helium-3 is pumped out here to maintain circulation.','This intermediate stage intercepts heat from the wiring.','The chip sits here. At fixed resistance, doubling the current through H quadruples the heat it generates.']);
 const button=(host,label,fn)=>{const b=el(host,'button',label);b.type='button';b.onclick=fn;return b};
 const move=dir=>{angle+=dir*Math.PI/6;draw()};
 button(actions,'↶',()=>move(-1)).setAttribute('aria-label',L('Влево','Rotate left'));
 button(actions,'↷',()=>move(1)).setAttribute('aria-label',L('Вправо','Rotate right'));
 const expand=button(actions,L('Раздвинуть','Separate'),()=>{
  const open=expand.getAttribute('aria-pressed')!=='true';
  expand.setAttribute('aria-pressed',String(open));expand.textContent=open?L('Собрать','Assemble'):L('Раздвинуть','Separate');
  cancelAnimationFrame(frame);
  const from=gap,start=performance.now();
  function animate(now){
   const t=matchMedia('(prefers-reduced-motion: reduce)').matches?1:Math.min(1,(now-start)/440);
   gap=from+(Number(open)-from)*t*t*(3-2*t);draw();
   if(t<1)frame=requestAnimationFrame(animate);
  }
  frame=requestAnimationFrame(animate);
 });
 const tabs=el(panel,'div');tabs.className='cl-row';
 const buttons=names.map((n,i)=>{const b=button(tabs,i+1,()=>{selected=i;draw()});b.setAttribute('aria-label',n);return b});
 const text=el(panel,'p');text.setAttribute('aria-live','polite');
 const label=el(panel,'label'), out=el(label,'output'), slider=el(label,'input');
 slider.type='range';slider.min=supply.min;slider.max=supply.max;slider.step=supply.step;
 slider.setAttribute('aria-label',L('Напряжение источника','Supply voltage'));
 slider.oninput=()=>{supply.value=slider.value;supply.dispatchEvent(new Event('input',{bubbles:true}))};
 const status=el(panel,'b');status.className='cl-reading';
 el(panel,'small',L('Установившийся режим. 50 K и 4 K — названия ступеней. Рассчитана только температура камеры. Геометрия условная.','Steady state. 50 K and 4 K are stage names. Only chamber temperature is calculated. Geometry is illustrative.'));
 const Y=i=>220+(i-2)*(62+gap*22),R=[138,128,116,99,81],cx=177;
 const grad=(x,y,X,V,cols)=>{const g=c.createLinearGradient(x,y,X,V);cols.forEach((v,i)=>g.addColorStop(i/(cols.length-1),v));return g};
 function oval(x,y,r,b,fill,stroke){
  c.beginPath();c.ellipse(x,y,r,b,0,0,Math.PI*2);if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke()}
 }
 function wire(x,y,X,v,w,col){
  c.beginPath();c.moveTo(x,y);c.lineTo(X,v);c.strokeStyle=col;c.lineWidth=w;c.stroke()
 }
 const project=(a,r,y)=>[cx+r*Math.cos(a+angle),y+.24*r*Math.sin(a+angle)];
 function plate(i){
  const y=Y(i),r=R[i],b=.24*r;
  const metal=grad(cx-r,0,cx+r,0,['#7e4029','#ef9654','#ffe3a1','#cc743c','#874127','#ffce82','#ab5e35']);
  for(let j=12;j>0;j-=2)oval(cx,y+j,r,b,metal);
  oval(cx,y,r,b,grad(cx-r,y-b,cx+r,y+b,['#c47742','#ffdd92','#a85c35','#ffbd68']),'#ffdfa2');
  for(let j=1;j<8;j++)oval(cx,y,r*j/8,b*j/8,null,'#6a301b44');
  for(let j=0;j<16;j++){
   const [x,v]=project(j*Math.PI/8,r*.89,y);
   oval(x,v,4,1.7,'#673923');oval(x,v-1,2,1,'#ffe8bc')
  }
  if(i===selected){oval(cx,y+5,r+8,b+7,null,'#87ffe6');oval(cx,y+5,r+11,b+10,null,'#87ffe65c')}
  const col=i===4&&data.temp>20?'#ffae87':i===selected?'#8affdf':'#e5e4ff';
  wire(cx+r+4,y+5,338,y+5,1.4,col);
  oval(338,y+5,3,3,col);
  c.fillStyle=col;c.font='bold 21px system-ui';c.fillText(['1 · 50 K','2 · 4 K','3','4','5'][i],350,y+11);
  if(i===4){c.font='bold 23px system-ui';c.fillText(fmt(data.temp,2)+L(' мК',' mK'),330,y+41)}
 }
 function draw(){
  if(!data)return;
  const hot=data.temp>20;
  c.fillStyle=grad(0,0,480,460,['#272351','#0e102a','#171535']);c.fillRect(0,0,480,460);
  for(let x=9;x<480;x+=19)for(let y=10;y<460;y+=19)oval(x,y,.9,.9,'#bcb3ff33');
  const glow=c.createRadialGradient(cx,Y(4),0,cx,Y(4),126);
  glow.addColorStop(0,hot?'#ff743ca8':'#31eacf88');glow.addColorStop(1,'#12163000');c.fillStyle=glow;c.fillRect(0,0,480,460);
  for(let i=3;i>=0;i--){
   for(let j=0;j<18;j++){
    const a=j*Math.PI/9, rod=j%3===0;
    const p=project(a,R[i]*.74,Y(i)+10),q=project(a,R[i+1]*.74,Y(i+1));
    wire(...p,...q,rod?8:3,rod?'#898ea4':'#bd7543');
    wire(...p,...q,rod?3:1,rod?'#f0edff':'#ffefbe');
    const mid=p.map((n,k)=>(n+q[k])/2);
    if(rod)oval(...mid,5,3,'#e8ab62','#fff4d5');
   }
  }
  for(let i=4;i>=0;i--)plate(i);
  const y=Y(4)+16;
  for(let j=0;j<8;j++)wire(cx-28+j*8,y,cx-28+j*8,y+26,3,'#efb668');
  c.fillStyle='#131833';c.fillRect(cx-20,y+5,40,17);c.strokeStyle=hot?'#ff9462':'#76ffe1';c.lineWidth=2;c.strokeRect(cx-20,y+5,40,17);
  const copy=(selected+1)+' · '+names[selected]+'. '+notes[selected];
  if(text.textContent!==copy)text.textContent=copy;
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)));
 }
 canvas.onpointerdown=e=>{drag={x:e.clientX,a:angle};canvas.setPointerCapture(e.pointerId)};
 canvas.onpointermove=e=>{if(drag){angle=drag.a+(e.clientX-drag.x)*.018;draw()}};
 canvas.onpointerup=e=>{
  if(drag&&Math.abs(e.clientX-drag.x)<5){
   const box=canvas.getBoundingClientRect(),y=(e.clientY-box.top)*460/box.height;
   selected=Math.min(4,Math.max(0,Math.round((y-220)/(62+gap*22))+2));draw()
  }drag=null
 };
 canvas.onpointercancel=()=>drag=null;
 return d=>{
  data=d;slider.value=supply.value;
  out.textContent=L('Источник ','Supply ')+slider.value+L(' мВ',' mV');
  status.textContent=fmt(d.cold,2)+L(' мкВт',' µW')+'  →  '+fmt(d.temp,2)+L(' мК',' mK')+' · '+(d.temp>20?L('выше 20 мК','above 20 mK'):L('в пределах 20 мК','within 20 mK'));
  status.classList.toggle('hot',d.temp>20);
  canvas.setAttribute('aria-label',title.textContent+' · '+status.textContent);draw()
 }
}
