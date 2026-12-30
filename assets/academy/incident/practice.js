import {problem,ids} from './problems.js';
export function practice(root,cases){
 const ru=document.documentElement.lang.startsWith('ru'),L=(r,e)=>ru?r:e;
 const names=[L('Начальный','Beginner'),L('Средний','Intermediate'),L('Сложный','Advanced')];
 const intro=[L('Выбери один ответ.','Choose one answer.'),L('Введи целое число. Потом можно взять новые числа и решить ещё раз.','Enter a whole number. Change the data to practise again.'),L('Отметь все подходящие варианты. Ответов может быть несколько.','Select every matching option. There may be several.')];
 const make=(p,tag,value='',cls='')=>{const x=document.createElement(tag);x.textContent=value;x.className=cls;p.append(x);return x};
 const btn=(p,text,fn,cls)=>{const x=make(p,'button',text,cls);x.type='button';x.onclick=fn;return x};
 const box=make(root,'div','','problem-box');
 box.id='practice';
 const link=make(root,'a',L('Перейти к 36 задачам ↓','Go to 36 problems ↓'));link.href='#practice';root.querySelector('h2').after(link);
 const bar=make(box,'div','','problem-bar');
 make(bar,'h3',L('Практикум · 36 задач','Practice · 36 problems'));
 const total=make(bar,'b');
 const meter=make(box,'progress');meter.max=36;meter.setAttribute('aria-label',L('Решено','Solved'));
 const tabs=make(box,'div','','problem-levels');
 const desc=make(box,'p');
 const nav=make(box,'div','','problem-nav');
 const pane=make(box,'div','','problem-pane');
 const key=i=>'vq.problems.1.'+ids[Math.floor(i%12/2)]+'.'+(2*Math.floor(i/12)+i%2);
 const saved=new Set();
 function reload(){
  try{for(let i=0;i<36;i++)if(localStorage.getItem(key(i))==='1')saved.add(i)}catch{}
 }
 reload();
 const local=ids.indexOf(root.dataset.drill);
 let index=local<0?0:local*2,level=0,a=0,b=0;
 const firstOpen=j=>{
  const base=j*12;
  if(local>=0)return base+local*2+(saved.has(base+local*2)&&!saved.has(base+local*2+1)?1:0);
  for(let i=base;i<base+12;i++)if(!saved.has(i))return i;
  return base;
 };
 const levels=names.map((name,i)=>btn(tabs,name,()=>render(firstOpen(i))));
 const nums=Array.from({length:12},(_,i)=>btn(nav,String(i+1),()=>render(level*12+i)));
 function update(){
  total.textContent=saved.size+' / 36';meter.value=saved.size;
  levels.forEach((button,j)=>{
   const score=[...saved].filter(i=>Math.floor(i/12)===j).length;
   button.textContent=names[j]+' · '+score+'/12';
   button.setAttribute('aria-pressed',String(j===level));
  });
  nums.forEach((button,j)=>{
   const i=12*level+j;
   button.textContent=(saved.has(i)?'✓ ':'')+(j+1);
   button.setAttribute('aria-pressed',String(index===i));
   button.title=cases.find(c=>c.id===ids[Math.floor(j/2)]).name;
   button.setAttribute('aria-label',button.textContent+' · '+button.title);
  });
 }
 function render(i,focus=false){
  index=i;level=Math.floor(i/12);update();
  const id=ids[Math.floor(i%12/2)],n=level*2+i%2;
  const before=a;
  a=6+Math.floor(Math.random()*14);if(a===before)a=a===19?6:a+1;
  b=2+Math.floor(Math.random()*8);
  const q=problem(id,n,ru,a,b);
  desc.textContent=intro[level];
  pane.replaceChildren();
  make(pane,'small',cases.find(c=>c.id===id).name+' · '+(i%12+1)+' / 12');
  const title=make(pane,'h4',q.question);title.tabIndex=-1;
  if(focus)title.focus({preventScroll:true});
  const form=make(pane,'form');let input;
  if(q.header)make(form,'b',q.header);
  if(q.options){
   const order=q.options.map((_,j)=>j);
   for(let j=order.length-1;j>0;j--){const k=Math.floor(Math.random()*(j+1));[order[j],order[k]]=[order[k],order[j]]}
   for(const j of order){
    const label=make(form,'label');
    const x=make(label,'input');x.type=level===0?'radio':'checkbox';x.name='choice';x.value=j;
    make(label,'span',q.options[j]);
   }
  }else{
   input=make(form,'input');input.type='text';input.inputMode='numeric';input.autocomplete='off';input.maxLength=8;
   input.setAttribute('aria-label',L('Ответ','Answer'));input.placeholder=L('Твой ответ','Your answer');
  }
  const actions=make(form,'div','','problem-actions');
  const check=make(actions,'button',L('Проверить','Check'),'verify-task');check.type='submit';
  if(input)btn(actions,L('Новые числа','New numbers'),()=>render(i,true),'new-numbers');
  const feedback=make(pane,'div','','task-feedback');feedback.setAttribute('role','status');
  let attempts=0;
  form.onsubmit=e=>{
   e.preventDefault();if(check.disabled)return;
   const selected=Array.from(form.querySelectorAll(':checked'),x=>Number(x.value));
   if(input?!/^\d+$/.test(input.value.trim()):!selected.length){
    feedback.textContent=input?L('Введи целое число.','Enter a whole number.'):L('Выбери ответ.','Choose an answer.');return;
   }
   const good=input?Number(input.value.trim())===q.answer:selected.length===q.correct.length&&selected.every(v=>q.correct.includes(v));
   if(!good){
    attempts++;
    feedback.textContent=L('Попробуй ещё раз. ','Try again. ')+(input?q.hint:q.why);
    if(attempts===2){
     const explanation=make(pane,'details');
     make(explanation,'summary',L('Показать решение','Reveal solution'));
     make(explanation,'p',input?q.why:q.correct.map(j=>q.options[j]).join(' · '));
    }
    return;
   }
   saved.add(i);update();
   let warning='';
   try{localStorage.setItem(key(i),'1')}catch{warning=L(' Решённые задачи запомнятся только до перезагрузки страницы.',' Progress lasts until reload.')}
   feedback.textContent=L('Верно! ','Correct! ')+q.why+warning;
   for(const el of form.querySelectorAll('input,button[type=submit]'))el.disabled=true;
   const next=btn(pane,L('Следующая задача →','Next problem →'),()=>{
    let j=(i+1)%36;
    if(saved.size<36)while(saved.has(j))j=(j+1)%36;
    render(j,true);box.scrollIntoView({block:'nearest'});
   },'next-problem');
   if(saved.size===36)make(pane,'p',L('Все 36 задач решены. Можно повторить любой уровень.','All 36 solved. Replay any level.'));
   next.focus({preventScroll:true});
  };
 }
 render(firstOpen(0));
 window.addEventListener('pageshow',()=>{reload();update()});
 window.addEventListener('storage',()=>{reload();update()});
}
