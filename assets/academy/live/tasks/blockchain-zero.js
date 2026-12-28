// Show the actual inputs and output of each test rather than the expected solution.
import {course} from '../../blockchain/curriculum.js';
export const code=Object.fromEntries(course(x=>x).map(row=>[row.slug,(L,{h})=>{
 const names=row.signature.split('(')[1].slice(0,-1).split(', ');
 const input=h('div',{class:'bp-arguments'}),output=h('strong',{class:'bp-return'});
 return {in:input,out:output,before(args){
   input.replaceChildren(...args.map((v,i)=>h('div',{},names[i]+' = '+JSON.stringify(v))));
   output.textContent='…';
 },after(value){output.textContent=String(value).slice(0,42)}}
}]));
