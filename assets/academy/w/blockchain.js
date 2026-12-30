import {field} from '../blockchain/fields.js';
import {observe} from '../blockchain/public.js';
const add=(p,tag,t='')=>{const x=document.createElement(tag);x.textContent=t;p.append(x);return x};
const coins=v=>{const s=String(v).padStart(19,'0');return (s.slice(0,-18)+'.'+s.slice(-18)).replace(/\.?0+$/,'')+' VQT'};
function row(p,k,v){const d=add(p,'div');add(d,'small',k);add(d,'code',String(v))}
function raw(p,name,data){const d=add(p,'details');add(d,'summary',name);add(d,'pre',JSON.stringify(data,null,2))}
function display(p,n,r,L){
 const yes=L('Accepted','Принято'),no=L('Rejected','Отклонено');
 const show=(a,b,v)=>row(p,L(a,b),v);
 if(r.trace){
  show('Contract','Контракт',r.contract.address);
  const actions={'deposit':'Взнос','early withdrawal':'Попытка забрать до приёмки','delivery':'Сдача работы','accept':'Приёмка','withdraw':'Выплата','stamp':'Запись хеша','stamp by Anya':'Запись хеша от Ани','repeat stamp':'Повторная запись'};
  for(const t of r.trace)row(p,'#'+t.height+' · '+L(t.action,actions[t.action]),(t.ok?yes:no)+(n===10?'':' · '+coins(t.held)));
  if(n===10){show('Text','Текст',r.document);row(p,'SHA-256',r.sha256);show('After adding !','После добавления !',r.changed)}
  return;
 }
 if(n===1){
  show('Before','До перевода',coins(r.recipientBefore));
  show('Added','Прибавили',coins(BigInt(r.recipientAfter)-BigInt(r.recipientBefore)));
  show('After','После перевода',coins(r.recipientAfter));
  add(p,'p',L('Compare the amount added with the change in balance. VQT is a practice unit.', 'Сравни сумму перевода с тем, насколько вырос баланс. VQT — учебные монеты.'));
  return;
 }
 if(r.nodes)for(const node of r.nodes)row(p,node.name,node.off?L('Offline','Отключён'):'#'+node.height);
 if(n===2){show('Sender','Отправитель',r.from);show('Recipient','Получатель',r.to);show('Signature type','Тип подписи',r.scheme)}
 if(n===3)show('After submission','После отправки',r.pendingAtSubmission?L('Queued','В очереди'):'—');
 if(n===4){show('Previous block','Предыдущий блок',r.previous);show('Parent field','Поле parent',r.parent)}
 if(n===6){show('State root','Корень состояния',r.root);show('Verified balance','Проверенный баланс',coins(r.verifiedBalance))}
 if(n===7){show('Debited','Списано',coins(r.senderDebit));show('Fee','Комиссия',coins(r.fee))}
 if(n===8)row(p,'eth_getBalance · HEX',r.rpcBalance);
 if(n===11){row(p,'A',r.network);row(p,'B',r.otherChain);show('Anya on B','Аня в сети B',coins(r.otherBalance))}
 show('Received by Anya','Получено Аней',coins(BigInt(r.recipientAfter)-BigInt(r.recipientBefore)));
 show('New balance','Новый баланс',coins(r.recipientAfter));
 show('Transaction ID','ID транзакции',r.transaction);
 show('Execution','Исполнение',yes+' · #'+r.height);
 show('Block signers','Подписали блок',r.signers.map(i=>r.validators[i]).join(', '));
}
export function mount(slot,{n,L,question,correct,wrong,explain},api){
 import('../blockchain/workshop.js').then(m=>m.practice(slot,n)).catch(e=>console.warn('Practice',e));
 const el=add(slot,'div');el.className='bc-board';
 const amount=add(el,'select');amount.setAttribute('aria-label',L('Experiment parameter','Параметр опыта'));
 if(n===9||n===12)amount.remove();
 for(const x of [5,1,12]){const a=add(amount,'option',n===10?'Veraqis / delivery '+x:x+' VQT');a.value=x}
 const go=add(el,'button',L('Run experiment','Запустить опыт'));
 const status=add(el,'p',api.isSolved()?L('Already completed','Урок уже пройден'):'');status.setAttribute('role','status');
 const facts=add(el,'div'),quiz=add(el,'div');facts.className='bc-facts';quiz.className='bc-quiz';
 function ask(result){
  if(n===1){
   correct=coins(BigInt(result.recipientAfter)-BigInt(result.recipientBefore));
   wrong=coins(result.recipientAfter);
  }
  add(quiz,'h3',question);
  const note=add(quiz,'p');note.setAttribute('role','status');
  const list=[correct,wrong];if(Math.random()<.5)list.reverse();
  for(const answer of list){
   const button=add(quiz,'button',answer);
   button.onclick=()=>{
    if(answer!==correct){note.textContent=L('Try again. ','Попробуй ещё раз. ')+explain;return}
    api.solved();note.textContent=L('Correct. ','Верно. ')+explain;quiz.querySelectorAll('button').forEach(x=>x.disabled=true);
    const next=document.getElementById('bc-next');next.hidden=false;
    const onward=add(quiz,'a',n===12?L('Build your app →','Собрать приложение →'):next.textContent);
    onward.href=n===12?(L('/academy/blockchain-zero/','/academy/ru/blockchain-zero/')+'#studio'):next.href;onward.className='btn primary';
   };
  }
 }
 let worker,timer;
 function stop(){clearTimeout(timer);worker?.terminate();worker=null;go.disabled=amount.disabled=false}
 function fail(){stop();quiz.replaceChildren();status.textContent=L('No confirmed result. Please retry.','Результат не подтверждён. Запусти опыт ещё раз.')}
 go.onclick=()=>{
  if(worker)return;
  facts.replaceChildren();quiz.replaceChildren();go.disabled=amount.disabled=true;
  status.textContent=L('Starting four validators…','Запускаем четыре узла…');
  try{
   const w=worker=new Worker(new URL('../blockchain/worker.js',import.meta.url),{type:'module'});
   timer=setTimeout(fail,90000);
   w.onerror=()=>{if(w===worker)fail()};
   w.onmessage=({data})=>{
    if(worker!==w)return;
    if(data.pending){status.textContent=L('Queued · ','В очереди · ')+data.pending.slice(0,16)+'…';return}
    if(!data.result)return fail();
    stop();status.textContent=L('Local run complete','Опыт завершён, всё прошло на твоём устройстве');
    display(facts,n,data.result,L);raw(facts,L('Run log','Журнал опыта'),data.result);ask(data.result);
   };
   w.postMessage({n,amount:Number(amount.value)});
  }catch{fail()}
 };
 amount.onchange=()=>{facts.replaceChildren();quiz.replaceChildren();status.textContent=''};
 const load=document.getElementById('bc-read'),out=document.getElementById('bc-public');
 let ctrl;
 load.onclick=async()=>{
  if(load.disabled)return;
  load.disabled=true;out.textContent=L('Reading the public network…','Запрос в публичную сеть…');
  const c=ctrl=new AbortController(),t=setTimeout(()=>c.abort(),60000);
  try{
   const {o,log}=await observe(n,c.signal);
   if(c!==ctrl)return;
   out.replaceChildren();add(out,'b','Ethereum Sepolia · '+new Date().toISOString().slice(11,19)+' UTC');
   for(const [k,v] of Object.entries(o))row(out,field(k,L(false,true)),v??L('Contract creation','Создание контракта'));
   if(o.status) add(out,'p',o.status==='0x1'?L('Execution succeeded. Check who received what.','Транзакция выполнена успешно. Проверь получателя и сумму.'):L('Execution failed.','Транзакция закончилась ошибкой.'));
   raw(out,L('RPC methods','Методы RPC'),log);
  }catch{if(c===ctrl)out.textContent=L('No consistent RPC response. Retry or continue locally.','Не удалось получить от узла согласованный ответ. Повтори запрос или продолжай на своём устройстве.')}
  finally{clearTimeout(t);if(c===ctrl)load.disabled=false}
 };
 addEventListener('pagehide',()=>{if(worker)fail();if(load.disabled){ctrl?.abort();ctrl=null;load.disabled=false;out.textContent=''}});
 if(api.isSolved())document.getElementById('bc-next').hidden=false;
}
