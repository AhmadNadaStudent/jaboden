import {platformEnds} from './stationLife';
import * as T from 'three';
import {canvasTexture, Model, paint, random} from './model';
import {serviceBoard} from './series205';
import {carLength, carPitch, isLoop, loopStops, northJoin, southJoin, trainX} from './line';
import {ease, layout, loopSection, platforms} from './layout';
import {limitsAt, secondX, track, viaduct} from './track';
import {catenary} from './details';
import {pose} from './geometry';
import {passengers} from './commuters';
import {stoneFloor, tactile} from './concourse';
import type {Environment} from './surfaces';

// The two local survey frames run in opposite directions. Both platform
// centres are 50 m behind the reference mark in their own frame.
const rise=14, mezz=8.04, mid=-50;
const stop=loopStops[13];
const islands=platforms(stop).map(p=>p.x);
const {rails}=layout(stop);
const stone=paint(0xb0ada6),bone=paint(0xdcded9),concrete=paint(0x95938e);
const steel=paint(0x535e63,.56,.23),aluminium=paint(0xb1bbbd,.44,.35);
const blue=paint(0x194f78),navy=paint(0x142a45),wire=paint(0x282825);
const pane=paint(0x45657b,.28,.3),sill=paint(0xccbea1);
const glass=new T.MeshStandardMaterial({color:0x83a7b1,roughness:.2,transparent:true,opacity:.36,depthWrite:false});
const tube=new T.MeshStandardMaterial({color:0xffffff,emissive:0xfff6df,emissiveIntensity:3.1});

export function manggaraiSidings(m:Model,from:number,to:number){
  // Outer tracks 12 and 9 diverge clear of the two ten-metre-wide bays.
  for(const [base,side] of [[trainX,-1],[secondX,1]]){
    const a=Math.max(from,-368),b=Math.min(to,240);
    if(b>a)track(m,base,a,b,z=>base+side*11.1*ease(z,-368,-171)*(1-ease(z,69,240)),true);
  }
}

// Only the inactive line needs stand-in approach tracks. On the active line
// route.ts streams them along the measured alignment up to the deck joints.
function upperLeads(){
  const m=new Model();
  for(const [a,b] of [[northJoin-324,northJoin],[southJoin,southJoin+324]]){
    viaduct(m,a,b,false);
    for(const x of [trainX,secondX])track(m,x,a,b,undefined,true);
    manggaraiSidings(m,a,b);
    for(let z=a;z<b;z+=18){
      const [l,r]=limitsAt(z),[ll,rr]=limitsAt(z+18);
      catenary(m,z,l,r,ll,rr);
    }
  }
  return m.finish();
}

function lowerLeads(){
  const m=new Model();
  const section=(z:number)=>loopSection(stop.z+z);
  for(const x of [trainX,secondX])track(m,x,-452,352,undefined,true);
  for(const side of ['rightTracks','leftTracks'] as const){
    const origin=side==='rightTracks'?trainX:secondX;
    for(let i=0;i<section(0)[side].length;i++){
      const at=(z:number)=>section(z)[side][i]??section(z)[side].at(-1)??origin;
      track(m,origin,-379+27*i,269-26*i,at,true);
    }
  }
  for(let z=-446;z<=346;z+=18){
    if(Math.abs(z-mid)<133)continue;
    const {left,right}=section(z),end=section(z+18);
    catenary(m,z,left,right,end.left,end.right);
  }
  return m.finish();
}

function board(first:string,second:string,light=false){
  return canvasTexture(1024,192,c=>{
    c.fillStyle=light?'#f5f5ee':'#122f55';c.fillRect(0,0,1024,192);
    c.fillStyle=light?'#11365b':'#ffcb44';
    c.font='bold 78px Arial';c.fillText(first,30,89,958);
    c.fillStyle=light?'#153761':'#274567';c.fillRect(0,119,1024,73);
    c.fillStyle='#ffffff';c.font='bold 40px Arial';c.fillText(second,32,169,954);
  });
}

function lowerPlatforms(m:Model,env:Environment,compact:boolean){
  const floor=stoneFloor(1,env),roll=random(1309);
  const crowd=passengers(m);
  const name=board('C13   Manggarai','←  Matraman                              Sudirman  →',true);
  const back=board('C13   Manggarai','←  Sudirman                              Matraman  →',true);
  const signs=[board('3    Sudirman • Tanah Abang','Kampung Bandan   /   Angke'),
    board('4    Bekasi • Cikarang','Matraman   /   Jatinegara'),board('KA Bandara','BNI City   /   Soekarno-Hatta')];
  const brick=paint(0xe2d7c7);
  brick.map=canvasTexture(512,192,c=>{
    c.fillStyle='#615b51';c.fillRect(0,0,512,192);
    for(let r=0;r<4;r++)for(let i=-1;i<4;i++){
      c.fillStyle=['#d6cfc5','#bdb8b0','#c6bfb4'][(i+4+r*2)%3];
      c.fillRect(i*128+r%2*64+2,48*r+2,124,44);
    }
  });
  for(const [index,x] of islands.entries()){
    // 4.35 m from track centre to island axis. 2.67 m of platform on each side.
    for(const end of [-164.88,64.31])platformEnds(m,x,end,navy);
    m.box(concrete,[x,-.57,mid],[5.29,1,230]);
    for(let j=0;j<77;j++){
      const z=-164+3*j;
      m.box(floor,[x,-.046,z],[5.34,.09,3.002],2);
      for(const s of [-1,1]){
        m.box(brick,[x+2.64*s,-.59,z],[.065,.94,3],2);
        m.box(stone,[x+2.55*s,-.069,z],[.27,.141,3.003],2);
        m.box(tactile,[x+2.34*s,.006,z],[.082,.013,3.003],2);
        m.box(tactile,[x+1.96*s,.012,z],[.287,.025,3.003],2);
      }
    }
    for(let z=-158;z<65;z+=18){
      const n=Math.round((z+158)/18);
      const at=z+4.8;
      const boardX=x+(index===0?.92:-.92);
      for(const dx of [-1.24,1.24])m.box(steel,[boardX+dx,4.808,at],[.041,3.78,.052],2);
      m.box(navy,[boardX,3.15,at],[3.376,.662,.14]);
      for(const s of [-1,1]){
        const station=n%2===0;
        m.sign(station?(s>0?name:back):signs[index],[boardX,3.15,at+s*.078],[3.34,.63],s>0?0:Math.PI,true);
      }
      if(z===-104||z===-14)continue;
      if(n%3===0){
        m.box(steel,[x,.28,z+8],[.49,.53,2.22]);
        for(let j=0;j<6;j++)m.box(aluminium,[x+j*.09-.225,.56,z+8],[.074,.07,2.36]);
      }
      for(let j=0;j<(compact?2:4);j++){
        const side=index===0?-1:j%2?1:-1;
        const passengerZ=z+2+j*3.6+roll()*2;
        // Keep the last partial bay clear of the end ramp, and avoid
        // the lower stair landings in the adjacent bays.
        if(passengerZ>62||[-102,-12].some(a=>passengerZ>a-2&&passengerZ<a+16))continue;
        crowd.add(Math.floor(roll()*7),x+side*(.85+.77*roll()),passengerZ,side*1.57+roll()-.5,.89+roll()*.14);
      }
    }
  }
  crowd.finish();
}

function stair(m:Model,x:number,z:number){
  const run=14.4;
  for(let i=0;i<48;i++){
    const y=mezz*(i+1)/48;
    m.box(stone,[x,y-.124,z+(i+.5)*.3],[1.93,.248,.303]);
    m.box(sill,[x,y+.004,z+i*.3+.035],[1.89,.01,.051],2);
  }
  for(const s of [-1,1]){
    const px=x+s*.967;
    m.beam(bone,[px,.28,z],[px,mezz+.28,z+run],.131,1.24);
    m.beam(steel,[px,.94,z],[px,mezz+.94,z+run],.076,.073);
    for(let j=0;j<25;j++)m.box(aluminium,[px,mezz*j/24+.59,z+j*.6],[.035,.72,.035],2);
  }
}

function concourse(m:Model,compact:boolean){
  // Slab strips leave a continuous opening at each of the six stair flights.
  let left=-12;
  for(const x of islands){
    const stairsX=x-.36;
    const right=stairsX-1;
    m.box(concrete,[(left+right)/2,mezz-.26,mid],[right-left,.52,144]);
    left=stairsX+1;
    for(const [a,b] of [[-122,-102],[-87.6,-12],[2.4,22]])m.box(concrete,[stairsX,mezz-.26,(a+b)/2],[2,.52,b-a]);
    for(const dz of [-102,-12])stair(m,stairsX,dz);
  }
  m.box(concrete,[(left+40)/2,mezz-.26,mid],[40-left,.52,144]);
  const transfer=board('↑  9 – 12    Lin Bogor','Jakarta Kota  •  Depok  •  Bogor  •  Nambo');
  for(const x of islands){
    for(const z of [-85,5]){
      m.box(navy,[x,10.41,z],[4.52,.86,.17]);
      m.sign(transfer,[x,10.41,z-.09],[4.47,.84],Math.PI,true);
    }
  }
  const hall=new Model(),people=passengers(hall),roll=random(1112);
  for(let i=0;i<(compact?30:72);i++)people.add(i%7,-9+46*roll(),-82+62*roll(),roll()*6,.97);
  people.finish();
  const group=hall.finish();group.position.y=mezz;m.root.add(group);
  // The blue curtain wall and horizontal sunshades wrap the central transfer hall.
  const title=canvasTexture(1536,144,c=>{
    c.fillStyle='#133b5d';c.fillRect(0,0,1536,144);c.fillStyle='#f4f6ed';
    c.font='bold 105px Arial';c.textAlign='center';c.fillText('M A N G G A R A I',768,110);
  });
  for(const x of [-12,40]){
    const s=x<0?-1:1;
    m.box(pane,[x,9.98,mid],[.14,4.24,144]);
    for(let z=-122;z<=22;z+=3)m.box(aluminium,[x+s*.11,10,z],[.15,4.46,.093]);
    for(let i=0;i<6;i++)m.box(blue,[x+s*.26,11.92-i*.22,mid],[.77,.14,144]);
    m.box(bone,[x,7.92,mid],[1.1,.62,144]);
    m.sign(title,[x+s*.69,10.1,mid],[18,1.69],s*Math.PI/2,true);
  }
  for(const x of [-8.71,31.65]){
    m.box(stone,[x,11.99,mid],[17.14,.28,144]);
    for(let z=-118;z<=22;z+=6)m.box(tube,[x,11.76,z],[11,.065,.15],0);
  }
}

function structure(m:Model){
  // Keep the overhead contact wires clear. Outside the enclosed mezzanine
  // the girders have open bays between them, as seen from platforms 3 and 4.
  for(let z=-176;z<=76;z+=18){
    const inside=z>=-122&&z<=22;
    const cap=inside?7.17:10.12;
    const last=inside?40:27.1;
    for(const x of [-11.52,...islands,...(inside?[39.44]:[])]){
      m.box(concrete,[x,(cap-1)/2,z],[.94,cap+1,1.23]);
      m.box(bone,[x,1.82,z],[.972,3.64,1.26],2);
      m.box(stone,[x,.23,z],[1.034,.46,1.33],2);
      m.box(concrete,[x,cap-.57,z],[1.47,1.06,1.53]);
      if(inside){
        const height=x<0||x>24?3.94:2.99;
        m.box(bone,[x,mezz+height*.5,z],[.79,height,.99]);
      }
    }
    m.box(stone,[(last-12)/2,cap,z],[last+13,inside?.78:1.86,1.62]);
    for(const x of rails){
      if(x>last)continue;
      m.box(wire,[x,(cap+6.67)/2,z],[.071,cap-6.67,.081],2);
      m.box(steel,[x,6.695,z],[1.31,.062,.082],2);
      for(const s of [-1,1])m.beam(wire,[x+.61*s,6.7,z],[x+.07*s,6.143,z],.031,.032,2);
    }
  }
  for(const x of islands){
    for(const s of [-1,1]){
      m.box(concrete,[x+s*1.73,7.22,mid],[.39,.59,252]);
      const px=x+s*1.51;
      m.box(steel,[px,6.84,mid],[.092,.12,251]);
      for(let z=-172;z<=72;z+=4){
        m.box(aluminium,[px,6.68,z],[.224,.159,3.28],2);
        m.box(tube,[px,6.591,z],[.163,.039,3.21],0);
      }
    }
    for(const z of [-149,49]){
      m.box(stone,[x,7.61,z],[6.91,.34,54]);
      for(let j=-24;j<=24;j+=6){
        m.box(steel,[x,7.336,z+j],[6.8,.18,.18]);
        if(j%18===0)m.box(concrete,[x,8.57,z+j],[.64,2.25,.78]);
      }
    }
  }
  // Portal bents over the flaring surface yard. No isolated pier in a lead.
  for(const s of [-1,1])for(let j=0;j<13;j++){
    const z=mid+s*(144+j*27);
    const half=j<4?33.4:18;
    for(const side of [-1,1])m.box(concrete,[7.675+side*half,4.17,z],[1.14,11.04,1.84]);
    m.box(stone,[7.675,10.13,z],[2*half+1.3,1.83,2.18]);
  }
}

// One shallow barrel over the centre, with two narrower platform roofs
// projecting from either end. Dimensions inferred from photographs.
export function trainHall(m:Model,compact:boolean){
  const center=(trainX+secondX)/2;
  const h=(x:number)=>10.71-.0086*x*x;
  const crowd=passengers(m),roll=random(911);
  for(const x of [0,center*2]){
    for(let z=-159;z<61;z+=7){
      if(x===0&&z>-86&&z<36)continue; // keep the walking aisle clear
      for(const side of [-1,1]){
        if(compact&&side===1)continue;
        crowd.add(Math.floor(roll()*7),x+side*(2.04+roll()*.84),z+roll()*3,side*1.57+roll()-.5,.91+roll()*.13);
      }
    }
    // Continuous light runs beside the roof trusses over each island.
    for(const dx of [-2.51,2.51]){
      for(let z=-113;z<16;z+=6){
        m.box(steel,[x+dx,7.62,z],[.21,.16,6.04],2);
        m.box(tube,[x+dx,7.506,z],[.159,.073,4.74],0);
        const top=h(x+dx-center)-.51;
        m.box(aluminium,[x+dx,(top+7.64)/2,z],[.05,top-7.64,.054],2);
      }
    }
    // Purlins tie the Y-shaped supports to the roof trusses.
    for(const dx of [-3.73,-.9,.9,3.73]){
      const y=Math.abs(dx)>3?8.43:8.97;
      m.box(bone,[x+dx,y,mid],[.24,.22,132]);
      for(let z=-116;z<=16;z+=6){
        const top=h(x+dx-center)-.24;
        m.box(aluminium,[x+dx,(top+y)/2,z],[.111,top-y,.126]);
      }
    }
  }
  crowd.finish();
  for(let x=-18;x<18;x+=1.5){
    const y=h(x),next=h(x+1.5);
    const angle=Math.atan2(next-y,1.5);
    const strip=Math.abs(Math.abs(x+.75)-7.5)<1;
    m.box(strip?glass:bone,[center+x+.75,(y+next)/2,mid],[1.516/Math.cos(angle),.17,132],3,[0,0,angle]);
    m.box(aluminium,[center+x,y-.12,mid],[.112,.218,132]);
    for(let z=-116;z<=16;z+=6){
      const a=center+x,b=a+1.5;
      m.beam(bone,[a,y-.24,z],[b,next-.24,z],.151,.14);
      m.beam(steel,[a,y-.94,z],[b,next-.94,z],.109,.12);
      m.beam(aluminium,[a,y-(x%3?.24:.94),z],[b,next-(x%3?.94:.24),z],.073,.077);
      if(z===-116||z===16)m.box(bone,[a+.75,(y+next)/2-.48,z],[1.53/Math.cos(angle),1.18,.27],3,[0,0,angle]);
    }
  }
  for(const side of [-1,1]){
    const x=center+side*17.57;
    m.box(glass,[x,4.09,mid],[.094,7.58,132],2);
    for(let i=0;i<11;i++)m.box(blue,[x+side*.23,1.1+i*.573,mid],[.45,.278,132],2,[0,0,.23*side]);
    for(let z=-116;z<=16;z+=6){
      m.box(aluminium,[x,3.86,z],[.23,8.34,.28]);
      m.beam(bone,[x,4.53,z],[x-side*3.06,7.98,z],.21,.18);
    }
    m.box(stone,[x-side,-.62,mid],[2.63,1.53,132]);
  }
}

export function interchange(precinct:T.Group,env:Environment,compact:boolean,train:T.Group){
  const m=new Model();
  lowerPlatforms(m,env,compact);
  concourse(m,compact);
  structure(m);
  m.box(concrete,[9,-1.71,mid],[94,1.19,716],2);
  // Access street and the covered entry to the interchange.
  const asphalt=paint(0x565859);
  m.box(asphalt,[46,-1.36,mid],[10,.57,336],2);
  m.box(stone,[39.88,-.91,mid],[3.6,.65,230]);
  for(let z=-214;z<115;z+=6)m.box(bone,[46,-1.065,z],[.119,.018,2.83],2);
  for(let z=-114;z<=14;z+=8){
    m.box(steel,[41.16,1.24,z],[.19,3.96,.19]);
    m.beam(steel,[41.16,2.34,z],[43.4,3.19,z],.13,.15);
    m.box(tube,[41.4,3.18,z],[.112,.071,4.76],0);
  }
  m.box(aluminium,[41.22,3.36,mid],[5.7,.22,137]);
  for(const z of [-101,-25]){
    m.box(pane,[39.96,3.62,z],[2.97,8.61,4.12]);
    for(const dz of [-2,2])m.box(bone,[41.51,3.62,z+dz],[.19,8.61,.18]);
  }
  const lower=m.finish();
  lower.name='Manggarai · C13';
  lower.position.set(trainX+secondX,-rise,2*mid);
  lower.rotation.y=Math.PI;
  const surface=lowerLeads(),bridge=upperLeads();
  surface.name='C13 · tracks';
  bridge.name='B09 · viaduct';
  lower.add(surface);
  precinct.add(lower,bridge);
  precinct.name='Manggarai · B09';
  // Dress only the off-route level. Reuse the player's geometry, but give
  // this stationary train independent door matrices and destination panels.
  const parked=train.clone();
  parked.name='Manggarai · KRL';
  parked.children.forEach((car,i)=>{
    car.matrix.makeTranslation(0,0,50-carLength/2-i*carPitch);
    car.matrixWorldNeedsUpdate=true;
  });
  precinct.matrixAutoUpdate=false;
  let aligned:boolean|undefined;
  return (focus:number)=>{
    precinct.visible=Math.abs(focus-(isLoop?stop.z:0)-mid)<831;
    parked.visible=!compact&&Math.abs(focus-(isLoop?stop.z:0)-mid)<358;
    if(aligned===isLoop)return;
    aligned=isLoop;
    (isLoop?precinct:lower).add(parked);
    serviceBoard(parked,isLoop?'BOGOR':'TANAH ABANG');
    bridge.visible=isLoop;
    surface.visible=!isLoop;
    precinct.matrix.identity();
    if(isLoop){
      pose(stop.z+mid,precinct.matrix,true);
      precinct.matrix.multiply(new T.Matrix4().makeRotationY(Math.PI))
        .multiply(new T.Matrix4().makeTranslation(-secondX,rise,-mid));
    }
    precinct.matrixWorldNeedsUpdate=true;
  };
}
