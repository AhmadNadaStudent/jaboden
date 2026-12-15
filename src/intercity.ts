import table from './timetable-intercity.json';
import {gambir,west,isPriuk,isLoop,itinerary,loopStops,trainX,trainLength} from './line';
import {loopSection,parallelX,islandPitch,ease} from './layout';

export type Stock='NGSS2'|'Mild Steel';
export type Service={
  id:string; end:string; front:number; dir:number;
  stock?:Stock; length?:number; right?:boolean; independent?:boolean;
};
type Point={at:number;arr:number;dep:number;stop:boolean};
type Slot={id:string;end:string;dir:number;stock:Stock;length:number;points:Point[]};
export const locoLength=15.849,coachPitch=20.92;
const south=itinerary(false),c=loopStops;
const bogorRuns:Slot[]=[],loopRuns:Slot[]=[];
// Two visual families, not a guarantee of a specific day's rolling stock.
const stainless=new Set(['Anggrek','Argo Semeru','Bima','Argo Lawu','Argo Dwipangga',
  'Taksaka','Gajayana','Sembrani','Manahan','Purwojaya','Gumarang','Tegal Bahari',
  'Majapahit','Mataram','Parahyangan','Jayabaya','Muria','Gunungjati','Cakrabuana']);
for(const t of table){
  const stock:Stock=stainless.has(t.name)?'NGSS2':'Mild Steel';
  const length=locoLength+coachPitch*(stock==='NGSS2'?11:9);
  const fromGambir=t.terminal==='GMR';
  const times:Record<string,number[]|undefined>=t.times;
  // Order each set of anchors west to east. Both visits to the DDT on
  // the loop project the same timetable onto their own surveyed tracks.
  function add(list:Slot[],eastSign:number,anchors:[string,number][]){
    const dir=t.east?eastSign:-eastSign;
    const points:Point[]=[];
    if(!t.east)anchors.reverse();
    for(const [key,z] of anchors){
      const time=times[key]!;
      const terminal=key===t.terminal;
      const at=terminal?z+(dir===1?65:-160):z;
      points.push({at,arr:time[0],dep:time.at(-1)!,stop:terminal||time.length===2});
    }
    // Allow the whole train to clear a junction before releasing the model.
    const a=points[0],b=points.at(-1)!;
    if(!t.east||anchors[0][0]!==t.terminal)points.unshift({at:a.at-dir*360,arr:a.arr-24,dep:a.arr-24,stop:false});
    else a.arr-=180;
    if(t.east||anchors.at(-1)![0]!==t.terminal)points.push({at:b.at+dir*480,arr:b.dep+32,dep:b.dep+32,stop:false});
    else b.dep+=180;
    list.push({id:'KA '+t.id,end:t.name,dir,stock,length,points});
  }
  if(fromGambir)add(bogorRuns,1,[['GMR',gambir.z],['MRI',south[7].z]]);
  add(loopRuns,-1,[...(fromGambir?[['MRI',c[13].z] as [string,number]]:[]),
    ['JNG',c[11].z],['BKS',c[5].z],['TB',c[3].z],['CKR',c[0].z]]);
  add(loopRuns,1,[...(!fromGambir?[['PSE',c[22].z] as [string,number]]:[]),
    ['JNG',c[26].z],['BKS',c[32].z],['TB',c[34].z],['CKR',c[37].z]]);
}

// Interpolate between actual pass, arrival and departure seconds. Only
// stations with dwell time use acceleration and braking ramps.
function position(slot:Slot,seconds:number){
  const points=slot.points;
  const start=points[0].arr;
  const now=start+((seconds-start)%86400+86400)%86400;
  if(now>points.at(-1)!.dep)return;
  for(let i=0;i<points.length;i++){
    const b=points[i];
    if(now>b.dep)continue;
    if(!i||now>=b.arr)return b.at;
    const a=points[i-1],duration=b.arr-a.dep;
    const u=(now-a.dep)/duration;
    const up=a.stop?Math.min(.31,33/duration):0,down=b.stop?Math.min(.31,40/duration):0;
    const norm=1-(up+down)*.5;
    const p=u<up?u*u/(2*up):u>1-down?norm-(1-u)**2/(2*down):u-up/2;
    return a.at+(b.at-a.at)*p/norm;
  }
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

export function intercityTraffic(seconds:number,dir:number,focus:number,commuters:Service[]=[]){
  if(west||isPriuk)return [];
  const out:Service[]=[];
  for(const slot of isLoop?loopRuns:bogorRuns){
    if(slot.dir===dir&&!isLoop)continue;
    const front=position(slot,seconds);
    if(front===undefined)continue;
    const center=front-slot.dir*slot.length/2;
    // Stream as soon as either end is in range. A long consist can
    // already have its leading cab in view when its centre is still far away.
    if(Math.abs(center-focus)>580+slot.length/2)continue;
    const lateral=intercityX(front,slot.dir);
    const independent=Math.abs(lateral-(slot.dir>0?trainX:parallelX(front)))>3.3;
    // Allow overtaking only when the entire consist is on the separate
    // northern pair, clear of the two shared throats.
    if(slot.dir===dir){
      const tail=front-slot.dir*slot.length;
      const lo=Math.min(front,tail),hi=Math.max(front,tail);
      if(!independent||!((lo>c[5].z-190&&hi<c[11].z+74)||
        (lo>c[26].z-181&&hi<c[32].z+75)))continue;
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
    out.push({id:slot.id,end:slot.end,dir:slot.dir,front,stock:slot.stock,length:slot.length,
      right:(lateral-(dir>0?trainX:parallelX(front)))*dir<0,independent});
  }
  return out;
}
