import * as T from 'three';
import {graphics,isWebKit,ultra} from './graphics';

// Only JR 205 window panes and steel panels write this mask. Glass doesn't
// write scene depth, so reconstruct its surface separately from the interior.
export const reflectionLayer=28;
export function reflectionMask(rtType:T.TextureDataType=T.HalfFloatType){
  const mask=new T.WebGLRenderTarget(1,1,{
    type:rtType,minFilter:T.NearestFilter,magFilter:T.NearestFilter
  });
  const surface=new T.ShaderMaterial({
    side:T.DoubleSide,
    vertexShader:`
      varying vec3 eye;
      void main(){
        vec4 p=vec4(position,1.);
        #ifdef USE_INSTANCING
          p=instanceMatrix*p;
        #endif
        vec4 v=modelViewMatrix*p;
        eye=v.xyz;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec3 eye;
      void main(){
        vec3 normal=normalize(cross(dFdx(eye),dFdy(eye)));
        gl_FragColor=vec4(normal,-eye.z);
      }`
  });
  const clear=new T.Color();
  function draw(renderer:T.WebGLRenderer,camera:T.Camera,scene:T.Scene){
    const original=camera.layers.mask,material=scene.overrideMaterial,alpha=renderer.getClearAlpha();
    const auto=scene.matrixWorldAutoUpdate;
    renderer.getClearColor(clear);
    try{
      scene.matrixWorldAutoUpdate=false;
      camera.layers.set(reflectionLayer);
      scene.overrideMaterial=surface;
      renderer.setClearColor(0,0);
      renderer.setRenderTarget(mask);
      renderer.render(scene,camera);
    }finally{
      scene.matrixWorldAutoUpdate=auto;
      renderer.setClearColor(clear,alpha);
      scene.overrideMaterial=material;
      camera.layers.mask=original;
    }
  }
  return {draw,mask};
}

const ssrSteps=(graphics.compact||isWebKit)&&!ultra?20:32;
// Half-resolution view-space raymarch pass. Misses output alpha 0 so the
// composite pass retains the glass probe or metal IBL without haloing.
export const traceReflection=/* glsl */`
  uniform sampler2D sceneHDR, surfaceMask;
  uniform mat4 toClip;
  vec4 traceSSR(vec2 uv,vec3 hit){
    vec4 surface=textureLod(surfaceMask,uv,0.);
    if(surface.w<.08||surface.w>65.||surface.w> -hit.z+max(.018,.002*surface.w))return vec4(0.);
    vec3 p=hit*(-surface.w/hit.z);
    vec3 view=normalize(p),n=normalize(surface.xyz);
    float facing=clamp(-dot(n,view),0.,1.);
    vec3 dir=reflect(view,n);
    float last=0.;
    vec2 q=uv;
    for(int i=1;i<=${ssrSteps};i++){
      float t=float(i)*(.055+.024*float(i));
      vec3 ray=p+n*.025+dir*t;
      if(ray.z>-.09)break;
      vec4 clip=toClip*vec4(ray,1.);
      q=.5+.5*clip.xy/clip.w;
      vec2 edge=min(q,1.-q);
      if(min(edge.x,edge.y)<.005)break;
      float gap=point(q).z-ray.z;
      if(gap>0.&&gap<.12+t*.13&&last<=0.){
        float weight=smoothstep(0.,.1,min(edge.x,edge.y))*(1.-smoothstep(14.,26.,t));
        weight*=smoothstep(.002,.025,length(q-uv))*(1.-smoothstep(40.,65.,surface.w));
        vec3 reflected=textureLod(sceneHDR,q,0.).rgb;
        return vec4(min(reflected,vec3(5.)),weight*(.115+.31*pow(1.-facing,3.)));
      }
      last=gap;
    }
    return vec4(0.);
  }
  void main(){
    vec3 hit=point(st);
    gl_FragColor=traceSSR(st,hit);
  }`

// Depth- and surface-aware bilateral upscale of the half-res SSR buffer.
export const composeReflection=/* glsl */`
  uniform sampler2D surfaceMask, ssrTex;
  uniform vec2 ssrPx;
  vec3 reflection(vec3 base,vec2 uv,vec3 hit){
    vec4 surface=textureLod(surfaceMask,uv,0.);
    if(surface.w<.08||surface.w>65.||surface.w> -hit.z+max(.018,.002*surface.w))return base;
    float d=surface.w,inv=1./max(d,.25);
    vec2 baseUv=(floor(uv/ssrPx-.5)+.5)*ssrPx;
    vec2 f=clamp((uv-baseUv)/ssrPx,0.,1.);
    vec3 sumRgb=vec3(0.); float sumA=0.,wSum=0.;
    for(int dy=0;dy<2;dy++)for(int dx=0;dx<2;dx++){
      vec2 q=baseUv+vec2(float(dx),float(dy))*ssrPx;
      vec4 ms=textureLod(surfaceMask,q,0.);
      float b=(dx==0?1.-f.x:f.x)*(dy==0?1.-f.y:f.y);
      float w=b*step(.08,ms.w)*exp(-abs(ms.w-d)*5.*inv);
      vec4 s=textureLod(ssrTex,q,0.);
      sumRgb+=s.rgb*w; sumA+=s.a*w; wSum+=w;
    }
    if(wSum<=1e-4)return base;
    return mix(base,sumRgb/wSum,clamp(sumA/wSum,0.,1.));
  }`
