import table from './timetable-intercity.json';
import {gambir,west,isPriuk,isLoop,itinerary,loopStops,trainX,trainLength,type Stop} from './line';
import {loopSection,parallelX,islandPitch,ease,jatiRoutes} from './layout';

export type Stock='NGSS2'|'Mild Steel';
export type Service={
  id:string; end:string; front:number; dir:number;
  dispatch?:{station:Stop;remaining:number};
  relation?:string;airport?:boolean;speed?:number;limit?:number;stock?:Stock; length?:number; right?:boolean; independent?:boolean;
};
// Seconds before the scheduled roll-out. The paddle precedes both audible signals.
export const departureCues={raise:12,whistle:9,horn:4.15};
type Point={at:number;arr:number;dep:number;stop:boolean;station?:Stop;limit:number};
type Slot={id:string;end:string;relation:string;dir:number;stock:Stock;length:number;points:Point[]};
export const locoLength=15.849,coachPitch=20.92;
const south=itinerary(false),c=loopStops;
const bogorRuns:Slot[]=[],loopRuns:Slot[]=[],canonical:Slot[]=[];
// Two visual families, not a guarantee of a specific day's rolling stock.
const stainless=new Set(['Anggrek','Argo Semeru','Bima','Argo Lawu','Argo Dwipangga',
  'Taksaka','Gajayana','Sembrani','Manahan','Purwojaya','Gumarang','Tegal Bahari',
  'Majapahit','Mataram','Parahyangan','Jayabaya','Muria','Gunungjati','Cakrabuana']);
for(const t of table){
  const stock:Stock=stainless.has(t.name)?'NGSS2':'Mild Steel';
  const length=locoLength+coachPitch*(stock==='NGSS2'?11:9);
  const fromGambir=t.terminal==='GMR';
  const times:Record<string,number[]|undefined>=t.times;
  const limits:Record<string,number|undefined>=t.limits;
  // Order each set of anchors west to east. Both visits to the DDT on
  // the loop project the same timetable onto their own surveyed tracks.
  function add(list:Slot[],eastSign:number,anchors:[string,number][]){
    const dir=t.east?eastSign:-eastSign;
    const points:Point[]=[];
    if(!t.east)anchors.reverse();
    for(const [key,z] of anchors){
      const time=times[key]!;
      const terminal=key===t.terminal;
      const stop=terminal||time.length===2;
      // Coordinates describe the locomotive nose, not the middle of the train.
      const at=stop&&key!=='BKS'?z-52+dir*(length/2+4):z;
      const station=stop?(key==='GMR'?gambir:c.find(s=>s.z===z)):undefined;
      points.push({at,arr:time[0],dep:time.at(-1)!,stop,station,limit:limits[key]??0});
    }
    // Allow the whole train to clear a junction before releasing the model.
    const a=points[0],b=points.at(-1)!;
    if(!t.east||anchors[0][0]!==t.terminal)points.unshift({at:a.at-dir*360,arr:a.arr-24,dep:a.arr-24,stop:false,limit:60});
    else a.arr-=180;
    if(t.east||anchors.at(-1)![0]!==t.terminal)points.push({at:b.at+dir*480,arr:b.dep+32,dep:b.dep+32,stop:false,limit:b.limit});
    else b.dep+=180;
    const slot={id:'KA '+t.id,end:t.name,relation:t.from+' – '+t.to,dir,stock,length,points};
    list.push(slot);
    if(list===loopRuns&&((eastSign<0)===fromGambir))canonical.push(slot);
  }
  if(fromGambir)add(bogorRuns,1,[['GMR',gambir.z],['MRI',south[7].z]]);
  add(loopRuns,-1,[...(fromGambir?[['MRI',c[13].z-107] as [string,number]]:[]),
    ['JNG',c[11].z],['BKS',c[5].z],['TB',c[3].z],['CKR',c[0].z]]);
  add(loopRuns,1,[...(!fromGambir?[['PSE',c[22].z] as [string,number]]:[]),
    ['JNG',c[26].z],['BKS',c[32].z],['TB',c[34].z],['CKR',c[37].z]]);
}

// Interpolate between actual pass, arrival and departure seconds. Only
// stations with dwell time use acceleration and braking ramps.
function position(slot:Slot,seconds:number){
  const points=slot.points,start=points[0].arr;
  const now=start+((seconds-start)%86400+86400)%86400;
  if(now>points.at(-1)!.dep)return;
  const mean=(i:number)=>{
    const a=points[i],b=points[i+1];
    return Math.abs(b.at-a.at)/(b.arr-a.dep);
  };
  const velocity=(i:number)=>{
    if(points[i].stop)return 0;
    return Math.min(i?mean(i-1):Infinity,i+1<points.length?mean(i):Infinity);
  };
  for(let i=0;i<points.length;i++){
    const b=points[i];
    if(now>b.dep)continue;
    if(!i||now>=b.arr){
      // The final point also has a dwell while the arrived consist is parked.
      const remaining=b.dep-now;
      const dispatch=b.station&&i+1<points.length&&remaining<=20?{station:b.station,remaining}:undefined;
      return {front:b.at,speed:velocity(i),limit:b.limit,dispatch};
    }
    const a=points[i-1],duration=b.arr-a.dep;
    const u=(now-a.dep)/duration;
    // Integrate a trapezoid exactly. Reduce ramp time on tightly timed
    // sections, keeping both passage seconds and the DJKA speed ceiling.
    const v0=velocity(i-1),v1=velocity(i),avg=mean(i-1),cap=a.limit/3.6;
    const reserve=cap-(v0+v1)/2;
    const k=Math.max(0,Math.min(.24,40/duration,reserve>0?(cap-avg)/reserve:0));
    const cruise=(avg-k*(v0+v1)/2)/(1-k);
    const ramp=(s:number,v:number)=>s*(v+(cruise-v)*s/(2*k));
    const travel=u<k?ramp(u,v0):u>1-k?avg-ramp(1-u,v1):cruise*(u-k/2)+v0*k/2;
    const speed=u<k?v0+(cruise-v0)*u/k:u>1-k?v1+(cruise-v1)*(1-u)/k:cruise;
    return {front:a.at+slot.dir*duration*travel,speed,limit:a.limit};
  }
}

// One physical location per KA. The second DDT projection is for 3D only.
export function scheduledExpress(seconds:number,onlyIds?:Set<string>){
  const result=[];
  const seen=new Set<string>();
  for(const slot of [...bogorRuns,...canonical]){
    if(seen.has(slot.id))continue;
    if(onlyIds&&!onlyIds.has(slot.id))continue;
    const p=position(slot,seconds);
    if(!p)continue;
    const bogor=slot.points.some(point=>point.at<0);
    if(bogor&&p.front>south[7].z)continue;
    if(!bogor&&slot.points.some(point=>point.at===c[13].z-107)&&p.front>c[13].z-107)continue;
    seen.add(slot.id);
    result.push({...p,line:bogor?false as const:'cikarang' as const,id:slot.id,end:slot.end,relation:slot.relation,dir:slot.dir,stock:slot.stock,length:slot.length});
  }
  return result;
}

export function intercityX(z:number,dir:number){
  const x=dir>0?trainX:parallelX(z);
  if(!isLoop){
    // Follow the same south turnout profile as the outer Gambir tracks.
    const d=z-gambir.z;
    if(d>185||d< -281)return x;
    const t=Math.min(111,185-d,281+d),r=t/21,f=(t-21)/90;
    const spread=t<=21?1.07*(.35*r+.65*r*r):1.07+(islandPitch-1.07)*f*(2-f);
    return x-dir*spread;
  }
  // The Senen express stays on the two northern rails while the KRL
  // traverses the crossover. Express offsets are relative to the KRL.
  if(z>=c[26].z-390&&z<c[26].z-105){
    const {inbound,north,outer}=jatiRoutes(c[26].z-105-z);
    return trainX+inbound-(dir>0?north:outer);
  }
  if(z>=c[11].z&&z<c[11].z+280){
    const {expressIn,expressOut}=jatiRoutes(z-c[11].z);
    return dir>0?expressOut:expressIn;
  }
  const s=loopSection(z);
  const radial=(side:number)=>{
    const lanes=side<0?s.runningRight:s.runningLeft;
    const k=dir===-side?1:0;
    if(!lanes.length)return x;
    const lane=lanes[k]??lanes[0];
    if(k===1)return lane;
    // Inner DDT rail connects across the other lead outside the platform.
    const enter=side<0?c[5]:c[26],leave=side<0?c[11]:c[32];
    const t=ease(z-enter.z,-379,-269)*(1-ease(z-leave.z,164,269));
    return lane+(x-(side<0?trainX:s.other))*(1-t);
  };
  if(z>=c[5].z-390&&z<c[11].z+280)return radial(-1);
  if(z>=c[26].z-390&&z<c[32].z+280)return radial(1);
  // Outer platform tracks at the termini. The KRL pair stays clear.
  if(Math.abs(z-c[22].z)<390||z<c[0].z+280||z>c[37].z-390){
    return (dir>0?s.rightTracks:s.leftTracks)[0]??x;
  }
  return x;
}

export function intercityTraffic(seconds:number,dir:number,focus:number,commuters:Service[]=[],player=focus){
  if(west||isPriuk)return [];
  const out:Service[]=[];
  for(const slot of isLoop?loopRuns:bogorRuns){
    const movement=position(slot,seconds);
    if(!movement)continue;
    const {front,speed,limit}=movement;
    const center=front-slot.dir*slot.length/2;
    // Stream as soon as either end is in range. A long consist can
    // already have its leading cab in view when its centre is still far away.
    if(Math.abs(center-focus)>580+slot.length/2)continue;
    const lateral=intercityX(front,slot.dir);
    const independent=Math.abs(lateral-(slot.dir>0?trainX:parallelX(front)))>3.3;
    // On shared tracks, leave the player's occupied block clear. A free
    // camera has no player footprint. The independent DDT pair can overtake.
    if(slot.dir===dir&&Number.isFinite(player)){
      const gap=(front-player)*dir;
      if(gap<slot.length+65&&gap> -trainLength-65){
        const tail=front-dir*slot.length;
        const lo=Math.min(front,tail),hi=Math.max(front,tail);
        if(!isLoop||!independent||!((lo>c[5].z-190&&hi<c[11].z+74)||
          (lo>c[26].z-181&&hi<c[32].z+75)))continue;
      }
    }
    // Interpolated passing times can overlap on the shared line. Don't
    // draw a second train through a consist already occupying its path.
    const conflict=(other:Service)=>{
      if(other.dir!==slot.dir)return false;
      const lead=(other.front-front)*slot.dir;
      const length=other.length??trainLength;
      if(lead>length+12||lead< -slot.length-12)return false;
      const z=lead<0?other.front:front;
      return other.stock||Math.abs(intercityX(z,slot.dir)-(slot.dir>0?trainX:parallelX(z)))<3.3;
    };
    if(commuters.some(conflict)||out.some(conflict))continue;
    out.push({id:slot.id,end:slot.end,relation:slot.relation,dir:slot.dir,front,speed,limit,dispatch:movement.dispatch,stock:slot.stock,length:slot.length,
      right:(lateral-(dir>0?trainX:parallelX(front)))*dir<0,independent});
  }
  return out;
}
