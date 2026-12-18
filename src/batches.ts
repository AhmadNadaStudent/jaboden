import * as T from 'three';

// Keep attributes and draw state identical. Only the diffuse tint varies
// within a palette. Mapped, weathered and animated surfaces stay independent.
const palette=new Map<string,T.MeshStandardMaterial>();
const packed=new WeakSet<T.Object3D>();

import {graphics,isIOS} from './graphics';
import {disposeTextureSafe,partTags,tagInstance} from './model';
export function packPaint(root:T.Object3D){
  if(packed.has(root))return;
  packed.add(root);
  const bins=new Map<string,T.InstancedMesh[]>();
  for(const child of root.children){
    if(child instanceof T.Group){packPaint(child);continue}
    if(!(child instanceof T.InstancedMesh)||child.instanceColor||child.children.length||
      child.instanceMatrix.usage!==T.StaticDrawUsage||!child.visible||child.name||
      !child.matrix.equals(identity)||child.position.lengthSq()||child.rotation.x||child.rotation.y||child.rotation.z||
      !child.scale.equals(unit))continue;
    const m=child.material;
    if(!(m instanceof T.MeshStandardMaterial)||m.type!=='MeshStandardMaterial'||m.transparent||
      m.map||m.normalMap||m.emissiveMap||m.alphaMap||m.roughnessMap||m.metalnessMap||m.displacementMap||
      m.aoMap||m.lightMap||m.bumpMap||m.envMap||m.vertexColors||m.emissive.getHex()||
      m.onBeforeCompile!==T.Material.prototype.onBeforeCompile||m.polygonOffset||m.alphaTest||
      m.side!==T.FrontSide||m.opacity!==1||!m.depthWrite||!m.depthTest||m.flatShading||m.wireframe)continue;
    const key=[m.roughness,m.metalness,m.fog,m.toneMapped,child.layers.mask,child.geometry.id,
      child.castShadow,child.receiveShadow,child.renderOrder].join('/');
    let bin=bins.get(key);
    if(!bin)bins.set(key,bin=[]);
    bin.push(child);
  }
  for(const [key,meshes] of bins){
    if(meshes.length<2)continue;
    const [first]=meshes;
    let mat=palette.get(key);
    if(!mat){
      mat=(first.material as T.MeshStandardMaterial).clone();
      mat.color.set(0xffffff);palette.set(key,mat);
    }
    const batch=new T.InstancedMesh(first.geometry,mat,meshes.reduce((n,o)=>n+o.count,0));
    batch.castShadow=first.castShadow;batch.receiveShadow=first.receiveShadow;
    batch.layers.mask=first.layers.mask;batch.renderOrder=first.renderOrder;
    let offset=0;
    for(const mesh of meshes){
      batch.instanceMatrix.array.set(mesh.instanceMatrix.array,offset*16);
        partTags.get(mesh)?.forEach((part,i)=>tagInstance(batch,offset+i,part));
      for(let i=0;i<mesh.count;i++)batch.setColorAt(offset++,(mesh.material as T.MeshStandardMaterial).color);
      root.remove(mesh);mesh.dispose();
    }
    batch.computeBoundingSphere();
    root.add(batch);
  }
}
const identity=new T.Matrix4(),unit=new T.Vector3(1,1,1);

// Replace identical assemblies with one indexed prototype, in car coordinates.
// Each frame, upload one transform per car instead of one per screw, grab rail
// or window. The built-in instance path works for depth and SSR as well.
function prototypeOf(mesh:T.InstancedMesh){
  const base=mesh.geometry,geo=new T.BufferGeometry(),n=base.attributes.position.count;
  const count=n*mesh.count;
  const position=new T.BufferAttribute(new Float32Array(count*3),3);
  const normal=new T.BufferAttribute(new Float32Array(count*3),3);
  const uv=new T.BufferAttribute(new Float32Array(count*2),2);
  const indices=new (count>65535?Uint32Array:Uint16Array)(base.index!.count*mesh.count);
  const frame=new T.Matrix4(),norm=new T.Matrix3(),v=new T.Vector3();
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,frame);
    norm.getNormalMatrix(frame);
    for(let j=0;j<n;j++){
      v.fromBufferAttribute(base.attributes.position,j).applyMatrix4(frame);
      position.setXYZ(i*n+j,v.x,v.y,v.z);
      v.fromBufferAttribute(base.attributes.normal,j).applyNormalMatrix(norm);
      normal.setXYZ(i*n+j,v.x,v.y,v.z);
      uv.setXY(i*n+j,base.attributes.uv.getX(j),base.attributes.uv.getY(j));
    }
    for(let k=0;k<base.index!.count;k++)indices[i*base.index!.count+k]=i*n+base.index!.getX(k);
  }
  geo.setAttribute('position',position);geo.setAttribute('normal',normal);geo.setAttribute('uv',uv);
  geo.setIndex(new T.BufferAttribute(indices,1));
  return geo;
}

export function packConsist(train:T.Group){
  const parts=new Map<string,{mesh:T.InstancedMesh;car:number}[][]>();
  train.children.forEach((body,car)=>{
    // Doors have independent sliding transforms. Only rigid siblings qualify.
    for(const mesh of body.children){
      if(!(mesh instanceof T.InstancedMesh)||mesh.instanceColor||!mesh.geometry.index||
        mesh.geometry.attributes.position.count*mesh.count>24000||mesh.material.transparent||
        mesh.material.map||!mesh.matrix.equals(identity))continue;
      const key=[mesh.geometry.id,mesh.material.id,mesh.count,mesh.layers.mask,mesh.castShadow,mesh.receiveShadow].join('/');
      let groups=parts.get(key);
      if(!groups)parts.set(key,groups=[]);
      const group=groups.find(g=>mesh.instanceMatrix.array.every((v,i)=>v===g[0].mesh.instanceMatrix.array[i]));
      if(group)group.push({mesh,car});
      else groups.push([{mesh,car}]);
    }
  });
  for(const groups of parts.values())for(const group of groups){
    if(group.length<3)continue;
    const source=group[0].mesh;
    const batch=new T.InstancedMesh(prototypeOf(source),source.material,group.length);
    batch.castShadow=source.castShadow;batch.receiveShadow=source.receiveShadow;
    batch.layers.mask=source.layers.mask;
    batch.userData.carSlots=group.map(p=>p.car);
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    for(const {mesh} of group){mesh.removeFromParent();mesh.dispose()}
    train.children[0].add(batch);
  }
}

const inv=new T.Matrix4(),relative=new T.Matrix4();
export function poseConsist(train:T.Group){
  const first=train.children[0];
  inv.copy(first.matrix).invert();
  for(const mesh of first.children){
    if(!(mesh instanceof T.InstancedMesh)||!mesh.userData.carSlots)continue;
    const slots:number[]=mesh.userData.carSlots;
    for(let i=0;i<slots.length;i++){
      mesh.setMatrixAt(i,relative.multiplyMatrices(inv,train.children[slots[i]].matrix));
    }
    mesh.instanceMatrix.needsUpdate=true;
    mesh.computeBoundingSphere();
  }
}

// The hub stays resident. Pack its immutable canvas artwork once. Each
// board retains its original pixel count, transform and light response.
// Moving stock (notably the destination display) is never an atlas source.
export function packBoards(root:T.Object3D){
  type Panel=T.InstancedMesh<T.BufferGeometry,T.MeshBasicMaterial|T.MeshStandardMaterial>;
  const bins=new Map<string,Panel[]>();
  root.updateMatrixWorld(true);
  const inverse=new T.Matrix4().copy(root.matrixWorld).invert();
  root.traverseVisible(o=>{
    if(!(o instanceof T.InstancedMesh)||!o.material.userData.fixedBoard||o.children.length)return;
    const {width,height}=o.material.map!.image;
    if(width>2040||height>2040)return;
    const key=o.material.type;
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key)!.push(o as Panel);
  });
  const replacedMats=new Set<T.Material>();
  const replacedTexs=new Set<T.Texture>();
  for(const boards of bins.values()){
    const height=(board:Panel)=>(board.material.map!.image as HTMLCanvasElement).height;
    boards.sort((a,b)=>height(b)-height(a));
    let next=0;
    while(next<boards.length){
      const slots=[];
      let x=0,y=0,row=0,w=0,n=0;
      for(;next<boards.length;next++){
        const mesh=boards[next],im=mesh.material.map!.image as HTMLCanvasElement;
        if(!im||!im.width||!im.height)continue;
        if(x+im.width+8>2048){x=0;y+=row;row=0}
        if(y+im.height+8>2048)break;
        slots.push({mesh,im,x:x+4,y:y+4});
        n+=mesh.count;x+=im.width+8;
        row=Math.max(row,im.height+8);w=Math.max(x,w);
      }
      if(slots.length<2)continue;
      const sheet=document.createElement('canvas');
      sheet.width=w;sheet.height=y+row;
      const c=sheet.getContext('2d')!;
      const texture=new T.CanvasTexture(sheet);
      texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=isIOS||graphics.compact?2:4;
      const mat=slots[0].mesh.material.clone();
      mat.map=texture;
      if(mat instanceof T.MeshStandardMaterial&&mat.emissiveMap)mat.emissiveMap=texture;
      mat.userData.ownedAtlas=true;
      const batch=new T.BatchedMesh(n,slots.length*4,slots.length*6,mat);
      batch.name='Papan peron';batch.sortObjects=false;
      const frame=new T.Matrix4();
      for(const {mesh,im,x,y} of slots){
        c.drawImage(im,x,y);
        // Extend edge pixels into the gutter to protect filtered letter edges.
        for(const t of [0,1]){
          c.drawImage(im,0,t*(im.height-1),im.width,1,x,y+(t?im.height:-4),im.width,4);
          c.drawImage(im,t*(im.width-1),0,1,im.height,x+(t?im.width:-4),y,4,im.height);
        }
        const g=new T.PlaneGeometry(),uv=g.attributes.uv;
        for(let i=0;i<4;i++)uv.setXY(i,(x+uv.getX(i)*im.width)/w,
          1-(y+(1-uv.getY(i))*im.height)/sheet.height);
        const geo=batch.addGeometry(g);
        for(let i=0;i<mesh.count;i++){
          mesh.getMatrixAt(i,frame);
          batch.setMatrixAt(batch.addInstance(geo),frame.premultiply(mesh.matrixWorld).premultiply(inverse));
        }
        if(mesh.material.userData?.ownedSign)replacedMats.add(mesh.material);
        if(mesh.material.map?.userData?.baked)replacedTexs.add(mesh.material.map);
        g.dispose();mesh.removeFromParent();mesh.dispose();
      }
      batch.computeBoundingSphere();root.add(batch);
    }
  }
  if(replacedMats.size||replacedTexs.size){
    root.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      const mats=Array.isArray(o.material)?o.material:[o.material];
      for(const m of mats){
        replacedMats.delete(m);
        if('map' in m&&m.map instanceof T.Texture)replacedTexs.delete(m.map);
      }
    });
    for(const tex of replacedTexs)disposeTextureSafe(tex);
    for(const oldMat of replacedMats)oldMat.dispose();
  }
}
