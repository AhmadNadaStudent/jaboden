import * as T from 'three';
import {Model,paint,canvasTexture} from './model';

export const tyre=paint(0x21252a),rubber=paint(0x12161c),iron=paint(0x41464b),steel=paint(0x828789);
export const chrome=paint(0xc1c4c2),enamel=paint(0xeeeae1),orange=paint(0xee651d),red=paint(0xb3271e);
export const lamp=new T.MeshBasicMaterial({color:0xfff3d6,toneMapped:false});
export const tail=new T.MeshBasicMaterial({color:0xff2921,toneMapped:false});
export const railTop=-.544;
export function logo(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,light=false){
  c.save();c.translate(x,y);c.scale(w/220,h/100);
  const fill=(color:string,d:string)=>{
    c.fillStyle=light?'white':color;c.fill(new Path2D(d),'evenodd');
  };
  const blue='#222d56';
  fill(blue,'M 4 3 H 33 L 31 40 L 69 3 H 108 L 55 52 L 83 97 H 45 L 28 67 L 26 97 H 0 Z M 190 3 H 220 L 215 97 H 185 Z');
  fill('#ef5b19','M 60 97 L 126 3 H 154 L 181 97 H 152 L 137 40 L 98 97 Z');
  fill('#f3f2ed','M 67 97 L 218 19 L 96 97 Z');
  fill('#ed5c19','M 72 97 L 218 22 L 99 97 Z');
  c.restore();
}

// Keep the lettering readable under the high-contrast daylight pass.
// Compress direct sunlight only, leaving shadows and emissive LEDs intact.
function coachwork(mat:T.MeshStandardMaterial){
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float lit=smoothstep(.6,2.35,length(reflectedLight.directDiffuse));
      outgoingLight-=reflectedLight.directDiffuse*(.21+.36*lit)+reflectedLight.directSpecular*.79;
      #include <opaque_fragment>`);
  };
  return mat;
}
export const skin=(map:T.Texture,metalness=0)=>coachwork(new T.MeshStandardMaterial({
  map,roughness:metalness?.39:.78,metalness,alphaTest:.46,side:T.DoubleSide,
}));
export function glazing(tint:number,opacity:number){
  const mat=new T.MeshStandardMaterial({color:tint,transparent:true,opacity,depthWrite:false,roughness:.26,metalness:.1});
  // Sky streaks seen grazing the glass, fading with the scene light.
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 viewDir=normalize(vViewPosition);
      float f=pow(1.0-abs(dot(normal,viewDir)),3.0);
      float sky=smoothstep(-.16,.18,inverseTransformDirection(reflect(-viewDir,normal),viewMatrix).y);
      outgoingLight=reflectedLight.directDiffuse*.31+reflectedLight.indirectDiffuse*(1.1+sky*.75+f)
        +min(vec3(.035),reflectedLight.directSpecular+reflectedLight.indirectSpecular)*(.43+f)
        +vec3(.02,.041,.062)*sky*(.24+f);
      diffuseColor.a+=min(.96-diffuseColor.a,f*.34);
      #include <opaque_fragment>`);
  };
  return mat;
}

type Point=[number,number,number];
// Join matching cross-sections with flat facets. End caps use a fan
// around the centre. Sections are convex and listed counter-clockwise.
export function shell(m:Model,material:T.Material,sections:Point[][]){
  const verts:number[]=[];
  const push=(p:Point)=>{const v=new T.Vector3(...p);if(m.frame)v.applyMatrix4(m.frame);verts.push(v.x,v.y,v.z)};
  sections.forEach((a,k)=>{
    const b=sections[k+1];
    for(let j=0;j<a.length;j++){
      const n=(j+1)%a.length;
      if(b){push(a[j]);push(a[n]);push(b[n]);push(a[j]);push(b[n]);push(b[j])}
      if((!k||!b)&&j>0&&j<a.length-1){push(a[0]);push(a[b?n:j]);push(a[b?j:n])}
    }
  });
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geometry.computeVertexNormals();
  m.root.add(new T.Mesh(geometry,material));
}

// Merge the many painted fittings once per vehicle type. Repeated coaches
// share geometry, without a draw call per colour or per fitting.
const matte=coachwork(new T.MeshStandardMaterial({vertexColors:true,roughness:.78,metalness:.07}));
export function finishVehicle(m:Model){
  const root=m.finish();
  const points:number[]=[],normals:number[]=[],colors:number[]=[],indices:number[]=[];
  const mat=new T.Matrix4(),normal=new T.Matrix3(),v=new T.Vector3();
  const cylinder=new T.CylinderGeometry(.5,.5,1,12);
  for(const mesh of [...root.children]){
    if(mesh instanceof T.Mesh&&mesh.material.map)mesh.receiveShadow=true;
    if(!(mesh instanceof T.Mesh)||!(mesh.material instanceof T.MeshStandardMaterial)||
      mesh.material.map||mesh.material.transparent||mesh.material.emissive.getHex())continue;
    const geometry=mesh.geometry instanceof T.CylinderGeometry?cylinder:mesh.geometry;
    const p=geometry.attributes.position,n=geometry.attributes.normal;
    const color=mesh.material.color;
    const count=mesh instanceof T.InstancedMesh?mesh.count:1;
    for(let i=0;i<count;i++){
      if(mesh instanceof T.InstancedMesh)mesh.getMatrixAt(i,mat);else mat.identity();
      normal.getNormalMatrix(mat);
      const base=points.length/3;
      for(let j=0;j<p.count;j++){
        v.fromBufferAttribute(p,j).applyMatrix4(mat);points.push(v.x,v.y,v.z);
        v.fromBufferAttribute(n,j).applyNormalMatrix(normal);normals.push(v.x,v.y,v.z);
        colors.push(color.r,color.g,color.b);
      }
      const index=geometry.index;
      for(let j=0;j<(index?index.count:p.count);j++)indices.push(base+(index?index.getX(j):j));
    }
    root.remove(mesh);
  }
  const baked=new T.BufferGeometry();
  for(const [name,data] of Object.entries({position:points,normal:normals,color:colors}))
    baked.setAttribute(name,new T.Float32BufferAttribute(data,3));
  baked.setIndex(indices);
  const solid=new T.Mesh(baked,matte);
  solid.castShadow=solid.receiveShadow=true;
  root.add(solid);
  return root;
}

export function wheelset(m:Model,z:number,diesel=false){
  const r=diesel?.4572:.423;
  const y=railTop+r,angle:Point=[0,0,Math.PI/2];
  m.cylinder(tyre,[0,y,z],.172,1.976,angle,0);
  for(const s of [-1,1]){
    m.cylinder(tyre,[s*.534,y,z],2*r,.148,angle,0);
    m.cylinder(iron,[s*.466,y,z],2*r+.046,.029,angle,0);
    m.cylinder(iron,[s*.639,y,z],r*1.5,.04,angle,0);
    m.box(tyre,[s*.915,y,z],[.326,.32,.36]);
    m.cylinder(steel,[s*1.091,y,z],.226,.056,angle,0);
    m.cylinder(iron,[s*1.131,y,z],.134,.043,angle,0);
  }
}

export function coupler(m:Model,z:number){
  m.box(rubber,[0,.222,z-.319],[.298,.225,.51]);
  m.box(tyre,[0,.231,z-.21],[.379,.281,.156]);
  m.box(iron,[-.117,.228,z-.103],[.125,.237,.176]);
  m.cylinder(iron,[.125,.231,z-.089],.196,.255);
  m.cylinder(tyre,[.125,.231,z-.089],.086,.293);
  m.box(iron,[.064,.232,z-.024],[.154,.151,.065]);
  m.box(rubber,[-.038,.225,z-.106],[.076,.121,.056]);
  for(const y of [.102,.361])m.box(iron,[-.041,y,z-.122],[.217,.03,.133]);
}
export function plate(text:string,bg='#1b1d21',fg='white'){
  return skin(canvasTexture(512,96,c=>{
    c.fillStyle=bg;c.fillRect(0,0,512,96);
    c.fillStyle=fg;c.font='bold 77px Bahnschrift, Arial';c.textAlign='center';c.fillText(text,256,76,490);
  }));
}
