import timetable from './timetable-airport.json';
import {itinerary,loopStops as c,westStops,type LineChoice} from './line';

// DJKA KP 116/2026 table 17. One six-car set reverses at Duri, where
// the same working changes number. Only simulate on mapped track (to BPR).
const south=itinerary(false),west=westStops.tangerang;
export const airportLength=120;
export const interchangeZ=c[13].z-100;
const duri=c[17].z-52.5;
type Call={z:number;arr:number;dep:number};
type Leg={id:string;line:LineChoice;dir:number;calls:Call[];end:string};
const legs:Leg[]=[];
for(let i=0;i<timetable.length;i++){
  const row=timetable[i],{from,to,times}=row;
  const end=from==='DU'?to:timetable[i+1].to;
  const name=end==='BOO'?'Bogor':end==='MRI'?'Manggarai':'Bandara Soekarno-Hatta';
  const inbound=from==='BST'||from==='DU'&&to!=='BST';
  const dir=inbound?-1:1;
  const at=(j:number)=>times[inbound?times.length-1-j:j];
  const call=(z:number,a:number,b=a):Call=>({z,arr:Math.min(a,b),dep:Math.max(a,b)});
  function leg(line:LineChoice,sign:number,calls:Call[]){
    if(inbound)calls.reverse();
    legs.push({id:'KA '+row.id,line,dir:sign*dir,calls,end:name});
  }
  if(to==='BST'||from==='BST'){
    leg('tangerang',1,[call(west[0].z-52.5,at(0)),call(west[5].z-52.5,at(1),at(2)),
      call(west[8].z-52.5,at(3),at(4))]);
    continue;
  }
  const bogor=from==='BOO'||to==='BOO';
  const mri=at(bogor?10:0),thb=at(bogor?11:1),du=at(bogor?12:2);
  if(bogor){
    leg(false,-1,[23,22,21,20,19,18,16,12].map((j,k)=>{
      const t=k>5?k+1:k;
      return call(south[j].z-52.5,at(t),at(t+(j===18?1:0)));
    }).concat(call(50,at(9))));
  }
  // SUDB is listed as a stop without seconds. Interpolate its dwell
  // within the published Manggarai – Tanah Abang interval.
  const sudb=Math.round(mri+(thb-mri)*.62);
  leg('cikarang',1,[call(interchangeZ-50,mri,bogor?at(9):mri-dir*180),
    call(c[15].z-52.5,sudb-30,sudb+30),call(c[16].z-52.5,thb),call(duri,du,du+180*dir)]);
}
export function scheduledAirport(seconds:number,onlyIds?:Set<string>){
  const t=seconds%86400,result=[];
  for(const {id,end,line,dir,calls} of legs){
    if(onlyIds&&!onlyIds.has(id))continue;
    if(t<calls[0].arr||t>=calls.at(-1)!.dep)continue;
    for(let i=0;i<calls.length;i++){
      const b=calls[i];
      if(t>b.dep)continue;
      let z=b.z,speed=0;
      if(t<b.arr){
        const a=calls[i-1],dt=b.arr-a.dep,u=(t-a.dep)/dt;
        const r=Math.min(.19,30/dt),dist=b.z-a.z;
        const start=i===1||a.dep>a.arr?r:0,stop=i===calls.length-1||b.dep>b.arr?r:0;
        const v=dist/(1-(start+stop)/2);
        z=a.z+v*(u<start?u*u/(2*start):u>1-stop?1-(start+stop)/2-(1-u)**2/(2*stop):u-start/2);
        speed=Math.abs(v/dt)*(u<start?u/start:u>1-stop?(1-u)/stop:1);
      }
      result.push({id,line,end,dir,front:z+dir*airportLength/2,speed,length:airportLength,airport:true});
      break;
    }
  }
  return result;
}
