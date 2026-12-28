// npm install --no-save ethers@6 ganache@7
import assert from 'node:assert/strict';
import ganache from 'ganache';
import {ContractFactory,BrowserProvider} from 'ethers';
import {projects,transition} from './projects.js';
import {encode} from './launch.js';
import artifact from './flow-build.js';
const chain=ganache.provider({logging:{quiet:true}});
try{
 const provider=new BrowserProvider(chain),users=await provider.listAccounts();
 const factory=new ContractFactory(artifact.abi,artifact.create,users[0]);
 const apps=projects((r,e)=>e);
 apps.push({id:'custom',roles:[0,1],actions:[0,1,2],steps:[[0,0,0,1],[1,1,1,2],[2,0,2,3]]});
 for(const p of apps){
  const actors=users.slice(0,p.roles.length).map(u=>u.address);
  const args=[actors,'0x'+Buffer.from(p.steps.flat()).toString('hex')];
  assert.equal(encode(actors,p.steps),(await factory.getDeployTransaction(...args)).data);
  const c=await factory.deploy(...args);await c.waitForDeployment();
  assert.equal(await provider.getCode(c.target),artifact.runtime);
  let state=0,n=0;
  for(;;){
   assert.equal(Number(await c.stage()),state);
   for(let i=0;i<=actors.length;i++)for(let a=0;a<=p.actions.length;a++){
    const call=c.connect(users[i]).advance.staticCall(a);
    if(transition(p.steps,state,i,a)===null)await assert.rejects(call,e=>e.code==='CALL_EXCEPTION');
    else await call;
    n++;
   }
   const row=p.steps.find(r=>r[0]===state);if(!row)break;
   await (await c.connect(users[row[1]]).advance(row[2])).wait();state=row[3]
  }
  console.log(p.id,n);
 }
}finally{await chain.disconnect()}
