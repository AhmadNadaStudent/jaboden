import * as T from 'three';
import {applyMany,assemblyKey,composeWorldMatrix,decomposeWorldMatrix,getLiveTarget,getOverrideStore as store,
  getTargetCurrentTransform,moveCustom,neighborsOf,partsFor,snapshotStore,syncCustomObjects,type CustomObject,type OverrideStore,
  type TransformOverride,type Vec3} from './overrides';
import {generators,newCurve,polyline,tangent,uid,vector,type Assembly,type Curve,type Generator,type Prefab} from './curveData';
import {syncCurves} from './curveRuntime';
import {linePoint} from './geometry';
import {allBlocks,terrainHeight,type Block} from './spatial';
import {itinerary,withAlignment} from './line';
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
const target=(key:string)=>key.startsWith('p:')?getLiveTarget(key.slice(2)):undefined;
const single=(key:string):Picked=>key.startsWith('p:')?{kind:'procedural',key:key.slice(2)}:{kind:'custom',id:key.slice(2)};
function member(key:string):CustomObject|undefined{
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
          if(c.bezier&&!c.bind&&i===point){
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
  function hit(x:number,y:number){
    const rect=canvas.getBoundingClientRect();
    let best=14,index=-1;
    markers.forEach(({p},i)=>{
      const v=p.clone().project(camera);
      const d=Math.hypot(rect.left+(v.x+1)*rect.width/2-x,rect.top+(1-v.y)*rect.height/2-y);
      if(Math.abs(v.z)<=1&&d<best){best=d;index=i}
    });
    if(index<0)return false;
    const m=markers[index];point=m.i;handle=m.h;show();return true;
  }
  function resetPose(){
    const c=curve();
    if(c){
      point=clampPoint(c,point);
      if(!c.bezier||c.bind)handle=0;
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
    return T.MathUtils.clamp(i,c.bind?1:0,c.points.length-(c.bind?2:1));
  }
  function show(){
    resetPose();
    if(curve()||members.length>1||group())host.show({kind:'kit',id:curveId||groupId||'multi'});
    else host.show(members.length?single(members[0]):null);
  }
  function clear(){
    stroke=undefined;cursor.visible=false;
    members=[];curveId=groupId='';point=handle=0;preview();
  }
  function chooseCurve(c:Curve,next:typeof mode='edit'){
    clear();curveId=c.id;mode=next;point=Math.floor(c.points.length/2);
    host.translate();show();
  }
  function pick(s:Picked|null,extend=false,part=false){
    if(!s){if(!extend){clear();mode='object';show()}return}
    if(s.kind==='kit'){
      const c=store().curves.find(v=>v.id===s.id);
      if(c)chooseCurve(c,part?'edit':'object');
      return;
    }
    const k=keyOf(s),t=target(k);
    if(part)mode='edit';
    else if(curveId)mode='object';
    if(!extend&&!part&&t?.part?.name==='Rel'){
      const bound=store().curves.find(v=>v.bind?.key===t.scope&&!v.hidden);
      if(bound)return chooseCurve(bound);
    }
    const g=store().groups.find(v=>v.members.includes(k));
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
  function begin(){
    origin=matrix(pose);
    originals=structuredClone(pieces());
    initialCurve=structuredClone(curve());
  }
  function apply(next:TransformOverride){
    const c=curve();
    if(c&&initialCurve&&mode==='edit'){
      const p=vector(next.pos);
      if(c.bind){
        const o=vector(c.bind.original[point]);
        p.sub(o).clampLength(0,3).add(o);
      }
      if(handle)c.handles[point]=p.sub(vector(c.points[point])).multiplyScalar(handle).toArray();
      else c.points[point]=p.toArray();
      pose=base(handle?next.pos:c.points[point]);
    }else{
      const delta=matrix(next).multiply(origin.clone().invert());
      if(c&&initialCurve){
        if(c.bind)return;
        c.points=initialCurve.points.map(p=>vector(p).applyMatrix4(delta).toArray());
        c.handles=initialCurve.handles.map(h=>h?vector(h).applyMatrix3(new T.Matrix3().setFromMatrix4(delta)).toArray():null);
      }else{
        if(originals.length!==members.length)return;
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
    st.groups=st.groups.filter(g=>!g.members.some(k=>members.includes(k)));
    groupId='';mode='object';
    if(!split){
      groupId=uid();
      st.groups.push({...base(center(bounds(pieces()))),id:groupId,label:'Grup '+(st.groups.length+1),members:members.slice()});
    }else members=members.slice(0,1);
    commit(before);
  }
  function savePrefab(){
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
    const before=snapshotStore(),c=curve();
    if(c){
      if(c.bind){host.toast('Ruas aktif hanya dapat memiliki satu koreksi');return}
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
        st.curves=st.curves.filter(v=>v!==c);
        if(c.source)applyMany(c.source.map(k=>[k,null]));
      }else c.hidden=true;
    }else{
      const parts=pieces();
      if(parts.length!==members.length)return host.toast('Dekati grup untuk memuat komponennya');
      writeParts(members,parts.map(p=>({...p,hidden:true})),scene);
      if(remove){
        st.custom=st.custom.filter(p=>!members.includes('c:'+p.id));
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
  function activeRail(block?:Block){
    const b=block??allBlocks().filter(x=>!x.stop&&x.center.distanceTo(camera.position)<600)
      .sort((a,b)=>a.center.distanceToSquared(camera.position)-b.center.distanceToSquared(camera.position)).find(compatible);
    if(!b||!compatible(b))return host.toast('Pilih ruas bebas di luar stasiun, wesel, atau perlintasan');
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
    if(c){
      const numeric=(key:keyof Curve,label:string,min:number,max:number,step=.1)=>
        '<label class="ed-field">'+label+'<input type="number" min="'+min+'" max="'+max+'" step="'+step+'" data-param="'+key+'" value="'+Number(c[key])+'"></label>';
      const check=(key:keyof Curve,label:string)=>'<label class="wc-flag"><input type="checkbox" data-param="'+key+'" '+(c[key]?'checked':'')+'>'+label+'</label>';
      const pickPoint='<select aria-label="Titik kontrol" data-point>'+c.points.map((_,i)=>
        '<option value="'+i+'" '+(i===point?'selected':'')+(c.bind&&(i===0||i===c.points.length-1)?' disabled':'')+'>Titik '+(i+1)+' / '+c.points.length+'</option>').join('')+'</select>';
      html+=card(c.bind?'Lintasan simulasi':generators[c.type]+' · '+c.points.length+' titik',
        '<input aria-label="Nama kurva" data-name value="'+esc(c.label)+'">'+
        (c.bind?hint('Ujung terkunci. Koreksi maksimal 3 m per titik. Kereta dan rel mengikuti jalur ini.'):c.type==='rail'?hint('Rel dekorasi. Gunakan Rel aktif untuk mengubah lintasan kereta.'): '')+
        row(button('focus','Fokus'),button('duplicate','Salin',!!c.bind),button('delete',c.source||c.bind?'Pulihkan':'Hapus')));
      if(mode==='edit'){
        html+=card(handle?'Tangen Bézier':'Titik kontrol',
          row(button('prev','‹'),pickPoint,button('next','›'))+
          (c.bind?button('restore-knot','Reset titik'):row(button('insert','Sisip'),button('extend','Perpanjang'),button('drop','Hapus titik',c.points.length<=2))+
          row(check('bezier','Bézier'),button('auto','Tangen otomatis',!c.bezier))+button('ground','Tempel ke tanah'))+
          hint(c.bind?'Pilih titik tengah dan tekan G untuk menggeser.':'Klik titik putih atau gagang biru lalu tekan G. Ctrl + klik tanah untuk menyambung kurva.'));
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
      if(!c?.bind||mode==='edit')html+=card('Transformasi',field('pos','Posisi (m)')+(c&&mode==='edit'?'':field('rot','Rotasi (°)')+field('scale','Skala')));
    }
    if((!c&&!members.length)||mode==='procedural'){
      const buttons=Object.entries(generators).map(([key,label])=>button('add/'+key,label)).join('');
      html+=card('Kurva baru','<div class="wc-grid">'+buttons+'</div>'+button('active','Rel aktif terdekat')+hint('Shift + A untuk menambah objek atau kurva.'));
    }
    const library=store().prefabs.map(p=>row(button('place/'+p.id,p.label),button('forget/'+p.id,'Hapus'))).join('');
    if(library&&(!members.length||kit||mode==='procedural'))html+=card('Pustaka prefab',library+hint('Klik nama untuk menempatkan salinan tertaut.'));
    const paths=store().curves.map(v=>button('curve/'+v.id,(v.hidden?'○ ':'')+v.label)).join('');
    const groups=store().groups.map(v=>button('select/'+v.id,v.label||'Grup')).join('');
    if((paths||groups)&&(!members.length||kit||mode==='procedural'))html+=card('Kurva & grup',paths+groups);
    el.innerHTML=html;
    el.onclick=e=>{
      const op=(e.target as HTMLElement).closest('button')?.dataset.op;
      if(!op)return;
      const [action,id]=op.split('/');
      if(action==='mode'){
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
      handle=0;
      if(action==='prev'||action==='next'){point=clampPoint(c,point+(action==='prev'?-1:1));return show()}
      if(action==='restore-knot'&&c.bind)c.points[point]=[...c.bind.original[point]];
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
    resetPose();syncCurves(scene);
  }
  function sync(){
    const st=store();
    st.groups=st.groups.filter(g=>g.members.every(k=>!k.startsWith('c:')||custom(k)));
    syncCurves(scene);preview();
  }
  return {drawRail,drawAt,finishRail,drawing:()=>!!stroke,
    clear,hit,extendAt,render,pick,show,begin,apply,regroup,duplicate,savePrefab,add,hide,focus,sync,restore,propagate,preview,
    pose:()=>pose,curve,group,pointMode:()=>!!curve()&&mode==='edit',
    isKit:()=>!!curve()||members.length>1||!!group(),selected:()=>members.slice()};
}
