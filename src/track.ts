import * as T from 'three';
import {occupiedByOther} from './clearance';
import {jatiCenters,jatiFork,switchSites} from './layout';
import { Model, paint } from './model';
import { currentLine, westBridge,openCountry,cikarangReach,dukuhOrigin,depotSites,isRegional,isLoop,isNambo, trainX, span, southJoin, stops, gambir } from './line';
import {byCrossing} from './crossings';
import {airportSpacing,loopSection,doubleTrack,parallelX,ease,inFork,branchStart} from './layout';
import type { Environment } from './surfaces';

export const joint = southJoin;
export const trackSpan = span;
// Looking along +Z, local +X points to the driver's left.
export const secondX = doubleTrack;
const steel = paint(0x999993,.35,.5);
const web = paint(0x695345);
const pad = paint(0x383632);
const sleeper = paint(0x897b69);
const wire = paint(0x534439);
const slab = paint(0x746f65);
const ballast = paint(0xafa295);
const trim = paint(0xa09885);

export const railHead={offset:.535,y:-.593,width:.096,height:.047};
export const trackFinish={steel,web,pad,sleeper,ballast};
export function trackMaterial(env:Environment) {
  ballast.map=env.stones;
  ballast.normalMap=env.stoneNormal;
  ballast.normalScale.setScalar(1.24);
  // World coordinates keep the aggregate continuous even through a short bent section.
  ballast.onBeforeCompile = shader => {
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      vec4 stonePosition=vec4(position,1.);
      #ifdef USE_INSTANCING
        stonePosition=instanceMatrix*stonePosition;
      #endif
      vMapUv=(modelMatrix*stonePosition).xz*.296;
      vNormalMapUv=vMapUv;
    `);
  };
}

export function easing(z:number, from:number, to:number){
  const t=T.MathUtils.clamp((z-from)/(to-from),0,1);
  return t*t*(3-2*t);
}

// Every component follows the same alignment, regardless of which chunk owns it.
export function centre(x:number,z:number) {
  if(x<0) return x-45*(easing(z,82,305)+easing(-z,244,470));
  return x;
}

function strip(m:Model, mat:T.Material, ax:number, bx:number, a:number, b:number,
               y:number, w:number, h:number, shadow=2) {
  const tilt=Math.atan2(bx-ax,b-a);
  m.box(mat,[(ax+bx)/2,y,(a+b)/2],[w,h,Math.hypot(b-a,bx-ax)+.008],shadow,[0,tilt,0]);
}

// Turnout roads share longer bearers. Stacking an independent set of
// sleepers under each blade caused flicker and gaps at the crossings.
function jatiBearers(m:Model,z:number){
  const xs=jatiCenters(z);
  let start=xs[0],lastPad=-Infinity;
  for(let i=0;i<xs.length;i++){
    const x=xs[i];
    if(i===xs.length-1||xs[i+1]-x>2.2){
      m.box(sleeper,[(x+start)/2,-.799,z],[x-start+2,.13,.25],2);
      start=xs[i+1];
    }
    if(x-lastPad<.32)continue;
    for(const side of [-1,1])m.box(pad,[x+side*.535,-.724,z],[.274,.032,.197],2);
    lastPad=x;
  }
}

// The same cross-section is used in the chainage frame and on world-space
// Beziers. The origin is the vehicle datum, 569.5 mm above the rail crown.
function railPanel(m:Model,ax:number,bx:number,a:number,b:number,id:string,electrified:boolean){
  strip(m,slab,ax,bx,a,b,-2.02,3.84,1.88);
  strip(m,ballast,ax,bx,a,b,-.966,3.91,.192);
  for(const sign of [-1,1]){
    const dx=sign*railHead.offset;
    strip(m,web,ax+dx,bx+dx,a,b,-.69,.075,.16);
    m.mark('Rel',`rail/${id}/${sign}`);
    strip(m,steel,ax+dx,bx+dx,a,b,railHead.y,railHead.width,railHead.height);
    m.mark();
    strip(m,web,ax+dx,bx+dx,a,b,-.712,.152,.024);
  }
  if(electrified)for (const y of [6.13,6.67]) strip(m,wire,ax,bx,a,b,y,.024,.024,0);
}

function bearer(m:Model,dx:number,z:number,angle:number,distant:boolean,clips=false){
  m.box(sleeper,[dx,-.799,z],[2,.13,.25],2,[0,angle,0]);
  if(!distant) for(const s of [-1,1]){
    m.box(pad,[dx+s*.535,-.724,z-s*.535*angle],[.274,.032,.197],2,[0,angle,0]);
    if(clips) for(const d of [-.102,.102])
      m.box(web,[dx+s*.535+d,-.692,z-s*.535*angle],[.048,.06,.093],2,[0,angle,0]);
  }
}

const up=new T.Vector3(0,1,0);
export type PathPoint=(distance:number,out:T.Vector3)=>T.Vector3;

// Keep the longitudinal sleeper phase through tile seams, even on grades.
export function curveTrack(m:Model,id:string,from:number,to:number,at:PathPoint,
  {wire:live=false,far=false,gap}:{
    wire?:boolean;far?:boolean;gap?:(s:number,p:T.Vector3)=>number;
  }={}){
  const previous=m.frame,frame=new T.Matrix4(),a=new T.Vector3(),b=new T.Vector3(),p=new T.Vector3();
  m.frame=frame;
  const step=far?9:3;
  for(let s=from;s<to-.0001;s+=step){
    const end=Math.min(s+step,to);
    at(s,a);at(end,b);
    const length=a.distanceTo(b);
    p.lerpVectors(a,b,.5);
    if(length<.001||gap&&gap(s,a)<.028&&gap(end,b)<.028)continue;
    frame.lookAt(b,a,up).setPosition(p);
    railPanel(m,0,0,-length/2,length/2,`${id}/${s}`,live);
  }
  if(!far)for(let i=Math.ceil(from/.63);i<to/.63;i++){
    const s=i*.63;
    at(s,p);
    // At a turnout the host track already owns the sleepers at the toe.
    if(gap&&gap(s,p)<.95)continue;
    at(Math.max(from,s-.25),a);at(Math.min(to,s+.25),b);
    frame.lookAt(b,a,up).setPosition(p);
    bearer(m,0,0,0,false);
  }
  m.frame=previous;
}

export function track(m:Model,x:number,from:number,to:number,alignment?:(z:number)=>number, spur=false,electrified=true) {
  const distant=x < 0 || spur;
  const pos=alignment??((v:number)=>centre(x,v));
  const step=3;
  for(let a=from; a<to-.0001; a+=step){
    const b=Math.min(a+step,to);
    const ax=pos(a), bx=pos(b);
    railPanel(m,ax,bx,a,b,`${x}/${a}`,electrified);
  }
  // Global sleeper spacing avoids a pair of ties or a missing sleeper at a join.
  for(let i=Math.ceil(from/.63);i<to/.63;i++){
    const z=i*.63, dx=pos(z);
    if(isLoop&&z>stops[11].z+73&&z<=jatiFork){
      if(!alignment&&x===trainX)jatiBearers(m,z);
      continue;
    }
    const angle=Math.atan(pos(z+.5)-pos(z-.5));
    bearer(m,dx,z,angle,distant,z<220&&z>-105);
  }
  if(electrified)for(let z=from;z<to;z+=4.5) {
    const dx=pos(z);
    m.beam(wire,[dx,6.13,z],[dx,6.67,z+.28],.022,.022,0);
  }
}

// Boundaries depend on the world chainage, never on whether a 108 m
// chunk merely touches a platform. Widen *before* each turnout or ramp.
export function limitsAt(z:number,branch=isNambo) {
  if(isRegional){
    const {left,right}=loopSection(z);
    return [left,right];
  }
  let left=trainX-2.34, right=secondX+2.34;
  if(branch&&z>branchStart)right-=4.25*ease(z,branchStart+35,branchStart+148);
  const widen=(l:number,r:number,d:number,a:number,b:number,t:number)=>{
    const f=ease(d,a-t,a)*(1-ease(d,b,b+t));
    left=Math.min(left,trainX-2.34+(l-trainX+2.34)*f);
    right=Math.max(right,right+(r-right)*f);
  };
  for(const s of stops){
    const d=z-s.z;
    if(s===stops[7]||d< -482||d>642)continue;
    if(s===stops[0])widen(-2.24,82,d,-196,245,95);
    else if(s===stops[12])widen(-10.55,21.24,d,-285,187,58);
    else if(s===stops[18])widen(-2.21,25.64,d,-310,217,82);
    else if(s===stops[19])widen(1.9,29.81,d,-343,231,80);
    else if(s.name==='Bogor')widen(-1.62,56.22,d,-406,102,60);
    else if(s.name==='Nambo')widen(-1.62,38.12,d,-414,104,72);
    else if(s.name==='Bojong Gede'||s.name==='Cilebut')widen(-1.62,21.54,d,-178,78,84);
    else widen(-1.62,16.97,d,-168,65,32);
  }
  widen(-8.2,23.55,z,-244,116,135);
  // South of Manggarai only the airport lead joins the Bogor pair.
  // The express tracks diverge north of the station (negative chainage).
  if(z>609&&z<1170)left=Math.min(left,trainX-2.34-airportSpacing(z)*ease(z,609,650));
  widen(-6.52,21.87,z-gambir.z,-290,195,56);
  return [left,Math.max(right,(branch===isNambo?parallelX(z):branch?trainX:secondX)+2.34)];
}

// Model only the switch furniture at surveyed toes. The branching rails
// themselves remain continuous through the existing junction geometry.
export function pointMachines(m:Model,from:number,to:number,offset=0){
  for(const site of switchSites()){
    if(site<from||site>=to||byCrossing(site,5))continue;
    const z=site+offset;
    m.box(web,[trainX-1.15,-.697,z],[.61,.266,1.19],2);
    m.box(trim,[trainX-1.15,-.551,z],[.58,.052,1.13],2);
    for(const d of [-.3,.3])m.box(web,[trainX-.49,-.764,z+d],[1.82,.066,.059],2);
    for(const s of [-1,1])strip(m,web,trainX+s*.463,trainX+s*.264,z,z+4.5,-.69,.051,.15);
  }
}

export function viaduct(m:Model,from:number,to:number,inside:boolean,ground=false,world=from,branch=isNambo){
  if(branch===isNambo)pointMachines(m,world,world+to-from,from-world);
  for(let a=from;a<to;a+=3){
    const b=Math.min(a+3,to),z=world+a-from;
    const [x0,x2]=limitsAt(z,branch),[x1,x3]=limitsAt(z+b-a,branch);
    // Lineside walkways bridge the gap between the parapet and the rails.
    const wide=Math.max(x2-x0,x3-x1);
    const site=isLoop?cikarangReach(z+1.5):null;
    const span=westBridge(z+1.5),fields=openCountry(z+1.5);
    const river=span||site&&Math.abs(z+1.5-site.river)<29;
    if(!ground&&wide<32)m.box(slab,[(x0+x1+x2+x3)/4,river?-1.43:-2.25,(a+b)/2],[wide+.36,river?.71:2.35,b-a+.002],2);
    else if(river&&wide<32)m.box(slab,[(x0+x1+x2+x3)/4,-1.43,(a+b)/2],[wide+.36,.71,b-a+.002],2);
    else {
      // At-grade formations and wide terminal aprons use continuous ballast
      // below the individual track beds so no grey concrete cuts through gravel.
      m.box(ballast,[(x0+x1+x2+x3)/4,-1.61,(a+b)/2],[wide+.24,1.02,b-a+.01],2);
    }
    if(inside||byCrossing(z+1.5,5.3))continue;
    for(const [ax,bx] of [[x0,x1],[x2,x3]]){
      // Leave the inside of the Y free of fences on both approaches.
      if(occupiedByOther(currentLine(),z+1.5,(ax+bx)/2,.75,2.2,-1.6,ground?1.3:.95))continue;
      // Leave parapet open where the Manggarai express & airport leads merge into Bogor viaduct.
      if(!isRegional&&ax===x0&&z>=588&&z<650)continue;
      if(!isRegional&&ax===x2&&z>=-1170&&z<=-740)continue;
      if(isLoop&&depotSites.some(site=>Math.abs(site.z-z)<384&&(site.side<0?ax===x0:ax===x2)))continue;
      if(inFork(z)&&(branch?ax===x0:ax===x2))continue;
      if(isLoop&&ax===x2&&[16,17].some(i=>z<stops[i].z-165&&z>stops[i].z-570))continue;
      if(isRegional&&!isLoop&&z<stops[0].z+371)continue;
      if(!isRegional&&z>stops[0].z+55&&z<stops[0].z+580&&ax===x2)continue;
      // Keep the street fence out of the enclosed platform and the Karet walkway.
      if(isLoop){
        const d=z+1.5-dukuhOrigin;
        if(d>226&&d<737||d>73&&d<125||ax===x2&&d>=737&&d<995||d>=774&&d<995)continue;
      }
      m.mark('Pagar',`fence/${ax===x0?'L':'R'}/${a}`);
      if(span||fields||site&&(site.u>=960&&site.u<3480||river)){
        const bridge=river||site&&Math.abs(z+1.5-site.weir)<5.5;
        strip(m,slab,ax,bx,a,b,-1.32,.29,.72);
        for(const y of [-.58,-.27,.06])strip(m,trim,ax,bx,a,b,y,.049,.054);
        m.box(trim,[ax,-.48,a],[.105,1.22,.107],2);
        m.mark();
        if(bridge)m.box(slab,[ax,-1.29,a+1.5],[.5,1.58,3.09],2);
        continue;
      }
      strip(m,slab,ax,bx,a,b,ground?-.45:-.44,.24,ground?2.93:1.46);
      strip(m,trim,ax,bx,a,b,ground?1.055:.305,.292,.079);
      // Cover angled panel joints with an expansion pier and cope.
      m.box(trim,[ax,ground?1.057:.307,a],[.324,.086,.164],2);
      if(ground){
        m.box(slab,[ax,-.374,a],[.33,2.91,.192],2);
      }else{
        m.box(slab,[ax,-.441,a],[.258,1.463,.144],2);
        strip(m,trim,ax,bx,a,b,.71,.063,.054);
        m.box(trim,[ax,.49,a],[.07,.49,.078]);
      }
      m.mark();
    }
  }
}
