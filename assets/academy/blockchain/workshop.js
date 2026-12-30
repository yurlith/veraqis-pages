import {course,variation} from './curriculum.js';
import {projects,application,transition,standalone} from './projects.js';

const ru=document.documentElement.lang==='ru',T=(r,e)=>ru?r:e,base='/academy/'+(ru?'ru/':''),home=base+'blockchain-zero/';
const rows=course(T),apps=projects(T),prefix='vq.path.v2.';
const temporary=new Map();
function read(key,fallback=''){if(temporary.has(key))return temporary.get(key);try{return localStorage.getItem(prefix+key)??fallback}catch{return fallback}}
function save(key,value){temporary.set(key,String(value));try{localStorage.setItem(prefix+key,value)}catch{}}
const el=(p,tag,txt='',cls='')=>{const x=document.createElement(tag);x.className=cls;x.textContent=txt;p.append(x);return x};
const link=(p,txt,url,cls='')=>{const x=el(p,'a',txt,cls);x.href=url;return x};
const btn=(p,txt,fn,cls='')=>{const x=el(p,'button',txt,cls);x.type='button';x.onclick=fn;return x};
const details=(p,txt)=>{const d=el(p,'details');el(d,'summary',txt);return d};
const status=p=>{const x=el(p,'p','','bp-note');x.setAttribute('role','status');return x};
const pick=(p,label,items,value=0)=>{
 const l=el(p,'label',label),s=el(l,'select');items.forEach((item,i)=>el(s,'option',item).value=i);s.value=value;return s
};
function customProject(){
 const sample=T(['Клуб выдаёт участникам инструменты и следит, чтобы их вернули.','Дрель 05','Свободна','Клуб','Выдать','На руках','Участник','Вернуть','Возвращена'],['A club lends equipment and checks returns.','Drill 05','Available','Club','Lend','On loan','Member','Return','Returned']);
 let form;
 try{form=JSON.parse(read('custom.data'))}catch{}
 if(!Array.isArray(form)||form.length<9||form.length>21||(form.length-3)%3||form.some(x=>typeof x!=='string'||!x.trim()))form=sample;
 const [problem,object,initial]=form;
 const roles=[],states=[initial],actions=[],steps=[];
 for(let i=3;i<form.length;i+=3){
  const [role,action,to]=form.slice(i,i+3),n=actions.length;
  if(!roles.includes(role))roles.push(role);
  actions.push(action);states.push(to);steps.push([n,roles.indexOf(role),n,n+1]);
 }
 return {id:'custom',name:T('Моя задача','My own problem'),problem,object,roles,states,actions,steps,architecture:-1,
  advice:T('Здесь шаги идут один за другим. Проверь три случая: всё по порядку, один шаг пропустили, последний повторили.','This is a linear workflow. Test the valid order, skipping a stage and repeating the final action.'),related:2}
}
function designer(host){
 const root=el(host,'div','','bp-editor-custom');
 el(root,'h3',T('Опиши свой процесс','Describe your workflow'));
 el(root,'p',T('От 2 до 6 шагов. Одну и ту же роль всегда называй одинаково. Настоящих данных не пиши.','Use 2 to 6 transitions. Use the same name for the same role. Use fictional data.'));
 const make=(p,label,value)=>{const x=el(el(p,'label',label),'input');x.maxLength=80;x.value=value;return x};
 const model=customProject();
 make(root,T('Какую проблему решаем?','What problem are we solving?'),model.problem);
 make(root,T('Объект','Object'),model.object);
 make(root,T('Начальное состояние','Initial state'),model.states[0]);
 const list=el(root,'div');
 function append(role='',action='',to=''){
  if(list.children.length>=6)return;
  const row=el(list,'div','','bp-custom-row');
  make(row,T('Роль','Role'),role);make(row,T('Действие','Action'),action);make(row,T('Новое состояние','New state'),to);
  btn(row,T('Убрать','Remove'),()=>{if(list.children.length>2)row.remove()})
 }
 for(const [,r,a,to] of model.steps)append(model.roles[r],model.actions[a],model.states[to]);
 btn(root,T('+ Этап','+ Stage'),()=>append());
 const note=status(root);
 btn(root,T('Применить процесс','Apply workflow'),()=>{
  const values=[...root.querySelectorAll('input')].map(x=>x.value.trim());
  if(values.some(x=>!x)){note.textContent=T('Заполни все поля.','Fill every field.');return}
  const actions=values.filter((_,i)=>i>=4&&i%3===1);
  if(new Set(actions).size!==actions.length){note.textContent=T('Дай разным действиям разные названия.','Give each action a distinct label.');return}
  if(new Set(values.filter((_,i)=>i>=3&&i%3===0)).size<2){note.textContent=T('Нужны хотя бы две роли.','Use at least two roles.');return}
  save('custom.data',JSON.stringify(values));
  const app=customProject();apps[apps.length-1]=app;host.replaceChildren();workshop(host,app);
  document.querySelector('#road .bp-problem').textContent=app.problem;
  host.querySelector('.bp-architecture').scrollIntoView({block:'center'})
 },'bp-primary')
}

apps.push(customProject());
const projectIndex=()=>Math.max(0,apps.findIndex(a=>a.id===read('project')));
const modes=T(['С объяснениями','С JavaScript'],['Guided','With JavaScript']);
const routes=T(['Обычная база данных','Закрытая сеть','Публичная сеть'],['Database','Permissioned network','Public network']);
const refs=['build-blocks/','build-token/','build-receipt/'];
const nextNames=T(['Собрать монитор сети','Собрать просмотр баланса','Собрать проверку квитанций'],['Build a network monitor','Build a balance viewer','Build a receipt checker']);
const related=(p,app)=>link(p,nextNames[app.related]+' →',base+refs[app.related]);
const groups=T(['От записи к переводу','Как сеть проверяет историю','Данные, комиссии и контракты','От проверки к приложению'],['From record to transfer','How a network checks history','Data, fees and contracts','From checks to an app']);
const codeMode=()=>read('mode')==='1';
const done=(r,kind)=>read(kind+'.'+r.slug)==='1';
const finished=r=>done(r,'basic')&&(!codeMode()||done(r,'code'));
const lessonURL=r=>home+r.slug+'/';
const saveFile=(blob,name)=>{
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
};
function atlas(p){
 const d=details(p,T('Как выбрать технологию · 8 вариантов','Choosing a technology · 8 options'));
 el(d,'p',T('Сначала реши, кто читает, кто записывает и кто платит. Кого пускать, как договариваться и нужен ли токен — это три разных вопроса.','First decide who can read, who can write and who pays. Access, consensus and tokens are separate decisions.'));
 const cards=[
 ['SQL',T('Подходит, когда за данные отвечает одна компания. Чтобы бронировать места, нужны уникальный номер места, транзакции и резервные копии.','One operator owns the data. A booking needs a unique seat, an atomic transaction and backups.')],
 ['Bitcoin · UTXO',T('Платёж тратит выходы: так называют суммы, которые пришли раньше и ещё не потрачены. Из 10 единиц можно отправить 6 продавцу, 3 вернуть себе как сдачу, а 1 оставить на комиссию.','A payment spends unspent outputs. From 10 units, send 6 to a seller, return 3 as change and leave 1 as the fee.')],
 ['Ethereum · EVM',T('Смарт-контракт хранит состояние и проверяет вызовы. Чтобы прочитать данные через RPC, транзакция обычно не нужна. А за запись платят газом. Личные данные не публикуй.','Contract code stores state and checks calls. An RPC read usually requires no transaction. Writes need gas. Keep personal data private.')],
 ['L2 · Base',T('Роллап выполняет транзакции вне основной сети, а в неё отправляет данные или их короткое криптографическое подтверждение. Учитывай, что у него свой chain ID, свои комиссии, сроки вывода денег и риски моста.','A rollup executes outside the base chain and posts data or commitments to it. Check chain ID, fees, withdrawal delays and bridge risks.')],
 ['Solana',T('Программы выполняют инструкции, а данные, которые меняются, лежат отдельно, в аккаунтах. Например, для инвентаря в игре нужно указать, аккаунт какого предмета меняется и кто вправе подписать инструкцию.','Programs process instructions. Mutable data lives in accounts. For inventory specify the item account and the required signer.')],
 ['Hyperledger Fabric',T('Организации сами решают, кого пустить в сеть. Например, завод и склад могут вместе подтверждать поставку. Своя монета не обязательна, но серверы стоят денег.','Organisations manage membership. A factory and warehouse can endorse a delivery together. There is no required coin, but infrastructure has costs.')],
 [T('Токены и игры','Tokens and games'),T('Монетой самой сети платят за её работу, а токены создают приложения. ERC-20 — одинаковые единицы, ERC-721 — уникальные предметы, ERC-1155 — несколько видов в одном контракте.','The native coin pays network costs. App tokens can represent interchangeable units (ERC-20), unique items (ERC-721) or several types in one contract (ERC-1155).')],
 [T('Внешние данные','External data'),T('Оракул передаёт в сеть данные снаружи, например температуру груза. Проверяй, откуда они, когда измерены и нет ли пропусков. Подпись датчика не доказывает, что он исправен.','An oracle reports an external fact such as cargo temperature. Check the source, freshness and gaps. A sensor signature cannot prove it works correctly.')]
 ];
 for(const [name,text] of cards){el(d,'h3',name);el(d,'p',text)}
 el(d,'p',T('В этом курсе код работает в браузере и в учебной EVM, виртуальной машине Ethereum. В публичных опытах мы читаем данные Ethereum и Base через RPC. Остальные системы здесь только для сравнения.','Code runs in the browser and the training EVM. Public labs read Ethereum and Base via RPC. The other systems are comparisons.'))
}
function hub(){
 const list=document.getElementById('lessons'),progress=list.previousElementSibling;
 const root=el(list.parentNode,'div','','bp bp-hub');root.id='road';progress.before(root);
 el(root,'small',T('МОЙ МАРШРУТ','MY PATH'));
 el(root,'h2',T('Какую проблему хочешь решить?','What do you want to solve?'));
 const fields=el(root,'div','','bp-grid');
 const project=pick(fields,T('Моё приложение','My app'),apps.map(p=>p.name),projectIndex());
 const mode=pick(fields,T('Как учиться','How to learn'),modes,codeMode()?1:0);
 const summary=el(root,'div');
 atlas(root);
 const studio=el(list.parentNode,'div','','bp bp-studio');studio.id='studio';list.after(studio);
 function show(){
  const app=apps[+project.value];summary.replaceChildren();
  el(summary,'p',app.problem,'bp-problem');
  el(summary,'p',codeMode()?T('Разбери пример → реши задачу → допиши функцию → проверь её тестами. В конце собери приложение.','Study an example → solve a case → complete a function → run tests. Then build your app.'):T('Разбери пример → попробуй сам → проверь в учебной сети. В конце настрой правила своего приложения без кода.','Study an example → try a new case → check it in a training network. Then configure your app without coding.'));
  const r=rows.find(x=>!finished(x));
  const actions=el(summary,'div','','bp-row');
  link(actions,r?(T('К заданию ','Start task ')+(r.i+1)+' →'):T('Собрать приложение →','Build the app →'),r?lessonURL(r)+(done(r,'basic')?'#try':''):'#studio','btn primary');
  link(actions,T("Два видео","Two videos"),"#films","btn ghost");
  if(r)link(actions,T('Открыть мастерскую','Open workshop'),'#studio','btn ghost');
  if(app.id==='custom')el(summary,'p',T('Сначала настрой свои этапы в мастерской. Затем вернись к первому заданию.','Start by defining your workflow in the workshop. Then come back to the first task.'));
  const total=rows.filter(finished).length;
  el(summary,'p',T('Практика на устройстве','Practice on this device')+' · '+total+' / 12  ·  JavaScript '+rows.filter(x=>done(x,'code')).length+' / 12','bp-meta');
  for(const [i,card] of [...list.querySelectorAll('.bc-item')].entries()){
   const item=rows[i],description=card.querySelector('.bc-description');
   description.replaceChildren();el(description,'b',item.title);description.append(item.question);
   el(description,'small',(finished(item)?'✓ ':'')+T('Практика','Practice')+(done(item,'code')?' · ✓ JS':''));
   if(i%3===0&&!card.previousElementSibling?.classList.contains('bp-stage'))card.before(el(list,'h3',(i/3+1)+' · '+groups[i/3],'bp-stage'));
  }

  studio.replaceChildren();workshop(studio,app);
 }
 project.onchange=mode.onchange=()=>{save('project',apps[+project.value].id);save('mode',mode.value);show()};
 show();
 if(['#films','#road','#studio','#lessons'].includes(location.hash))requestAnimationFrame(()=>document.querySelector(location.hash)?.scrollIntoView());
}
function workshop(host,app){
 el(host,'small',T('ФИНАЛЬНЫЙ ПРОЕКТ','FINAL PROJECT'));
 el(host,'h2',app.name);
 el(host,'p',app.problem,'bp-problem');
 if(app.id==='custom')designer(host);
 link(host,T('Сменить проект ↑','Switch project ↑'),'#road');
 const brief=details(host,T('Мои заметки из 12 уроков','My 12 lesson notes'));
 const text=rows.map(r=>r.title+'\n'+(read(app.id+'.brief.'+(r.i+1))||'—')).join('\n\n');
 el(brief,'pre',text);
 btn(brief,T('Скачать план проекта','Download project plan'),()=>saveFile(new Blob([text],{type:'text/plain'}),app.id+'-plan.txt'));
 el(host,'h3',T('1. Выбери архитектуру','1. Choose an architecture'),'bp-architecture');
 el(host,'p',T('Какое самое простое решение здесь подойдёт?','Which is the simplest fit for this brief?'));
 const options=el(host,'div','','bp-row'),note=status(host);
 const projectKey=app.id+'.design';
 routes.forEach((name,i)=>btn(options,name,()=>{
  if(app.id==='custom'){
   note.textContent=T(['Подходит, когда данными управляет один оператор. Реши, кто будет исправлять ошибки.','Реши, какие организации дают доступ и кто подтверждает записи.','Выясни, сколько это стоит, какие данные увидят все и кто подписывает запросы.'],['Fits one operator. Decide who can correct errors.','Define who grants access and who endorses writes.','Check fees, privacy and signing authority.'])[i];
   options.querySelectorAll('button').forEach((b,k)=>b.setAttribute('aria-pressed',String(i===k)));
   save(projectKey,String(i));return;
  }
  const ok=app.architecture===i;
  note.textContent=(ok?T('Подходит. ','Good fit. '):T('Пока не то, перечитай условия. ','Revisit the requirements. '))+app.why;
  if(ok){save(projectKey,'1');options.querySelectorAll('button').forEach((b,k)=>b.setAttribute('aria-pressed',String(i===k)))}
 }));
 if(read(projectKey))options.children[app.id==='custom'?+read(projectKey):app.architecture]?.click();
 el(host,'h3',T('2. Настрой правила','2. Configure the rules'));
 el(host,'p',app.advice);
 const settings=el(host,'div','','bp-grid');
 const field=(k,title,defaultValue)=>{
  const input=el(el(settings,'label',title),'input');input.maxLength=45;input.value=read(app.id+'.'+k,defaultValue);
  if(app.id==='custom'){input.value=defaultValue;input.maxLength=80;input.readOnly=true}
  input.oninput=()=>save(app.id+'.'+k,input.value);return input
 };
 const object=field('object',T('Название объекта','Object name'),app.object);
 const roles=app.roles.map((r,i)=>field('role'+i,T('Роль ','Role ')+(i+1),r));
 const rules=el(host,'div','','bp-rules');
 const permissions=app.steps.map(([from,who,what,to])=>pick(rules,app.states[from]+' → '+app.actions[what]+' → '+app.states[to],app.roles,who));
 roles.forEach((input,i)=>input.addEventListener('input',()=>permissions.forEach(x=>x.options[i].text=input.value||app.roles[i])));
 permissions.forEach(x=>roles.forEach((r,i)=>x.options[i].text=r.value||app.roles[i]));
 el(host,'p',T('Для каждого шага выбери роль. Потом проверь два случая: когда всё по правилам и когда у роли нет права. После каждой смены настроек собирай приложение заново.','Choose the role for each transition. Test one successful flow and one forbidden action. Rebuild after changing settings.'));
 const validation=status(host),result=el(host,'div');
 const build=btn(host,T('Проверить и собрать','Test and build'),()=>{
  result.replaceChildren();
  const p={...app,object:object.value.trim(),roles:roles.map(r=>r.value.trim()),steps:app.steps.map(([a,b,c,d],i)=>[a,+permissions[i].value,c,d])};
  if(!p.object||p.roles.some(x=>!x)||new Set(p.roles).size!==p.roles.length){validation.textContent=T('Заполни название и дай ролям разные имена.','Name the object and give each role a distinct name.');return}
  const tests=check(p,app);
  validation.textContent=T('Проверки правил','Rule checks')+' · '+tests.ok+' / '+tests.total;
  if(tests.error){validation.textContent+=' · '+tests.error;return}
  el(result,'h3',T('3. Испытай приложение','3. Test your app'));
  const sandbox=el(result,'div','','bp-preview'),report=status(result);
  const proof=el(result,'div');
  application(sandbox,p,ru,state=>{
   proof.replaceChildren();
   report.textContent=(state.complete?'✓ ':'○ ')+T('Завершить все этапы','Finish all stages')+' · '+(state.rejected?'✓ ':'○ ')+T('Получить отказ','Trigger a refusal');
   if(state.complete&&state.rejected)publication(proof,p,state.log)
  });
  codingFinal(result,p);
  const source=details(result,T('Исходный код правила','Rule source code'));
  el(source,'pre',transition.toString()+'\n\nconst rules = '+JSON.stringify(p.steps)+';');
  el(source,'p',T('Четыре числа в строке: что было, кто, что сделал, что стало. Счёт идёт с нуля. null — это отказ.','Each row holds the initial state, role, action and resulting state. Numbering starts at zero. null means rejection.'));
  btn(result,T('Скачать приложение · HTML','Download app · HTML'),()=>saveFile(new Blob([standalone(p,ru)],{type:'text/html'}),'veraqis-'+p.id+'.html'));
  const kitNote=status(result);
  const download=btn(result,T('Исходники и локальная сеть · ZIP','Source and local chain · ZIP'),async()=>{
   download.disabled=true;kitNote.textContent=T('Готовим исходники…','Collecting source…');
   try{
    const {kit}=await import('./kit.js');
    const blob=await kit(p,ru);saveFile(blob,'veraqis-'+p.id+'.zip');
    kitNote.textContent=T('Запуск описан в README.txt внутри архива.','See README.txt in the archive for setup.');
   }catch{kitNote.textContent=T('Не удалось собрать архив. Проверь соединение и попробуй снова.','Could not assemble the kit. Check your connection and retry.')}
   finally{download.disabled=false}
  });
  el(result,'p',T('Файл HTML можно просто открыть в браузере. В архиве ZIP лежат исходники и локальная сеть. Чтобы её запустить, распакуй архив и выполни в его папке python3 -m http.server 8080 --bind 127.0.0.1, затем открой http://127.0.0.1:8080/.','HTML opens directly on your device. The ZIP includes source and a local chain. Extract it, run python3 -m http.server 8080 --bind 127.0.0.1 in the folder and open http://127.0.0.1:8080/.'));
  const launch=el(result,'div');
  import('./launch.js').then(m=>m.mount(launch,p,{el,btn,pick,status,details,T})).catch(()=>{launch.textContent=T('Опыт с тестовой сетью не загрузился. Перезагрузи страницу.','Reload the page for the testnet lab.')});
  related(result,p);
 },'bp-primary');
 validation.before(build);
 for(const input of [object,...roles,...permissions])input.addEventListener('input',()=>{result.replaceChildren();validation.textContent=''});
}
function check(p,app){
 let ok=0,total=0,error='';
 for(let i=0;i<app.states.length;i++)for(let j=0;j<app.roles.length;j++)for(let k=0;k<app.actions.length;k++){
  total++;
  const expected=transition(app.steps,i,j,k),v=transition(p.steps,i,j,k);
  if(v===expected)ok++;
  else if(!error)error=p.states[i]+' · '+p.roles[j]+' · '+p.actions[k]+' — '+(expected===null?T('нужен отказ','must reject'):T('нужно разрешить','must allow'))
 }
 return {ok,total,error}
}
function publication(host,p,log){
 el(host,'h3',T('4. Запиши хеш журнала в сеть','4. Record the journal fingerprint'));
 el(host,'p',T('Запусти сеть из четырёх узлов прямо у себя. Контракт запишет в неё хеш журнала, и потом с ним можно будет сравнить. Всё происходит в браузере и пропадёт, когда закроешь страницу.','For comparison start four local nodes. A contract records a hash of the journal. The browser runs the app rules. The chain is temporary and nothing is published.'));
 const documentText=JSON.stringify({version:1,type:p.id,object:p.object,roles:p.roles,actions:p.actions,states:p.states,steps:p.steps,log});
 const note=status(host);
 const go=btn(host,T('Запустить локальную EVM','Run local EVM'),()=>{
  go.disabled=true;note.textContent=T('Сеть проверяет транзакции…','Network checking transactions…');
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  const stop=()=>{clearTimeout(timer);worker.terminate();go.disabled=false};
  const fail=()=>{stop();note.textContent=T('Подтверждение не пришло. Попробуй ещё раз.','No confirmed result. Retry the experiment.')};
  const timer=setTimeout(fail,60000);
  worker.onerror=fail;
  worker.onmessage=({data})=>{
   if(data.pending)return;
   if(!data.result)return fail();
   stop();
   const {trace,sha256,contract,network}=data.result;
   note.textContent=T('Хеш записан. Вторую такую же запись от того же автора сеть отклонила.','Stamp accepted. Duplicate from the same author rejected.')+'  #'+trace[0].height+' · SHA-256 '+sha256;
   const receipt={documentText,network,contract:contract.address,sha256,transaction:trace[0].transaction,block:trace[0].block};
   btn(host,T('Сохранить журнал и квитанцию','Save journal and receipt'),()=>saveFile(new Blob([JSON.stringify(receipt,null,2)],{type:'application/json'}),'veraqis-record.json'));
   const compare=details(host,T('Измени журнал и сравни хеш','Edit the record and compare its digest'));
   const input=el(compare,'textarea');input.value=documentText;input.setAttribute('aria-label',T('Журнал','Journal'));
   const answer=status(compare);
   btn(compare,T('Сравнить хеши','Compare bytes'),async()=>{
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input.value));
    answer.textContent=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')===sha256?T('Хеш совпадает с записанным.','Matches the stamp.'):T('Хеш другой.','Different digest.')
   });
   go.remove()
  };
  worker.postMessage({n:10,amount:1,documentText})
 },'bp-primary');
 note.before(go)
}

function repeat(host,n){
 const card=details(host,T('Тренировка · новые условия','Practice · new conditions'));
 let round=0;
 const label=el(card,'label'),q=el(label,'span'),input=el(label,'input');
 input.autocomplete='off';input.maxLength=40;
 const note=status(card);
 let task;
 const update=()=>{
  task=variation(n,T,++round);q.textContent=task[0];input.value='';note.textContent='';
  input.inputMode=typeof task[1]==='number'?'numeric':'text'
 };
 const check=()=>{
  const answer=input.value.trim().toUpperCase();
  const ok=answer===String(task[1]);
  note.textContent=(ok?T('✓ Верно. ','✓ Correct. '):T('Попробуй ещё раз. ','Try again. '))+task[2]
 };
 input.onkeydown=e=>{if(e.key==='Enter')check()};
 btn(card,T('Проверить','Check'),check,'bp-primary');
 btn(card,T('Другой пример','Another example'),()=>{update();input.focus()});
 update()
}
function codingFinal(result,p){
 const panel=details(result,T('Для разработчика · напиши правило перехода','Developer · implement a transition rule'));
 el(panel,'p',T('В каждой строке таблицы четыре числа: что было, кто, что сделал, что стало. Сравни в цикле первые три с аргументами. Если они совпали, верни четвёртое. Если не подошла ни одна строка, верни null.','Each row contains four numbers for the source state, role, action and new state. Compare the first three values with the arguments inside the loop. Return the new state on a match or null if none matches.'));
 el(panel,'pre',JSON.stringify(p.steps));
 const box=el(panel,'div','','bp-editor'),message=status(panel);
 let ready=false;
 panel.ontoggle=async()=>{
  if(!panel.open||ready)return;
  ready=true;
  const cases=[];
  for(const [from,actor,action,to] of p.steps){
   cases.push([[from,actor,action],to],[[from,(actor+1)%p.roles.length,action],null],[[to,actor,action],null])
  }
  try{
   const {mountCode}=await import('../run/task.js');
   const starter='function next(state, actor, action) {\n  const rules = '+JSON.stringify(p.steps)+';\n  for (const [from, who, what, to] of rules) {\n    if (false) return to;\n  }\n  return null;\n}';
   const bench=await mountCode(box,{id:'workflow',uid:'blockchain-zero/workflow-'+p.id+'-'+p.steps.map(s=>s.join('_')).join('-'),starter:{js:starter},check:{fn:'next',cases}},
    {lang:ru?'ru':'en',L:(e,r)=>T(r,e),T:s=>s,solved:()=>false,finish:ok=>{
     message.textContent=ok?T('✓ Тесты пройдены. Сравни свой алгоритм с исходным кодом приложения ниже.','✓ Tests passed. Compare your algorithm with the app source below.'):''
    }});
   btn(panel,T('Скачать мою функцию · JS','Download my function · JS'),()=>saveFile(new Blob([bench.editor.value],{type:'text/javascript'}),'next.js'));
   el(panel,'p',T('Твой код работает в отдельном редакторе. А в готовое приложение попадёт проверенное правило из таблицы.','Your code runs in an isolated editor. The app export uses the reference rule from the table.'));
  }catch{message.textContent=T('Открой редактор ещё раз.','Reopen the editor.');ready=false}
 }
}

export function practice(slot,n){
 const r=rows[n-1],app=apps[projectIndex()];
 const host=el(slot.parentElement.parentElement,'div','','bp bp-lesson');
 slot.parentElement.before(host);
 el(host,'small',T('ПРАКТИКА','PRACTICE')+'  '+n+' / 12   ·   '+groups[Math.floor((n-1)/3)]);
 el(host,'h2',r.title);
 el(host,'p',r.example);
 const prompt=el(host,'div','','bp-prompt');
 const label=el(prompt,'label',r.question);
 const input=el(label,'input');input.maxLength=42;input.autocomplete='off';input.placeholder=T('Твой ответ','Your answer');
 if(/^\d+$/.test(r.answer))input.inputMode='numeric';
 const actions=el(prompt,'div','','bp-row'),note=status(prompt);
 const reveal=details(prompt,T('Подсказка','Hint'));el(reveal,'p',r.hint);
 repeat(host,n);
 const code=details(host,T('Уровень разработчика · JavaScript','Developer challenge · JavaScript'));
 const codeNote=status(code);
 const outcome=el(host,'div','','bp-outcome');
 function refresh(){
  outcome.replaceChildren();
  if(done(r,'code'))codeNote.textContent='✓ '+T('Тесты пройдены','Tests passed');
  if(done(r,'basic')){
   if(!note.textContent)note.textContent='✓ '+T('Задача решена','Case solved');
   if(codeMode()&&!done(r,'code'))el(outcome,'p',T('Теперь допиши функцию и запусти тесты.','Now finish the function and run the tests.'));
   else{
    el(outcome,'p',T('Теперь попробуй то же самое в учебной сети ниже. За этот опыт дают отдельные баллы.','Now try the local network below. Its graded task is separate.'));
    link(outcome,n===12?T('Собрать проект →','Build my app →'):T('Следующая тема →','Next topic →'),n===12?home+'#studio':lessonURL(rows[n]),'btn ghost')
   }
  }
 }
 function checkAnswer(){
  const value=input.value.trim().toLowerCase();
  if(!value){note.textContent=T('Сначала введи ответ.','Enter your answer first.');return}
  const ok=(n===1?['макс','max']:n===2||n===10?['b','в']: [r.answer.toLowerCase()]).includes(value);
  note.textContent=(ok?T('✓ Верно. ','✓ Correct. '):T('Пока нет. ','Try again. '))+r.hint;
  if(ok){save('basic.'+r.slug,'1');if(codeMode())code.open=true;else project.open=true;refresh()}
 }
 btn(actions,T('Проверить','Check'),checkAnswer,'bp-primary');
 input.onkeydown=e=>{if(e.key==='Enter')checkAnswer()};
 const codeGuide=el(code,'p',r.guide);
 const box=el(code,'div','','bp-editor');
 const answer=details(code,T('Показать разбор кода','Show a worked solution'));
 el(answer,'pre','function '+r.signature+' {\n  return '+r.solution+';\n}');
 el(answer,'p',r.guide);
 let loaded=false;
 code.ontoggle=async()=>{
  if(!code.open||loaded)return;
  loaded=true;
  try{
   const {mountCode}=await import('../run/task.js');
   const starter='function '+r.signature+' {\n  return '+(n===1?'previous':'null')+';\n}';
   codeGuide.textContent=r.guide+' '+T('Поменяй только то, что стоит после return.','Replace the expression after return. Keep the other lines.');
   await mountCode(box,{uid:'blockchain-zero/'+r.slug,id:'project-'+n,starter:{js:starter},check:{fn:r.signature.split('(')[0],cases:r.cases}},
    {lang:ru?'ru':'en',L:(e,r)=>T(r,e),T:s=>s,solved:()=>done(r,'code'),finish:ok=>{if(ok){save('code.'+r.slug,'1');project.open=true;refresh()}}});
  }catch{loaded=false;codeNote.textContent=T('Редактор не загрузился. Открой раздел ещё раз.','Editor unavailable. Reopen this section.')}
 };
 code.open=codeMode();refresh();
 const project=details(host,T('Для моего проекта · ','For my project · ')+app.name);
 const [from,who,what,to]=app.steps[0];
 const prompts=T([
  'Запиши начальное состояние объекта и первое изменение.',
  'Назови роль, которой разрешено сделать первую запись.',
  'Реши, что увидит пользователь после нажатия кнопки, пока запись ещё не приняли.',
  'Объясни, как ты заметишь, что старую запись в журнале изменили.',
  'Выбери участников, которые должны вместе подтвердить действие.',
  'Реши, когда можно показать пользователю окончательный результат.',
  'Кто платит за серверы или комиссию? Нужна ли своя монета?',
  'Какие данные приложение будет читать, не меняя их?',
  'Опиши условие, без которого нельзя перейти к следующему шагу.',
  'Какие сведения нельзя публиковать вместе с хешем?',
  'Выбери базу данных, закрытую или публичную сеть и объясни выбор.',
  'Запиши один случай, когда приложение разрешит действие, и один, когда откажет.'
 ],[
  'Write the initial state and the first change.',
  'Which role may create the first record?',
  'Add a pending state between a click and acceptance.',
  'How would you notice a changed historical record?',
  'Who must approve the action together?',
  'When can your app show a final result?',
  'Who pays for infrastructure or fees? Do you need a coin?',
  'What will your app read without changing?',
  'Describe a condition required for the next transition.',
  'Which data must stay private when publishing a digest?',
  'Choose a database, permissioned or public network and explain why.',
  'Describe one successful flow and one rejection.'
 ]);
 el(project,'p',app.problem);
 el(project,'p',app.states[from]+' → '+app.roles[who]+' · '+app.actions[what]+' → '+app.states[to],'bp-problem');
 const l=el(project,'label',prompts[n-1]),area=el(l,'textarea'),key=app.id+'.brief.'+n;
 area.value=read(key);area.maxLength=600;area.placeholder=T('Заметки остаются на этом устройстве. Секретов сюда не пиши.','Local notes. Do not enter secrets.');area.oninput=()=>save(key,area.value);
 link(project,T('Мой проект →','My project →'),home+'#studio');
 const heading=slot.parentElement.querySelector('h2');
 if(heading)heading.textContent=T('Опыт в локальной сети · на баллы','Local network experiment · graded');
 const end=document.querySelector('[data-step=end]');
 if(end)link(end,T('Вернуться в мастерскую · ','Return to workshop · ')+app.name,home+'#studio','btn ghost')
}
if(document.querySelector('[data-course="blockchain-zero"]')&&document.getElementById('lessons'))hub();
