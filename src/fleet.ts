import * as T from 'three';
import {airportCar} from './airportModel';
import {serviceBoard,type series205} from './series205';
import {intercityFleet} from './intercityModel';
import {coachPitch,locoLength,departureCues,type Service} from './intercity';
import {departureOfficer} from './commuters';
import {trainLength,carPitch,withAlignment,loopStops,type LineChoice} from './line';
import {linePoint,mirrorZ,returnJoin} from './geometry';
import {branchStart,ease} from './layout';
import {scheduledTrains,type Scheduled} from './network';
import {trainPoint,placeOfficer,type Movement} from './railPosition';
import {radii} from './spatial';
import {adaptive,isIOS,noLod} from './graphics';
import {releaseInstances} from './model';

export type Player={line:LineChoice;dir:number;front:number;service?:string};
const up=new T.Vector3(0,1,0),a=new T.Vector3(),b=new T.Vector3();
const length=(t:Service)=>t.length??trainLength;
const middle=(t:Service)=>t.front-t.dir*length(t)/2;
const main=(id:LineChoice,z:number)=>id===true&&z<branchStart?false:id;

// Local signalling and stereo mixing need the observer's chainage, even
// for trains running on the other projection of the same piece of track.
export function project(t:Player,line:LineChoice,z:number){
  if(main(t.line,t.front)!==main(line,z))return;
  if(line==='cikarang'&&((t.front>=returnJoin)!==(z>=returnJoin))){
    if(Math.min(t.front,z)>loopStops[11].z+380)return;
    return {front:mirrorZ(t.front),dir:-t.dir};
  }
  return {front:t.front,dir:t.dir};
}

function free(t:Scheduled,player:Player){
  const p=project(t,player.line,player.front);
  if(!p)return true;
  const d=(p.front-player.front)*player.dir;
  if(Math.abs(d)>trainLength+length(t)+35)return true;
  const tail=d-length(t)*p.dir*player.dir;
  const lo=Math.max(-trainLength,Math.min(d,tail)),hi=Math.min(0,Math.max(d,tail));
  if(lo>hi+12)return true;
  const observer={...player,id:'',end:'',speed:0};
  for(let i=0;i<=4;i++){
    const x=(lo+(hi-lo)*i/4)*player.dir;
    trainPoint(observer,player.front+x,a);
    trainPoint(t,t.front+(player.front+x-p.front)*t.dir/p.dir,b);
    if(a.distanceToSquared(b)<3.37**2)return false;
  }
  return true;
}
export function localTraffic(trains:Scheduled[],player:Player,z:number){
  const out:Service[]=[];
  const observer={...player,id:'',end:'',speed:0};
  for(const t of trains){
    const p=project(t,player.line,z);
    if(!p||Math.abs(p.front-z)>750)continue;
    const ref=trainPoint(observer,p.front);
    const fwd=trainPoint(observer,p.front+player.dir,a).sub(ref);
    const offset=trainPoint(t,t.front,b).sub(ref);
    out.push({...t,...p,right:offset.x*fwd.z-offset.z*fwd.x<0,
      independent:offset.lengthSq()>3.3**2});
  }
  return out;
}

const cube=new T.BoxGeometry(),flat=new T.MeshLambertMaterial(),color=new T.Color(),mat=new T.Matrix4();
function batch(){
  const boxes=new T.InstancedMesh(cube,flat,400);
  boxes.instanceMatrix.setUsage(T.DynamicDrawUsage);
  return boxes;
}
function axles(t:Movement,i:number,frame:T.Matrix4){
  const pitch=t.stock?coachPitch:t.airport?20:carPitch;
  const z=t.front-t.dir*(t.stock?i?locoLength+(i-.5)*pitch:locoLength/2:(i+.5)*pitch);
  const half=(t.stock&&!i?4.335:7.045)*t.dir;
  trainPoint(t,z+half,a);trainPoint(t,z-half,b);
  frame.lookAt(a,b,up).setPosition(a.lerp(b,.5));
  return t.stock&&!i?locoLength:pitch;
}
const body=new T.Matrix4();
function proxy(t:Scheduled,boxes:T.InstancedMesh,medium:boolean){
  const count=t.stock?1+Math.round((length(t)-locoLength)/coachPitch):t.airport?6:8;
  let n=0;
  function part(tint:number,x:number,y:number,z:number,w:number,h:number,l:number){
    mat.makeScale(w,h,l).setPosition(x,y,z).premultiply(body);
    boxes.setMatrixAt(n,mat);boxes.setColorAt(n++,color.setHex(tint));
  }
  for(let i=0;i<count;i++){
    const len=axles(t,i,body)-.29;
    const locomotive=t.stock&&!i;
    const tint=t.airport||t.stock==='Mild Steel'||locomotive?0xe8e6df:0xb6bbbd;
    part(tint,0,1.8,0,2.88,2.85,len);
    part(t.stock?0xd56321:t.airport?0x2158a3:0xb51e36,0,1.2,0,2.92,.37,len+.03);
    part(0x283a45,0,2.25,0,2.925,.9,len+.052);
    if(medium){
      part(0x43414a,0,.18,0,2.41,.63,len-.46);
      part(0x8b9095,0,3.29,0,2.19,.28,len-2);
      for(let j=1;j<9;j++)part(tint,0,2.25,len*(j/9-.5),2.95,.96,.42);
      if(i===0||i===count-1)for(const x of [-1,1])part(i?0xff2211:0xfffbd4,x,1.27,(i?-1:1)*len/2,.28,.25,.19);
    }
  }
  boxes.count=n;boxes.instanceMatrix.needsUpdate=true;boxes.instanceColor!.needsUpdate=true;
  boxes.computeBoundingSphere();
}

export function trafficScene(scene:T.Scene,train:T.Group,place:ReturnType<typeof series205>['place']){
  const root=new T.Group(),express=intercityFleet(scene);
  const officers:ReturnType<typeof departureOfficer>[]=[];
  root.name='Jaboden · NPC';scene.add(root);
  const template=train.clone();
  const active=new Map<string,T.Object3D>();
  const pool=new Map<string,T.Object3D[]>();
  function acquire(key:string){
    const items=pool.get(key)??[];
    pool.set(key,items);
    let group=items.pop();
    if(!group){
      if(key==='KRL')group=template.clone();
      else if(key==='Airport'){
        group=new T.Group();
        for(let i=0;i<6;i++){
          const part=airportCar(i===0?1:i===5?-1:0,i===1||i===4);
          part.matrixAutoUpdate=false;group.add(part);
        }
      }else group=batch();
    }
    group.userData.pool=key;
    root.add(group);
    return group;
  }
  function release(id:string,node:T.Object3D){
    root.remove(node);active.delete(id);
    const key=String(node.userData.pool);
    const items=pool.get(key)!;
    const cap=key==='proxy'?6:isIOS?2:3;
    if(items.length<cap)items.push(node);
    else if(node instanceof T.InstancedMesh)node.dispose();
    else releaseInstances(node as T.Group);
  }
  let last=NaN,prev:Player|undefined,trains:Scheduled[]=[];
  function sample(clock:number,player?:Player,focus?:T.Vector3){
    if(clock!==last||prev?.service!==player?.service||prev?.line!==player?.line||
      prev?.front!==player?.front||prev?.dir!==player?.dir){
      trains=scheduledTrains(clock,player?.service,focus);
      if(player)trains=trains.filter(t=>free(t,player));
      last=clock;prev=player;
    }
    return trains;
  }
  const keep=new Set<string>(),full:Scheduled[]=[],visible:string[]=[];
  function update(camera:T.Vector3,traffic:Scheduled[],roll?:(z:number,car:number,dir:number)=>number,range=1100,pixels=900){
    keep.clear();full.length=0;visible.length=0;
    const tiers=[0,0,0];
    for(const t of traffic){
      const distance=camera.distanceTo(linePoint(t.line,middle(t),a))-length(t)/2;
      // All services remain in the timetable and maps, including those
      // entirely beyond the fog. Only lease a 3D model inside the draw range.
      if(distance>Math.min(radii[2],range+50))continue;
      const old=active.get(t.id)?.userData.tier;
      const near=adaptive?Math.max(180,pixels*(t.stock ? .42 : .29))+(old===0?24:0):radii[0];
      const mid=adaptive?Math.max(520,pixels*.94)+(old===1?40:0):radii[1];
      const tier=noLod?0:distance<=near?0:distance<=mid?1:2;
      tiers[tier]++;visible.push(t.id);
      if(!tier&&t.stock){full.push(t);continue}
      const key=tier?'proxy':t.airport?'Airport':'KRL';
      const current=active.get(t.id);
      if(current&&current.userData.pool!==key)release(t.id,current);
      const model=active.get(t.id)??acquire(key);
      active.set(t.id,model);keep.add(t.id);
      model.name=t.id+' · '+t.end;model.userData.tier=tier;

      if(model instanceof T.InstancedMesh){
        const prev=model.userData;
        if(prev.id!==t.id||prev.medium!==(tier===1)||Math.abs(prev.at-t.front)>(tier===1?.16:.54)){
          proxy(t,model,tier===1);
          Object.assign(prev,{at:t.front,id:t.id,medium:tier===1});
        }
      }
      else if(t.airport)model.children.forEach((car,i)=>{
        axles(t,i,car.matrix);car.matrixWorldNeedsUpdate=true;
      });
      else withAlignment(t.line,()=>{
        serviceBoard(model as T.Group,t.end);
        place(t.front,model as T.Group,0,t.dir,roll?(z,i)=>roll(z,i,t.dir):undefined);
      });
    }
    express(full,trainPoint,last);
    let used=0;
    for(const t of full){
      if(!t.dispatch)continue;
      if(!officers[used]){
        const officer=departureOfficer();
        officers.push(officer);root.add(officer.root);
      }
      const {root:agent,arm}=officers[used++];
      agent.visible=true;
      if(agent.userData.service!==t.id||agent.userData.station!==t.dispatch.station){
        placeOfficer(t,agent);
        agent.userData={service:t.id,station:t.dispatch.station};
      }
      const left=t.dispatch.remaining;
      const raised=ease(departureCues.raise-left,0,.8)*ease(left,departureCues.horn,departureCues.horn+1);
      arm.rotation.z=-.18-2.72*raised;
    }
    for(let i=used;i<officers.length;i++)officers[i].root.visible=false;
    for(const [id,model] of active)if(!keep.has(id))release(id,model);
    root.userData={tiers,visible:[...visible],total:traffic.length};
    return tiers[0]+tiers[1]>0;
  }
  return {root,sample,update};
}
