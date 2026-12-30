// Local teaching models only. Each interaction redraws the board from its current state.
export function mount(story){
 const topic=story.dataset.topic,ru=document.documentElement.lang.startsWith('ru');
 const L=(r,e)=>ru?r:e;
 const add=(p,tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;e.className=cls;p.append(e);return e};
 const lab=document.createElement('div');lab.className='hands';story.before(lab);
 const head=add(lab,'div','','hands-head');
 add(head,'strong',L('Попробуй сам','Try it yourself'));
 const reset=add(head,'button',L('Заново ↺','Reset ↺'),'restart');
 add(lab,'small',L('Учебная модель в твоём браузере · настоящих денег нет','Local model · no real transfers'));
 const goal=add(lab,'p','','hands-goal');
 const board=add(lab,'div','','pieces');
 const tools=add(lab,'div','','tools');
 const message=add(lab,'div','','effect');message.setAttribute('role','status');
 const done=add(lab,'p','','hands-done');done.hidden=true;
 const show=add(lab,'button',L('Смотреть разбор по шагам','Watch the walkthrough'),'walk');
 story.hidden=true;
 show.onclick=()=>{
  story.hidden=!story.hidden;
  show.textContent=story.hidden?L('Смотреть разбор по шагам','Watch the walkthrough'):L('Скрыть разбор','Hide walkthrough');
  show.setAttribute('aria-expanded',String(!story.hidden));
  if(story.hidden)story.dispatchEvent(new Event('pause-story'));
 };
 show.setAttribute('aria-expanded','false');
 let generation=0;
 function start(){
  const version=++generation;
  board.replaceChildren();tools.replaceChildren();done.hidden=true;
  const pieces=[];
  function say(text,success=false){
   message.textContent=text;
   if(success){done.hidden=false;done.textContent=L('✓ Получилось! Попробуй другие условия или начни заново.','✓ Solved! Change the conditions or reset.')}
  }
  const task=(title,hint)=>{goal.textContent=title;say(hint)};
  function piece(icon,name,action){
   const card=add(board,action?'button':'div','',action?'piece touch':'piece');
   const holder=add(card,'span','','art');
   holder.innerHTML='<svg viewBox="-3 -3 106 106" aria-hidden="true"><use fill="none" stroke="#211b4c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
   const use=holder.querySelector('use');
   const title=add(card,'span',name),value=add(card,'b');
   function set(v,img=icon,label=name){
    const changed=value.textContent!==String(v)||!use.getAttribute('href')?.endsWith('#'+img);
    if(changed&&value.textContent&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
     value.getAnimations().forEach(a=>a.cancel());
     value.animate([{transform:'scale(.8)',opacity:.5},{transform:'scale(1.15)'},{transform:'scale(1)',opacity:1}],{duration:340});
     holder.querySelector('svg').animate([{transform:'translateY(0)'},{transform:'translateY(-7px)'},{transform:'translateY(0)'}],{duration:320});
    }
    value.textContent=String(v);title.textContent=label;
    use.setAttribute('href','/assets/academy/visual/figures.svg#'+img);
   }
   set('');if(action)card.onclick=action;
   pieces.push(card);return set;
  }
  function button(label,fn){const b=add(tools,'button',label);b.onclick=fn;return b}
  function slide(label,min,max,current,fn){
   const wrap=add(tools,'label',label+' ');const val=add(wrap,'b',String(current));
   const input=add(wrap,'input');input.type='range';input.min=min;input.max=max;input.value=current;
   input.oninput=()=>{val.textContent=input.value;fn(+input.value)};
   return input;
  }
  function send(from,to,icon='coin'){
   if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
   const a=pieces[from].querySelector('.art'),b=pieces[to].querySelector('.art');
   const delta=b.getBoundingClientRect().left-a.getBoundingClientRect().left;
   const sprite=a.firstChild.cloneNode(true);sprite.querySelector('use').setAttribute('href','/assets/academy/visual/figures.svg#'+icon);
   sprite.classList.add('moving');a.append(sprite);
   const anim=sprite.animate([{transform:'translate(0,0) scale(.64)'},{transform:'translate('+delta/2+'px,-30px) scale(.8)'},{transform:'translate('+delta+'px,0) scale(.64)'}],{duration:580,easing:'ease-in-out'});
   anim.onfinish=()=>sprite.remove();
  }
  const yes=L('Да','Yes'),no=L('Нет','No'),check=L('Проверить','Check'),sendName=L('Отправить','Send');
  if(topic==='ledger'||topic==='fees'){
   const fee=topic==='fees';
   let left=10,right=0,amount=1,cost=fee?1:0,spent=0;
   const sender=piece('funds',L('Ты','You')),move=piece('coin',sendName,transfer),receiver=piece('funds',L('Аня','Anya'),transfer);
   const trace=add(tools,'div','','coin-trace');

   const coins=Array.from({length:10},()=>add(trace,'i'));
   trace.setAttribute('aria-hidden','true');
   const key=add(tools,'small','','coin-key');
   function draw(){
    sender(left);move(amount);receiver(right);
    // Assign each coin once so previous fees stay in their own tray.
    const owned=coins.filter(x=>!x.dataset.owner||x.dataset.owner==='0');
    const added=right-coins.filter(x=>x.dataset.owner==='1').length;
    owned.forEach((coin,i)=>{
     const owner=i<left?0:i<left+added?1:2;
     if(coin.dataset.owner!==undefined&&+coin.dataset.owner!==owner&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
      coin.animate([{transform:'translateY(0)'},{transform:'translateY(-10px) rotateY(90deg)'},{transform:'translateY(0)'}],{duration:450,delay:45*i});
     coin.dataset.owner=owner;
     coin.textContent=owner===0?L('Я','Y'):owner===1?L('А','A'):L('К','F');
    });
    key.textContent=L('Я — мои монеты','Y — yours')+' · '+left+'　'+L('А — монеты Ани','A — Anya')+' · '+right+(fee?'　'+L('К — комиссия','F — fees')+' · '+spent:'');
   }
   function preview(){
    draw();say(L('С тебя спишут ','The debit would be ')+amount+' + '+cost+' = '+(amount+cost)+L('. Аня получит ','. Anya would receive ')+amount+'.');
   }
   function transfer(){
    const total=amount+cost;
    if(total>left){say(L('Перевод отклонён: нужно ','Rejected. You need ')+total+L(', а у тебя только ',', you have ')+left+L('. Уменьши сумму. Балансы не изменились.','. Reduce the amount. Balances are unchanged.'));return}
    const before=left;left-=total;right+=amount;spent+=cost;draw();send(0,2);
    say(L('У тебя осталось ','You have ')+before+' − '+total+' = '+left+L('. У Ани теперь ','. Anya has ')+right+L('. На комиссии ушло ','. Total fees ')+spent+'. '+left+' + '+right+' + '+spent+' = 10.',right===5&&(!fee||spent===2));
   }
   slide(L('Сумма','Amount'),1,10,amount,v=>{amount=v;preview()});
   if(fee)slide(L('Комиссия','Fee'),0,4,cost,v=>{cost=v;preview()});
   draw();task(fee?L('Передай Ане 5 монет и потрать ровно 2 на комиссию.','Give Anya 5 coins and spend exactly 2 in fees.'):L('Новая задача. У тебя 10 монет, у Ани 0. Переведи ей ровно 5.','New challenge. You have 10 coins and Anya has 0. Send her exactly 5.'),L('Выбери сумму, а потом перетащи монету к Ане или просто нажми на монету.','Choose an amount. Drag the coin to Anya or tap it.'));
   const source=pieces[1],target=pieces[2];
   let origin=null,drag=false;
   // Handle each pointer once on release. Native keyboard activation has detail 0.
   source.onclick=e=>{if(e.detail===0)transfer()};
   source.onpointerdown=e=>{
    if(e.button!==0||origin)return;
    origin={x:e.clientX,y:e.clientY,id:e.pointerId};source.setPointerCapture(e.pointerId);
   };
   const coin=source.querySelector('.art');
   source.classList.add('draggable');
   source.onpointermove=e=>{
    if(origin?.id!==e.pointerId)return;
    const dx=e.clientX-origin.x,dy=e.clientY-origin.y;
    if(Math.hypot(dx,dy)>6)drag=true;
    if(drag)coin.style.transform='translate('+dx+'px,'+dy+'px)';
   };
   function clear(){origin=null;drag=false;coin.style.transform=''}
   source.onpointercancel=source.onlostpointercapture=clear;
   source.onpointerup=e=>{
    if(origin?.id!==e.pointerId)return;
    if(drag||Math.hypot(e.clientX-origin.x,e.clientY-origin.y)>6){
     const r=target.getBoundingClientRect();
     if(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom)transfer();
     else say(L('Монета вернулась к тебе. Отпускать её нужно над кошельком Ани.','Coin returned. Drop it on Anya’s wallet.'));

    }else transfer();
    clear();
   };
  }else if(topic==='validators'){
   const active=[true,true,true,true];let failed=false;
   const nodes=active.map((_,i)=>piece('node','V'+(i+1),()=>{
    active[i]=!active[i];paint();
    say(L('Работает узлов: ','Nodes online ')+active.filter(Boolean).length+'/4. '+L('Попробуй подтвердить блок.','Try confirming the block.'));
   }));
   function paint(){nodes.forEach((set,i)=>set(active[i]?L('Вкл','On'):L('Выкл','Off'),active[i]?'node':'stop'))}
   paint();button(L('Подтвердить блок','Confirm block'),()=>{
    const n=active.filter(Boolean).length;
    if(n<3)failed=true;
    say(n+(n>=3?L(' ≥ 3. Блок принят. В этой модели хватает трёх голосов.',' ≥ 3. Block accepted. This model needs three votes.'):L(' < 3. Голосов не хватает. Включи ещё один узел.',' < 3. Too few votes. Bring a node back online.')),failed&&n===3);
   });
   task(L('Сначала отключи столько узлов, чтобы блок не приняли. Потом добейся, чтобы его приняли тремя голосами.','Stop confirmation, then get a block accepted with three votes.'),L('Каждый компьютер — это узел. Нажми на два из них, чтобы отключить, и попробуй подтвердить блок.','Tap computers to toggle them. Switch two off and test.'));
  }else if(topic==='escrow'||topic==='mission'){
   const full=topic==='mission';let deposited=false,delivered=!full,accepted=false,paid=false;
   const client=piece('funds',L('Клиент','Client'),deposit),contract=piece('lock',L('Контракт','Contract')),worker=piece('funds',L('Аня','Anya'),withdraw);
   function draw(){client(deposited?0:10);contract(deposited&&!paid?10:0,accepted?'ok':'lock');worker(paid?10:0)}
   function deposit(){
    if(deposited)return say(L('Деньги уже внесены. Второй раз их не спишут.','Already deposited. No second debit.'));
    deposited=true;draw();send(0,1);say(L('10 монет лежат в контракте. Попробуй забрать их до того, как клиент примет работу.','The contract holds 10. Try withdrawing before approval.'));
   }
   function withdraw(){
    if(!deposited)return say(L('В контракте пока нет денег. Сначала нажми на кошелёк клиента.','Tap the client first. The contract is empty.'));
    if(paid)return say(L('Деньги уже выплачены, в контракте ничего не осталось.','Already paid. The contract is empty.'));
    if(!accepted){return say(L('Отказ: клиент ещё не принял работу. Все 10 монет остались в контракте.','Rejected. The client has not accepted the work. All 10 remain locked.'))}
    paid=true;send(1,2);draw();say(L('Условие выполнено, и контракт перевёл Ане 10 монет. Второй раз их получить нельзя.','Condition met. The contract paid Anya 10. A second withdrawal is blocked.'),true);
   }
   draw();
   if(full)button(L('Сдать работу','Deliver work'),()=>{
    if(!deposited)return say(L('Заказ ещё не оплачен. Нажми на кошелёк клиента.','No deposit yet. Tap the client.'));
    delivered=true;say(accepted?L('Работа уже принята.','Already accepted.'):L('Работа сдана. Теперь клиент может её принять.','Work delivered. The client can now accept.'));
   });
   button(L('Принять работу','Accept work'),()=>{
    if(!deposited||!delivered)return say(!deposited?L('Сначала клиент должен внести деньги.','The client must deposit first.'):L('Принимать пока нечего. Сначала сдай работу.','Nothing to approve yet. Deliver first.'));
    accepted=true;draw();say(paid?L('Уже оплачено.','Already paid.'):L('Выплата разрешена. Нажми на кошелёк Ани.','Payment unlocked. Tap Anya’s wallet.'));
   });
   task(L('Переведи 10 монет от клиента к Ане через смарт-контракт.','Move 10 coins from the client to Anya through the contract.'),L('Нажми на кошелёк клиента, чтобы внести деньги. Нажми на кошелёк Ани, чтобы попробовать их забрать.','Tap the client to deposit. Tap Anya to try withdrawing.'));
  }else if(topic==='blocks'||topic==='parent'){
   const first=topic==='blocks'?7:14;let changed=false,linked=0,failed=false;
   const page=piece('block','#'+first,()=>{changed=!changed;draw();say(L('Содержимое блока изменилось, а вместе с ним и хеш. Сравни новый хеш со ссылкой справа.','Contents changed. Compare the new fingerprint with the link on the right.'))});
   const link=piece('hash','parent',()=>{linked=1-linked;draw();say(L('Теперь ссылка другая. Проверь, совпадает ли она с хешем блока.','You selected another link. Check the pair.'))});
   const next=piece('block','#'+(first+1));
   function draw(){page(changed?'B2':'A1');link(linked?'B2':'A1');next('?')}
   draw();button(check,()=>{
    const valid=Number(changed)===linked;next(valid?'✓':'×',valid?'ok':'stop');
    if(!valid)failed=true;
    say(valid?L('Ссылка совпадает с хешем. Но это только модель: историю настоящей сети так не перепишешь.','Fingerprints match. This tests a link in a model. It cannot rewrite real network history.'):L('Ссылка parent не совпадает с хешем. Номер у блока прежний, но хеш зависит от содержимого. Поставь подходящую ссылку.','Link mismatch. Same number, different contents. Pick the matching parent.'),failed&&valid&&changed);
   });
   task(L('Измени левый блок, убедись, что связь порвалась, и подбери правильную ссылку parent.','Edit the left block, test the break, then repair the parent link.'),L('Нажми на левый блок, чтобы изменить его. В центре стоит parent, ссылка следующего блока: её тоже меняют нажатием. A1 и B2 — условные хеши.','Tap the left block. The centre toggles the next block’s link. A1 and B2 are sample fingerprints.'));
  }else if(topic==='document'){
   let stamp='',revision=0;
   const input=add(tools,'input');input.type='text';input.value=L('Заказ','Order');input.maxLength=80;input.setAttribute('aria-label',L('Учебный текст','Sample text'));
   const record=piece('page',L('Текст','Text')),hash=piece('hash','SHA-256'),match=piece('lens',L('Совпадает?','Match'));
   const full=add(tools,'small');
   async function compute(){
    const rev=++revision;
    const bytes=new TextEncoder().encode(input.value);
    const digest=await crypto.subtle.digest('SHA-256',bytes);
    if(generation!==version||revision!==rev)return;
    const id=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    record(bytes.length+L(' байт',' bytes'));hash(id.slice(0,6)+'…');
    if(!stamp)stamp=id;
    full.textContent=L('Исходный хеш ','Original fingerprint ')+stamp+' · '+L('Сейчас ','Now ')+id;
    match(id===stamp?yes:no,id===stamp?'ok':'stop');
    say(id===stamp?L('Текст исходный, поэтому и хеш тот же. Добавь один символ.','The original text gives the same fingerprint. Add a character.'):L('Текст изменился, и хеш стал совсем другим. Верни текст как был и сравни снова.','The bytes and the fingerprint changed. Remove the added character and compare again.'),id!==stamp);
   }
   input.oninput=compute;
   button('+ !',()=>{if(input.value.length<80)input.value+='!';compute()});
   task(L('Измени в тексте один знак и проверь, заметит ли это компьютер.','Change one character. Can the computer tell?'),L('Вводи только учебный текст. Хеш считается прямо в твоём браузере.','Sample text only. Computed on this device.'));
   compute();
  }else if(topic==='address'){
   let recipient='B',signed='';
   const dest=piece('letter',L('Получатель','Recipient'),()=>{recipient=recipient==='B'?'C':'B';draw();say(L('Получатель изменился. Пройдёт ли теперь проверку старая подпись?','Recipient changed. Will the earlier signature pass?'))});
   const sign=piece('key',L('Подписать','Sign'),()=>{signed=recipient;draw();say(L('Теперь подписан перевод для ','The signature belongs to the instruction for ')+signed+'.')});
   let rejected=false;
   const node=piece('node',check,()=>{
    if(!signed)return say(L('Подписи ещё нет. Нажми на ключ.','No signature. Tap the key.'));
    const valid=signed===recipient;node(valid?'✓':'×',valid?'ok':'stop');
    if(!valid)rejected=true;
    say(valid?L('Перевод тот же, что был подписан, поэтому проверка пройдена. В настоящей сети она сложнее.','Instruction matches the signed one. This is a model.'):L('Подпись стоит под переводом другому получателю. Подпиши новый перевод и проверь снова.','The signature is for a different recipient. Sign the new instruction and verify it.'),valid&&rejected);
   });
   function draw(){dest('A → '+recipient);sign(signed||'—');node('?')}
   draw();task(L('Подпиши перевод, поменяй получателя и проверь подпись. Потом сделай так, чтобы проверка прошла.','Sign a transfer, change the recipient and verify. Then fix the rejection.'),L('Нажми на ключ, чтобы подписать, на конверт, чтобы сменить получателя, на компьютер, чтобы проверить. Настоящие ключи не нужны.','Key signs. Envelope changes the address. Computer verifies. No real keys needed.'));
  }else if(topic==='payment'||topic==='lookup'){
   let current=0,chosen=42;
   const lookup=topic==='lookup';
   const choose=piece('letter',lookup?L('Номер','ID'):sendName,()=>{
    if(lookup){chosen=chosen===42?43:42;choose('#'+chosen);result('?', 'lens');say(L('Теперь запроси квитанцию транзакции с этим номером.','Request the selected receipt.'));return}
    if(current)return say(L('Уже отправлено. Нажми на часы.','Already submitted. Tap the clock.'));
    current=1;send(0,1,'letter');queue(L('В очереди','Queued'));say(L('У транзакции уже есть номер, но результата ещё нет. Попробуй запросить квитанцию.','An ID exists but the result is pending. Try reading the receipt.'));
   });
   const queue=piece(lookup?'node':'timer',lookup?L('Запрос','Query'):L('В блок','Include'),()=>{
    if(lookup){read();return}
    if(!current)return say(L('Сначала отправь транзакцию.','Send the instruction first.'));
    current=2;queue('#7','block');send(1,2,'ticket');say(L('Транзакция попала в блок 7. Открой квитанцию справа.','Included in block 7. Read the receipt on the right.'));
   });
   function read(){
    if(!lookup&&current<2){result('—');return say(L('Квитанции пока нет, но это ещё не отказ. Сначала отправь транзакцию и включи её в блок.','No receipt yet. This does not mean failure. Submit and include the instruction first.'))}
    const ok=chosen===42;result(ok?'1 ✓':'0 ×',ok?'ok':'stop');
    say(ok?L('Транзакция №42 выполнена: в нашем примере Аня получила 5 монет.','Instruction #42 executed. In our example Anya received 5.'):L('Транзакция №43 попала в блок, но закончилась ошибкой. Аня получила 0 монет.','Instruction #43 was included but failed. Anya received 0.'),lookup?!ok:ok);
   }
   const result=piece('ticket',L('Квитанция','Receipt'),read);
   choose('#42');queue(lookup?'?':'—');result('?');
   task(lookup?L('Из двух транзакций, №42 и №43, одна закончилась ошибкой. Найди её.','Find the failed transaction among #42 and #43.'):L('Проведи перевод весь путь, от отправки до квитанции.','Take a transfer from instruction to receipt.'),lookup?L('Нажми на конверт, чтобы сменить номер, а потом на компьютер, чтобы запросить квитанцию.','The envelope switches IDs. Tap the computer to query.'):L('Нажимай на конверт, часы и квитанцию. Попробуй и в другом порядке.','Tap the envelope, clock and receipt. Try a different order.'));
  }else if(topic==='networks'||topic==='identity'){
   let net=0,paid=false;
   const identify=topic==='identity';
   const names=identify?['Ethereum','Base']:['A','B'];
   const choose=i=>{net=i;draw();say(identify?L('Номер у сети всегда один и тот же, а блок внутри неё можно выбрать любой.','The network ID stays fixed. The page number inside it can change.'):L('У каждой сети свой журнал. Перевод в сети A не меняет баланс в сети B.','Each network has its own ledger. Sending on A does not change the balance on B.'),net===1&&(identify?height===7:paid))};
   const a=piece('mesh',names[0],()=>choose(0)),b=piece('mesh',names[1],()=>choose(1)),view=piece('page',L('Просмотр','View'));
   let height=1;
   function draw(){a((net===0?'✓ ':'')+(identify?'1':'A'));b((net===1?'✓ ':'')+(identify?'8453':'B'));view(identify?'#'+height:names[net]+' · '+(paid&&!net?5:0))}
   draw();
   if(identify)slide(L('Номер блока','Block number'),1,20,height,v=>{height=v;draw();say(names[net]+' · ID '+(net?8453:1)+L(' · блок ',' · block ')+v+'. '+L('По ID находят сеть, а по номеру — блок в ней.','ID selects a network. Height selects a block.'),net===1&&height===7)});
   else button(L('Перевести 5 в сети A','Send 5 on A'),()=>{if(paid)return say(L('Перевод уже записан в сети A. Теперь выбери B.','Already recorded on A. Select B.'));paid=true;net=0;draw();send(0,2);say(L('В сети A теперь 5 монет. Нажми на B и сравни.','A now shows 5. Tap B to compare.'))});
   task(identify?L('Выбери сеть 8453 и найди в ней блок 7.','Select network 8453 and find block 7.'):L('Переведи 5 монет в сети A и проверь баланс в сети B.','Send 5 on A and inspect the balance on B.'),L('Нажми на значок сети, и справа появится результат.','Tap a network icon. Read the result on the right.'));
  }else if(topic==='support'||topic==='finality'){
   let head=7,confirmed=false,present=true;
   const final=topic==='finality';
   const tx=piece('ticket',L('Транзакция','Transaction')),latest=piece('block',L('Последний блок','Head')),depth=piece('stack',final?L('Окончательный?','Final'):L('Глубина','Depth'));
   function draw(){tx(present?'#7':'—');latest('#'+head);depth(final?(confirmed?yes:no):present?head-6:'—',confirmed?'ok':'stack')}
   draw();
   button(L('+ Блок','+ Block'),()=>{if(head<99)head++;draw();say(present?head+' − 7 + 1 = '+(head-6)+L('. Блок 7 тоже считаем. Но сама по себе глубина ещё не значит, что блок окончательный.','. Include block 7 itself. Depth alone does not prove finality.'):L('В этой ветке нашей транзакции нет.','Transaction absent on this branch.'),!final&&head===9&&present)});
   if(final)button(L('Сделать блок 7 окончательным','Finalise block 7'),()=>{if(!present)return say(L('Сначала верни исходную ветку.','Return to the original branch first.'));confirmed=true;draw();say(L('Узлы признали блок окончательным. Попробуй его заменить: смени ветку.','The model has committed the block. Try replacing it.'))});
   button(L('Сменить ветку','Switch branch'),()=>{
    if(confirmed)return say(L('Замена отклонена: окончательный блок в этой модели менять нельзя.','Replacement rejected. The model protects committed blocks.'),true);
    present=!present;draw();say(present?L('Мы снова в исходной ветке.','Original chain restored.'):L('Номер тот же, но блок 7 другой. Нашей транзакции в этой ветке нет, поэтому нет и глубины.','Same height, different block 7. The transaction has no depth on this branch.'));
   });
   task(final?L('Сделай блок окончательным и попробуй его заменить.','Finalise the block and try replacing it.'):L('Добавляй блоки, пока глубина транзакции не станет 3. Потом посмотри другую ветку.','Get to depth 3. Then inspect a different branch.'),L('Транзакция уже лежит в блоке 7. Добавляй новые блоки и следи за результатом.','Block 7 contains the transaction. Add blocks and watch the result.'));
  }else if(topic==='contract'||topic==='logs'){
   const logs=topic==='logs';let n=0;
   const input=piece(logs?'letter':'code',logs?L('Транзакций','Commands'):L('Код','Code')),body=piece(logs?'page':'lens',logs?L('События','Events'):L('Цифры','Digits')),result=piece('ticket',logs?L('Число событий','Logs'):L('Байты','Bytes'));
   function draw(){
    input(logs?1:'0x'+'AB'.repeat(n));body(logs?'ABC'.slice(0,n)||'—':n*2);result(n);
    say(logs?L('Одна транзакция создала событий: ','Logs from one instruction: ')+n+L('. По числу событий нельзя судить, сколько было платежей.','. Log count does not tell you how many payments occurred.'):n?2*n+' ÷ 2 = '+n+L('. Каждая пара цифр — это один байт. Приставку 0x не считаем.','. Each pair is one byte. Ignore the 0x prefix.'):L('Ответ пустой, в нём только 0x. Значит, кода здесь нет.','Empty reply 0x. No code found at this point.'),n===3);
   }
   button(logs?L('+ Событие','+ Event'):L('+ Пара AB','+ Pair AB'),()=>{n=Math.min(n+1,3);draw();send(0,1,logs?'page':'code')});
   button(L('Убрать','Remove one'),()=>{n=Math.max(0,n-1);draw()});
   draw();task(logs?L('Сделай так, чтобы одна транзакция создала три события.','Generate three events for one instruction.'):L('Собери из пар цифр программу размером 3 байта.','Build 3 bytes of sample code from digit pairs.'),logs?L('Добавляй события в журнал одной транзакции и следи за квитанцией.','Add events to a single instruction and watch its receipt.'):L('Каждое нажатие добавит две шестнадцатеричные цифры.','Each press adds two hexadecimal digits.'));
  }else{
   // Two independent quantities. Results are derived locally and never affect live RPC data.
   const models={
    rpc:[L('Подбери число, которое в шестнадцатеричной записи выглядит как 0xF.','Produce the response 0xF.'),L('Число','Number'),1,31,8,'',0,0,0,'node','code','coin','HEX',L('Число','Number')],
    traffic:[L('Сделай так, чтобы транзакций стало на 3 меньше.','Make activity fall by 3 transactions.'),L('Было','Before'),1,15,8,L('Стало','Now'),0,15,9,'block','block','lens',null,L('Разница','Change')],
    dashboard:[L('Заполни блок ровно на 75%.','Fill a block to exactly 75%.'),L('Лимит газа','Limit'),4,20,12,L('Расход газа','Used'),0,20,3,'block','code','meter',null,L('Загрузка','Usage')],
    scale:[L('Раздели один токен на 1000 равных частей.','Split one whole into 1,000 parts.'),L('Знаков после запятой','Places'),0,6,2,'',0,0,0,'coin','split','code','×',L('Частей','Parts')],
    holder:[L('Сделай так, чтобы 5 целых токенов превратились в 500 минимальных единиц.','Turn 5 whole tokens into 500 base units.'),L('Целых токенов','Whole'),1,9,2,L('Знаков после запятой','Places'),0,4,1,'funds','split','node',null,L('Минимальных единиц','Units')],
    viewer:[L('Подбери число знаков, чтобы 125 минимальных единиц показывались как 1,25 токена.','Display 1.25 tokens from 125 parts.'),L('Минимальных единиц','Units'),100,150,125,L('Знаков после запятой','Places'),0,4,0,'node','code','funds',null,L('Баланс','Balance')],
    cost:[L('Подбери газ и его цену так, чтобы выполнение стоило 24 wei. Найди два разных способа.','Find two ways to reach an execution cost of 24 wei.'),L('Газ','Gas'),1,12,3,L('Цена газа, wei','Wei per gas'),1,12,4,'code','coin','ticket',null,L('Стоимость','Cost')]
   };
   const [title,a,min,max,initial,b,low,high,other,i,j,k,middle,out]=models[topic];
   let x=initial,y=other;const pairs=new Set();
   const left=piece(i,a),mid=piece(j,middle||b),right=piece(k,out);
   const meter=topic==='dashboard'?add(tools,'progress'):null;
   if(meter)meter.setAttribute('aria-label',out);
   function draw(){
    left(x);mid(y);
    switch(topic){
     case 'rpc':{
      const hex='0x'+x.toString(16).toUpperCase();mid(hex);right(x);
      say(hex+' = '+x+L('. После 9 идут A, B, C, D, E, F, а после F — 10. Это счёт по основанию 16.','. After 9 come A, B, C, D, E, F. After F comes 10 in base 16.'),x===15);break;
     }
     case 'traffic':right(y-x);say(y+' − '+x+' = '+(y-x)+L('. Если разность отрицательная, транзакций стало меньше.','. Negative means a decline.'),y-x===-3);break;
     case 'dashboard':
      meter.max=x;meter.value=Math.min(x,y);
      if(y>x){right('×','stop');say(L('Столько газа в блок не поместится. Увеличь лимит или уменьши расход.','This work exceeds capacity. Raise the limit or reduce usage.'));break}
      right(Number((y*100/x).toFixed(2))+'%');say(y+' ÷ '+x+' × 100 ≈ '+Number((y*100/x).toFixed(2))+'%. '+L('Свободного газа осталось ','Free gas units ')+(x-y)+'.',4*y===3*x);break;
     case 'scale':mid('10^'+x);right(10**x);say('10^'+x+' = '+10**x+L('. Каждый новый знак делит часть ещё на десять.','. Each new place splits a part into ten.'),x===3);break;
     case 'holder':right(x*10**y);say(x+' × '+10**y+' = '+x*10**y+L('. Чем больше знаков, тем мельче одна часть.','. More places mean smaller units.'),x===5&&y===2);break;
     case 'viewer':{
      const value=(x/10**y).toFixed(y).replace('.',ru?',':'.');right(value);say(x+' ÷ '+10**y+' = '+value+L('. Число знаков говорит, где поставить запятую.','. Precision sets the decimal point.'),x===125&&y===2);break;
     }
     case 'cost':{
      const fee=x*y;right(fee);if(fee===24)pairs.add(x);
      say(x+' × '+y+' = '+fee+' wei. '+L('Подходящих пар найдено: ','Matching pairs found ')+pairs.size+L('. Меняй и количество газа, и его цену.','. Vary both work and price.'),pairs.size>=2);break;
     }
    }
   }
   slide(a,min,max,x,v=>{x=v;draw()});if(b)slide(b,low,high,y,v=>{y=v;draw()});
   draw();goal.textContent=title;
  }
 }
 reset.onclick=start;
 start();
}
