import {roadSpace,wooded,trees} from './roads';
import {groundBlocked,occupiedByOther,reserved} from './clearance';
import {worldMode} from './graphics';
import {Model,paint} from './model';
import {foliage} from './details';
import {byCrossing} from './crossings';
import {limitsAt} from './track';
import {loopStart,openCountry,stops,west,westBridge} from './line';

export const westGround=paint(0x7a734c);
const soil=paint(0x6c624a),water=paint(0x58797a,.19,.19),ditch=paint(0x647951,.3);
const rice=[0x92a745,0x7b9748,0xada34e,0x698e44,0xb4ab61,0x87984f].map(c=>paint(c));
const bark=paint(0x544135),plaster=paint(0xe4d8b5),tile=paint(0x9d5037),concrete=paint(0xa9a69b);
const steel=paint(0x536069),glass=paint(0x344b5b,.25,.3),trim=paint(0xece6d6),road=paint(0x595858);
const siding=[0x638292,0x9f5939,0x8b918c,0x3d6d7f].map(c=>paint(c));
type Street=(m:Model,z:number,rand:()=>number,station:boolean,ground:boolean,margin:number)=>void;

function tree(m:Model,x:number,z:number,r:()=>number,scale:number){
  if(reserved(west!,z,x,2.6*scale,3.5*scale))return;
  const h=(4.2+r()*2.9)*scale;
  m.box(bark,[x,h*.46-2,z],[.34*scale,h,.33*scale],0);
  for(let i=0;i<6;i++){
    const a=i*2.4;
    m.plane(foliage[i%foliage.length],[x+Math.cos(a)*scale,h-2+r()*scale,z+Math.sin(a)*scale],
      [4.68*scale,4.87*scale],[.29*i,a,0]);
  }
}
function dwelling(m:Model,x:number,z:number,s:number){
  if(reserved(west!,z,x,3.9,4.5))return;
  m.box(plaster,[x,-.1,z],[6.57,3.7,7.68],2);
  for(const j of [-1,1]){
    m.box(tile,[x+j*1.82,2.27,z],[3.92,.19,8.61],2,[0,0,-j*.32]);
    m.box(glass,[x-s*3.3,.43,z+j*1.96],[.08,1.29,1.86],2);
    m.box(steel,[x-s*3.32,.29,z+j*1.96],[.12,1.45,.11],2);
  }
  m.box(steel,[x-s*3.3,-.13,z],[.1,2.6,1.3],2);
}
function field(m:Model,z:number,x:number,s:number,r:()=>number){
  const block=Math.floor(z/54),shift=s>0?1:0;
  m.box(ditch,[x+s*2.15,-1.69,z],[3.94,.22,9.8],0);
  for(let i=0;i<4;i++){
    const p=x+s*(16.2+i*24),crop=rice[(block+shift+3*i)%rice.length];
    m.box(crop,[p,-1.8,z],[24.38,.65,10.55+i*.64],0);
    m.box(westGround,[p-s*11.87,-1.47,z],[.61,.24,11+i*.55],0);
    if(z%54===0)m.box(soil,[p,-1.45,z],[24.23,.19,.69],0);
    if(i===0)for(let k=0;k<9;k++)m.box(rice[(block+shift+1)%rice.length],[p,-1.43,z-4+k],[23.17,.083,.19],0);
  }
  if(r()<.14)tree(m,x+s*(7+r()*17),z,r,.8);
  if(r()<.57)tree(m,x+s*(55+r()*34),z,r,1.95);
  if(z%90===0&&r()<.49)dwelling(m,x+s*42,z,s);
}
function sheds(m:Model,z:number,x:number,s:number){
  m.box(road,[x+s*7,-1.51,z],[15.2,.34,9.5],0);
  if(z%36||reserved(west!,z,x+s*20,15.5,17))return;
  const material=siding[(Math.floor(z/36)+(s+1))%4];
  m.box(concrete,[x+s*23,2.42,z],[22,8.19,32.84],2);
  m.box(material,[x+s*11.91,5.55,z],[.37,1.33,33],2);
  for(const j of [-1,1]){
    m.box(steel,[x+s*23+j*5.68,7.23,z],[11.64,.27,33.6],2,[0,0,-.13*j]);
    for(let k=-2;k<=2;k++)m.box(glass,[x+s*11.95,4.13,z+k*5.94+j*1.35],[.22,.88,2.58],0);
  }
  for(let i=-2;i<=2;i++){
    const p=z+i*5.94;
    m.box(steel,[x+s*11.93,1.03,p],[.24,4.57,4.44],2);
    m.box(trim,[x+s*11.04,3.54,p],[2.43,.135,4.72],2);
    if(i%2)m.box(material,[x+s*7.68,-.13,p],[6.08,2.52,2.48],2);
  }
}
function deck(m:Model,z:number,left:number,right:number,a:number,b:number){
  const length=b-a,deep=length>70;
  const y=deep?-6.4:-4.82;
  // Banjir Kanal Barat already draws the real canal water under Rangkasbitung's first bridge.
  if(!(west==='rangkas'&&a<1600))m.box(water,[(left+right)/2,y,z],[183,.35,12.3],0);
  for(const x of [left,right]){
    m.box(steel,[x,-1.72,z],[.51,1.06,9.35],2);
    if(z%27===0)m.box(concrete,[x,-4.35,z],[1.38,6.75,1.9],2);
    if(deep){
      m.box(steel,[x,7.66,z],[.3,.37,9.21],2);
      m.box(steel,[x,3.19,z-4.5],[.28,9.03,.34],2);
      const flip=(z/9)%2;
      m.beam(steel,[x,flip?7.59:-.77,z-4.5],[x,flip?-.77:7.59,z+4.5],.254);
    }
  }
  if(deep)m.box(steel,[(left+right)/2,7.56,z-4.5],[right-left,.31,.31],2);
}
// Reserve a curb and an access street outside the platform building.
// Limit continuous development around the rural halts even near the sign.
const park=paint(0x5b7843),mark=paint(0xe7dcb3),rubber=paint(0x292930);
function forecourt(m:Model,z:number,x:number,s:number,r:()=>number,quiet:boolean,hasOffice:boolean){
  if(reserved(west!,z,x+s*9.65,8.96,5))return;
  const lane=x+s*13.5;
  m.box(road,[lane,-1.41,z],[9.24,.47,9.58],0);
  m.box(mark,[lane,-1.163,z],[.123,.024,4.3],0);
  for(const sign of [-1,1]){
    m.box(concrete,[lane+sign*4.66,-1.11,z],[.46,.34,9.77],0);
    for(let i=0;i<3;i++)m.box(rubber,[lane+sign*4.66,-1.08,z-4+i*3],[.47,.31,1.46],0);
  }
  m.box(quiet?park:concrete,[x+s*4.5,-1.35,z],[9.22,.63,9.76],0);
  if(!hasOffice){
    if(r()<.41||quiet){
      m.box(park,[x+s*4.64,-.99,z],[7.51,.18,8.94],0);
      tree(m,x+s*4.47,z,r,.78+r()*.42);
    }else{
      // Occasional kiosks with alternating canvas awnings.
      const mat=siding[Math.floor(r()*4)];
      m.box(plaster,[x+s*3.8,.41,z],[4.62,3.12,7.93],2);
      m.box(mat,[x+s*3.83,2.12,z],[5.36,.23,8.23],2,[0,0,s*.082]);
      for(const a of [-2,2]){
        m.box(glass,[x+s*6.14,.36,z+a],[.14,2.46,3.6],2);
        m.box(mat,[x+s*6.99,1.51,z+a],[2.33,.14,3.92],2,[0,0,-s*.21]);
        m.box(trim,[x+s*8.12,1.18,z+a],[.11,.25,3.9],2);
      }
    }
  }
  if(z%36===0){
    const k=lane+s*4.92;
    m.box(steel,[k,1.96,z],[.145,6.04,.148],2);
    m.beam(steel,[k,4.4,z],[k-s*1.32,5.15,z],.12);
    m.box(trim,[k-s*1.66,5.14,z],[1.08,.145,.41],2);
  }
  if(r()<(quiet ? .13 : .47)){
    const a=r()>.5?1:-1,k=lane+a*2.51;
    const body=r()>.44?trim:siding[Math.floor(r()*4)];
    m.box(body,[k,-.55,z],[1.84,.71,4.34],2);
    m.box(glass,[k,.05,z],[1.65,.61,2.95],2);
    m.box(body,[k,.39,z],[1.71,.129,3.03],2);
    for(const j of [-1,1]){
      m.box(body,[k+j*.817,.07,z],[.09,.73,.14],2);
      for(const d of [-1,1]){
        m.box(a===d?trim:tile,[k+j*.61,-.453,z+d*2.18],[.46,.19,.051],0);
        m.cylinder(rubber,[k+j*.861,-.85,z+d*1.38],.66,.21,[0,0,Math.PI/2]);
      }
    }
  }
}
export function westScenery(m:Model,z:number,r:()=>number,street:Street){
  const [left,right]=limitsAt(z),d=z-loopStart;
  const bridge=westBridge(z);
  if(bridge){deck(m,z,left,right,bridge[0],bridge[1]);return}
  const st=stops.find(st=>Math.abs(z-st.z+52.5)<205),station=!!st;
  const quiet=!!st&&['R10','R11','R13','R14','R15','R17','R19'].includes(st.code);
  const rural=openCountry(z),rangkas=west==='rangkas';
  const industrial=!rangkas&&((d>7850&&d<11360)||(d>11900&&d<15960));
  const suburb=rangkas&&d>7600||!rangkas&&d>5300;
  const crossing=byCrossing(z,13);
  const dense=!quiet&&!rural&&(!industrial||station)&&(!suburb||station||Math.sin(z/102)>.51);
  if(dense&&!crossing)street(m,z,r,station,true,station?17:suburb?6:1);
  for(const side of [-1,1]){
    const x=side<0?left:right;
    const hubNear=d<1750;
    const pieces=hubNear?6:3,pw=hubNear?15:30;
    if(!worldMode)for(let k=0;k<pieces;k++){
      const gx=x+side*(pw*(k+.5));
      if(!groundBlocked(west!,z,gx,pw*.5,4.55,-2.02,true))
        m.box(westGround,[gx,-2.57,z],[pw,1.07,9.02],0);
    }
    if(crossing||roadSpace(west!,z,x+side*14,10))continue;
    if(wooded(z,side)){trees(m,z,side,x);continue}
    if(st){
      const distance=z-st.z+52.5;
      forecourt(m,z,x,side,r,quiet,Math.abs(distance)<70||Math.abs(distance)>153);
      if(quiet){
        field(m,z,x+side*19,side,r);
        if(z%45===0)dwelling(m,x+side*27,z,side);
      }
      continue;
    }
    if(rural)field(m,z,x,side,r);
    else if(industrial&&side===1)sheds(m,z,x,side);
    else if(!dense&&r()<.64)dwelling(m,x+side*(7+r()*7),z,side);
    if(!rural&&r()<.36)tree(m,x+side*(2+r()*2.6),z,r,.7+r()*.42);
    if(!dense&&!rural&&r()<.59)tree(m,x+side*(26+r()*18),z,r,1.46);
    if(!rural&&!industrial&&z%90===0&&!occupiedByOther(west!,z,x+side*1.17,1.5,1.5,-1.5,2.5)){
      m.box(concrete,[x+side*1.17,.19,z],[.46,3.29,.4],2);
      m.box(trim,[x+side*1.17,1.67,z],[.6,.13,.55],2);
    }
  }
}
