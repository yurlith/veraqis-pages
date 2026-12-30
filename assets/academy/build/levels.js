// Practice is local. No simulated state is written to a snapshot or exported app.
const el=(parent,tag,text='',cls='')=>{
 const x=document.createElement(tag);x.className=cls;x.textContent=text;parent.append(x);return x;
};
const key=id=>'vq.practice.1/'+id;
function saved(id){
 try{return Number(localStorage.getItem(key(id)))&3}catch{return 0}
}
const count=bits=>(bits&1)+(bits>>1);
function summary(){
 const cards=document.querySelectorAll('.bc-item[data-lesson^="build-"]');
 if(!cards.length)return;
 let done={};
 try{done=JSON.parse(localStorage.getItem('veraqis.academy')).done}catch{}
 for(const card of cards){
  const id=card.dataset.lesson;
  const badge=card.querySelector('.practice-score')||el(card,'span','','practice-score');
  badge.textContent=(document.documentElement.lang.startsWith('ru')?'Уровни ':'Levels ')+
    (Number(!!done?.[id+'/widget'])+count(saved(id)))+' / 3';
 }
}
summary();
for(const ev of ['pageshow','storage','academy:change'])window.addEventListener(ev,summary);

export function levels(slot,kind,n,L,api){
 const meta=JSON.parse(document.getElementById('lesson-data').textContent);
 const id=meta.course+'/'+meta.slug;
 let bits=saved(id);
 const strip=el(slot,'div','','practice-strip');
 const labels=[L('Read','Запрос'),L('Experiment','Опыт'),L('Debug','Отладка')];
 const steps=labels.map((name,i)=>el(strip,'span',(i+1)+' · '+name));
 const info=el(slot,'small','','lab-label');
 function refresh(){
  const flags=[api.isSolved(),bits&1,bits&2];
  steps.forEach((x,i)=>x.textContent=(flags[i]?'✓ ':i+1+' · ')+labels[i]);
  info.textContent=L('Read the network to start. Bonus levels saved in this browser.','Для начала запроси данные сети. Дополнительные уровни сохраняются в этом браузере.');
 }
 function pass(bit){
  bits|=saved(id)|bit;refresh();
  try{localStorage.setItem(key(id),String(bits))}catch{info.textContent=L('Storage unavailable','Сохранение недоступно')}
 }
 refresh();
 function start(host,o){
  refresh();
  const box=el(host,'section','','practice');
  el(box,'h3','02 · '+L('Experiment','Эксперимент'));
  el(box,'small',L('Local model based on block ','Модель по данным блока ')+o.block+L(' · no transactions',' · без отправки транзакций'));
  const B=BigInt;
  // Each model has an exact integer input and a distinct output for every tick.
  let label,calc,unit,explain,question,answers,why;
  const scaled=(v,d)=>{const s=v.toString().padStart(d+1,'0');return d?s.slice(0,-d)+'.'+s.slice(-d):s};
  if(kind==='blocks'){
   [label,calc,unit,explain,question,answers,why]=[
    [L('Blocks after this one','Блоков после текущего'),x=>B(o.block)+x,'height',
     'height = '+o.block+' + Δ',
     L('Your app expects chain ID '+o.chainId+' but the node returns a different ID.','Приложение ждёт chain ID '+o.chainId+', а узел вернул другой ID. Что делать?'),
     [L('Stop and verify the endpoint','Остановиться и проверить адрес узла'),L('Trust the block height','Поверить номеру блока'),L('Rename the network','Переименовать сеть')],
     L('Block numbers can coincide on different chains.','Номера блоков в разных сетях могут совпадать, поэтому сеть по ним не проверишь.')],
    [L('Steps back','Шагов назад'),x=>B(o.block)-x,'height','height = '+o.block+' − Δ',
     L('Adjacent heights, but parentHash differs from the earlier hash.','Номера у блоков соседние, но parentHash не совпадает с хешем предыдущего блока. Что делать?'),
     [L('Fetch the pair again','Запросить оба блока ещё раз'),L('Accept by height','Поверить номерам'),L('Sort by timestamp','Отсортировать по времени')],
     L('The hash links the actual pair. A reorganisation can change it.','Хеш связывает именно эти два блока. Если сеть перешла на другую ветку (это называется реорганизацией), связь может измениться.')],
    [L('Extra transactions','Добавлено транзакций'),x=>B(o.change)+x,'Δ tx',o.transactions+' + x − '+o.previousTx,
     L('The chart always shows positive growth. Which formula preserves declines?','График всегда показывает рост, даже когда транзакций стало меньше. Какая формула покажет и спад?'),
     ['current − previous','abs(current − previous)','current + previous'],
     L('A decrease must produce a negative difference.','При спаде разность должна быть отрицательной.')],
    [L('Gas limit increase, %','Рост лимита газа, %'),x=>scaled(B(o.gasLimit)*(100n+x),2),'gas',o.gasLimit+' × (100 + x) / 100',
     L('Gas use is fixed. What happens to utilisation when the limit rises?','Расход газа не меняется, а лимит газа растёт. Что будет с загрузкой блока в процентах?'),
     [L('Falls or stays zero','Снижается или остаётся нулевой'),L('Always rises','Всегда растёт'),L('Doubles','Удваивается')],
     'usage = gasUsed / gasLimit']
   ][n-1];
  }else if(kind==='token'){
   [label,calc,unit,explain,question,answers,why]=[
    [L('Additional bytes','Дополнительные байты'),x=>(B(o.codeBytes)+x)*2n,'hex',L('Hex digits without 0x = 2 × ','Цифр без 0x = 2 × ')+'('+o.codeBytes+' + x)',
     L('eth_getCode returned 0x. What can you report?','eth_getCode вернул 0x. Что из этого точно следует?'),
     [L('No code returned at that block','Для этого блока узел не вернул код'),L('Zero token supply','Выпущено ноль токенов'),L('Valid ERC-20','Это настоящий токен ERC-20')],
     L('Bytecode alone cannot confirm a token interface.','Даже если код есть, это ещё не доказывает, что контракт работает как токен.')],
    [L('Whole tokens','Целых токенов'),x=>x*10n**B(o.decimals),'raw', 'raw = x × 10^'+o.decimals,
     L('A token is displayed at the wrong scale. What should the app read?','Запятая в балансе токена стоит не на месте. Что запросить у контракта?'),
     ['decimals()','symbol()','totalSupply()'],L('Precision comes from the selected contract.','Сколько знаков после запятой у токена, знает его контракт.')],
    [L('Incoming base units','Пришло минимальных единиц'),x=>B(o.rawBalance)+x,'raw',o.rawBalance+' + x',
     L('Balance and supply came from different blocks. How should you compare them?','Баланс взяли из одного блока, а общий выпуск токенов — из другого. Как их правильно сравнить?'),
     [L('Read both at the same block and verify its hash','Запросить оба числа из одного блока и проверить его хеш'),L('Average the balances','Усреднить балансы'),L('Round both','Округлить оба числа')],
     L('State can change between reads.','Между двумя запросами данные в сети могут измениться.')],
    [L('Extra whole tokens','Добавлено целых токенов'),x=>scaled(B(o.rawBalance)+x*10n**B(o.decimals),o.decimals),'tokens',o.balance+' + x',
     L('Which conversion keeps every digit of a large raw balance?','Баланс — очень большое целое число. Как прочитать его, не потеряв ни одной цифры?'),
     ['BigInt(raw)','parseFloat(raw)','Number(raw)'],L('Keep integer arithmetic until formatting.','Считай в целых числах, а запятую ставь только перед выводом на экран.')]
   ][n-1];
  }else{
   [label,calc,unit,explain,question,answers,why]=[
    [L('Blocks until the next status check','Через сколько блоков проверить статус снова'),x=>B(o.observedHead)+x,'height',o.observedHead+' + x',
     L('A receipt has status 0. How should support label it?','В квитанции стоит status 0. Что написать в отчёте?'),
     [L('Execution failed','Ошибка исполнения'),L('Pending','В ожидании'),L('Payment confirmed','Оплата подтверждена')],
     L('Inclusion does not guarantee successful execution.','Транзакция может попасть в блок и всё равно закончиться ошибкой.')],
    [L('Extra events','Дополнительные события'),x=>B(o.logCount)+x,'logs',o.logCount+' + x',
     L('The app labels every log as a payment. What should it inspect?','Приложение принимает каждое событие в журнале за оплату. Что нужно проверять на самом деле?'),
     [L('Emitter, event signature and arguments','Чей это контракт, сигнатуру и аргументы события'),L('Only log count','Только число событий'),L('Only gas used','Только расход газа')],
     L('Different contracts emit different events.','Разные контракты создают разные события, и не каждое из них — оплата.')],
    [L('Extra wei per gas','Прибавка к цене газа, wei'),x=>B(o.gasUsed)*(B(o.priceWei)+x),'wei',o.gasUsed+' × ('+o.priceWei+' + x)',
     L('Which formula gives the execution component of the fee?','По какой формуле считают стоимость выполнения?'),
     ['gasUsed × effectiveGasPrice','gasLimit × effectiveGasPrice','value + gasUsed'],
     L('Use consumed gas. Other network charges may apply.','Считают по газу, который израсходован. Сеть может взять и другие сборы.')],
    [L('New blocks','Новых блоков'),x=>B(o.depth)+x,'depth',o.observedHead+' + x − '+o.block+' + 1',
     L('The block hash changed at the same height. Can you retain the old depth?','Номер блока прежний, а хеш у него стал другим. Что делать с прежней глубиной?'),
     [L('Recheck receipt and canonical block','Заново проверить квитанцию и блок в основной цепочке'),L('Add one','Прибавить единицу'),L('Declare finality','Объявить блок окончательным')],
     L('Depth assumes the transaction is still on the observed chain.','Глубина имеет смысл, только если транзакция всё ещё в этой цепочке.')]
   ][n-1];
  }
  const goal=el(box,'p','','goal');
  const field=el(box,'label',label+' · ');
  const current=el(field,'strong');
  const range=el(field,'input');range.type='range';range.min=0;range.max=20;range.value=0;
  const result=el(box,'output');result.setAttribute('aria-live','polite');
  const hint=el(box,'details');el(hint,'summary',L('Show formula','Показать формулу'));el(hint,'p',explain);
  const test=el(box,'button',L('Test model','Проверить модель'),'model-check');
  const again=el(box,'button',L('New target','Другая цель'),'again');
  const msg=el(box,'p');msg.setAttribute('role','status');
  let target=0;
  range.oninput=()=>{
   current.textContent=range.value;
   result.textContent=unit+' = '+calc(B(range.value));msg.textContent='';test.disabled=false;
  };
  again.onclick=()=>{
   target=(target+Math.floor(Math.random()*19))%20+1;
   goal.textContent=L('Move the slider to reach ','Двигай ползунок, пока не получится ')+calc(B(target))+' '+unit;
   range.value=0;range.oninput();
  };
  again.onclick();
  const debug=el(host,'section','','practice debug');
  el(debug,'h3','03 · '+L('Debug','Отладка'));
  el(debug,'p',question);
  const choices=el(debug,'div','','choices');
  const status=el(debug,'p');status.setAttribute('role','status');
  const order=[0,1,2];
  for(let i=2;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
  for(const i of order){
   const btn=el(choices,'button',answers[i]);
   btn.onclick=()=>{
    btn.disabled=true;
    if(i){status.textContent=L('Try again. ','Попробуй ещё раз. ')+why;return}
    pass(2);btn.textContent='✓ '+answers[i];
    for(const b of choices.children)b.disabled=true;
    status.textContent=L('Fixed. ','Исправлено. ')+why;
   };
  }
  debug.hidden=!(bits&1);
  test.onclick=()=>{
   if(+range.value!==target){
    msg.textContent=+range.value<target?L('Too low. Increase the input.','Слишком мало. Увеличь число.'):L('Too high. Reduce the input.','Слишком много. Уменьши число.');return;
   }
   pass(1);test.disabled=true;debug.hidden=false;msg.textContent=L('Target reached. Try debugging below.','Получилось! Теперь найди ошибку в задании ниже.');
  };
 }
 return {start,refresh};
}
