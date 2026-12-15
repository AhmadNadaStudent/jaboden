import * as network from '../src/line';
import {departures,speedLimit,approaching} from '../src/operations';
import {Driving} from '../src/driving';
import {platforms,loopSection,layout,parallelX} from '../src/layout';
import {locationAt} from '../src/geometry';
import {crossings} from '../src/crossings';

export function checkPriuk(){
    network.selectLine('priuk');
    const {stops}=network;
    if(!network.isPriuk||crossings().length!==2)throw Error('Branch selection');
    for(let z=stops[0].z;z<stops.at(-1).z;z+=10){
      const step=locationAt(z).distanceTo(locationAt(z+10));
      if(step<9.8||step>10.2||!Number.isFinite(step))throw Error('Alignment '+z);
      if(speedLimit(z,1)!==40||speedLimit(z,-1)!==40)throw Error('Limit '+z);
    }
    for(const s of stops){
      const cross=loopSection(s.z);
      const rails=[...cross.rightTracks].reverse().concat(network.trainX,cross.other,cross.leftTracks);
      if(rails.length!==layout(s).rails.length||rails.some((x,i)=>Math.abs(x-layout(s).rails[i])>.01))throw Error('Rail mismatch '+s.name);
      for(const x of [network.trainX,parallelX(s.z)]){
        if(network.passes(s,1)&&x===network.trainX)continue;
        if(!platforms(s).some(p=>Math.abs(Math.abs(p.x-x)-4.35)<.01))throw Error('Platform too far '+s.name);
      }
    }
    return [[0,4],[4,0]].map(([from,to])=>{
      const slots=departures(from,to);
      const ride=new Driving(from,to,slots[0].time),calls=[ride.last.code];
      while(!ride.finished&&calls.length<=5){
        calls.push(ride.target.code);
        ride.setHandle(5);
        for(let i=0;i<30000&&!ride.arrived&&!ride.overrun;i++){
          if(i%2400===0)ride.control('Space');
          if(ride.remaining<=ride.speed**2/2.84)ride.setHandle(-7);
          ride.tick(.02);
        }
        if(!ride.arrived)throw Error('Cannot stop at '+ride.target.name+' '+ride.remaining);
        ride.tick(2);
        if(ride.doorPhase!=='opening'||ride.doorProgress<=0)throw Error('Door cycle');
        ride.tick(23);
      }
      if(!ride.finished)throw Error('No terminal');
      return [calls.join('-'),slots.length,approaching(17*3600,-ride.direction,stops[from].z).length];
    });
}
