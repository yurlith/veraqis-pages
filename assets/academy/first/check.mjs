import {join,pairs,measure} from './loop.js';
import assert from 'node:assert/strict';
for(let i=0;i<6;i++)for(let j=0;j<6;j++){
 const wires=[false,false,false];
 assert.equal(join(wires,i,j),i!==j&&Math.floor(i/2)===Math.floor(j/2))
}
for(let mask=0;mask<8;mask++)for(const reverse of [true,false])for(const closed of [true,false]){
 const wires=pairs.map((_,i)=>Boolean(mask&(1<<i))),m=measure(wires,closed,reverse,3);
 const on=mask===7&&closed;
 assert.equal(m.i,on?(reverse?-1:1):0);
 assert.equal(m.watts,on?3:0);
 assert.equal(m.charge,on?3:0);
 assert.equal(m.gap,mask===7&&!closed?3:0)
}
console.log('36 contact combinations and 32 switch, wire and polarity combinations passed')
