import {script,starts,length,indexAt} from './ticket.js';
const root=document.querySelector('#film');
const ru=document.documentElement.lang==='ru',L=(a,b)=>ru?a:b;
const add=(parent,tag,text='',cls='')=>{
 const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el
};
const button=(parent,label,fn)=>{
 const b=add(parent,'button',label);b.type='button';b.onclick=fn;return b
};
const time=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
root.classList.add('ticket-film');
const frame=add(root,'div','','ticket-frame');
const video=add(frame,'video');
video.controls=true;video.playsInline=true;video.preload='metadata';
video.src='/assets/academy/films/ticket-'+(ru?'ru':'en')+'.mp4#t=0.01';
video.setAttribute('aria-label',L('Что такое блокчейн? Один билет на двоих','What is a blockchain? Two fans, one ticket'));
const side=add(root,'div','','ticket-side');
add(side,'small',L('ИСТОРИЯ 01','STORY 01')+'   /   '+time(length));
add(side,'h2',L('Что такое блокчейн?','What is a blockchain?'));
const chapters=add(side,'div','','ticket-list');
const cuts=[0,3,5,7,9,12,14];
let asked=false;
const buttons=cuts.map((i,n)=>button(chapters,time(starts[i])+'   '+L(
 ['Билет на концерт','Подпись и узлы','Блоки и хеши','Что выдаст подмену','Кто пройдёт на концерт','Bitcoin и Ethereum','Когда хватает одной базы'][n],
 ['The concert ticket','Signatures and nodes','Blocks and hashes','Spotting an edit','Who gets in','Bitcoin and Ethereum','When one database is enough'][n]
),()=>{
 asked=i>9;quiz.hidden=true;video.currentTime=starts[i]+.02;
 video.play().catch(()=>{});frame.scrollIntoView({block:'nearest'})
}));
const choice=add(side,'label');
const pause=add(choice,'input');pause.type='checkbox';pause.checked=true;
choice.append(L('Остановиться на вопросе','Pause for the question'));
const quiz=add(frame,'div','','ticket-quiz');quiz.hidden=true;
add(quiz,'strong',L('Теперь билет у Лены. Может ли Аня снова его передать?','Lena now owns the ticket. Can Anya transfer it again?'));
const options=add(quiz,'div');
const feedback=add(quiz,'p');feedback.setAttribute('role','status');
for(const yes of [true,false])button(options,yes?L('Да','Yes'):L('Нет','No'),()=>{
 feedback.textContent=yes?L('Проверь последнюю подтверждённую запись. Кто теперь владелец?','Check the last confirmed record. Who owns it now?'):L('Верно. Передать билет может только текущий владелец.','Correct. Only the current owner can transfer it.');
});
button(quiz,L('Смотреть дальше →','Resume →'),()=>{quiz.hidden=true;video.currentTime=starts[10];video.play().catch(()=>{})});
const info=add(root,'details');
add(info,'summary',L('Текст на экране и пояснение к примеру','On-screen text and how the example works'));
add(info,'p',L('Билетная система вымышленная. Организатор должен признавать записи сети и проверять владельца на входе. Блокчейн сам по себе не проверяет людей и не гарантирует, что концерт состоится. Хеши для наглядности сокращены.','The ticket service is fictional. The organiser must recognise the network’s records and check ownership at the gate. A blockchain alone cannot identify a person or guarantee the concert will take place. Hashes are illustrative.'));
script.forEach((row,i)=>{const p=add(info,'p');add(p,'b',time(starts[i])+'  ');p.append(row[ru?3:4])});
function sync(){
 const t=video.currentTime,index=indexAt(t);
 buttons.forEach((b,n)=>b.setAttribute('aria-pressed',String(cuts[n]<=index && (cuts[n+1]??Infinity)>index)));
 if(!document.fullscreenElement && !video.webkitDisplayingFullscreen && !asked && pause.checked && !video.paused && !video.seeking && t>=starts[10]-.25 && t<starts[10]+.35){
  asked=true;video.pause();feedback.textContent='';quiz.hidden=false;
  options.firstChild.focus({preventScroll:true});quiz.scrollIntoView({block:'nearest'});
 }
}
video.addEventListener('timeupdate',sync);
video.addEventListener('play',()=>{quiz.hidden=true;if(video.currentTime<1)asked=false});
video.addEventListener('seeking',()=>{quiz.hidden=true;if(video.currentTime<starts[9])asked=false});
root.addEventListener('pause-film',()=>video.pause());
document.addEventListener('visibilitychange',()=>{if(document.hidden)video.pause()});
sync();root.hidden=false;
