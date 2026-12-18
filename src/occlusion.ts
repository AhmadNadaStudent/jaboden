import * as T from 'three';

// Conservative CPU occlusion for stationary scenery. Each opaque wall casts
// a five-plane volume from the eye. A batch must fit wholly inside one volume.
// Preserve shadow casters near the sun and leave all moving stock alone.
type Face={points:T.Vector3[];center:T.Vector3;area:number;score:number;halfDepth:number;normal:T.Vector3};
const axis=new T.Vector3(),temp=new T.Matrix4();
function walls(mesh:T.InstancedMesh){
  const result:Face[]=[];
  const m=mesh.material;
  if(mesh.geometry.type!=='BoxGeometry'||!(m instanceof T.MeshStandardMaterial)||
    m.transparent||!m.visible||m.opacity<1||!m.depthWrite||m.alphaMap||m.alphaTest||m.displacementMap)return result;
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,temp);
    temp.premultiply(mesh.matrixWorld);
    const lengths=axis.setFromMatrixScale(temp).toArray();
    const side=lengths.indexOf(Math.min(...lengths)),u=(side+1)%3,v=(side+2)%3;
    if(Math.min(lengths[u],lengths[v])<3||lengths[u]*lengths[v]<32)continue;
    // Inset the rectangle from the real box edges to allow for rasterisation.
    const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>
      new T.Vector3().setComponent(u,a*.485).setComponent(v,b*.485).applyMatrix4(temp));
    const normal=new T.Plane().setFromCoplanarPoints(points[0],points[1],points[2]).normal;
    const halfDepth=Math.abs(normal.dot(axis.setFromMatrixColumn(temp,side)))*.5;
    result.push({points,area:lengths[u]*lengths[v],normal,halfDepth,center:new T.Vector3().setFromMatrixPosition(temp),score:0});
  }
  return result;
}

function volume(){
  const planes=Array.from({length:5},()=>new T.Plane());
  function build({points,center,halfDepth}:Face,eye:T.Vector3){
    const face=planes[4].setFromCoplanarPoints(points[0],points[1],points[2]);
    if(face.distanceToPoint(eye)>0)face.negate();
    // A free camera may pass through opaque meshes. Don't use a wall
    // while the eye or near plane is inside it.
    if(face.distanceToPoint(eye)>-halfDepth-.35)return false;
    for(let i=0;i<4;i++){
      const plane=planes[i].setFromCoplanarPoints(eye,points[i],points[(i+1)%4]);
      if(plane.distanceToPoint(center)<0)plane.negate();
    }
    return true;
  }
  function contains(s:T.Sphere){
    for(let i=4;i>=0;i--)if(planes[i].distanceToPoint(s.center)<s.radius+.04)return false;
    return true;
  }
  return {build,contains};
}

export function sceneryCulling(){
  const cache=new WeakMap<T.InstancedMesh,{bounds:T.Sphere;faces:Face[];ver:number}>();
  const volumes=Array.from({length:16},volume);
  const frustum=new T.Frustum(),vp=new T.Matrix4(),backward=new T.Vector3();
  const hidden:T.InstancedMesh[]=[],visible:T.InstancedMesh[]=[],faces:Face[]=[];
  function hide(scene:T.Scene,camera:T.Camera,shadowRange:number){
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(vp);
    const eye=camera.position;
    backward.setFromMatrixColumn(camera.matrixWorld,2);
    visible.length=faces.length=0;
    function collect(obj:T.Object3D){
      if(!(obj instanceof T.InstancedMesh)||!obj.boundingSphere||obj.children.length||
        obj.instanceMatrix.usage!==T.StaticDrawUsage)return;
      const ver=Number(obj.userData.boundsVersion??0);
      let item=cache.get(obj);
      if(!item||item.ver!==ver){
        item={bounds:obj.boundingSphere.clone().applyMatrix4(obj.matrixWorld),faces:walls(obj),ver};
        cache.set(obj,item);
      }
      if(!frustum.intersectsSphere(item.bounds))return;
      for(const face of item.faces){
        const d=eye.distanceToSquared(face.center);
        if(d>250*250||d<.25)continue;
        const facing=Math.abs(axis.subVectors(eye,face.center).dot(face.normal));
        if(facing<face.halfDepth+.35||axis.dot(backward)<-Math.sqrt(face.area))continue;
        face.score=face.area*facing/(d*Math.sqrt(d));
        if(face.score>.008)faces.push(face);
      }
      if(!obj.castShadow||item.bounds.distanceToPoint(eye)>shadowRange)visible.push(obj);
    }
    for(const child of scene.children)if(child.visible&&child.userData.staticScenery)child.traverseVisible(collect);
    faces.sort((a,b)=>b.score-a.score);
    let count=0;
    for(const face of faces){
      if(volumes[count].build(face,eye))count++;
      if(count===volumes.length)break;
    }
    for(const mesh of visible){
      const bounds=cache.get(mesh)!.bounds;
      for(let i=0;i<count;i++)if(volumes[i].contains(bounds)){
        mesh.visible=false;hidden.push(mesh);break;
      }
    }
    return hidden.length;
  }
  function restore(){
    for(const mesh of hidden)mesh.visible=true;
    hidden.length=0;
  }
  return {hide,restore};
}
