import {Vector2,Vector3} from 'three';
import {azimuth,trackPoint,sceneToMap,mirrorZ,returnJoin} from './geometry';
import {running,returnRail} from './railBranches';
import {yardPoint} from './yardRoutes';
import {trunk,roads,roadX,yardRoads} from './dispatch';
import {lane,approach} from './railPosition';
import {currentLine,dukuhOrigin,gambir,isRegional,trainX,stops,passes,west,isPriuk,isLoop,marker,withAlignment,type LineChoice} from './line';
import {crossings,type Movement} from './crossings';
import {corridor,networkLines,scheduledTrains} from './network';
import {parallelX,pairedRanges,branchStart} from './layout';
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
    if(stamp!==second||run!==previous||traffic.length){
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
      const count=Math.ceil(Math.abs(end-start)/(metres<6?10:24));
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
    const here=sceneToMap(new Vector2(center.x,center.z)),axis=new Vector2(heading.x,heading.z).rotateAround(new Vector2(),-azimuth);
    const screen=(x:number,y:number)=>{
      const a=(x-here.x)/metres,b=(y-here.y)/metres;
      return [ox+b*axis.x-a*axis.y,oy-a*axis.x-b*axis.y] as const;
    };
    // Neighbouring lines and other legs of the same loop use the common survey
    // frame, not just the active chainage window. Keep segments crossing the
    // viewport even if both endpoints are off screen.
    const mirLo=active==='cikarang'&&hi>=returnJoin?mirrorZ(hi):Infinity;
    const mirHi=active==='cikarang'&&hi>=returnJoin?mirrorZ(Math.max(lo,returnJoin)):-Infinity;
    const visibleSpans=new Map<LineChoice,[number,number][]>();
    c.beginPath();
    const span=metres*150;
    for(const road of networkLines){
      const v=road.vertices,spans:[number,number][]=[];
      let pen=false;
      for(let i=1;i<v.length;i++){
        const a=v[i-1],b=v[i];
        if(road.id===true&&b.z<branchStart||road.id==='cikarang'&&a.z>returnJoin+160){pen=false;continue}
        if(Math.min(a.x,b.x)>here.x+span||Math.max(a.x,b.x)<here.x-span||
          Math.min(a.y,b.y)>here.y+span||Math.max(a.y,b.y)<here.y-span){pen=false;continue}
        if(spans.at(-1)?.[1]===a.z)spans.at(-1)![1]=b.z;else spans.push([a.z,b.z]);
        const onActive=road===line&&(a.z>=lo&&b.z<=hi||a.z>=mirLo&&b.z<=mirHi);
        if(onActive){pen=false;continue}
        if(!pen)c.moveTo(...screen(a.x,a.y));
        c.lineTo(...screen(b.x,b.y));pen=true;
      }
      if(spans.length)visibleSpans.set(road.id,spans);
    }
    c.strokeStyle='#9da9b9';c.lineWidth=2.6;c.stroke();
    // Real offsets, in the same camera frame as the train markers.
    c.strokeStyle='#adbbcc';c.lineWidth=1.35;
    const traceOn=(id:LineChoice,minZ:number,maxZ:number,a:number,b:number,offset:(z:number)=>number)=>{
      a=Math.max(a,minZ);b=Math.min(b,maxZ);if(b<=a)return;
      const count=Math.ceil((b-a)/(metres<6?7:20));c.beginPath();
      for(let i=0;i<=count;i++){
        const at=a+(b-a)*i/count;
        lane(id,at,offset(at),point).sub(center);
        c.lineTo(ox+(point.z*heading.x-point.x*heading.z)/metres,oy-point.dot(heading)/metres);
      }
      c.stroke();
    };
    const traceCorridor=(id:LineChoice,spans:[number,number][])=>{
      withAlignment(id,()=>{
        const regional=typeof id==='string';
        const seenRoads=new Set<typeof roads[number]>();
        const seenRun=new Set<string>();
        for(const [sa,sb] of spans){
          traceOn(id,sa,sb,sa,sb,()=>trainX);
          for(const [pa,pb] of regional?[[sa,sb]]:pairedRanges)traceOn(id,sa,sb,pa,pb,v=>returnRail(v,parallelX(v),trunk(id,v)));
          for(const r of roads){
            if(r.line!==trunk(id,r.z)||r.a>sb||r.b<sa||seenRoads.has(r))continue;
            seenRoads.add(r);
            if(!yardRoads.includes(r))traceOn(id,sa,sb,r.a,r.b,v=>roadX(r,v));
            else{
              c.beginPath();for(let v=r.a;v<=r.b;v+=5){
                yardPoint(r,v,point).sub(center);c.lineTo(ox+(point.z*heading.x-point.x*heading.z)/metres,oy-point.dot(heading)/metres);
              }c.stroke();
            }
          }
          for(const key of new Set([id,trunk(id,sa)]))for(const p of running.get(key)?.values()??[]){
            if(p.name==='Jalur balik'||trunk(id,p.a)!==key||p.a>sb||p.b<sa)continue;
            const tag=key+':'+p.name+':'+p.a;
            if(seenRun.has(tag))continue;
            seenRun.add(tag);
            traceOn(id,sa,sb,p.a,p.b,p.at);
          }
        }
      });
    };
    if(metres<16){
      for(const [id,spans] of visibleSpans)traceCorridor(id,spans);
      const bogorSpans=visibleSpans.get(false);
      if(bogorSpans?.some(([sa,sb])=>sa<=1170&&sb>=-1170)){
        for(const [airport,a,b] of [[false,-1170,-180],[true,55,1170]] as const){
          for(const d of [1,-1]){
            c.beginPath();
            for(let v=a;v<=b;v+=20){
              approach(v,d,airport,point).sub(center);
              c.lineTo(ox+(point.z*heading.x-point.x*heading.z)/metres,oy-point.dot(heading)/metres);
            }
            c.stroke();
          }
        }
      }
    }else{
      traceCorridor(active,[[lo,hi]]);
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
      const [x,y]=screen(t.p.x,t.p.y);
      if(x<0||y<18||x>198||y>148)continue;
      dot(x,y,3.4,t.airport?'#f3df68':t.stock?'#ff975d':'#63f4ff',ink);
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
