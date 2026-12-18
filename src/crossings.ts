import port from './priuk.json';
import data from './cikarang.json';
import { west,westData,isPriuk,isLoop, loopStart, isNambo, stops, trainLength } from './line';
import { ease } from './layout';

// Sound is local to the listener. Gate approach and tail clearance use
// separate train distances in closure().
export const warningRadius=66;
export const warningGain=(distance:number)=>1-ease(Math.abs(distance),3.2,warningRadius);

// Metres from Jakarta Kota along OSM relations 16877210 / 16877211.
// JPL 14 (OSM 4787536914) is tagged barrier=yes with bell and lights.
const shared=[10536.173,34637,35755,36181,37740];
const alarms=['crossingTetot','crossingBell','crossingTetot','crossingPulse'] as const;
const sites=(metres:number[],origin=stops[0].z)=>metres.map((d,i)=>({
  z:origin+d, sample:alarms[i%alarms.length],
}));
const main=sites([...shared,40266,50887]),branch=sites([...shared,41423]);
export const jpl14=main[0].z;
const priuk=sites(port.crossings,loopStart);
// JPL 104 Telaga Asih and JPL 98 Walet. Mirror on the return working.
const additions=[5032,8511],length=data.chainage.at(-1)!;
const loop=sites([...data.crossings,...additions,...additions.map(d=>length-d)].sort((a,b)=>a-b),loopStart);
for(let i=0;loop[i].z<loopStart+31800;i++)loop[loop.length-1-i].sample=loop[i].sample;
// Approximate chainage of the Cisauk and Wirasaba crossings.
const western={rangkas:sites([...westData.rangkas.crossings,27990.281,52725.409].sort((a,b)=>a-b),loopStart),tangerang:sites(westData.tangerang.crossings,loopStart)};
export const crossings=()=>west?western[west]:isPriuk?priuk:isLoop?loop:isNambo?branch:main;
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
