import {jpl14} from './crossings';
import {graphics} from './graphics';
import * as T from 'three';
import {linePoint,physicalLoopEnd,sceneToMap} from './geometry';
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

export const radii=graphics.radii;
export function allBlocks(){return Array.from(cells.values()).flat()}

// Approximate the surface between Jatinegara and the lower Manggarai
// platforms independently of the raised Matraman rail profile.
export function loopGrade(z:number){
  return -13.65-3*T.MathUtils.smoothstep(z,34200,35570);
}

// Street level rises out of the lower Matraman cutting to meet JPL 14.
// Keep the transition south of the viaduct crossing, including the 50 m
// sampling footprint of the free-camera terrain.
const bukitRoad=linePoint(false,jpl14);
export function bukitGrade(z:number){
  return T.MathUtils.lerp(-16.65,bukitRoad.y-2.12,T.MathUtils.smoothstep(z,702,bukitRoad.z-24));
}

// A continuous lower envelope of nearby railway ground heights.
// Elevated viaducts subtract their deck height; at-grade lines sit ~2.65 m above ground.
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
      const mid=(block.start+block.end)*.5;
      let drop=2.65;
      if(typeof block.id==='boolean'){
        if(mid>-1200&&mid<780)drop=16.3;
        else if(mid>-8500&&mid<=-1200)drop=10.8;
      }else if(block.id==='cikarang'){
        if(mid>33300&&mid<36480)drop=p.y-loopGrade(mid);
      }else if(block.id==='priuk'){
        if(mid>3100&&mid<3900)drop=8.5;
      }
      const gy=p.y-drop;
      sum+=w*Math.exp(-gy/8);weight+=w;
    }
  }
  if(!weight)return;
  // Both decks share the same street level. A simple average lifts the
  // ground through the lower track beside the Bogor and airport viaducts.
  const h=-8*Math.log(sum/weight);
  // The rising Priuk flyover must not lift the map surface over the
  // lower Cikarang pair, freight apron or depot floor at Kampung Bandan.
  if(z< -7400&&x>1100&&x<4200){
    const p=sceneToMap(new T.Vector2(x,z));
    const edge=Math.max(-370-p.x,p.x-1550,-820-p.y,p.y+90);
    if(edge<180)return T.MathUtils.lerp(Math.min(h,-25.36),h,T.MathUtils.smoothstep(edge,0,180));
  }
  const a=1-T.MathUtils.smoothstep(Math.max(Math.abs(x),Math.abs(z-180)-350),530,940);
  const street=T.MathUtils.lerp(h,-16.65,a);
  if(z<=702||z>=1420)return street;
  const edge=T.MathUtils.smoothstep(Math.abs(x-bukitRoad.x),88,152);
  const fade=T.MathUtils.smoothstep(z,1010,1420);
  return T.MathUtils.lerp(street,bukitGrade(z),(1-edge)*(1-fade));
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
