import * as T from 'three';
import {partTags,type PartTag} from './model';
import {patchAlignment} from './geometry';
import {readCurves,validPoint,type Assembly,type Curve,type Prefab} from './curveData';
import bundledOverrides from './world-overrides.json';

export type Vec3 = [number, number, number];
export type GeoKind = 'box' | 'cyl' | 'plane' | 'mesh';

export interface TransformOverride {
  pos: Vec3;
  rot: Vec3;
  scale: Vec3;
  hidden?: boolean;
  label?: string;
}

export interface CustomObject {
  id: string;
  label: string;
  geo: 'box' | 'cyl' | 'plane';
  pos: Vec3;
  rot: Vec3;
  scale: Vec3;
  color: string;
  roughness: number;
  metalness: number;
  hidden?: boolean;
}

export interface OverrideStore {
  version: 1;
  updatedAt: string;
  edits: Record<string, TransformOverride>;
  custom: CustomObject[];
  curves: Curve[];
  groups: Assembly[];
  prefabs: Prefab[];
  ungrouped: string[];
}

export interface LiveTarget {
  key: string;
  scope: string;
  geo: GeoKind;
  container: T.Object3D;
  part?: PartTag;
  mesh: T.Mesh | T.InstancedMesh;
  instanceId?: number;
  origLocal: T.Matrix4;
  origWorld: T.Matrix4;
  colorHex: string;
  roughness: number;
  metalness: number;
}

const zeroScale = new T.Vector3(0, 0, 0);
const tmpPos = new T.Vector3();
const tmpQuat = new T.Quaternion();
const tmpScale = new T.Vector3();
const tmpEuler = new T.Euler(0, 0, 0, 'XYZ');
const tmpWorld = new T.Matrix4();
const tmpLocal = new T.Matrix4();
const tmpInv = new T.Matrix4();
const tmpColor = new T.Color();

const unitBox = new T.BoxGeometry(1, 1, 1);
const unitCyl = new T.CylinderGeometry(0.5, 0.5, 1, 20);
const unitPlane = new T.PlaneGeometry(1, 1);

interface MeshIndexData {
  scope: string;
  keys: string[];
  origLocalMatrices: Float32Array;
  origWorldMatrices: Float32Array;
  singleOrigLocal?: T.Matrix4;
  singleOrigWorld?: T.Matrix4;
  geo: GeoKind;
}

const meshIndex = new WeakMap<T.Object3D, MeshIndexData>();
const containerTargets = new WeakMap<T.Object3D, LiveTarget[]>();
const liveTargets = new Map<string, LiveTarget>();
const customMeshMap = new Map<string, T.Mesh>();
const lampKeys=new Map<string,string>();
export const lampOverride=(id:string)=>store.edits[lampKeys.get(id)??''];
const assemblies=new Map<string,Set<string>>();
export function neighborsOf(t:LiveTarget){return containerTargets.get(t.container)??[]}
export function partsFor(id:string){return [...(assemblies.get(id)??[])]}
export function assemblyKey(target:LiveTarget){
  return target.scope+'|'+target.part!.id;
}

// JSON arrays acquire their three-element tuple type only after normalization.
type StoredTransform<T> = Omit<T, 'pos' | 'rot' | 'scale'> & Record<'pos' | 'rot' | 'scale', number[]>;
type StoreInput = {
  curves?:unknown;
  groups?:unknown;
  prefabs?:unknown;
  ungrouped?:unknown;
  updatedAt?: string;
  edits?: Record<string, StoredTransform<TransformOverride>>;
  custom?: StoredTransform<Omit<CustomObject, 'geo'> & { geo: string }>[];
};

function cloneStore(src: StoreInput | null | undefined): OverrideStore {
  const edits: Record<string, TransformOverride> = {};
  if (src?.edits && typeof src.edits === 'object') {
    for (const [k, v] of Object.entries(src.edits)) {
      if (!v || !Array.isArray(v.pos) || !Array.isArray(v.rot) || !Array.isArray(v.scale)) continue;
      edits[k] = {
        pos: [Number(v.pos[0]) || 0, Number(v.pos[1]) || 0, Number(v.pos[2]) || 0],
        rot: [Number(v.rot[0]) || 0, Number(v.rot[1]) || 0, Number(v.rot[2]) || 0],
        scale: [Number(v.scale[0]) || 1, Number(v.scale[1]) || 1, Number(v.scale[2]) || 1],
        ...(v.hidden ? { hidden: true } : {}),
        ...(v.label ? { label: String(v.label) } : {}),
      };
    }
  }
  const custom: CustomObject[] = [];
  if (Array.isArray(src?.custom)) {
    for (const item of src.custom) {
      if (!item || typeof item.id !== 'string') continue;
      const geo = item.geo === 'cyl' || item.geo === 'plane' ? item.geo : 'box';
      custom.push({
        id: item.id,
        label: String(item.label || 'Objek Baru'),
        geo,
        pos: [Number(item.pos?.[0]) || 0, Number(item.pos?.[1]) || 0, Number(item.pos?.[2]) || 0],
        rot: [Number(item.rot?.[0]) || 0, Number(item.rot?.[1]) || 0, Number(item.rot?.[2]) || 0],
        scale: [Number(item.scale?.[0]) || 1, Number(item.scale?.[1]) || 1, Number(item.scale?.[2]) || 1],
        color: typeof item.color === 'string' ? item.color : '#b8b0a0',
        roughness: Number.isFinite(item.roughness) ? item.roughness : 0.78,
        metalness: Number.isFinite(item.metalness) ? item.metalness : 0.08,
        ...(item.hidden ? { hidden: true } : {}),
      });
    }
  }
  return {
    version: 1,
    updatedAt: typeof src?.updatedAt === 'string' ? src.updatedAt : '',
    edits,
    custom,
    curves:readCurves(src?.curves),
    groups:Array.isArray(src?.groups)?structuredClone(src.groups.filter(g=>g&&typeof g.id==='string'&&Array.isArray(g.members)&&g.members.every((k:unknown)=>typeof k==='string')&&validPoint(g.pos)&&validPoint(g.rot)&&validPoint(g.scale))):[],
    ungrouped:Array.isArray(src?.ungrouped)?src.ungrouped.filter(k=>typeof k==='string'):[],
    prefabs:Array.isArray(src?.prefabs)?src.prefabs.filter(p=>p&&typeof p.id==='string'&&Array.isArray(p.parts)).map(p=>({id:p.id,label:String(p.label),parts:cloneStore({custom:p.parts}).custom})):[],
  };
}

let store: OverrideStore = cloneStore(bundledOverrides);
let initialized = false;

export async function initOverrides(): Promise<OverrideStore> {
  if (initialized) return store;
  initialized = true;
  if (import.meta.env.DEV) {
    try {
      const res = await fetch('/__editor/overrides', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        store = cloneStore(data);
      }
    } catch {
      // Fallback to bundled overrides JSON when middleware is unavailable.
    }
  }
  patchAlignment(store.curves);
  return store;
}

export function getOverrideStore(): OverrideStore {
  return store;
}

export function snapshotStore(): OverrideStore {
  return cloneStore(store);
}

export function replaceOverrideStore(next: Partial<OverrideStore>, scene?: T.Scene): OverrideStore {
  const old=store;
  store = cloneStore(next);
  patchAlignment(store.curves);
  if (scene) {
    const keys=new Set([...Object.keys(old.edits),...Object.keys(store.edits)]);
    applyMany([...keys].map(k=>[k,store.edits[k]??null]));
    syncCustomObjects(scene);
  }
  return store;
}

export function geoKindOf(geometry: T.BufferGeometry): GeoKind {
  if (geometry.type === 'BoxGeometry') return 'box';
  if (geometry.type === 'CylinderGeometry') return 'cyl';
  if (geometry.type === 'PlaneGeometry') return 'plane';
  return 'mesh';
}

const fmt = (n: number) => (Math.round(n * 1000) / 1000).toFixed(3);

function fingerprint(scope: string, geo: GeoKind, matWorld: T.Matrix4, counts: Map<string, number>): string {
  matWorld.decompose(tmpPos, tmpQuat, tmpScale);
  const base = `${scope}|${geo}|${fmt(tmpPos.x)},${fmt(tmpPos.y)},${fmt(tmpPos.z)}|${fmt(Math.abs(tmpScale.x))},${fmt(Math.abs(tmpScale.y))},${fmt(Math.abs(tmpScale.z))}`;
  const ord = counts.get(base) ?? 0;
  counts.set(base, ord + 1);
  return `${base}|${ord}`;
}

function readMaterialAppearance(mesh: T.Mesh | T.InstancedMesh, instanceId?: number) {
  let colorHex = '#b8b0a0';
  let roughness = 0.8;
  let metalness = 0.05;
  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  if (mat && 'color' in mat && mat.color instanceof T.Color) {
    tmpColor.copy(mat.color);
    if (mesh instanceof T.InstancedMesh && mesh.instanceColor && instanceId !== undefined) {
      mesh.getColorAt(instanceId, tmpColor);
    }
    colorHex = '#' + tmpColor.getHexString();
  }
  if (mat instanceof T.MeshStandardMaterial) {
    roughness = mat.roughness;
    metalness = mat.metalness;
  }
  return { colorHex, roughness, metalness };
}

export function composeWorldMatrix(ov: Pick<TransformOverride, 'pos' | 'rot' | 'scale' | 'hidden'>, out = new T.Matrix4()): T.Matrix4 {
  tmpPos.set(ov.pos[0], ov.pos[1], ov.pos[2]);
  tmpEuler.set(ov.rot[0], ov.rot[1], ov.rot[2], 'XYZ');
  tmpQuat.setFromEuler(tmpEuler);
  if (ov.hidden) {
    out.compose(tmpPos, tmpQuat, zeroScale);
  } else {
    tmpScale.set(ov.scale[0], ov.scale[1], ov.scale[2]);
    out.compose(tmpPos, tmpQuat, tmpScale);
  }
  return out;
}

export function decomposeWorldMatrix(mat: T.Matrix4): TransformOverride {
  mat.decompose(tmpPos, tmpQuat, tmpScale);
  tmpEuler.setFromQuaternion(tmpQuat, 'XYZ');
  const r = (v: number) => Math.round(v * 10000) / 10000;
  return {
    pos: [r(tmpPos.x), r(tmpPos.y), r(tmpPos.z)],
    rot: [r(tmpEuler.x), r(tmpEuler.y), r(tmpEuler.z)],
    scale: [r(tmpScale.x), r(tmpScale.y), r(tmpScale.z)],
  };
}

function bumpMeshBounds(mesh: T.InstancedMesh) {
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();
  mesh.userData.boundsVersion = Number(mesh.userData.boundsVersion ?? 0) + 1;
}

function applyTargetMatrix(target: LiveTarget, ov: TransformOverride | undefined, deferBounds = false) {
  if (target.mesh instanceof T.InstancedMesh && target.instanceId !== undefined) {
    if (!ov) {
      target.mesh.setMatrixAt(target.instanceId, target.origLocal);
    } else {
      composeWorldMatrix(ov, tmpWorld);
      tmpInv.copy(target.mesh.matrixWorld).invert();
      tmpLocal.multiplyMatrices(tmpInv, tmpWorld);
      target.mesh.setMatrixAt(target.instanceId, tmpLocal);
    }
    if (!deferBounds) bumpMeshBounds(target.mesh);
    return;
  }

  const mesh = target.mesh;
  if (!ov) {
    target.origLocal.decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.visible = true;
  } else {
    composeWorldMatrix({ ...ov, hidden: false }, tmpWorld);
    if (mesh.parent) {
      tmpInv.copy(mesh.parent.matrixWorld).invert();
      tmpLocal.multiplyMatrices(tmpInv, tmpWorld);
    } else {
      tmpLocal.copy(tmpWorld);
    }
    tmpLocal.decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.visible = !ov.hidden;
  }
  mesh.updateMatrix();
  mesh.updateMatrixWorld(true);
}

export function applyOverridesToContainer(root: T.Object3D, scope: string) {
  root.userData.physical = scope;
  root.updateMatrixWorld(true);

  let targets = containerTargets.get(root);
  if (!targets) {
    targets = [];
    const counts = new Map<string, number>();
    root.traverse(obj => {
      if (obj.userData.editorIgnore || obj.userData.editorCustom) return;
      if (obj instanceof T.InstancedMesh) {
        if (obj.instanceMatrix.usage !== T.StaticDrawUsage || obj.count === 0) return;
        const existing = meshIndex.get(obj);
        const tags=partTags.get(obj);
        const geo = existing?.geo ?? geoKindOf(obj.geometry);
        const origLocalMatrices = existing?.origLocalMatrices ?? new Float32Array(obj.instanceMatrix.array);
        const origWorldMatrices = existing?.origWorldMatrices ?? new Float32Array(obj.count * 16);
        const keys = existing?.keys ?? new Array<string>(obj.count);
        if (!existing) {
          for (let i = 0; i < obj.count; i++) {
            tmpLocal.fromArray(origLocalMatrices, i * 16);
            tmpWorld.multiplyMatrices(obj.matrixWorld, tmpLocal);
            tmpWorld.toArray(origWorldMatrices, i * 16);
            const tag=tags?.get(i);
            const legacy=fingerprint(scope,geo,tmpWorld,counts);
            if(tag&&!store.edits[legacy]){
              const key=scope+'|@'+tag.id+'|'+tag.slot;
              const ord=counts.get(key)??0;
              counts.set(key,ord+1);
              keys[i]=ord?key+'|'+ord:key;
            }else keys[i]=legacy;
          }
          meshIndex.set(obj, { scope, keys, origLocalMatrices, origWorldMatrices, geo });
        }
        for (let i = 0; i < obj.count; i++) {
          const origLocal = new T.Matrix4().fromArray(origLocalMatrices, i * 16);
          const origWorld = new T.Matrix4().fromArray(origWorldMatrices, i * 16);
          const { colorHex, roughness, metalness } = readMaterialAppearance(obj, i);
          targets!.push({
            key: keys[i],
            part: tags?.get(i),
            scope,
            geo,
            container: root,
            mesh: obj,
            instanceId: i,
            origLocal,
            origWorld,
            colorHex,
            roughness,
            metalness,
          });
        }
      } else if (obj instanceof T.Mesh && !(obj instanceof T.InstancedMesh) && !(obj instanceof T.BatchedMesh)) {
        const existing = meshIndex.get(obj);
        const geo = existing?.geo ?? geoKindOf(obj.geometry);
        const origLocal = existing?.singleOrigLocal ?? obj.matrix.clone();
        const origWorld = existing?.singleOrigWorld ?? obj.matrixWorld.clone();
        const key = existing?.keys[0] ?? fingerprint(scope, geo, origWorld, counts);
        if (!existing) {
          meshIndex.set(obj, {
            scope,
            keys: [key],
            origLocalMatrices: new Float32Array(0),
            origWorldMatrices: new Float32Array(0),
            singleOrigLocal: origLocal.clone(),
            singleOrigWorld: origWorld.clone(),
            geo,
          });
        }
        const { colorHex, roughness, metalness } = readMaterialAppearance(obj);
        targets!.push({
          key,
          scope,
          geo,
          container: root,
          mesh: obj,
          origLocal: origLocal.clone(),
          origWorld: origWorld.clone(),
          colorHex,
          roughness,
          metalness,
        });
      }
    });
    containerTargets.set(root, targets);
  }

  const touchedInstanced = new Set<T.InstancedMesh>();
  for (const target of targets) {
    liveTargets.set(target.key, target);
    if(target.part){
      const part=target.part;
      if(part.name==='Lampu'&&part.slot===3)lampKeys.set(part.id,target.key);
      if(part.name!=='Rel'){
        const key=assemblyKey(target);
        let members=assemblies.get(key);
        if(!members)assemblies.set(key,members=new Set());
        members.add(target.key);
      }
    }
    const ov = store.edits[target.key];
    if (ov) {
      applyTargetMatrix(target, ov, true);
      if (target.mesh instanceof T.InstancedMesh) touchedInstanced.add(target.mesh);
    }
  }
  for (const mesh of touchedInstanced) bumpMeshBounds(mesh);
}

export function unregisterContainer(root: T.Object3D) {
  const targets = containerTargets.get(root);
  if (!targets) return;
  const touched=new Set<T.InstancedMesh>();
  for (const target of targets) {
    // Cached cells must be pristine when an edit is undone while off-screen.
    if(store.edits[target.key]){
      applyTargetMatrix(target,undefined,true);
      if(target.mesh instanceof T.InstancedMesh)touched.add(target.mesh);
    }
    if (liveTargets.get(target.key)?.container === root) {
      liveTargets.delete(target.key);
      if(target.part){
        const key=assemblyKey(target),members=assemblies.get(key);
        members?.delete(target.key);
        if(!members?.size)assemblies.delete(key);
        if(lampKeys.get(target.part.id)===target.key)lampKeys.delete(target.part.id);
      }
    }
  }
  for(const mesh of touched)bumpMeshBounds(mesh);
}

export function lookupKeyForHit(mesh: T.Object3D, instanceId?: number): string | null {
  const data = meshIndex.get(mesh);
  if (!data) return null;
  if (mesh instanceof T.InstancedMesh) {
    if (instanceId === undefined || instanceId < 0 || instanceId >= data.keys.length) return null;
    return data.keys[instanceId];
  }
  return data.keys[0] ?? null;
}

export function getLiveTarget(key: string): LiveTarget | undefined {
  return liveTargets.get(key);
}

export function getTargetCurrentTransform(target: LiveTarget): TransformOverride {
  const existing = store.edits[target.key];
  if (existing) {
    return {
      pos: [...existing.pos],
      rot: [...existing.rot],
      scale: [...existing.scale],
      hidden: existing.hidden,
      label: existing.label,
    };
  }
  return decomposeWorldMatrix(target.origWorld);
}

export function applyMany(entries:[string,TransformOverride|null][]){
  const touched=new Set<T.InstancedMesh>();
  for(const [key,value] of entries){
    if(value)store.edits[key]=value;
    else delete store.edits[key];
    const target=liveTargets.get(key);
    if(!target)continue;
    applyTargetMatrix(target,value??undefined,true);
    if(target.mesh instanceof T.InstancedMesh)touched.add(target.mesh);
  }
  for(const mesh of touched)bumpMeshBounds(mesh);
}

export function setLiveOverride(key: string, ov: TransformOverride | null) {
  if (ov) store.edits[key] = ov;
  else delete store.edits[key];
  const target = liveTargets.get(key);
  if (target) applyTargetMatrix(target, ov ?? undefined, false);
}

function getOrCreateCustomGroup(scene: T.Scene): T.Group {
  let group = scene.children.find(c => c.userData.editorCustomRoot) as T.Group | undefined;
  if (!group) {
    group = new T.Group();
    group.name = 'EditorCustom';
    group.userData.editorCustomRoot = true;
    scene.add(group);
  }
  return group;
}

function geometryForCustom(geo: CustomObject['geo']): T.BufferGeometry {
  if (geo === 'cyl') return unitCyl;
  if (geo === 'plane') return unitPlane;
  return unitBox;
}

const customBin=(item:CustomObject)=>[item.geo,item.roughness,item.metalness,
  Math.floor(item.pos[0]/192),Math.floor(item.pos[2]/192)].join('/');
const customIndex=new Map<string,number>();
// In-cell transforms only upload changed matrices. Repartition on boundary crossings.
export function moveCustom(scene:T.Scene,changed:CustomObject[]){
  const touched=new Set<T.InstancedMesh>();
  for(const item of changed){
    const mesh=customMeshMap.get(item.id),index=customIndex.get(item.id);
    if(!(mesh instanceof T.InstancedMesh)||mesh.name!==customBin(item)||index===undefined||item.hidden){
      syncCustomObjects(scene);return;
    }
    mesh.setMatrixAt(index,composeWorldMatrix(item,tmpWorld));
    mesh.instanceMatrix.addUpdateRange(index*16,16);
    touched.add(mesh);
  }
  for(const mesh of touched)bumpMeshBounds(mesh);
}
export function syncCustomObjects(scene: T.Scene) {
  const group = getOrCreateCustomGroup(scene);
  const bins=new Map<string,CustomObject[]>();
  for(const item of store.custom){
    const key=customBin(item);
    const batch=bins.get(key)??[];
    batch.push(item);bins.set(key,batch);
  }
  customMeshMap.clear();customIndex.clear();
  const batches=new Map<string,T.InstancedMesh>();
  for(const child of [...group.children]){
    if(!(child instanceof T.InstancedMesh))continue;
    const items=bins.get(child.name);
    if(!items||items.length>child.instanceMatrix.count){
      child.removeFromParent();child.dispose();child.material.dispose();
    }else batches.set(child.name,child);
  }
  for(const [key,items] of bins){
    const first=items[0];
    let mesh=batches.get(key);
    if(!mesh){
      const material=new T.MeshStandardMaterial({roughness:first.roughness,metalness:first.metalness,
        side:first.geo==='plane'?T.DoubleSide:T.FrontSide});
      mesh=new T.InstancedMesh(geometryForCustom(first.geo),material,items.length);
      mesh.name=key;mesh.castShadow=first.geo!=='plane';mesh.receiveShadow=true;
      mesh.userData.editorCustom=true;
      group.add(mesh);
    }
    const ids:string[]=mesh.userData.ids=[];
    mesh.count=0;
    mesh.instanceMatrix.clearUpdateRanges();
    for(const item of items){
      customMeshMap.set(item.id,mesh);
      if(item.hidden)continue;
      customIndex.set(item.id,mesh.count);
      ids.push(item.id);
      mesh.setMatrixAt(mesh.count,composeWorldMatrix(item,tmpWorld));
      mesh.setColorAt(mesh.count++,tmpColor.set(item.color));
    }
    mesh.visible=mesh.count>0;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    bumpMeshBounds(mesh);
  }
}

export function getCustomMesh(id: string): T.Mesh | undefined {
  return customMeshMap.get(id);
}

export function reapplyAllOverrides(scene: T.Scene) {
  const touchedInstanced = new Set<T.InstancedMesh>();
  for (const target of liveTargets.values()) {
    const ov = store.edits[target.key];
    applyTargetMatrix(target, ov, true);
    if (target.mesh instanceof T.InstancedMesh) touchedInstanced.add(target.mesh);
  }
  for (const mesh of touchedInstanced) bumpMeshBounds(mesh);
  syncCustomObjects(scene);
}
