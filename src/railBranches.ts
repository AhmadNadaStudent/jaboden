import * as T from 'three';
import {newCurve,cubic,vector,tangent,type Curve} from './curveData';
import {trainX,withAlignment,currentLine,type LineChoice} from './line';
import {pose} from './geometry';

// Lateral coordinates in the moving track frame. Only deltas are authored;
// rebuilding an adjacent main span carries all attached rails along with it.
export const branches=new Map<string,{curve:Curve;owner:string;local:Curve;parallel:boolean}>();
const edits=new Map<string,Curve>();
export const workshopRails=new Map<string,Curve>();
const connected=new Set<string>();
// The Balai Yasa approach joins siding 25 at its far end as well.
const workshopLink='lane:workshop:42';
export const fixedYardPoint=(key:string,i:number,count:number)=>
  (i===0&&connected.has(key))||(key===workshopLink&&i===count-1);
export function currentWorkshopRail(c:Curve){
  const edited=edits.get(c.id);
  if(!edited)return c;
  if(!connected.has(c.id))return edited;
  // Follow the current parent curve, even for previously saved edits.
  const points=[c.points[0],...edited.points.slice(1)];
  if(c.id===workshopLink)points[points.length-1]=c.points.at(-1)!;
  return {...edited,points};
}
export function workshopRail(index:number,points:T.Vector3[],label?:string,line:LineChoice='cikarang',sampled=false){
  const key='lane:workshop:'+index;
  let c=workshopRails.get(key);
  if(sampled)connected.add(key);
  if(!c||sampled){
    const knots=[points[0]];
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],n=sampled?1:Math.max(2,Math.ceil(a.distanceTo(b)/24));
      for(let j=1;j<=n;j++)knots.push(a.clone().lerp(b,j/n));
    }
    c=newCurve('rail',knots.map(p=>p.toArray()));c.id=key;c.label=label??'Balai Yasa · '+(index+1);
    c.bind={key,line,start:0,end:1,original:structuredClone(c.points)};
    workshopRails.set(key,c);
  }
  return currentWorkshopRail(c);
}
export const branchKey=(key:string)=>key.startsWith('lane:');
export function editBranch(key:string,c?:Curve){
  if(c)edits.set(key,c);else edits.delete(key);
}
function frame(z:number,line:LineChoice){return withAlignment(line,()=>pose(z,new T.Matrix4()))}
export function worldBranch(key:string){
  const {curve,local}=branches.get(key)!;
  const b=curve.bind!,step=(b.end-b.start)/(curve.points.length-1);
  const c=structuredClone(curve);
  c.points=local.points.map(([x,,z])=>new T.Vector3(x-trainX,0,0).applyMatrix4(frame(z,b.line)).toArray());
  c.handles=local.points.map(([,,z],i)=>{
    const mat=frame(z,b.line),right=new T.Vector3().setFromMatrixColumn(mat,0);
    return new T.Vector3().setFromMatrixColumn(mat,2).multiplyScalar(step/3).addScaledVector(right,tangent(local,i).x).toArray();
  });
  c.bind!.original=structuredClone(c.points);
  return c;
}
export function projectBranch(c:Curve,i:number,p:T.Vector3,handle:number){
  const b=c.bind!,z=b.start+i*(b.end-b.start)/(c.points.length-1);
  const right=new T.Vector3().setFromMatrixColumn(frame(z,b.line),0);
  const origin=handle?vector(c.points[i]).addScaledVector(tangent(worldBranch(b.key),i),handle):vector(b.original[i]);
  return origin.addScaledVector(right,T.MathUtils.clamp(p.sub(origin).dot(right),-3,3));
}
export function branchPath(owner:string,name:string,a:number,b:number,source:(z:number)=>number,parallel=false){
  const key=`lane:${owner}:${name}:${a}:${b}`;
  let entry=branches.get(key);
  if(!entry){
    const n=Math.max(4,Math.ceil((b-a)/(typeof currentLine()==='string'&&b-a<=110?3:12))),step=(b-a)/n;
    const local=newCurve('rail',Array.from({length:n+1},(_,i)=>[source(a+i*step),0,a+i*step]));
    local.handles=local.points.map(([,,z])=>{
      const lo=Math.max(a,z-.1),hi=Math.min(b,z+.1);
      return [(source(hi)-source(lo))/(hi-lo)*step/3,0,step/3];
    });
    const curve=newCurve('rail',local.points);
    curve.id=key;curve.label=name+' · '+Math.round(a)+' m';
    curve.bind={line:currentLine(),key,start:a,end:b,original:[]};
    entry={owner,local,curve,parallel};branches.set(key,entry);
  }
  const local=structuredClone(entry.local),edit=edits.get(key);
  if(edit&&edit.points.length===local.points.length){
    const base=worldBranch(key);
    for(let i=0;i<local.points.length;i++){
      const mat=frame(local.points[i][2],entry.curve.bind!.line);
      const right=new T.Vector3().setFromMatrixColumn(mat,0);
      local.points[i][0]+=vector(edit.points[i]).sub(vector(edit.bind!.original[i])).dot(right);
      const change=tangent(edit,i).sub(tangent(base,i));
      local.handles[i]![0]+=change.dot(right);
      const h=local.handles[i]!;
      h[2]=T.MathUtils.clamp(h[2]+change.dot(new T.Vector3().setFromMatrixColumn(mat,2)),.001,(b-a)/(local.points.length-1)*.49);
    }
  }
  const arcs=local.points.slice(1).map((_,i)=>cubic(local,i)),v=new T.Vector3();
  const at=(z:number)=>{
    const u=T.MathUtils.clamp((z-a)/(b-a),0,1)*arcs.length,i=Math.min(arcs.length-1,Math.floor(u));
    const arc=arcs[i];let t=u-i;
    // A scaled handle changes the longitudinal parameter, not station chainage.
    if(edit&&t>0&&t<1){
      let lo=0,hi=1;
      for(let n=0;n<16;n++){
        const error=arc.getPoint(t,v).z-z;if(Math.abs(error)<1e-6)break;
        if(error<0)lo=t;else hi=t;
        t=(lo+hi)/2;
      }
    }
    return arc.getPoint(t,v).x;
  };
  let pieces=running.get(entry.curve.bind!.line);
  if(!pieces)running.set(entry.curve.bind!.line,pieces=new Map());
  pieces.set(key,{a,b,at,name});
  if(parallel){
    const id=entry.curve.bind!.line;
    let map=routes.get(id);
    if(!map)routes.set(id,map=new Map());
    map.set(a,{a,b,at});
  }
  return at;
}
type Lane={a:number;b:number;at:(z:number)=>number};
export const running=new Map<LineChoice,Map<string,Lane & {name:string}>>();
const routes=new Map<LineChoice,Map<number,Lane>>();
let last:Lane|undefined;
export function returnRail(z:number,fallback:number,id:LineChoice=false){
  const lanes=routes.get(id);if(!lanes)return fallback;
  if(!last||z<last.a||z>=last.b||lanes.get(last.a)!==last){
    last=undefined;
    for(const lane of lanes.values())if(z>=lane.a&&z<lane.b){last=lane;break}
  }
  return last?last.at(z):fallback;
}
