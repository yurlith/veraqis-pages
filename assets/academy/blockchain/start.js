const warmup=document.querySelector('.first-step');
if(warmup){
 const ru=document.documentElement.lang.startsWith('ru');
 const note=warmup.querySelector('[role=status]');
 const choices=warmup.querySelector('div');
 if(Math.random()<.5)choices.append(choices.firstElementChild);
 for(const b of choices.children)b.onclick=()=>{
  const ok=b.dataset.right==='1';
  note.textContent=(ok?(ru?'Верно! ':'Correct! '):(ru?'Попробуй ещё раз. ':'Try again. '))+note.dataset.why;
  if(ok){
   b.textContent='✓ '+b.textContent;
   for(const item of choices.children)item.disabled=true;
  }
 };
}
