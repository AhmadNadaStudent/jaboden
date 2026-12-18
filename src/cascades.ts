import * as T from 'three';
import {graphics,isIOS} from './graphics';

// Nested, camera-centred shadow volumes. Each fragment receives one sun's
// worth of light, with a short overlap at the two radial split boundaries.
const spans=[40,128,392];
const lightCall='getDirectionalLightInfo( directionalLight, directLight );';
function installSplits(){
  const source=T.ShaderChunk.lights_fragment_begin;
  if(source.includes('JABODEN_SPLITS'))return;
  if(!source.includes(lightCall))throw Error('Directional shader incompatible with cascaded shadows');
  T.ShaderChunk.lights_fragment_begin=source.replace(lightCall,lightCall+`
    // JABODEN_SPLITS
    #if NUM_DIR_LIGHTS == 3
      #if UNROLLED_LOOP_INDEX == 0
        directLight.color *= 1. - smoothstep(30., 37., length(geometryPosition));
      #elif UNROLLED_LOOP_INDEX == 1
        directLight.color *= smoothstep(30., 37., length(geometryPosition))
                          * (1. - smoothstep(100., 120., length(geometryPosition)));
      #else
        directLight.color *= smoothstep(100., 120., length(geometryPosition));
      #endif
    #endif`);
}

export function cascades(scene:T.Scene,renderer:T.WebGLRenderer,sun:T.DirectionalLight){
  installSplits();
  const lights=[sun,new T.DirectionalLight(),new T.DirectionalLight()];
  const limit=Math.min(isIOS?2048:4096,graphics.shadow,renderer.capabilities.maxTextureSize);
  const previous=lights.map(()=>new T.Vector3(Infinity,0,0));
  const directions=lights.map(()=>new T.Vector3());
  let frame=0;
  for(const [i,light] of lights.entries()){
    if(i)scene.add(light,light.target);
    light.castShadow=true;
    const shadow=light.shadow,r=spans[i];
    const size=i===2?limit/2:limit;
    if(shadow.map&&shadow.mapSize.x!==size){
      // The station reflection probe may have allocated a map before this pass.
      shadow.map.dispose();
      shadow.map=null;
    }
    shadow.autoUpdate=false;
    shadow.mapSize.set(size,size);
    Object.assign(shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:.5,far:2*r+230});
    shadow.camera.updateProjectionMatrix();
    shadow.radius=1.35;
    shadow.bias=-.000027;
    shadow.normalBias=Math.max(.012,1.1*r/size);
  }
  const dir=new T.Vector3(),x=new T.Vector3(),y=new T.Vector3(),target=new T.Vector3();
  function update(camera:T.Camera,sunDir:T.Vector3){
    frame++;
    const force=renderer.shadowMap.needsUpdate;
    dir.copy(sunDir).setY(Math.abs(sunDir.y)).normalize();
    x.crossVectors(sun.up,dir).normalize();
    y.crossVectors(dir,x);
    for(const [i,light] of lights.entries()){
      const texel=2*spans[i]/light.shadow.mapSize.x;
      const snap=(v:T.Vector3)=>Math.round(camera.position.dot(v)/texel)*texel;
      target.copy(x).multiplyScalar(snap(x)).addScaledVector(y,snap(y)).addScaledVector(dir,snap(dir));
      // The near light follows moving stock and doors every render. Stagger
      // the outer passes and keep the original light-space matrix between
      // refreshes. Jumping the camera or changing time bypasses the cadence.
      const refresh=force||!i||!light.shadow.map||
        frame%(i===1?6:24)===(i===1?0:3)||
        previous[i].distanceToSquared(target)>(i===1?6:24)**2||
        directions[i].distanceToSquared(dir)>4e-6;
      if(refresh){
        previous[i].copy(target);
        directions[i].copy(dir);
        light.target.position.copy(target);
        light.position.copy(target).addScaledVector(dir,spans[i]+185);
        light.shadow.needsUpdate=renderer.shadowMap.needsUpdate=true;
      }
      light.color.copy(sun.color);
      light.intensity=sun.intensity;
    }
  }
  return {lights,update};
}
