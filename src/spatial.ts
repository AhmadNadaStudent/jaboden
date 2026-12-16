import * as T from 'three';
import {linePoint,physicalLoopEnd} from './geometry';
import {branchStart} from './layout';
import {networkLines} from './network';
import {gambir,span,southJoin,northJoin,type LineChoice,type Stop} from './line';

export type Block={key:string;id:LineChoice;start:number;end:number;center:T.Vector3;stop?:Stop};
const cells=new Map<string,Block[]>(),size=512;
const grid=(v:number)=>Math.floor(v/size);
const key=(x:number,z:number)=>x+','+z;

function insert(id:LineChoice,start:number,end:number,stop?:Stop){
  const center=linePoint(id,(start+end)/2),k=key(grid(center.x),grid(center.z));
  const blocks=cells.get(k)??[];
  blocks.push({id,start,end,center,stop,key:String(id)+'/'+(stop?stop.code:start)});
  cells.set(k,blocks);
}

// Only one owner builds a shared platform or trunk. Rows are physical
// sections, not the list of calls in a passenger's itinerary.
export const hubOwner:Record<string,string>={
  T01:'C09',R01:'C10',TP01:'B01',C13:'B09',
};
for(const {id,stops} of networkLines){
  const from=id===false?stops[0].z-177.5:id===true?branchStart:
    id==='cikarang'?stops[0].z-180:stops[0].z+64;
  const to=id==='cikarang'?physicalLoopEnd:stops.at(-1)!.z+68;
  if(id===false){
    for(let end=northJoin;end>from;end-=span)insert(id,Math.max(from,end-span),end);
  }
  for(let start=id===false?southJoin:from;start<to;start+=span){
    insert(id,start,Math.min(start+span,to));
  }
  for(const stop of id===false?[...stops,gambir]:stops){
    if(id===true&&stop.z<branchStart||id==='cikarang'&&stop.z>physicalLoopEnd||hubOwner[stop.code])continue;
    insert(id,stop.z-167,stop.z+63,stop);
  }
}

export const radii=[300,800,2000,5000] as const;

// A continuous lower envelope of nearby railway heights. The freecam
// ground must not jump by a storey when the closest line changes.
export function terrainHeight(x:number,z:number){
  const i=grid(x),j=grid(z);
  let sum=0,weight=0;
  for(let a=i-2;a<=i+2;a++)for(let b=j-2;b<=j+2;b++){
    const blocks=cells.get(key(a,b));
    if(!blocks)continue;
    for(const block of blocks){
      if(block.stop)continue;
      const p=block.center,d=(p.x-x)**2+(p.z-z)**2;
      if(d>=1024**2)continue;
      const w=((1-d/1024**2)/(1+d/160**2))**2;
      sum+=w*Math.exp(-p.y/8);weight+=w;
    }
  }
  return weight?-8*Math.log(sum/weight)-15:undefined;
}
export function visibleBlocks(p:T.Vector3,visit:(item:Block,tier:number,distance:number)=>void){
  const r=radii[3]+120;
  for(let x=grid(p.x-r);x<=grid(p.x+r);x++)for(let z=grid(p.z-r);z<=grid(p.z+r);z++){
    const list=cells.get(key(x,z));
    if(!list)continue;
    for(const item of list){
      const d=Math.max(0,p.distanceTo(item.center)-(item.end-item.start)/2);
      const tier=radii.findIndex(v=>d<=v);
      if(tier>=0)visit(item,tier,d);
    }
  }
}
