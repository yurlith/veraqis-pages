// One bilingual film player for all introductory electrical experiments.
// Narration is explicitly marked as preliminary until a native-language listening review.
const BASE='/assets/academy/electric-films/';
const lang=document.documentElement.lang==='ru'?'ru':'en';
const T=(r,e)=>lang==='ru'?r:e;
const pending=new WeakMap();
let data;
function load(){
  return data??=(Promise.all(['decks.json','media.json'].map(async name=>{
    const res=await fetch(BASE+name+'?v=4');if(!res.ok)throw Error(name);return res.json()
  })));
}
function node(parent,tag,text='',cls=''){
  const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;parent.append(e);return e
}
function button(parent,text,action){
  const b=node(parent,'button',text);b.type='button';b.addEventListener('click',action);return b
}
// Read the localized script independently of the embedded recording. Only local
// voices in the page language are eligible. Advance on speech end, not a timer.
let activeReader;
function readSlides(root,movie,deck,starts,chapters,status){
  const synth=globalThis.speechSynthesis;
  if(!synth||!globalThis.SpeechSynthesisUtterance)return;
  const normal=status.textContent;
  const label=T('Читать голосом устройства','Read with device voice');
  let current=null;
  const control=button(chapters,label,()=>{
    if(activeReader?.root===root){cancel();return}
    const voice=synth.getVoices().find(v=>v.localService&&v.lang.toLowerCase().split(/[-_]/)[0]===lang);
    if(!voice){
      status.textContent=T('На устройстве нет доступного русского голоса. Можно открыть сценарий ниже.','No local English voice is available. Open the script below.');
      return;
    }
    activeReader?.cancel();
    document.querySelectorAll('.vq-film video').forEach(v=>v.pause());
    activeReader={root,cancel};
    control.textContent=T('Остановить чтение','Stop reading');
    status.textContent=T('Читает устройство. Слайды сменяются после каждой реплики.','Your device is reading. The slides advance after each passage.');
    let i=movie.ended?0:Math.max(0,starts.findLastIndex(t=>movie.currentTime>=t));
    function read(){
      if(i>=starts.length||!root.isConnected){cancel();return}
      const u=new SpeechSynthesisUtterance(deck.slides[i].narration[lang]);
      u.lang=voice.lang;u.voice=voice;u.rate=.96;
      current=u;
      movie.currentTime=starts[i]+.1;
      u.onend=()=>{if(current===u){i++;read()}};
      u.onerror=()=>{if(current===u){cancel();status.textContent=T('Чтение прервано. Сценарий доступен ниже.','Reading stopped. The script is available below.')}};
      synth.speak(u);
    }
    if(movie.readyState)read();
    else{
      const owner=activeReader;
      movie.addEventListener('loadedmetadata',()=>{if(activeReader===owner)read()},{once:true});
      movie.load();
    }
  });
  function cancel(){
    if(activeReader?.root!==root)return;
    const speaking=!!current;
    activeReader=null;current=null;
    if(speaking)synth.cancel();
    control.textContent=label;status.textContent=normal;
  }
  movie.addEventListener('play',()=>activeReader?.cancel());
  movie.addEventListener('error',()=>{cancel();status.textContent=T('Видео недоступно. Открой сценарий ниже.','Video unavailable. Open the script below.')});
}
globalThis.addEventListener?.('pagehide',()=>activeReader?.cancel());
export function stopFilm(root){
  if(activeReader&&(root===activeReader.root||root.contains?.(activeReader.root)))activeReader.cancel();
  root.querySelectorAll('video').forEach(v=>v.pause());
}
export async function mountFilm(root,key){
  if(!root)return;
  stopFilm(root);
  const token=Symbol();pending.set(root,token);root.classList.add('vq-film');root.replaceChildren();
  const status=node(root,'p',T('Загрузка учебного видео…','Loading lesson video…'),'film-status');
  status.setAttribute('role','status');
  try{
    const [decks,media]=await load();
    if(pending.get(root)!==token)return;
    const deck=decks[key];if(!deck)throw Error('unknown lesson');
    const packed=media[key]?.[lang];
    status.textContent='';
    const heading=node(root,'h3',deck.title[lang],'film-title');
    const shell=node(root,'div','','film-screen');
    let movie;
    if(packed){
      movie=node(shell,'video');movie.controls=true;movie.playsInline=true;movie.preload='none';
      movie.setAttribute('aria-label',deck.title[lang]);
      movie.src=BASE+'media/'+key+'-'+lang+'.mp4';
      movie.poster=BASE+'media/'+key+'-'+lang+'.jpg';
      const track=node(movie,'track');track.kind='captions';track.srclang=lang;
      track.label=T('Русские субтитры','English captions');track.src=BASE+'media/'+key+'-'+lang+'.vtt';
      movie.addEventListener('play',()=>document.querySelectorAll('.vq-film video').forEach(v=>{if(v!==movie)v.pause()}));
      movie.addEventListener('error',()=>{status.textContent=T('Видео не загрузилось. Ниже доступен полный сценарий.','Video unavailable. The complete script is below.');});
      status.textContent=T('Синтезированная озвучка. Возможны ошибки произношения. Точный текст и формулы есть под видео.','Synthetic narration. For exact wording and formulas, see the script below.');
    }else{
      node(shell,'p',T('Озвученное видео пока не готово. Изучи слайды по сценарию ниже.','Narrated video is not ready. Study the slide script below.'),'film-not-ready');
    }
    const chapters=node(root,'div','','film-chapters');
    chapters.setAttribute('aria-label',T('Главы видео','Video chapters'));
    let time=0;const starts=(deck.timings?.[lang]??deck.durations).map(d=>{const t=time;time+=d;return t});
    const transcript=node(root,'details','','film-transcript');
    node(transcript,'summary',T('Сценарий, формулы и главы','Script, formulas and chapters'));
    const slides=node(transcript,'ol');
    const buttons=deck.slides.map((s,i)=>{
      const row=node(slides,'li');
      node(row,'strong',s.title[lang]);
      if(s.formula)node(row,'p',s.formula,'film-notation');
      node(row,'p',s.narration[lang]);
      if(s.explanation)node(row,'p',s.explanation[lang],'film-explanation');
      return button(chapters,String(i+1),()=>{
        activeReader?.cancel();
        if(!movie){transcript.open=true;row.scrollIntoView({block:'nearest'});return}
        if(movie.readyState===0){
          movie.addEventListener('loadedmetadata',()=>{movie.currentTime=starts[i];},{once:true});
          movie.load();
        }else movie.currentTime=starts[i];
      });
    });
    buttons.forEach((b,i)=>{b.setAttribute('aria-label',deck.slides[i].title[lang]);b.title=deck.slides[i].title[lang]});
    if(movie){
      const mark=()=>{let j=starts.findLastIndex(t=>movie.currentTime>=t);buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===j)))};
      movie.addEventListener('timeupdate',mark);mark();
      readSlides(root,movie,deck,starts,chapters,status);
    }else transcript.open=true;
  }catch(e){
    if(pending.get(root)===token)status.textContent=T('Не удалось загрузить видео. Интерактивный опыт продолжает работать.','Could not load the film. The interactive experiment still works.');
  }
}
document.querySelectorAll('[data-electric-film]').forEach(root=>mountFilm(root,root.dataset.electricFilm));
