// Store-only ZIP. The browser downloads source files from this origin only on request.
function archive(entries){
 const encoder=new TextEncoder(),local=[],central=[];
 const header=(...fields)=>{
  const a=[];
  for(const [n,len] of fields)for(let k=0;k<len;k++)a.push((n>>>(8*k))&255);
  return Uint8Array.from(a)
 };
 const table=Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i>>>1)^((i&1)?0xedb88320:0);return i});
 let offset=0,total=0;
 for(const [path,source] of entries){
  const name=encoder.encode(path),data=typeof source==='string'?encoder.encode(source):source;
  let crc=-1;for(const b of data)crc=table[(crc^b)&255]^(crc>>>8);
  const fields=[[20,2],[2048,2],[0,2],[0,2],[33,2],[~crc,4],[data.length,4],[data.length,4],[name.length,2],[0,2]];
  const a=header([0x04034b50,4],...fields),b=header([0x02014b50,4],[20,2],...fields,[0,2],[0,2],[0,2],[0,4],[offset,4]);
  local.push(a,name,data);central.push(b,name);
  offset+=a.length+name.length+data.length;total+=b.length+name.length
 }
 const n=entries.length;
 return new Blob([...local,...central,header([0x06054b50,4],[0,4],[n,2],[n,2],[total,4],[offset,4],[0,2])],{type:'application/zip'})
}

export async function kit(p,ru){
 const files=['contracts/templates.json','chain/vendor/LICENSES.txt','chain/vendor/crypto.js','chain/vendor/evm.js',
  'chain/app/live.js','chain/app/scenes.js','academy/blockchain/projects.js','academy/blockchain/engine.js','academy/blockchain/worker.js',
  ...'block bytes consensus crypto eth execute light merkle net rpc state tx'.split(' ').map(n=>'chain/core/'+n+'.js')];
 const entries=await Promise.all(files.map(async path=>{
  const r=await fetch('/assets/'+path,{redirect:'error',cache:'no-cache'});
  if(!r.ok||r.headers.get('content-type')?.includes('text/html'))throw Error(path);
  return ['assets/'+path,new Uint8Array(await r.arrayBuffer())]
 }));
 entries.push(['project.json',JSON.stringify(p,null,2)],['index.html','<!doctype html><html lang="'+(ru?'ru':'en')+'"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>VERAQIS</title><style>body{font:18px/1.55 system-ui;max-width:670px;background:#f5f3ff;color:#221747;margin:5vh auto;padding:14px;overflow-wrap:anywhere}label,strong{display:block;margin:14px 0}button,select{font:inherit;border:1px solid #cabcee;border-radius:12px;background:white;padding:10px;max-width:100%;margin:4px}button:first-of-type{background:#5731c3;color:#fff}</style><main></main><aside></aside><script type=module src="./main.js"></script></html>'],
 ['main.js',`import {application} from './assets/academy/blockchain/projects.js';
const project=await (await fetch('./project.json')).json();
const ru=document.documentElement.lang==='ru', T=(r,e)=>ru?r:e;
const panel=document.querySelector('aside');
application(document.querySelector('main'),project,ru,({log})=>{
 panel.replaceChildren();
 if(!log.length)return;
 const go=document.createElement('button'),note=document.createElement('p');
 panel.append(go,note);
 go.textContent=T('Записать хеш в новую локальную сеть','Stamp the digest on a fresh local chain');
 go.onclick=()=>{
  const worker=new Worker('./assets/academy/blockchain/worker.js',{type:'module'});
  go.disabled=true;note.textContent=T('Узлы договариваются…','Confirming…');
  const timer=setTimeout(()=>finish(null),60000);
  function finish(r){
   clearTimeout(timer);worker.terminate();go.disabled=false;
   note.textContent=r? 'SHA-256 '+r.sha256+' · '+T('Блок','Block')+' '+r.trace[0].height+' · TX '+r.trace[0].transaction:T('Нет подтверждения','Not confirmed')
  }
  worker.onmessage=e=>{if(!e.data.pending)finish(e.data.result)};
  worker.onerror=()=>finish(null);
  const {id:type,object,roles,actions,states,steps}=project;
  worker.postMessage({n:10,amount:1,documentText:JSON.stringify({version:1,type,object,roles,actions,states,steps,log})});
 }
});`],
 ['README.txt',`VERAQIS • Local blockchain project

Распакуй ZIP. Открой терминал в этой папке и запусти команду ниже, для неё нужен Python 3. Потом открой адрес в браузере.
Extract the ZIP. Run this command with Python 3 inside the folder and open the address.

python3 -m http.server 8080 --bind 127.0.0.1
http://127.0.0.1:8080/

project.json — роли, состояния и переходы. В каждой строке steps четыре номера, счёт с нуля: исходное состояние, роль, действие, новое состояние.
project.json defines roles, states and transitions. Each steps row has zero-based indices for source state, role, action and new state.
main.js — интерфейс и обращение к сети / interface and local chain call.
assets/academy/blockchain/projects.js — функция transition / transition rule.

Выполни действие и запиши хеш в сеть. Контракт работает в новой временной сети на этом устройстве. Роли ты выбираешь сам. Здесь нет настоящих денег и проверки личности, а данные не сохраняются и никуда не отправляются.
Run an action and stamp the log digest. Each run creates a temporary local chain. Roles are simulated. No authentication, money, persistent storage or public submission.
Third-party notices: assets/chain/vendor/LICENSES.txt`]);
 return archive(entries)
}
