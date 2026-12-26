import {experiment} from './engine.js';
self.onmessage=async({data:{n,amount}})=>{
 try{
  const templates=[9,10,12].includes(n)?(await (await fetch('/assets/contracts/templates.json')).json()).templates:[];
  const result=await experiment(n,amount,templates,pending=>postMessage({pending}));
  postMessage({result});
 }catch(e){postMessage({error:String(e.message)})}
};
