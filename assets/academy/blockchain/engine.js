import {Live} from '../../chain/app/live.js';
import {hex} from '../../chain/core/bytes.js';
import {fingerprint} from '../../chain/app/scenes.js';
const unit=10n**18n;
const requireFact=x=>{if(!x)throw Error('Inconsistent experiment')};
export async function experiment(n,amount,templates,notify=()=>{},documentText){
 const l=new Live({templates});
 const info=await l.open({wallets:1});
 const result={network:info.chain,validators:l.state().nodes.map(x=>x.name)};
 async function settle(request,expect=true){
  notify(request.id);
  for(let j=0;j<5&&l.sent.has(request.id);j++)await l.mine();
  requireFact(!l.sent.has(request.id));
  const receipt=await request.final;
  const b=l.block({height:receipt.height});
  const tx=b.list.find(t=>t.id===request.id);
  requireFact(tx&&receipt.ok===expect);
  return {transaction:tx.id,height:b.height,block:b.id,signers:b.signers,ok:receipt.ok,fee:receipt.fee.toString(),scheme:tx.scheme,nonce:tx.nonce,address:receipt.address,held:receipt.held};
 }
 if([9,10,12].includes(n)){
  const scene=n===10?'proof':'deal',text=documentText??('Veraqis / delivery '+amount);
  const contract=await settle(await l.play({scene,text}));
  const trace=[];
  const actions=scene==='proof'?['stamp','stamp by Anya','repeat stamp']:['deposit','early withdrawal','delivery','accept','withdraw'];
  for(const action of actions.slice(0,n===9?2:actions.length)){
   trace.push({action,...await settle(l.step({scene}),!['early withdrawal','repeat stamp'].includes(action))});
  }
  const evidence={...result,contract,trace};
  if(n===10){evidence.document=text;evidence.sha256=hex(await fingerprint(text));evidence.changed=hex(await fingerprint(text+'!'));requireFact(evidence.sha256!==evidence.changed)}
  else requireFact(BigInt(trace[1].held)===10n*unit);
  if(n===12)requireFact(BigInt(trace.at(-1).held)===0n);
  return evidence;
 }
 if(n===5)l.sleep({index:3,on:true});
 if(n===4)await l.mine();
 const before=l.balances();
 const r=l.pay({to:'anya',amount:BigInt(amount)*unit});
 const pending=l.sent.has(r.id);
 const final=await settle(r);
 const block=l.block({height:final.height}),tx=block.list.find(x=>x.id===r.id);
 const after=l.balances();
 const delta=BigInt(after.anya)-BigInt(before.anya);
 requireFact(delta===BigInt(amount)*unit&&pending&&tx.to===info.accounts.anya.text);
 Object.assign(result,{...final,pendingAtSubmission:pending,from:tx.from,to:tx.to,amount,recipientBefore:before.anya,recipientAfter:after.anya,senderDebit:(BigInt(before.me)-BigInt(after.me)).toString()});
 if(n===1||n===5){
  for(let i=0;i<15;i++)await l.tick(200);
  result.nodes=l.state().nodes.map(({name,height,off})=>({name,height,off}));
 }
 if(n===4){result.previous=l.block({height:final.height-1}).id;result.parent=block.header.parent;requireFact(result.previous===result.parent)}
 if(n===6){const proof=l.prove({who:'anya'});result.root=proof.root;result.verifiedBalance=l.checkProof(proof);requireFact(result.verifiedBalance===after.anya&&proof.root===block.header.stateRoot)}
 if(n===7)requireFact(BigInt(result.senderDebit)===delta+BigInt(final.fee));
 if(n===8){result.rpcBalance=await l.rpc.ask('eth_getBalance',['0x'+info.accounts.anya.hex,'latest']);requireFact(BigInt(result.rpcBalance)===BigInt(after.anya))}
 if(n===11){const other=new Live();const id=await other.open();result.otherChain=id.chain;result.otherBalance=other.balance('anya').balance;requireFact(id.chain!==info.chain)}
 return result;
}
