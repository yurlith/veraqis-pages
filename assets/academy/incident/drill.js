import {practice} from './practice.js';
import {cases} from './cases.js';
const root=document.getElementById('incident');
const ru=document.documentElement.lang.startsWith('ru');
const L=(r,e)=>ru?r:e,T=pair=>pair[ru?0:1];
const el=(p,t,s='',cls='')=>{const e=document.createElement(t);e.className=cls;e.textContent=s;p.append(e);return e};
const button=(p,label,action,cls='')=>{const b=el(p,'button',label,cls);b.type='button';b.onclick=action;return b};
const saveKey=id=>'vq.defense.v1.'+id;
const completed=new Set();
for(const c of cases)try{if(localStorage.getItem(saveKey(c.id))==='1')completed.add(c.id)}catch{}
const home=!root.dataset.drill;
const prefix=ru?'/academy/ru/blockchain-zero/':'/academy/blockchain-zero/';
const counter=el(root,'p','','incident-score');
function score(){counter.textContent=L('Пройдено в этом браузере · ','Completed in this browser · ')+completed.size+' / '+cases.length}
score();
if(home){
 const list=el(root,'div','','incident-list');
 for(const c of cases){
  const a=el(list,'a');a.href=prefix+c.id+'/#incident';
  el(a,'small',(completed.has(c.id)?'✓ ':'')+c.name+' · '+c.date);
  el(a,'b',T(c.title));
 }
 window.addEventListener('pageshow',()=>{
  cases.forEach((c,i)=>{
   try{if(localStorage.getItem(saveKey(c.id))==='1')completed.add(c.id)}catch{}
   list.children[i].firstChild.textContent=(completed.has(c.id)?'✓ ':'')+c.name+' · '+c.date;
  });score();
 });
}else{
 const c=cases.find(item=>item.id===root.dataset.drill);
 el(root,'small',c.name+' · '+c.date);
 el(root,'h3',T(c.title));el(root,'p',T(c.fact));
 el(root,'small',c.ref);
 const panel=el(root,'div','','response-panel');
 const top=el(panel,'div','','response-top'),phase=el(top,'b');
 button(top,L('Заново ↺','Reset ↺'),reset,'retry');
 el(panel,'p',T(c.goal));
 const metric=el(panel,'small',T(c.metric));
 const grid=el(panel,'div','','monitors');
 const all=c.bad===-1;
 const switches=c.values.map((v,i)=>{
  const btn=button(grid,'',()=>toggle(i));
  el(btn,'span',String.fromCharCode(65+i));el(btn,'strong',v);el(btn,'small');
  return btn;
 });
 const feedback=el(panel,'div','','incident-note');feedback.setAttribute('role','status');
 const actions=el(panel,'div','','response-actions');
 const log=el(panel,'ol','','incident-log');
 const footer=el(root,'p');
 const index=el(footer,'a',L('Все тренировки','All drills'));index.href=prefix+'#incident';
 const next=cases[(cases.indexOf(c)+1)%cases.length];el(footer,'span',' · ');
 const link=el(footer,'a',next.name+' →');link.href=prefix+next.id+'/#incident';
 let selected,locked,stage,errors;
 function paint(){
  const names=[L('Найди проблему','Find the issue'),L('Останови ущерб','Contain the risk'),L('Устрани причину','Remediate'),L('Проверь результат','Verify recovery'),L('Восстановлено','Recovered')];
  phase.textContent=(stage<4?(stage+1)+'/4 · ':'✓ ')+names[stage];
  switches.forEach((b,i)=>{
   b.disabled=stage!==0;b.setAttribute('aria-pressed',String(selected.has(i)));
   b.children[1].textContent=stage===4&&selected.has(i)?c.result:c.values[i];
   b.lastChild.textContent=stage===4?L('Проверено','Checked'):selected.has(i)?locked?L('Отключён','Paused'):L('Выбрано','Selected'):L('Источник','Source');
  });
 }
 function note(s,fail=false){
  feedback.textContent=s;feedback.classList.toggle('mistake',fail);if(fail)errors++;
 }
 function advance(text){
  el(log,'li',text);stage++;paint();menu();
  if(stage<4){note(text);actions.querySelector('button').focus({preventScroll:true})}
 }
 function toggle(i){
  if(stage!==0)return;
  if(selected.has(i))selected.delete(i);else selected.add(i);
  paint();note(L('Выбрано источников · ','Selected sources · ')+selected.size);
 }
 function diagnose(){
  if(!selected.size)return note(L('Нажми на карточку A, B или C.','Tap a reading A, B or C.'));
  if(all?selected.size!==3:selected.size!==1||!selected.has(c.bad)){
   return note(all?L('Сравни первое и второе число на всех трёх карточках.','Compare the start and end of all three cards.'):L('Сравни ещё раз: от остальных отличается только одна карточка. Чтобы снять выбор, нажми на карточку повторно.','Compare again. Only one source is different here. Tap again to deselect.'),true);
  }
  advance(T(c.risk));
 }
 function menu(){
  actions.replaceChildren();
  const act=(name,fn,cls)=>button(actions,name,fn,cls);
  if(stage===0)act(L('Проверить выбор','Check selection'),diagnose,'primary');
  if(stage===1){
   act(all?L('Пока не подтверждать платежи','Pause confirmations'):c.id==='networks'?L('Закрыть доступ гостям','Suspend guest access'):L('Отключить выбранный источник','Suspend selected source'),()=>{
    locked=true;advance(all?L('Платежи, которые ждут, сохранены. Подтверждать их пока не будем.','Pending transactions retained. Confirmations suspended.'):L('Дальше ущерб не растёт. Исходные показания сохранены для разбора.','Risk contained. Original readings preserved for review.'));
   });
   act(L('Продолжить как обычно','Continue as usual'),()=>note(L('Опасное решение. ','Unsafe decision. ')+T(c.risk),true));
  }
  if(stage===2){
   const choices=[true,false];if(Math.random()<.5)choices.reverse();
   for(const good of choices)act(T(good?c.remedy:c.wrong),()=>{
    if(!good)return note(L('Проблема осталась. ','Issue unresolved. ')+T(c.risk),true);
    advance(L('Исправление внесли. Но в работу пока не возвращаем: сначала нужна проверка.','Simulated change applied. Results remain restricted pending verification.'));
   });
  }
  if(stage===3){
   act(L('Сразу вернуть в работу','Resume immediately'),()=>note(L('Сначала проверь, исчезла ли проблема. Просто поменять настройки мало.','Test for the original symptom before resuming. A settings change alone is insufficient.'),true));
   act(L('Провести контрольную проверку','Run recovery test'),()=>{
    locked=false;advance(T(c.test));completed.add(c.id);score();
    let saved=true;try{localStorage.setItem(saveKey(c.id),'1')}catch{saved=false}
    note(T(c.test)+L(' Ошибок в этой попытке · ',' Mistakes this round · ')+errors+(saved?'':L(' · Результат не сохранится, когда закроешь страницу',' · Session only')));
    feedback.tabIndex=-1;feedback.focus({preventScroll:true});
   },'verify');
  }
 }
 function reset(){
  stage=0;selected=new Set();errors=0;locked=false;log.replaceChildren();paint();menu();
  note(L('Нажми на подозрительные карточки. Показания придуманы. Странные цифры сами по себе ещё не доказывают взлом.','Tap the suspect cards. Readings are fictional. A symptom alone does not prove an attack.'));
 }
 reset();
}
practice(root,cases);
if(location.hash==='#practice')document.getElementById('practice').scrollIntoView({block:'start'});
if(location.hash==='#incident')root.scrollIntoView({block:'start'});
function syncLanguage(){
 const link=document.querySelector('.learn-lang');
 if(link)link.hash=['#incident','#practice'].includes(location.hash)?location.hash:'';
}
window.addEventListener('hashchange',syncLanguage);
syncLanguage();
