import {Vector3} from 'three';
import {azimuth,trackPoint} from './geometry';
import {stops,passes,west,isPriuk,isLoop,marker} from './line';
import {crossings,type Movement} from './crossings';
import type {Driving} from './driving';

export function northAngle(dx:number,dz:number){
  return Math.PI+Math.atan2(dx,dz)+azimuth;
}

// Ruler, grid and projection share one metric transform. Hold a fixed
// scale on open line and ease between zoom levels during the approach.
export function mapScale(remaining:number){
  const distance=Math.abs(remaining);
  const zoom=(lo:number,hi:number)=>{
    const t=Math.min(1,Math.max(0,(distance-lo)/(hi-lo)));
    return t*t*(3-2*t);
  };
  const metres=(100+150*zoom(95,210)+250*zoom(310,480)+500*zoom(700,1040))/42;
  const unit=metres<3.8?100:metres<8.4?250:metres<16.8?500:1000;
  return {metres,unit,step:unit/metres};
}

// Same centreline and chainage as the train. +X points left in cab space.
// Rotate the map with the leading car, independent of the exterior camera.
export function routeMap(canvas:HTMLCanvasElement){
  const c=canvas.getContext('2d')!;
  const point=new Vector3(),center=new Vector3(),heading=new Vector3();
  let last=NaN,lastTarget=-1,previous:Driving|undefined,hadTraffic=false;
  return (run:Driving,traffic:Movement[])=>{
    const z=run.position,dir=run.direction;
    if(run===previous&&lastTarget===run.next&&Math.abs(last-z)<1&&!traffic.length&&!hadTraffic)return;
    lastTarget=run.next;hadTraffic=!!traffic.length;
    previous=run;last=z;
    const ink='#071d41',blue='#65d6ff',gold='#ffc261';
    const ox=99,oy=94;
    const {metres,unit,step}=mapScale(run.remaining);
    trackPoint(z,dir,center);
    trackPoint(z+dir*15,dir,heading).sub(trackPoint(z-dir*15,dir,point));heading.y=0;heading.normalize();
    const project=(at:number)=>{
      trackPoint(at,dir,point).sub(center);
      return [ox+(point.z*heading.x-point.x*heading.z)/metres,oy-point.dot(heading)/metres] as const;
    };
    c.shadowBlur=0;
    c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,198,148);
    c.lineCap='round';c.lineJoin='round';
    const dot=(x:number,y:number,r:number,fill:string,border:string)=>{
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();c.strokeStyle=border;c.lineWidth=1.7;c.stroke();
    };
    const path=(start:number,end:number,color:string,width:number)=>{
      c.beginPath();
      const count=Math.ceil(Math.abs(end-start)/32);
      for(let i=0;i<=count;i++)c.lineTo(...project(start+(end-start)*i/Math.max(1,count)));
      c.lineWidth=width;c.strokeStyle=color;c.stroke();
    };
    const lo=Math.max(stops[0].z-168,z-metres*155),hi=Math.min(stops.at(-1)!.z+68,z+metres*155);
    c.save();c.translate(ox,oy);
    // Project true north (sin azimuth, -cos azimuth) just like a rail
    // point. Canvas angles increase clockwise in screen coordinates.
    const north=northAngle(heading.x,heading.z);
    c.rotate(north);
    c.strokeStyle='#d4f1ff33';c.lineWidth=.7;
    // Anchor the grid to the survey origin, so the train moves across it.
    const east=center.x*Math.cos(azimuth)+center.z*Math.sin(azimuth);
    const south=center.z*Math.cos(azimuth)-center.x*Math.sin(azimuth);
    c.beginPath();
    for(let n=-Math.ceil(150/step)-1;n<=Math.ceil(150/step)+1;n++){
      const x=n*step-(east%unit)/metres,y=n*step-(south%unit)/metres;
      c.moveTo(x,-160);c.lineTo(x,160);c.moveTo(-160,y);c.lineTo(160,y);
    }
    c.stroke();
    c.restore();
    c.save();
    c.beginPath();c.rect(0,24,198,124);c.clip();
    path(lo,hi,ink,8);path(lo,hi,'#a6bbd2',3);
    path(z,dir>0?hi:lo,west==='rangkas'?'#52ecab':west?'#ffc584':isPriuk?'#ff86bc':isLoop?blue:'#ff7882',4);
    for(const gate of crossings()){
      if(gate.z<lo||gate.z>hi)continue;
      const [x,y]=project(gate.z);
      c.strokeStyle=gold;c.lineWidth=2;c.beginPath();c.moveTo(x-5,y-2);c.lineTo(x+5,y+2);c.stroke();
    }
    for(const stop of stops){
      const at=marker(stop,dir);
      if(at<lo||at>hi)continue;
      const [x,y]=project(at);
      dot(x,y,4.6,passes(stop,dir)?ink:'#ffffff',ink);
      if(Math.hypot(x-ox,y-oy)<17||y<29||y>135)continue;
      c.font='bold 11px Bahnschrift, sans-serif';c.textAlign=x<99?'left':'right';
      const tx=x+(x<99?9:-9);
      c.lineWidth=3;c.strokeStyle=ink;c.strokeText(stop.name,tx,y+4,84);
      c.fillStyle='white';c.fillText(stop.name,tx,y+4,84);
    }
    for(const train of traffic){
      const [x,y]=project(train.front);
      // Pin the marker to chainage, with a side tick for the adjacent line.
      const color=train.stock?'#ff8d51':gold;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+(train.right?8:-8),y);
      c.lineWidth=2.3;c.strokeStyle=color;c.stroke();
      dot(x,y,train.stock?4.5:3.6,color,ink);
    }
    dot(ox,oy,13,'#2e94ff88','#9cdbff60');
    c.beginPath();c.moveTo(ox,oy-11);c.lineTo(ox+7,oy+7);c.lineTo(ox,oy+4);c.lineTo(ox-7,oy+7);c.closePath();
    c.fillStyle='#fff';c.fill();c.lineWidth=1.7;c.strokeStyle=ink;c.stroke();
    c.restore();
    c.shadowColor='#00132b';c.shadowBlur=5;
    c.font='bold 12px Bahnschrift, sans-serif';c.textAlign='left';c.fillStyle=blue;c.fillText(run.target.code,9,16);
    c.fillStyle='white';c.fillText(run.target.name,42,16,146);
    c.save();
    c.shadowBlur=0;c.lineCap='butt';c.beginPath();
    c.moveTo(10,136);c.lineTo(10+step,136);
    for(const f of [0,.5,1]){
      const x=10+step*f;
      c.moveTo(x,f===.5?133:131);c.lineTo(x,138);
    }
    c.strokeStyle=ink;c.lineWidth=4;c.stroke();
    c.strokeStyle='white';c.lineWidth=1.8;c.stroke();
    const label=unit===1000?'1 km':unit+' m';
    c.textAlign='center';c.font='bold 12px Bahnschrift, sans-serif';
    c.lineWidth=3;c.strokeStyle=ink;c.strokeText(label,10+step/2,127);c.fillText(label,10+step/2,127);
    c.restore();
    c.textAlign='center';c.fillText('N',179,139);
    c.save();c.translate(179,117);c.rotate(north);
    c.beginPath();c.moveTo(0,-9);c.lineTo(4,6);c.lineTo(0,3);c.lineTo(-4,6);c.closePath();c.fillStyle=gold;c.fill();c.restore();
  };
}
