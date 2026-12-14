import {Vector3} from 'three';
import {azimuth,locationAt} from './geometry';
import {stops,passes,isLoop} from './line';
import {crossings,type Movement} from './crossings';
import type {Driving} from './driving';

export function northAngle(dx:number,dz:number){
  return Math.PI+Math.atan2(dx,dz)+azimuth;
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
    const metres= Math.max(8,Math.min(27,Math.abs(run.remaining)/47));
    locationAt(z,center);
    locationAt(z+dir*15,heading).sub(locationAt(z-dir*15,point));heading.y=0;heading.normalize();
    const project=(at:number)=>{
      locationAt(at,point).sub(center);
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
    for(let n=-160;n<=160;n+=32){
      c.beginPath();c.moveTo(n,-160);c.lineTo(n,160);c.moveTo(-160,n);c.lineTo(160,n);c.stroke();
    }
    c.restore();
    c.save();
    c.beginPath();c.rect(0,24,198,124);c.clip();
    path(lo,hi,ink,8);path(lo,hi,'#a6bbd2',3);
    path(z,dir>0?hi:lo,isLoop?blue:'#ff7882',4);
    for(const gate of crossings()){
      if(gate.z<lo||gate.z>hi)continue;
      const [x,y]=project(gate.z);
      c.strokeStyle=gold;c.lineWidth=2;c.beginPath();c.moveTo(x-5,y-2);c.lineTo(x+5,y+2);c.stroke();
    }
    for(const stop of stops){
      if(stop.z<lo||stop.z>hi)continue;
      const [x,y]=project(stop.z);
      dot(x,y,4.6,passes(stop,dir)?ink:'#ffffff',ink);
      if(Math.hypot(x-ox,y-oy)<17||y<29||y>135)continue;
      c.font='bold 11px Bahnschrift, sans-serif';c.textAlign=x<99?'left':'right';
      const tx=x+(x<99?9:-9);
      c.lineWidth=3;c.strokeStyle=ink;c.strokeText(stop.name,tx,y+4,84);
      c.fillStyle='white';c.fillText(stop.name,tx,y+4,84);
    }
    for(const train of traffic){
      const [x,y]=project(train.front);
      dot(x+(train.right?7:-7),y,train.stock?4.5:3.6,train.stock?'#ff8d51':gold,ink);
    }
    dot(ox,oy,13,'#2e94ff88','#9cdbff60');
    c.beginPath();c.moveTo(ox,oy-11);c.lineTo(ox+7,oy+7);c.lineTo(ox,oy+4);c.lineTo(ox-7,oy+7);c.closePath();
    c.fillStyle='#fff';c.fill();c.lineWidth=1.7;c.strokeStyle=ink;c.stroke();
    c.restore();
    c.shadowColor='#00132b';c.shadowBlur=5;
    c.font='bold 12px Bahnschrift, sans-serif';c.textAlign='left';c.fillStyle=blue;c.fillText(run.target.code,9,16);
    c.fillStyle='white';c.fillText(run.target.name,42,16,146);
    c.strokeStyle='#fff';c.lineWidth=1.3;c.beginPath();c.moveTo(10,133);c.lineTo(10,136);c.lineTo(10+250/metres,136);c.lineTo(10+250/metres,133);c.stroke();
    c.font='11px Bahnschrift, sans-serif';c.fillText('250 m',10,129);
    c.textAlign='center';c.fillText('N',179,139);
    c.save();c.translate(179,117);c.rotate(north);
    c.beginPath();c.moveTo(0,-9);c.lineTo(4,6);c.lineTo(0,3);c.lineTo(-4,6);c.closePath();c.fillStyle=gold;c.fill();c.restore();
  };
}
