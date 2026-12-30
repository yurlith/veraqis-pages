import artifact from './flow-build.js';
const nets=['Ethereum Sepolia','Base Sepolia'],chains=[11155111,84532];
const word=n=>n.toString(16).padStart(64,'0');
const address=a=>/^0x[0-9a-fA-F]{40}$/.test(a)&&!/^0x0+$/.test(a);
const bytes=steps=>steps.flat().map(x=>x.toString(16).padStart(2,'0')).join('');
export function encode(actors,steps){
 if(actors.length<2||actors.length>6||!actors.every(address)||new Set(actors.map(a=>a.toLowerCase())).size!==actors.length||
 steps.length<2||steps.length>6||steps.some(row=>row.length!==4||row[1]>=actors.length||row.some(x=>!Number.isInteger(x)||x<0||x>255)))throw Error('invalid');
 const table=bytes(steps);
 return artifact.create+word(64)+word(96+32*actors.length)+word(actors.length)+actors.map(a=>a.slice(2).toLowerCase().padStart(64,'0')).join('')+word(table.length/2)+table.padEnd(64,'0')
}
export function mount(host,p,{el,btn,pick,status,details,T}){
 const d=details(host,T('5. Опубликовать правила · тестовая сеть','5. Deploy rules · testnet'));
 d.classList.add('launch');
 el(d,'p',T('Этот опыт необязательный. Контракт ведёт один объект, начиная с этапа 0. Он не переводит деньги, не выпускает токены и не хранит историю из тренажёра. Но адреса и числа, которые ты отправишь, навсегда останутся видны всем.','Optional lab. The contract tracks one object starting at stage 0. It transfers no money, issues no tokens and excludes the practice history. Addresses and numbers become permanently public.'));
 el(d,'p',T('Открой страницу в браузере, где установлен тестовый кошелёк. Выбери в кошельке ту же сеть. Для комиссии нужны тестовые ETH. Каждой роли дай свой публичный адрес. Никогда не вводи секретные слова или ключи.','Use a browser with a test wallet and test ETH for fees. Select the same network in your wallet. Assign distinct public addresses to roles. Never enter recovery words or private keys.'));
 const net=pick(d,T('Тестовая сеть','Test network'),nets.map((n,i)=>n+' · '+chains[i]));
 const inputs=p.roles.map((role,i)=>{const a=el(el(d,'label',i+' · '+role),'input');a.placeholder='0x…';a.spellcheck=false;a.autocomplete='off';return a});
 const source=details(d,T('Что именно будет опубликовано?','What will be published?'));
 for(const [f,r,a,to] of p.steps)el(source,'p',[f,r,a,to].join(' ')+' · '+p.states[f]+' → '+p.roles[r]+' · '+p.actions[a]+' → '+p.states[to]);
 el(source,'pre',artifact.source);
 const message=status(d),preview=el(d,'div');
 const recovery=el(d,'div'),out=status(recovery),practice=el(recovery,'div');
 let revision=0,busy=false;
 const reset=()=>{revision++;message.textContent='';preview.replaceChildren();practice.replaceChildren();out.textContent=''};
 for(const x of [net,...inputs])x.oninput=reset;
 const fail=t=>{throw new Error(t)};
 const requireWallet=()=>window.ethereum?.request?window.ethereum:fail(T('Кошелёк не найден. Продолжай в локальной сети на этой странице.','No wallet detected. Continue with the local lab.'));
 const run=fn=>async()=>{
  if(busy)return;
  busy=true;const start=revision,wallet=window.ethereum;
  const id=chains[+net.value],chainId='0x'+id.toString(16);
  const active=()=>{if(!d.isConnected||revision!==start||window.ethereum!==wallet||!id)fail(T('Проверь параметры заново.','Check settings again.'))};
  async function rpc(method,...params){
   active();requireWallet();let result;
   try{result=await wallet.request({method,params})}catch(e){fail(e.code===4001?T('Запрос отклонён.','Request declined.'):T('Кошелёк не выполнил запрос. Проверь сеть, доступ и тестовый баланс.','Request failed. Check network, permissions and test balance.'))}
   active();return result
  }
  async function guard(){if(BigInt(await rpc('eth_chainId'))!==BigInt(id))fail(T('Переключи кошелёк на ','Switch your wallet to ')+nets[+net.value])}
  const actors=inputs.map(x=>x.value.trim().toLowerCase());
  try{
   let data;
   try{data=encode(actors,p.steps)}catch{fail(T('Каждой роли нужен свой адрес: 0x и 40 шестнадцатеричных цифр, не одни нули.','Use a distinct nonzero address per role, 0x followed by 40 hex digits.'))}
   message.textContent=T('Проверка…','Checking…');
   await guard();await fn({rpc,guard,chainId,data,actors,wallet,active});if(start===revision)message.textContent=''
  }catch(e){if(start===revision)message.textContent=e.message}
  finally{busy=false}
 };
 const estimate=btn(d,T('Подключить и оценить газ','Connect and estimate gas'),run(async({rpc,guard,chainId,data,wallet})=>{
  preview.replaceChildren();
  const [from]=await rpc('eth_requestAccounts');
  if(!address(from))fail(T('Нет аккаунта','No account'));
  await guard();
  const tx={from,data,value:'0x0'};
  const gas=BigInt(await rpc('eth_estimateGas',tx)),price=BigInt(await rpc('eth_gasPrice'));
  await guard();
  el(preview,'p',nets[+net.value]+' · '+from+' · 0 ETH');
  el(preview,'p',gas+' gas × '+price+' wei ≈ '+(gas*price)+' wei. '+T('Это оценка только за выполнение. Сеть может взять и другие сборы, поэтому проверь итог в кошельке.','Execution estimate only. Additional fees may apply. Check the total in your wallet.'));
  btn(preview,T('Создать контракт · подтвердить в кошельке','Create contract · confirm in wallet'),run(async ctx=>{
   preview.replaceChildren();
   if(wallet!==ctx.wallet||chainId!==ctx.chainId||data!==ctx.data||(await ctx.rpc('eth_accounts'))[0]?.toLowerCase()!==from.toLowerCase())fail(T('Оцени газ ещё раз.','Estimate again.'));
   await ctx.guard();ctx.active();
   let h;
   try{h=await wallet.request({method:'eth_sendTransaction',params:[{...tx,gas:'0x'+(gas*115n/100n).toString(16),chainId}]})}
   catch(e){fail(e.code===4001?T('Отменено.','Cancelled.'):T('Прежде чем повторять, проверь историю в кошельке.','Check wallet history before retrying.'))}
   hash.value=h;out.textContent=T('Сохрани хеш транзакции. Когда она попадёт в блок, проверь квитанцию. ','Save the hash. Check the receipt after inclusion. ')+h;
  }),'bp-primary')
 }));
 preview.before(estimate);recovery.before(preview);
 el(recovery,'h3',T('Проверка публикации','Verify deployment'));
 const hash=el(el(recovery,'label',T('Хеш транзакции, которая создала контракт','Deployment transaction hash')),'input');hash.placeholder='0x…';hash.oninput=reset;
 recovery.append(out,practice);
 const verify=btn(recovery,T('Проверить квитанцию и код · обновить этап','Check receipt and code · refresh stage'),run(async({rpc,guard,data,actors})=>{
  practice.replaceChildren();out.textContent='';
  const h=hash.value.trim();
  if(!/^0x[0-9a-f]{64}$/i.test(h))fail(T('Вставь хеш транзакции из кошелька.','Enter the hash from your wallet.'));
  const receipt=await rpc('eth_getTransactionReceipt',h);
  if(!receipt)fail(T('Квитанции пока нет. Проверь сеть и повтори позже.','No receipt yet. Check the network and retry later.'));
  const to=receipt.contractAddress;
  if(BigInt(receipt.status)!==1n||!address(to))fail(T('Эта транзакция не создала контракт.','No successful deployment.'));
  const tx=await rpc('eth_getTransactionByHash',h);
  if(!tx||tx.to!=null||tx.input.toLowerCase()!==data||(await rpc('eth_getCode',to,'latest')).toLowerCase()!==artifact.runtime)fail(T('Код, адреса или правила не такие, как у тебя.','Code, addresses or rules differ.'));
  const stage=Number(BigInt(await rpc('eth_call',{to,data:'0x'+artifact.ids['stage()']},'latest')));
  await guard();
  out.textContent='✓ '+to+' · '+T('Код и параметры совпали. Этап ','Code and inputs match. Stage ')+stage+' · '+p.states[stage];
  const role=pick(practice,T('От чьего имени','Act as'),p.roles),action=pick(practice,T('Действие','Action'),p.actions);
  const result=status(practice),confirmation=el(practice,'div');
  const invalidate=()=>{revision++;result.textContent='';confirmation.replaceChildren()};
  role.oninput=action.oninput=invalidate;
  btn(practice,T('Пробный вызов без записи','Simulate without writing'),run(async ctx=>{
   result.textContent='';confirmation.replaceChildren();
   const from=actors[+role.value],call='0x'+artifact.ids['advance(uint8)']+word(+action.value);
   const tx={from,to,data:call,value:'0x0'};
   try{
    await ctx.rpc('eth_call',tx,'latest');await ctx.guard();
   }catch{result.textContent=T('Вызов не прошёл. Проверь этап, роль и соединение.','Call failed. Check the stage, role and connection.');return}
   result.textContent=T('Действие разрешено. Это была проба, поэтому состояние не изменилось.','Allowed. State unchanged.');
   btn(confirmation,T('Оценить газ для записи от своей роли','Estimate a write from my role'),run(async write=>{
    const matches=account=>{if(account?.toLowerCase()!==from)fail(T('В кошельке выбери адрес этой роли.','Select the address for this role in your wallet.'))};
    matches((await write.rpc('eth_requestAccounts'))[0]);await write.guard();
    const gas=BigInt(await write.rpc('eth_estimateGas',tx)),price=BigInt(await write.rpc('eth_gasPrice'));
    await write.guard();
    confirmation.replaceChildren();
    el(confirmation,'p',nets[+net.value]+' · '+p.roles[+role.value]+' · '+p.actions[+action.value]+' · '+from+' → '+to+' · 0 ETH · '+gas+' gas ≈ '+(price*gas)+' wei');
    btn(confirmation,T('Записать действие · подтвердить в кошельке','Submit action · confirm in wallet'),run(async send=>{
     confirmation.replaceChildren();
     if(send.wallet!==write.wallet||send.chainId!==write.chainId||send.data!==data)fail(T('Повтори проверку.','Verify again.'));
     matches((await send.rpc('eth_accounts'))[0]);
     await send.rpc('eth_call',tx,'latest');await send.guard();
     const h=await send.rpc('eth_sendTransaction',{...tx,gas:'0x'+(gas*115n/100n).toString(16),chainId:send.chainId});
     result.textContent=T('Отправлено. Проверь статус в кошельке и снова запроси этап. ','Submitted. Check wallet status and refresh the stage. ')+h;
    }),'bp-primary')
   }))
  }))
 }));
 out.before(verify)
}
