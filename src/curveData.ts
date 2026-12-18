import * as T from 'three';
import type {LineChoice} from './line';
import type {Vec3, TransformOverride, CustomObject} from './overrides';

export interface Assembly extends TransformOverride {
  parent?:string;
  id:string;
  members:string[];
  prefab?:string;
}
export interface Prefab {id:string; label:string; parts:CustomObject[]}
export const generators={rail:'Rel',fence:'Pagar',road:'Jalan',river:'Sungai',wire:'LAA',lamps:'Lampu',trees:'Vegetasi',scatter:'Prefab'};
export type Generator=keyof typeof generators;
export type Binding={line:LineChoice;start:number;end:number;key:string;original:Vec3[]};
export type Curve={
  turnout?:[{id:string;index:number},{id:string;index:number}];
  id:string; label:string; type:Generator; points:Vec3[]; handles:(Vec3|null)[];
  bezier:boolean; hidden?:boolean; source?:string[]; bind?:Binding;
  radius:number;bank:number;reverse:boolean;doubleLamp:boolean;
  lampSpacing:number;wireSpacing:number;fenceSpacing:number;
  width:number; height:number; depth:number; spacing:number; offset:number; lanes:number;
  gauge:number; tracks:number; sag:number; seed:number; variation:number; color:string; prefab:string;
  rail:boolean; ballast:boolean; sleepers:boolean; wire:boolean; left:boolean; right:boolean;
  lamps:boolean; sidewalk:boolean; markings:boolean; gapStart:number; gapLength:number;
};
export const uid=()=>globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
export function newCurve(type:Generator,points:Vec3[]):Curve{
  return {id:uid(),type,label:generators[type],points,handles:[],bezier:true,
    radius:0,bank:1.04,reverse:false,doubleLamp:false,lampSpacing:18,wireSpacing:36,fenceSpacing:3,
    width:type==='river'?14:7,height:type==='lamps'||type==='wire'?6:1.5,depth:1.5,
    spacing:({rail:.63,road:6,river:6,fence:3,lamps:18,wire:36,trees:5,scatter:4})[type],
    offset:0,lanes:2,gauge:1.067,tracks:1,sag:.35,seed:42,variation:.3,
    color:({rail:'#a4aaaf',fence:'#9fa8a9',road:'#55565b',river:'#467d83',wire:'#5a5550',trees:'#527444',lamps:'#586872',scatter:'#ffffff'})[type],
    prefab:'',rail:true,ballast:true,sleepers:true,wire:false,left:false,right:false,lamps:false,
    sidewalk:true,markings:true,gapStart:0,gapLength:0};
}

export const vector=(p:Vec3)=>new T.Vector3(...p);
export function tangent(c:Curve,i:number){
  const pts=c.points;
  return c.handles[i]?vector(c.handles[i]!):vector(pts[Math.min(i+1,pts.length-1)]).sub(vector(pts[Math.max(i-1,0)])).multiplyScalar(i&&i<pts.length-1?1/6:1/3);
}
export function cubic(c:Curve,i:number){
  const a=vector(c.points[i]), b=vector(c.points[i+1]);
  return new T.CubicBezierCurve3(a,a.clone().add(tangent(c,i)),b.clone().sub(tangent(c,i+1)),b);
}

// In polyline mode let an artist specify the radius of circular fillets in metres.
// Constrain adjacent tangents to half the available chord to avoid reversing a span.
function rounded(points:Vec3[],radius:number,error:number){
  const path=points.map(vector),out=[path[0]];
  function straight(p:T.Vector3){
    const prev=out.at(-1)!;
    const count=Math.ceil(prev.distanceTo(p)/48);
    for(let j=1;j<=count&&out.length<8192;j++)out.push(prev.clone().lerp(p,j/count));
  }
  for(let i=1;i<path.length-1;i++){
    const b=path[i],a=b.clone().sub(path[i-1]),d=path[i+1].clone().sub(b);
    const max=.49*Math.min(a.length(),d.length());
    const angle=a.angleTo(d);
    if(max<.01||angle<.002||angle>Math.PI-.002){straight(b);continue}
    a.normalize();d.normalize();
    const axis=a.clone().cross(d).normalize();
    const r=Math.min(radius,max/Math.tan(angle/2));
    const from=b.clone().addScaledVector(a,-r*Math.tan(angle/2));
    const center=from.clone().addScaledVector(axis.clone().cross(a),r);
    straight(from);
    const segments=Math.ceil(angle/(2*Math.acos(Math.max(0,1-error/r))));
    const delta=from.clone().sub(center);
    for(let j=1;j<=segments&&out.length<8192;j++)out.push(delta.clone().applyAxisAngle(axis,j*angle/segments).add(center));
  }
  straight(path.at(-1)!);
  return out;
}

// Split at the actual curve midpoint. Test both control points so an S-bend
// with a midpoint on its chord cannot pass as straight.
export function polyline(c:Curve,error=.04){
  if(!c.bezier&&c.radius>0)return rounded(c.points,Math.min(c.radius,2000),error);
  const out=[vector(c.points[0])];
  function split(a:T.Vector3,b:T.Vector3,d:T.Vector3,e:T.Vector3,level:number){
    const line=new T.Line3(a,e),p=new T.Vector3();
    if(level>=12||out.length>=8192||a.distanceToSquared(e)<48**2&&
        line.closestPointToPoint(b,true,p).distanceTo(b)<=error&&line.closestPointToPoint(d,true,p).distanceTo(d)<=error){
      if(out.at(-1)!.distanceToSquared(e)>1e-8)out.push(e);
      return;
    }
    const ab=a.clone().lerp(b,.5),bd=b.clone().lerp(d,.5),de=d.clone().lerp(e,.5);
    const l=ab.clone().lerp(bd,.5),r=bd.lerp(de,.5),mid=l.clone().lerp(r,.5);
    split(a,ab,l,mid,level+1);split(mid,r,de,e,level+1);
  }
  for(let i=0;i<c.points.length-1;i++){
    const {v0:a,v1:b,v2:d,v3:e}=cubic(c,i);
    split(a,c.bezier?b:a,c.bezier?d:e,e,0);
  }
  return out;
}

export const validPoint=(p:unknown):p is Vec3=>Array.isArray(p)&&p.length===3&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<1e6);
export function readCurves(input:unknown):Curve[]{
  if(!Array.isArray(input))return [];
  const curves:Curve[]=[];
  for(const c of input){
    if(!c||typeof c.id!=='string'||!Object.hasOwn(generators,c.type)||!Array.isArray(c.points)||c.points.length<2||c.points.length>512||!c.points.every(validPoint))continue;
    if(c.bind&&(!Array.isArray(c.bind.original)||!c.bind.original.every(validPoint)||c.bind.original.length!==c.points.length||
      typeof c.bind.key!=='string'||!Number.isFinite(c.bind.start)||!Number.isFinite(c.bind.end)||c.bind.end<=c.bind.start||c.bind.end-c.bind.start>(c.bind.key.startsWith('lane:')?1000:110)||
      ![true,false,'cikarang','priuk','rangkas','tangerang'].includes(c.bind.line)))continue;
    const curve=newCurve(c.type,c.points);
    for(const k of Object.keys(curve) as (keyof Curve)[]){
      if(typeof curve[k]===typeof c[k]&&typeof c[k]!=='object'&&(typeof c[k]!=='number'||Number.isFinite(c[k])))Object.assign(curve,{[k]:c[k]});
    }
    curve.handles=Array.isArray(c.handles)?c.handles.map((p:unknown)=>validPoint(p)?p:null):[];
    if(c.bind)curve.bind=c.bind;
    if(c.turnout){
      if(c.type!=='rail'||c.bind||!Array.isArray(c.turnout)||c.turnout.length!==2||
        !c.turnout.every((v:{id:string;index:number})=>v&&typeof v.id==='string'&&Number.isInteger(v.index)&&v.index>=0))continue;
      curve.turnout=c.turnout;
    }
    if(c.hidden)curve.hidden=true;
    if(Array.isArray(c.source))curve.source=c.source.filter((k:unknown)=>typeof k==='string');
    curves.push(structuredClone(curve));
  }
  return curves;
}
