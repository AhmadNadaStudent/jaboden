import * as T from 'three';
import {polyline,type Curve,type Prefab} from './curveData';
import {composeWorldMatrix,getOverrideStore} from './overrides';
import {graphics} from './graphics';
import {patchAlignment} from './geometry';
import {trackFinish} from './track';

// One path can cross many streaming cells. Distances (including spacing phase)
// are global to the path, even when only the middle cells are resident.
const span=144;
const shapes={
  box:new T.BoxGeometry(),cyl:new T.CylinderGeometry(.5,.5,1,8),
  tree:new T.IcosahedronGeometry(.5,0),plane:new T.PlaneGeometry(),
};
const matte=new T.MeshStandardMaterial({roughness:.89});
const glow=new T.MeshStandardMaterial({emissive:0xffda91,emissiveIntensity:1.7});
const face=new T.MeshStandardMaterial({side:T.DoubleSide});
const up=new T.Vector3(0,1,0);
type Station={p:T.Vector3;right:T.Vector3;s:number};
type Cell={key:string;curve:Curve;prefab?:Prefab;path:Station[];center:T.Vector3;last:boolean;node?:T.Group;far?:boolean};
type Entry={signature:string;cells:Cell[]};
const entries=new Map<string,Entry>();
let root:T.Group|undefined;
let previous=new T.Vector3(Infinity,Infinity,Infinity);
const clamp=T.MathUtils.clamp;

function samplePath(curve:Curve,prefab?:Prefab){
  const points=polyline(curve);
  if(points.length<2)return [];
  const path:Station[]=[];
  const cells:Cell[]=[];
  let s=0;
  const right=(i:number)=>up.clone().cross(points[i+1].clone().sub(points[i])).normalize();
  for(let i=0;i<points.length;i++){
    const p=points[i];
    if(i)s+=p.distanceTo(points[i-1]);
    const a=i?right(i-1):right(i),b=i+1<points.length?right(i):a;
    const n=a.clone().add(b).normalize();
    if(n.lengthSq()<.01)n.set(1,0,0);
    n.divideScalar(Math.max(.55,n.dot(b)));
    path.push({p,s,right:n});
  }
  let start=0;
  for(let i=1;i<path.length;i++){
    if(i<path.length-1&&path[i].s-path[start].s<span)continue;
    const row=path.slice(start,i+1);
    const key=JSON.stringify(row.map(t=>[...t.p.toArray(),...t.right.toArray(),t.s]))+'/'+(i===path.length-1);
    cells.push({key,curve,prefab,path:row,center:row[0].p.clone().lerp(row.at(-1)!.p,.5),last:i===path.length-1});
    start=i;
  }
  return cells;
}

function release(cell:Cell){
  if(!cell.node)return;
  cell.node.removeFromParent();
  for(const child of cell.node.children){
    if(child instanceof T.InstancedMesh)child.dispose();
    else if(child instanceof T.Mesh)child.geometry.dispose();
  }
  cell.node=undefined;
}

export function syncCurves(scene:T.Scene){
  const {curves,prefabs}=getOverrideStore();
  const resolved=patchAlignment(curves);
  const keep=new Set<string>();
  for(const c of resolved){
    if(c.hidden||c.bind)continue;
    keep.add(c.id);
    const prefab=prefabs.find(p=>p.id===c.prefab);
    const {points,handles,...params}=c;
    const settings=JSON.stringify([params,prefab]);
    const signature=settings+'|'+JSON.stringify([points,handles]);
    const old=entries.get(c.id);
    if(old?.signature===signature)continue;
    const cells=samplePath(structuredClone(c),prefab);
    // Reuse unaffected spans when editing one point or its adjacent handles.
    const reusable=new Map(old?.signature.startsWith(settings+'|')?old.cells.map(v=>[v.key,v]):[]);
    for(const cell of cells){
      const match=reusable.get(cell.key);
      if(match){cell.node=match.node;cell.far=match.far;match.node=undefined}
    }
    old?.cells.forEach(release);
    entries.set(c.id,{signature,cells});
  }
  for(const [id,old] of entries)if(!keep.has(id)){old.cells.forEach(release);entries.delete(id)}
  if(entries.size&&!root){
    root=new T.Group();root.name='Kurva';root.userData.curveRoot=true;scene.add(root);
  }
  previous.setScalar(Infinity);
}

export function updateCurves(eye:T.Vector3){
  if(!entries.size||previous.distanceToSquared(eye)<8**2)return;
  previous.copy(eye);
  const radius=graphics.radii[3]+span;
  for(const entry of entries.values())for(const cell of entry.cells){
    const d=cell.center.distanceTo(eye);
    if(d>radius+64){release(cell);continue}
    if(!cell.node&&d>radius)continue;
    const far=d>(cell.far?400:445);
    if(cell.node&&far===cell.far)continue;
    release(cell);
    cell.node=bake(cell,far);cell.far=far;root!.add(cell.node);
  }
}

function bake({curve:c,path,prefab,last}:Cell,far:boolean){
  const group=new T.Group();
  const start=path[0].s,end=path.at(-1)!.s;
  type Shape=keyof typeof shapes|'light'|'pad'|'sleeper'|'web';
  const bins=new Map<Shape,{m:T.Matrix4;color:T.Color}[]>();
  type Sweep={vertices:number[];colors:number[];indices:number[]};
  const sweeps=new Map<T.Material,Sweep>();
  const width=clamp(c.width,.3,100),h=clamp(c.height,.1,30),depth=clamp(c.depth,.08,12);
  const spacing=clamp(c.spacing,.25,200),offset=clamp(c.offset,-100,100);
  const rail=c.type==='rail',gauge=clamp(c.gauge,.4,3),tracks=clamp(Math.round(c.tracks),1,6);
  const half=(tracks-1)*2.3, lanes=clamp(Math.round(c.lanes),1,8);
  const gap=(s:number)=>c.gapLength>0&&s>=c.gapStart&&s<c.gapStart+c.gapLength;
  function instance(kind:Shape,m:T.Matrix4,color:string){
    let bin=bins.get(kind);
    if(!bin)bins.set(kind,bin=[]);
    bin.push({m,color:new T.Color(color)});
  }
  const at=(t:Station,x:number,y:number)=>t.p.clone().addScaledVector(t.right,x+offset).addScaledVector(up,y);
  const lerp=(a:Station,b:Station,s:number):Station=>{
    const f=(s-a.s)/(b.s-a.s);
    return {s,p:a.p.clone().lerp(b.p,f),right:a.right.clone().lerp(b.right,f)};
  };
  function sample(s:number){
    let lo=0,hi=path.length-1;
    while(hi-lo>1){const mid=(lo+hi)>>1;if(path[mid].s<s)lo=mid;else hi=mid}
    return lerp(path[lo],path[hi],s);
  }
  function place(t:Station,x:number,y:number){
    return new T.Matrix4().makeRotationY(Math.atan2(-t.right.z,t.right.x)).setPosition(at(t,x,y));
  }
  function box(t:Station,x:number,y:number,w:number,height:number,length:number,color:string,kind:Shape='box'){
    instance(kind,place(t,x,y).scale(new T.Vector3(w,height,length)),color);
  }
  // Sweep a rectangular cross-section. Adjacent segments share the same
  // mitered positions, so even a wide road has no gaps on bends.
  function strip(a:Station,b:Station,x:number,y:number,w:number,thickness:number,color:string|T.Material,y2=y){
    const material=typeof color==='string'?surface:color;
    let batch=sweeps.get(material);
    if(!batch)sweeps.set(material,batch={vertices:[],colors:[],indices:[]});
    const {vertices,colors,indices}=batch;
    const tint=typeof color==='string'?new T.Color(color):null;
    function quad(p:T.Vector3,q:T.Vector3,r:T.Vector3,s:T.Vector3){
      const i=vertices.length/3;
      for(const v of [p,q,r,s]){vertices.push(v.x,v.y,v.z);if(tint)colors.push(tint.r,tint.g,tint.b)}
      indices.push(i,i+1,i+2,i,i+2,i+3);
    }
    const l=at(a,x-w/2,y),r=at(a,x+w/2,y),L=at(b,x-w/2,y2),R=at(b,x+w/2,y2);
    quad(l,L,R,r);
    if(thickness>0){
      const down=(v:T.Vector3)=>v.clone().addScaledVector(up,-thickness);
      const ld=down(l),rd=down(r),LD=down(L),RD=down(R);
      quad(ld,LD,L,l);quad(r,R,RD,rd);
      if(!far){quad(ld,l,r,rd);quad(LD,RD,R,L);quad(rd,RD,LD,ld)}
    }
  }
  function repeat(step:number,fn:(t:Station,index:number)=>void){
    for(let i=Math.ceil(start/step);i*step<end+(last?1e-6:0);i++)fn(sample(i*step),i);
  }
  const fences:number[]=[];
  if(c.type==='fence')fences.push(0);
  if(rail&&c.left)fences.push(-half-3);
  if(rail&&c.right)fences.push(half+3);
  const poleStep=rail?clamp(c.wireSpacing,2,100):spacing;
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i];
    if(c.type==='road'){
      strip(a,b,0,0,width,.16,c.color);
      if(c.sidewalk)for(const sign of [-1,1])strip(a,b,sign*(width/2+.75),.16,1.5,.28,'#a8a49b');
      if(!far&&c.markings)for(let j=1;j<lanes;j++){
        for(let d=Math.floor(a.s/spacing)*spacing;d<b.s;d+=spacing){
          const lo=Math.max(a.s,d),hi=Math.min(b.s,d+spacing*.53);
          if(lo<hi)strip(lerp(a,b,lo),lerp(a,b,hi),width*(j/lanes-.5),.018,.105,0,'#ebe5ce');
        }
      }
    }
    if(c.type==='river'){
      strip(a,b,0,0,width,depth,c.color);
      const bank=clamp(c.bank,0,12);
      if(bank)for(const sign of [-1,1])strip(a,b,sign*(width+bank)/2,.35,bank,depth+.35,'#796e58');
    }
    if(rail)for(let j=0;j<tracks;j++){
      const x=j*4.6-half;
      // Curve datum is the rail crown; mainline model crown is at -.5695.
      if(c.ballast)strip(a,b,x,-.3005,gauge+2.843,.192,trackFinish.ballast);
      if(c.rail)for(const sign of [-1,1]){
        const u=x+sign*(gauge+.003)/2;
        strip(a,b,u,0,.096,far?0:.047,trackFinish.steel);
        if(!far){
          strip(a,b,u,-.0405,.075,.16,trackFinish.web);
          strip(a,b,u,-.1305,.152,.024,trackFinish.web);
        }
      }
    }
    for(const x of fences){
      const height=rail?1.35:h;
      for(const [s,e] of c.gapLength?[[a.s,Math.min(b.s,c.gapStart)],[Math.max(a.s,c.gapStart+c.gapLength),b.s]]:[[a.s,b.s]]){
        if(e<=s)continue;
        for(const y of far?[height]:[height,height*.44])strip(lerp(a,b,s),lerp(a,b,e),x,y,.079,.08,rail?'#90908d':c.color);
      }
    }
    if(!far&&(c.type==='wire'||rail&&c.wire)){
      const y=rail?5.8:h;
      const sag=(s:number)=>{const u=(s%poleStep)/poleStep;return y-clamp(c.sag,0,3)*4*u*(1-u)};
      const step=poleStep/8;
      for(let k=Math.floor(a.s/step);k*step<b.s;k++){
        const s=Math.max(a.s,k*step),e=Math.min(b.s,(k+1)*step);
        if(e<=s)continue;
        for(let j=0;j<(rail?tracks:1);j++)
          strip(lerp(a,b,s),lerp(a,b,e),rail?j*4.6-half:0,sag(s),.033,.03,rail?'#504e49':c.color,sag(e));
      }
    }
  }
  if(rail&&c.sleepers&&!far)repeat(spacing,t=>{
    for(let j=0;j<tracks;j++){
      const x=j*4.6-half;
      box(t,x,-.2295,gauge+.933,.13,.25,'#ffffff','sleeper');
      if(c.rail)for(const sign of [-1,1]){
        const u=x+sign*(gauge+.003)/2;
        box(t,u,-.1545,.274,.032,.197,'#ffffff','pad');
        for(const d of [-.102,.102])box(t,u+d,-.1225,.048,.06,.093,'#ffffff','web');
      }
    }
  });
  for(const x of fences)repeat(rail?clamp(c.fenceSpacing,.5,20):spacing,t=>{
    if(!gap(t.s)){const y=rail?1.35:h;box(t,x,y/2,.12,y+.08,.12,rail?'#868483':c.color)}
  });
  if(c.type==='wire'||rail&&c.wire)repeat(poleStep,t=>{
    const y=rail?5.8:h,dx=rail?half+2.6:1.6;
    box(t,-dx,y/2,.16,y+.35,.16,'#85817d');
    box(t,-.65,y+.11,2*dx-1,.12,.14,'#86837d');
  });
  if(c.type==='lamps'||rail&&c.lamps)repeat(rail?clamp(c.lampSpacing,2,200):spacing,t=>{
    const x=rail?(half+3.5)*(c.reverse?-1:1):0,y=rail?5.5:h,color=rail?'#475664':c.color;
    box(t,x,y/2,.13,y,.13,color,far?'box':'cyl');
    for(const side of c.doubleLamp?[-1,1]:[c.reverse?1:-1]){
      box(t,x+side*.55,y,1.24,.13,.15,color);
      box(t,x+side,y-.08,.75,.16,.38,'#f4deb5','light');
    }
  });
  if(c.type==='trees')repeat(spacing,(t,i)=>{
    const rand=(Math.imul(i^c.seed,1664525)+1013904223)>>>0;
    const size=1+clamp(c.variation,0,.9)*(((rand^(rand>>>15))*48271>>>0)/2147483648-1);
    box(t,0,1.5*size,.3,3*size,.3,'#675042',far?'box':'cyl');
    box(t,0,4*size,4*size,5*size,4*size,c.color,'tree');
  });
  if(c.type==='scatter'&&prefab)repeat(spacing,t=>{
    const matrix=place(t,0,0);
    for(const part of prefab.parts)if(!part.hidden)instance(part.geo,matrix.clone().multiply(composeWorldMatrix(part)),part.color);
  });
  for(const [material,{vertices,colors,indices}] of sweeps){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    if(colors.length)geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingSphere();
    group.add(new T.Mesh(geometry,material));
  }
  for(const [kind,parts] of bins){
    const geometry=kind==='light'||kind==='web'||kind==='pad'||kind==='sleeper'?shapes.box:shapes[kind];
    const material=kind==='web'||kind==='pad'||kind==='sleeper'?trackFinish[kind]:kind==='light'?glow:kind==='plane'?face:matte;
    const mesh=new T.InstancedMesh(geometry,material,parts.length);
    parts.forEach(({m,color},i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,color)});
    mesh.computeBoundingSphere();group.add(mesh);
  }
  for(const mesh of group.children){
    mesh.userData.curveId=c.id;mesh.receiveShadow=true;mesh.castShadow=!far;
    mesh.updateMatrix();mesh.matrixAutoUpdate=false;
  }
  return group;
}
const surface=new T.MeshStandardMaterial({vertexColors:true,roughness:.86,side:T.DoubleSide});
