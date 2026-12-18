import * as T from 'three';
import {bogorCurves,namboCurves,regionalCurves} from './bogorCurves';
import {branches,worldBranch,workshopRails} from './railBranches';
import {polyline,vector,type Curve} from './curveData';
import {alignmentRevision,linePoint} from './geometry';
import {turnoutOverlay} from './turnoutOverlay';

export function curveOverlay(root:T.Group,camera:T.Camera,canvas:HTMLCanvasElement){
  const mesh=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({vertexColors:true,depthTest:false,depthWrite:false,transparent:true,opacity:.84,toneMapped:false}));
  mesh.name='Kurva lintasan';mesh.renderOrder=1090;mesh.frustumCulled=false;root.add(mesh);
  const origin=new T.Vector3(Infinity,0,0);
  let rev=-1,count=-1,dirty=true;
  const paths:{c:Curve;points:T.Vector3[]}[]=[];
  const turnouts=turnoutOverlay(root);
  function update(curves:Curve[]){
    if(!dirty&&rev===alignmentRevision&&count===branches.size+workshopRails.size&&origin.distanceToSquared(camera.position)<24**2)return;
    dirty=false;rev=alignmentRevision;count=branches.size+workshopRails.size;origin.copy(camera.position);
    paths.length=0;
    const pos:number[]=[],colors:number[]=[];
    const bound=new Set(curves.filter(c=>!c.hidden).map(c=>c.bind?.key));
    function add(c:Curve,color:number){
      if(c.hidden||c.points.length<2)return;
      const points=polyline(c,.045),tint=new T.Color(color);
      const box=new T.Box3().setFromPoints(points);
      if(box.distanceToPoint(origin)>650)return;
      paths.push({c,points});
      for(let i=1;i<points.length;i++){
        pos.push(...points[i-1].toArray(),...points[i].toArray());
        colors.push(...tint.toArray(),...tint.toArray());
      }
    }
    for(const [key,c] of bogorCurves)if(!bound.has(key)&&vector(c.points[4]).distanceTo(origin)<730)add(c,0x35dafa);
    for(const [key,c] of namboCurves)if(!bound.has(key)&&vector(c.points[4]).distanceTo(origin)<730)add(c,0xffb649);
    for(const [key,c] of regionalCurves)if(!bound.has(key)&&vector(c.points[4]).distanceTo(origin)<730)add(c,0x35dafa);
    for(const [key,{curve,parallel}] of branches){
      const {start,end}=curve.bind!;
      if(!bound.has(key)&&linePoint(curve.bind!.line,(start+end)/2).distanceTo(origin)<720+(end-start)/2)add(worldBranch(key),parallel?0x67efae:0xffb649);
    }
    for(const [key,c] of workshopRails)if(!bound.has(key))add(c,0xffb649);
    for(const c of curves)add(c,c.turnout?0xff739c:c.bind?0x38dcfc:0xc29aff);
    turnouts.update(paths);
    mesh.geometry.dispose();mesh.geometry=new T.BufferGeometry();
    mesh.geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    mesh.geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  }
  function pick(x:number,y:number){
    const rect=canvas.getBoundingClientRect(),a=new T.Vector3(),b=new T.Vector3();
    const turnout=turnouts.pick(camera,rect,x,y);if(turnout)return turnout;
    let best=7,hit:Curve|undefined,index=0;
    for(const {c,points} of paths){
      for(let i=1;i<points.length;i++){
        a.copy(points[i-1]).project(camera);b.copy(points[i]).project(camera);
        if(a.z>1||b.z>1||a.z< -1||b.z< -1)continue;
        const dx=(b.x-a.x)*rect.width/2,dy=(a.y-b.y)*rect.height/2;
        const px=x-rect.left-(1+a.x)*rect.width/2,py=y-rect.top-(1-a.y)*rect.height/2;
        const t=T.MathUtils.clamp((px*dx+py*dy)/(dx*dx+dy*dy||1),0,1);
        const d=Math.hypot(px-t*dx,py-t*dy);
        if(d>=best)continue;
        best=d;hit=c;
        const p=a.copy(points[i-1]).lerp(points[i],t);
        let dist=Infinity;
        c.points.forEach((v,j)=>{const ds=b.fromArray(v).distanceToSquared(p);if(ds<dist){dist=ds;index=j}});
      }
    }
    return hit?{curve:hit,index}:undefined;
  }
  return {update,pick,invalidate(){dirty=true}};
}
