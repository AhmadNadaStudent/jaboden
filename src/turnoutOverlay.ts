import * as T from 'three';
import type {Curve} from './curveData';

type Path={c:Curve;points:T.Vector3[]};
// Only ends joining a through rail count. Ignore crossings, stacked tracks and chunk seams.
export function merges(paths:Path[]){
  const rails=paths.filter(p=>p.c.type==='rail'&&p.c.rail&&p.points.length>1);
  const sites:{p:T.Vector3;c:Curve;index:number}[]=[];
  const boxes=rails.map(r=>new T.Box3().setFromPoints(r.points).expandByScalar(.32));
  const segment=new T.Line3(),near=new T.Vector3(),dir=new T.Vector3();
  for(const {c,points} of rails){
    for(const end of [false,true]){
      const p=end?points.at(-1)!:points[0];
      if(sites.some(s=>s.p.distanceToSquared(p)<1))continue;
      const along=(end?points.at(-2)!:points[1]).clone().sub(p).normalize();
      let through=false,back=false,split=false;
      if(!c.turnout)for(let j=0;j<rails.length;j++){
        const other=rails[j];
        if(other.c===c||other.c.turnout||!boxes[j].containsPoint(p))continue;
        const pts=other.points;
        for(let i=1;i<pts.length;i++){
          segment.set(pts[i-1],pts[i]);segment.closestPointToPoint(p,true,near);
          if(near.distanceToSquared(p)>.32**2)continue;
          const dot=dir.subVectors(segment.end,segment.start).normalize().dot(along);
          if(Math.abs(dot)<.85)continue;
          const a=dot>0?pts[0]:pts.at(-1)!,b=dot>0?pts.at(-1)!:pts[0];
          if(a.distanceTo(p)>.55)back=true;
          if(b.distanceTo(p)>.55)through=true;
          if(through&&back){split=true;break}
        }
        if(split)break;
      }
      if(c.turnout||split)sites.push({p,c,index:end?c.points.length-1:0});
    }
  }
  return sites;
}

export function turnoutOverlay(root:T.Group){
  const icon=document.createElement('canvas');icon.width=icon.height=64;
  const ctx=icon.getContext('2d')!;
  ctx.fillStyle='#291326';ctx.strokeStyle='#ff729e';ctx.lineWidth=5;
  ctx.beginPath();ctx.arc(32,32,28,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.strokeStyle='#fff';ctx.lineWidth=6;ctx.lineCap='round';ctx.beginPath();
  ctx.moveTo(25,48);ctx.lineTo(25,16);ctx.moveTo(25,38);ctx.lineTo(43,17);ctx.stroke();
  const texture=new T.CanvasTexture(icon);texture.colorSpace=T.SRGBColorSpace;
  const marks=new T.Points(new T.BufferGeometry(),new T.PointsMaterial({map:texture,size:22,sizeAttenuation:false,transparent:true,depthTest:false,depthWrite:false,toneMapped:false}));
  marks.name='Wesel · titik gabung';marks.frustumCulled=false;marks.renderOrder=1091;root.add(marks);
  let sites:ReturnType<typeof merges>=[];
  return {update(paths:Path[]){
    sites=merges(paths);marks.geometry.dispose();marks.geometry=new T.BufferGeometry().setFromPoints(sites.map(s=>s.p));
    marks.visible=sites.length>0;
  },pick(camera:T.Camera,rect:DOMRect,x:number,y:number){
    const v=new T.Vector3();let best=11,hit;
    for(const s of sites){
      v.copy(s.p).project(camera);if(Math.abs(v.z)>1)continue;
      const d=Math.hypot(x-rect.left-(1+v.x)*rect.width/2,y-rect.top-(1-v.y)*rect.height/2);
      if(d<best){best=d;hit={curve:s.c,index:s.index}}
    }
    return hit;
  }};
}
