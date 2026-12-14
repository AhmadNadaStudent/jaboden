import * as network from '../src/line';
import * as g from '../src/geometry';
import {platforms,parallelX,layout,loopSection} from '../src/layout';
import {northAngle} from '../src/minimap';
import {Driving} from '../src/driving';
import {crossings,closure} from '../src/crossings';
import {departures} from '../src/operations';

export function checkLoop(){
    network.selectLine('cikarang');
    const {stops}=network;
    // Actual north in the scene after rotation from the East/South survey.
    const sin=Math.sin(g.azimuth),cos=Math.cos(g.azimuth);
    for(const [x,z,expected] of [[sin,-cos,0],[cos,sin,-Math.PI/2],[-sin,cos,Math.PI],[-cos,-sin,Math.PI/2]]){
      if(Math.cos(northAngle(x,z)-expected)<.99999)throw Error('Incorrect compass');
    }
    for(const s of stops){
      const cross=loopSection(s.z);
      const rails=[...cross.rightTracks].reverse().concat(network.trainX,cross.other,cross.leftTracks);
      if(rails.length!==layout(s).rails.length||rails.some((x,i)=>Math.abs(x-layout(s).rails[i])>.01))throw Error('Rail mismatch '+s.name);
      for(const x of [network.trainX,parallelX(s.z)]){
        if(!platforms(s).some(p=>Math.abs(Math.abs(p.x-x)-(s.code==='C14'?4.175:4.35))<.01))throw Error('Platform too far '+s.name);
      }
    }
    for(const site of crossings()){
      if(stops.some(s=>site.z>=s.z-173&&site.z<=s.z+70))throw Error('JPL inside station '+site.z);
      if(!closure(site.z,site.z-30,1)||closure(site.z,site.z+380,1))throw Error('Gate timing');
    }
    for(let i=0;i<stops.length;i++)for(let j=0;j<stops.length;j++){
      if(i!==j&&!departures(i,j).length)throw Error('Missing departure '+i+' '+j);
    }
    for(let z=stops[0].z;z<stops.at(-1)!.z;z+=10){
      const m=g.locationAt(z).distanceTo(g.locationAt(z+10));
      if(!Number.isFinite(m)||m<9.7||m>10.2)throw Error('Alignment discontinuity at '+z);
    }
    return [[0,37],[37,0]].map(([from,to])=>{
      const ride=new Driving(from,to);
      const calls=[ride.last.name];
      while(!ride.finished&&calls.length<=39){
        calls.push(ride.target.name);
        ride.setHandle(5);
        for(let i=0;i<22000&&!ride.arrived&&!ride.overrun;i++){
          if(i%2400===0)ride.control('Space');
          if(ride.remaining<=ride.speed**2/2.84)ride.setHandle(-7);
          ride.tick(.02);
        }
        if(!ride.arrived)throw Error('Cannot stop at '+ride.target.name+' '+ride.remaining);
        ride.tick(2);
        if(ride.doorPhase!=='opening'||ride.doorProgress<=0)throw Error('Door opening');
        ride.tick(23);
      }
      return [calls.length,calls.includes('Pasar Senen'),ride.finished];
    });
}
