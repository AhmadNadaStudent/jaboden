import {Vector3} from 'three';
import {azimuth,trackPoint} from './geometry';
import {currentLine,dukuhOrigin,gambir,isRegional,trainX,stops,passes,west,isPriuk,isLoop,marker} from './line';
import {crossings,type Movement} from './crossings';
import {corridor,networkLines,scheduledTrains} from './network';
import {layout,loopSection,parallelX,pairedRanges,ease} from './layout';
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
  let snapshot:ReturnType<typeof scheduledTrains>=[],stamp=-1,lastDraw=-1;
  return (run:Driving,traffic:Movement[])=>{
    const z=run.position,dir=run.direction;
    const second=Math.floor(run.clock);
    if(run===previous&&lastTarget===run.next&&stamp===second&&
      (Math.abs(last-z)<1&&!traffic.length&&!hadTraffic||Math.abs(lastDraw-run.clock)<.08))return;
    if(stamp!==second||run!==previous){
      snapshot=scheduledTrains(run.clock,run.service);
      stamp=second;
    }
    lastDraw=run.clock;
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
    const active=currentLine(),line=corridor(active);
    const here=line.at(z),axis=line.at(z+dir*16).sub(line.at(z-dir*16)).normalize();
    const screen=(x:number,y:number)=>{
      const a=(x-here.x)/metres,b=(y-here.y)/metres;
      return [ox+b*axis.x-a*axis.y,oy-a*axis.x-b*axis.y] as const;
    };
    // Neighbouring lines use the common survey frame, not the selected
    // route's chainage. Keep segments crossing the viewport even if both
    // endpoints are off screen.
    c.beginPath();
    const span=metres*140;
    for(const road of networkLines){
      if(road===line)continue;
      const v=road.vertices;
      let pen=false;
      for(let i=1;i<v.length;i++){
        const a=v[i-1],b=v[i];
        if(Math.min(a.x,b.x)>here.x+span||Math.max(a.x,b.x)<here.x-span||
          Math.min(a.y,b.y)>here.y+span||Math.max(a.y,b.y)<here.y-span){pen=false;continue}
        if(!pen)c.moveTo(...screen(a.x,a.y));
        c.lineTo(...screen(b.x,b.y));pen=true;
      }
    }
    c.strokeStyle='#9da9b9';c.lineWidth=2.6;c.stroke();
    // A small minimum separation keeps adjacent tracks readable. All
    // distance labels and station centres retain the metric scale.
    c.strokeStyle='#adbbcc';c.lineWidth=1.35;
    let previousPoints=new Map<number,readonly [number,number]>();
    for(let at=lo;at<=hi;at+=metres<6?9:27){
      const [x,y]=project(at),[nx,ny]=project(at+6);
      const len=Math.hypot(nx-x,ny-y)||1;
      const adjacent=parallelX(at);
      let rails:number[];
      if(isRegional){
        const yard=loopSection(at);
        rails=[...yard.rightTracks,trainX,adjacent,...yard.leftTracks];
      }else{
        const stop=stops.find(s=>Math.abs(s.z-at+50)<344);
        rails=pairedRanges.some(([a,b])=>at>=a&&at<=b)?[trainX,adjacent]:[trainX];
        if(stop){
          const fade=1-ease(Math.abs(at-stop.z+50),118,344);
          const xs=stop.code==='B09'?[-trainX,trainX,adjacent,adjacent+2*trainX]:layout(stop).rails;
          for(const u of xs)if(Math.min(Math.abs(u-trainX),Math.abs(u-adjacent))>.2){
            const base=u<trainX?trainX:adjacent;rails.push(base+(u-base)*fade);
          }
        }
      }
      const current=dir>0?trainX:adjacent;
      const next=new Map<number,readonly [number,number]>();
      let left=0,right=0;
      for(const u of rails.sort((a,b)=>Math.abs(a-current)-Math.abs(b-current))){
        if(Math.abs(u-current)<.08)continue;
        const lane=u>current?++left:--right;
        const gap=dir*(u-current)*Math.max(1/metres,.84);
        const p=[x+(ny-y)*gap/len,y-(nx-x)*gap/len] as const;
        const prev=previousPoints.get(lane);
        if(prev){c.beginPath();c.moveTo(...prev);c.lineTo(...p);c.stroke()}
        next.set(lane,p);
      }
      previousPoints=next;
    }
    path(lo,hi,ink,4);path(lo,hi,'#a6bbd2',2);
    const destination=marker(run.finalStop,dir);
    path(z,dir>0?Math.min(hi,destination):Math.max(lo,destination),west==='rangkas'?'#52ecab':west?'#ffc584':isPriuk?'#ff86bc':isLoop?blue:'#ff7882',4);
    for(const gate of crossings()){
      if(gate.z<lo||gate.z>hi)continue;
      const [x,y]=project(gate.z);
      c.strokeStyle=gold;c.lineWidth=2;c.beginPath();c.moveTo(x-5,y-2);c.lineTo(x+5,y+2);c.stroke();
    }
    const landmark=isLoop?{z:dukuhOrigin+948,name:'Karet'}:!isRegional?gambir:undefined;
    if(landmark&&landmark.z>lo&&landmark.z<hi){
      const [x,y]=project(landmark.z);
      dot(x,y,3.2,'#8d9bab',ink);
      if(y>30&&y<122&&Math.hypot(x-ox,y-oy)>18){
        c.font='11px Bahnschrift, sans-serif';c.textAlign=x<99?'right':'left';
        const tx=x+(x<99?-9:9);
        c.lineWidth=3;c.strokeStyle=ink;c.strokeText(landmark.name,tx,y+3);
        c.fillStyle='#cad4e2';c.fillText(landmark.name,tx,y+3);
      }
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
    for(const t of snapshot){
      if(traffic.some(n=>('id' in n)&&(n.id===t.id||'KA '+n.id===t.id)))continue;
      const [x,y]=screen(t.p.x,t.p.y);
      if(x<0||y<18||x>198||y>148||Math.hypot(x-ox,y-oy)<13)continue;
      dot(x,y,3.4,t.airport?'#f3df68':t.stock?'#ff975d':'#63f4ff',ink);
    }
    for(const train of traffic){
      const [x,y]=project(train.front);
      // Pin the marker to chainage, with a side tick for the adjacent line.
      const color=train.stock?'#ff8d51':gold;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+(train.right?8:-8),y);
      c.lineWidth=2.3;c.strokeStyle=color;c.stroke();
      dot(x+(train.right?8:-8),y,train.stock?4.5:3.6,color,ink);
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
