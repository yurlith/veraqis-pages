import {hash,restore,limit} from './core.js';
const el=id=>document.getElementById(id);
const form=el('repair'), save=el('save'), status=el('status');
let revision=0, record=0;
function clear(){
  revision++;
  if(save.hasAttribute('href')) URL.revokeObjectURL(save.href);
  save.removeAttribute('href');
  save.hidden=true;
  status.textContent='';
  form.querySelector('button').disabled=false;
}
function selected(id){
  const f=el(id).files[0];
  if(!f || !/\.(docx|xlsx|pptx)$/i.test(f.name) || !f.size || f.size>limit)
    throw Error('Select a DOCX, XLSX or PPTX file up to 32 MiB.');
  return f;
}
form.oninput=clear;
form.onreset=()=>{clear();record++;el('clean').value='';el('digest').textContent='';};
window.addEventListener('pagehide',()=>form.reset());
el('clean').onchange=async()=>{
  const ticket=++record;
  el('digest').textContent='';
  try {
    const h=await hash(await selected('clean').arrayBuffer());
    if(ticket===record) el('digest').textContent=h;
  }catch(e){if(ticket===record) el('digest').textContent=e.message;}
};
form.onsubmit=async e=>{
  e.preventDefault();
  clear();
  const ticket=revision;
  form.querySelector('button').disabled=true;
  try {
    const x=selected('current'),y=selected('previous');
    const fmt=x.name.slice(-4).toLowerCase(),pin=el('expected').value.trim().toLowerCase();
    if(fmt!==y.name.slice(-4).toLowerCase()) throw Error('Choose the same Office format for both files.');
    if(!/^[a-f0-9]{64}$/.test(pin))throw Error('Check the original SHA-256. It must contain exactly 64 hexadecimal characters.');
    status.textContent='Checking locally…';
    const data=new Uint8Array(await x.arrayBuffer());
    if(await hash(data)===pin)throw Error('The selected document already matches your reference. No repair needed.');
    const result=await restore(data,new Uint8Array(await y.arrayBuffer()),pin,fmt);
    if(ticket!==revision)return;
    if(!result)throw Error('No exact match. No file was saved. Check the reference or try a different earlier copy.');
    save.href=URL.createObjectURL(new Blob([result],{type:'application/octet-stream'}));
    save.download='verified-copy.'+fmt;
    save.hidden=false;
    status.textContent='Whole-file SHA-256 matched. Your verified copy is ready.';
  }catch(err){
    if(ticket===revision)status.textContent=err instanceof TypeError?'This browser cannot complete the check. Try a current browser.':err.message;
  }finally{if(ticket===revision)form.querySelector('button').disabled=false;}
};
