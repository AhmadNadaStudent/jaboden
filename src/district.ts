import type * as T from 'three';
import {Model,paint,random} from './model';
import type {Stop} from './line';
import {airUnit,panes,roofSign,rooftop} from './urban';
import {foliage} from './details';

const cement=paint(0xb7af9c), trim=paint(0xe1decc), glass=paint(0x37464b,.36,.26);
const iron=paint(0x50565a), cable=paint(0x2a2928), clay=paint(0x965739), bark=paint(0x6d5038);
const colors=[0xa14239,0xe8aa43,0x287270,0x345f7a].map(c=>paint(c));
const signs=[
  roofSign('WARUNG NASI','M A S A K A N   R U M A H','#9b3027'),
  roofSign('FOTOKOPI','P R I N T     •     J I L I D','#26677b'),
  roofSign('KEDAI SORE','K O P I     •     R O T I','#835428'),
  roofSign('APOTEK','S E H A T   B E R S A M A','#1f6b53')
];
export function bridgeDetails(m:Model,z:number,center:number,w:number,length:number){
  for(const s of [-1,1]){
    const front=z+s*(length*.5+.21);
    for(let x=center-w/2+1.52;x<center+w/2;x+=3.026){
      m.sign(panes[Math.floor(Math.abs(x))%4],[x,10.603,front-s*.11],[2.92,1.876],s>0?0:Math.PI);
      m.box(iron,[x,11.655,front],[3.04,.17,.455],2);
      m.box(iron,[x,7.836,front],[3.04,.123,.289],2);
      for(let k=0;k<4;k++)m.box(trim,[x,11.034+k*.147,front],[3.034,.052,.192],2);
    }
    for(let d=-length/2;d<length/2;d+=3){
      m.box(glass,[center+s*w/2,10,z+d],[.155,3.86,3.03],2);
      m.box(iron,[center+s*(w/2+.095),10,z+d],[.15,3.86,.175],2);
    }
  }
}

function shops(m:Model,x:number,z:number,base:number,face:number,i:number,market:boolean){
  const sign=market?i%4:(i*3+1)%4, yaw=face*Math.PI/2;
  const top=base+6.86+(i%3)*3.2;
  const fx=(a:number)=>x+a*face;
  m.box(i%3===1?trim:cement,[fx(-2.9),(base+top)*.5,z],[5.79,top-base,6.887],2);
  m.box(iron,[fx(-2.77),top,z],[6.081,.17,6.96],2);
  for(let y=top-1.687;y>base+3.1;y-=3.2){
    for(const side of [-1,1]){
      const p=z+side*1.451;
      m.box(glass,[x,y,p],[.163,1.928,2.426],2);
      m.sign(panes[(i+(side===1?1:0))%4],[fx(.092),y,p],[2.254,1.802],yaw);
      m.box(trim,[fx(.159),y-1,p],[.49,.127,2.543],2);
      m.box(iron,[fx(.118),y,p],[.098,1.904,.072],2);
    }
    if(i%2)airUnit(m,x,y-.681,z-2.209,face);
  }
  if(i%3===0)rooftop(m,fx(-2.78),top+.12,z-.1,face);
  const board=base+2.86;
  m.box(glass,[x,base+1.21,z],[.141,2.38,6.19],2);
  for(let k=-3;k<=3;k++)m.box(trim,[fx(.1),base+1.21,z+k],[.135,2.411,.067],2);
  m.box(iron,[fx(.08),board,z],[.23,.91,5.94],2);
  m.sign(signs[sign],[fx(.204),board,z],[5.87,.871],yaw,true);
  for(let k=-4;k<=4;k++){
    const cloth=k%2?trim:colors[sign];
    m.box(cloth,[fx(.81),board-.65,z+k*.759],[1.739,.103,.764],2,[0,0,-face*.254]);
    m.box(cloth,[fx(1.64),board-.97,z+k*.759],[.043,.218,.764],2);
  }
  if(market){
    m.box(clay,[fx(1.118),base+.401,z],[.881,.82,4.449],2);
    for(let j=0;j<8;j++)m.box(colors[(i+j)%4],[fx(1.11),base+.976,z-1.828+j*.528],[.762,.318,.516],2);
  }
}

export function stationDistrict(m:Model,stop:Stop,accent:T.Material,compact:boolean){
  const n=Number(stop.code.slice(1)),rnd=random(356*n),upper=n>=2&&n<=8;
  const base=upper?-10.18:-1.94;
  const park=stop.name==='Cilebut'||n===6||n===17||n===18,market=n===22||n===14||n===20;
  const near=n===1?3.63:n===6?8:n===14?12.61:4.33;
  const far=n===25?59:n===26?34:n===22?29:n===1?82:n===21?32.15:n===20?27.43:n===6||n===14?23.7:19.56;
  for(const side of [-1,1]){
    if(n===1&&side>0)continue;
    const edge=side<0?-near:far,face=-side;
    const pos=(a:number)=>edge+side*a;
    for(let k=0;k<26;k++){
      const z=stop.z-174+k*9;
      m.box(cement,[pos(1.833),base,z],[4.353,.203,9.23],2);
      if(k%3===0&&!park){
        const x=pos(.59),height=upper?14.8:8.39;
        m.box(iron,[x,base+height/2,z],[.152,height,.151],2);
        m.box(iron,[x,base+height-.39,z],[1.176,.086,.109],2);
        if(k<24)for(const dx of [-.446,0,.446]){
          const y=base+height-.293+dx*.2;
          for(let p=0;p<9;p++){
            const sag=(v:number)=>y-.877*Math.sin(v*Math.PI/9);
            m.beam(cable,[x+dx,sag(p),z+p*3],[x+dx,sag(p+1),z+(p+1)*3],.027,.027,0);
          }
        }
      }
      if(k%2===0||park){
        const x=pos(park?1.31:2.44),h=base+(upper?12.86:5.32)+rnd()*3;
        m.box(bark,[x,(base+h)/2,z],[.305,h-base,.29],2);
        for(let j=0;j<(compact?4:9);j++){
          const w=3.6+rnd()*2.36;
          m.plane(foliage[Math.floor(rnd()*foliage.length)],[x+rnd()*2-1,h+rnd()*2,z+rnd()*3-1.5],[w,w*.94],[rnd()*.57,rnd()*Math.PI,0]);
        }
      }
      if(park||market||k%2===1)for(let j=0;j<4;j++){
        const h=upper?base+1.39:-.87;
        m.plane(foliage[j%foliage.length],[pos(.938),h,z+j*2],[3.946,2.05],[0,Math.PI*.5+rnd()*.65,0]);
      }
    }
    if(!park){
      for(let j=0;j<(compact?5:9);j++){
        const d= -151+((j*2+n+Number(side===1)*4)%19)*10.19;
        shops(m,pos(n===1?3.93:3.07),stop.z+d,base+.11,face,j+n,market);
      }
    }
    if(n===1){
      for(let d=-165;d<45;d+=3){
        const z=stop.z+d;
        m.box(trim,[-1.444,1.274,z],[.225,2.626,3.023],2);
        m.box(accent,[-1.413,3.717,z],[.247,.236,3.028],2);
        for(let j=0;j<9;j++)m.box(iron,[-1.414,3.087,z-1.49+j/3],[.078,1.316,.039],2);
      }
    }
  }
}
