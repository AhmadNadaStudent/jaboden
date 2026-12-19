import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const b=await chromium.launch({channel:'chrome'});
try{
 const p=await b.newPage();await p.goto((process.env.JABODEN_URL||'http://127.0.0.1:5173')+'/probe.html');
 const stats=await p.evaluate(async()=>{
  const {limitsAt,viaduct}=await import('/src/track.ts'),{catenary}=await import('/src/details.ts'),l=await import('/src/line.ts');
  const boxes=[];
  const model=new Proxy({box(_,pos,size){boxes.push([...pos,...size])}},{get:(o,k)=>o[k]??(()=>{})});
  const result=[];
  for(const id of [false,true,'cikarang','priuk','rangkas','tangerang'])l.withAlignment(id,()=>{
   let tested=0,failed=0,gambir=0;
   for(let z=l.stops[0].z;z<l.stops.at(-1).z;z+=18){
    boxes.length=0;const deck=limitsAt(z);
    viaduct(model,z,z+3,false,false,z);
    const slab=boxes.find(([,y,,w])=>y< -1&&w>4);if(!slab)throw Error('missing deck '+z);
    const offset=Math.abs(z-l.gambir.z)<310?3:0;
    boxes.length=0;catenary(model,z,deck[0]-offset,deck[1]+offset,undefined,undefined,deck);
    for(const [x,y,,w,h] of boxes){
     if(h!==8.97)continue;tested++;if(offset)gambir++;
     const contact=([a,b,,width,height])=>Math.abs(a-slab[0])<(width+slab[3])/2&&Math.abs(b-slab[1])<(height+slab[4])/2;
     if(!contact([x,y,z,w,h])&&!boxes.some(q=>q[1]===-1.44&&Math.abs(q[0]-x)<q[3]/2&&contact(q)))failed++;
    }
   }
   result.push({id,tested,failed,gambir});
  });return result;
 });console.table(stats);assert.ok(stats.every(r=>r.tested>0&&!r.failed));assert.ok(stats[0].gambir>0);
}finally{await b.close()}
