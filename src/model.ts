import {reflectionLayer} from './reflections';
import {ultra} from './graphics';
import * as T from 'three';

type Point = [number, number, number];
type Paint = T.Material;

export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Canvas signs are created while a district is baked. Only the owning
// district releases them. Shared shader maps and unit geometry stay alive.
const owned=new WeakMap<T.Group,Set<T.Texture>>();
let baking:Set<T.Texture>|undefined;
export function bakeBlock(build:()=>T.Group){
  const outer=baking;
  baking=new Set();
  try{
    const node=build();
    if(baking.size)owned.set(node,baking);
    return node;
  }finally{baking=outer}
}
export function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D tidak tersedia.');
  draw(context);
  const texture = new T.CanvasTexture(canvas);
  baking?.add(texture);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export const paint = (color: T.ColorRepresentation, roughness = .86, metalness = 0) =>
  new T.MeshStandardMaterial({ color, roughness, metalness });

// Immutable unit primitives are shared across all streamed chunks.
const geometry=new T.BoxGeometry(),cylinder=new T.CylinderGeometry(.5,.5,1,20),panel=new T.PlaneGeometry();
export function releaseInstances(group:T.Group){
  owned.get(group)?.forEach(map=>map.dispose());
  owned.delete(group);
  group.traverse(object=>{if(object instanceof T.InstancedMesh)object.dispose()});
}

// Sparse metadata follows an instance through paint packing. No scene nodes per assembly.
export type PartTag = { id: string; name: string; slot: number };
export const partTags = new WeakMap<T.InstancedMesh, Map<number, PartTag>>();
export function tagInstance(mesh:T.InstancedMesh,index:number,part:PartTag){
  let tags=partTags.get(mesh);
  if(!tags)partTags.set(mesh,tags=new Map());
  tags.set(index,part);
}
export class Model {
  private assembly?:PartTag;
  private parts = new WeakMap<T.Matrix4,PartTag>();
  private anchors=new WeakMap<T.Matrix4,number>();
  buildingZ?:number;
  mark(name?:string,id='',slot=0){
    this.assembly=name?{name,id,slot}:undefined;
  }
  readonly root = new T.Group();
  // Optional rigid frame for baking repeated assemblies into one batch.
  frame?: T.Matrix4;
  private readonly batches = new Map<Paint, Map<number, T.Matrix4[]>>();
  private readonly piece = new T.Object3D();
  private readonly axis = new T.Vector3(0, 1, 0);
  private readonly panels = [new Map<T.Texture,Paint>(),new Map<T.Texture,Paint>()];

  box(material: Paint, at: Point, size: Point, shadow = 3, rotation: Point = [0, 0, 0]) {
    this.piece.position.set(...at);
    this.piece.scale.set(...size);
    this.piece.rotation.set(...rotation);
    this.add(material, shadow);
  }

  beam(material: Paint, start: Point, end: Point, width: number, depth = width, shadow = 3) {
    const a = new T.Vector3(...start);
    const b = new T.Vector3(...end);
    const direction = b.clone().sub(a);
    this.piece.position.copy(a).lerp(b, .5);
    this.piece.scale.set(width, direction.length(), depth);
    this.piece.quaternion.setFromUnitVectors(this.axis, direction.normalize());
    this.add(material, shadow);
  }

  plane(material: Paint, at: Point, size:[number,number], rotation:Point) {
    this.piece.position.set(...at);
    this.piece.rotation.set(...rotation);
    this.piece.scale.set(size[0],size[1],1);
    this.add(material,8);
  }

  cylinder(material: Paint, at: Point, diameter:number, length:number, rotation: Point=[0,0,0], shadow=2) {
    this.piece.position.set(...at);
    this.piece.scale.set(diameter,length,diameter);
    this.piece.rotation.set(...rotation);
    this.add(material,shadow|4);
  }

  private add(material: Paint, shadow: number) {
    this.piece.updateMatrix();
    if(this.frame)this.piece.matrix.premultiply(this.frame);
    let variants = this.batches.get(material);
    if (!variants) this.batches.set(material, variants = new Map());
    let instances = variants.get(shadow);
    if (!instances) variants.set(shadow, instances = []);
    const matrix=this.piece.matrix.clone();
    if(this.buildingZ!==undefined)this.anchors.set(matrix,this.buildingZ);
    if(this.assembly){
      this.parts.set(matrix,{...this.assembly});
      this.assembly.slot++;
    }
    instances.push(matrix);
  }

  sign(texture: T.Texture, at: Point, size: [number, number], yaw = 0, luminous = false) {
    const cache = this.panels[Number(luminous)];
    let material = cache.get(texture);
    if(!material){
      material = luminous
        ? new T.MeshBasicMaterial({ map: texture, toneMapped: false })
        : new T.MeshStandardMaterial({ map: texture, roughness: .85, emissive: 0x443c35, emissiveMap: texture, emissiveIntensity: .45 });
      material.userData.fixedBoard=texture instanceof T.CanvasTexture;
      cache.set(texture,material);
    }
    this.piece.position.set(...at);
    this.piece.rotation.set(0,yaw,0);
    this.piece.scale.set(size[0],size[1],1);
    this.add(material,8);
  }

  finish() {
    for (const [material, variants] of this.batches) {
      for (const [shadow, matrices] of variants) {
        const batch = new T.InstancedMesh(shadow&8 ? panel : shadow&4 ? cylinder : geometry, material, matrices.length);
        matrices.forEach((matrix, index) => {
          batch.setMatrixAt(index, matrix);
          const anchor=this.anchors.get(matrix);
          if(anchor!==undefined)(batch.userData.buildingZ??=[])[index]=anchor;
          const part=this.parts.get(matrix);
          if(part)tagInstance(batch,index,part);
        });
        batch.castShadow = Boolean(shadow & 1) || (ultra && !(shadow&8) && !material.transparent && material instanceof T.MeshStandardMaterial);
        batch.receiveShadow = Boolean(shadow & 2) || (ultra && !(shadow&8));
        if(material.userData.screenReflection)batch.layers.enable(reflectionLayer);
        batch.computeBoundingSphere();
        this.root.add(batch);
      }
    }
    this.batches.clear();
    return this.root;
  }
}
