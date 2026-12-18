import * as T from 'three';
import {itinerary,northJoin,southJoin,span,type LineChoice} from './line';
import {cubic,newCurve,type Curve} from './curveData';

// Same ownership boundaries as spatial streaming. The fixed hall has no terrain blocks.
export const bogorCurves=new Map<string,Curve>();
export const namboCurves=new Map<string,Curve>();
export const regionalCurves=new Map<string,Curve>();
export const nativeRail=(key:string)=>bogorCurves.get(key)??namboCurves.get(key)??regionalCurves.get(key);
export function compileBogor(samples:T.Vector3[],origin:number,fork?:number,line:LineChoice=fork!==undefined,limit?:number){
  const stops=itinerary(line),lo=fork??stops[0].z-177.5,hi=limit??stops.at(-1)!.z+68;
  const source=samples.map(p=>p.clone());
  function at(z:number){
    const u=T.MathUtils.clamp((z-origin)/2,0,samples.length-1.00001),i=Math.floor(u);
    return source[i].clone().lerp(source[i+1],u-i);
  }
  function add(a:number,b:number){
    const key=String(line)+'/'+a,step=(b-a)/8;
    const pts=Array.from({length:9},(_,i)=>at(a+i*step).toArray());
    const c=newCurve('rail',pts);
    const name=typeof line==='string'?line:line?'Nambo':'Bogor';
    c.id=name.toLowerCase()+':'+a;c.label=name+' · '+Math.round(a)+' m';
    c.bind={line,key,start:a,end:b,original:structuredClone(pts)};
    c.handles=pts.map((_,i)=>at(a+i*step+1).sub(at(a+i*step-1)).multiplyScalar(step/6).toArray());
    (typeof line==='string'?regionalCurves:line?namboCurves:bogorCurves).set(key,c);
    for(let j=0;j<8;j++){
      const curve=cubic(c,j),z=a+j*step;
      for(let i=Math.max(0,Math.ceil((z-origin)/2));i<samples.length&&origin+2*i<z+step;i++)curve.getPoint((origin+2*i-z)/step,samples[i]);
    }
  }
  if(line){for(let a=lo;a<hi;a+=span)add(a,Math.min(hi,a+span));return}
  for(let b=northJoin;b>lo;b-=span)add(Math.max(lo,b-span),b);
  const hall=(southJoin-northJoin)/4;
  for(let a=northJoin;a<southJoin;a+=hall)add(a,a+hall);
  for(let a=southJoin;a<hi;a+=span)add(a,Math.min(hi,a+span));
}
