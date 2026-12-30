import {studio} from './studio.js';
const labels={
 ledger:['Баланс','Перевод','Новый баланс','Balance','Transfer','New balance'],
 address:['Получатель','Подпись','Проверка','Recipient','Signature','Verification'],
 payment:['Отправка','Очередь','Квитанция','Submission','Queue','Receipt'],
 blocks:['Блок 7','Хеш','Блок 8','Block 7','Fingerprint','Block 8'],
 validators:['Участники','Отключение','Голосование','Participants','Offline','Vote'],
 finality:['Изменения','Подтверждение','Сверка','Changes','Commit','Compare'],
 fees:['Списано','Получено','Комиссия','Debit','Credit','Fee'],
 rpc:['Запрос','Ответ узла','Перевод числа','Request','Node reply','Conversion'],
 escrow:['Взнос','Условие','Досрочный вывод','Deposit','Condition','Early withdrawal'],
 document:['Текст','Хеш','Новый знак','Text','Fingerprint','New character'],
 networks:['Два журнала','Перевод в A','Проверка B','Two ledgers','Transfer on A','Check B'],
 mission:['Оплата','Приёмка','Выплата','Deposit','Approval','Release'],
 identity:['Номер сети','Страница','Выбор сети','Chain ID','Page','Network selection'],
 parent:['Текущий блок','Шаг назад','Предыдущий','Current block','Step back','Previous block'],
 traffic:['Было','Стало','Разница','Before','After','Difference'],
 dashboard:['Лимит','Расход','Загрузка','Limit','Usage','Utilisation'],
 contract:['Адрес','Код','Размер','Address','Code','Size'],
 scale:['Единица','Деление','Точность','Unit','Division','Precision'],
 holder:['Сумма','Масштаб','Минимальные единицы','Amount','Scale','Base units'],
 viewer:['Хранение','Деление','Отображение','Storage','Division','Display'],
 lookup:['Номер','Поиск','Результат','ID','Lookup','Result'],
 logs:['Транзакция','События','Записи','Instruction','Events','Logs'],
 cost:['Работа','Цена','Стоимость','Work','Price','Cost'],
 support:['Запись в блок','Новый блок','Глубина','Inclusion','Next block','Depth']
};
const story=document.querySelector('.story');
const root=document.getElementById('film');
if(story&&root)mount();
function mount(){
 const id=story.dataset.topic,ru=document.documentElement.lang.startsWith('ru');
 const L=(r,e)=>ru?r:e;
 const add=(parent,tag,cls,text='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=text;parent.append(e);return e};
 const button=(p,title,cls,action)=>{const b=add(p,'button',cls,title);b.type='button';b.onclick=action;return b};
 const notes=[...story.querySelectorAll('li')].map(e=>e.textContent);
 const screen=add(root,'div','film-screen');
 const canvas=add(screen,'canvas','');canvas.width=matchMedia('(max-width: 600px)').matches?800:1280;canvas.height=canvas.width*9/16;canvas.setAttribute('aria-hidden','true');
 const draw=studio(canvas,id);draw(3.25);
 const video=add(screen,'video','');video.hidden=true;video.preload='none';video.playsInline=true;video.muted=true;
 video.setAttribute('aria-label',document.querySelector('h1').textContent);
 const overlay=button(screen,L('Смотреть · 18 с','Watch · 18s'),'film-start',toggle);
 const controls=add(screen,'div','film-controls');
 const play=button(controls,'','film-play',toggle);
 const time=add(controls,'span','film-time','0:00');
 const seek=add(controls,'input','film-seek');seek.type='range';seek.min=0;seek.max=18;seek.step=.05;seek.value=0;
 seek.setAttribute('aria-label',L('Позиция в секундах','Time in seconds'));
 const rate=button(controls,'1×','film-speed',()=>{
  speed=speed===1?.5:speed===.5?1.5:1;rate.textContent=speed+'×';video.playbackRate=speed;
 });
 rate.setAttribute('title',L('Скорость просмотра','Playback speed'));
 if(root.requestFullscreen&&document.fullscreenEnabled)button(controls,'⛶','film-expand',()=>{(document.fullscreenElement?document.exitFullscreen():root.requestFullscreen()).catch(()=>{})}).setAttribute('aria-label',L('Во весь экран','Full screen'));
 const aside=add(root,'div','film-info');
 add(aside,'h2','',L('Видео по шагам','Video walkthrough'));
 const steps=add(aside,'div','film-steps');
 const chapters=notes.map((note,i)=>{
  const b=button(steps,'','film-chapter',()=>{pause();jump(i*6+2.6)});
  add(b,'span','',String(i+1));add(b,'b','',labels[id][i+(ru?0:3)]);return b;
 });
 const caption=add(aside,'p','film-caption',notes[0]);caption.setAttribute('aria-live','polite');
 const opt=add(aside,'label','film-opt');
 const predict=add(opt,'input','');predict.type='checkbox';predict.checked=true;
 add(opt,'span','',L('Пауза для ответа','Pause for a prediction'));
 // Freeze a reference from the same scene renderer, even if native playback is unavailable.
 const tools=add(aside,'div','film-tools');
 const compare=button(tools,L('Сравнить кадры','Compare frames'),'film-compare',()=>{
  pause();
  if(!reference.hidden){closeReference();return}
  const at=pos<.05?3.25:pos;
  const n=Math.min(2,Math.floor(at/6));
  if(!paint)paint=studio(still,id);
  paint(at);
  still.setAttribute('aria-label',notes[n]);
  fixed.textContent=L('Кадр A','Frame A')+' · '+at.toFixed(1)+L(' с · ',' s · ')+labels[id][n+(ru?0:3)];
  previous.textContent=notes[n];
  reference.hidden=false;
  compare.setAttribute('aria-pressed','true');
  compare.textContent=L('Один кадр','Single frame');
  root.classList.add('comparing');
  jump(n===2?3.25:15.25);
  root.scrollIntoView({block:'start'});
 });
 compare.setAttribute('aria-pressed','false');
 const link=add(tools,'a','film-open',L('К тренажёру →','Try the model →'));
 link.href='#simulator';
 const reference=add(root,'div','film-reference');reference.hidden=true;
 screen.before(reference);
 const fixed=add(reference,'b','film-tag');
 const still=add(reference,'canvas','');still.width=960;still.height=540;
 still.setAttribute('role','img');
 const previous=add(reference,'p','film-previous');
 const live=add(screen,'b','film-tag');screen.prepend(live);
 let paint;
 function closeReference(){
  root.classList.remove('comparing');reference.hidden=true;
  compare.textContent=L('Сравнить кадры','Compare frames');
  compare.setAttribute('aria-pressed','false');
 }
 const prompt=add(root,'div','film-prompt');prompt.hidden=true;
 const source=document.querySelector('#warmup');
 add(prompt,'strong','',source.querySelector('p').textContent);
 const choices=add(prompt,'div','');
 const why=add(prompt,'p','');why.setAttribute('role','status');
 for(const orig of source.querySelectorAll('[data-right]')){
  button(choices,orig.textContent.replace(/^✓ /,''),'film-choice',()=>{
   const good=orig.dataset.right==='1';
   why.textContent=(good?L('Верно. ','Correct. '):L('Попробуй ещё раз. ','Try again. '))+source.querySelector('[data-why]').dataset.why;
   if(good){orig.click();for(const b of choices.children)b.disabled=true}
  });
 }
 button(prompt,L('Показать результат →','Show result →'),'film-result',toggle);
 let native=!!video.canPlayType('video/mp4; codecs="avc1.64001F"'),pos=0,running=false,raf=0,speed=1,last=0,prev=-1,asked=false;
 function update(){
  seek.value=pos;
  const clock='0:'+String(Math.floor(pos)).padStart(2,'0');
  if(time.textContent!==clock)time.textContent=clock;
  const n=Math.min(2,Math.floor(pos/6));
  if(!reference.hidden)live.textContent=L('Кадр B','Frame B')+' · '+pos.toFixed(1)+L(' с · ',' s · ')+labels[id][n+(ru?0:3)];
  if(prev!==n){
   prev=n;caption.textContent=notes[n];
   chapters.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===n)));
  }
  const icon=running?'Ⅱ':pos>=17.99?'↻':'';
  if(play.textContent!==icon)play.textContent=icon;
  play.setAttribute('aria-label',running?L('Пауза','Pause'):L('Воспроизвести','Play'));
 }
 function pause(){running=false;cancelAnimationFrame(raf);video.pause();update()}
 root.addEventListener('pause-film',pause);
 function jump(v){
  pos=v;asked=v>=11.8;overlay.hidden=true;prompt.hidden=true;
  video.hidden=true;canvas.hidden=false;draw(v);
  if(native&&video.readyState>0)video.currentTime=v;
  update();
 }
 function tick(now){
  if(!running)return;
  if(now-last<1000/25){raf=requestAnimationFrame(tick);return}
  if(native){if(video.readyState>0&&!video.seeking)pos=Math.min(18,video.currentTime)}
  else{pos=Math.min(18,pos+Math.max(0,now-last)*speed/1000);draw(pos)}
  last=now;
  if(!asked&&predict.checked&&pos>=11.8){
   pause();jump(11.8);asked=true;prompt.hidden=false;why.textContent='';
   for(const b of choices.children)b.disabled=false;
   root.scrollIntoView({block:'nearest'});return;
  }
  if(pos>=18||video.ended&&native){pos=18;pause();return}
  update();raf=requestAnimationFrame(tick);
 }
 function fallback(){
  if(!native)return;native=false;video.hidden=true;canvas.hidden=false;draw(pos);last=performance.now();
 }
 function toggle(){
  if(running){pause();return}
  if(pos>=17.99)jump(0);
  running=true;overlay.hidden=true;prompt.hidden=true;last=performance.now();
  story.dispatchEvent(new Event('pause-story'));
  if(native){
   if(!video.src){
    video.addEventListener('loadedmetadata',()=>{if(native&&pos>0)video.currentTime=pos},{once:true});
    video.src='/assets/academy/films/'+id+'.mp4';
   }
   video.playbackRate=speed;video.play().catch(e=>{if(e.name!=='AbortError')fallback()});
  }
  update();raf=requestAnimationFrame(tick);
 }
 video.addEventListener('playing',()=>{if(native){canvas.hidden=true;video.hidden=false}});
 video.addEventListener('error',fallback);
 video.addEventListener('ended',()=>{if(native){pos=18;pause()}});
 canvas.onclick=video.onclick=toggle;
 root.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!reference.hidden){closeReference();compare.focus()}
 });
 link.addEventListener('click',e=>{
  if(e.ctrlKey||e.metaKey)return;
  pause();
  if(document.fullscreenElement===root)document.exitFullscreen().catch(()=>{});
  story.dispatchEvent(new CustomEvent('study-phase',{detail:Math.min(2,Math.floor(pos/6))}));
 });
 seek.oninput=()=>{const target=Number(seek.value);pause();jump(target)};
 story.querySelector('.story-play').addEventListener('click',pause);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
 window.addEventListener('pagehide',pause);
 update();root.hidden=false;
 if(location.hash==='#film')root.scrollIntoView({block:'start'});
}
