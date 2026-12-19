import * as T from 'three';
import {jpl14} from './crossings';
import {azimuth,linePoint,mapToScene,sceneToMap} from './geometry';
import {curveTrack} from './track';
import {sheds,sidings,homes} from './manggarai-yard.json';
import {workshopRail} from './railBranches';
import {measuredPath,yardPaths,type YardPath} from './yardRoutes';
import {packPaint} from './batches';
import {worldMode} from './graphics';
import {canvasTexture,Model,paint,random} from './model';
import {occupied} from './clearance';
import {foliage} from './details';
import {airUnit,rooftop} from './urban';
import {approach} from './railPosition';
import {terrainHeight} from './spatial';

const cement=paint(0x99958b),metal=paint(0x505859),roof=paint(0x42736c),rust=paint(0xa65333);
const silver=paint(0xb7b8b4,.44,.53),ivory=paint(0xe3dfd3);
const glass=paint(0x31434a,.27),trunk=paint(0x584535),asphalt=paint(0x66615a);
const verge=paint(0x667343),drain=paint(0x434441);
const kaiBlue=paint(0x194775),kaiOrange=paint(0xe07524),krlRed=paint(0xb72930),krlYellow=paint(0xebc034);
const darkBogie=paint(0x2b2f33),coachWhite=paint(0xeae8e0),coachSteel=paint(0xc4cacd,.38,.52);
const walls=[0xc5b9a4,0xe4d5b6,0xb7ad9d,0xabb7aa,0xe1c698,0xbaa090,0xdedacf].map(c=>paint(c));
const tiles=[0x95513a,0xac6748,0x804b38,0xa46042,0x8c7664,0x827975,0x536d66].map(c=>paint(c));

function inWorkshopArea(wx:number,wz:number,pad=6){
  const mp=sceneToMap(new T.Vector2(wx,wz));
  const e=mp.x,s=mp.y;
  for(const [left,top,w,l] of sheds){
    if(e>=left-pad&&e<=left+w+pad&&s>=top-pad&&s<=top+l+pad)return true;
  }
  if(e>=3650-pad&&e<=3930+pad&&s>=8182-pad&&s<=8808+pad&&e<=3724+0.78*(s-8182)+pad)return true;
  return false;
}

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
    if(inWorkshopArea(x,z,4)||nearWall(x,z,1.8)||occupied(x,z,2.55,2.55))return;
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
    if(inWorkshopArea(x,z,Math.max(w,d)*.5+3)||occupied(x,z,w/2+.55,d/2+.55,Math.cos(yaw),-Math.sin(yaw)))return;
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
    m.box(cement,[-58,-1.38,65],[246,2.32,524],2);
    m.box(cement,[139,-1.38,163],[149,2.32,330],2);
  }
  const byBanner=canvasTexture(1024,160,c=>{
    c.fillStyle='#123256';c.fillRect(0,0,1024,160);
    c.fillStyle='#e57724';c.fillRect(0,142,1024,18);
    c.fillStyle='#ffffff';c.textAlign='center';
    c.font='bold 74px Arial';c.fillText('BALAI YASA MANGGARAI',512,86,960);
    c.fillStyle='#ffe2a8';c.font='bold 34px Arial';c.fillText('PT KERETA API INDONESIA (PERSERO)',512,130,920);
  });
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
    m.box(cement,[x,-.87,z],[bay*n,1.32,length],2);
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
    // Mount prominent BALAI YASA MANGGARAI fascia signs on major northern gables.
    if(bay*n>=24&&top<8520){
      const northEnd=z-length/2-.24;
      const sw=Math.min(18,bay*n-4);
      m.box(kaiBlue,[x,h-.75,northEnd],[sw+.5,2.2,.24],2);
      m.sign(byBanner,[x,h-.75,northEnd-.15],[sw,2.04],Math.PI,true);
    }
  }
  const p=mapToScene(new T.Vector2(ox,oy));
  const frame=new T.Matrix4().makeRotationY(-azimuth).setPosition(p.x,-16.53,p.y),inverse=frame.clone().invert();
  const {approach,road}=yardPaths().south;
  const lanes=new Map<number,YardPath>();
  function lay(path:YardPath){
    curveTrack(m,path.curve.id,0,path.length,(s,out)=>path.at(s,out).applyMatrix4(inverse));
  }
  function layTrack(pts:number[][],index:number,label?:string){
    const path=index===25?road:measuredPath(workshopRail(index,
      pts.map(([x,z])=>new T.Vector3(x-ox,.7695,z-oy).applyMatrix4(frame)),label));
    lanes.set(index,path);
    lay(path);
  }
  lay(approach);
  sidings.forEach((points,i)=>layTrack(points,i));
  // Curved throat ladder tracks connecting ALL 33 Balai Yasa sidings seamlessly to the receiving lead.
  layTrack([
    [3692,8190],[3695,8194],[3722,8230],[3733,8245],[3755,8274],
    [3774,8299],[3790,8320],[3805,8340],[3825,8367],[3843,8391],
    [3861,8415],[3873,8431],[3896,8462],[3915,8487]
  ],40,'Balai Yasa · Ladder Timur');
  layTrack([
    [3695,8260],[3693,8305],[3687,8383],[3685,8408],[3681,8432]
  ],41,'Balai Yasa · Ladder Barat');
  // Iconic Balai Yasa Manggarai traverser pit (Meja Geser) at south=8576 uniting the overhaul bays.
  const pitZ=8576-oy,pitX=(3740+3924)/2-ox,pitW=184;
  m.box(drain,[pitX,-.12,pitZ],[pitW,.38,14.6],2);
  for(const dz of [-4.6,0,4.6])m.box(silver,[pitX,.11,pitZ+dz],[pitW,.09,.12],2);
  // Traverser transfer bridge deck (yellow-steel) carrying a passenger coach across bays.
  const bridgeX=3818-ox;
  m.box(krlYellow,[bridgeX,.24,pitZ],[11.5,.28,13.6],2);
  m.box(metal,[bridgeX,.36,pitZ],[3.2,.16,13.4],2);
  curveTrack(m,'traverser',-6.7,6.7,(s,out)=>out.set(bridgeX,1.34,pitZ+s));
  // Helper to park detailed overhaul rolling stock (KAJJ, KRL, Shunting Loco) cleanly along a siding.
  const parkCoach=(e:number,s:number,ang:number,style:'kajj'|'ss'|'krl'|'loco')=>{
    const x=e-ox,z=s-oy;
    const len=style==='loco'?14.6:19.6,w=2.92,bodyH=style==='loco'?2.55:2.72;
    const bodyMat=style==='ss'?coachSteel:style==='krl'?coachWhite:coachWhite;
    m.frame=new T.Matrix4().makeRotationY(ang).setPosition(x,.18,z);
    // Underframe & twin bogies.
    m.box(darkBogie,[0,.58,0],[2.56,.46,len-.6],2);
    for(const bz of [-len*.34,len*.34])m.box(metal,[0,.38,bz],[2.2,.52,2.8],2);
    // Main carbody shell & roof with AC pods.
    m.box(bodyMat,[0,.82+bodyH*.5,0],[w,bodyH,len],3);
    m.box(silver,[0,.82+bodyH+.14,0],[w-.16,.28,len-.25],3);
    if(style!=='loco'){
      for(const az of [-len*.25,len*.25])m.box(ivory,[0,.82+bodyH+.38,az],[1.65,.34,2.8],2);
    }
    // Livery stripes & dark window ribbon.
    if(style==='krl'){
      m.box(krlRed,[0,1.26,0],[w+.04,.58,len+.02],2);
      m.box(krlYellow,[0,1.62,0],[w+.05,.18,len+.02],2);
      m.box(krlRed,[0,2.85,0],[w+.04,.22,len+.02],2);
      for(const end of [-1,1])m.box(krlRed,[0,1.95,end*(len*.5+.02)],[w-.08,2.1,.06],2);
      for(const end of [-1,1])m.box(krlYellow,[0,1.22,end*(len*.5+.04)],[w-.14,.55,.06],2);
    }else if(style==='loco'){
      m.box(kaiBlue,[0,1.18,0],[w+.05,.52,len+.02],2);
      m.box(kaiOrange,[0,1.56,0],[w+.06,.34,len+.02],2);
      m.box(kaiBlue,[0,2.45,0],[w+.04,.22,len*.55],2);
      m.box(ivory,[0,2.25,len*.28],[w-.18,2.1,4.2],3);
      m.box(glass,[0,2.75,len*.48],[2.1,.68,.12],2);
    }else{
      m.box(kaiBlue,[0,1.15,0],[w+.04,.42,len+.02],2);
      m.box(kaiOrange,[0,1.46,0],[w+.05,.24,len+.02],2);
    }
    if(style!=='loco'){
      m.box(glass,[0,2.28,0],[w+.03,.92,len-1.6],2);
    }
    m.frame=undefined;
  };
  function sampleSiding(idx:number,targetS:number){
    const path=lanes.get(idx)!;
    const local=(s:number)=>path.at(s).applyMatrix4(inverse);
    let lo=0,hi=path.length;
    const increasing=local(hi).z>local(0).z;
    for(let i=0;i<18;i++){
      const mid=(lo+hi)/2;
      if((local(mid).z<targetS-oy)===increasing)lo=mid;else hi=mid;
    }
    const pos=local(lo),dir=local(lo+7).sub(local(lo-7));
    return {e:pos.x+ox,s:pos.z+oy,ang:Math.atan2(dir.x,dir.z)};
  }
  // Park overhaul sets on open yard tracks (leaving siding 25 completely clear for player works lead).
  const parkedSets:[number,number[],'kajj'|'ss'|'krl'|'loco'][]=[
    [26,[8248],'loco'],
    [0,[8292,8313,8334],'kajj'],
    [28,[8274,8295],'ss'],
    [1,[8306,8327],'kajj'],
    [29,[8298,8319],'ss'],
    [27,[8304,8325],'kajj'],
    [19,[8472,8493,8514],'krl'],
    [20,[8458,8479,8500],'krl'],
    [21,[8445,8466],'krl'],
  ];
  for(const [idx,sList,style] of parkedSets){
    for(const targetS of sList){
      const pt=sampleSiding(idx,targetS);
      parkCoach(pt.e,pt.s,pt.ang,style);
    }
  }
  // Red-white buffer stops at south dead-ends & yard floodlight towers.
  for(const idx of [0,19,20,21,25,26]){
    const path=lanes.get(idx)!;
    const z=(s:number)=>path.at(s).applyMatrix4(inverse);
    const forward=z(path.length).z>z(0).z;
    const end=z(forward?path.length:0),before=z(forward?path.length-1:1);
    m.frame=new T.Matrix4().lookAt(end,before,new T.Vector3(0,1,0)).setPosition(end);
    m.box(metal,[0,-.15,0],[2.3,.95,.42],2);
    m.box(krlRed,[0,.15,-.22],[2.1,.34,.12],2);
    m.box(coachWhite,[0,.15,-.24],[.7,.34,.13],2);
    m.frame=undefined;
  }
  for(const [fe,fs] of [[3708,8238],[3768,8296],[3835,8392],[3712,8612],[3938,8568]]){
    m.box(metal,[fe-ox,7.5,fs-oy],[.32,15,.32],2);
    m.box(silver,[fe-ox,15.1,fs-oy],[2.4,.42,.55],2);
    m.box(coachWhite,[fe-ox,14.9,fs-oy],[2.1,.22,.62],0);
  }
  const group=m.finish();
  group.name='Balai Yasa Manggarai';
  group.position.set(p.x,-16.53,p.y);
  group.rotation.y=-azimuth;
  packPaint(group);
  return group;
}
