// Read-only, fixed public RPCs. Only data returned by the network is used in follow-up queries.
const endpoint='https://ethereum-sepolia-rpc.publicnode.com';
const base='https://base-sepolia-rpc.publicnode.com';
const check=x=>{if(!x)throw Error('Unexpected RPC data')};
const word=x=>typeof x==='string'&&/^0x[0-9a-f]{64}$/i.test(x);
const quantity=x=>{check(typeof x==='string'&&/^0x[0-9a-f]{1,64}$/i.test(x));return BigInt(x)};
export async function observe(n,signal){
 const log=[];
 async function rpc(method,params=[],url=endpoint){
  const id=log.length+1;
  log.push({network:url===base?'Base Sepolia':'Ethereum Sepolia',method,params});
  const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id,method,params}),signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});
  check(res.ok);
  const data=await res.json();check(data.id===id&&!data.error&&data.result!=null);
  return data.result;
 }
 const id=quantity(await rpc('eth_chainId'));check(id===11155111n);
 async function block(tag){
  const b=await rpc('eth_getBlockByNumber',[tag,false]);
  check(word(b.hash)&&word(b.parentHash)&&Array.isArray(b.transactions));quantity(b.number);return b;
 }
 let b=await block('latest');
 if([2,3,7,8,9,12].includes(n)){
  for(let i=0;i<3&&!b.transactions.length;i++)b=await block('0x'+(quantity(b.number)-1n).toString(16));
  check(word(b.transactions[0]));
 }
 const o={chainId:String(id),block:String(quantity(b.number)),hash:b.hash,transactions:b.transactions.length};
 if(n===4){const parent=await rpc('eth_getBlockByHash',[b.parentHash,false]);check(parent.hash===b.parentHash&&quantity(parent.number)+1n===quantity(b.number));o.parentHash=parent.hash;o.parentHeight=String(quantity(parent.number))}
 if(n===5){o.feeRecipient=b.miner;o.gasUsed=String(quantity(b.gasUsed))}
 if(n===6){const f=await block('finalized');o.finalized=String(quantity(f.number));o.finalizedHash=f.hash}
 if(n===10){check(word(b.stateRoot)&&word(b.receiptsRoot));o.stateRoot=b.stateRoot;o.receiptsRoot=b.receiptsRoot}
 if(n===11){const other=quantity(await rpc('eth_chainId',[],base));check(other===84532n);o.baseSepoliaId=String(other);o.baseHeight=String(quantity(await rpc('eth_blockNumber',[],base)))}
 if([2,3,7,8,9,12].includes(n)){
  const tx=await rpc('eth_getTransactionByHash',[b.transactions[0]]);
  check(tx.hash===b.transactions[0]&&tx.blockHash===b.hash&&/^0x[a-f0-9]{40}$/i.test(tx.from));
  Object.assign(o,{transaction:tx.hash,from:tx.from,to:tx.to,valueWei:String(quantity(tx.value))});
  if(n===8)o.senderBalanceWei=String(quantity(await rpc('eth_getBalance',[tx.from,b.number])));
  if(n===9){
   const address=tx.to||tx.from;check(/^0x[a-f0-9]{40}$/i.test(address));
   const code=await rpc('eth_getCode',[address,b.number]);check(/^0x([0-9a-f]{2})*$/i.test(code));o.checkedAddress=address;o.codeBytes=(code.length-2)/2;
  }
  if([3,7,12].includes(n)){
   const r=await rpc('eth_getTransactionReceipt',[tx.hash]);check(r.transactionHash===tx.hash&&r.blockHash===b.hash&&['0x0','0x1'].includes(r.status));
   o.status=r.status;o.executionGas=String(quantity(r.gasUsed));o.effectiveGasPriceWei=String(quantity(r.effectiveGasPrice));o.executionFeeWei=String(quantity(r.gasUsed)*quantity(r.effectiveGasPrice));
  }
 }
 return {o,log};
}
