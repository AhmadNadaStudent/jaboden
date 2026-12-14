import {intercityTraffic,type Service} from './intercity';
import {stops, marker, gambir} from './line';
import data from './timetable.json';
import namboData from './timetable-nambo.json';
import {branchStart} from './layout';
import loopData from './timetable-cikarang.json';
import {isLoop,currentLine,isNambo} from './line';
type Trip={id:string;start:number;end:string;dir:number;times:number[];dwell:Record<number,number|undefined>;pass?:number};



export function clockLabel(seconds:number){
  const time=Math.floor(seconds/60)%1440;
  return String(Math.floor(time/60)).padStart(2,'0')+':'+String(time%60).padStart(2,'0');
}
export function departures(from:number,to:number,branch=currentLine()){
  const dir=Math.sign(to-from);
  return (branch==='cikarang'?loopData:branch?namboData:data).flatMap(t=>{
    const i=(from-t.start)*dir,j=(to-t.start)*dir;
    if(dir!==t.dir||i<0||j>=t.times.length)return [];
    return [{id:t.id,time:t.times[i]*60,end:t.end}];
  }).sort((a,b)=>a.time-b.time);
}

// Timetable resolution is one minute. Reserve part of each interval
// for the platform stop and blend acceleration and braking into the run.
export function servicePosition(t:Trip,seconds:number){
  const times=t.times,n=times.length;
  const at=(i:number)=>marker(stops[t.start+t.dir*i],t.dir);
  const now=seconds%86400;
  const clock=now<3*3600?now+86400:now;
  if(clock<(times[0]-(t.dwell[0]??.5))*60||clock>times[n-1]*60+30)return;
  if(clock<=times[0]*60)return at(0);
  for(let i=1;i<n;i++){
    const end=times[i]*60;
    if(clock>end)continue;
    const start=times[i-1]*60, interval=end-start;
    const metres=Math.abs(at(i)-at(i-1));
    const minimum=metres*3.6/(isLoop?90:lineLimit);
    // 55xx services run through Pasar Senen. Use its published pass time
    // without a stop or a braking ramp at the platform.
    if(isLoop&&t.dir===1){
      const pass=t.times[22-t.start]*60;
      const mid=marker(stops[22],1);
      if(t.start+i===22)return at(i-1)+(mid-at(i-1))*(clock-start)/(pass-start);
      if(t.start+i===23)return mid+(at(i)-mid)*(clock-pass)/(end-pass);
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

export function approaching(seconds:number,dir:number,viewZ:number){
  const traffic:Service[]=[];
  for(const trip of isLoop?loopData:isNambo?namboData:data){
    if(trip.dir===dir)continue;
    const front=servicePosition(trip,seconds);
    if(front===undefined)continue;
    const center=front-79*trip.dir;
    // Avoid head-on encounters when the player runs off timetable.
    if(isNambo&&center>branchStart-210&&!(center>stops[22].z-93&&center<stops[22].z-5))continue;
    if(Math.abs(center-viewZ)<530)traffic.push({id:trip.id,end:trip.end,front,dir:trip.dir});
  }
  traffic.push(...intercityTraffic(seconds,dir,viewZ,traffic));
  return traffic;
}

// GAPEKA Jawa 2026, Commuter Line Bogor. 0 at a terminus is the
// end of service, not a speed restriction on the preceding section.
export const lineLimit=80;
// Section maxima from DJKA 5505/5506, before local operating restrictions.
export const speedLimit=(z:number)=>isLoop?
  z<stops[11].z||z>=stops[26].z?90:z<stops[13].z?60:z<stops[16].z?70:
  z<stops[17].z?80:z<stops[19].z?50:70
  :isNambo&&z>=stops[20].z+175?70:lineLimit;
