import * as T from 'three';
import {parallelX,branchStart,branchClear,crossingOffset,ease,loopSection,layout,jatiFork,jatiRoutes,mirrorZ,returnJoin} from './layout';
import cikarang from './cikarang.json';
import priuk from './priuk.json';
import {isWest,westData,west,isPriuk,type LineChoice,isLoop,loopStart,alignmentFor,itinerary,isNambo} from './line';
import { gambir, trainX, noseZ, manggarai,withAlignment } from './line';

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
  if(loop){
    heights.push({at:stations[13].z-620,h:13});
    // Hold Jatinegara level through the turnout before climbing to Matraman.
    heights.push({at:stations[11].z+295,h:16});
  }
  if(port)heights.push({at:stations[0].z+250,h:4});
  if(branch==='rangkas')heights.push({at:stations[0].z+280,h:9});
  if(typeof branch==='boolean'){
    // Both leads lie on the same formation at the crossover.
    heights.push({at:stations[20].z+550,h:120});
    heights.push({at:gambir.z,h:16});
    // Cross C13 with room for the lower catenary and the viaduct girders.
    // A short, level road crossing precedes the rest of the descent to Tebet.
    heights.push({at:stations[7].z+1010,h:23.3});
    // Keep Jakarta Kota's surface throat level with the Priuk tracks.
    heights.push({at:stations[0].z+250,h:4});
  }
  heights.sort((a,b)=>a.at-b.at);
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
// Every baked mesh, axle, camera and point light uses this single frame.
// The origin and axis of the original Manggarai upper platform stay exact.
export const azimuth=main.azimuth;
const southern=itinerary(false),ring=itinerary('cikarang');
const base=surveyFor(false).measured(0).rotateAround(new T.Vector2(),azimuth);
export const mapToScene=(p:T.Vector2)=>p.rotateAround(new T.Vector2(),azimuth).sub(base).add(new T.Vector2(trainX,0));
export const sceneToMap=(p:T.Vector2)=>p.add(base).sub(new T.Vector2(trainX,0)).rotateAround(new T.Vector2(),-azimuth);
// Bind both platform ends to one straight axis. A curved host and a
// tangent branch through the same platform would intersect at its ends.
function platformAxis(data:typeof loop,stop:{z:number}){
  const mid=Math.round((stop.z-52.5-start)/2),pts=data.samples;
  const axis=pts[mid+60].clone().sub(pts[mid-60]).normalize();
  for(const sign of [-1,1]){
    const old=pts[mid].clone(),step=new T.Vector3();
    for(let i=mid+sign;i>=0&&i<pts.length;i+=sign){
      step.copy(pts[i]).sub(old);old.copy(pts[i]);
      const t=ease(Math.abs(i-mid)*2,123,242);
      if(t<1)step.multiplyScalar(t).addScaledVector(axis,2*sign*(1-t)).setLength(2);
      pts[i].copy(pts[i-sign]).add(step);
      // Only straighten the plan view. Carrying even 2 cm of vertical
      // error down the route breaks the common toe at Citayam.
      pts[i].y=old.y;
    }
  }
}
platformAxis(main,southern[0]);
// Keep the origin of the rigid upper hall and the entire southern fork.
const restore=main.samples[-start/2].clone();
restore.x-=trainX;
for(const p of main.samples){p.x-=restore.x;p.z-=restore.z}
platformAxis(loop,ring[16]);
platformAxis(loop,ring[17]);
for(let i=0;start+i*2<branchStart;i++)spur.samples[i].copy(main.samples[i]);
const lower=ring[13].z-50;
const shift=linePoint('cikarang',lower);
for(const p of loop.samples){p.x+=trainX+4.25-shift.x;p.z+=-50-shift.z}

// Hold both ends of a platform parallel, then blend back to the surveyed
// heading. Integrating unit tangents preserves the measured trip distance.
function mate(line:'rangkas'|'tangerang'|'priuk',host:false|'cikarang',index:number,lane:number,sign:number){
  const target=itinerary(host)[index],axis=target.z-52.5;
  const source=itinerary(line)[0].z-52.5;
  const data=line==='priuk'?port:western[line];
  const center=linePoint(host,axis),fwd=linePoint(host,axis+12).sub(linePoint(host,axis-12)).normalize();
  const gap=layout(target).rails[lane]-trainX;
  center.x+=gap*fwd.z;center.z-=gap*fwd.x;
  fwd.multiplyScalar(sign);
  const original=data.samples;
  const correction=center.clone().sub(linePoint(line,source));
  const previous=new T.Vector3(),delta=new T.Vector3();
  for(let i=0;i<original.length;i++){
    const p=original[i],d=start+i*2-source;
    delta.copy(p).sub(previous);
    previous.copy(p);
    if(d<=120){
      p.copy(center).addScaledVector(fwd,d);
    }else{
      const height=p.y+correction.y;
      const t=ease(d,120,290);
      delta.y=0;
      if(t<1)delta.multiplyScalar(t).addScaledVector(fwd,2*(1-t));
      delta.setLength(2);
      p.copy(original[i-1]).add(delta);
      p.y=height;
    }
  }
}
mate('priuk',false,0,3,1);
mate('rangkas','cikarang',16,5,-1);
mate('tangerang','cikarang',17,4,-1);

function reparam(samples:T.Vector3[],a:number,b:number){
  const pts=samples.slice(a,b+1),arc=[0];
  for(let i=1;i<pts.length;i++)arc.push(arc[i-1]+pts[i].distanceTo(pts[i-1]));
  let j=1;
  for(let i=1;i<b-a;i++){
    const d=arc.at(-1)!*i/(b-a);
    while(arc[j]<d)j++;
    samples[a+i]=pts[j-1].clone().lerp(pts[j],(d-arc[j-1])/(arc[j]-arc[j-1]));
  }
}
function nudge(samples:T.Vector3[],fromZ:number,peakA:number,peakB:number,toZ:number,shiftX:number){
  const a=Math.max(1,Math.floor((fromZ-start)/2));
  const b=Math.min(samples.length-2,Math.ceil((toZ-start)/2));
  const orig=samples.slice(a-1,b+2).map(p=>p.clone());
  for(let i=a;i<=b;i++){
    const z=start+i*2;
    const f=ease(z,fromZ,peakA)*(1-ease(z,peakB,toZ));
    if(!f)continue;
    const dir=orig[i-a+2].clone().sub(orig[i-a]);
    dir.y=0;dir.normalize();
    // Positive shiftX moves along the track's +X (left) normal.
    samples[i].x+=dir.z*shiftX*f;
    samples[i].z-=dir.x*shiftX*f;
  }
  reparam(samples,a,b);
}
// Keep the Rangkasbitung corridor running side-by-side with Cikarang along
// the east bank of Banjir Kanal Barat from Tanah Abang south to the real
// canal bridge (d ≈ 1438 m), removing the 240 m OSM survey phase offset.
{
  const rks = western.rangkas.samples;
  const taC = ring[16].z - 52.5, taR = itinerary('rangkas')[0].z - 52.5;
  const a = Math.max(1, Math.floor((taR + 120 - start) / 2));
  const b = Math.min(rks.length - 2, Math.ceil((taR + 1720 - start) / 2));
  const orig = rks.slice(a, b + 1).map(p => p.clone());
  const fwd = new T.Vector3(), pc = new T.Vector3();
  for (let i = a; i <= b; i++) {
    const z = start + i * 2, d = z - taR;
    // Match Cikarang going south (-d) along the east bank of Banjir Kanal Barat.
    linePoint('cikarang', taC - d, pc);
    fwd.copy(linePoint('cikarang', taC - d + 2)).sub(linePoint('cikarang', taC - d - 2));
    fwd.y = 0; fwd.normalize();
    // +X of Cikarang points west (toward canal). Taper from track 6 (21.65 m)
    // to a tight 4-track embankment beside Cikarang (15.5 m -> tracks at 16.8 & 21.05).
    const gap = 21.65 - 6.15 * ease(d, 120, 360);
    const paraX = pc.x + fwd.z * gap;
    const paraZ = pc.z - fwd.x * gap;
    // Hold east bank until just before the canal crossing, then curve smoothly
    // onto the surveyed bridge alignment (d = 1438..1478 m).
    const blend = ease(d, 1140, 1520);
    const o = orig[i - a];
    rks[i].x = T.MathUtils.lerp(paraX, o.x, blend);
    rks[i].z = T.MathUtils.lerp(paraZ, o.z, blend);
  }
  reparam(rks, a, b);
}
// Keep the Tangerang throat clear of the adjacent Cikarang curve at Duri.
nudge(western.tangerang.samples,2130,2260,2330,2560,-7.5);

// Cikarang–Jatinegara occurs twice in the passenger itinerary. The return
// leg rides the other rail of the same physical formation, including DDT.
export {mirrorZ,returnJoin};
// Physical geometry ends earlier than the service handoff. The tracks
// between here and returnJoin are already built from the Matraman axis.
export const physicalLoopEnd=mirrorZ(jatiFork);
const join=ring[26].z-177;
const offset=new T.Vector3(),ahead=new T.Vector3();
for(let i=Math.floor((join-start-950)/2);i<loop.samples.length;i++){
  const z=start+i*2,d=mirrorZ(z);
  if(z<join&&offset.lengthSq()===0){
    const at=mirrorZ(join);
    offset.copy(linePoint('cikarang',at)).sub(linePoint('cikarang',join));
    const dir=linePoint('cikarang',at+1).sub(linePoint('cikarang',at-1)).normalize();
    offset.addScaledVector(new T.Vector3(dir.z,0,-dir.x),loopSection(at,'cikarang').other-trainX);
  }
  const v=loop.samples[i];
  if(z<join){v.addScaledVector(offset,ease(z,join-950,join));continue}
  linePoint('cikarang',d,v);
  ahead.copy(linePoint('cikarang',d+1)).sub(linePoint('cikarang',d-1)).normalize();
  const dx=loopSection(d,'cikarang').other-trainX;
  v.x+=dx*ahead.z;v.z-=dx*ahead.x;
}
// Keep the Pondok Jati approach clear of the climbing Matraman flyover
// before merging into the Jatinegara throat.
nudge(loop.samples,join-860,join-520,join-280,join-16,13.5);
// Redistribute the small length correction along the north chord instead
// of accelerating the train through the Jatinegara turnout.
reparam(loop.samples,Math.floor((join-start-3200)/2),Math.ceil((join-start)/2));
// Match the Pondok Jati rail exactly to its turnout instead of drawing a
// second, slightly rotated formation over the same 212 metres of track.
{
  const pivot=ring[11].z;
  const a=Math.floor((mirrorZ(pivot+540)-start)/2);
  const b=Math.ceil((returnJoin-start)/2);
  for(let i=a;i<=b;i++){
    const at=mirrorZ(start+i*2),d=at-pivot;
    const p=linePoint('cikarang',at);
    const f=linePoint('cikarang',at+1).sub(linePoint('cikarang',at-1)).normalize();
    const offset=jatiRoutes(d).inbound-trainX;
    p.x+=f.z*offset;p.z-=f.x*offset;
    loop.samples[i].lerp(p,1-ease(d,272,502));
  }
  // Spread the length correction upstream without moving the turnout.
  const toe=Math.round((physicalLoopEnd-start)/2);
  reparam(loop.samples,toe-800,toe);
  // The inner rail of a curve is shorter. Redistribute points on that
  // same chord, pinning both the rail joint and the service handoff.
  reparam(loop.samples,toe,b);
}
// Geometry, train axles and distant scenery share these chainage samples.
// Restoring the original vectors avoids drift during editing and undo.
import {cubic,type Curve} from './curveData';
import {compileBogor,bogorCurves,nativeRail} from './bogorCurves';
import {resolveTurnouts} from './turnout';
import {setTurnoutSites} from './layout';
import {branchKey,editBranch,returnRail} from './railBranches';
import {manual,roadX,works} from './dispatch';
import {sidings} from './manggarai-yard.json';
let lead:T.CurvePath<T.Vector3>|undefined;
export function worksPoint(z:number,out=new T.Vector3()){
  if(!lead){
    const start=withAlignment('cikarang',()=>axleAt(works.b,new T.Vector3()));
    const tangent=withAlignment('cikarang',()=>axleAt(works.b-1,new T.Vector3())).sub(start).normalize();
    const points=sidings[25].map(([x,y])=>{const p=mapToScene(new T.Vector2(x,y));return new T.Vector3(p.x,-15.7605,p.y)});
    const forward=points[1].clone().sub(points[0]).normalize();
    lead=new T.CurvePath();lead.add(new T.CubicBezierCurve3(start,start.clone().addScaledVector(tangent,58),points[0].clone().addScaledVector(forward,-62),points[0]));
    for(let i=1;i<points.length;i++)lead.add(new T.LineCurve3(points[i-1],points[i]));
  }
  return lead.getPoint(T.MathUtils.clamp((works.b-z)/(works.b-works.a),0,1),out);
}
compileBogor(main.samples,start);
compileBogor(spur.samples,start,branchStart);
for(const id of ['cikarang','priuk','rangkas','tangerang'] as const){
  compileBogor(alignmentSamples(id),start,itinerary(id)[0].z+(id==='cikarang'?-180:64),id,id==='cikarang'?physicalLoopEnd:undefined);
}
for(let i=0;start+i*2<branchStart;i++)spur.samples[i].copy(main.samples[i]);
const patched=new Map<string,{signature:string;restore:()=>void}>();
export const trackRevisions=new Map<string,number>();
export let alignmentRevision=0;
let previousSites:number[]=[];
export function patchAlignment(curves:Curve[]){
  const {resolved,sites}=resolveTurnouts(curves);
  if(JSON.stringify(sites)!==JSON.stringify(previousSites)){
    setTurnoutSites(sites);
    for(const [key,c] of bogorCurves)if([...sites,...previousSites].some(z=>z>=c.bind!.start&&z<=c.bind!.end))trackRevisions.set(key,++alignmentRevision);
    previousSites=sites;
  }
  const next=new Map(curves.filter(c=>c.bind&&!c.hidden).map(c=>[c.bind!.key,c]));
  for(const key of new Set([...patched.keys(),...next.keys()])){
    const c=next.get(key),old=patched.get(key);
    const signature=JSON.stringify([c?.points,c?.handles,c?.bezier]);
    if(old&&old.signature===signature)continue;
    old?.restore();
    patched.delete(key);
    trackRevisions.set(key,++alignmentRevision);
    if(!c?.bind)continue;
    if(branchKey(key)){
      editBranch(key,c);
      patched.set(key,{signature,restore:()=>editBranch(key)});
      continue;
    }
    const {line,start:a,end:b,original}=c.bind;
    const offsets=original.map((p,i)=>new T.Vector3(...c.points[i]).sub(new T.Vector3(...p)).clampLength(0,3));
    offsets[0].setScalar(0);offsets.at(-1)!.setScalar(0);
    const samples=alignmentSamples(line);
    const saved=new Map<T.Vector3,T.Vector3>();
    const base=nativeRail(key);
    const native=base&&base.points.length===c.points.length&&base.bind!.start===a&&base.bind!.end===b;
    const arcs=native?c.points.slice(1).map((_,i)=>cubic(c,i)):null;
    const margin=arcs?0:3;
    for(let i=Math.ceil((a-start+margin)/2);i<samples.length&&start+2*i<b-margin;i++){
      if(i<0)continue;
      const u=(start+2*i-a)/(b-a)*(offsets.length-1);
      const j=Math.floor(u),t=T.MathUtils.smoothstep(u-j,0,1);
      const p=samples[i];
      saved.set(p,p.clone());
      if(arcs)arcs[j].getPoint(u-j,p);
      else p.addScaledVector(offsets[j],1-t).addScaledVector(offsets[j+1],t);
      if(line===false&&start+2*i<branchStart){
        saved.set(spur.samples[i],spur.samples[i].clone());
        spur.samples[i].copy(p);
      }
    }
    patched.set(key,{signature,restore:()=>saved.forEach((p,target)=>target.copy(p))});
  }
  return resolved;
}
function alignmentSamples(line:LineChoice){
  return (isWest(line)?western[line]:line==='priuk'?port:line==='cikarang'?loop:line?spur:main).samples;
}
export const elevation=(z:number)=>(west?western[west]:isPriuk?port:isLoop?loop:isNambo?spur:main).elevation(z);
export function locationAt(z:number,out=new T.Vector3(),branch=isNambo){
  return linePoint(west??(isPriuk?'priuk':isLoop?'cikarang':branch),z,out);
}
export function linePoint(line:LineChoice,z:number,out=new T.Vector3()){
  const samples=alignmentSamples(line);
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
      const anchor=mesh.userData.buildingZ?.[i];
      if(anchor!==undefined){
        part.setPosition(x-trainX,y,a[14]-anchor);
        part.premultiply(pose(anchor+offset,frame,true,branch));
        mesh.setMatrixAt(i,part);continue;
      }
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
const axleAt=(z:number,out:T.Vector3)=>{
  const x=parallelX(z);
  const id=west??(isLoop?'cikarang':isPriuk?'priuk':isNambo&&z>=branchStart);
  return out.set(returnRail(z,x,id)-trainX,0,0).applyMatrix4(pose(z,laneFrame));
};
const up=new T.Vector3(0,1,0);
export function trackPoint(z:number,dir:number,out=new T.Vector3()){
  const road=manual(west??(isLoop?'cikarang':isPriuk?'priuk':isNambo),z,dir);
  if(road===works)return worksPoint(z,out);
  if(road)return out.set(roadX(road,z)-trainX,0,0).applyMatrix4(pose(z,laneFrame));
  return dir===1?locationAt(z,out):axleAt(z,out);
}
export function trainPose(z:number,dir:number,out=new T.Matrix4()){
  if(manual(west??(isLoop?'cikarang':isPriuk?'priuk':isNambo),z,dir))return out.lookAt(trackPoint(z+dir,dir),trackPoint(z-dir,dir),up).setPosition(trackPoint(z,dir));
  if(dir===1)return pose(z,out);
  const front=axleAt(z-1,new T.Vector3()),rear=axleAt(z+1,new T.Vector3());
  return out.lookAt(front,rear,up).setPosition(axleAt(z,new T.Vector3()));
}
