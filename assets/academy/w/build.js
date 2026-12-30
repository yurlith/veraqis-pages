import {field} from '../blockchain/fields.js';
import {levels} from '../build/levels.js';
import {chains,readProject} from '../build/client.js';

// The exported page runs exactly the same client and view, without an Academy dependency.
export function project(root,config,training){
 const {kind,ru}=config,L=(e,r)=>ru?r:e;
 const add=(to,tag,text='',cls='')=>{const x=document.createElement(tag);x.textContent=text;x.className=cls;to.append(x);return x};
 const title=add(root,'h2',config.name,'lab-title');
 const settings=add(root,'details');
 settings.open=!training;
 add(settings,'summary',L('Change network and settings','Изменить сеть и настройки'));
 const fields=add(settings,'div','','lab-grid');
 const controls={};
 function input(key,caption,wide=false){
  const box=add(fields,'label',caption,wide?'wide':'');
  const x=controls[key]=add(box,key==='net'?'select':'input');
  x.name=key;x.autocomplete='off';x.spellcheck=false;
  if(key==='net')chains.forEach(([s,id],i)=>{add(x,'option',s+' · '+id).value=i});
  x.value=config[key]??'';
  return x;
 }
 input('name',L('Project name','Имя проекта')).maxLength=52;
 input('net',L('Network','Сеть'));
 const off=input('offset',L('Blocks back · 0–64','Блоков назад · 0–64'),true);
 off.type='number';off.min=0;off.max=64;
 if(kind==='token'){
  input('token',L('ERC-20 contract · blank for USDC','Контракт ERC-20 · если пусто, возьмём USDC'),true).placeholder='0x…';
  input('owner',L('Public account to inspect','Публичный адрес для проверки'),true);
 }
 if(kind==='receipt'){
  input('link',L('Explorer transaction URL · blank for a sample','Ссылка на транзакцию · если пусто, возьмём пример'),true);
 }
 const rule=add(fields,'label',L('Watch this field','За каким полем следить'));
 const key=controls.metric=add(rule,'select');key.name='metric';
 const metrics={blocks:['transactions','gasUsed','seconds'],token:['rawBalance','rawSupply','codeBytes'],receipt:['depth','executionFeeWei','logCount']}[kind];
 for(const m of metrics)add(key,'option',field(m,ru)).value=m;
 key.value=metrics.includes(config.metric)?config.metric:metrics[0];
 const limit=input('limit',L('Flag at or above · integer','Отметить, если ≥ · целое число'));
 limit.inputMode='numeric';limit.maxLength=78;
 const hint=add(settings,'div','','lab-label');
 const networkLabel=add(root,'p');
 const note=L('Read only. PublicNode sees your IP and queried addresses or transaction IDs. Use only public data. Never enter keys or seed phrases.','Страница только читает данные. Сервис PublicNode увидит твой IP и те адреса или ID транзакций, которые ты запросишь. Вводи только публичные данные. Приватные ключи и секретные фразы не вводи никогда.');
 add(root,'p',note,'lab-label');
 const run=add(root,'button',L('Read network','Запросить данные'),'run');
 const status=add(root,'p');status.setAttribute('role','status');
 const results=add(root,'div');
 let controller=null;
 function clear(){
  controller?.abort();controller=null;run.disabled=false;status.textContent='';results.replaceChildren();training?.reset();
  title.textContent=controls.name.value.trim()||config.name;
  const net=chains[controls.net.value];
  networkLabel.textContent=L('Selected network · ','Выбранная сеть · ')+net[0];
  hint.textContent=kind==='token'&&!controls.token.value.trim()?'USDC · 0x'+net[4]:kind==='receipt'?'https://'+net[3]+'/tx/0x…':'';
  off.disabled=!!controls.link?.value.trim();
 }
 fields.oninput=clear;fields.onchange=clear;clear();
 window.addEventListener('pagehide',()=>{if(controller)clear()});
 run.onclick=async()=>{
  clear();run.disabled=true;
  const c=controller=new AbortController(),timer=setTimeout(()=>c.abort(),75000);
  const opts={kind,ru,name:title.textContent,net:+controls.net.value,offset:off.disabled?0:off.valueAsNumber};
  for(const k of ['link','owner','token','metric','limit'])if(controls[k])opts[k]=controls[k].value.trim();
  status.textContent=L('Waiting for the node…','Ожидаем ответ узла…');
  try{
   if(!/^[0-9]{1,78}$/.test(opts.limit))throw Error('limit');
   const {out,calls,href}=await readProject(opts,c.signal);if(controller!==c)return;
   status.textContent=L('Snapshot · ','Снимок · ')+out.network+' · '+new Date().toISOString().slice(0,19).replace('T',' ')+' UTC';
   const flag=BigInt(out[opts.metric])>=BigInt(opts.limit);
   if(training){
    const focus=add(results,'div','','focus-value');
    add(focus,'small',field(training.focus,ru));
    add(focus,'b',String(out[training.focus]));
    if(training.focus==='status')add(focus,'span',out.status?L('Execution succeeded','Исполнение успешно'):L('Execution failed','Ошибка исполнения'));
   }
   const report=add(results,'details');report.open=!training;
   add(report,'summary',L('Inspect all network data here','Все данные сети на этой странице'));
   add(report,'h3',(flag?L('Threshold reached','Порог достигнут'):L('Below threshold','Ниже порога'))+' · '+field(opts.metric,ru)+' = '+out[opts.metric]);
   const grid=add(report,'div','','lab-out');
   for(const k of ['block',...Object.keys(out).filter(k=>k!=='block')]){
    const value=String(out[k]),cell=add(grid,'div','',value.length>17?'long':'');
    add(cell,'small',field(k,ru));add(cell,'b',value);
   }
   const raw=add(report,'details');add(raw,'summary',L('JSON-RPC requests','Запросы JSON-RPC'));add(raw,'pre',JSON.stringify(calls,null,2));
   add(report,'button',L('Save JSON','Сохранить JSON')).onclick=()=>save('snapshot.json',JSON.stringify({out,calls,href,rule:{metric:opts.metric,limit:opts.limit,flag}},null,2),'application/json');
   training?.complete(opts,out);
  }catch(e){
   if(controller!==c)return;
   const errors={
    limit:L('Use a non-negative integer threshold.','Укажи целый неотрицательный порог.'),
    link:L('Use a full /tx/ URL from the selected explorer.','Нужна полная ссылка с /tx/ из обозревателя выбранной сети.'),
    address:L('Enter a public 0x address with 40 hex digits.','Нужен публичный адрес: 0x и 40 шестнадцатеричных цифр.'),
    offset:L('Use a whole number from 0 to 64.','Нужно целое число от 0 до 64.'),
    code:L('No bytecode at that address. Check the network.','По этому адресу нет кода контракта. Проверь, та ли сеть выбрана.'),
    interface:L('This contract did not return a supported ERC-20 value.','Контракт ответил не так, как отвечает токен ERC-20.'),
    chain:L('Unexpected chain ID. No results.','Узел ответил из другой сети, поэтому результат скрыт.'),
    changed:L('Block data changed or disagreed. Read again.','Данные блоков расходятся. Повтори запрос.'),
    missing:L('No matching transaction or block yet. Try another block.','Транзакция или блок не найдены. Попробуй другой блок.')
   };
   status.textContent=errors[e.message]||L('RPC unavailable or incompatible. Retry or change network.','Узел недоступен или не поддерживает запрос. Повтори или смени сеть.');
  }finally{clearTimeout(timer);if(controller===c){controller=null;run.disabled=false}}
 };
}
function save(name,content,type){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function source(config,style){
 const data=JSON.stringify(config,null,2).replaceAll('<','\\u003c');
 const hosts=chains.map(x=>'https://'+x[2]+'-rpc.publicnode.com').join(' ');
 return '<!doctype html><html lang="'+(config.ru?'ru':'en')+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; connect-src '+hosts+'; base-uri \'none\'; form-action \'none\'"><title>VERAQIS · Web3</title><style>body{background:#f5f6fc;font:16px/1.5 system-ui;margin:0}*{box-sizing:border-box}'+style+'</style><main class="bc"><section id="app"></section></main><script>\nconst chains='+JSON.stringify(chains)+';\nconst config='+data+';\n'+field.toString()+'\n'+readProject.toString()+'\n'+save.toString()+'\n'+project.toString()+'\ndocument.title=config.name;project(document.getElementById("app"),config);\n</script></html>';
}
export function mount(slot,{kind,n,name,lang,L,question,tip},api){
 const practice=levels(slot,kind,n,L,api);
 const root=document.createElement('div'),extra=document.createElement('div');slot.append(root,extra);
 const next=document.getElementById('dev-next');
 next.hidden=!api.isSolved();
 const config={kind,ru:lang==='ru',name,net:0,offset:2,limit:kind==='blocks'?'100':'1',owner:'0x000000000000000000000000000000000000dEaD'};
 try{const old=JSON.parse(sessionStorage.getItem('vq-build-'+kind));if(old&&typeof old.name==='string'&&Number.isInteger(old.net)&&chains[old.net])Object.assign(config,{name:old.name.slice(0,52),net:old.net,metric:old.metric,limit:old.limit??config.limit})}catch{}
 const add=(to,tag,text='')=>{const x=document.createElement(tag);x.textContent=text;to.append(x);return x};
 const focus={blocks:['chainId','previousHeight','change','usagePercent'],token:['codeBytes','decimals','rawBalance','balance'],receipt:['status','logCount','executionFeeWei','depth']}[kind][n-1];
 project(root,config,{focus,reset(){extra.replaceChildren()},complete(opts,o){
  const expected=o[focus];
  const task=add(extra,'div');task.className='challenge';
  const label=add(task,'label','01 · '+question),input=add(label,'input');input.className='answer';input.autocomplete='off';input.inputMode='text';
  const check=add(task,'button',L('Check answer','Проверить ответ')),feedback=add(task,'p');feedback.setAttribute('role','status');
  check.onclick=()=>{
   const value=input.value.trim().replace(',','.');
   if(value!==String(expected)){feedback.textContent=tip;return}
   api.solved();practice.refresh();advanced.hidden=false;feedback.textContent=L('Correct. Now change one parameter and compare.','Верно. Теперь измени один параметр и сравни.');check.disabled=true;input.disabled=true;next.hidden=false;
  };
  input.onkeydown=e=>{if(e.key==='Enter')check.click()};
  const advanced=add(extra,"div");advanced.hidden=!api.isSolved();
  practice.start(advanced,o);
  const style=Array.from(document.styleSheets).filter(s=>/blockchain\/course\.css|build\/workbench\.css/.test(s.href)).map(s=>Array.from(s.cssRules,r=>r.cssText).join('\n')).join('\n');
  const html=source(opts,style);
  const exportBtn=add(extra,'button',L('Download my app · HTML','Скачать своё приложение · HTML'));exportBtn.className='export';
  exportBtn.onclick=()=>save('veraqis-'+kind+'.html',html,'text/html;charset=utf-8');
  const code=add(extra,'details');add(code,'summary',L('View editable source','Показать исходники'));add(code,'pre',html);
  add(extra,'small',L('Your settings are embedded in the file. Inspect them before sharing. Open it in a browser and click Read network. Internet required.','Твои настройки сохраняются внутри файла, поэтому проверь их, прежде чем кому-то его отправить. Для запуска открой файл в браузере и нажми «Запросить данные». Нужен интернет.'));
 }});
}
