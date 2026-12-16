import * as T from 'three';
import {parallelX,branchStart,branchClear,crossingOffset,ease} from './layout';
import cikarang from './cikarang.json';
import priuk from './priuk.json';
import {isWest,westData,west,isPriuk,type LineChoice,isLoop,loopStart,alignmentFor,itinerary,isNambo} from './line';
import { gambir, trainX, noseZ, manggarai } from './line';

// Source chainage and coordinates are in metres along relation 16877210.
// Altitude is a separate estimate. The public 13 m figure is for Manggarai
// station, so allow another 14 m here for the elevated Bogor platforms.
const start=Math.floor(itinerary(false)[0].z/2)*2-900;
// Local east/south metres. The atlas and 3D track use identical chainages.
export function surveyFor(branch:LineChoice){
  const data=isWest(branch)?westData[branch]:branch==='priuk'?priuk:branch==='cikarang'?cikarang:alignmentFor(branch);
  const points=data.geometry;
  function measured(z:number) {
    const d=typeof branch==='string'?z-loopStart:z+data.chainage[manggarai]-noseZ;
    let a=0,b=points.length-1;
    while(b-a>1) {
      const mid=(a+b)>>1;
      if(points[mid][0]<d)a=mid;else b=mid;
    }
    const t=(d-points[a][0])/(points[b][0]-points[a][0]);
    return new T.Vector2(T.MathUtils.lerp(points[a][1],points[b][1],t),
      T.MathUtils.lerp(points[a][2],points[b][2],t));
  }
  return {points,measured};
}

function buildAlignment(branch:LineChoice,bearing=0){
  const loop=branch==='cikarang';
  const port=branch==='priuk';
  const stations=itinerary(branch);
  // Representative heights above sea level, not a survey of the rail head.
  const stationLevels=branch==='rangkas'?[9,13,4.2,24,25,40,40,46,48,47,56,54,53,50,52,50,53,40,48,22]:
    branch==='tangerang'?[9,4,5,12,6,6,7,7,11,11,15]:port?[4,12,3,3,4]:loop?[18,18,19,19,19,19,18,18,11,11,10,16,26,13,6,6,9,9,3,3,5,4,4.7,7,10,14,16,10,11,11,18,18,19,19,19,19,18,18]:[4,13,14,15,15,17,20,27,17,13,26,37,36,44,57,57,74,74,93,93,120,...(branch?[121,155,220]:[140,171,246])];
  const heights=stations.map((s,i)=>({at:s.z,h:stationLevels[i]}));
  if(typeof branch==='boolean')heights.splice(5,0,{at:gambir.z,h:16});
  // Both leads lie on the same formation at the crossover.
  if(typeof branch==='boolean')heights.splice(22,0,{at:stations[20].z+550,h:120});
  function elevation(z:number) {
    let last=heights[0];
    for(let i=1;i<heights.length;i++){
      const point=heights[i];
      if(z<point.at){
        const t=T.MathUtils.clamp((z-last.at-115)/(point.at-last.at-375),0,1);
        return last.h+(point.h-last.h)*t*t*(3-2*t);
      }
      last=point;
    }
    return last.h;
  }

  const {measured}=surveyFor(branch);
  const initial=measured(70).sub(measured(-130));
  const azimuth=typeof branch==='string'?bearing:Math.atan2(initial.x,initial.y);

  // The two platform levels share a rigid structural grid. Preserve the
  // measured chord of C13, easing off it beyond the platform ends.
  const axis=loop?measured(stations[13].z+76).sub(measured(stations[13].z-176))
    .normalize().rotateAround(new T.Vector2(),azimuth):null;
  const end=stations[stations.length-1].z+1000;
  const samples:T.Vector3[]=[];
  const east=new T.Vector2();
  for(let z=start;z<=end;z+=2) {
    const direction=measured(z+19).sub(measured(z-19)).normalize().rotateAround(new T.Vector2(),azimuth);
    // The hand-built platform and its joins are straight; ease into the survey line.
    if(typeof branch==='boolean')direction.lerp(new T.Vector2(0,1),1-T.MathUtils.smoothstep(Math.abs(z+64),184,298)).normalize();
    else if(axis)direction.lerp(axis,1-T.MathUtils.smoothstep(Math.abs(z-stations[13].z+50),132,225)).normalize();
    east.addScaledVector(direction,2);
    samples.push(new T.Vector3(east.x,elevation(z)-27,east.y));
  }
  const origin=samples[-start/2].clone();
  for (const p of samples) {p.x+=trainX-origin.x;p.z-=origin.z}
  return {samples,azimuth,elevation};
}
// Both survey polylines are ready on first load. Selecting a service just
// changes which frame drives the camera, the train and the streaming scenery.
const main=buildAlignment(false),spur=buildAlignment(true),loop=buildAlignment('cikarang',main.azimuth),port=buildAlignment('priuk',main.azimuth);
const western={
  rangkas:buildAlignment('rangkas',main.azimuth),
  tangerang:buildAlignment('tangerang',main.azimuth),
};
// Smooth the surveyed crossover against the other track. This avoids
// zig-zags between closely spaced switch nodes and keeps the toe coincident.
for(let i=0;i<spur.samples.length;i++){
  const z=start+2*i;
  if(z>branchClear+158)break;
  if(z<=branchStart){
    spur.samples[i].copy(main.samples[i]);
    continue;
  }
  const delta=main.samples[i+1].clone().sub(main.samples[i-1]).normalize();
  const gap=crossingOffset(z);
  const crossover=main.samples[i].clone().add(new T.Vector3(delta.z*gap,0,-delta.x*gap));
  spur.samples[i].lerp(crossover,1-ease(z,branchClear,branchClear+158));
}
export const azimuth=main.azimuth;
export const elevation=(z:number)=>(west?western[west]:isPriuk?port:isLoop?loop:isNambo?spur:main).elevation(z);
export function locationAt(z:number,out=new T.Vector3(),branch=isNambo){
  return linePoint(west??(isPriuk?'priuk':isLoop?'cikarang':branch),z,out);
}
export function linePoint(line:LineChoice,z:number,out=new T.Vector3()){
  const samples=(isWest(line)?western[line]:line==='priuk'?port:line==='cikarang'?loop:line?spur:main).samples;
  const k=T.MathUtils.clamp((z-start)/2,0,samples.length-1.001),i=Math.floor(k);
  return out.lerpVectors(samples[i],samples[i+1],k-i);
}
const tangent=new T.Vector3(), pos=new T.Vector3(), basis=new T.Euler(0,0,0,'YXZ');
export function pose(z:number, out=new T.Matrix4(), level=false,branch=isNambo) {
  locationAt(z+1,tangent,branch).sub(locationAt(z-1,pos,branch)).normalize();
  basis.set(level?0:-Math.asin(tangent.y),Math.atan2(tangent.x,tangent.z),0);
  out.makeRotationFromEuler(basis);
  out.setPosition(locationAt(z,pos,branch));
  return out;
}

const saved=new WeakMap<T.InstancedMesh,Float32Array>();
const frame=new T.Matrix4(),part=new T.Matrix4(),from=new T.Vector3(),to=new T.Vector3();
const offsetAt=(x:number,y:number,z:number,v:T.Vector3,branch:boolean)=>v.set(x-trainX,y,0).applyMatrix4(pose(z,frame,false,branch));
// Restore original transforms before repositioning a pooled track section.
// Join longitudinal rails at shared world points, including on tight curves.
export function bend(group:T.Group,offset:number,reusable=true,branch=isNambo){
  if(group.userData.aligned===offset)return;
  group.userData.aligned=offset;
  for(const mesh of group.children){
    if(!(mesh instanceof T.InstancedMesh)) continue;
    // Fixed stations are transformed once. Only movable sections need a backup.
    if(reusable&&!saved.has(mesh))saved.set(mesh,new Float32Array(mesh.instanceMatrix.array));
    const matrices=reusable?saved.get(mesh)!:mesh.instanceMatrix.array;
    for(let i=0;i<mesh.count;i++){
      part.fromArray(matrices,i*16);
      const a=part.elements, x=a[12],y=a[13],z=a[14]+offset;
      const len=Math.abs(a[10]);
      const dx=a[8];
      const ribbon=len>1.5 && len<4 && (Math.abs(dx)<.01||Math.abs(len-3)<.014) &&
        Math.abs(a[9])<.01 && Math.abs(a[0])<14;
      part.setPosition(x-trainX,y,0);
      part.premultiply(pose(z,frame,Math.abs(a[5])>6,branch));
      if(ribbon){
        offsetAt(x-dx*.5,y,z-len*.5,from,branch);
        offsetAt(x+dx*.5,y,z+len*.5,to,branch);
        part.setPosition(pos.lerpVectors(from,to,.5));
        to.sub(from).multiplyScalar(1+.018/len);
        a[8]=to.x;a[9]=to.y;a[10]=to.z;
      }
      mesh.setMatrixAt(i,part);
    }
    mesh.instanceMatrix.needsUpdate=true;
    mesh.computeBoundingSphere();
  }
}

// Change of heading over a 36 m chord. Ignore gradient and vertical curves.
const rear=new T.Vector3(),middle=new T.Vector3(),forward=new T.Vector3();
export function curvature(z:number){
  locationAt(z-18,rear);locationAt(z,middle);locationAt(z+18,forward);
  forward.sub(middle);middle.sub(rear);
  return Math.abs(Math.atan2(forward.x*middle.z-forward.z*middle.x,
    forward.z*middle.z+forward.x*middle.x))/18;
}
// Signed horizontal curvature along travel direction (>0 left turn, <0 right turn).
// Wider 48 m chord gives smooth railway transition-curve banking entry/exit.
export function signedCurvature(z:number,dir=1){
  const h=24;
  locationAt(z-dir*h,rear);locationAt(z,middle);locationAt(z+dir*h,forward);
  forward.sub(middle);middle.sub(rear);
  return Math.atan2(forward.x*middle.z-forward.z*middle.x,
    forward.z*middle.z+forward.x*middle.x)/h;
}

const laneFrame=new T.Matrix4();
const axleAt=(z:number,out:T.Vector3)=>out.set(parallelX(z)-trainX,0,0).applyMatrix4(pose(z,laneFrame));
const up=new T.Vector3(0,1,0);
export function trackPoint(z:number,dir:number,out=new T.Vector3()){
  return dir===1?locationAt(z,out):axleAt(z,out);
}
export function trainPose(z:number,dir:number,out=new T.Matrix4()){
  if(dir===1)return pose(z,out);
  const front=axleAt(z-1,new T.Vector3()),rear=axleAt(z+1,new T.Vector3());
  return out.lookAt(front,rear,up).setPosition(axleAt(z,new T.Vector3()));
}
