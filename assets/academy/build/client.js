// Standalone read-only client. Keep all quantities as bigint until rendering.
export const chains=[
 ['Ethereum Sepolia',11155111,'ethereum-sepolia','sepolia.etherscan.io','1c7d4b196cb0c7b01d743fbc6116a902379c7238'],
 ['Base Sepolia',84532,'base-sepolia','sepolia.basescan.org','036cbd53842c5426634e7929541ec2318f3dcf7e'],
 ['Ethereum',1,'ethereum','etherscan.io','a0b86991c6218b36c1d19d4a2e9eb0ce3606eb48'],
 ['Base',8453,'base','basescan.org','833589fcd6edb6e08f4c7c32d4f71b54bda02913']
];
export async function readProject(config,signal){
 const {kind,net,offset,token,owner,link}=config;
 const [network,id,host,explorer,usdc]=chains[net];
 const calls=[],out={network};
 const check=(v,m='response')=>{if(!v)throw Error(m)};
 const address=x=>typeof x==='string'&&/^0x[0-9a-f]{40}$/i.test(x);
 const hash=x=>typeof x==='string'&&/^0x[0-9a-f]{64}$/i.test(x);
 const qty=x=>{check(typeof x==='string'&&/^0x[0-9a-f]{1,64}$/i.test(x));return BigInt(x)};
 const decimal=(n,d)=>{const s=n.toString().padStart(d+1,'0');return d?s.slice(0,-d)+'.'+s.slice(-d):s};
 const call=async(method,...params)=>{
  const payload={jsonrpc:'2.0',id:calls.length+1,method,params};
  calls.push(payload);
  const res=await fetch('https://'+host+'-rpc.publicnode.com/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),referrerPolicy:'no-referrer',redirect:'error',credentials:'omit',cache:'no-store',signal});
  check(res.ok,'provider');
  const a=await res.json();check(a.id===payload.id&&a.jsonrpc==='2.0'&&!a.error,'provider');
  check(a.result!=null,'missing');return a.result;
 };
 let txid;
 if(kind==='receipt'&&link){
  const match=/^https:\/\/([^/]+)\/tx\/(0x[a-f0-9]{64})\/?$/i.exec(link);
  check(match&&match[1].toLowerCase()===explorer,'link');txid=match[2].toLowerCase();
 }
 if(kind==='token')check((!token||address(token))&&address(owner),'address');
 check(Number.isInteger(offset)&&offset>=0&&offset<=64,'offset');
 const chain=qty(await call('eth_chainId'));check(chain===BigInt(id),'chain');out.chainId=String(chain);
 const block=async tag=>{
  const b=await call('eth_getBlockByNumber',tag,false);
  check(hash(b.hash)&&hash(b.parentHash)&&Array.isArray(b.transactions));
  check(tag==='latest'||qty(b.number)===qty(tag));return b;
 };
 const hex=x=>'0x'+x.toString(16);
 const latest=await block('latest');
 const head=qty(latest.number);
 let b=offset&&!txid?await block(hex(head-BigInt(offset))):latest;
 if(kind==='blocks'){
  const parent=await block(hex(qty(b.number)-1n));
  check(parent.hash===b.parentHash,'changed');
  const used=qty(b.gasUsed),limit=qty(b.gasLimit);
  check(limit>0n&&used<=limit);
  Object.assign(out,{previousHeight:String(qty(parent.number)),parentHash:parent.hash,transactions:b.transactions.length,previousTx:parent.transactions.length,change:b.transactions.length-parent.transactions.length,gasUsed:String(used),gasLimit:String(limit),usagePercent:decimal(used*10000n/limit,2),seconds:String(qty(b.timestamp)-qty(parent.timestamp))});
 }else if(kind==='token'){
  const to=token||'0x'+usdc;
  const code=await call('eth_getCode',to,b.number);
  check(typeof code==='string'&&/^0x([a-f0-9]{2})+$/i.test(code),'code');
  const get=async data=>{
   const value=await call('eth_call',{to,data},b.number);
   check(hash(value),'interface');return qty(value);
  };
  const digits=await get('0x313ce567');check(digits<=255n,'interface');
  const supply=await get('0x18160ddd');
  const balance=await get('0x70a08231'+owner.slice(2).padStart(64,'0'));
  const again=await block(b.number);check(again.hash===b.hash,'changed');
  Object.assign(out,{contract:to,codeBytes:(code.length-2)/2,owner,decimals:Number(digits),rawBalance:String(balance),balance:decimal(balance,Number(digits)),rawSupply:String(supply),supply:decimal(supply,Number(digits))});
 }else{
  check(kind==='receipt');
  if(!txid){
   for(let j=0;j<4&&!b.transactions.length;j++)b=await block(hex(qty(b.number)-1n));
   txid=b.transactions[0];check(hash(txid),'missing');
  }
  const tx=await call('eth_getTransactionByHash',txid);
  const r=await call('eth_getTransactionReceipt',txid);
  check(tx.hash===txid&&r.transactionHash===txid&&hash(tx.blockHash)&&r.blockHash===tx.blockHash&&r.blockNumber===tx.blockNumber&&['0x0','0x1'].includes(r.status),'changed');
  b=await block(r.blockNumber);
  check(b.hash===tx.blockHash&&b.transactions[Number(qty(r.transactionIndex))]===txid,'changed');
  const gas=qty(r.gasUsed),price=qty(r.effectiveGasPrice),at=qty(b.number);
  check(at<=head,'changed');
  Object.assign(out,{transaction:txid,from:tx.from,to:tx.to||'CREATE',requestedWei:String(qty(tx.value)),status:Number(qty(r.status)),gasUsed:String(gas),priceWei:String(price),executionFeeWei:String(gas*price),logCount:r.logs.length,observedHead:String(head),depth:String(head-at+1n)});
 }
 out.block=String(qty(b.number));out.blockHash=b.hash;
 return {out,calls,href:'https://'+explorer+'/'+(txid?'tx/'+txid:'block/'+out.block)};
}
