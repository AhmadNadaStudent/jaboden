import * as T from 'three';
import {returnRail} from './railBranches';
import {branchStart,platforms} from './layout';
import {linePoint,mirrorZ,returnJoin,physicalLoopEnd} from './geometry';
import {intercityX,type Service} from './intercity';
import {loopStops as c,trainX,withAlignment,westStops,type LineChoice} from './line';
import {loopSection,ease,parallelX,airportSpacing} from './layout';
import {interchangeZ} from './airport';

import {roadX,yardRoads,type Road} from './dispatch';
import {yardPoint} from './yardRoutes';
export type Movement=Service & {line:LineChoice; speed:number;road?:Road};
const fwd=new T.Vector3(),prev=new T.Vector3(),other=new T.Vector3();
export function lane(line:LineChoice,z:number,x:number,out:T.Vector3){
  linePoint(line,z,out);
  if(x===trainX)return out;
  linePoint(line,z+1,fwd).sub(linePoint(line,z-1,prev)).normalize();
  out.x+=(x-trainX)*fwd.z;out.z-=(x-trainX)*fwd.x;
  return out;
}

// A platform is shared by the two timetable projections of the Cikarang line.
// Compare in scene coordinates so the dispatcher stays on the correct island.
export function placeOfficer(t:Movement,officer:T.Object3D){
  const station=t.dispatch!.station;
  const reverse=t.line==='cikarang'&&station.z>=returnJoin;
  const stop=reverse?c.find(s=>s.name===station.name)!:station;
  const at=t.front-t.dir*65;
  // Stay inside both end bays, clear of the platform-end passenger queues.
  const z=T.MathUtils.clamp(reverse?mirrorZ(at):at,stop.z-139,stop.z+34);
  const track=trainPoint(t,reverse?mirrorZ(z):z);
  const pos=officer.position;
  let nearest=Infinity;
  for(const deck of platforms(stop)){
    const candidate=lane(t.line,z,deck.x,other);
    const d=candidate.distanceTo(track);
    if(d<nearest){pos.copy(candidate);nearest=d}
  }
  pos.lerp(track,1.25/Math.max(1.25,nearest));
  pos.y+=.007;
  const nose=trainPoint(t,t.front);
  officer.rotation.y=Math.atan2(nose.x-pos.x,nose.z-pos.z);
}

// Each coach follows the same connecting curve even when its leading cab
// has already changed corridors. z is chainage on the Bogor axis here.
export function approach(z:number,dir:number,airport:boolean,out:T.Vector3){
  const d=airport?z:-z;
  const start=airport?55:180;
  const target=interchangeZ-z;
  const s=loopSection(target,'cikarang');
  // Keep both express leads strictly parallel (never crossing in an X):
  // southbound (dir>0, west rail 5.55) pairs with inner east track 2 (-3.15 -> world 18.5),
  // northbound (dir<0, east rail 9.80) pairs with outer east track 1 (-7.4 -> world 22.75).
  const x=airport?s.leftTracks.at(-1)??s.other:s.rightTracks[dir>0?0:1]??s.rightTracks[0]??trainX;
  if(d<=start){
    const shift=!airport&&dir<0?(s.other-trainX)*(1-ease(target,c[13].z-374,c[13].z-241)):0;
    return lane('cikarang',target,x+shift,out);
  }
  const base=dir>0?trainX:trainX+4.25;
  // Reach the upper level before crossing the electric lines below.
  // Coach axles and deck geometry must use the very same ramp.
  const ty=1-ease(d,start,airport?555:760);
  // One turnout joins the near rail, then a separate crossover leads
  // to the far rail. Both directions share the same toe at Tebet.
  if(airport&&d>=867){
    const crossing=dir<0?4.25*ease(d,1040,1170):0;
    return lane(false,z,trainX-airportSpacing(d)+crossing,out);
  }
  const tx=airport?1:1-ease(d,760,1170);
  lane(false,z,base,out);
  if(!ty&&!tx)return out;
  // Climb beside the viaduct first, then merge laterally once level with
  // the Bogor deck so the lead never slices through the concrete slab.
  const inner=airport?trainX-airportSpacing(d):dir>0?18.5:22.75;
  lane(false,z,inner,other);
  out.x=T.MathUtils.lerp(out.x,other.x,tx);
  out.z=T.MathUtils.lerp(out.z,other.z,tx);
  out.y=T.MathUtils.lerp(out.y,-14,ty);
  if(d<start+80){
    lane('cikarang',target,airport?35.7:dir>0?-3.15:-7.4,other);
    out.lerp(other,1-ease(d,start,start+80));
  }
  return out;
}

function bandaraX(z:number,dir:number){
  const s=loopSection(z,'cikarang');
  const du=c[17].z;
  if(z>du-380)return s.other-(dir>0?1-ease(z,du-380,du-198):0)*(s.other-trainX);
  if(z<c[13].z+275){
    const a=s.leftTracks.at(-1)??s.other;
    return T.MathUtils.lerp(a,dir>0?trainX:s.other,ease(z,c[13].z+112,c[13].z+275));
  }
  return dir>0?trainX:s.other;
}
export function trainPoint(t:Movement,z:number,out=new T.Vector3()){
  let {line,dir}=t;
  if(line==='cikarang'&&t.stock&&z>=physicalLoopEnd&&z<returnJoin){
    const at=mirrorZ(z);
    const tracks=loopSection(at,'cikarang').runningRight;
    return lane(line,at,tracks[dir>0?0:1],out);
  }
  const reverse=line==='cikarang'&&z>=returnJoin;
  if(reverse){z=mirrorZ(z);dir=-dir}
  if(t.road&&z>=t.road.a&&z<=t.road.b)return yardRoads.includes(t.road)?yardPoint(t.road,z,out):lane(line,z,roadX(t.road,z,reverse),out);
  if(t.airport){
    if(line==='tangerang'){
      const d=z-westStops.tangerang[0].z;
      const s=loopSection(z,'tangerang');
      let x=dir>0?trainX:s.other;
      if(d<220)x=T.MathUtils.lerp(trainX+4.25,x,ease(d,80,220));
      const target=z-westStops.tangerang[8].z;
      if(Math.abs(target)<410){
        x=T.MathUtils.lerp(x,s.rightTracks[dir>0?1:0]??s.rightTracks[0]??trainX,
          ease(target,-395,-189)*(1-ease(target,76,260)));
      }
      return lane(line,z,x,out);
    }
    if(line===false&&z<1170)return approach(z,dir,true,out);
    if(line==='cikarang'){
      if(z<interchangeZ-55)return approach(interchangeZ-z,-dir,true,out);
      return lane(line,z,bandaraX(z,dir),out);
    }
  }
  if(t.stock){
    if(line===false&&z> -1170)return approach(z,dir,false,out);
    if(line==='cikarang'&&z>c[13].z-390&&z<c[13].z+1200)return approach(interchangeZ-z,-dir,false,out);
    return lane(line,z,withAlignment(line,()=>intercityX(z,dir)),out);
  }
  const x=dir>0?trainX:withAlignment(line,()=>parallelX(z));
  return lane(line,z,dir<0?returnRail(z,x,line===true&&z<branchStart?false:line):x,out);
}
