import * as T from 'three';
import { Model, paint, releaseInstances } from './model';
import {networkLines,type Scheduled} from './network';
import {project,type Player} from './fleet';
import {branchStart} from './layout';
import {isRegional,trainX,withAlignment} from './line';
import {linePoint,returnJoin,pose} from './geometry';
import { limitsAt } from './track';
import { crossings, closure, jpl14, type Movement } from './crossings';

const vehicleColors=[paint(0x356389,.38,.34),paint(0xebe8dc,.37,.33)];
const headlamp=new T.MeshStandardMaterial({color:0xfff6dc,emissive:0xffddb1,emissiveIntensity:1.8});
const road=paint(0x555965),white=paint(0xede9d7),red=paint(0xce2833),rubber=paint(0x262933);
const gold=paint(0xf6ac24),glass=paint(0x436077,.22,.47),silver=paint(0xb4b7af,.4,.52);
function build(z:number){
  const m=new Model(),arms:T.Group[]=[];
  const lamps=[0,1].map(()=>new T.MeshStandardMaterial({color:0x590d0a,emissive:0xff1000}));
  const bounds=limitsAt(z);
  const bukit=!isRegional&&z===jpl14;
  m.box(road,[0,-.86,0],[116,.50,7.48],2);
  if(bukit){
    // Support both verges as the street meets the railway embankment.
    // The access lane from the north joins 10 m west of the airport lead.
    for(const s of [-1,1])m.box(road,[s*32,-2.06,0],[52,2.08,7.4],2);
  }
  for(const s of [-1,1]){
    const x=bounds[s>0?1:0]-trainX+s*.83;
    const lip=s*3.36;
    for(const edge of [-1,1]){
      const opening=bukit&&s===-1&&edge===-1;
      const start=opening?10.53:0;
      const mid=x+s*(46+start)*.5;
      m.box(white,[mid,-.597,edge*3.42],[46-start,.022,.105],2);
      m.box(silver,[mid,-.54,edge*3.76],[46-start,.17,.31],2);
    }
    for(let i=0;i<10;i++)m.box(white,[x+s*(3+i*4),-.598,0],[1.86,.022,.12],2);
    m.box(white,[x+s*1.5,-.597,0],[.24,.021,6.67],2);
    m.box(rubber,[x,-.41,lip],[.71,.49,.78]);
    m.box(gold,[x,.042,lip],[.48,.93,.51]);
    const arm=new Model();
    for(let i=0;i<13;i++){
      arm.box(i%2?white:red,[0,0,-s*(i+.5)*.52],[.116,.151,.522]);
    }
    arm.box(rubber,[0,0,s*.368],[.24,.22,.71]);
    const pivot=arm.finish();
    pivot.position.set(x,.499,lip);arms.push(pivot);m.root.add(pivot);

    // Road traffic waits behind the stop line, clear of the arm's sweep.
    const car=vehicleColors[s>0?0:1],cx=x+s*4.18,lane=s*1.69;
    m.box(car,[cx,.014,lane],[4.04,.61,1.71]);
    m.box(glass,[cx+s*.13,.524,lane],[2.70,.50,1.55]);
    m.box(car,[cx+s*.13,.812,lane],[2.73,.116,1.59]);
    for(const d of [-1,1]){
      m.box(car,[cx+s*.16,.524,lane+d*.784],[.126,.53,.072]);
      m.box(white,[cx-s*2.026,-.15,lane+d*.406],[.052,.081,.812]);
      m.box(headlamp,[cx-s*2.026,.137,lane+d*.538],[.052,.121,.363],0);
      for(const k of [-1,1]){
        m.cylinder(rubber,[cx+k*1.29,-.307,lane+d*.807],.604,.216,[Math.PI/2,0,0]);
        m.cylinder(silver,[cx+k*1.29,-.307,lane+d*.916],.386,.03,[Math.PI/2,0,0]);
      }
    }
    const pole=x+s*.63;
    for(let i=0;i<10;i++)m.cylinder(i%2?rubber:gold,[pole,-.44+i*.34,lip],.136,.341);
    m.box(rubber,[pole,1.98,lip],[.183,.546,1.148]);
    for(const l of [-1,1]){
      const gz=lip+l*.281;
      m.cylinder(rubber,[pole+s*.139,1.99,gz],.435,.194,[0,0,Math.PI/2]);
      m.cylinder(lamps[l===1?1:0],[pole+s*.248,1.99,gz],.298,.057,[0,0,Math.PI/2],0);
      m.box(rubber,[pole+s*.346,2.16,gz],[.32,.047,.35]);
      m.beam(white,[pole,2.38,lip+l*.62],[pole,3.057,lip-l*.62],.142,.125);
      m.beam(red,[pole+s*.078,2.38,lip+l*.62],[pole+s*.078,3.057,lip-l*.62],.035,.069);
    }
    m.cylinder(silver,[pole,3.29,lip],.26,.291,[0,0,Math.PI/2]);
    m.box(white,[x,1.02,lip+s*1.35],[.39,3.38,.39]);
    for(let i=0;i<5;i++)m.box(rubber,[x,-.37+.54*i,lip+s*1.35],[.41,.254,.412]);
  }
  // Small guard hut and striped curb on the west side.
  const hut=bounds[0]-trainX-3.4;
  m.box(white,[hut,.62,5.81],[3.07,2.57,2.95]);
  m.box(red,[hut,1.93,5.81],[3.55,.17,3.44]);
  m.box(rubber,[hut,2.08,5.81],[3.26,.17,3.26]);
  for(const y of [.1,.22])m.box(gold,[hut,y,5.81],[3.1,.077,2.99]);
  for(const d of [-.72,0,.72]){
    m.box(glass,[hut+1.54,1.07,5.81+d],[.034,1.01,.665]);
    m.box(glass,[hut+d,1.07,4.32],[.665,1.01,.034]);
  }
  const root=m.finish();
  root.matrixAutoUpdate=false;
  pose(z,root.matrix);
  root.matrixWorldNeedsUpdate=true;
  return {root,arms,lamps};
}
export function crossingScene(scene:T.Scene){
  const sites=networkLines.flatMap(({id})=>withAlignment(id,()=>crossings()
    .filter(({z})=>!(id===true&&z<branchStart||id==='cikarang'&&z>=returnJoin))
    .map(({z})=>({z,id,point:linePoint(id,z)}))));
  const pool=new Map<typeof sites[number],ReturnType<typeof build>>();
  return (camera:T.Vector3,clock:number,traffic:Scheduled[],player?:Player)=>{
    for(const entry of sites){
      const {z,id,point}=entry;
      let site=pool.get(entry);
      if(point.distanceToSquared(camera)>448**2){
        if(site){
          scene.remove(site.root);releaseInstances(site.root);
          site.lamps.forEach(l=>l.dispose());pool.delete(entry);
        }
        continue;
      }
      if(!site){
        site=withAlignment(id,()=>build(z));pool.set(entry,site);scene.add(site.root);
      }
      const trains:Movement[]=[];
      for(const t of traffic){
        const p=project(t,id,z);
        if(p&&Math.abs(p.front-z)<800)trains.push({...p,length:t.length});
      }
      const local=player&&project(player,id,z);
      const down=closure(z,local?.front??Infinity,local?.dir??1,trains);
      site.arms.forEach((arm,i)=>arm.rotation.x=(i?1:-1)*1.43*(1-down));
      site.lamps.forEach((lamp,i)=>lamp.emissiveIntensity=down>0&&Math.floor(clock*2.5)%2===i?16:0);
    }
  };
}
