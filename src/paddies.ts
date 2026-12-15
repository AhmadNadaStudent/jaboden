import * as T from 'three';
import {canvasTexture,Model,paint,random} from './model';
import {foliage} from './details';
import {cikarangReach} from './line';

const earth=paint(0x85764c),grass=paint(0x6b783e),canal=paint(0x6d8980,.25);
const stem=paint(0x695342),tile=paint(0xa65939),hut=paint(0xc9ae80),shade=paint(0x41494b);
const rice=[0x87993e,0xabb34d,0x6f923f,0xbca851,0x87a95c].map((t,i)=>{
  const mat=paint(t),r=random(i*38+7);
  mat.map=canvasTexture(512,256,c=>{
    c.fillStyle='#efefef';c.fillRect(0,0,512,256);
    for(let x=0;x<512;x+=8){
      c.fillStyle='rgba(15,40,15,.19)';c.fillRect(x,0,2,256);
      for(let j=0;j<540;j++){
        c.fillStyle=r()<.48?'#fff8':'#4c57202b';
        c.fillRect(x+7*r(),r()*256,1+r()*2,1+r()*5);
      }
    }
  });
  return mat;
});

const fronds=new T.MeshStandardMaterial({side:T.DoubleSide,alphaTest:.42,
  map:canvasTexture(512,320,c=>{
    const r=random(61);
    for(let i=0;i<14;i++){
      const side=i%2?1:-1,w=side*(78+169*r()),down=26+r()*180,h=74+r()*113;
      for(let j=0;j<=95;j++){
        const t=j/95,x=256+w*t,y=114-h*t+down*t*t;
        c.strokeStyle=['#35432a','#838a33','#596525','#4a5623'][i%4];
        c.lineWidth=3;
        c.beginPath();c.moveTo(x,y);c.lineTo(x+side*12,y+Math.sin(t*Math.PI)*(12+r()*34));c.stroke();
      }
    }
  })});
function palm(m:Model,x:number,z:number,h:number){
  m.beam(stem,[x-.55,-2.37,z],[x,h-1.5,z],.26,.25,2);
  for(let i=0;i<3;i++)m.plane(fronds,[x,h-2,z],[7.3,4.6],[.1,i*1.05,0]);
}

// Render both legs from the same farm plots. u grows from CKR toward TLM.
// Positive cross-track distance points south on that leg, north on the return.
export function paddyScenery(m:Model,z:number){
  const {u,dir,weir,river}=cikarangReach(z);
  if(Math.abs(z-river)<49){
    if(Math.abs(z-river)<4.5){
      m.box(canal,[7.675,-3.49,river],[376,.16,59.5],2);
      const r=random(1942);
      // Riparian buffer on both sides of the river. Keep the built-up
      // frontage well behind the abutments, including on the return leg.
      for(const s of [-1,1]){
        m.box(grass,[7.675,-3.04,river+s*42.59],[380,1.74,26.88],2);
        m.box(earth,[7.675,-2.94,river+s*30.64],[376,1.68,4.6],2);
        m.box(grass,[7.675,-2.42,river+s*29.91],[373,1.18,6.18],2,[-s*.26,0,0]);
        for(let i=-24;i<=24;i++){
          if(Math.abs(i)<2)continue;
          const x=7.675+i*6.3,at=river+s*(31+6*r()),h=3.2+r()*6;
          m.box(stem,[x,h/2-1,at],[.34,h+3,.31],2);
          for(let j=0;j<4;j++)m.plane(foliage[j%3],[x,h,at],[7.7,7.21],[.22*j,j*1.4,.07]);
          for(let j=0;j<3;j++)m.plane(foliage[j],[x,-1.43,at-s*5],[7.9,4.88],[.19,j*1.37,0]);
        }
        if(s===1)for(let i=0;i<3;i++){
          const at=river+(i-1)*14.41;
          m.box(stem,[7.675,-3.27,at],[10.72,2.45,1.34],2);
          m.box(hut,[7.675,-2.61,at],[11.36,.38,1.66],2);
        }
        const x=7.675+s*5;
        m.box(shade,[x,-1.84,river],[.294,1.55,58.37],2);
        for(const y of [-1.06,-2.66])m.box(stem,[x,y,river],[.52,.16,58.44],2);
        for(let j=0;j<30;j++)m.box(stem,[x+s*.191,-1.84,river-28.9+j*1.99],[.146,1.56,.163],2);
        m.box(hut,[7.675,-2.26,river+s*28.11],[13,2.16,1.34],2);
      }
    }
    return true;
  }
  if(u<960||u>=3480)return false;
  const center=7.675;
  const strip=Math.floor((u+4)/9);
  for(const side of [-1,1]){
    const sign=dir*side,at=(d:number)=>center+sign*d;
    const r=random((strip+3100)*137+side*811);
    // Keep the middle open, stagger the two village fringes.
    const span=Math.min(u-(side<0?1230:1090),(side<0?3350:3110)-u);
    const far=Math.min(92+28*Math.sin(u*.011+side),Math.max(19,32+span*.23));
    m.box(grass,[at(93),-3.2,z],[177,1.3,9.95],2);
    m.box(grass,[at(6),-2.61,z],[3.25,1.79,9.33],2,[0,0,-sign*.45]);
    m.box(earth,[at(9.45),-2.17,z],[4.7,.43,9.26],2);
    m.box(canal,[at(8.07),-1.94,z],[1.31,.085,9.22],2);
    m.box(grass,[at(11.42),-1.95,z],[.88,.36,9.22],2);
    for(let i=0;i<4;i++){
      const x=at(30+i*40);
      const plot=Math.floor((u+side*i*15)/(i===0?54:81));
      m.box(rice[(plot*3+i*7+side+3)%5],[x,-2.34,z],[40.15,.47,9.42],2);
      m.box(grass,[at(49+i*40),-2.08,z],[.84,.29,9.42],2);
      if((strip+i*side*2)%(i===0?6:9)===0)m.box(earth,[x,-2.06,z],[40.24,.28,.78],2);
    }
    if(Math.abs(z-weir)<4.5){
      m.box(canal,[at(96),-1.832,weir],[184,.15,8.14],2);
      for(const d of [-4.2,4.2])m.box(earth,[at(96),-1.74,weir+d],[184,.57,1.18],2);
    }
    // Tree line, scattered kampung roofs and raised saung.
    for(let j=0;j<2;j++){
      const x=at(far+5+15*r()),h=5+8*r();
      m.box(stem,[x,h*.5-2,z],[.51,h,.53],2);
      for(let i=0;i<4;i++)m.plane(foliage[(i+strip)%4],[x,h-2,z],[9.2,9.5],[i*.16,i*1.91,0]);
    }
    if(strip%3!==0||span<100){
      const h=2+r()*3,x=at(far+16);
      m.box(hut,[x,h*.5-2,z],[9,h,7.35],2);
      for(const d of [-1,1])m.box(tile,[x,h-1.38,z+d*2.04],[10,.27,4.64],2,[d*.39,0,0]);
      m.box(shade,[x-sign*4.55,h-3.31,z],[.1,1.25,3.3],2);
    }
    if(Math.abs(z-weir)>14){
      if(r()<.122)palm(m,at(12+19*r()),z,6+6*r());
      if(r()<.25){
        const x=at(26+29*r()),y=2+4*r();
        m.box(stem,[x,y/2-1,z],[.27,y+3,.27],2);
        for(let j=0;j<4;j++)m.plane(foliage[j%3],[x,y,z],[6,5],[.15,j*1.7,0]);
      }
      if((strip+side*6)%29===0){
        const x=at(19);
        for(const d of [-1,1]){
          for(const t of [-1,1])m.box(stem,[x+d*1.2,-.83,z+t],[.14,2.9,.14],2);
          m.box(shade,[x+d*.83,.72,z],[1.92,.14,3.34],2,[0,0,-d*.42]);
        }
        m.box(hut,[x,-1.07,z],[3,.22,2.4],2);
      }
      for(let j=0;j<5;j++)m.plane(foliage[(j+strip)%3],[at(6.35+.66*r()),-1.37,z+9*r()-4.5],[3.1,1.1+r()],[.1,r()*3,.08]);
    }
  }
  return true;
}

// Keep the suburban station frontage distinct from Tambun's factory rows.
// The housing and palms are scenery, not surveyed building footprints.
export function metlandApproach(m:Model,z:number,left:number,right:number){
  const {u,dir}=cikarangReach(z);
  if(!(u>=3480&&u<4940||u>=713&&u<960))return false;
  const block=Math.floor(u/9),r=random(67*block),station=Math.abs(u-3898)<171;
  for(const s of [-1,1]){
    const sign=s*dir,edge=sign>0?right:left;
    const at=(d:number)=>edge+sign*d;
    m.box(grass,[at(64),-2.4,z],[130,1.89,10.52],2);
    m.box(shade,[at(8),-1.47,z],[7.3,.17,9.88],2);
    m.box(hut,[at(8),-1.365,z],[.111,.05,3.22],2);
    if(station&&block%2===0||r()<.239)palm(m,at(3.1),z,6+4*r());
    if(station&&block%3!==0){
      const x=at(13),mat=block%2?shade:hut;
      m.box(mat,[x,-.73,z],[1.84,.89,4.32],2);
      m.box(shade,[x,-.033,z],[1.7,.57,2.8],2);
      m.box(mat,[x,.3,z],[1.74,.14,2.85],2);
      for(const t of [-1,1])m.box(shade,[x,-1.04,z+1.44*t],[1.94,.57,.62],2);
    }
    for(let i=0;i<2;i++){
      const x=at(22+i*17+(station?3:0)),storeys=station||r()>.61?2:1,h=storeys*3.21;
      m.box(hut,[x,h*.5-1.52,z],[9.48,h,7.5],2);
      for(const t of [-1,1]){
        m.box(block%5===0?shade:tile,[x,h-.76,z+t*2.07],[10.63,.287,4.58],2,[t*.37,0,0]);
        for(let j=0;j<storeys;j++)m.box(shade,[x-sign*4.8,.19+j*3.2,z+t*1.76],[.14,1.79,2.17],2);
      }
      m.box(shade,[x-sign*5.72,1.18,z],[2.31,.19,7.46],2);
    }
    for(let i=0;i<5;i++)m.plane(foliage[i%3],[at(15.73),2+r()*1.43,z],[5.7,6.78],[.16*i,i*1.33,0]);
  }
  return true;
}
