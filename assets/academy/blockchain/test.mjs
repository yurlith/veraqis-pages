// Run from the site root with Node 24. No network, wallet or external packages.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {experiment} from './engine.js';
import {observe} from './public.js';
const {templates}=JSON.parse(readFileSync('assets/contracts/templates.json'));
const ids=new Set();
for(const amount of [1,5,12]){
 for(let n=1;n<=12;n++){
  const queue=[];
  const r=await experiment(n,amount,templates,id=>queue.push(id));
  assert(!ids.has(r.network));ids.add(r.network);
  assert.equal(r.validators.length,4);
  if(r.trace){
   assert.deepEqual(queue,[r.contract,...r.trace].map(t=>t.transaction));
   assert.deepEqual(r.trace.map(t=>t.ok),n===9?[true,false]:n===10?[true,true,false]:[true,false,true,true,true]);
   if(n===10)assert.notEqual(r.sha256,r.changed);
   if(n===12)assert.equal(r.trace.at(-1).held,'0');
  }else{
   assert.deepEqual(queue,[r.transaction]);assert(r.ok);
   assert.equal(BigInt(r.recipientAfter)-BigInt(r.recipientBefore),BigInt(amount)*10n**18n);
   if(n===4)assert.equal(r.parent,r.previous);
   if(n===5){assert(r.nodes[3].off);assert(!r.signers.includes(3))}
   if(n===6)assert.equal(r.verifiedBalance,r.recipientAfter);
   if(n===8)assert.equal(BigInt(r.rpcBalance),BigInt(r.recipientAfter));
   if(n===11)assert.notEqual(r.network,r.otherChain);
  }
 }
}
const original=globalThis.fetch;
try{
 globalThis.fetch=async()=>({ok:true,json:async()=>({id:1,result:'0x1'})});
 await assert.rejects(()=>observe(1),/Unexpected RPC data/);
 globalThis.fetch=async()=>({ok:false});
 await assert.rejects(()=>observe(3),/Unexpected RPC data/);
}finally{globalThis.fetch=original}
console.log('PASS 36 local runs, wrong-network and HTTP failure checks');
