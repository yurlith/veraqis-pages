import assert from 'node:assert/strict';
import {course,variation} from './curriculum.js';
import {projects,transition,standalone} from './projects.js';
let checks=0,vars=0,tests=0;
for (const lang of [false,true]){
 const T=(a,b)=>lang?a:b;
 for (const r of course(T)){
  const fn=Function('return function '+r.signature+'{ return '+r.solution+' }')();
  for(const [args,result] of r.cases){assert.equal(fn(...args),result);tests++}
  for(let round=1;round<=40;round++){
   const [q,v,h]=variation(r.i+1,T,round);assert(q.length>4&&h&&v!==undefined);vars++;
  }
 }
 for(const app of projects(T)){
  let state=0;
  for(const [from,actor,action,to] of app.steps){
   assert.equal(transition(app.steps,from,actor,action),to);
   assert.equal(transition(app.steps,to,actor,action),null);
   assert.equal(transition(app.steps,from,(actor+1)%app.roles.length,action),null);
   if(from===state)state=to;
   checks+=3;
  }
  assert.equal(state,app.states.length-1);
  assert.equal(standalone({...app,object:'</script><script>bad()'},lang).split('</script>').length,2);
 }
}
console.log('JS tests',tests,'variation instances',vars,'workflow checks',checks)
