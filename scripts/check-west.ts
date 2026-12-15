// Vite serves this test into an isolated document. Exercise the production
// alignment, stop markers, physics, doors, crossings and traffic in both directions.
import * as network from '../src/line';
import {departures,speedLimit,approaching} from '../src/operations';
import {Driving} from '../src/driving';
import {platforms,loopSection,layout,parallelX} from '../src/layout';
import {locationAt} from '../src/geometry';
import {crossings} from '../src/crossings';

export function checkWest(){
  const result=[];
  for(const line of ['rangkas','tangerang'] as const){
    network.selectLine(line);
    const {stops,terminus,trainX,marker}=network;
    if(terminus!==(line==='rangkas'?19:10))throw Error('Invalid stop count');
    for(let z=stops[0].z;z<stops.at(-1)!.z;z+=10){
      const step=locationAt(z).distanceTo(locationAt(z+10));
      if(!(step>9.8&&step<10.2))throw Error('Alignment '+z);
    }
    for(const stop of stops){
      const cross=loopSection(stop.z),planned=layout(stop);
      const rails=[...cross.rightTracks].reverse().concat(trainX,cross.other,cross.leftTracks);
      if(rails.length!==planned.rails.length||rails.some((x,i)=>Math.abs(x-planned.rails[i])>.01))throw Error('Rail mismatch '+stop.name);
      for(const x of [trainX,parallelX(stop.z)]){
        if(!platforms(stop).some(p=>Math.abs(Math.abs(p.x-x)-4.35)<.01))throw Error('Platform too far '+stop.name);
      }
      if(crossings().some(p=>p.z>stop.z-174&&p.z<stop.z+70))throw Error('Crossing in platform '+stop.name);
      for(const [i,end] of stops.entries())if(end!==stop&&!departures(i,stops.indexOf(stop)).length)throw Error('Unserved '+stop.name);
    }
    if(line==='tangerang'&&parallelX(stops[0].z)!==trainX)throw Error('Duri must use platform 5');
    if(line==='rangkas'&&speedLimit(stops[10].z,-1,'1615')!==80)throw Error('1615 PRP departure');
    for(const dir of [-1,1]){
      for(const x of network.westData[line].bridges)if(!(x[1]>x[0]))throw Error('Invalid bridge');
      const b=marker(stops[8],dir);
      if(line==='tangerang'&&(speedLimit(b-1,dir)!==90||speedLimit(b+1,dir)!==75))throw Error('Batuceper limit');
      const from=dir>0?0:terminus,to=terminus-from,slots=departures(from,to);
      // The first train out of Tangerang finishes before Duri's first departure.
      const slot=slots.find(t=>t.time>=16*3600)!;
      const ride=new Driving(from,to,slot.time);
      let calls=1,traffic=false;
      while(!ride.finished&&calls<=stops.length){
        const side=ride.doorSide*dir;
        const x=dir===1?trainX:parallelX(ride.target.z);
        if(!platforms(ride.target).some(p=>Math.abs(p.x-x-side*4.35)<.01))throw Error('Door side '+ride.target.name);
        ride.setHandle(5);
        for(let i=0;i<50000&&!ride.arrived&&!ride.overrun;i++){
          if(i%2400===0)ride.control('Space');
          if(i%1000===0&&!traffic)traffic=approaching(ride.clock,dir,ride.position).some(t=>t.dir===-dir&&!t.stock);
          if(ride.remaining<=ride.speed**2/2.84)ride.setHandle(-7);
          ride.tick(.02);
        }
        if(!ride.arrived)throw Error('Cannot stop at '+ride.target.name+' '+ride.remaining);
        ride.tick(2);
        if(ride.doorPhase!=='opening'||ride.doorProgress<=0)throw Error('Door cycle');
        ride.tick(23);
        calls++;
      }
      if(!ride.finished||calls!==stops.length||!traffic)throw Error('Incomplete '+line+' '+dir+' traffic '+traffic);
      result.push({line,dir,calls,trips:slots.length,traffic,barriers:crossings().length});
    }
  }
  network.selectLine(false);
  if(network.currentLine()!==false||network.stops[7].name!=='Manggarai')throw Error('Cannot return to Bogor');
  return result;
}
