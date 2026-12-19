import {intercityTraffic,scheduledExpress,type Service} from './intercity';
import {scheduledAirport} from './airport';
import {lane,trainPoint} from './railPosition';
import {stops, marker, gambir,itinerary,passes,trainLength,type LineChoice} from './line';
import data from './timetable.json';
import namboData from './timetable-nambo.json';
import {branchStart,mirrorZ,returnJoin} from './layout';
import {mode,roads,trunk,physical,roadX,spansRoad,type Road} from './dispatch';
import workings from './traffic-cikarang.json';
import priukData from './timetable-priuk.json';
import loopData from './timetable-cikarang.json';
import rangkas from './timetable-rangkas.json';
import tangerang from './timetable-tangerang.json';
import {west,isWest,isPriuk,isLoop,currentLine,isNambo} from './line';
type Trip={id:string;start:number;end:string;dir:number;times:number[];dwell:Record<number,number|undefined>;pass?:number};
const westernTrips:{rangkas:Trip[];tangerang:Trip[]}={rangkas,tangerang};
// Short workings via Manggarai are separate from the linked full loops.
// Do not add their mirrored NPC projections to the departure picker.
const loopChoices:Trip[]=[...loopData,...workings.filter(t=>Number(t.id)<5500)];

export function clockLabel(seconds:number){
  const time=Math.floor(seconds/60)%1440;
  return String(Math.floor(time/60)).padStart(2,'0')+':'+String(time%60).padStart(2,'0');
}
export function departures(from:number,to:number,branch=currentLine()){
  const dir=Math.sign(to-from);
  if(branch==='priuk'&&dir>0&&(from===3||to===3))return [];
  return (isWest(branch)?westernTrips[branch]:branch==='priuk'?priukData:branch==='cikarang'?loopChoices:branch?namboData:data).flatMap(t=>{
    const i=(from-t.start)*dir,j=(to-t.start)*dir;
    if(dir!==t.dir||i<0||j>=t.times.length)return [];
    return [{id:t.id,time:Math.round(t.times[i]*60),end:t.end}];
  }).sort((a,b)=>a.time-b.time);
}

// Timetable resolution is one minute. Reserve part of each interval
// for the platform stop and blend acceleration and braking into the run.
export function servicePosition(t:Trip,seconds:number,line=currentLine(),stations=stops){
  const times=t.times,n=times.length;
  const at=(i:number)=>marker(stations[t.start+t.dir*i],t.dir);
  const now=seconds%86400;
  const clock=now<3*3600?now+86400:now;
  if(clock<(times[0]-(t.dwell[0]??.5))*60||clock>times[n-1]*60+30)return;
  if(clock<=times[0]*60)return at(0);
  for(let i=1;i<n;i++){
    const end=times[i]*60;
    if(clock>end)continue;
    const start=times[i-1]*60, interval=end-start;
    const metres=Math.abs(at(i)-at(i-1));
    const minimum=metres*3.6/speedLimit((at(i)+at(i-1))*.5,t.dir,t.id,line,stations);
    // 55xx services run through Pasar Senen. Use its published pass time
    // without a stop or a braking ramp at the platform.
    if((line==='cikarang'||line==='priuk')&&t.dir===1){
      const index=line==='priuk'?3:22;
      const pass=t.times[index-t.start]*60;
      const mid=marker(stations[index],1);
      if(t.start+i===index)return at(i-1)+(mid-at(i-1))*(clock-start)/(pass-start);
      if(t.start+i===index+1)return mid+(at(i)-mid)*(clock-pass)/(end-pass);
    }
    const passTime=(t.pass??0)*60;
    const freeTime=passTime>start&&passTime<end?
      end-passTime-Math.abs(at(i)-marker(gambir,t.dir))*3.6/lineLimit:interval-minimum;
    const dwell=t.dwell[i]!==undefined?t.dwell[i]!*60:i===n-1?0:Math.max(0,Math.min(20,interval*.14,freeTime-5));
    const arrival=end-dwell;
    if(clock>=arrival)return at(i);
    const a=at(i-1),b=at(i);
    // Match velocity across the published fly-through time. Shorten
    // the acceleration ramps if the cruise speed would exceed line speed.
    if(t.pass&&start<t.pass*60&&t.pass*60<arrival){
      const pass=t.pass*60,mid=marker(gambir,t.dir);
      const v=t.dir*Math.min(lineLimit/3.6,Math.abs((mid-a)/(pass-start)),Math.abs((b-mid)/(arrival-pass)));
      const before=clock<pass;
      const duration=before?pass-start:arrival-pass;
      const u=(clock-(before?start:pass))/duration;
      const avg=(before?mid-a:b-mid)/duration;
      const gap=(lineLimit/3.6-Math.abs(avg))/(lineLimit/3.6-Math.abs(v)*.5);
      const k=Math.max(.001,Math.min(.2,gap*.99));
      const cruise=(avg-v*k/2)/(1-k);
      const v0=before?0:v,v1=before?v:0;
      const ramp=(t:number,initial:number)=>t*initial+t*t*(cruise-initial)/(2*k);
      const distance=u<k?ramp(u,v0):u>1-k?avg-ramp(1-u,v1):cruise*(u-k/2)+v0*k/2;
      return (before?a:mid)+duration*distance;
    }
    const u=(clock-start)/(arrival-start),k=Math.max(.001,Math.min(.17,1-minimum/(arrival-start)));
    const f=u<k?u*u/(2*k):u>1-k?1-k-(1-u)**2/(2*k):u-k/2;
    return a+(b-a)*f/(1-k);
  }
  return at(n-1);
}

// JNG–CKR is one physical railway visited twice along the loop. Project
// each short working onto the corresponding stations on the other leg,
// preserving actual departure times rather than copying train frequencies.
const loopTraffic:Trip[]=[];
for(const trip of workings as Trip[]){
  loopTraffic.push(trip);
  const indices=trip.times.map((_,i)=>i).filter(i=>{
    const station=trip.start+trip.dir*i;
    return station<=11||station>=26;
  });
  if(indices.length<2)continue;
  const first=indices[0],last=indices.at(-1)!;
  const dwell:Trip['dwell']={};
  for(const i of indices)if(trip.dwell[i])dwell[i-first]=trip.dwell[i];
  loopTraffic.push({...trip,start:37-(trip.start+first*trip.dir),dir:-trip.dir,
    times:trip.times.slice(first,last+1),dwell});
}

const tables=new Map<LineChoice,Trip[]>([[false,data],[true,namboData],['cikarang',workings],
  ['priuk',priukData],['rangkas',rangkas],['tangerang',tangerang]]);
// Merge transfer platforms by physical name. B23 and B24 are reused on
// the Nambo branch, and a Cikarang loop can visit the same station twice.
const calls=new Map<string,number[]>();
export function stationCalls(name:string){
  if(!calls.size){
    for(const [line,trips] of tables){
      const stations=itinerary(line);
      for(const trip of trips){
        if(typeof line==='boolean'&&line!==(trip.end==='Nambo'||Number(trip.id)>=1500&&Number(trip.id)<1600))continue;
        trip.times.forEach((minutes,i)=>{
          const stop=stations[trip.start+trip.dir*i];
          if(!stop||passes(stop,trip.dir))return;
          if(!calls.has(stop.name))calls.set(stop.name,[]);
          const seconds=Math.round(minutes*60);
          calls.get(stop.name)!.push(seconds<10800?seconds+86400:seconds);
        });
      }
    }
    for(const times of calls.values())times.sort((a,b)=>a-b);
  }
  return calls.get(name);
}
type Visit={trip:Trip;road:Road;start:number;end:number;fixed?:boolean};
const reservations=new Map<Trip,Visit[]>();
let committed=new Map<Visit,boolean>(),previousTime=-Infinity;
export function resetReservations(){committed.clear();previousTime=-Infinity}
// A fixed service blocks a platform only if it uses that rail, not a parallel DDT track.
function fixedConflict(v:Visit){
  if(v.fixed!==undefined)return v.fixed;
  const r=v.road;
  for(let time=v.start;time<=v.end;time+=5){
    for(const t of [...scheduledExpress(time),...scheduledAirport(time)]){
      if(trunk(t.line,r.z)!==r.line)continue;
      for(let d=0;d<=t.length;d+=25){
        const z=t.front-t.dir*d,p=physical(t.line,z,t.dir);
        if(p.z<r.z-160||p.z>r.z+55)continue;
        const actual=trainPoint(t,z);
        if(actual.distanceToSquared(lane(r.line,p.z,roadX(r,p.z),actual.clone()))<3.35**2)return v.fixed=true;
      }
    }
  }
  return v.fixed=false;
}
function reserve(){
  for(const [line,trips] of tables)for(const trip of trips){
    if(typeof line==='boolean'&&line!==(trip.end==='Nambo'||Number(trip.id)>=1500&&Number(trip.id)<1600))continue;
    const list=itinerary(line);
    trip.times.forEach((min,i)=>{
      const s=list[trip.start+trip.dir*i];if(!s||passes(s,trip.dir)||trip.dwell[i]===0&&i>0&&i<trip.times.length-1)return;
      const at=physical(line,s.z,trip.dir);
      // Mirror the platform centre, not the directional stopping board (105 m apart).
      const r=roads.find(v=>v.dir===at.dir&&v.line===trunk(line,at.z)&&v.name===s.name&&Math.abs(v.z-at.z)<=106);if(!r)return;
      const mirrored=line==='cikarang'&&s.z>=returnJoin;
      const entry=r.dir>0?r.a:r.b,exit=r.dir>0?r.b:r.a;
      function crossing(x:number,lo:number,hi:number){
        const target=mirrored?mirrorZ(x):x;
        for(let j=0;j<13;j++){
          const mid=(lo+hi)/2,pos=servicePosition(trip,mid,line,list);
          if(pos!==undefined&&(pos-target)*trip.dir<0)lo=mid;else hi=mid;
        }
        return hi;
      }
      const start=i?crossing(entry,trip.times[i-1]*60,min*60):(min-(trip.dwell[0]??.5))*60;
      const end=i===trip.times.length-1?min*60+30:crossing(exit+r.dir*trainLength,min*60,trip.times[i+1]*60);
      if(!reservations.has(trip))reservations.set(trip,[]);
      reservations.get(trip)!.push({trip,road:r,start,end});
    });
  }
}
export function scheduledCommuters(seconds:number,except?:string){
  if(!reservations.size)reserve();
  if(seconds<previousTime||seconds-previousTime>86400)resetReservations();
  previousTime=seconds;
  const seen=new Set<string>(),services:import('./railPosition').Movement[]=[];
  const active=new Map<Visit,typeof services[number]>();
  for(const [line,trips] of tables){
    const stations=itinerary(line);
    for(const trip of trips){
      if(seen.has(trip.id)||trip.id===except)continue;
      // Each southern timetable also contains shortened projections of
      // the other branch. Only use the complete, original working.
      if(typeof line==='boolean'&&line!==(trip.end==='Nambo'||Number(trip.id)>=1500&&Number(trip.id)<1600))continue;
      const front=servicePosition(trip,seconds,line,stations);
      if(front===undefined)continue;
      seen.add(trip.id);
      const next=servicePosition(trip,seconds+.5,line,stations)??front;
      const train={line,id:'KA '+trip.id,end:trip.end,dir:trip.dir,front,speed:Math.abs(next-front)*2};
      services.push(train);
      for(const v of reservations.get(trip)??[])if(spansRoad(v.road,train))active.set(v,train);
    }
  }
  const next=new Map<Visit,boolean>(),busy=new Set<Road>();
  for(const [v,branch] of committed)if(active.has(v)&&branch)busy.add(v.road);
  for(const [v,t] of [...active].sort(([a],[b])=>a.start-b.start)){
    const r=v.road;
    const branch=committed.get(v)??(mode(r)!=='main'&&!busy.has(r)&&!fixedConflict(v));
    if(branch){busy.add(r);t.road=r}
    next.set(v,branch);
  }
  committed=next;
  return services;
}

export function approaching(seconds:number,dir:number,viewZ:number,player=viewZ){
  const traffic:Service[]=[];
  for(const trip of west?westernTrips[west]:isPriuk?priukData:isLoop?loopTraffic:isNambo?namboData:data){
    if(trip.dir===dir)continue;
    const front=servicePosition(trip,seconds);
    if(front===undefined)continue;
    const center=front-79*trip.dir;
    // Avoid head-on encounters when the player runs off timetable.
    if(west==='tangerang'&&viewZ<stops[0].z+405&&center<stops[0].z+280)continue;
    if(isNambo&&center>branchStart-210&&!(center>stops[22].z-93&&center<stops[22].z-5))continue;
    if(Math.abs(center-viewZ)>=580+79)continue;
    // A truncated projection may dwell alongside its connecting service.
    if(isLoop&&traffic.some(t=>Math.abs(t.front-front)<169))continue;
    traffic.push({id:trip.id,end:trip.end,front,dir:trip.dir});
  }
  traffic.push(...intercityTraffic(seconds,dir,viewZ,traffic,player));
  return traffic;
}

// GAPEKA Jawa 2026, Commuter Line Bogor. 0 at a terminus is the
// end of service, not a speed restriction on the preceding section.
export const lineLimit=80;
// KP DJKA 116/2026, service pairs 5505/5506 and 6001/6002.
// Each row is the speed OUT of its station. Opposite tracks can differ,
// notably the eastbound exit from Bekasi on both projections of the DDT.
export function speedLimit(z:number,dir=1,service='',line=currentLine(),stations=stops){
  const west=isWest(line)?line:null,isLoop=line==='cikarang',isPriuk=line==='priuk',isNambo=line===true;
  if(west==='rangkas'){
    if(service==='1615'&&dir<0&&z<=marker(stations[11],dir)&&z>marker(stations[10],dir))return 80;
    return 70;
  }
  if(west==='tangerang'){
    const batuceper=marker(stations[8],dir);
    return (dir>0?z>=batuceper:z>batuceper)?75:90;
  }
  if(isPriuk)return 40;
  if(!isLoop){
    if(!isNambo)return lineLimit;
    const citayam=marker(stations[20],dir);
    return (dir>0?z>=citayam:z>citayam)?70:lineLimit;
  }
  const at=(i:number)=>marker(stations[i],dir);
  if(dir>0?z>=at(32)&&z<at(33):z<=at(5)&&z>at(4))return 60;
  const before=(i:number)=>dir>0?z<at(i):z<=at(i);
  if(before(11)||!before(26))return service==='5002'&&dir===(before(11)?-1:1)?95:90;
  if(before(13))return 60;
  if(before(16))return 70;
  if(before(17))return 80;
  if(before(19))return 50;
  return 70;
}
