import * as T from 'three';
import {jpl14} from './crossings';
import {azimuth,linePoint,mapToScene,worksPoint} from './geometry';
import {works} from './dispatch';
import {sheds,sidings,homes} from './manggarai-yard.json';
import {workshopRail} from './railBranches';
import {polyline} from './curveData';
import {packPaint} from './batches';
import {worldMode} from './graphics';
import {Model,paint,random} from './model';
import {occupied} from './clearance';
import {foliage} from './details';
import {airUnit,rooftop} from './urban';
import {approach} from './railPosition';
import {terrainHeight} from './spatial';

const cement=paint(0x99958b),metal=paint(0x505859),roof=paint(0x42736c),rust=paint(0xa65333);
const silver=paint(0xb7b8b4,.44,.53),ivory=paint(0xe3dfd3);
const glass=paint(0x31434a,.27),trunk=paint(0x584535),asphalt=paint(0x66615a);
const verge=paint(0x667343),drain=paint(0x434441);
const walls=[0xc5b9a4,0xe4d5b6,0xb7ad9d,0xabb7aa,0xe1c698,0xbaa090,0xdedacf].map(c=>paint(c));
const tiles=[0x95513a,0xac6748,0x804b38,0xa46042,0x8c7664,0x827975,0x536d66].map(c=>paint(c));

// This strip is shared by the lower Matraman curve and both viaducts.
// Build it once in world space, independently of the currently driven route.
export const bukitStart=320,bukitEnd=715;
export function bukitDuri(lit=glass,signs:T.Texture[]=[]){
  const m=new Model(),rand=random(8714),lead=new T.Vector3();
  const pick=<A>(list:A[])=>list[Math.floor(rand()*list.length)];
  const ground=(x:number,z:number)=>terrainHeight(x,z)??-16.65;
  const street=(z:number)=>approach(z,1,true,lead).x-10;
  function frame(x:number,z:number,yaw:number){
    m.frame=new T.Matrix4().makeRotationY(yaw).setPosition(x,ground(x,z),z);
  }
  const plots:{x:number,z:number,u:number,v:number,w:number,d:number}[]=[];
  function nearWall(x:number,z:number,r:number){
    return plots.some(p=>Math.abs((x-p.x)*p.u-(z-p.z)*p.v)<p.w+r&&
      Math.abs((z-p.z)*p.u+(x-p.x)*p.v)<p.d+r);
  }
  function tree(x:number,z:number,h:number){
    if(nearWall(x,z,1.8)||occupied(x,z,2.55,2.55))return;
    frame(x,z,0);
    m.box(trunk,[0,h*.5-1,0],[.3,h+2,.29],2);
    const size=3.7+rand()*2.85;
    for(let j=0;j<8;j++){
      const a=j*2.4;
      m.plane(pick(foliage),[Math.cos(a)*.97,h+rand()*1.7-1,Math.sin(a)*.97],
        [size,size*.93],[rand()*.74,a,0]);
    }
  }
  function house(x:number,z:number,w:number,d:number,yaw:number,front=false){
    if(occupied(x,z,w/2+.55,d/2+.55,Math.cos(yaw),-Math.sin(yaw)))return;
    plots.push({x,z,u:Math.cos(yaw),v:Math.sin(yaw),w:w/2,d:d/2});
    frame(x,z,yaw);
    const floors=front?2+Math.floor(rand()*2):1+Math.floor(rand()*2.25);
    const h=floors*3.08+.48,wall=pick(walls),tile=pick(tiles);
    m.box(wall,[0,(h-2)*.5,0],[w,h+2,d],3);
    const ridge=Math.min(1.85,d*.17);
    const flat=rand()<.18;
    if(flat){
      m.box(cement,[0,h+.12,0],[w+.32,.25,d+.36],3);
      if(x>-48)rooftop(m,w*.18,h+.26,0,1);
      else m.cylinder(rust,[w*.18,h+.86,0],1.15,1.28);
    }else{
      const slope=Math.atan2(ridge,d*.5);
      m.box(wall,[0,h+ridge*.26,0],[w-.1,ridge*.53,d*.5],2);
      for(const sign of [-1,1])m.box(tile,[0,h+ridge*.5,sign*d*.25],
        [w+.46,.17,Math.hypot(d*.5,ridge)+.43],3,[sign*slope,0,0]);
      if(x>-75)m.box(tile,[0,h+ridge,0],[w+.5,.22,.23],2);
    }
    if(x<-130)return;
    const close=x>-49;
    const bays=Math.min(2,w*.27);
    const pane=()=>rand()<.29?lit:glass;
    for(let level=0;level<floors;level++){
      const y=level*3.08+1.93;
      for(const s of [-1,1]){
        m.box(pane(),[s*w*.237,y,d*.5+.018],[bays,1.22,.075],2);
        m.box(pane(),[s*(w*.5+.02),y,0],[.068,1.17,d*.48],2);
        if(close){
          m.box(ivory,[s*w*.237,y,d*.5+.07],[.068,1.26,.055],2);
          m.box(ivory,[s*(w*.5+.11),y+.69,0],[.32,.11,d*.56],2);
          m.box(metal,[s*(w*.5+.061),y,0],[.08,1.19,.06],2);
        }
      }
      if(x>-48)m.box(ivory,[0,y+.79,d*.5+.16],[w*.87,.09,.38],2);
    }
    if(close&&floors>1){
      if(rand()<.41)airUnit(m,w*.5,h-2.13,d*.28,1);
      if(rand()<.58){
        m.box(ivory,[0,3.25,d*.5+.37],[w*.91,.16,.87],3);
        for(const s of [-1,0,1])m.box(metal,[s*w*.43,3.75,d*.5+.74],[.06,.94,.06],2);
        for(const y of [3.63,4.19])m.box(metal,[0,y,d*.5+.74],[w*.87,.066,.07],2);
      }
    }
    if(front||close||rand()<.26){
      if(close&&w>5&&signs.length&&rand()<.23){
        m.box(metal,[0,3.27,d*.5+1.02],[4.43,1.09,.15],2);
        m.sign(pick(signs),[0,3.27,d*.5+1.11],[4.36,1.04],0);
      }
      m.box(metal,[0,1.34,d*.5+.025],[w*.36,2.7,.1],2);
      m.box(rand()<.5?roof:rust,[0,2.92,d*.5+.49],[w*.91,.13,1.19],3,[.23,0,0]);
    }
  }
  // Distant blocks use mapped footprints. Height, details and roof pitch are inferred.
  for(const [east,south,width,depth,angle] of homes){
    const {x,y:z}=mapToScene(new T.Vector2(east*.1,south*.1));
    const r=Math.hypot(width,depth)*.05;
    if(x+r>street(z)-5||(z+r>bukitEnd-4&&x+r>-10)||z-r<482)continue;
    const yaw=-azimuth-angle*Math.PI/180;
    house(x,z,width*.1,depth*.1,Math.sin(yaw)<0?yaw+Math.PI:yaw);
  }
  // Rise independently of the embankment, meeting the opening in the
  // northern kerb of JPL 14 just west of the airport approach.
  const crossing=linePoint(false,jpl14),end=crossing.z-3.63;
  const roadY=(z:number)=>Math.max(ground(street(z),z)+.23,
    T.MathUtils.lerp(-16.42,crossing.y-.61,T.MathUtils.smoothstep(z,625,end)));
  for(let i=0,a=bukitStart+10;a<end;a+=10,i++){
    const b=Math.min(a+10,end),z=(a+b)/2,x=street(z);
    const dx=street(b)-street(a),yaw=Math.atan2(dx,b-a);
    const dy=roadY(b)-roadY(a),span=Math.hypot(dx,b-a),len=Math.hypot(span,dy);
    const height=(roadY(a)+roadY(b))*.5;
    const fill=height-ground(x,z)+1.4;
    frame(x,z,yaw);
    m.box(cement,[0,fill*.5-1.88,0],[7.44,fill,span+.17],2);
    m.frame!.setPosition(x,height,z).multiply(new T.Matrix4().makeRotationX(-Math.atan2(dy,span)));
    m.box(asphalt,[0,-.36,0],[6.35,.72,len+.07],2);
    for(const s of [-1,1]){
      m.box(cement,[s*3.46,-.29,0],[.83,.86,len+.11],2);
      if(z>670){
        m.box(metal,[s*3.51,.79,0],[.1,.24,len+.09],2);
        for(const t of [-.33,0,.33])m.box(metal,[s*3.51,.46,len*t],[.11,.72,.1],2);
      }
    }
    m.box(drain,[3,-.06,0],[.39,.14,len+.09],2);
    if(z<670)m.box(verge,[5.61,-.45,0],[3.4,1.03,len+.48],2);
    if(z>640&&z<end-6)m.box(ivory,[0,.014,0],[.095,.022,3.1],2);
    if(i%3===0&&z<end-6){
      m.box(metal,[3.4,2.95,0],[.15,7.4,.15],2);
      m.box(metal,[2.62,6.36,0],[1.76,.1,.12],2);
      m.box(ivory,[1.89,6.23,0],[.7,.16,.29],2);
    }
    if(z<670)for(let k=-4;k<=4;k+=2){
      const h=1.2+rand()*1.35;
      m.plane(pick(foliage),[5.2+rand(),h*.43,k],[3.48,h],[.13,1.15+rand(),0]);
    }
    if(z>700)continue;
    if(i%5!==2)tree(x+5.25,z+2,4.5+rand()*3.1);
    if(z<480){
      for(let row=0;row<3;row++){
        const cx=x-10-row*12;
        if((i+row*2)%7===0)tree(cx,z,6+rand()*3);
        else house(cx,z,8.42,8.6,yaw+Math.PI/2,true);
      }
    }else if(i%3!==1)tree(x-4.6,z,5+rand()*3);
  }
  for(let z=706;z<795;z+=7)tree(-8+rand()*2,z,5+rand()*3);
  // Small green wedge where the lower line diverges to Matraman.
  for(let z=610;z<670;z+=4){
    const x=34+(z-610)*.79;
    if(occupied(x,z,1.6,2))continue;
    frame(x,z,.67);
    m.box(verge,[0,-.14,0],[3.15,.56,5.2],2);
    for(let j=0;j<5;j++)m.plane(pick(foliage),[rand()*2-1,.76,rand()*4-2],
      [3.25,2+rand()],[rand()*.51,rand()*Math.PI,0]);
    if(z%12===6)tree(x,z,4.1+rand()*2.3);
  }
  for(let i=0;i<142;i++){
    const x=-13-rand()*125,z=489+rand()*212;
    if(x<street(z)-6&&x>-60-1.31*(z-490))tree(x,z,5+rand()*4);
  }
  const district=m.finish();
  district.name='Permukiman Bukit Duri';
  packPaint(district);
  const precinct=new T.Group();
  precinct.name='Bukit Duri';
  precinct.add(district,workshop());
  return precinct;
}

// Coordinates in local east/south metres from the OpenFreeMap workshop survey.
// Widths follow the mapped footprints. Roof sections and heights are estimates.
function workshop(){
  const m=new Model();
  const ox=3800,oy=8500;
  if(!worldMode){
    m.box(cement,[-58,-1.19,65],[246,2.32,524],2);
    m.box(cement,[139,-1.19,163],[149,2.32,330],2);
  }
  for(const [i,[left,top,width,length]] of sheds.entries()){
    // Leave expansion joints between adjacent bays, even where the outlines
    // of the slightly skewed sheds share their long walls.
    let lo=left,hi=left+width;
    for(const [other,y,w,l] of sheds){
      if(y+l<=top||top+length<=y||other===left)continue;
      if(other<left&&other+w>lo)lo=(left+other+w)/2;
      if(other>left&&other<hi)hi=(left+width+other)/2;
    }
    const n=Math.max(1,Math.round((hi-lo)/14)),bay=(hi-lo-.7)/n;
    const x=(lo+hi)/2-ox,z=top+length*.5-oy;
    const h=6.6+i%3*.44;
    m.box(cement,[x,-.65,z],[bay*n,1.32,length],2);
    for(let j=0;j<n;j++){
      const cx=x+(j-(n-1)/2)*bay;
      for(const s of [-1,1]){
        m.box(i%3===1?roof:i%3===2?rust:silver,[cx+s*bay*.25,h+.052*bay,z],
          [bay*.514,.23,length+.64],3,[0,0,-s*.205]);
        const end=z+s*(length/2-.16);
        m.box(ivory,[cx,h-.8,end],[bay,1.67,.34],2);
        m.box(glass,[cx,h-1.05,end+s*.19],[bay-.75,.75,.06],2);
        m.box(metal,[cx-bay*.5+.18,(h-1.6)/2,end],[.34,h-1.6,.4],2);
      }
      m.box(ivory,[cx,h+.11*bay,z],[1.49,.34,length-2],2);
    }
    for(const s of [-1,1]){
      const side=x+s*(bay*n/2-.1);
      m.box(ivory,[side,h*.5,z],[.2,h,length],2);
      m.box(glass,[side+s*.12,h*.7,z],[.05,1.45,length-1],2);
      for(let dz=1;dz<length;dz+=11)m.box(metal,[side+s*.17,h*.5,z-length*.5+dz],[.19,h,.28],2);
    }
  }
  // Approach the western receiving road from the lower station alignment.
  const p=mapToScene(new T.Vector2(ox,oy));
  const frame=new T.Matrix4().makeRotationY(-azimuth).setPosition(p.x,-16.53,p.y),inverse=frame.clone().invert();
  for(let z=works.b;z>works.a;z-=2){
    const a=worksPoint(z).applyMatrix4(inverse),b=worksPoint(z-2).applyMatrix4(inverse);
    if(a.z>=sidings[25][0][1]-oy)break;
    const dir=b.clone().sub(a).normalize(),cross=new T.Vector3(dir.z,0,-dir.x);
    a.y-=.615;b.y-=.615;
    for(const side of [-.54,.54])m.beam(silver,a.clone().addScaledVector(cross,side).toArray(),b.clone().addScaledVector(cross,side).toArray(),.095,.095);
    a.y-=.12;b.y-=.12;m.beam(metal,a.toArray(),b.toArray(),2.2,.14);
  }
  for(const [index,source] of sidings.entries()){
    const curve=workshopRail(index,source.map(([x,z])=>new T.Vector3(x-ox,.7695,z-oy).applyMatrix4(frame)));
    const path=polyline(curve,.025).map(v=>{v.applyMatrix4(inverse);return [v.x+ox,v.z+oy]});
    for(let j=1;j<path.length;j++){
    const [a,b]=path[j-1],[c,d]=path[j],length=Math.hypot(c-a,d-b);
    if(length<.001)continue;
    const angle=Math.atan2(c-a,d-b),x=(a+c)/2-ox,z=(b+d)/2-oy;
    m.box(metal,[x,.087,z],[2.2,.07,length+.08],2,[0,angle,0]);
    for(const sign of [-1,1])m.box(silver,[x+sign*.54*Math.cos(angle),.155,z-sign*.54*Math.sin(angle)],
      [.095,.09,length+.08],2,[0,angle,0]);
  }
  }
  const group=m.finish();
  group.name='Balai Yasa Manggarai';
  group.position.set(p.x,-16.53,p.y);
  group.rotation.y=-azimuth;
  packPaint(group);
  return group;
}
