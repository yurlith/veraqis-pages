(() => {
 const box=document.getElementById('catalog'),field=document.getElementById('vquery');
 const filters=box.querySelector('#vfilters'), buttons=[...filters.querySelectorAll('button')];
 const lessons=box.querySelector('#vlessons'),guides=box.querySelector('#vguides');
 // Four visible groups, then two lists that appear only while you search: lessons belong to Courses, guides to Tools.
 const areas=[...box.querySelectorAll('.vgroup')].map((area,i)=>({area,id:String(i)}));
 for(const [area,id] of [[lessons,'0'],[guides,'3']])if(area)areas.push({area,id,onSearch:true});
 const ru=document.documentElement.lang==='ru';
 const norm=s=>s.toLowerCase().replaceAll('ё','е').trim();
 const stem=w=>w.length>4&&/[а-я]/.test(w)?w.slice(0,-2):w; // «архивы» also finds «архив»
 // A phone shows one group at a time, so that the page stays short; searching looks everywhere.
 let auto=matchMedia('(max-width:560px)').matches&&location.hash!=='#catalog',group=auto?'0':'all';
 function show(words,query){
   let count=0;
   for(const {area,id,onSearch} of areas){
     const allowed=(group==='all'||group===id)&&(!onSearch||query);
     let found=0;
     for(const a of area.querySelectorAll('a')){
       const text=norm([...a.children].map(e=>e.textContent).join(' ')+' '+a.textContent+' '+(a.dataset.tags||''));
       a.hidden=!allowed||!words.every(w=>text.includes(w));
       if(!a.hidden)found++;
     }
     area.hidden=!found;count+=found;
   }
   return count;
 }
 function refresh(){
   const query=norm(field.value),words=query.split(/\s+/);
   const count=show(words,query)||show(words.map(stem),query);
   for(const b of buttons)b.setAttribute('aria-pressed',String(group===b.dataset.group));
   box.querySelector('#vstatus').textContent=count?(query||group!=='all'&&!auto?(ru?'Найдено · ':'Results · ')+count:''):
     group!=='all'?(ru?'Здесь ничего не нашлось. Выбери «Все», чтобы искать по всему сайту.':'Nothing here. Choose All to search the whole site.'):
     (ru?'Ничего не найдено. Попробуй другое слово, например: zip, биты, квант.':'No results. Try another word, for example: zip, bits, quantum.');
 }
 for(const button of buttons)button.onclick=()=>{auto=false;group=button.dataset.group;refresh()};
 field.addEventListener('input',()=>{if(auto)group=field.value.trim()?'all':'0';refresh()});
 // On a phone the Search key only hides the keyboard, so that the results are visible.
 field.addEventListener('keydown',e=>{if(e.key==='Enter'&&matchMedia('(pointer:coarse)').matches)field.blur()});
 filters.hidden=false;field.parentElement.hidden=false;
 field.value='';refresh();
 // Following #catalog moves the focus to the section itself, so the field takes it afterwards.
 const focusField=()=>setTimeout(()=>field.focus({preventScroll:true}),60);
 if(location.hash==='#catalog'){if(document.readyState==='complete')focusField();else addEventListener('load',focusField,{once:true})}
 addEventListener('hashchange',()=>{if(location.hash==='#catalog')focusField()});
 for(const link of document.querySelectorAll('a[href$="#catalog"]'))link.addEventListener('click',()=>{
   auto=false;group='all';refresh();const menu=document.getElementById('vmore');if(menu.hidePopover)menu.hidePopover();
   focusField();
 });
})();
