import data from './cikarang.json';
import { isLoop, loopStart, isNambo, stops, trainLength } from './line';
import { ease } from './layout';

// Metres from Jakarta Kota along OSM relations 16877210 / 16877211.
// Only full barriers (crossing:barrier=full), not informal footpaths.
const shared=[34637,35755,36181,37740];
const sites=(metres:number[],origin=stops[0].z)=>metres.map((d,i)=>({
  z:origin+d, sample:(['crossingTetot','crossingBell','crossingPulse'] as const)[i%3],
}));
const main=sites([...shared,40266,50887]),branch=sites([...shared,41423]);
const loop=sites(data.crossings,loopStart);
export const crossings=()=>isLoop?loop:isNambo?branch:main;
export const byCrossing=(z:number,radius:number)=>crossings().some(site=>Math.abs(site.z-z)<radius);
export type Movement={front:number;dir:number;length?:number;right?:boolean;stock?:string;independent?:boolean};

// Distances are measured from the leading and trailing ends. Combine
// movements on both lines so the barrier stays down between passing trains.
export function closure(z:number,front:number,dir:number,others:Movement[]=[]){
  function train(at:number,direction:number,length=trainLength) {
    const d=(z-at)*direction;
    return Math.min(1-ease(d,145,236),ease(d,-length-70,-length-7));
  }
  let value=train(front,dir);
  for(const t of others)value=Math.max(value,train(t.front,t.dir,t.length));
  return value;
}
