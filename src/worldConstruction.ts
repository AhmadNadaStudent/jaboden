import * as T from 'three';
import {applyMany,assemblyKey,composeWorldMatrix,decomposeWorldMatrix,getLiveTarget,getOverrideStore as store,
  getTargetCurrentTransform,moveCustom,neighborsOf,partsFor,snapshotStore,syncCustomObjects,type CustomObject,type OverrideStore,
  type TransformOverride,type Vec3} from './overrides';
import {generators,newCurve,polyline,tangent,uid,vector,type Assembly,type Curve,type Generator,type Prefab} from './curveData';
import {syncCurves} from './curveRuntime';
import {linePoint} from './geometry';
import {allBlocks,terrainHeight,type Block} from './spatial';
import {currentLine,itinerary,withAlignment} from './line';
import {bogorCurves,namboCurves,regionalCurves,nativeRail} from './bogorCurves';
import {branchKey,branches,fixedYardPoint,projectBranch,worldBranch} from './railBranches';
import {curveOverlay} from './curveOverlay';
import {anchor,connect,eligibleRail} from './turnout';
import {inFork,switchSites} from './layout';
import {byCrossing} from './crossings';

export type Picked={kind:'procedural';key:string}|{kind:'custom';id:string}|{kind:'kit';id:string};
type Host={
  scene:T.Scene;overlay:T.Scene;camera:T.PerspectiveCamera;canvas:HTMLCanvasElement;
  show:(selection:Picked|null)=>void;commit:(before:OverrideStore)=>void;
  toast:(message:string)=>void;refresh:()=>void;focus:(point:T.Vector3,radius:number)=>void;
  translate:()=>void;startDuplicate:(before:OverrideStore)=>void;
};
const upAxis=new T.Vector3(0,1,0);
const esc=(s:string)=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const base=(pos:Vec3):TransformOverride=>({pos,rot:[0,0,0],scale:[1,1,1]});
const transform=(m:T.Matrix4)=>decomposeWorldMatrix(m);
const matrix=(v:TransformOverride)=>composeWorldMatrix({...v,hidden:false});
const keyOf=(s:Picked)=>s.kind==='procedural'?'p:'+s.key:'c:'+s.id;
const custom=(key:string)=>store().custom.find(o=>'c:'+o.id===key);
const pathMember=(key:string)=>key.startsWith('r:')?store().curves.find(c=>'r:'+c.id===key&&!c.bind&&!c.turnout):undefined;
const within=(g:Assembly,keys:string[])=>g.members.every(k=>keys.includes(k));
function outer(key:string){return store().groups.filter(g=>g.members.includes(key)).sort((a,b)=>b.members.length-a.members.length)[0]}
const target=(key:string)=>key.startsWith('p:')?getLiveTarget(key.slice(2)):undefined;
const single=(key:string):Picked=>key.startsWith('p:')?{kind:'procedural',key:key.slice(2)}:{kind:'custom',id:key.slice(2)};
function member(key:string):CustomObject|undefined{
  const c=pathMember(key);
  if(c){
    const box=new T.Box3().setFromPoints(c.points.map(vector));
    return {...base(box.getCenter(new T.Vector3()).toArray()),scale:box.getSize(new T.Vector3()).max(new T.Vector3(.01,.01,.01)).toArray(),id:key,geo:'box',label:c.label,color:c.color,roughness:1,metalness:0};
  }
  if(key.startsWith('c:'))return custom(key);
  const t=target(key);
  if(!t)return;
  return {id:key,geo:t.geo==='mesh'?'box':t.geo,color:t.colorHex,roughness:t.roughness,metalness:t.metalness,
    label:t.part?.name??'Komponen',...getTargetCurrentTransform(t)};
}
function bounds(parts:CustomObject[]){
  const box=new T.Box3();
  for(const p of parts){
    const local=new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5));
    box.union(local.applyMatrix4(matrix(p)));
  }
  return box;
}
function writeParts(keys:string[],parts:CustomObject[],scene:T.Scene){
  const updates:[string,TransformOverride][]=[];
  const changed:CustomObject[]=[];
  keys.forEach((key,i)=>{
    const {pos,rot,scale,hidden}=parts[i];
    const c=pathMember(key);
    if(c){if(hidden)c.hidden=true;return}
    if(key.startsWith('c:')){
      const obj=custom(key);
      if(obj){Object.assign(obj,{...parts[i],id:obj.id});changed.push(obj)}
    }else{
      const k=key.slice(2);
      updates.push([k,{...store().edits[k],pos,rot,scale,hidden}]);
    }
  });
  applyMany(updates);
  if(changed.length)moveCustom(scene,changed);
}
function template(parts:CustomObject[],origin:TransformOverride){
  const inv=matrix(origin).invert();
  return parts.map(p=>({...p,...transform(inv.clone().multiply(matrix(p)))}));
}
function instantiate(prefab:Prefab,origin:TransformOverride){
  return prefab.parts.map(p=>({...p,...transform(matrix(origin).multiply(matrix(p))),id:uid()}));
}
function compatible(b:Block){
  if(nativeRail(b.key))return true;
  if(b.stop||b.end-b.start<70)return false;
  const mid=(b.start+b.end)/2;
  if(itinerary(b.id).some(s=>s.z>b.start-140&&s.z<b.end+230))return false;
  return withAlignment(b.id,()=>!inFork(mid)&&!byCrossing(mid,85)&&!switchSites().some(z=>Math.abs(z-mid)<110));
}
export function construction(host:Host){
  const {scene,overlay,camera,canvas}=host;
  let members:string[]=[],curveId='',groupId='',mode:'object'|'edit'|'procedural'='object';
  let point=0,handle=0;
  let pose=base([0,0,0]);
  let origin=matrix(pose);
  let originals:CustomObject[]=[];
  let initialCurve:Curve|undefined;
  let children:Assembly[]=[],paths:Curve[]=[];
  const curve=()=>store().curves.find(c=>c.id===curveId);
  const group=()=>store().groups.find(g=>g.id===groupId);
  const pieces=()=>members.map(member).filter((v):v is CustomObject=>!!v);
  const center=(box:T.Box3)=>box.getCenter(new T.Vector3()).toArray();
  const highlight=new T.Box3Helper(new T.Box3(),0xffa62b);
  Object.assign(highlight.material,{depthTest:false,transparent:true});
  const line=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xffaf41,depthTest:false,transparent:true,toneMapped:false}));
  const points=new T.Points(new T.BufferGeometry(),new T.PointsMaterial({size:11,sizeAttenuation:false,vertexColors:true,depthTest:false,transparent:true,toneMapped:false}));
  const arms=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x6ee7ff,depthTest:false,transparent:true,toneMapped:false}));
  line.renderOrder=1100;arms.renderOrder=1101;points.renderOrder=1102;
  highlight.visible=line.visible=points.visible=arms.visible=false;
  const helpers=new T.Group();helpers.add(highlight,line,points,arms);overlay.add(helpers);
  const guides=curveOverlay(helpers,camera,canvas);
  const markers:{p:T.Vector3;i:number;h:number}[]=[];
  function geometry(obj:T.Line|T.Points,vs:T.Vector3[]){
    let positions=obj.geometry.getAttribute('position');
    if(!positions||positions.count<vs.length){
      obj.geometry.dispose();
      obj.geometry=new T.BufferGeometry();
      positions=new T.Float32BufferAttribute(new Float32Array(Math.max(8,vs.length*2)*3),3);
      obj.geometry.setAttribute('position',positions);
    }
    vs.forEach((v,i)=>positions.setXYZ(i,v.x,v.y,v.z));
    positions.needsUpdate=true;
    obj.frustumCulled=false;
    obj.geometry.setDrawRange(0,vs.length);
    obj.visible=vs.length>0;
  }
  function preview(){
    const c=curve();
    line.visible=points.visible=arms.visible=highlight.visible=false;markers.length=0;
    if(c&&!c.hidden){
      geometry(line,polyline(c,.09));
      if(mode==='edit'){
        const lines:T.Vector3[]=[];
        c.points.forEach((v,i)=>{
          const p=vector(v);
          markers.push({p,i,h:0});
          if(c.bezier&&i===point){
            for(const h of [-1,1]){
              if(i===0&&h<0||i===c.points.length-1&&h>0)continue;
              const end=p.clone().addScaledVector(tangent(c,i),h);
              lines.push(p,end);markers.push({p:end,i,h});
            }
          }
        });
        geometry(arms,lines);
        geometry(points,markers.map(m=>m.p));
        const colors=markers.flatMap(m=>new T.Color(m.i===point&&m.h===handle?0xff9d3b:m.h?0x6ee7ff:0xffffff).toArray());
        let attr=points.geometry.getAttribute('color');
        if(!attr){
          attr=new T.Float32BufferAttribute(new Float32Array(points.geometry.getAttribute('position').count*3),3);
          points.geometry.setAttribute('color',attr);
        }
        attr.array.set(colors);attr.needsUpdate=true;
      }
    }else if(members.length>1||group()){
      highlight.box.copy(bounds(pieces()));highlight.visible=!highlight.box.isEmpty();
    }
  }
  // Keep unfinished strokes out of autosave and undo history.
  let stroke:Curve|undefined;
  const cursor=new T.Points(new T.BufferGeometry(),new T.PointsMaterial({size:15,sizeAttenuation:false,color:0xffffff,depthTest:false,transparent:true,toneMapped:false}));
  cursor.renderOrder=1103;cursor.visible=false;helpers.add(cursor);
  function drawRail(){
    clear();mode='edit';stroke=newCurve('rail',[]);show();
    host.toast('Klik titik awal · Hijau: sambung ujung rel · Enter selesai · Esc batal');
  }
  function finishRail(save:boolean){
    const c=stroke;if(!c)return;
    stroke=undefined;cursor.visible=false;line.visible=false;
    if(save&&c.points.length>=2){
      const before=snapshotStore();store().curves.push(c);host.commit(before);chooseCurve(c);
    }else{mode='object';show()}
  }
  function drawAt(x:number,y:number,place:boolean,free:boolean){
    const c=stroke;if(!c)return;
    const rect=canvas.getBoundingClientRect(),r=new T.Raycaster();
    r.setFromCamera(new T.Vector2((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2),camera);
    let best=16,snap:T.Vector3|undefined,axis:T.Vector3|undefined;
    if(!free)for(const other of store().curves){
      if(other.type!=='rail'||other.hidden||other.bind||!other.rail||other.tracks!==1||other.offset||other.gauge!==c.gauge)continue;
      for(const i of [0,other.points.length-1]){
        const p=vector(other.points[i]),v=p.clone().project(camera);
        const d=Math.hypot(rect.left+(v.x+1)*rect.width/2-x,rect.top+(1-v.y)*rect.height/2-y);
        if(Math.abs(v.z)>1||d>=best||p.distanceTo(camera.position)>3500)continue;
        best=d;snap=p;axis=tangent(other,i).normalize().multiplyScalar(i===0?-1:1);
      }
    }
    const ground=scene.children.find(o=>o.userData.editorTerrain);
    const surface=!snap&&ground?r.intersectObject(ground,false)[0]?.point:undefined;
    if(surface)surface.y+=.49;
    const last=c.points.at(-1);
    const p=snap??surface??r.ray.intersectPlane(new T.Plane(upAxis,-(last?.[1]??0)),new T.Vector3());
    if(!p||p.distanceTo(camera.position)>3500){cursor.visible=false;line.visible=false;return}
    cursor.material.color.setHex(snap?0x44ff90:0xffffff);geometry(cursor,[p]);
    const distance=last?vector(last).distanceTo(p):0;
    if(last&&distance<.5){line.visible=c.points.length>1;if(line.visible)geometry(line,polyline(c,.09));return}
    const trial={...c,points:[...c.points,p.toArray()],handles:c.handles.slice()};
    if(axis)trial.handles[c.points.length]=axis.multiplyScalar(last?-distance/3:1).toArray();
    if(c.points.length===1&&c.handles[0])trial.handles[0]=vector(c.handles[0]).multiplyScalar(distance/3).toArray();
    if(last)geometry(line,polyline(trial,.09));
    if(!place)return;
    stroke=trial;
    if((snap&&last)||trial.points.length>=512)finishRail(true);
  }
  function extendAt(x:number,y:number){
    const c=curve();
    if(!c||c.bind||mode!=='edit')return false;
    if(c.points.length>=512){host.toast('Maksimal 512 titik');return true}
    const rect=canvas.getBoundingClientRect(),r=new T.Raycaster();
    r.setFromCamera(new T.Vector2((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2),camera);
    const ground=scene.children.find(o=>o.userData.editorTerrain);
    const surface=ground?r.intersectObject(ground,false)[0]?.point:undefined;
    const p=surface??r.ray.intersectPlane(new T.Plane(upAxis,-c.points.at(-1)![1]),new T.Vector3());
    if(!p||p.distanceTo(camera.position)>3500){host.toast('Arahkan kursor ke permukaan tanah');return true}
    if(surface)p.y+=c.type==='rail' ? .49 : .04;
    const before=snapshotStore();
    point=c.points.length;handle=0;c.points.push(p.toArray());
    commit(before);return true;
  }
  function hit(x:number,y:number,extend=false){
    const rect=canvas.getBoundingClientRect();
    let best=14,index=-1;
    markers.forEach(({p},i)=>{
      const v=p.clone().project(camera);
      const d=Math.hypot(rect.left+(v.x+1)*rect.width/2-x,rect.top+(1-v.y)*rect.height/2-y);
      if(Math.abs(v.z)<=1&&d<best){best=d;index=i}
    });
    if(index<0){
      const found=guides.pick(x,y);
      if(!found)return false;
      const c=found.curve;
      if(c.bind)openBogor(c);
      else pick({kind:'kit',id:c.id},extend,!extend&&!outer('r:'+c.id));
      if(curve()?.id===c.id&&mode==='edit'){
        point=clampPoint(c,found.index);handle=0;show();
      }
      return true;
    }
    const m=markers[index];
    point=m.i;handle=m.h;show();return true;
  }
  function resetPose(){
    const c=curve();
    if(c){
      point=clampPoint(c,point);
      if(!c.bezier)handle=0;
      const p=mode==='edit'?vector(c.points[point]).addScaledVector(tangent(c,point),handle)
        :new T.Box3().setFromPoints(c.points.map(vector)).getCenter(new T.Vector3());
      pose=base(p.toArray());pose.hidden=c.hidden;
    }else{
      const g=group();
      pose=g?structuredClone(g):base(center(bounds(pieces())));
    }
    preview();
  }
  function clampPoint(c:Curve,i:number){
    return T.MathUtils.clamp(i,0,c.points.length-1);
  }
  function show(){
    resetPose();
    if(curve()||members.length>1||group())host.show({kind:'kit',id:curveId||groupId||'multi'});
    else if(pathMember(members[0]??''))chooseCurve(pathMember(members[0])!,'object');
    else host.show(members.length?single(members[0]):null);
  }
  function clear(){
    stroke=undefined;cursor.visible=false;
    members=[];curveId=groupId='';point=handle=0;preview();
  }
  function chooseCurve(c:Curve,next:typeof mode='edit'){
    clear();curveId=c.id;mode=c.turnout?'object':next;point=Math.floor(c.points.length/2);
    host.translate();show();
  }
  function pick(s:Picked|null,extend=false,part=false){
    if(!s){if(!extend){clear();mode='object';show()}return}
    if(s.kind==='kit'){
      const c=store().curves.find(v=>v.id===s.id);
      if(!c)return;
      if(c.bind||c.turnout||part||!extend&&!outer('r:'+c.id))return chooseCurve(c,part||c.bind?'edit':'object');
    }
    const k=s.kind==='kit'?'r:'+s.id:keyOf(s),t=target(k);
    const prev=curve();
    if(extend&&prev&&!prev.bind&&!prev.turnout){members=['r:'+prev.id];mode='object'}
    if(part)mode='edit';
    else if(curveId)mode='object';
    if(!extend&&!part&&t?.part?.name==='Rel'){
      const z=Number(t.part.id.split('/')[2]);
      const native=bogorCurves.get(t.scope)??(t.scope==='manggarai'&&z>=-244&&z<116?bogorCurves.get('false/'+(-244+90*Math.floor((z+244)/90))):undefined);
      if(native)return openBogor(native);
      const bound=store().curves.find(v=>v.bind?.key===t.scope&&!v.hidden);
      if(bound)return chooseCurve(bound);
    }
    const g=outer(k);
    let keys=[k];
    if(mode!=='edit'){
      if(g)keys=g.members.slice();
      else if(t?.part&&!store().ungrouped.includes(assemblyKey(t))){
        const matched=partsFor(assemblyKey(t)).map(id=>'p:'+id);
        if(matched.length)keys=matched;
      }
    }
    curveId='';groupId='';
    if(extend){
      const include=!members.includes(k);
      members=members.filter(v=>!keys.includes(v));
      if(include)members.push(...keys);
    }else{
      members=keys;
      if(mode!=='edit'&&g)groupId=g.id;
    }
    show();
  }
  // Match authored knots by route, chainage and original location, not by screen proximity.
  function joined(c:Curve,i:number){
    const b=c.bind;if(!b||b.key.startsWith('lane:workshop:'))return [];
    const z=b.start+i*(b.end-b.start)/(c.points.length-1),p=vector(b.original[i]);
    const peers:{other:Curve;j:number}[]=[];
    function match(candidate:Curve){
      const bind=candidate.bind!;
      if(bind.key===b!.key||bind.line!==b!.line||z<bind.start||z>bind.end)return;
      const u=(z-bind.start)/(bind.end-bind.start)*(candidate.points.length-1),j=Math.round(u);
      if(Math.abs(u-j)>1e-5)return;
      const other=store().curves.find(v=>v.bind?.key===bind.key)??(branches.has(bind.key)?worldBranch(bind.key):candidate);
      if(!other.hidden&&other.bind!.original[j]&&vector(other.bind!.original[j]).distanceTo(p)<.025)peers.push({other,j});
    }
    if(branches.has(b.key)){
      for(const entry of branches.values())match(entry.curve);
    }else if(nativeRail(b.key)){
      for(const v of (b.line===false?bogorCurves:b.line===true?namboCurves:regionalCurves).values())match(v);
    }
    return peers;
  }
  let links:ReturnType<typeof joined>=[];
  function joinPosition(c:Curve,peers:typeof links){
    for(const {other,j} of peers){
      const delta=vector(c.points[point]).sub(vector(c.bind!.original[point]));
      const pos=vector(other.bind!.original[j]).add(delta);
      if(pos.distanceToSquared(vector(other.points[j]))<1e-12)continue;
      let target=store().curves.find(v=>v.bind?.key===other.bind!.key);
      if(!target){target=structuredClone(other);store().curves.push(target)}
      target.points[j]=pos.toArray();
    }
  }
  function relativeAxis(){
    const t=tangent(initialCurve!,point);
    return new T.Vector3(t.z,0,-t.x).normalize();
  }
  function begin(){
    origin=matrix(pose);
    originals=structuredClone(pieces());
    initialCurve=structuredClone(curve());
    links=initialCurve&&mode==='edit'?joined(initialCurve,point):[];
    children=structuredClone(store().groups.filter(g=>g.id!==groupId&&within(g,members)));
    paths=structuredClone(members.map(pathMember).filter((c):c is Curve=>!!c));
  }
  function apply(next:TransformOverride){
    const c=curve();
    if(c?.turnout)return;
    if(c&&initialCurve&&mode==='edit'){
      if(c.bind&&!handle&&fixedYardPoint(c.bind.key,point,c.points.length))return;
      const p=c.bind&&branches.has(c.bind.key)?projectBranch(c,point,vector(next.pos),handle):vector(next.pos);
      if(c.bind?.key.startsWith('lane:workshop:'))p.y=c.bind.original[point][1];
      if(c.bind&&!handle){
        const o=vector(c.bind.original[point]);
        p.sub(o).clampLength(0,3).add(o);
      }
      const shaping=next.rot.some(v=>v!==0)||next.scale.some(v=>v!==1);
      if(shaping||handle){
        const h=shaping?tangent(initialCurve,point).applyMatrix3(new T.Matrix3().setFromMatrix4(matrix(next))):p.sub(vector(c.points[point])).multiplyScalar(handle);
        if(c.bind){
          if(branchKey(c.bind.key))h.y=0;
          const span=c.bind.key.startsWith('lane:workshop:')?vector(c.points[point]).distanceTo(vector(c.points[point+1]??c.points[point-1])):(c.bind.end-c.bind.start)/(c.points.length-1);
          h.clampLength(.01,span*.49);
        }
        c.bezier=true;
        c.handles[point]=h.toArray();
      }
      else{
        c.handles[point]=initialCurve.handles[point]??null;
        c.points[point]=p.toArray();joinPosition(c,links);
      }
      pose=base(handle?vector(c.points[point]).addScaledVector(tangent(c,point),handle).toArray():c.points[point]);
    }else{
      const delta=matrix(next).multiply(origin.clone().invert());
      if(c&&initialCurve){
        if(c.bind)return;
        c.points=initialCurve.points.map(p=>vector(p).applyMatrix4(delta).toArray());
        c.handles=initialCurve.handles.map(h=>h?vector(h).applyMatrix3(new T.Matrix3().setFromMatrix4(delta)).toArray():null);
      }else{
        if(originals.length!==members.length)return;
        for(const child of children){
          const live=store().groups.find(v=>v.id===child.id);
          if(live)Object.assign(live,transform(delta.clone().multiply(matrix(child))));
        }
        for(const path of paths){
          const live=pathMember('r:'+path.id)!;
          live.points=path.points.map(p=>vector(p).applyMatrix4(delta).toArray());
          live.handles=path.handles.map(h=>h?vector(h).applyMatrix3(new T.Matrix3().setFromMatrix4(delta)).toArray():null);
        }
        writeParts(members,originals.map(p=>({...p,...transform(delta.clone().multiply(matrix(p)))})),scene);
        const g=group();
        if(g)Object.assign(g,next);
      }
      pose=next;
    }
    preview();
  }
  function commit(before:OverrideStore){
    host.commit(before);show();
  }
  function regroup(split=false){
    if(!members.length||(!split&&members.length<2)){host.toast('Shift + klik untuk memilih beberapa objek');return}
    const before=snapshotStore(),st=store();
    for(const k of members){
      const t=target(k);
      if(t?.part&&!st.ungrouped.includes(assemblyKey(t)))st.ungrouped.push(assemblyKey(t));
    }
    const exact=group()??st.groups.find(g=>g.members.length===members.length&&within(g,members));
    if(split&&exact){
      st.groups=st.groups.filter(g=>g!==exact);
      for(const child of st.groups)if(child.parent===exact.id)child.parent=exact.parent;
    }else if(!split&&st.groups.some(g=>g.members.some(k=>members.includes(k))&&!within(g,members)))return host.toast('Pilih seluruh koleksi sebelum membuat induk');
    groupId='';mode='object';
    if(!split){
      groupId=uid();
      for(const child of st.groups)if(!child.parent&&within(child,members))child.parent=groupId;
      st.groups.push({...base(center(bounds(pieces()))),id:groupId,label:'Grup '+(st.groups.length+1),members:members.slice()});
    }else members=members.slice(0,1);
    commit(before);
  }
  function savePrefab(){
    if(members.some(pathMember))return host.toast('Prefab hanya untuk komponen mesh');
    const parts=pieces();
    if(!parts.length||parts.length!==members.length){host.toast('Muat semua komponen lebih dulu');return}
    const before=snapshotStore();
    const g=group(),p={id:uid(),label:g?.label||parts[0].label,parts:template(parts,g??base(center(bounds(parts))))};
    store().prefabs.push(p);
    if(members.every(k=>k.startsWith('c:'))&&!store().groups.some(v=>v!==g&&v.members.some(k=>members.includes(k)))){
      if(g)g.prefab=p.id;
      else{
        groupId=uid();
        store().groups.push({...base(center(bounds(parts))),id:groupId,label:p.label,members:members.slice(),prefab:p.id});
      }
    }
    mode='object';commit(before);host.toast('Prefab disimpan di pustaka');
  }
  function addParts(parts:CustomObject[],origin:TransformOverride,label:string,prefab?:string){
    const st=store();st.custom.push(...parts);syncCustomObjects(scene);
    clear();mode='object';members=parts.map(p=>'c:'+p.id);groupId=uid();
    st.groups.push({...origin,id:groupId,label,prefab,members:members.slice()});
  }
  function spawn(){
    return camera.position.clone().addScaledVector(camera.getWorldDirection(new T.Vector3()),18);
  }
  function duplicate(linked=false){
    if(members.some(pathMember))return host.toast('Salin kurva secara terpisah');
    const before=snapshotStore(),c=curve();
    if(c){
      if(c.bind){host.toast('Ruas aktif hanya dapat memiliki satu koreksi');return}
      if(c.turnout)return host.toast('Salin rel sumber, lalu buat wesel baru');
      const copy=structuredClone(c);copy.id=uid();copy.label+=' · Salinan';delete copy.source;
      store().curves.push(copy);chooseCurve(copy,'object');
    }else{
      const parts=pieces(),g=group();
      if(!parts.length||parts.length!==members.length){host.toast('Dekati grup untuk memuat komponennya');return}
      const origin=g?{pos:g.pos,rot:g.rot,scale:g.scale}:base(center(bounds(parts)));
      let p=linked?store().prefabs.find(v=>v.id===g?.prefab):undefined;
      if(linked&&!p){
        p={id:uid(),label:g?.label||parts[0].label,parts:template(parts,origin)};
        store().prefabs.push(p);
        if(g&&members.every(k=>k.startsWith('c:')))g.prefab=p.id;
        else if(!g&&members.every(k=>k.startsWith('c:'))&&!store().groups.some(v=>v.members.some(k=>members.includes(k))))store().groups.push({...origin,id:uid(),members:members.slice(),label:p.label,prefab:p.id});
      }
      addParts(parts.map(v=>({...v,id:uid()})),origin,(g?.label||parts[0].label)+' · Salinan',p?.id);
      show();
    }
    host.startDuplicate(before);
  }
  function propagate(before:OverrideStore){
    if(members.length!==1||mode!=='edit')return;
    const g=store().groups.find(v=>v.prefab&&v.members.includes(members[0]));
    const p=store().prefabs.find(v=>v.id===g?.prefab);
    if(!g||!p)return;
    const i=g.members.indexOf(members[0]),src=custom(members[0]);
    if(!src||!p.parts[i]||JSON.stringify(src)===JSON.stringify(before.custom.find(o=>o.id===src.id)))return;
    p.parts[i]=template([src],g)[0];
    for(const other of store().groups){
      if(other.prefab!==p.id||other===g)continue;
      const dst=custom(other.members[i]);
      if(dst)Object.assign(dst,p.parts[i],transform(matrix(other).multiply(matrix(p.parts[i]))),{id:other.members[i].slice(2)});
    }
    syncCustomObjects(scene);
  }
  function hide(remove:boolean){
    const before=snapshotStore(),st=store(),c=curve();
    if(c){
      if(remove){
        st.curves=st.curves.filter(v=>v!==c&&!v.turnout?.some(r=>r.id===c.id));
        if(c.source)applyMany(c.source.map(k=>[k,null]));
      }else c.hidden=true;
    }else{
      const parts=pieces();
      if(parts.length!==members.length)return host.toast('Dekati grup untuk memuat komponennya');
      writeParts(members,parts.map(p=>({...p,hidden:true})),scene);
      if(remove){
        st.custom=st.custom.filter(p=>!members.includes('c:'+p.id));
        const removed=members.map(pathMember).map(p=>p?.id);
        st.curves=st.curves.filter(v=>!removed.includes(v.id)&&!v.turnout?.some(r=>removed.includes(r.id)));
        st.groups=st.groups.filter(g=>!g.members.some(k=>members.includes(k)));
        syncCustomObjects(scene);
      }
    }
    clear();mode='object';commit(before);
  }
  function add(type:Generator){
    const before=snapshotStore(),p=spawn();
    const across=new T.Vector3(1,0,0).applyQuaternion(camera.quaternion).setY(0).normalize();
    // Keep the initial handles in the unobscured part of the canvas at any zoom.
    const width=18*Math.tan(camera.fov*Math.PI/360)*camera.aspect/camera.zoom;
    const left=Math.min(.45,145/canvas.clientWidth*2);
    const half=Math.max(1,width*(.55-left*.45));
    p.addScaledVector(across,-width*left);
    const c=newCurve(type,[-half,0,half].map(x=>p.clone().addScaledVector(across,x).toArray()));
    if(type==='scatter'){
      if(!store().prefabs.length)return host.toast('Simpan satu prefab terlebih dahulu');
      c.prefab=store().prefabs[0].id;
    }
    store().curves.push(c);host.commit(before);chooseCurve(c);
  }
  function openBogor(native:Curve){
    const existing=store().curves.find(c=>c.bind?.key===native.bind!.key);
    if(existing&&!existing.hidden)return chooseCurve(existing);
    const before=snapshotStore(),c=existing??structuredClone(native);
    if(!existing)store().curves.push(c);
    delete c.hidden;host.commit(before);chooseCurve(c);
  }
  function activeRail(block?:Block){
    if(!block){
      const near=[...bogorCurves.values()].map(c=>({c,d:vector(c.points[4]).distanceTo(camera.position)})).sort((a,b)=>a.d-b.d)[0];
      if(near&&near.d<(currentLine()===false?600:100)){
        openBogor(near.c);host.focus(vector(near.c.points[4]),32);return;
      }
    }
    const b=block??allBlocks().filter(x=>!x.stop&&x.center.distanceTo(camera.position)<600)
      .sort((a,b)=>a.center.distanceToSquared(camera.position)-b.center.distanceToSquared(camera.position)).find(compatible);
    if(!b||!compatible(b))return host.toast('Pilih ruas bebas di luar stasiun, wesel, atau perlintasan');
    const native=nativeRail(b.key);
    if(native)return openBogor(native);
    const existing=store().curves.find(c=>c.bind?.key===b.key);
    if(existing)return chooseCurve(existing);
    const before=snapshotStore();
    const pts=[0,.25,.5,.75,1].map(u=>linePoint(b.id,b.start+u*(b.end-b.start)).toArray());
    const c=newCurve('rail',pts);
    c.label='Rel aktif · '+b.key;
    c.bind={key:b.key,line:b.id,start:b.start,end:b.end,original:structuredClone(pts)};
    store().curves.push(c);host.commit(before);chooseCurve(c);
    host.focus(b.center,32);
  }
  function convert(){
    const first=target(members[0]);
    if(!first?.part)return;
    if(first.part.name==='Rel'){
      const block=allBlocks().find(b=>b.key===first.scope);
      if(!block)return host.toast('Ruas ini merupakan bagian dari struktur tetap');
      return activeRail(block);
    }
    const prefix=first.part.id.slice(0,first.part.id.lastIndexOf('/')+1);
    const type=first.part.name==='Pagar'?'fence':first.part.name==='Jalan'?'road':'river';
    const step=type==='fence'?3:9;
    const rows=neighborsOf(first).filter(t=>t.part?.id.startsWith(prefix)&&t.part.slot===0)
      .map(t=>({t,z:Number(t.part!.id.split('/').at(-1)),pose:getTargetCurrentTransform(t)})).sort((a,b)=>a.z-b.z);
    let a=rows.findIndex(r=>r.t.part!.id===first.part!.id),b=a;
    if(a<0)return;
    while(a>0&&rows[a].z-rows[a-1].z<step+.1)a--;
    while(b+1<rows.length&&rows[b+1].z-rows[b].z<step+.1)b++;
    const run=rows.slice(a,b+1);
    const source=run.flatMap(r=>partsFor(assemblyKey(r.t)));
    if(source.some(k=>store().edits[k]))return host.toast('Pulihkan edit individual pada ruas ini sebelum konversi');
    const before=snapshotStore();
    const knots=run.map(r=>vector(r.pose.pos).addScaledVector(new T.Vector3(0,1,0),r.pose.scale[1]*(type==='fence'?-.5:.5)));
    const delta=(i:number)=>new T.Vector3(0,0,step/2).applyEuler(new T.Euler(...run[i].pose.rot));
    knots.unshift(knots[0].clone().sub(delta(0)));knots.push(knots.at(-1)!.clone().add(delta(run.length-1)));
    const c=newCurve(type,knots.map(p=>p.toArray()));c.source=source;
    c.width=run[0].pose.scale[0];c.color=first.colorHex;c.sidewalk=false;
    if(type==='fence')c.height=run[0].pose.scale[1];
    store().curves.push(c);
    applyMany(source.map(k=>[k,{...getTargetCurrentTransform(getLiveTarget(k)!),hidden:true}]));
    host.commit(before);chooseCurve(c);
  }
  const button=(action:string,text:string,disabled=false)=>'<button type="button" class="ed-btn" data-op="'+esc(action)+'" '+(disabled?'disabled':'')+'>'+esc(text)+'</button>';
  function render(el:HTMLElement){
    if(stroke){
      el.innerHTML='<div class="ed-card">Klik beruntun · Hijau: sambung otomatis · Alt: tanpa snap<br>'+button('finish','Selesai (Enter)')+button('cancel','Batal (Esc)')+'</div>';
      el.onclick=e=>{const op=(e.target as HTMLElement).dataset.op;if(op)finishRail(op==='finish')};
      return;
    }
    const c=curve(),g=group(),t=target(members[0]??'');
    const kit=Boolean(c||g||members.length>1);
    const nav=Object.entries({object:'Objek',edit:'Edit',procedural:'Prosedural'}).map(([key,label])=>
      '<button type="button" data-op="mode/'+key+'" aria-pressed="'+(key===mode)+'">'+label+'</button>').join('');
    let html='<div class="wc-mode">'+nav+'</div>';
    const row=(...contents:string[])=>'<div class="wc-row">'+contents.join('')+'</div>';
    const card=(title:string,content:string)=>'<section class="ed-card wc-section"><h4>'+esc(title)+'</h4>'+content+'</section>';
    const hint=(text:string)=>'<small>'+esc(text)+'</small>';
    if(c?.turnout){
      html+=card('Wesel',hint('Mengikuti kedua rel sumber. Trigger pada lintasan Bogor. Tidak mengalihkan jadwal kereta.')+row(button('focus','Fokus'),button('delete','Lepas wesel')));
    }else if(c){
      const numeric=(key:keyof Curve,label:string,min:number,max:number,step=.1)=>
        '<label class="ed-field">'+label+'<input type="number" min="'+min+'" max="'+max+'" step="'+step+'" data-param="'+key+'" value="'+Number(c[key])+'"></label>';
      const check=(key:keyof Curve,label:string)=>'<label class="wc-flag"><input type="checkbox" data-param="'+key+'" '+(c[key]?'checked':'')+'>'+label+'</label>';
      const pickPoint='<select aria-label="Titik kontrol" data-point>'+c.points.map((_,i)=>
        '<option value="'+i+'" '+(i===point?'selected':'')+'>Titik '+(i+1)+' / '+c.points.length+'</option>').join('')+'</select>';
      html+=card(c.bind?'Lintasan simulasi':generators[c.type]+' · '+c.points.length+' titik',
        '<input aria-label="Nama kurva" data-name value="'+esc(c.label)+'">'+
        (c.bind?hint(branchKey(c.bind.key)?'Geser menyamping hingga 3 m. Tidak mengubah pilihan rute.':'Koreksi maksimal 3 m per titik. Kereta dan rel mengikuti jalur ini.'):c.type==='rail'?hint('Rel dekorasi. Gunakan Rel aktif untuk mengubah lintasan kereta.'): '')+
        row(button('focus','Fokus'),button('duplicate','Salin',!!c.bind),button('delete',c.source||c.bind?'Pulihkan':'Hapus')));
      if(mode==='edit'){
        html+=card(handle?'Tangen Bézier':'Titik kontrol',
          row(button('prev','‹'),pickPoint,button('next','›'))+
          (c.bind?row(button('restore-knot','Reset titik'),button('auto','Tangen otomatis')):row(button('insert','Sisip'),button('extend','Perpanjang'),button('drop','Hapus titik',c.points.length<=2))+
          row(check('bezier','Bézier'),button('auto','Tangen otomatis',!c.bezier))+button('ground','Tempel ke tanah'))+
          hint('G geser · G G melintang relatif rel · R putar tangen · S panjang gagang · X/Y/Z kunci sumbu.'));
      }
      if(eligibleRail(c)){
        const options=store().curves.flatMap((v,k)=>v===c||!eligibleRail(v)||v.gauge!==c.gauge?[]:v.points.map((_,j)=>{
          const d=anchor(v,j).distanceTo(anchor(c,point));
          return {d,html:'<option value="'+k+':'+j+'">'+esc(v.label)+' #'+(k+1)+' · titik '+(j+1)+' · '+d.toFixed(1)+' m</option>'};
        })).filter(v=>v.d>=1&&v.d<=300).sort((a,b)=>a.d-b.d);
        html+=card('Wesel · dari titik '+(point+1),options.length?'<select data-target-rail aria-label="Tujuan wesel">'+options.map(v=>v.html).join('')+'</select>'+button('turnout','Sambungkan rel'):hint('Buka atau gambar rel kedua dengan lebar sepur sama dalam 300 m.'));
      }
      if(mode==='procedural'&&!c.bind){
        const type=c.type;
        let fields='<label class="ed-field">Warna<input type="color" data-param="color" value="'+esc(c.color)+'"></label>';
        fields+=numeric('offset','Offset (m)',-100,100);
        if(!c.bezier)fields+=numeric('radius','Radius tikungan (m)',0,2000);
        if(type==='lamps'||type==='rail'&&c.lamps){
          fields+=row(check('reverse','Balik sisi'),check('doubleLamp','Dua lengan'));
          if(type==='rail')fields+=numeric('lampSpacing','Jarak lampu (m)',2,200);
        }
        if(type==='rail'&&c.wire)fields+=numeric('wireSpacing','Jarak tiang LAA (m)',2,100);
        if(type==='rail'&&(c.left||c.right))fields+=numeric('fenceSpacing','Jarak tiang pagar (m)',.5,20);
        if(type==='road'||type==='river')fields+=numeric('width','Lebar (m)',.3,100);
        if(type==='river')fields+=numeric('depth','Kedalaman (m)',.08,12)+numeric('bank','Lebar tepi (m)',0,12);
        if(type==='road')fields+=numeric('lanes','Jumlah lajur',1,8,1)+row(check('sidewalk','Trotoar'),check('markings','Marka'));
        if(type==='rail')fields+=numeric('gauge','Sepur (m)',.4,3,.001)+numeric('tracks','Jumlah jalur',1,6,1)+
          '<div class="wc-flags">'+check('rail','Rel')+check('ballast','Balas')+check('sleepers','Bantalan')+check('wire','LAA')+check('left','Pagar kiri')+check('right','Pagar kanan')+check('lamps','Lampu')+'</div>';
        if(type==='trees')fields+=numeric('seed','Seed',0,100000,1)+numeric('variation','Variasi ukuran',0,.9,.05);
        if(type==='lamps'||type==='wire'||type==='fence')fields+=numeric('height','Tinggi (m)',.1,30);
        if(type==='wire'||type==='rail'&&c.wire)fields+=numeric('sag','Lendutan (m)',0,3);
        if(type==='fence'||type==='rail'&&(c.left||c.right))fields+=numeric('gapStart','Awal bukaan (m)',0,100000)+numeric('gapLength','Panjang bukaan (m)',0,100000);
        if(type!=='river')fields+=numeric('spacing',type==='rail'?'Jarak bantalan (m)':type==='road'?'Jarak marka (m)':'Jarak (m)',.25,200,.01);
        if(type==='scatter')fields+='<select aria-label="Prefab" data-param="prefab">'+store().prefabs.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===c.prefab?'selected':'')+'>'+esc(p.label)+'</option>').join('')+'</select>';
        html+=card('Generator',fields);
      }else if(!c.bind)html+=button('mode/procedural','Atur generator');
    }else if(members.length){
      const title=g?.label||t?.part?.name||'Seleksi';
      const tag=t?.part?.name;
      let content=g?'<input aria-label="Nama grup" data-name value="'+esc(title)+'">':'';
      if(tag&&['Pagar','Jalan','Sungai','Rel'].includes(tag))content+=button('convert',tag==='Rel'?'Edit lintasan aktif':'Ubah ruas menjadi kurva');
      content+=row(button('group','Grup',members.length<2||!!g),button('split','Pisahkan',!kit),button('save','Simpan prefab'));
      if(kit)content+=row(button('focus','Fokus'),button('duplicate','Salin'),button('linked','Salin tertaut'))+
        row(button('center','Pusatkan pivot'),button('pivot','Pivot ke dasar'),button('delete','Hapus'));
      const linked=g?.prefab||store().groups.find(v=>v.members.includes(members[0]))?.prefab;
      if(linked)content+=hint('Tertaut. Perubahan komponen diterapkan ke semua salinan.')+(g?button('unlink','Putus tautan'):'');
      if(kit)content+=hint('Klik dua kali untuk mengedit satu komponen.');
      html+=card(title+' · '+members.length,content);
    }
    if(kit){
      const field=(key:'pos'|'rot'|'scale',name:string)=>'<div class="ed-vec-label">'+name+'</div><div class="ed-vec-row">'+
        pose[key].map((n,i)=>'<label class="ed-axis-input ax-'+ 'xyz'[i]+'"><span>'+'XYZ'[i]+'</span><input type="text" inputmode="decimal" data-transform="'+key+i+'" value="'+Number((n*(key==='rot'?180/Math.PI:1)).toFixed(4))+'"></label>').join('')+'</div>';
      if(!c?.turnout&&(!c?.bind||mode==='edit'))html+=card('Transformasi',field('pos','Posisi (m)')+(c&&mode==='edit'?'':field('rot','Rotasi (°)')+field('scale','Skala')));
    }
    if((!c&&!members.length)||mode==='procedural'){
      const buttons=Object.entries(generators).map(([key,label])=>button('add/'+key,label)).join('');
      html+=card('Kurva baru','<div class="wc-grid">'+buttons+'</div>'+button('active','Rel aktif terdekat')+hint('Shift + A untuk menambah objek atau kurva.'));
    }
    const library=store().prefabs.map(p=>row(button('place/'+p.id,p.label),button('forget/'+p.id,'Hapus'))).join('');
    if(library&&(!members.length||kit||mode==='procedural'))html+=card('Pustaka prefab',library+hint('Klik nama untuk menempatkan salinan tertaut.'));
    const paths=store().curves.map(v=>button('curve/'+v.id,(v.hidden?'○ ':'')+v.label)).join('');
    const groups=store().groups.map(v=>{
      const parent=store().groups.find(p=>p.id===v.parent);
      return button('select/'+v.id,(parent?(parent.label||'Koleksi')+' / ':'')+(v.label||'Grup')+' · '+v.members.length);
    }).join('');
    if((paths||groups)&&(!members.length||kit||mode==='procedural'))html+=card('Kurva & grup',paths+groups);
    el.innerHTML=html;
    el.onclick=e=>{
      const op=(e.target as HTMLElement).closest('button')?.dataset.op;
      if(!op)return;
      const [action,...rest]=op.split('/'),id=rest.join('/');
      if(action==='turnout'&&c){
        const [k,j]=el.querySelector<HTMLSelectElement>('[data-target-rail]')!.value.split(':').map(Number);
        const link=connect(c,point,store().curves[k],j);
        if(!link||store().curves.some(v=>v.turnout&&link.turnout!.every(a=>v.turnout!.some(b=>a.id===b.id&&a.index===b.index))))return host.toast('Sambungan tidak valid atau sudah ada');
        const before=snapshotStore();store().curves.push(link);host.commit(before);chooseCurve(link);return;
      }
      if(action==='mode'){
        if(c?.turnout)return host.toast('Edit titik pada rel sumber');
        if(c?.bind&&id!=='edit'){host.toast('Ruas aktif hanya bisa diedit per titik');return}
        mode=id as typeof mode;handle=0;
        if(mode==='object'&&members.length===1&&!g)return pick(single(members[0]));
        if(mode==='edit'&&members.length&&!c)return pick(single(members[0]),false,true);
        if(mode==='edit')host.translate();
        show();return;
      }
      if(action==='add')return add(id as Generator);
      if(action==='convert')return convert();
      if(action==='active')return activeRail();
      if(action==='group'||action==='split')return regroup(action==='split');
      if(action==='save')return savePrefab();
      if(action==='duplicate'||action==='linked')return duplicate(action==='linked');
      if(action==='delete')return hide(true);
      if(action==='focus')return focus();
      if(action==='curve'){
        const other=store().curves.find(v=>v.id===id);
        if(other){if(other.hidden){const b=snapshotStore();delete other.hidden;host.commit(b)}chooseCurve(other);focus()}
        return;
      }
      if(action==='select'){
        const other=store().groups.find(v=>v.id===id);
        if(other){clear();members=other.members.slice();groupId=other.id;mode='object';show();focus()}
        return;
      }
      const before=snapshotStore();
      if(action==='place'||action==='forget'){
        const p=store().prefabs.find(v=>v.id===id);
        if(!p)return;
        if(action==='place'){
          const origin=base(spawn().toArray());
          addParts(instantiate(p,origin),origin,p.label,id);
        }else{
          if(store().curves.some(v=>v.prefab===id))return host.toast('Prefab masih dipakai kurva');
          for(const item of store().groups)if(item.prefab===id)delete item.prefab;
          store().prefabs=store().prefabs.filter(v=>v!==p);
        }
        return commit(before);
      }
      if(action==='unlink'&&g){delete g.prefab;return commit(before)}
      if(action==='pivot'||action==='center'){
        const box=bounds(pieces());
        if(box.isEmpty())return;
        const pos=center(box);
        if(action==='pivot')pos[1]=box.min.y;
        if(g){g.pos=pos;delete g.prefab;commit(before)}
        else{pose.pos=pos;host.refresh()}
        return;
      }
      if(!c)return;
      if(['drop','insert'].includes(action)&&store().curves.some(v=>v.turnout?.some(r=>r.id===c.id)))return host.toast('Lepas wesel sebelum mengubah urutan titik');
      handle=0;
      if(action==='prev'||action==='next'){point=clampPoint(c,point+(action==='prev'?-1:1));return show()}
      if(action==='restore-knot'&&c.bind){
        c.points[point]=[...c.bind.original[point]];
        joinPosition(c,joined(c,point));
        const key=c.bind.key;
        c.handles[point]=(branches.has(key)?worldBranch(key):nativeRail(key))?.handles[point]??null;
      }
      if(action==='auto')c.handles[point]=null;
      if(action==='ground')for(const p of c.points){
        const y=terrainHeight(p[0],p[2]);
        if(y!==undefined)p[1]=y+(c.type==='rail' ? .49 : .04);
      }
      if(action==='drop'&&c.points.length>2){c.points.splice(point,1);c.handles.splice(point,1)}
      if(action==='insert'||action==='extend'){
        if(c.points.length>=512)return host.toast('Maksimal 512 titik per kurva');
        const i=action==='insert'?Math.min(point,c.points.length-2):c.points.length-1;
        const p=vector(c.points[i]);
        if(action==='insert')p.lerp(vector(c.points[i+1]),.5);
        else p.add(p.clone().sub(vector(c.points[i-1])).normalize().multiplyScalar(10));
        point=i+1;c.points.splice(point,0,p.toArray());c.handles.splice(point,0,null);
      }
      commit(before);
    };
    el.onchange=e=>{
      const input=e.target as HTMLInputElement, data=input.dataset;
      const before=snapshotStore();
      if(data.point!==undefined&&c){point=Number(input.value);handle=0;return show()}
      if(data.name!==undefined&&(c||g)){
        const item=c??g!;item.label=input.value.trim()||item.label;
      }else if(data.param&&c){
        const value=input.type==='checkbox'?input.checked:input.type==='number'?
          T.MathUtils.clamp(Number(input.value),Number(input.min),Number(input.max)):input.value;
        Object.assign(c,{[data.param]:value});
      }else if(data.transform){
        const next=structuredClone(pose),key=data.transform.slice(0,-1) as 'pos'|'rot'|'scale';
        const n=Number(input.value);
        if(!Number.isFinite(n))return show();
        next[key][Number(data.transform.at(-1))]=key==='rot'?n*Math.PI/180:key==='scale'?Math.max(.005,n):n;
        begin();apply(next);
        host.commit(before);host.refresh();return;
      }else return;
      commit(before);
    };
  }
  function focus(){
    const c=curve(),box=c?new T.Box3().setFromPoints(c.points.map(vector)):bounds(pieces());
    host.focus(box.isEmpty()?vector(pose.pos):box.getCenter(new T.Vector3()),Math.max(2,box.getSize(new T.Vector3()).length()*.6));
  }
  function restore(){
    if(curveId&&!curve())clear();
    if(groupId&&!group())groupId='';
    members=members.filter(k=>!k.startsWith('c:')||custom(k));
    if(!groupId&&mode==='object'&&members.length){
      groupId=store().groups.find(g=>g.members.length===members.length&&g.members.every(k=>members.includes(k)))?.id??'';
    }
    resetPose();syncCurves(scene);guides.invalidate();
  }
  function sync(){
    const st=store();
    for(const g of st.groups){
      const kept=g.members.filter(k=>k.startsWith('c:')?custom(k):k.startsWith('r:')?pathMember(k):true);
      if(kept.length!==g.members.length){g.members=kept;delete g.prefab}
    }
    st.groups=st.groups.filter(g=>g.members.length);
    for(const g of st.groups)if(g.parent&&!st.groups.some(p=>p.id===g.parent))delete g.parent;
    syncCurves(scene);preview();guides.invalidate();
  }
  return {drawRail,drawAt,finishRail,drawing:()=>!!stroke,updateGuides:()=>guides.update(store().curves),
    clear,hit,extendAt,render,pick,show,begin,apply,regroup,duplicate,savePrefab,add,hide,focus,sync,restore,propagate,preview,
    pose:()=>pose,curve,group,relativeAxis,pointMode:()=>!!curve()&&mode==='edit',
    isKit:()=>!!curve()||members.length>1||!!group(),selected:()=>members.slice()};
}
