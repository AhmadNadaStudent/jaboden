import * as T from 'three';
import {sunDir} from './optics';
import type { Environment } from './surfaces';

// Thin panes with actual depth-tested geometry behind them. Only the reflected
// part of the image comes from the probe, never the transmitted view.
export function trainGlass(_env:Environment, mobile:boolean) {
  const probe=new T.WebGLCubeRenderTarget(mobile?128:256,{
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  });
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{sunDir:{value:sunDir},station:{value:probe.texture}},
    vertexShader:`
      varying vec3 world,axis;
      void main(){
        vec4 v=modelMatrix*instanceMatrix*vec4(position,1.);
        world=v.xyz;
        axis=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
        gl_Position=projectionMatrix*viewMatrix*v;
      }`,
    fragmentShader:`
      varying vec3 world,axis;
      uniform samplerCube station;
      uniform vec3 sunDir;
      void main(){
        vec3 ray=normalize(world-cameraPosition);
        float incidence=abs(dot(ray,axis));
        vec3 reflection=reflect(ray,axis);
        vec3 spec=textureCube(station,reflection).rgb;
        float away=smoothstep(45.,103.,length(world.xz));
        spec=mix(spec,mix(vec3(.043,.071,.069),vec3(.63,.62,.58),smoothstep(-.2,.5,reflection.y)),away);
        spec*=mix(.105,1.,smoothstep(-.1,.18,sunDir.y));
        float f=pow(1.-incidence,3.);
        vec3 tint=mix(vec3(.025,.094,.112),spec*vec3(.83,.93,.98),.51+.41*f);
        gl_FragColor=vec4(tint,.31+.43*f);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  function reflect(renderer:T.WebGLRenderer, scene:T.Scene, train:T.Group) {
    const camera=new T.CubeCamera(.12,145,probe);
    camera.position.set(4,1.77,1);
    train.visible=false;
    camera.update(renderer,scene);
    train.visible=true;
    renderer.shadowMap.needsUpdate=true;
  }
  return {material,reflect};
}
