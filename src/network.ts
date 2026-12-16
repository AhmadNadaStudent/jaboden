import {Vector2} from 'three';
import {surveyFor} from './geometry';
import {itinerary,loopStart,manggarai,type LineChoice} from './line';
import {scheduledCommuters} from './operations';
import {scheduledExpress} from './intercity';

// East/south metres relative to Jakarta Kota. One transform for the atlas,
// the small HUD map and the streaming camera, including the Cikarang loop.
function register(id:LineChoice,anchor=new Vector2(),index=0){
  const {points,measured}=surveyFor(id),stops=itinerary(id);
  const origin=anchor.clone().sub(measured(stops[index].z));
  const at=(z:number)=>measured(z).add(origin);
  const zero=typeof id==='string'?loopStart:stops[0].z;
  const vertices=points.map(([d,x,y])=>({z:zero+d,x:x+origin.x,y:y+origin.y}));
  return {id,at,vertices,stops,anchor:(i:number)=>at(stops[i].z)};
}
const bogor=register(false),loop=register('cikarang',bogor.anchor(manggarai),13);
export const networkLines=[bogor,register(true),loop,register('priuk'),
  register('rangkas',loop.anchor(16)),register('tangerang',loop.anchor(17))];
export const corridor=(id:LineChoice)=>networkLines.find(l=>l.id===id)!;
export function scheduledTrains(seconds:number,except?:string){
  return [...scheduledCommuters(seconds,except),...scheduledExpress(seconds)].map(t=>{
    const route=corridor(t.line);
    const p=route.at(t.front),ahead=route.at(t.front+t.dir*8).sub(p);
    return {...t,p,angle:Math.atan2(ahead.x,-ahead.y)};
  });
}
