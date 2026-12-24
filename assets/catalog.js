(() => {
 const box=document.getElementById('catalog'),field=document.getElementById('vquery');
 const filters=box.querySelector('#vfilters'), buttons=[...filters.querySelectorAll('button')];
 const groups=[...box.querySelectorAll('.vgroup')],lessons=box.querySelector('#vlessons');
 const ru=document.documentElement.lang==='ru';
 const norm=s=>s.toLowerCase().replaceAll('ё','е').trim();
 let group='all';
 function refresh(){
   const query=norm(field.value),words=query.split(/\s+/);
   let count=0;
   for(const [idx,area] of [...groups,lessons].entries()){
     const allowed=area===lessons?query&&(group==='all'||group==='0'):group==='all'||Number(group)===idx;
     let found=0;
     for(const a of area.querySelectorAll('a')){
       const text=norm([...a.children].map(e=>e.textContent).join(' ')+' '+a.textContent+' '+a.dataset.tags);
       a.hidden=!allowed||!words.every(w=>text.includes(w));
       if(!a.hidden)found++;
     }
     area.hidden=!found;count+=found;
   }
   for(const b of buttons)b.setAttribute('aria-pressed',String(group===b.dataset.group));
   box.querySelector('#vstatus').textContent=!count?(ru?'Ничего не найдено. Измени запрос или выбери «Все».':'No results. Change your search or choose All.'):(query||group!=='all')?(ru?'Найдено · ':'Results · ')+count:'';
 }
 for(const button of buttons)button.onclick=()=>{group=button.dataset.group;refresh()};
 field.addEventListener('input',refresh);
 filters.hidden=false;field.parentElement.hidden=false;
 field.value='';refresh();
 if(location.hash==='#catalog')field.focus({preventScroll:true});
 for(const link of document.querySelectorAll('a[href$="#catalog"]'))link.addEventListener('click',()=>{
   group='all';refresh();const menu=document.getElementById('vmore');if(menu.hidePopover)menu.hidePopover();
   field.focus({preventScroll:true});
 });
})();
