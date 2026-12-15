import * as network from '../src/line';
import * as g from '../src/geometry';
import {platforms,parallelX,layout,loopSection} from '../src/layout';
import {northAngle,routeMap} from '../src/minimap';
import {Driving} from '../src/driving';
import {crossings,closure} from '../src/crossings';
import {intercityX} from '../src/intercity';
import {departures,speedLimit,approaching} from '../src/operations';

export function checkLoop(){
    network.selectLine(false);
    for(const dir of [-1,1])if(speedLimit((network.stops[0].z+network.stops[1].z)/2,dir)!==80)throw Error('JAKK–JAY');
    network.selectLine(true);
    for(const dir of [-1,1]){
      const z=network.marker(network.stops[20],dir);
      if(speedLimit(z-1,dir)!==80||speedLimit(z+1,dir)!==70)throw Error('Citayam boundary');
    }
    network.selectLine('cikarang');
    const {stops}=network;
    const fast=new Driving(13,0,4*3600+10*60);
    fast.distance=stops[10].z-network.noseZ;
    if(fast.service!=='5002'||fast.limit!==95)throw Error('KA 5002 at Klender');
    fast.distance=(stops[5].z+stops[4].z)/2-network.noseZ;
    if(Number(fast.limit)!==60)throw Error('KA 5002 at Bekasi');
    for(let i=0;i<37;i++){
      const z=(stops[i].z+stops[i+1].z)/2;
      for(const dir of [-1,1]){
        const expected=i===4&&dir<0||i===32&&dir>0?60:i<11||i>=26?90:i<13?60:i<16?70:i<17?80:i<19?50:70;
        if(speedLimit(z,dir)!==expected)throw Error('Taspat '+i+' '+dir);
      }
    }
    for(let i=0;i<=11;i++){
      const distance=stops[i].z-stops[0].z;
      if(Math.abs(stops[37].z-stops[37-i].z-distance)>.01)throw Error('Unpaired platform '+stops[i].name);
    }
    for(const i of [5,32]){
      const b=stops[i],{rails,numbers}=layout(b),east=i===5?-1:1;
      for(const dir of [-1,1]){
        const x=intercityX(b.z,dir);
        const number=numbers[rails.findIndex(v=>Math.abs(x-v)<.01)];
        if(![2,3].includes(number))throw Error('Bekasi intercity lane '+number);
      }
      const after=(b.z+stops[i+east].z)*.5;
      if(speedLimit(after,east)!==60||speedLimit(after,-east)!==90)throw Error('Bekasi exit limit');
      if(speedLimit(b.z-east*600,east,'5002')!==95)throw Error('KA 5002');
      let meetings=0;
      for(let t=17*3600;t<18*3600;t+=15)if(approaching(t,east,b.z).some(r=>!r.stock))meetings++;
      if(!meetings)throw Error('Missing Bekasi peak traffic');
    }
    // Actual north in the scene after rotation from the East/South survey.
    const sin=Math.sin(g.azimuth),cos=Math.cos(g.azimuth);
    for(const [x,z,expected] of [[sin,-cos,0],[cos,sin,-Math.PI/2],[-sin,cos,Math.PI],[-cos,-sin,Math.PI/2]]){
      if(Math.cos(northAngle(x,z)-expected)<.99999)throw Error('Incorrect compass');
    }
    // Measure the actual ruler against the marker drawn on the same canvas.
    const canvas=document.createElement('canvas');
    canvas.width=396;canvas.height=296;
    const ctx=canvas.getContext('2d')!,draw=routeMap(canvas);
    const dots:number[]=[],line=ctx.lineTo.bind(ctx),arc=ctx.arc.bind(ctx);
    let width=0;
    ctx.lineTo=(x,y)=>{if(y===136)width=x-10;line(x,y)};
    ctx.arc=(x,y,r,a,b,ccw)=>{
      if(r===4.6)dots.push(Math.hypot(x-99,y-94));
      arc(x,y,r,a,b,ccw);
    };
    for(const dir of [-1,1])for(const [distance,unit] of [[75,100],[250,250],[500,500],[1100,1000]]){
      const ride=new Driving(10,10+dir);
      ride.distance+=dir*(ride.remaining-distance);
      dots.length=0;width=0;draw(ride,[]);
      const offset=g.trackPoint(ride.targetZ,dir).sub(g.trackPoint(ride.position,dir));
      const expected=Math.hypot(offset.x,offset.z);
      if(Math.abs(width-42)>.01||!dots.some(r=>Math.abs(r*unit/width-expected)<.01))
        throw Error('Map metres do not match track position '+dir+' '+distance);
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
