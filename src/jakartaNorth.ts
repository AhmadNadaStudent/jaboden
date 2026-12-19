import * as T from 'three';
import {azimuth,mapToScene} from './geometry';
import {curveTrack} from './track';
import {coach} from './intercityModel';
import {coachPitch} from './intercity';
import {railTop} from './stockParts';
import {yardPaths,depotAngle,depotSite,depotLevel,freightSite,freightLevel,freightAngle,site,type YardPath} from './yardRoutes';
import {packPaint} from './batches';
import {worldMode} from './graphics';
import {terrainHeight} from './spatial';
import {Model,paint,random,canvasTexture} from './model';
import {occupied,reservedWorld} from './clearance';
import {foliage} from './details';

type Poly=readonly (readonly [number,number])[];

// Commercial footprints in east/south metres from Jakarta Kota.
const BIZ_36:Poly=[[818,74],[799,135],[768,308],[732,301],[656,29],[818,74]];
const BIZ_37:Poly=[[1036,-351],[1314,-452],[1338,-315],[1340,-214],[1067,-167],[1036,-351]];
const BIZ_38:Poly=[[630,-65],[963,-115],[994,67],[825,3],[813,72],[656,29],[595,-58],[630,-65]];
const BIZ_39:Poly=[[1070,-131],[1326,-171],[1300,-20],[1200,-6],[1153,187],[1096,171],[982,119],[994,67],[989,34],[1081,50],[1091,10],[1070,-131]];
const BIZ_40:Poly=[[1326,-171],[1594,-223],[1594,-11],[1571,39],[1414,275],[1407,277],[1245,220],[1264,114],[1281,102],[1326,-171]];
const BIZ_47:Poly=[[1321,-412],[1366,-421],[1376,-433],[1412,-438],[1428,-457],[1461,-457],[1469,-445],[1535,-431],[1571,-379],[1602,-294],[1428,-235],[1340,-214],[1338,-315],[1321,-412]];
const concrete=paint(0x939087),asphalt=paint(0x4c4f52);
const steel=paint(0x5b6469,.58,.28),silver=paint(0xc4cacb,.45,.42),white=paint(0xe6e3d8);
const cream=paint(0xdacbb4),sand=paint(0xc4b59d),slate=paint(0x6c7a82);
const navy=paint(0x163459),blue=paint(0x1f5f99),teal=paint(0x2a6e68);
const orange=paint(0xd96e27),rust=paint(0xa64a32),red=paint(0xb32c35);
const ochre=paint(0xe2a82b),roofDark=paint(0x4b575d),brick=paint(0x9a5138);
const glass=paint(0x314a56,.26,.34),glassBlue=paint(0x285673,.22,.42);
const charcoal=paint(0x272c30),trunk=paint(0x5a4636);
const lit=new T.MeshBasicMaterial({color:0xffebbc});
const rukoPalette=[cream,white,sand,paint(0xcab69b),paint(0xb6c1ba),paint(0xd8c6a8)];
const containerMats=[navy,orange,red,teal,blue,rust,white,ochre];

function banner(title:string,sub:string,bg='#123256',accent='#e57724',fg='#ffffff'){
  return canvasTexture(1024,192,c=>{
    c.fillStyle=bg;c.fillRect(0,0,1024,192);
    c.fillStyle=accent;c.fillRect(0,166,1024,26);
    c.fillStyle=fg;c.textAlign='center';
    c.font='bold 78px Arial';c.fillText(title,512,92,960);
    c.fillStyle='#ffe2a8';c.font='bold 36px Arial';c.fillText(sub,512,144,940);
  });
}

const signGudang=banner('KAI LOGISTIK  •  JAKARTA GUDANG','TERMINAL PETI KEMAS  •  KALOG EXPRESS','#133256','#e67824');
const signDipo=banner('DIPO KERETA JAKARTA KOTA','PERAWATAN & STABLING RANGKAIAN','#12365c','#e67824');
const signPasarPagi=banner('PASAR PAGI MANGGA DUA','GROSIR & PUSAT PERBELANJAAN','#9b2f2a','#f0b432');
const signITC=banner('ITC MANGGA DUA','PUSAT PERDAGANGAN & TEKSTIL','#174475','#e87b22');
const signMDMall=banner('MANGGA DUA MALL','KOMPUTER  •  ELEKTRONIK  •  PLAZA','#1d524e','#f2ba41');
const signHarco=banner('HARCO MANGGA DUA','PUSAT ELEKTRONIK & IT PLAZA','#143c6b','#3aa2dc');
const signWTC=banner('WTC MANGGA DUA','WORLD TRADE CENTER  •  OTOMOTIF','#123052','#e28c2c');

function insidePoly(e:number,s:number,poly:Poly){
  let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [ei,si]=poly[i],[ej,sj]=poly[j];
    if((si>s)!==(sj>s)&&e<(ej-ei)*(s-si)/(sj-si||1e-9)+ei)inside=!inside;
  }
  return inside;
}

const GROUND_Y=-24.15;
const apronY=freightLevel-1.12;

function placeFrame(m:Model,e:number,s:number,y:number,mapAngle:number){
  const p=mapToScene(new T.Vector2(e,s));
  const ry=-(mapAngle+azimuth);
  m.frame=new T.Matrix4().makeRotationY(ry).setPosition(p.x,y,p.y);
}

function clearAt(e:number,s:number,hw:number,hd:number,mapAngle:number,y=GROUND_Y,yMax=18){
  const p=mapToScene(new T.Vector2(e,s));
  const nx=Math.cos(mapAngle+azimuth),nz=Math.sin(mapAngle+azimuth);
  if(occupied(p.x,p.y,hw,hd,nx,nz,true,true))return false;
  if(reservedWorld(p.x,y,p.y,hw,hd,-2,yMax,nx,nz))return false;
  return true;
}

// The same paths drive the atlas, train and default track mesh. The
// buffer faces the incoming vehicle and follows the final tangent.
function yardTrack(m:Model,path:YardPath){
  const {at,length,curve}=path;
  curveTrack(m,curve.id,0,length,at,{gap:path.gap});
  const end=at(length);
  m.frame=new T.Matrix4().lookAt(end,at(length-1),new T.Vector3(0,1,0)).setPosition(end);
  m.box(rust,[0,-.08,0],[2.28,1.15,.62],2);
  m.box(white,[0,.29,-.34],[2.28,.24,.09],2);
  m.box(red,[0,.29,-.4],[.84,.24,.09],2);
  m.frame=undefined;
}

function addTree(m:District,e:number,s:number,rand:()=>number){
  if(!m.claim(e,s,2.8,2.8,0))return;
  placeFrame(m,e,s,streetHeight(e,s),0);
  const h=4.5+rand()*3.5;
  m.box(trunk,[0,h*.5-1,0],[.34,h+2,.34],2);
  const sz=3.6+rand()*2.4;
  for(let j=0;j<6;j++){
    const a=j*1.05+rand()*.4;
    m.plane(foliage[j%foliage.length],[Math.cos(a)*.9,h-1+rand()*1.6,Math.sin(a)*.9],[sz,sz*.92],[.25+rand()*.4,a,0]);
  }
}

function addFloodlight(m:Model,e:number,s:number,y=GROUND_Y){
  if(!clearAt(e,s,1.4,1.4,0,GROUND_Y,18))return;
  placeFrame(m,e,s,y,0);
  m.box(concrete,[0,-.3,0],[1.1,2.2,1.1],2);
  m.box(steel,[0,8.2,0],[.34,16.4,.34],2);
  m.box(charcoal,[0,16.5,0],[2.8,.25,.9],2);
  for(const dx of [-.9,0,.9])m.box(lit,[dx,16.75,0],[.62,.36,.32],0);
}

function buildJakartaGudang(m:Model){
  const {receiving,freightTracks}=yardPaths().north;
  const pt=freightSite,ang=freightAngle;
  const [ce,cs]=pt(-43,14);
  placeFrame(m,ce,cs,apronY-.55,ang);
  m.box(concrete,[0,0,0],[346,1.1,152],2);
  for(const path of [receiving,...freightTracks])yardTrack(m,path);

  // Keep the receiving road and the southwest shunting lead open.
  freightTracks.slice(0,4).forEach((path,idx)=>{
      const count=idx%2===0?10:8;
      for(let k=0;k<count;k++){
        const s=path.length-34-k*13.8-(idx%2)*28;
        const p=path.at(s);
        m.frame=new T.Matrix4().lookAt(path.at(s+4),path.at(s-4),new T.Vector3(0,1,0))
          .multiply(new T.Matrix4().makeRotationY(Math.PI/2)).setPosition(p);
        // Flatcar chassis & bogies.
        m.box(charcoal,[0,.42,0],[13.2,.34,2.48],2);
        for(const bx of [-4.4,4.4])m.box(steel,[bx,-.17,0],[2.2,.77,2.1],2);
        // 40ft container or pair of 20ft containers.
        if((k+idx)%3===0){
          const c1=containerMats[(k*3+idx)%containerMats.length];
          const c2=containerMats[(k*5+idx+2)%containerMats.length];
          m.box(c1,[-3.15,1.88,0],[6.05,2.58,2.44],2);
          m.box(c2,[3.15,1.88,0],[6.05,2.58,2.44],2);
        }else{
          const cm=containerMats[(k*2+idx+1)%containerMats.length];
          m.box(cm,[0,1.88,0],[12.19,2.58,2.44],2);
          m.box(white,[0,2.35,1.23],[5.5,.38,.04],2);
        }
      }
  });

  // Crane feet sit between roads, clear of both railheads and wagons.
  for(const u of [-132,-28]){
    const [ge,gs]=pt(u,-21);
    placeFrame(m,ge,gs,apronY,ang);
    for(const dz of [-28,28]){
      for(const dx of [-4.2,4.2])m.box(ochre,[dx,7.5,dz],[.75,15,.75],2);
      m.beam(ochre,[-4.2,1.2,dz],[4.2,14.5,dz],.42,.42,2);
      m.beam(ochre,[4.2,1.2,dz],[-4.2,14.5,dz],.42,.42,2);
      m.box(charcoal,[0,.5,dz],[9.6,1,1.6],2);
    }
    m.box(ochre,[0,15.3,0],[3.2,1.3,61],2);
    m.box(rust,[0,16.1,0],[2.4,.6,60],2);
    m.box(white,[0,13.6,-2],[3.4,1.9,3.6],2);
    m.box(charcoal,[0,8.8,-2],[2.6,.4,2.8],2);
  }

  // Leave a truck lane between the stacks and loading docks.
  for(let col=0;col<14;col++){
    const u=-170+col*15.5;
    for(const row of [28,35,42]){
      const [ke,ks]=pt(u,row);
      if(!clearAt(ke,ks,6.5,2,ang))continue;
      placeFrame(m,ke,ks,apronY,ang);
      const tiers=1+((col+Math.round(row))%3);
      for(let h=0;h<tiers;h++){
        const cm=containerMats[(col*3+h*2+Math.round(row))%containerMats.length];
        m.box(cm,[0,1.32+h*2.62,0],[12.19,2.56,2.44],2);
      }
    }
  }

  // 2 long KAI Logistik warehouse sheds + loading docks + signboard.
  for(const [u,v,len,wid,hasSign] of [[-121,70,152,26,true],[25,68,110,24,false]] as const){
    const [we,ws]=pt(u,v);
    if(!clearAt(we,ws,len*.5+2,wid*.5+2,ang))continue;
    placeFrame(m,we,ws,apronY,ang);
    m.box(concrete,[0,-.6,0],[len+6,2.2,wid+10],2);
    m.box(white,[0,4.2,0],[len,8.4,wid],2);
    m.box(navy,[0,7.5,wid*.5+.08],[len,1.4,.18],2);
    m.box(orange,[0,6.65,wid*.5+.1],[len,.38,.18],2);
    m.box(navy,[0,7.5,-wid*.5-.08],[len,1.4,.18],2);
    for(const s of [-1,1]){
      m.box(silver,[0,9.3,s*wid*.26],[len+1.5,.28,wid*.55],3,[s*.16,0,0]);
    }
    m.box(glass,[0,10.2,0],[len-8,.3,2.6],2);
    for(let x=-len*.42;x<=len*.42;x+=16){
      m.box(charcoal,[x,1.9,-wid*.5-.08],[5.2,3.8,.16],2);
      m.box(silver,[x,4.1,-wid*.5-1.6],[6.2,.2,3.2],2);
    }
    if(hasSign){
      m.box(navy,[0,8.2,-wid*.5-.25],[28,4.6,.35],2);
      m.sign(signGudang,[0,8.2,-wid*.5-.46],[27.2,4.4],Math.PI,true);
      m.sign(signGudang,[0,8.2,wid*.5+.26],[27.2,4.4],0,true);
    }
  }

  for(const [u,v] of [[-198,-56],[-76,-56],[62,-56],[-201,48],[96,45]]){
    const [fe,fs]=pt(u,v);
    addFloodlight(m,fe,fs,apronY);
  }
}

function buildDipoJakk(m:Model){
  const {dipo,storage}=yardPaths().north;
  const ang=depotAngle,pt=depotSite;
  const [ce,cs]=pt(-213,2);
  placeFrame(m,ce,cs,GROUND_Y-.55,ang);
  m.box(concrete,[0,0,0],[440,1.1,52],2);
  yardTrack(m,dipo);
  const up=new T.Vector3(0,1,0);
  storage.forEach((path,i)=>{
    yardTrack(m,path);
    if(i===2||i===3)return;
    // Standard KAI stock already carries the idle LED / route board.
    // Seat each car using the two bogie centres, including edited curves.
    for(let k=0;k<(i%2?6:8);k++){
      const s=path.length-24-k*coachPitch;
      const front=path.at(s+7),rear=path.at(s-7),car=coach(i%2===0);
      car.name=(i%2?'Ekonomi':'Eksekutif')+' · Tidak berdinas';
      car.matrixAutoUpdate=false;
      car.matrix.lookAt(front,rear,up).setPosition(front.lerp(rear,.5));
      car.matrix.elements[13]+=-.5695-railTop;
      m.root.add(car);
    }
  });

  // Three open workshop roads. Both walls sit midway between tracks.
  const [he,hs]=pt(-190,0);
  {
    placeFrame(m,he,hs,GROUND_Y,ang);
    const len=164,wid=18,h=10.2;
    m.box(concrete,[0,-.48,0],[len+6,1.12,wid+2],2);
    // Open-ended workshop side walls with high clerestory windows so trains enter cleanly.
    for(const s of [-1,1]){
      m.box(white,[0,h*.5,s*wid*.5],[len,h,.34],2);
      m.box(navy,[0,h-.9,s*(wid*.5+.14)],[len,1.35,.18],2);
      m.box(orange,[0,h-1.85,s*(wid*.5+.16)],[len,.35,.18],2);
      m.box(glass,[0,h*.62,s*(wid*.5+.12)],[len-6,2.0,.12],2);
      for(let x=-len*.46;x<=len*.46;x+=12){
        m.box(steel,[x,h*.5,s*(wid*.5+.2)],[.34,h,.36],2);
      }
      // Pitched twin-slope silver corrugated hangar roof.
      m.box(silver,[0,h+1.25,s*wid*.26],[len+3,.26,wid*.56],3,[s*.19,0,0]);
    }
    // Roof ridge skylight monitor.
    m.box(glass,[0,h+2.45,0],[len-10,.55,3.2],2);
    m.box(white,[0,h+2.8,0],[len-8,.18,3.6],2);
    // Gable end header beams & prominent signage facing JAKK and Mangga Dua.
    for(const gx of [-len*.5,len*.5]){
      m.box(white,[gx,h-.9,0],[.4,2.8,wid],2);
      m.box(navy,[gx+(gx<0?-.28:.28),h-.6,0],[.3,2.4,19],2);
      m.sign(signDipo,[gx+(gx<0?-.48:.48),h-.6,0],[18.4,2.25],gx<0?-Math.PI/2:Math.PI/2,true);
    }
    m.sign(signDipo,[0,h-1.2,wid*.5+.28],[28,4.2],0,true);
  }

  // Secondary depot office and wheel-lathe workshop on the south edge.
  const [oe,os]=pt(-305,33);
  if(clearAt(oe,os,26,9,ang)){
    placeFrame(m,oe,os,GROUND_Y,ang);
    m.box(white,[0,3.6,0],[48,7.8,14],2);
    m.box(navy,[0,7.2,0],[48.8,.9,14.6],2);
    m.box(brick,[0,8.2,0],[49.2,.45,15.2],2);
    for(const s of [-1,1])m.box(glass,[0,4.2,s*7.08],[42,2.1,.12],2);
  }

  // Floodlight towers along Dipo Kereta Jakarta Kota.
  for(const [u,v] of [[-331,-24],[-200,-24],[-45,-24],[-150,24],[-34,21]]){
    const [fe,fs]=pt(u,v);
    addFloodlight(m,fe,fs);
  }
}

function streetHeight(e:number,s:number){
  const p=mapToScene(new T.Vector2(e,s));
  return (terrainHeight(p.x,p.y)??-25.36)+.08;
}

// Local plots are claimed in priority order: yards, malls, streets, then
// smaller infill. Test the roof overhang on both sets of rectangle axes.
type Plot={e:number;s:number;w:number;d:number;c:number;t:number};
class District extends Model {
  private plots:Plot[]=[];
  reserve(e:number,s:number,w:number,d:number,angle:number){
    this.plots.push({e,s,w,d,c:Math.cos(angle),t:Math.sin(angle)});
  }
  claim(e:number,s:number,w:number,d:number,angle:number){
    if(!clearAt(e,s,w,d,angle))return false;
    const c=Math.cos(angle),t=Math.sin(angle);
    for(const p of this.plots){
      const x=e-p.e,z=s-p.s,a=Math.abs(p.c*c+p.t*t),b=Math.abs(p.t*c-p.c*t);
      if(Math.abs(x*c+z*t)<w+p.w*a+p.d*b&&Math.abs(z*c-x*t)<d+p.d*a+p.w*b&&
         Math.abs(x*p.c+z*p.t)<p.w+w*a+d*b&&Math.abs(z*p.c-x*p.t)<p.d+d*a+w*b)return false;
    }
    this.reserve(e,s,w,d,angle);
    return true;
  }
}

function addMallBlock(
  m:District,e:number,s:number,w:number,d:number,h:number,mapAngle:number,
  wallMat:T.Material,accentMat:T.Material,glassMat:T.Material,
  signTex?:T.Texture,signFace:1|-1=1
){
  if(!m.claim(e,s,w*.5+1.5,d*.5+1.5,mapAngle))return;
  placeFrame(m,e,s,GROUND_Y,mapAngle);
  // Deep foundation plinth so building never floats in /world or normal mode.
  m.box(wallMat,[0,h*.5-1.8,0],[w,h+3.6,d],2);
  m.box(white,[0,h+.35,0],[w+.7,.72,d+.7],2);
  // Rooftop mechanical penthouse & HVAC decks.
  m.box(slate,[w*.12,h+2.1,0],[w*.42,2.8,d*.46],2);
  m.box(silver,[-w*.22,h+1.4,d*.15],[w*.22,1.5,d*.24],2);
  // Horizontal ribbon glazing & architectural fins.
  for(let y=3.6;y<h-1.8;y+=3.6){
    for(const side of [-1,1]){
      m.box(glassMat,[0,y,side*(d*.5+.08)],[w-3.2,1.85,.14],2);
      m.box(white,[0,y-1.08,side*(d*.5+.22)],[w-1.8,.24,.45],2);
      m.box(glassMat,[side*(w*.5+.08),y,0],[.14,1.85,d-3.2],2);
    }
  }
  // Recessed shopfronts, canopy and vertical fins divide up the facade.
  for(const side of [-1,1]){
    m.box(glassMat,[0,1.21,side*(d*.5+.09)],[w-2.8,2.4,.18],2);
    m.box(accentMat,[0,2.54,side*(d*.5+.64)],[w-1,.24,1.35],2);
    for(let x=6-w/2;x<w/2-1;x+=11){
      m.box(wallMat,[x,h*.45,side*(d*.5+.27)],[.89,h*.91,.58],2);
    }
  }
  // Crown fascia band & mall signage.
  for(const side of [-1,1]){
    m.box(accentMat,[0,h-1.2,side*(d*.5+.14)],[w+.2,2.2,.24],2);
  }
  if(signTex){
    const sw=Math.min(w*.72,34),sh=sw*.185;
    m.box(navy,[0,h-1.3,signFace*(d*.5+.28)],[sw+.8,sh+.6,.28],2);
    m.sign(signTex,[0,h-1.3,signFace*(d*.5+.46)],[sw,sh],signFace>0?0:Math.PI,true);
    m.sign(signTex,[0,h-1.3,-signFace*(d*.5+.46)],[sw,sh],signFace>0?Math.PI:0,true);
  }
}

function fillRukoGrid(m:District,poly:Poly,eMin:number,eMax:number,sMin:number,sMax:number,mapAngle:number,rand:()=>number,stepE=24,stepS=26){
  for(let e=eMin;e<=eMax;e+=stepE)for(let s=sMin;s<=sMax;s+=stepS){
    if(!insidePoly(e,s,poly))continue;
    const w=stepE-4.5-rand()*2.5,d=stepS-5.5-rand()*2.5;
    const h=10+Math.floor(rand()*4)*3.4;
    if(!m.claim(e,s,w*.5+1,d*.5+1,mapAngle))continue;
    placeFrame(m,e,s,GROUND_Y,mapAngle);
    const mat=rukoPalette[Math.floor(rand()*rukoPalette.length)];
    m.box(mat,[0,h*.5-1.8,0],[w,h+3.6,d],2);
    if(rand()<.48){
      const rMat=rand()<.6?brick:roofDark;
      for(const side of [-1,1])m.box(rMat,[0,h+.85,side*d*.26],[w+.6,.24,d*.56],2,[side*.26,0,0]);
    }else{
      m.box(concrete,[0,h+.3,0],[w+.4,.55,d+.4],2);
    }
    const trim=containerMats[Math.floor(rand()*4)];
    m.box(trim,[0,3.2,d*.5+.14],[w-.6,.75,.28],2);
    for(let y=5.5;y<h-1.2;y+=3.3){
      for(const side of [-1,1]){
        m.box(glass,[0,y,side*(d*.5+.07)],[w-2.4,1.5,.12],2);
      }
    }
  }
}

function buildManggaDua(m:District,rand:()=>number){
  const angle=-.23,block=site(610,-148,angle);
  // Pasar Pagi occupies the wedge between the Jayakarta curve and depot.
  addMallBlock(m,...block(0,0),158,54,24,angle,cream,rust,glass,signPasarPagi);
  addMallBlock(m,...block(196,-7),180,65,28,angle,white,navy,glassBlue,signITC);
  addMallBlock(m,...block(105,109),152,67,26,angle,sand,teal,glassBlue,signMDMall,-1);
  const [e,s]=block(143,50);
  placeFrame(m,e,s,GROUND_Y,angle);
  m.box(white,[0,8.2,0],[9.5,3.4,53],2);
  m.box(navy,[0,9.8,0],[10,.6,53.4],2);
  for(const side of [-1,1])m.box(glassBlue,[side*4.82,8.2,0],[.14,2.1,51],2);
  m.reserve(e,s,6,26,angle);
  addMallBlock(m,1170,-78,158,76,22,angle,cream,blue,glass);
  addMallBlock(m,1188,-285,122,64,20,angle,cream,orange,glass);
  addMallBlock(m,1448,-105,168,92,30,angle,white,blue,glassBlue,signHarco,-1);
  addMallBlock(m,1420,42,138,76,24,angle,sand,navy,glass);
  addMallBlock(m,1425,-305,146,84,36,angle,slate,navy,glassBlue,signWTC,-1);
  addMallBlock(m,1580,-448,108,72,26,angle,white,orange,glassBlue);
  // Boulevard and pedestrian frontage run continuously underneath the bridge.
  for(let u=-60;u<485;u+=24){
    const [x,z]=block(u,51);
    if(!clearAt(x,z,12,10,angle))continue;
    m.reserve(x,z,12,10,angle);
    placeFrame(m,x,z,GROUND_Y,angle);
    m.box(asphalt,[0,-.7,0],[24.02,1.46,18],0);
    m.box(white,[0,.05,0],[8,.03,.18],0);
    for(const sign of [-1,1])m.box(concrete,[0,-.49,sign*8.8],[24.02,1.47,2.6],2);
    addTree(m,...block(u,51+(u%48===12?14:-14)),rand);
  }
  fillRukoGrid(m,BIZ_38,630,960,-85,55,angle,rand,28,28);
  fillRukoGrid(m,BIZ_39,1005,1300,10,165,angle,rand,28,28);
  fillRukoGrid(m,BIZ_37,1060,1320,-420,-185,angle,rand,28,28);
  fillRukoGrid(m,BIZ_40,1275,1555,110,250,angle,rand,30,30);
  fillRukoGrid(m,BIZ_47,1350,1570,-425,-235,angle,rand,32,32);
  fillRukoGrid(m,BIZ_36,685,805,45,295,.18,rand);
}

function neighborhoods(m:District,rand:()=>number){
  const tiles=[brick,rust,paint(0x985b45),paint(0x815b4c),roofDark,teal,paint(0x914034),paint(0x854630)];
  // Rows follow the streets on each side of the fork. Break the rows
  // for alleys, small courtyards and trees instead of one continuous wall.
  const rows=[
    [170,-226,-.31,284,5], [335,-306,-.25,194,2],
    [347,46,-.26,236,6], [434,246,1.28,185,5],
    [206,-686,.47,270,4], [521,-553,.27,188,3],
    [526,-124,-.22,68,1], [1000,-262,-.28,220,1],
    [595,-223,-.4,90,1], [451,-236,-.42,96,2],
    [308,-6,-.18,140,2], [480,92,1.1,78,2],
    [568,184,1.30,179,4], [284,-63,-.19,204,2],
    [129,-167,-.28,158,1], [318,-296,-.39,118,2],
  ];
  for(const [cx,cz,angle,half,count] of rows){
    const pos=site(cx,cz,angle);
    for(let row=0;row<count;row++){
      const v=(row-(count-1)*.5)*34;
      for(let u=-half+5;u<half;u+=12){
        const [x,z]=pos(u,v);
        if(m.claim(x,z,5.99,2.5,angle)){
          placeFrame(m,x,z,streetHeight(x,z),angle);
          m.box(asphalt,[0,-.43,0],[12.02,1,4.9],0);
        }
        // Cross streets and courtyards break up long residential blocks.
        if((u+half-5)%120===84)continue;
        for(const side of [-1,1]){
          const [e,s]=pos(u+rand()*.8-.4,v+side*(9.3+rand()*1.4));
          if(rand()<.15){addTree(m,e,s,rand);continue}
          const w=8+rand()*2.4,d=8.3+rand()*2.2;
          if(!m.claim(e,s,w/2+.64,d/2+1.32,angle))continue;
          const h=3.5+Math.floor(rand()*2.7)*3.05;
          const mat=rukoPalette[Math.floor(rand()*rukoPalette.length)];
          const tile=tiles[Math.floor(rand()*tiles.length)];
          placeFrame(m,e,s,streetHeight(e,s),angle+(side>0?Math.PI:0));
          m.mark('Rumah',`home/${cx}/${row}/${u}/${side}`);
          m.box(mat,[0,h/2-1.3,0],[w,h+2.6,d],2);
          if(rand()<.8){
            for(const sign of [-1,1])m.box(tile,[0,h+d*.074,sign*d*.25],[w+.64,.19,d*.58],3,[sign*.3,0,0]);
          }else{
            m.box(concrete,[0,h+.1,0],[w+.4,.32,d+.4],2);
            m.cylinder(orange,[w*.23,h+.94,-1],1.18,1.41);
          }
          m.box(charcoal,[-w*.25,1.12,d/2],[1.42,2.24,.12],2);
          m.box(tile,[0,2.64,d/2+.44],[w-.5,.15,1.26],2,[.21,0,0]);
          for(let y=1.54;y<h-1;y+=3.05){
            m.box(glass,[w*.19,y,d/2],[w*.36,1.28,.17],2);
            if(y>2)m.box(glass,[-w*.23,y,d/2],[w*.25,1.28,.17],2);
            m.box(glass,[0,y,-d/2],[w*.63,1.19,.12],2);
          }
          m.mark();
        }
      }
    }
  }
  // A service lane follows the lower depot entrance, between the
  // warehouses and the viaduct. Leave the converging end unobstructed.
  for(let u=-722;u< -342;u+=10){
    const [x,z]=depotSite(u,23);
    if(m.claim(x,z,4.99,3.4,depotAngle)){
      placeFrame(m,x,z,streetHeight(x,z),depotAngle);
      m.box(asphalt,[0,-.32,0],[10.02,.74,6.6],0);
      m.box(white,[0,.07,0],[3,.02,.12],0);
    }
    for(const v of [16,30,-13,-25])if(rand()>.24)addTree(m,...depotSite(u,v),rand);
  }
}

export const jakartaNorthCenter=mapToScene(new T.Vector2(820,-260));

export function jakartaNorth(){
  const m=new District(),rand=random(202619);
  m.reserve(...freightSite(-43,14),178,82,freightAngle);
  m.reserve(...depotSite(-263,5),268,39,depotAngle);
  if(!worldMode){
    // Continuous ground below the lowest ballast in the district. The
    // editor supplies its own height field and aerial street texture.
    placeFrame(m,690,-220,-27,0);
    m.box(paint(0x736e5c),[0,0,0],[2100,1.62,1530],0);
  }
  buildJakartaGudang(m);
  buildDipoJakk(m);
  buildManggaDua(m,rand);
  neighborhoods(m,rand);
  m.frame=undefined;
  const group=m.finish();
  group.name='Jakarta Utara · Gudang, Dipo JAKK & Mangga Dua';
  packPaint(group);
  return group;
}
