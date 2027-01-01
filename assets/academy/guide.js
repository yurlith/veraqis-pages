// Prediction and retrieval are low-stakes. They never write to the score or the account.
function route({h,L}, targets) {
  const labels = [L('Start','Старт'), L('Example','Разбор'), L('Try','Опыт'), L('Recall','Итог')];
  const bar = h('div', {class:'ac-route', role:'navigation', 'aria-label':L('Lesson stages','Этапы урока')});
  targets.forEach((target,i) => {
    const attrs = typeof target === 'string' ? {href:'#'+target} : {type:'button',onclick:target};
    bar.append(h(attrs.href ? 'a' : 'button', attrs, h('span',{}, i+1), labels[i]));
  });
  function mark(i) {
    [...bar.children].forEach((link,k) => {
      if (i===k) link.setAttribute('aria-current','step');
      else link.removeAttribute('aria-current');
    });
  }
  return { bar, mark };
}

export function guide(root, lesson, tools) {
  const {h,L,T,sha,norm} = tools;
  const steps = [...root.querySelectorAll('[data-step]')];
  const find = id => steps.find(s => s.dataset.step===id);
  const start = find('start'), end = find('end'), lab = find('try');
  const example = find('film') || find('idea-1');
  if (!start || !lab || !end || !example) return;
  const {bar,mark} = route(tools, ['start',example.dataset.step,'try','end']);
  const progress = root.querySelector('.ac-lesson-progress');
  progress.before(bar);
  // Native targets still work in the continuous reading mode.
  for (const box of steps) {
    if (!document.getElementById(box.dataset.step)) box.id=box.dataset.step;
  }
  const scene = find('scene');
  if (scene) {                                   // the story begins here: its picture stands above the first question
    const text = q => scene.querySelector(q)?.textContent || '';
    start.prepend(h('a',{class:'sc-tease',href:'#scene'},
      h('img',{src:scene.querySelector('.sc-still')?.getAttribute('src')||'',alt:'',width:960,height:540}),
      h('span',{class:'sc-tt'},h('b',{},text('.sc-h')),h('small',{},text('.sc-time')),h('span',{},text('.sc-lines p')),h('em',{},L('Watch the story','Смотреть историю')))));
  }
  if (root.querySelector('#incident')) {
    const focusPractice=()=>{
      const panel=document.getElementById('practice');
      if (!panel || location.hash!=='#practice') return;
      panel.tabIndex=-1;
      panel.focus({preventScroll:true});
      panel.scrollIntoView({block:'start'});
    };
    root.addEventListener('click',e=>{
      if (e.target.closest('a[href="#practice"]')) e.stopPropagation();
    });
    addEventListener('hashchange',focusPractice);
    root.addEventListener('step',()=>requestAnimationFrame(focusPractice));
    if (!document.getElementById('practice') && location.hash==='#practice') {
      const observer=new MutationObserver(()=>{
        if (!document.getElementById('practice')) return;
        observer.disconnect();
        focusPractice();
      });
      observer.observe(root.querySelector('#incident'),{childList:true,subtree:true});
    }
  }
  progress.setAttribute('aria-label',L('Graded work','Зачётные задания'));
  root.addEventListener('step',({detail:id})=>{
    const index = steps.indexOf(find(id));
    mark(id==='*' ? -1 : id==='end' ? 3 : index<=steps.indexOf(start) ? 0 :
      id.startsWith('idea-') || id==='film' || id==='simulator' ? 1 : 2);
    const lang = document.querySelector('.vactions a[hreflang]');
    if (lang && id!=='*') lang.hash=location.hash==='#practice' ? '#practice' : id;
  });

  // Reuse the localised question and its ordinary grading rule, independently of task completion.
  const warm = root.querySelector('#warmup');
  const task = (!lesson.sequential && lesson.tasks.find(t=>t.type==='choice' && !t.body)) || lesson.tasks[0];
  const source = warm ? [...warm.querySelectorAll('[data-right]')] : [];
  const options = warm ? source.map(b=>b.textContent) : task.options?.map(T);
  const question = h('h3');
  if (warm) question.textContent = warm.querySelector('p').textContent;
  else question.innerHTML = T(task.q);
  const intro = h('div',{class:'ac-reflect'});
  const recall = h('div',{class:'ac-reflect'});
  const message = h('p',{role:'status'});
  const first = h('p',{class:'ac-first'});
  function remember(value) {
    first.textContent=L('Your first idea — ','Первая версия — ')+value;
  }
  function controls(review) {
    const group=h('div',{class:'ac-choices'});
    async function answer(value,label) {
      if (!review) {
        remember(label);
        intro.replaceChildren(question.cloneNode(true), first.cloneNode(true),
          h('a',{href:'#'+example.dataset.step},L('Explore the example →','Перейти к разбору →')));
        intro.lastChild.focus();
        return;
      }
      const good = warm ? source[value].dataset.right==='1' :
        (await sha(task.id+':'+value))===task.digest;
      message.replaceChildren(first, h('strong',{},good ? L('Correct. ','Верно. ') : L('Try again. ','Попробуй ещё раз. ')));
      if (good) {
        const explanation=h('span');
        if (warm) explanation.textContent=warm.querySelector('[data-why]').dataset.why;
        else if (task.explain) explanation.innerHTML=T(task.explain);
        else explanation.textContent=L('Explain your reasoning in one sentence.', 'Объясни своё решение одним предложением.');
        message.append(explanation);
        group.replaceChildren(h('b',{},label));
      } else {
        message.append(h('a',{href:'#'+example.dataset.step}, L('Revisit the example','Посмотреть разбор ещё раз')));
      }
    }
    if (options) {
      options.forEach((option,i)=>{
        const b=h('button',{class:'ac-choice',type:'button'});
        if (warm) b.textContent=option;
        else b.innerHTML=option;
        b.onclick=()=>answer(i,b.textContent);
        if (review) group.prepend(b); else group.append(b);
      });
    } else {
      const input=h('input',{class:'ac-input',maxlength:80,autocomplete:'off','aria-label':question.textContent});
      const submit=()=>{if(input.value.trim()) answer(norm(input.value,task.kind),input.value.trim())};
      input.onkeydown=e=>{if(e.key==='Enter') submit()};
      group.append(input,h('button',{type:'button',class:'btn ghost',onclick:submit},review ? L('Check','Проверить') : L('Make a prediction','Запомнить прогноз')));
    }
    return group;
  }
  if (warm) {
    source.forEach(b=>b.addEventListener('click',()=>{if(!first.textContent) remember(b.textContent)},true));
    warm.querySelector('h2').textContent=L('Make a prediction · no points','Твой прогноз · без баллов');
    warm.classList.add('ac-reflect');
  } else {
    intro.append(h('strong',{},L('Make a prediction · no points','Твой прогноз · без баллов')),question.cloneNode(true),controls(false));
    const tease=start.querySelector('.sc-tease');
    if (tease) tease.after(intro); else start.prepend(intro);
  }
  const reveal=h('button',{type:'button',class:'btn ghost'},L('Check my answer','Сравнить с ответом'));
  reveal.onclick=()=>{
    const group=controls(true);
    reveal.replaceWith(group);
    group.firstChild.focus();
  };
  recall.append(h('strong',{},L('Answer from memory first','Сначала ответь по памяти')),question,reveal,message);
  end.prepend(recall);
  // a question about lines on a screen makes sense only together with the screen
  if (task?.b?.term) Promise.all([import('./live/screen.js'), import('./live/kit.js')]).then(([s, K]) => {
    for (const box of [intro, recall]) box.children[1]?.after(s.screen(task.b)(L, K).el);
  }).catch(console.warn);
}

// The two continuous labs already use the URL fragment to select a circuit.
// Move focus within the current experiment without changing that address.
export function labGuide(tools) {
  const {h,L}=tools;
  const root=document.getElementById('basics');
  const review=h('div',{class:'ac-reflect'},h('h3',{},L('Explain the result','Объясни результат')),
    h('p',{},L('What did you expect? Which reading supports or contradicts it? Change one setting and test again.',
    'Какой результат ты ожидал? По какому показанию видно, что прогноз верен или неверен? Измени что-нибудь одно и повтори опыт.')));
  root.querySelector('.work').after(review);
  const targets=['#title','.scope','#question'].map(s=>root.querySelector(s)).concat(review);
  const {bar,mark}=route(tools,targets.map((el,i)=>()=>{
    mark(i); el.tabIndex=-1; el.focus({preventScroll:true}); el.scrollIntoView({block:el.offsetHeight>innerHeight*0.75?'start':'center'});
  }));
  root.querySelector('#section').before(bar);
  mark(0);
  addEventListener('hashchange',()=>mark(0));
  root.querySelector('.scope').addEventListener('focusin',()=>mark(1));
  root.querySelector('#check').addEventListener('focusin',()=>mark(2));
  root.querySelector('#check').addEventListener('submit',()=>mark(3));
}
