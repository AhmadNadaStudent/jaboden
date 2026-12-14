// Adapted from norio/tokyo-platform (77e10db), copyright 2026 norio.
// MIT license is distributed in public/TOKYO-PLATFORM-LICENSE.txt.
import * as T from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { random } from './model';

let scuffs:T.CanvasTexture
export function scuffMap() {
  if(scuffs)return scuffs
  const c=document.createElement('canvas')
  const n=c.width=c.height=2048
  const draw=c.getContext('2d')!
  const rand=random(912)
  draw.fillStyle='white'
  draw.fillRect(0,0,n,n)
  for(let i=0;i<760;i++) {
    const x=rand()*n,y=rand()*n
    const angle=rand()*6.28, radius=rand()*350+18
    draw.beginPath()
    draw.arc(x,y,radius,angle,angle+rand()*.47)
    draw.strokeStyle='rgba(20,15,5,'+(.04+rand()*.17)+')'
    draw.lineWidth=.4+rand()*3
    draw.stroke()
  }
  for(let i=0;i<100;i++) {
    draw.save()
    draw.translate(rand()*n,rand()*n)
    draw.rotate(rand()*.8-.4)
    draw.fillStyle='rgba(40,25,10,'+(.015+rand()*.05)+')'
    for(let j=0;j<11;j++) draw.fillRect(-7,j*4,(j>6?13:17)*(.8+rand()*.2),rand()*3)
    draw.restore()
  }
  for(let i=0;i<3700;i++) {
    draw.fillStyle='rgba(20,15,0,'+rand()*.6+')'
    draw.fillRect(n*rand(),n*rand(),.5+rand()**4*4,.8+rand()**3*4)
  }
  const tex=new T.CanvasTexture(c)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.anisotropy=8
  scuffs=tex
  return scuffs
}

const pavingDetail=/*glsl*/`
  vec2 st=atStation.xz;
  vec2 tiles=st/vec2(.295,.59);
  #ifdef NOSING
    tiles=st/vec2(.32,.45);
  #endif
  vec2 square=floor(tiles);
  vec2 g=fract(tiles)-.5;
  vec2 dist=.5-abs(g);
  vec2 width=min(fwidth(tiles),vec2(.28));
  float t=fract(52.982*fract(dot(square,vec2(.06711,.5306))));
  vec2 grout=1.-smoothstep(vec2(.003,.001)-width*.5,vec2(.009,.005)+width*.5,dist);
  vec2 bevel=(1.-smoothstep(vec2(.002),vec2(.019,.012)+width*.45,dist))*
             (1.-smoothstep(vec2(.024),vec2(.097),width));
  float groove=max(grout.x,grout.y);
  float scuffs=texture2D(abrasions,st*.126).r;
  float pits=texture2D(aggregate,st*.525).g;
  float dirt=texture2D(aggregate,st*.089).g;
  float edgeDirt=1.-smoothstep(.0,.43,abs(abs(st.x)-3.42));
  float grain=.97+clamp((pits-.108)*1.12,-.13,.21);
  float abrasion=clamp(scuffs*1.05-.05,.28,1.);
  diffuseColor.rgb*=vec3(.96,.99,1.)*(.875+.2*t)*grain*abrasion;
  diffuseColor.rgb*=mix(.965,1.125,smoothstep(.06,.29,dirt));
  diffuseColor.rgb*=1.-.22*edgeDirt;
  diffuseColor.rgb*=1.-.71*groove;
  roughnessFactor=clamp(roughnessFactor-.105+.072*t+.35*groove+.34*abs(pits-.09)+.36*(1.-scuffs),.32,.94);
  vec3 slope=vec3(sign(g.x)*bevel.x,0.,sign(g.y)*bevel.y);
  normal=normalize(normal+mat3(viewMatrix)*slope*.184);
`

const agedMetal=/*glsl*/`
  vec3 absN=abs(inverseTransformDirection(nonPerturbedNormal,viewMatrix));
  vec2 uvPaint=absN.y>.62?atStation.xz:vec2(absN.x>.7?atStation.z:atStation.x,atStation.y);
  float fine=texture2D(aggregate,uvPaint*.78).g;
  float stains=texture2D(aggregate,uvPaint*vec2(.21,.094)).g;
  float cracks=texture2D(abrasions,uvPaint*.4).r;
  float baseGrime=1.-smoothstep(.018,.51,abs(atStation.y));
  float patina=clamp(.86+min(.31,fine)*.84+(stains-.11)*.66,.54,1.23);
  float pitting=smoothstep(.21,.52,fine*1.2+stains*.3);
  diffuseColor.rgb*=patina*(.74+.26*cracks);
  diffuseColor.rgb*=1.-baseGrime*(.14+.46*stains);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.106,.056,.027),.40*pitting*(1.-metalnessFactor*.6));
  roughnessFactor=clamp(roughnessFactor+.25*pitting+.22*(1.-cracks),.08,.98);
`


export async function loadEnvironment() {
  const loader = new T.TextureLoader().setPath('/environment/');
  const urls = ['concrete_floor_worn_001_diff_2k', 'concrete_floor_worn_001_nor_gl_2k',
    'asphalt_02_diff_1k', 'corrugated_iron_diff_1k', 'corrugated_iron_nor_gl_1k', 'Diffuse', 'nor_gl'];
  const [panorama, maps] = await Promise.all([
    new HDRLoader().loadAsync('/environment/qwantani_sunrise_puresky.hdr'),
    Promise.all(urls.map(async (name) => {
      const map = await loader.loadAsync(name + '.jpg');
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.anisotropy = 8;
      if (!name.includes('nor_gl')) map.colorSpace = T.SRGBColorSpace;
      return map;
    }))
  ]);
  panorama.wrapS = T.RepeatWrapping;
  panorama.mapping = T.EquirectangularReflectionMapping;
  const [concrete, concreteNormal, aggregate, metal, metalNormal, stones, stoneNormal] = maps;
  for (const t of [metal, metalNormal]) t.repeat.set(1.85, 21);
  for (const t of [stones, stoneNormal]) t.repeat.set(1.15, 76);
  return { panorama, concrete, concreteNormal, aggregate, metal, metalNormal, stones, stoneNormal };
}

export type Environment = Awaited<ReturnType<typeof loadEnvironment>>;

export function weatherSurface(material: T.MeshStandardMaterial, aggregate: T.Texture, floor = false, moving = false, segmented = false) {
  const detail = segmented ? pavingDetail.replace('3.42','2.34') : floor ? pavingDetail : agedMetal;
  const abrasions = scuffMap();
  material.customProgramCacheKey = () => segmented ? 'platform-slabs' : floor ? 'tokyo-paving' : moving ? 'car-metal' : 'tokyo-metal';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.abrasions = { value: abrasions };
    shader.uniforms.aggregate = { value: aggregate };
    shader.vertexShader = 'varying vec3 atStation;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n atStation=cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz;' +
      (moving ? 'atStation.z-=modelMatrix[3].z;' : '') +
      // Keep the grid parallel to the local platform, including on curves.
      (segmented ? 'atStation.xz=vec2(position.x*5.31,(position.z+.5)*2.95+mod(float(gl_InstanceID),64.)*2.95);' : '')
    );
    shader.fragmentShader = 'varying vec3 atStation;\nuniform sampler2D abrasions, aggregate;\n' +
      shader.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + detail);
  };
}
