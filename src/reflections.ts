import * as T from 'three';

// Only JR 205 window panes and steel panels write this mask. Glass doesn't
// write scene depth, so reconstruct its surface separately from the interior.
export const reflectionLayer=28;
export function reflectionMask(){
  const mask=new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter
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

// March in view space. Misses retain the glass probe or the metal's IBL.
export const traceReflection=/* glsl */`
  uniform sampler2D surfaceMask;
  uniform mat4 toClip;
  vec3 reflection(vec3 base,vec2 uv,vec3 hit){
    vec4 surface=texture2D(surfaceMask,uv);
    if(surface.w<.08||surface.w>65.||surface.w> -hit.z+max(.018,.002*surface.w))return base;
    vec3 p=hit*(-surface.w/hit.z);
    vec3 view=normalize(p),n=normalize(surface.xyz);
    float facing=clamp(-dot(n,view),0.,1.);
    vec3 dir=reflect(view,n);
    float last=0.;
    vec2 q=uv;
    for(int i=1;i<=32;i++){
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
        return mix(base,min(reflected,vec3(5.)),weight*(.115+.31*pow(1.-facing,3.)));
      }
      last=gap;
    }
    return base;
  }`
