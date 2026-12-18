import {scheduledAirport} from './airport';
import {trainPoint,type Movement} from './railPosition';
import {Vector2,Vector3} from 'three';
import {linePoint,sceneToMap} from './geometry';
import {itinerary,loopStart,type LineChoice} from './line';
import {scheduledCommuters} from './operations';
import {scheduledExpress} from './intercity';
import {revision} from './dispatch';
let lastRevision=-1;

// East/south metres relative to Jakarta Kota. One transform for the atlas,
// the small HUD map and the streaming camera, including the Cikarang loop.
function register(id:LineChoice){
  const stops=itinerary(id);
  const at=(z:number)=>{
    const p=linePoint(id,z);
    return sceneToMap(new Vector2(p.x,p.z));
  };
  const vertices=[];
  const end=stops.at(-1)!.z;
  for(let d=typeof id==='string'?loopStart:stops[0].z;d<end+24;d+=24){
    const z=Math.min(end,d),{x,y}=at(z);
    vertices.push({z,x,y});
  }
  return {id,at,vertices,stops,anchor:(i:number)=>at(stops[i].z)};
}
export const networkLines=([false,true,'cikarang','priuk','rangkas','tangerang'] as const).map(register);
export const corridor=(id:LineChoice)=>networkLines.find(l=>l.id===id)!;
export type Scheduled=Movement & {p:Vector2;angle:number};
let cached:Scheduled[]=[],last=NaN,ignored:string|undefined,lastBucket=-1;
const ptA=new Vector3(),ptB=new Vector3(),mapAhead=new Vector2();
const nearIds=new Set<string>(),nearIndex=new Map<string,number>();
const lastFocus=new Vector3(Infinity,0,0);
function buildScheduled(t:Movement):Scheduled{
  trainPoint(t,t.front,ptA);
  trainPoint(t,t.front+t.dir*8,ptB);
  const p=sceneToMap(new Vector2(ptA.x,ptA.z));
  mapAhead.set(ptB.x,ptB.z);
  sceneToMap(mapAhead).sub(p);
  return {...t,p,angle:Math.atan2(mapAhead.x,-mapAhead.y)};
}
export function scheduledTrains(seconds:number,except?:string,focus?:Vector3){
  if(last===seconds&&ignored===except&&lastRevision===revision)return cached;
  const bucket=Math.floor(seconds*4);
  const canPartial=Boolean(focus)&&cached.length>0&&ignored===except&&lastRevision===revision&&
    bucket===lastBucket&&lastFocus.distanceToSquared(focus!)<120**2;
  if(canPartial){
    // Keep nearby (< ~1.15 km) NPCs at full 60 Hz while distant trains update at 4 Hz.
    if(nearIds.size){
      const updates:Movement[]=[
        ...scheduledCommuters(seconds,except,nearIds),
        ...scheduledExpress(seconds,nearIds),
        ...scheduledAirport(seconds,nearIds),
      ];
      const seen=new Set<string>();
      for(const t of updates){
        if(seen.has(t.id))continue;
        seen.add(t.id);
        const idx=nearIndex.get(t.id);
        if(idx!==undefined)cached[idx]=buildScheduled(t);
      }
    }
    last=seconds;
    return cached;
  }
  lastRevision=revision;
  lastBucket=bucket;
  if(focus)lastFocus.copy(focus);
  else lastFocus.set(Infinity,0,0);
  nearIds.clear();
  nearIndex.clear();
  const services:Movement[]=[...scheduledCommuters(seconds,except),...scheduledExpress(seconds),...scheduledAirport(seconds)];
  const seen=new Set<string>();
  cached=[];
  const nearRadiusSq=1150*1150;
  for(const t of services){
    if(seen.has(t.id))continue;
    seen.add(t.id);
    const entry=buildScheduled(t);
    const idx=cached.length;
    cached.push(entry);
    if(focus&&(ptA.x-focus.x)**2+(ptA.z-focus.z)**2<=nearRadiusSq){
      nearIds.add(t.id);
      nearIndex.set(t.id,idx);
    }
  }
  last=seconds;ignored=except;
  return cached;
}
