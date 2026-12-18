import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';

// Flatten repeated parts by material. One Blender object per sleeper, tile
// or window would be very expensive to import and awkward to edit.
type Piece={geometry:T.BufferGeometry;matrix:T.Matrix4;tint?:T.Color};
type Batch={pieces:Piece[];vertices:number;indices:number;colored:boolean};
const cube=()=>{
  const original=new T.BoxGeometry(),v=original.getAttribute('position');
  const ids:number[]=[],points:number[]=[];
  for(let i=0;i<v.count;i++){
    const x=v.getX(i),y=v.getY(i),z=v.getZ(i);
    const n=Number(x>0)+2*Number(y>0)+4*Number(z>0);
    ids.push(n);
    points[3*n]=x;points[3*n+1]=y;points[3*n+2]=z;
  }
  const out=new T.BufferGeometry();
  out.setAttribute('position',new T.Float32BufferAttribute(points,3));
  out.setIndex(Array.from(original.index!.array,i=>ids[i]));
  return out;
};
const unit=cube();
function bake(batch:Batch,material:T.MeshStandardMaterial){
  const {vertices,indices}=batch;
  const pos=new Float32Array(vertices*3),idx=vertices>65535?new Uint32Array(indices):new Uint16Array(indices);
  const uv=material.map?new Float32Array(vertices*2):null;
  const colors=batch.colored?new Float32Array(vertices*3):null;
  const p=new T.Vector3(),white=new T.Color();
  let vertex=0,index=0;
  for(const {geometry:g,matrix,tint} of batch.pieces){
    const points=g.getAttribute('position'),tex=g.getAttribute('uv');
    for(let i=0;i<points.count;i++){
      const j=vertex+i;
      p.fromBufferAttribute(points,i).applyMatrix4(matrix).toArray(pos,j*3);
      if(uv&&tex){uv[j*2]=tex.getX(i);uv[j*2+1]=tex.getY(i)}
      if(colors){
        const localColor=g.getAttribute('color');
        if(localColor)white.fromBufferAttribute(localColor,i).toArray(colors,j*3);
        else (tint??white.setHex(0xffffff)).toArray(colors,j*3);
      }
    }
    const inverted=matrix.determinant()<0;
    for(let i=0;i<(g.index?.count??points.count);i++){
      const j=inverted&&i%3!==0?i+(i%3===1?1:-1):i;
      idx[index++]=vertex+(g.index?g.index.getX(j):j);
    }
    vertex+=points.count;
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(pos,3));
  g.setIndex(new T.BufferAttribute(idx,1));
  if(uv)g.setAttribute('uv',new T.BufferAttribute(uv,2));
  if(colors)g.setAttribute('color',new T.BufferAttribute(colors,3));
  const mesh=new T.Mesh(g,material);
  mesh.name=material.name||'#'+material.color.getHexString();
  return mesh;
}

export async function downloadArea(scene:T.Scene,center:T.Vector3,code:string,radius:number){
  const area=new T.Group();
  area.name='Jaboden · '+code;
  area.userData={origin: center.toArray(),radius,unit:'metre'};
  const matrix=new T.Matrix4(),p=new T.Vector3();
  const materials=new Map<T.Material,T.MeshStandardMaterial>();
  let count=0;
  scene.updateMatrixWorld(true);
  // Terrain tiles and the skydome are direct children of the scene.
  // Chunk roots, the station, gates and trains are separate groups.
  for(const root of scene.children){
    if(!root.visible||!(root instanceof T.Group))continue;
    const batches=new Map<T.Material,Batch>();
    root.traverseVisible(o=>{
      if(!(o instanceof T.Mesh)||Array.isArray(o.material)||!o.material.visible)return;
      const mat=o.material as T.MeshStandardMaterial;
      const instanced=o instanceof T.InstancedMesh;
      const geo:T.BufferGeometry=o.geometry;
      if(!geo.boundingSphere)geo.computeBoundingSphere();
      const bounds=geo.boundingSphere!;
      const g=geo.type==='BoxGeometry'&&!mat.map&&bounds.radius<.87&&
        geo.getAttribute('position').count===24?unit:geo;
      for(let i=0;i<(instanced?o.count:1);i++){
        if(instanced){o.getMatrixAt(i,matrix);matrix.premultiply(o.matrixWorld)}
        else matrix.copy(o.matrixWorld);
        p.copy(bounds.center).applyMatrix4(matrix).sub(center);
        if(p.x*p.x+p.z*p.z>radius*radius||!Number.isFinite(p.y))continue;
        const a=matrix.elements;
        a[12]-=center.x;a[13]-=center.y;a[14]-=center.z;
        let batch=batches.get(mat);
        if(!batch)batches.set(mat,batch={pieces:[],vertices:0,indices:0,colored:false});
        let tint:T.Color|undefined;
        if(g.getAttribute('color'))batch.colored=true;
        if(instanced&&o.instanceColor){tint=new T.Color();o.getColorAt(i,tint);batch.colored=true}
        batch.pieces.push({geometry:g,matrix:matrix.clone(),tint});
        const n=g.getAttribute('position').count;
        batch.vertices+=n;batch.indices+=g.index?.count??n;
        count++;
      }
    });
    if(!batches.size)continue;
    const group=new T.Group();group.name=root.name||'Lintasan';
    for(const [mat,batch] of batches){
      let standard=materials.get(mat);
      if(!standard){
        const m=mat as T.MeshStandardMaterial;
        standard=new T.MeshStandardMaterial({
          name:m.name,color:m.color??0xffffff,map:m.map??null,vertexColors:batch.colored,
          metalness:m.metalness??0,roughness:m.roughness??.86,
          side:m.side,transparent:m.transparent,opacity:m.opacity,alphaTest:m.alphaTest,
          emissive:m.emissive??0,emissiveIntensity:m.emissiveIntensity??1,
        });
        materials.set(mat,standard);
      }
      group.add(bake(batch,standard));
    }
    area.add(group);
  }
  if(!count)throw new RangeError('Dekati jalur untuk mengekspor model.');
  const bytes=await new GLTFExporter().parseAsync(area,{binary:true,maxTextureSize:1024});
  if(!(bytes instanceof ArrayBuffer))throw new Error('Ekspor GLB gagal.');
  const url=URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'}));
  const a=document.createElement('a');
  a.href=url;a.download='Jaboden-'+code+'-'+Math.round(center.x)+'-'+Math.round(center.z)+'.glb';
  a.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),60000);
}
