// The illustration and all captions remain readable when scripting is disabled.
for(const story of document.querySelectorAll('.story')){
 const ru=document.documentElement.lang.startsWith('ru');
 const play=story.querySelector('.story-play');
 const controls=story.querySelector('.story-actions');
 const steps=[...controls.querySelectorAll('[role=group] button')];
 const scenes=[...story.querySelectorAll('.phase')];
 const notes=story.querySelectorAll('li');
 const packet=story.querySelector('.packet');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const travel=1100;
 const topic=story.dataset.topic;
 // Keep all labels exact. Additional marks count units in the worked example.
 const tally={
  ledger:[10,5,15],fees:[6,5,1],traffic:[8,5,3],logs:[1,3,3],
  validators:[4,1,3],support:[1,2,3],cost:[3,4,12],escrow:[10,10,0]
 }[topic];
 const marks=[];
 if(tally)scenes.forEach((scene,i)=>{
  const row=[];
  for(let n=0;n<tally[i];n++){
   const mark=document.createElementNS('http://www.w3.org/2000/svg','circle');
   mark.setAttribute('cx',String((n-(tally[i]-1)/2)*8));
   mark.setAttribute('cy','60');mark.setAttribute('r','3.1');
   const loss=(topic==='traffic'&&i===2)||(topic==='validators'&&i===1);
   mark.setAttribute('fill',loss?'#ff9e98':'#ffe298');
   scene.append(mark);row.push(mark);
  }
  marks.push(row);
 });
 let index=0,playing=false,ended=false,elapsed=0,last=0,frame;
 const timeline=document.createElement('input');
 timeline.className='story-timeline';timeline.type='range';timeline.min=0;timeline.max=300;timeline.value=0;
 timeline.setAttribute('aria-label',ru?'Ход примера':'Walkthrough progress');
 controls.before(timeline);
 const length=()=>Math.max(3100,notes[index].textContent.length*52);
 function show(){
  timeline.value=index*100;
  timeline.setAttribute('aria-valuetext',notes[index].textContent);
  for(let i=0;i<steps.length;i++){
   steps[i].setAttribute('aria-current',i===index?'step':'false');
   scenes[i].classList.toggle('active',i===index);
   scenes[i].classList.toggle('future',i>index);
   notes[i].hidden=i!==index;
   notes[i].value=i+1;
   scenes[i].querySelector('.subject').removeAttribute('transform');
  }
  for(const row of marks)for(const mark of row)mark.setAttribute('opacity','1');
  packet.setAttribute('opacity','0');
 }
 function draw(){
  timeline.value=Math.round(index*100+100*elapsed/length());
  if(reduce.matches){packet.setAttribute('opacity','0');return}
  const pulse=Math.min(1,elapsed/520);
  scenes[index].querySelector('.subject').setAttribute('transform','translate(0 '+(-8*Math.sin(Math.PI*pulse))+')');
  if(tally){
   const row=marks[index];
   for(let j=0;j<row.length;j++)row[j].setAttribute('opacity',j<elapsed/1200*row.length?'1':'.12');
  }
  if(index===2)return;
  const t=Math.max(0,1-(length()-elapsed)/travel);
  packet.setAttribute('opacity',String(Math.min(1,Math.sin(Math.PI*t)*4)));
  const blocked=index===1&&(topic==='networks'||topic==='escrow');
  const x=117+200*index+(blocked?57*Math.sin(Math.PI*t):166*t);
  const y=89-42*Math.sin(Math.PI*t);
  packet.setAttribute('transform','translate('+x+' '+y+')');
 }
 function label(){
  play.textContent=playing?(ru?'Пауза':'Pause'):ended?(ru?'Повторить':'Replay'):elapsed?(ru?'Дальше':'Resume'):(ru?'Запустить':'Play');
 }
 function pause(){playing=false;cancelAnimationFrame(frame);label()}
 function tick(now){
  if(!playing)return;
  elapsed+=Math.max(0,Math.min(now-last,120));last=now;
  if(elapsed>=length()){
   if(index===2){ended=true;elapsed=length();draw();pause();return}
   index++;elapsed=0;show();
  }
  draw();frame=requestAnimationFrame(tick);
 }
 play.onclick=()=>{
  if(playing){pause();return}
  if(ended){ended=false;index=elapsed=0;show()}
  playing=true;last=performance.now();label();frame=requestAnimationFrame(tick);
 };
 steps.forEach((step,i)=>step.onclick=()=>{
  ended=false;index=i;elapsed=0;pause();show();
 });
 function scrub(v){
  index=Math.min(2,Math.floor(v/100));elapsed=(v-index*100)*length()/100;
  ended=v===300;pause();show();draw();
 }
 timeline.oninput=()=>scrub(+timeline.value);
 story.addEventListener('study-phase',e=>{
  const walk=story.previousElementSibling?.querySelector('.walk');
  if(story.hidden)walk?.click();
  scrub(e.detail*100+55);
  requestAnimationFrame(()=>story.scrollIntoView({block:'center'}));
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
 window.addEventListener('pagehide',pause);
 story.addEventListener('pause-story',pause);
 import('./lab.js').then(m=>m.mount(story)).catch(()=>{story.hidden=false;story.previousElementSibling?.classList.contains('hands')&&story.previousElementSibling.remove()});
 story.classList.add('ready');controls.hidden=false;show();
}
