import * as T from 'three';
import {polyline,type Curve} from './curveData';
import {dipoJakk,gudang,works,type Road} from './dispatch';
import {alignmentRevision,linePoint,mapToScene} from './geometry';
import {parallelX} from './layout';
import {withAlignment} from './line';
import {sidings} from './manggarai-yard.json';
import {returnRail,workshopRail} from './railBranches';
import {lane} from './railPosition';

// All points use the same vehicle reference height as linePoint. The map
// frame is east/south in metres relative to Jakarta Kota.
export function yardPosition(e:number,s:number,y:number){
  const p=mapToScene(new T.Vector2(e,s));
  return new T.Vector3(p.x,y,p.y);
}
export function site(e:number,s:number,angle:number){
  const c=Math.cos(angle),t=Math.sin(angle);
  return (u:number,v:number):[number,number]=>[e+u*c-v*t,s+u*t+v*c];
}
export const freightAngle=.38,freightSite=site(206,-423,freightAngle);
export const depotAngle=Math.atan2(-125,440),depotSite=site(1190,-402,depotAngle);
export const freightLevel=-24,depotLevel=-23;

export function measuredPath(curve:Curve){
  const points=polyline(curve,.004),dist=[0];
  for(let i=1;i<points.length;i++)dist.push(dist[i-1]+points[i].distanceTo(points[i-1]));
  const length=dist.at(-1)!;
  function at(s:number,out=new T.Vector3()){
    if(s<=0)return out.copy(points[0]);
    if(s>=length)return out.copy(points.at(-1)!);
    let a=0,b=dist.length-1;
    while(b-a>1){
      const mid=(a+b)>>1;
      if(dist[mid]<s)a=mid;else b=mid;
    }
    return out.lerpVectors(points[a],points[b],(s-dist[a])/(dist[b]-dist[a]));
  }
  return {curve,length,at};
}
export type YardPath=ReturnType<typeof measuredPath>&{
  gap?:(s:number,p:T.Vector3)=>number;
};

// The first few metres share the parent track's sleepers at the switch.
function siding(parent:YardPath,offset:number,path:YardPath):YardPath{
  const other=new T.Vector3();
  path.gap=(s,p)=>s>100?Infinity:parent.at(offset+s,other).distanceTo(p);
  return path;
}

// Resample the construction arcs at even distances before exposing Bezier
// handles. A long straight followed by a short arc must not overshoot a toe.
function surveyed(index:number,label:string,line:Road['line'],...arcs:T.Curve<T.Vector3>[]){
  const path=new T.CurvePath<T.Vector3>();
  arcs.forEach(c=>path.add(c));
  const length=path.getLength(),n=Math.ceil(length/18);
  const points=Array.from({length:n+1},(_,i)=>{
    const p=path.getPoint(i/n);
    if(index===123){
      // Stay level with the rising Priuk line until the last shared
      // bearer, then ease down to the level depot apron.
      const s=length*i/n;
      if(s<190)p.y=T.MathUtils.lerp(linePoint(line,dipoJakk.a+s).y,depotLevel,T.MathUtils.smoothstep(s,75,190));
    }
    return p;
  });
  return measuredPath(workshopRail(index,points,label,line,true));
}
function join(a:T.Vector3,da:T.Vector3,b:T.Vector3,db:T.Vector3,start:number,end=start){
  return new T.CubicBezierCurve3(a,a.clone().addScaledVector(da,start),b.clone().addScaledVector(db,-end),b);
}
function heading(angle:number){
  return yardPosition(Math.cos(angle),Math.sin(angle),0).sub(yardPosition(0,0,0)).normalize();
}
const straight=(a:T.Vector3,b:T.Vector3)=>new T.LineCurve3(a,b);
function entry(r:Road){
  const z=r.dir>0?r.a:r.b;
  const point=(v:number)=>r.dir>0?linePoint(r.line,v):
    lane(r.line,v,withAlignment(r.line,()=>returnRail(v,parallelX(v),r.line)),new T.Vector3());
  const gap=(s:number,p:T.Vector3)=>s>100?Infinity:p.distanceTo(point(z+s*r.dir));
  return {p:point(z),f:point(z+r.dir).sub(point(z-r.dir)).normalize(),gap};
}
function northYards(){
  const d=entry(dipoJakk),g=entry(gudang);
  const depot=(u:number,v=0)=>yardPosition(...depotSite(u,v),depotLevel);
  const freight=(u:number,v=0)=>yardPosition(...freightSite(u,v),freightLevel);
  const neck=yardPosition(550,-192,depotLevel),t=heading(-.43),east=heading(depotAngle);
  const dipo=surveyed(123,'Dipo JAKK · jalur masuk','priuk',
    join(d.p,d.f,neck,t,67),join(neck,t,depot(-457),east,76),straight(depot(-457),depot(0)));
  const storage:YardPath[]=[];
  for(const v of [-18,-12,-6,6,12,18]){
    const i=3+v/6,at=dipo.length-440-Math.abs(v)*7;
    const start=dipo.at(at),dir=dipo.at(at+1).sub(dipo.at(at-1)).normalize();
    const end=v>6?-80:-12;
    storage.push(siding(dipo,at,surveyed(120+i,'Dipo JAKK · '+(i+1),'priuk',
      join(start,dir,depot(-336,v),east,41),straight(depot(-336,v),depot(end,v)))));
  }

  // The freight fan is entirely on the south side of the Angke–Bandan
  // pair. One receiving road branches off the westbound running track.
  const throat=yardPosition(492,-367,freightLevel),west=heading(freightAngle).negate(),axis=heading(-.08).negate();
  const receiving=surveyed(103,'Jakarta Gudang · jalur masuk','cikarang',
    join(g.p,g.f,throat,axis,112),join(throat,axis,freight(56),west,80),
    straight(freight(56),freight(-208)));
  const freightTracks:YardPath[]=[];
  for(const v of [-42,-28,-14,14]){
    const i=3+v/14,at=425-Math.abs(v)*2.8-(v>0?22:0);
    const start=receiving.at(at),dir=receiving.at(at+1).sub(receiving.at(at-1)).normalize();
    freightTracks.push(siding(receiving,at,surveyed(100+i,'Jakarta Gudang · '+(i+1),'cikarang',
      join(start,dir,freight(56,v),west,88),straight(freight(56,v),freight(-208,v)))));
  }
  const branch=receiving.at(270),end=yardPosition(-72,-188,freightLevel);
  freightTracks.push(siding(receiving,270,surveyed(105,'Jakarta Gudang · langsir selatan','cikarang',
    join(branch,receiving.at(271).sub(branch).normalize(),end,heading(-.42).negate(),188,198))));
  return {dipo:{...dipo,gap:d.gap},storage,receiving:{...receiving,gap:g.gap},freightTracks};
}
function workshop(){
  const {p,f}=entry(works);
  const road=measuredPath(workshopRail(25,sidings[25].map(([e,s])=>yardPosition(e,s,-15.7605))));
  const first=road.at(0),dir=road.at(1).sub(first).normalize();
  // Bypass the passenger platforms on the outside of the west entrance.
  const corner=new T.Vector3(-43,-14,-154),t=new T.Vector3(-.18,0,1).normalize();
  const approach=surveyed(42,'Balai Yasa · jalur masuk','cikarang',
    join(p,f,corner,t,89),join(corner,t,first,dir,58,54));
  return {approach,road};
}

let revision=-1,north:ReturnType<typeof northYards>,south:ReturnType<typeof workshop>;
export function yardPaths(){
  if(revision!==alignmentRevision){
    north=northYards();south=workshop();revision=alignmentRevision;
  }
  return {north,south};
}
export function yardPoint(r:Road,z:number,out=new T.Vector3()){
  const {north,south}=yardPaths();
  const fraction=T.MathUtils.clamp((r.dir>0?z-r.a:r.b-z)/(r.b-r.a),0,1);
  if(r===works){
    const d=fraction*(south.approach.length+south.road.length);
    return d<south.approach.length?south.approach.at(d,out):south.road.at(d-south.approach.length,out);
  }
  const path=r===dipoJakk?north.dipo:north.receiving;
  return path.at(fraction*path.length,out);
}
