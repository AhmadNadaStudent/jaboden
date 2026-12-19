import {scheduledAirport} from './airport';
import {trainPoint,type Movement} from './railPosition';
import {Vector2} from 'three';
import {linePoint,sceneToMap} from './geometry';
import {itinerary,loopStart,type LineChoice} from './line';
import {scheduledCommuters,resetReservations} from './operations';
import {scheduledExpress} from './intercity';
import {revision} from './dispatch';
let lastRevision=-1;
let enabled=true;
export function setTraffic(on:boolean){enabled=on;last=NaN;cached=[];resetReservations()}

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
let cached:Scheduled[]=[],last=NaN,ignored:string|undefined;
export function scheduledTrains(seconds:number,except?:string){
  if(!enabled)return [];
  if(last===seconds&&ignored===except&&lastRevision===revision)return cached;
  lastRevision=revision;
  const services:Movement[]=[...scheduledCommuters(seconds,except),...scheduledExpress(seconds),...scheduledAirport(seconds)];
  const seen=new Set<string>();
  cached=[];
  for(const t of services){
    if(seen.has(t.id))continue;
    seen.add(t.id);
    const a=trainPoint(t,t.front),b=trainPoint(t,t.front+t.dir*8);
    const p=sceneToMap(new Vector2(a.x,a.z)),ahead=sceneToMap(new Vector2(b.x,b.z)).sub(p);
    cached.push({...t,p,angle:Math.atan2(ahead.x,-ahead.y)});
  }
  last=seconds;ignored=except;
  return cached;
}
