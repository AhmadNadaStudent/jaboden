import {cascades} from './cascades';
import {dynamicResolution} from './dynamicResolution';
import {sceneryCulling} from './occlusion';
import {composeReflection,reflectionMask,traceReflection} from './reflections';
import {graphics,quality,ultra,effects,needsFilm,isIOS,isWebKit,supportsHalfFloatRT} from './graphics';
// Adapted from norio/tokyo-platform (77e10db), copyright 2026 norio.
// MIT license is distributed in public/TOKYO-PLATFORM-LICENSE.txt.
import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

import {azimuth} from './geometry';
export const sunDir = new T.Vector3(-1,.24,.18).normalize();
const horizonTint=new T.Color();
const latitude=-6.35*Math.PI/180;
const now=new Date();
const day=Math.floor((now.getTime()-Date.UTC(now.getUTCFullYear(),0,0))/86400000);
const declination=.4091*Math.sin((day-81)*Math.PI/182.625);
const b=(day-81)*Math.PI/182;
const correction=(4*(106.82-105)+9.87*Math.sin(2*b)-7.53*Math.cos(b)-1.5*Math.sin(b))/60;
const tint=(r:number,g:number,b:number)=>new T.Color(r,g,b);
const warm=tint(.66,.49,.36),dayFog=tint(.53,.7,.87),nightFog=tint(.029,.049,.099);
const sunset=tint(14.9,8.4,4.3),noon=tint(10.4,10.2,9.65),night=tint(.29,.41,.78);
const hemiSkyDay=new T.Color(0xd7e5ff),hemiGroundDay=new T.Color(0xbe9572);

// East and south in the projected OSM frame, rotated to the Manggarai scene.
export function positionSun(clock:number){
  const angle=(clock/3600+correction-12)*Math.PI/12;
  const east=-Math.cos(declination)*Math.sin(angle);
  const south=Math.sin(latitude)*Math.cos(declination)*Math.cos(angle)-Math.cos(latitude)*Math.sin(declination);
  const up=Math.sin(latitude)*Math.sin(declination)+Math.cos(latitude)*Math.cos(declination)*Math.cos(angle);
  return sunDir.set(east*Math.cos(azimuth)-south*Math.sin(azimuth),up,east*Math.sin(azimuth)+south*Math.cos(azimuth)).normalize();
}

// Local simulation time (WIB). This is a daily weather profile, independent
// of the host clock and of the distance fade at the edge of the scene.
export function fogAt(clock:number){
  const h=T.MathUtils.euclideanModulo(clock,86400)/3600;
  return T.MathUtils.smoothstep(h,0,4.75)*(1-T.MathUtils.smoothstep(h,5.25,7));
}
const mistStrength={value:0};

export function updateDaylight(clock:number,scene:T.Scene,sun:T.DirectionalLight,hemi:T.HemisphereLight,aboveRail=0){
  const y=positionSun(clock).y;
  const day=T.MathUtils.smoothstep(y,-.13,.19),high=T.MathUtils.smoothstep(y,.1,.57);
  horizonTint.copy(warm).lerp(dayFog,high).lerp(nightFog,1-day);
  const aerial=T.MathUtils.smoothstep(aboveRail,14,235);
  const moisture=fogAt(clock)*(1-aerial);
  mistStrength.value=moisture;
  const fog=scene.fog as T.Fog;
  fog.color.copy(horizonTint);
  // Leave the foreground perfectly clear outside the overnight window.
  const range=T.MathUtils.lerp(Math.min(graphics.radii[3],1100),5350,aerial);
  fog.near=T.MathUtils.lerp(range*.43,12,moisture);
  fog.far=T.MathUtils.lerp(range,740,moisture);
  scene.environmentIntensity=.052+.108*day;
  hemi.intensity=.56+.48*day;
  hemi.color.setHex(0x789ad6).lerp(hemiSkyDay,day);
  hemi.groundColor.setHex(0x52658a).lerp(hemiGroundDay,day);
  sun.color.copy(sunset).lerp(noon,high).lerp(night,1-T.MathUtils.smoothstep(y,0,.2));
}
export const solarPower = new T.Color(15.8, 9.18, 4.77);
const skyGLSL=/*glsl*/`
  uniform sampler2D panorama;
  uniform vec3 sunDir;
  vec3 skyRadiance(vec3 ray) {
    float elev = asin(clamp(ray.y,-1.,1.));
    float azi = atan(ray.z,ray.x)-atan(sunDir.z,sunDir.x);
    float sunHeight = asin(clamp(sunDir.y,0.,.99));
    float tilt = (sunHeight-.0399)*(1.-smoothstep(sunHeight,1.55,elev));
    vec2 uv = vec2(.60034+azi*.15915494,.5+(elev-tilt)*.31830989);
    return textureLod(panorama,uv,0.).rgb;

  }
`

export function skyDome(panorama: T.Texture) {
  const sky = new T.Mesh(new T.SphereGeometry(1,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,

    uniforms: { horizonTint:{value:horizonTint},sunDir: { value: sunDir }, panorama: { value: panorama } },
    vertexShader:`
      varying vec3 dir;
      void main(){
        dir=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        #ifdef USE_REVERSED_DEPTH_BUFFER
        gl_Position=vec4(p.xy,0.,p.w);
        #else
        gl_Position=p.xyww;
        #endif
      }`,
    fragmentShader:/*glsl*/`
      varying vec3 dir;
      uniform vec3 horizonTint;
      ${skyGLSL}

      void main() {
        vec3 ray=normalize(dir);
        float d=distance(ray,sunDir);
        vec3 hdr=max(skyRadiance(ray),vec3(0.));
        vec3 zenith=vec3(.19,.40,.78);
        vec3 high=mix(zenith,hdr*vec3(.38,.46,.65),.71);
        float day=smoothstep(-.13,.19,sunDir.y);
        vec3 horizon=mix(horizonTint,vec3(.27,.51,.85),smoothstep(.015,.52,ray.y));
        vec3 sky=mix(horizon,high,smoothstep(.23,.57,ray.y));
        sky=mix(mix(horizonTint,vec3(.005,.013,.047),smoothstep(.03,.47,ray.y)),sky,day);
        sky+=smoothstep(-.04,.04,sunDir.y)*vec3(1.,.465,.091)*(.047/(.014+d*d)+38.*(1.-smoothstep(.007,.009,d)));
        sky+=day*vec3(1.,.53,.19)*min(vec3(.53),hdr*.049)*exp(-2.9*d);
        // Blend openings beyond the last gantry into the station's distance fog.
        float mist=(1.-smoothstep(.01,.12,ray.y))*smoothstep(.45,1.42,d);
        sky=mix(sky,horizonTint,mist);
        gl_FragColor=vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  sky.frustumCulled = false;
  sky.renderOrder = 1000;
  return sky;
}

const vertexShader=`
  varying vec2 st;
  void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }
`
const reconstruct=/*glsl*/`
  varying vec2 st;
  uniform float mistStrength;
  uniform highp sampler2D zBuffer;
  uniform mat4 unproject;
  uniform mat4 cameraWorld;
  uniform vec3 sunDir;
  float noise(vec2 p) {return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
  vec3 point(vec2 uv) {
    float z=textureLod(zBuffer,uv,0.).r;
    // EXT_clip_control projects directly into [0,1] for reversed depth.
    #ifndef USE_REVERSED_DEPTH_BUFFER
    z=z*2.-1.;
    #endif
    vec4 h=unproject*vec4(uv*2.-1.,z,1.);
    return h.xyz/h.w;
  }
`
const taps=isIOS?(effects.ao===2?20:12):effects.ao===2?32:18;
const aoScale=effects.ao===2?(isIOS?.148:.093):(isIOS?.192:.128);
const aoFar=effects.ao===2?72:40;
const aoPassGLSL=/*glsl*/`
  ${reconstruct}
  uniform vec2 px;
  float ambientOcclusion(vec2 uv, vec3 p){
    if(-p.z>${aoFar}.) return 1.;
    vec3 a=point(uv+vec2(px.x,0.))-p;
    vec3 b=p-point(uv-vec2(px.x,0.));
    vec3 c=point(uv+vec2(0.,px.y))-p;
    vec3 d=p-point(uv-vec2(0.,px.y));
    vec3 normal=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
    float angle=6.283*noise(gl_FragCoord.xy);
    vec2 dir=vec2(cos(angle),sin(angle));
    float occ=0.;
    float r=min(128.,${effects.ao===2 ? .54 : .38}/(-p.z*px.y));
    mat2 turn=mat2(-.73737,.67549,-.67549,-.73737);
    for(int j=0;j<${taps};j++){
      float t=(float(j)+.5)/${taps}.;
      vec2 tap=uv+round(dir*(1.5+r*t*t))*px;
      vec3 v=point(tap)-p;
      float dist=length(v);
      float horizon=max(0.,dot(normal,v)/max(dist,.0001)-.075);
      occ+=horizon*max(0.,1.-dist*dist*3.);
      dir=turn*dir;
    }
    return clamp(1.-occ*${aoScale},.34,1.);
  }
  void main(){
    vec3 p=point(st);
    gl_FragColor=vec4(ambientOcclusion(st,p),-p.z,0.,1.);
  }
`
const contactGLSL=/*glsl*/`
  uniform vec2 px;
  uniform sampler2D aoTex;
  uniform vec2 aoPx;
  vec3 contact(vec3 pixel,vec2 uv,vec3 p){
    if(dot(pixel,vec3(.33))>=1.||-p.z>${aoFar}.)return pixel;
    float d=-p.z;
    float inv=1./max(d,.25);
    vec2 base=(floor(uv/aoPx-.5)+.5)*aoPx;
    vec2 f=clamp((uv-base)/aoPx,0.,1.);
    float sum=0.,wSum=0.;
    for(int dy=0;dy<2;dy++)for(int dx=0;dx<2;dx++){
      vec2 q=base+vec2(float(dx),float(dy))*aoPx;
      vec2 s=textureLod(aoTex,q,0.).rg;
      float b=(dx==0?1.-f.x:f.x)*(dy==0?1.-f.y:f.y);
      float w=b*exp(-abs(s.g-d)*6.*inv);
      sum+=s.r*w;wSum+=w;
    }
    float ao=wSum>1e-4?sum/wSum:textureLod(aoTex,uv,0.).r;
    return pixel*mix(ao,1.,smoothstep(.35,1.,dot(pixel,vec3(.33))));
  }
`
const mist=/*glsl*/`
  uniform highp sampler2DShadow wideShadow;
  uniform mat4 worldToWide;
  uniform vec3 mistColor;
  // Integrate transmittance and single scattering along the view ray.
  // The wider shadow map preserves shafts as the train leaves the canopy.
  vec4 scatter(vec3 view,float distanceToSurface){
    float span=min(distanceToSurface,164.);
    float transmittance=1.;
    vec3 light=vec3(0.);
    float day=smoothstep(-.08,.25,sunDir.y);
    float forward=pow(max(dot(view,sunDir),0.),6.);
    float jitter=noise(gl_FragCoord.xy);
    for(int i=0;i<24;i++){
      float t=(float(i)+jitter)/24.;
      vec3 pos=cameraWorld[3].xyz+view*span*t;
      vec3 projected=(worldToWide*vec4(pos,1.)).xyz;
      float lit=1.;
      if(all(greaterThan(projected,vec3(0.)))&&all(lessThan(projected,vec3(1.))))
        lit=textureLod(wideShadow,projected,0.);
      float density=.00105*mistStrength*exp(-max(0.,pos.y-cameraWorld[3].y+4.)*.031);
      float extinction=exp(-span*density/24.);
      vec3 ambient=mistColor*(.44+.42*lit);
      vec3 sunGlow=day*lit*vec3(1.,.76,.5)*(.12+forward*.54);
      light+=transmittance*(1.-extinction)*(ambient+sunGlow);
      transmittance*=extinction;
    }
    return vec4(light,transmittance);
  }
`
const shafts=/*glsl*/`
  ${reconstruct}
  uniform highp sampler2DShadow shadowTex;
  uniform mat4 worldToSun;
  ${effects.fog?mist:''}

  void main(){
    vec3 ray=mat3(cameraWorld)*point(st);
    float d=min(39.,length(ray));
    vec3 view=normalize(ray);
    vec3 start=(worldToSun*cameraWorld[3]).xyz;
    vec3 stepSun=mat3(worldToSun)*view*d/32.;
    vec3 uv=start+stepSun*noise(gl_FragCoord.xy);
    float lit=0.;
    for(int i=0;i<32;i++){
      lit+=all(greaterThan(uv,vec3(0.)))&&all(lessThan(uv,vec3(1.)))?textureLod(shadowTex,uv,0.):1.;
      uv+=stepSun;
    }
    float phase=1./(.056+max(0.,1.-dot(view,sunDir)));
    float fog=mistStrength*smoothstep(0.,.18,sunDir.y)*(lit/32.)*d*(.00052+.00040*phase);
    gl_FragColor=${effects.fog?'scatter(view,length(ray))':'vec4(0.,0.,0.,1.)'};
    gl_FragColor.rgb+=fog*vec3(1.,.557,.187);
  }
`

const downsample=/*glsl*/`
  varying vec2 st;
  uniform vec2 texel;
  uniform sampler2D frame;
  uniform float first;
  vec3 tap(vec2 offset){
    vec3 c=texture2D(frame,st+offset*texel).rgb;
    if(first>0.) c=max(min(c,vec3(9.))-vec3(.69),vec3(0.));
    return c;
  }
  void main(){
    vec3 total=4.*tap(vec2(0.));
    for(int i=0;i<4;i++){
      vec2 d=vec2(i>=2?-1.:1.,i%2==0?-1.:1.);
      total+=2.*tap(d*.95)+tap(d*2.16);
    }
    gl_FragColor=vec4(total/16.,1.);
  }
`

const softEdgeAA=isWebKit&&(effects.msaa>0||quality!=='low')?/*glsl*/`
  vec3 softAA(vec3 center,vec2 uv){
    vec3 nw=textureLod(sceneHDR,uv+vec2(-px.x,-px.y),0.).rgb;
    vec3 ne=textureLod(sceneHDR,uv+vec2(px.x,-px.y),0.).rgb;
    vec3 sw=textureLod(sceneHDR,uv+vec2(-px.x,px.y),0.).rgb;
    vec3 se=textureLod(sceneHDR,uv+vec2(px.x,px.y),0.).rgb;
    vec3 lum=vec3(.299,.587,.114);
    float lM=dot(center,lum),lNW=dot(nw,lum),lNE=dot(ne,lum),lSW=dot(sw,lum),lSE=dot(se,lum);
    float lMin=min(lM,min(min(lNW,lNE),min(lSW,lSE)));
    float lMax=max(lM,max(max(lNW,lNE),max(lSW,lSE)));
    if(lMax-lMin<max(.06,lMax*.12))return center;
    vec2 dir=vec2(-((lNW+lNE)-(lSW+lSE)),(lNW+lSW)-(lNE+lSE));
    float dirReduce=max((lNW+lNE+lSW+lSE)*.03125,.0078125);
    float rcp=1./(min(abs(dir.x),abs(dir.y))+dirReduce);
    dir=clamp(dir*rcp,vec2(-3.),vec2(3.))*px;
    vec3 a=.5*(textureLod(sceneHDR,uv+dir*(-.16667),0.).rgb+textureLod(sceneHDR,uv+dir*.16667,0.).rgb);
    vec3 b=.5*a+.25*(textureLod(sceneHDR,uv+dir*(-.5),0.).rgb+textureLod(sceneHDR,uv+dir*.5,0.).rgb);
    float lB=dot(b,lum);
    return (lB<lMin||lB>lMax)?a:b;
  }
`:'';

const ssrPassGLSL=/*glsl*/`
  ${reconstruct}
  ${traceReflection}
`

const cameraFilm=/*glsl*/`
  ${reconstruct}
  ${contactGLSL}
  uniform sampler2D sceneHDR, beams, blur0,blur1,blur2,blur3,blur4;
  uniform vec2 raysPx;
  ${effects.reflections?composeReflection:''}
  ${softEdgeAA}
  vec4 sampleBeams(vec2 uv,float d){
    vec2 base=(floor(uv/raysPx-.5)+.5)*raysPx;
    vec2 f=clamp((uv-base)/raysPx,0.,1.);
    vec4 sum=vec4(0.); float wSum=0.,inv=1./max(d,.5);
    for(int dy=0;dy<2;dy++)for(int dx=0;dx<2;dx++){
      vec2 q=base+vec2(float(dx),float(dy))*raysPx;
      float b=(dx==0?1.-f.x:f.x)*(dy==0?1.-f.y:f.y);
      float w=b*exp(-abs(-point(q).z-d)*2.5*inv);
      sum+=textureLod(beams,q,0.)*w; wSum+=w;
    }
    return wSum>1e-4?sum/wSum:textureLod(beams,uv,0.);
  }
  uniform float time,exposure;
  uniform float motion;
  uniform mat4 previousView;
  uniform float frontZ,trainLength,trainSpeed,delta;
  uniform vec3 sunUV;
  

  // Reproject surfaces during the shutter interval. The moving cars have
  // a separate object-space velocity from the stationary station enclosure.
  vec3 expose(vec2 uv,vec3 position,vec3 center) {
    vec3 world=(cameraWorld*vec4(position,1.)).xyz;
    // The cab console sits just ahead of the exterior nose in first person.
    bool onCar=abs(world.x-5.55)<1.55 && world.z<frontZ+2. && world.z>frontZ-trainLength
      && world.y>-.9 && world.y<3.99;
    if(onCar) world.z-=trainSpeed*delta;
    vec4 before=previousView*vec4(world,1.);
    vec2 velocity=uv-(before.xy/before.w*.5+.5);
    vec2 smear=velocity*min(.72,.006/max(.001,delta));
    float extent=length(smear/px);
    if(extent<1. || before.w<.01) return center;
    smear*=min(1.,11./extent);
    vec3 sum=vec3(0.);
    float n=0.;
    for(int i=-3;i<=3;i++){
      vec2 q=uv+smear*(float(i)*.16667);
      float w=1.-smoothstep(.01,.15,abs(point(q).z/position.z-1.));
      sum+=textureLod(sceneHDR,q,0.).rgb*w;
      n+=w;
    }
    return mix(center,sum/max(n,1.),.76*smoothstep(1.,3.5,extent));
  }

  vec3 sunlight(vec2 uv){
    if(sunUV.z<.01 || max(abs(sunUV.x-.5),abs(sunUV.y-.5))>.49)return vec3(0.);
    float amount=0.;
    for(int i=0;i<5;i++){
      vec2 tap=vec2(cos(float(i)*1.257),sin(float(i)*1.257));
      float z=textureLod(zBuffer,sunUV.xy+tap*.004,0.).r;
      #ifdef USE_REVERSED_DEPTH_BUFFER
      amount+=.2*step(z,.000008);
      #else
      amount+=.2*step(.999992,z);
      #endif
    }
    vec2 r=(uv-sunUV.xy)*vec2(px.y/px.x,1.);
    float l=length(r);
    float a=atan(r.y,r.x);
    float star=pow(abs(cos(a*5.+.325)),68.)*exp(-47.*l);
    vec2 ghost=uv-.5+(sunUV.xy-.5)*.64;
    float ring=smoothstep(.048,.072,length(ghost))*(1.-smoothstep(.072,.085,length(ghost)));
    vec3 halo=vec3(1.,.462,.104)*(.128*exp(-4.9*l)+.52*exp(-24.*l))+vec3(1.,.77,.47)*star*3.4;
    return (halo+vec3(.002,.003,.001)*ring)*amount;
  }

  vec3 shoulder(vec3 x) {
    // Softly desaturate the shoulder of bright highlights before display encoding.
    x=max(x-vec3(.004),vec3(0.));
    float y=dot(x,vec3(.24,.68,.08));
    x=mix(x,vec3(y),.09*smoothstep(1.,4.,y));
    vec3 f=(x*(2.46*x+.04))/(x*(2.43*x+.76)+.147);
    return clamp(f,0.,1.);
  }
  void main(){
    vec2 lens=st*2.-1.;
    float r2=dot(lens,lens);
    vec2 warped=lens*(.935+.032*r2);
    vec2 uv=.5+.5*warped;
    vec2 ca=warped*r2*(.00037+.00014*motion);
    vec3 pixel=vec3(texture2D(sceneHDR,uv+ca).r,texture2D(sceneHDR,uv).g,texture2D(sceneHDR,uv-ca).b);
    ${softEdgeAA?'pixel=softAA(pixel,uv);':''}
    vec3 p=point(uv);
    if (motion>0.) pixel=expose(uv,p,pixel);
    ${effects.ao?'pixel=contact(pixel,uv,p);':''}
    ${effects.reflections?'pixel=reflection(pixel,uv,p);':''}
    vec3 flare=.25*texture2D(blur0,uv).rgb+.23*texture2D(blur1,uv).rgb+
               .22*texture2D(blur2,uv).rgb+.3*texture2D(blur3,uv).rgb+.35*texture2D(blur4,uv).rgb;
    vec4 scattering=mistStrength>0.?sampleBeams(uv,-p.z):vec4(0.,0.,0.,1.);
    pixel*=scattering.a;
    vec3 shafts=scattering.rgb;
    pixel+=mix(.19,.105,smoothstep(-.08,.15,sunDir.y))*flare+shafts+sunlight(uv);
    pixel*=1.-.204*r2;
    vec3 film=shoulder(exposure*pixel);
    float luma=dot(film,vec3(.23,.69,.08));
    film=mix(vec3(luma),film,.868);
    film+=(vec3(.0015,.006,.012))*(1.-smoothstep(.0,.32,luma));

    gl_FragColor=vec4(max(film,vec3(0.)),1.);
    #include <colorspace_fragment>
    float grain=noise(gl_FragCoord.xy+fract(time*13.)*243.)-.5;
    gl_FragColor.rgb+=grain*(.025-.012*luma);
  }
`


export function stationFilm(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera,
                          scene: T.Scene, sun: T.DirectionalLight, _mobile: boolean) {
  const split=effects.cascades?cascades(scene,renderer,sun):null;
  const culling=effects.occlusion?sceneryCulling():null;
  const adapt=dynamicResolution(graphics.target,isIOS||isWebKit);
  let factor=1,viewWidth=1,viewHeight=1;
  function frameBudget(now:number,active:boolean){
    const next=adapt(now,active);
    if(next===undefined)return;
    factor=next;
    resize(viewWidth,viewHeight);
  }
  const resolution=(w:number,h:number)=>factor*Math.min(graphics.dpr,devicePixelRatio,Math.sqrt(graphics.pixels/(w*h)));
  const gl=renderer.getContext() as WebGL2RenderingContext;
  const hdr=supportsHalfFloatRT(gl)||renderer.extensions.has('EXT_color_buffer_half_float')||renderer.extensions.has('EXT_color_buffer_float');
  const rtType=hdr?T.HalfFloatType:T.UnsignedByteType;
  const post=hdr&&(quality!=='low'||needsFilm(effects));
  const info=document.querySelector<HTMLElement>('#gpu-hint');
  if(info&&!hdr){
    info.textContent='Perangkat ini tidak mendukung HDR. Efek layar dan MSAA dinonaktifkan.';
    info.hidden=false;
  }
  function renderScene(){
    split?.update(camera,sunDir);
    // Occlusion, colour and the reflection mask share one world transform pass.
    scene.updateMatrixWorld();camera.updateMatrixWorld();
    const auto=scene.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate=false;
    const far=split?392:ultra?122:45;
    try{
      culling?.hide(scene,camera,Math.hypot(far,far,far+185)+sun.target.position.distanceTo(camera.position));
      renderer.render(scene,camera);
    }finally{scene.matrixWorldAutoUpdate=auto;culling?.restore()}
  }
  let configure:((w:number,h:number)=>void)|undefined;
  function resize(w:number,h:number){
    viewWidth=w;viewHeight=h;
    const scale=resolution(w,h),width=Math.max(1,Math.ceil(w*scale)),height=Math.max(1,Math.ceil(h*scale));
    renderer.setSize(width,height,false);
    configure?.(width,height);
  }
  if(!post)return {resize,frameBudget,draw:renderScene};

  const reflected=effects.reflections?reflectionMask(rtType):null;
  const wide=split?.lights[1]??sun;
  const fboSamples=isWebKit?0:Math.min(graphics.msaa,renderer.capabilities.maxSamples);
  const frame = new T.WebGLRenderTarget(1, 1, {
    type: rtType, depthBuffer: true,
    samples: fboSamples,
    depthTexture: new T.DepthTexture(1, 1, T.FloatType)
  });
  const target = () => new T.WebGLRenderTarget(1, 1, { type: rtType, depthBuffer: false });
  const aoTarget=effects.ao?new T.WebGLRenderTarget(1,1,{
    type:rtType,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter
  }):null;
  const ssrTarget=effects.reflections?new T.WebGLRenderTarget(1,1,{
    type:rtType,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter
  }):null;
  const rays = target();
  const blur = Array.from({ length: 5 }, target);
  const px = new T.Vector2();
  const aoPx = new T.Vector2();
  const ssrPx = new T.Vector2();
  const raysPx = new T.Vector2();
  const previous = new T.Matrix4();
  const screenSun = new T.Vector3();
  const common = {
    mistStrength,
    zBuffer: { value: frame.depthTexture }, sunDir: { value: sunDir },
    unproject: { value: camera.projectionMatrixInverse }, cameraWorld: { value: camera.matrixWorld }
  };
  const shadow = { value: null as T.DepthTexture | null };
  function quad(fragmentShader: string, uniforms: Record<string, T.IUniform>) {
    return new FullScreenQuad(new T.ShaderMaterial({
      vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false
    }));
  }
  const aoPass=aoTarget?quad(aoPassGLSL,{...common,px:{value:px}}):null;
  const ssrPass=ssrTarget?quad(ssrPassGLSL,{
    ...common,sceneHDR:{value:frame.texture},surfaceMask:{value:reflected?.mask.texture},toClip:{value:camera.projectionMatrix}
  }):null;
  const wideShadow={value:null as T.DepthTexture|null};
  const volume = quad(shafts, { ...common, shadowTex: shadow, worldToSun: { value: sun.shadow.matrix },
    wideShadow,worldToWide:{value:wide.shadow.matrix},mistColor:{value:scene.fog!.color} });
  const down = { texel: { value: new T.Vector2() }, frame: { value: frame.texture }, first: { value: 1 } };
  const blurQuad = quad(downsample, down);
  const settings = {
    time: { value: 0 }, motion: { value: 0 }, exposure: { value: 1.08 },
    sunUV: { value: screenSun }, previousView: { value: previous }, delta: { value: 0 },
    frontZ: { value: 7 }, trainLength: { value: 159 }, trainSpeed: { value: 0 },
  };
  const film = quad(cameraFilm, {
    ...common, ...settings, px: { value: px }, aoPx: { value: aoPx }, aoTex: { value: aoTarget?.texture ?? null },
    ssrPx: { value: ssrPx }, ssrTex: { value: ssrTarget?.texture ?? null }, raysPx: { value: raysPx },
    sceneHDR: { value: frame.texture },
    beams: { value: rays.texture },surfaceMask:{value:reflected?.mask.texture},
    ...Object.fromEntries(blur.map((rt, i) => ['blur' + i, { value: rt.texture }]))
  });

  let validHistory = false;
  configure=(width,height)=>{
    px.set(1/width,1/height);
    frame.setSize(width,height);
    const halfW=Math.max(1,Math.ceil(width/2)),halfH=Math.max(1,Math.ceil(height/2));
    if(aoTarget){
      aoTarget.setSize(halfW,halfH);
      aoPx.set(1/halfW,1/halfH);
    }
    if(reflected){
      const halfMask=(graphics.compact||isWebKit)&&!ultra;
      reflected.mask.setSize(halfMask?halfW:width,halfMask?halfH:height);
    }
    if(ssrTarget){
      ssrTarget.setSize(halfW,halfH);
      ssrPx.set(1/halfW,1/halfH);
    }
    const downsample=graphics.compact?3:2;
    const raysW=Math.max(1,Math.ceil(width/downsample)),raysH=Math.max(1,Math.ceil(height/downsample));
    rays.setSize(raysW,raysH);
    raysPx.set(1/raysW,1/raysH);
    blur.forEach((rt,i)=>rt.setSize(Math.max(1,width>>(i+1)),Math.max(1,height>>(i+1))));
    validHistory=false;
  };
  return {
    resize,frameBudget,
    draw(time: number, moving: boolean, front: number, speed: number) {
      const dt = time - settings.time.value;
      settings.delta.value = Math.max(.001, dt);
      settings.time.value = time;
      settings.motion.value = Number(moving && validHistory && dt < .15);
      settings.frontZ.value = front;
      settings.trainSpeed.value = speed;
      renderer.setRenderTarget(frame);
      renderScene();
      if(aoPass&&aoTarget){
        renderer.setRenderTarget(aoTarget);
        aoPass.render(renderer);
      }
      reflected?.draw(renderer,camera,scene);
      if(ssrPass&&ssrTarget){
        renderer.setRenderTarget(ssrTarget);
        ssrPass.render(renderer);
      }
      wideShadow.value=wide.shadow.map!.depthTexture;
      shadow.value = sun.shadow.map!.depthTexture;
      if(mistStrength.value>0){
        renderer.setRenderTarget(rays);
        volume.render(renderer);
      }
      let src = frame;
      for (const rt of blur) {
        down.texel.value.set(1 / src.width, 1 / src.height);
        down.frame.value = src.texture;
        down.first.value = Number(src === frame);
        renderer.setRenderTarget(rt);
        blurQuad.render(renderer);
        src = rt;
      }
      screenSun.copy(sunDir).transformDirection(camera.matrixWorldInverse);
      const depth = -screenSun.z;
      screenSun.applyMatrix4(camera.projectionMatrix).multiplyScalar(.5).addScalar(.5);
      screenSun.z = sunDir.y>0?depth:-1;
      renderer.setRenderTarget(null);
      film.render(renderer);
      previous.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      validHistory = true;
    },
    settle() {
      // Reuse the last frame, bloom and light shafts when the camera stops.
      if (!settings.motion.value) return;
      settings.motion.value = 0;
      renderer.setRenderTarget(null);
      film.render(renderer);
    }
  };
}
