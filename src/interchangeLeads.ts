import {reservedWorld} from './clearance';
import * as T from 'three';
import {approach,lane} from './railPosition';
import {Model,paint} from './model';
import {curveTrack} from './track';
import {trainX} from './line';

const wire=paint(0x494846),deck=paint(0x77726a),
  pad=paint(0x53463f);
const up=new T.Vector3(0,1,0);

// The grade separated approaches are evaluated by the same axle function
// as the timetable. Build only the portion in the current geographic tile.
export function interchangeLeads(from:number,to:number,tier:number){
  const airport=from>0;
  const first=Math.max(from,airport?55:-1170),last=Math.min(to,airport?1170:-180);
  if(last<=first||tier>1)return;
  const m=new Model();
  const a=new T.Vector3(),b=new T.Vector3(),pier=new T.Vector3();
  m.frame=new T.Matrix4();
  for(const dir of [-1,1]){
    const other=new T.Vector3();
    const at=(z:number,p:T.Vector3)=>approach(z,dir,airport,p);
    // Share the sleepers with the Bogor pair at the merge and between
    // airport services while both use a single track.
    const gap=(z:number,p:T.Vector3)=>{
      let distance=Infinity;
      if(Math.abs(z)>750)for(const x of [trainX,trainX+4.25]){
        distance=Math.min(distance,p.distanceTo(lane(false,z,x,other)));
      }
      if(airport&&dir===1)distance=Math.min(distance,p.distanceTo(approach(z,-1,true,other)));
      return distance;
    };
    curveTrack(m,'ramp/'+dir,first,last,at,{wire:true,far:!!tier,gap});
    for(let z=first;z<last;z+=tier?12:3){
      const end=Math.min(z+(tier?12:3),last);
      approach(z,dir,airport,a);approach(end,dir,airport,b);
      if(airport&&dir===1&&a.distanceTo(approach(z,-1,true,new T.Vector3()))<.13)continue;
      const length=a.distanceTo(b);
      const mid=(z+end)*.5, dist=airport?mid:-mid;
      const single=airport&&a.distanceTo(approach(z,-dir,true,new T.Vector3()))<.5;
      m.frame.lookAt(b,a,up).setPosition(a.lerp(b,.5));
      for(const s of [-1,1]){
        // Slim concrete parapet only on outer edges before the Bogor viaduct merge.
        // Facing +Z (south), local +X is east: dir=-1 is the outer east lead (+X outer = s=+1),
        // dir=+1 is the inner east lead (-X outer = s=-1).
        // The western parapet reaches the outer edge of the combined deck.
        if(airport ? single&&dist<(s<0?650:592) : dist<740&&s===(dir<0?1:-1)){
          m.box(deck,[s*1.79,-.74,0],[.18,.78,length+.06],2);
        }
      }
      if(tier)continue;
      if(Math.floor(z/3)%9===0&&(!airport||dist<850)){
        // Use a portal over live tracks. A central column is sufficient
        // on the open embankment. Do not put columns through another deck.
        const p=m.frame.elements;
        const base=-17.6-p[13],head=-2.84;
        if(base>=head)continue;
        const clear=(dx:number)=>{
          pier.set(dx,0,0).applyMatrix4(m.frame!);
          return !reservedWorld(pier.x,pier.y,pier.z,.94,1.03,base,head,1,0,'lead',z);
        };
        const over=airport&&dist>360&&dist<590;
        const half=over?[9,12,15,18,22,26].find(w=>clear(-w)&&clear(w)):clear(0)?0:undefined;
        if(half===undefined)continue;
        for(const dx of half?[-half,half]:[0]){
          m.box(deck,[dx,(base+head)/2,0],[1.24,head-base+.09,1.32],2);
          m.box(pad,[dx,head-.28,0],[1.62,.59,1.46],2);
        }
        m.box(deck,[0,-2.52,0],[half?half*2+1.68:3.45,.72,1.51],2);
        for(const s of [-1,1])m.box(wire,[s*1.12,-2.12,0],[.55,.16,.55],2);
      }
    }
  }
  return m.finish();
}
