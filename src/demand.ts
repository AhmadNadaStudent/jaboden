import {stationCalls} from './operations';

// Relative weekday demand, not measured passenger counts. The first two
// peaks represent boarding queues at residential and employment centres.
const profiles={
  //              night  early  morning  midday  evening  late
  transfer:       [.07,   .51,    1,      .61,    1,      .41],
  residential:    [.04,   .68,    1,      .34,    .72,    .24],
  office:         [.04,   .29,    .79,    .40,    1,      .37],
  central:        [.06,   .33,    .85,    .62,    .98,    .38],
};
const hubs=new Set(['Manggarai','Tanah Abang','Duri','Jatinegara','Kampung Bandan','Citayam']);
const offices=new Set(['Sudirman','BNI City','Palmerah','Gondangdia','Cikini','Tebet','Cawang','Kebayoran','Karet']);
const central=new Set(['Gambir','Jakarta Kota','Juanda','Sawah Besar','Mangga Besar','Pasar Senen','Bekasi','Bogor','Depok Baru']);
const major=new Set(['Bojong Gede','Cikarang','Tangerang','Rangkasbitung','Parung Panjang','Rawa Buntu','Serpong','Pasar Minggu','Depok','Cilebut','Pondok Cina','Tambun']);
const ramp=(n:number)=>{
  const x=Math.max(0,Math.min(1,n));
  return x*x*(3-2*x);
};
const cache=new Map<string,{time:number,value:number}>();

// The same density drives both the rendered queue and the crowd recording.
// One sample per station per simulation second, including time jumps in /world.
export function passengerDemand(name:string,clock:number){
  const time=Math.floor(((clock%86400)+86400)%86400);
  const cached=cache.get(name);
  if(cached?.time===time)return cached.value;
  const hub=hubs.has(name),office=offices.has(name),city=central.has(name);
  const [night,early,morning,noon,evening,late]=hub?profiles.transfer:office?profiles.office:
    city?profiles.central:profiles.residential;
  const hour=time/3600;
  const h=hour<3?hour+24:hour;
  const advance=office ? .35 : hub||city ? 0 : -.35;
  const curve=night+(early-night)*ramp((h-4)/1.7)
    +(morning-early)*ramp((h-5.7)/(.95+advance))
    +(noon-morning)*ramp((h-7.85-advance)/2.25)
    +(evening-noon)*ramp((h-14.75)/2.25)
    +(late-evening)*ramp((h-18.4-advance)/2.8)
    +(night-late)*ramp((h-21.55)/2.45);
  const times=stationCalls(name);
  const now=h*3600;
  let activity=1;
  if(times?.length){
    let lo=0,hi=times.length;
    while(lo<hi){
      const mid=(lo+hi)>>>1;
      if(times[mid]<=now)lo=mid+1;
      else hi=mid;
    }
    const until=(times[lo]??Infinity)-now;
    const since=now-(times[lo-1]??-Infinity);
    // Queues build before a call, then disperse over the following minute.
    const service=ramp((now-times[0]+1800)/1500)*ramp((times.at(-1)!+900-now)/900);
    const wave=Math.max(ramp(1-until/420),ramp(1-since/80));
    const floor=hub ? .86 : times.length>=100 ? .76 : .51;
    activity=service*(floor+(1-floor)*wave);
  }else{
    // Passing stations such as Gambir have no commuter timetable.
    activity=.62*ramp(h-4)*ramp(25-h);
  }
  const weight=hub||office||city||major.has(name)?1:Math.min(.78,.36+(times?.length??0)*.0022);
  const value=Math.max(0,Math.min(1,curve*activity*weight));
  if(cached){cached.time=time;cached.value=value}
  else cache.set(name,{time,value});
  return value;
}
