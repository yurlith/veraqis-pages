// Run with Node 24 via node assets/academy/build/test.mjs
import assert from 'node:assert/strict';
import {readProject} from './client.js';
const word=n=>'0x'+BigInt(n).toString(16).padStart(64,'0');
const tx=word(42), owner='0x'+'01'.repeat(20);
const base={net:0,offset:0,kind:'blocks'};
let count=0,mode='';
globalThis.fetch=async(url,{body})=>{
 count++;
 const {method,id,params:[p]}=JSON.parse(body);
 const result={
  eth_chainId:()=>mode==='chain'?'0x1':'0xaa36a7',
  eth_getBlockByNumber:()=>{
   const n=p==='latest'?10:Number(p);
   return {hash:word(n),parentHash:word(mode==='fork'?0:n-1),number:'0x'+n.toString(16),transactions:[tx],gasUsed:'0x2',gasLimit:'0x3',timestamp:'0x'+n};
  },
  eth_getCode:()=>mode==='empty'?'0x':'0x0102',
  eth_call:()=>p.data==='0x313ce567'?word(6):word(9007199254740993123456n),
  eth_getTransactionByHash:()=>({hash:tx,blockHash:word(10),blockNumber:'0xa',value:'0x0'}),
  eth_getTransactionReceipt:()=>({transactionHash:tx,blockHash:word(10),blockNumber:'0xa',transactionIndex:mode==='index'?'0x1':'0x0',status:'0x0',gasUsed:'0x5208',effectiveGasPrice:'0x10000000000000',logs:[]})
 }[method]();
 return {ok:true,json:async()=>({id,jsonrpc:'2.0',result})};
};
const token={...base,kind:'token',owner},receipt={...base,kind:'receipt'};
await assert.rejects(readProject({...token,owner:'abc'}),/address/);
await assert.rejects(readProject({...receipt,link:'https://example.org/tx/'+tx}),/link/);
await assert.rejects(readProject({...base,offset:70}),/offset/);
assert.equal(count,0);
assert.equal((await readProject(base)).out.usagePercent,'66.66');
assert.equal((await readProject(token)).out.balance,'9007199254740993.123456');
const {out}=await readProject(receipt);
assert.equal(out.status,0);
assert.equal(out.executionFeeWei,String(21000n*2n**52n));
for(const [scenario,config,error] of [['chain',base,/chain/],['fork',base,/changed/],['empty',token,/code/],['index',receipt,/changed/]]){
 mode=scenario;
 await assert.rejects(readProject(config),error);
}
console.log('Project client checks passed');
