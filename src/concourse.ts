import * as T from 'three';
import {canvasTexture, Model, paint, random} from './model';
import {west,lineName,westColor,isPriuk,isLoop,stops, marker, trainX, type Stop} from './line';
import {weatherSurface, type Environment} from './surfaces';
import {binLabels, drinks} from './amenities';
import {passengers} from './commuters';

const pi=Math.PI;
const inox=paint(0xb6b4a9,.43,.4), frame=paint(0x465257,.55,.31), rubber=paint(0x20252a);
const white=paint(0xe4dfcd), vermilion=paint(0xb22f30), enamel=paint(0x273747);
const lit=new T.MeshStandardMaterial({color:0xfff3d2,emissive:0xffe5bf,emissiveIntensity:3.1});
const drain=paint(0x56544d), riser=paint(0xb6b09e);
const bins=[0x277556,0xdaa130,0x356297].map(c=>paint(c));
const labels=binLabels(), products=drinks();
const contact=new T.MeshBasicMaterial({transparent:true,depthWrite:false,map:canvasTexture(128,128,c=>{
  const g=c.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,'#15100cd8');g.addColorStop(.41,'#130f0c75');g.addColorStop(1,'#190c0500');
  c.fillStyle=g;c.fillRect(0,0,128,128);
})});
function shade(m:Model,x:number,z:number,width:number,length:number){
  m.plane(contact,[x,.006,z],[width,length],[-pi/2,0,0]);
}

// The strip has three rows of raised studs. A height field keeps the
// full relief and seam spacing without adding 9,000 boxes per platform.
export const tactile=paint(0xecba39,.64);
const bumps=canvasTexture(128,1536,c=>{
  c.fillStyle='#444';c.fillRect(0,0,128,1536);
  for(let row=0;row<36;row++){
    if(row%4===0){c.fillStyle='#101010';c.fillRect(0,row*1536/36,128,2)}
    for(let i=0;i<3;i++){
      const x=(i+.5)*128/3,y=(row+.5)*1536/36;
      const g=c.createRadialGradient(x,y,6,x,y,10);
      g.addColorStop(0,'white');g.addColorStop(1,'#444');
      c.fillStyle=g;c.fillRect(x-11,y-11,22,22);
    }
  }
});
bumps.colorSpace=T.NoColorSpace;
tactile.bumpMap=bumps;tactile.bumpScale=.018;
tactile.map=canvasTexture(128,1536,c=>{
  c.fillStyle='#fffbeb';c.fillRect(0,0,128,1536);
  for(let row=0;row<36;row++){
    if(row%4===0){c.fillStyle='#8d7d66';c.fillRect(0,row*1536/36,128,2)}
    for(let col=0;col<3;col++){
      const x=(col+.5)*128/3,y=(row+.5)*1536/36;
      c.fillStyle='#866f52';c.beginPath();c.arc(x+1,y+2,11,0,2*pi);c.fill();
      c.fillStyle='#fffef2';c.beginPath();c.arc(x,y-1,10,0,2*pi);c.fill();
    }
  }
});
export const sheeting=paint(0x9a9a94,.72,.14),terracotta=paint(0xa16b52,.7,.17);
export function stationFinishes(env:Environment,parts:T.MeshStandardMaterial[]){
  for(const p of [frame,white,inox,enamel,vermilion,riser,drain,tactile,...parts])weatherSurface(p,env.aggregate);
  const roof=env.metal.clone(),normal=env.metalNormal.clone();
  for(const map of [roof,normal])map.repeat.set(1.6,1.24);
  for(const p of [sheeting,terracotta]){
    p.map=roof;p.normalMap=normal;p.normalScale.setScalar(.61);
    weatherSurface(p,env.aggregate);
  }
}
export function stoneFloor(n:number,env?:Environment){
  const floor=paint(n===3||n===8?0xab8b71:n===1?0xb1ada7:n===6?0x8e9593:0x969593,.65);
  if(env){
    floor.map=env.concrete;floor.normalMap=env.concreteNormal;floor.normalScale.setScalar(.51);
    weatherSurface(floor,env.aggregate,true,false,true);
  }
  return floor;
}
const boarding=new T.MeshBasicMaterial({map:canvasTexture(256,160,c=>{
  c.fillStyle='#e9e5db';c.fillRect(0,0,256,160);
  c.fillStyle='#ac292f';c.fillRect(0,0,123,160);
  c.fillStyle='#fff';c.font='bold 32px Arial';c.textAlign='center';
  c.fillText('ANTRE',61,68);c.fillText('DI SINI',61,106);
  c.fillStyle='#162637';c.fillRect(172,83,37,54);
  c.beginPath();c.moveTo(137,88);c.lineTo(190,20);c.lineTo(243,88);c.fill();
})});
const warning=canvasTexture(768,112,c=>{
  c.fillStyle='#f6bf41';c.fillRect(0,0,768,112);
  c.fillStyle='#292820';c.textAlign='center';c.font='bold 52px Arial';c.fillText('Hati-hati celah peron',384,74);
});
const clock=canvasTexture(256,256,c=>{
  c.translate(128,128);c.fillStyle='#f3eddf';c.beginPath();c.arc(0,0,125,0,pi*2);c.fill();
  c.fillStyle='#162430';
  for(let i=0;i<60;i++){const h=i%5===0?20:9;c.fillRect(-2,-116,4,h);c.rotate(pi/30)}
  c.rotate(2.82);c.fillRect(-6,-67,12,79);c.rotate(-.72);c.fillRect(-4,-97,8,109);
  c.fillStyle='#ba2c22';c.rotate(-2.7);c.fillRect(-2,-102,4,125);
});
const tape=canvasTexture(384,64,c=>{
  c.fillStyle='#fff3dc';c.fillRect(0,0,384,64);c.strokeStyle='#a62920';c.lineWidth=22;
  for(let x=-50;x<384;x+=54){c.beginPath();c.moveTo(x,64);c.lineTo(x+41,0);c.stroke()}
});
export function loopDestination(stop:Stop,forward:boolean){
  const i=stops.indexOf(stop);
  if(forward)return i>=26?'Bekasi • Cikarang':i>=19?'Jatinegara • Cikarang':i>=13?'Kampung Bandan':'Via Manggarai';
  return i<=11?'Bekasi • Cikarang':i<=19?'Manggarai • Cikarang':i<=26?'Kampung Bandan':'Via Pasar Senen';
}
function diagram(stop:Stop){
  return canvasTexture(512,720,c=>{
    c.fillStyle='#f2f0e8';c.fillRect(0,0,512,720);
    c.fillStyle='#162d45';c.fillRect(0,0,512,81);c.fillRect(0,653,512,67);
    c.fillStyle='#fff';c.font='bold 36px Arial';c.fillText('Peta perjalanan',28,53);
    c.font='bold 25px Arial';c.fillText(west?lineName():isPriuk?'Lin Tanjung Priuk':isLoop?'Lin Cikarang   /   Loop Line':'Lin Bogor    /    Jakarta Kota – '+stops.at(-1)!.name,23,695,465);
    c.fillStyle=west?westColor():isPriuk?'#b32873':isLoop?'#1675b6':'#b62637';c.fillRect(110,109,9,519);
    const list=isLoop?stops.slice(0,26):stops;
    list.forEach((s,i)=>{
      const y=100+i*520/(list.length-1),here=stop.code===s.code;
      if(here){c.fillStyle='#f3c455';c.fillRect(125,y-14,364,28)}
      c.fillStyle='#142841';c.font=(here?'bold ':'')+'23px Arial';c.fillText(s.name,139,y+8);
      c.font='bold 19px Arial';c.fillText(s.code,35,y+7);
      c.fillStyle=here?'#ebad22':west?westColor():isPriuk?'#b32873':isLoop?'#146fab':'#91222c';c.beginPath();c.arc(114,y,here?12:7,0,pi*2);c.fill();
      if(west?i===0:i===(isLoop?13:7)){c.fillStyle='#1877a3';c.fillRect(283,y-3,229,7)}
    });
  });
}

// Illustrated cards are non-commercial neighbourhood motifs drawn in canvas.
const posters=['Kota Tua','Ruang Kota','Rimbun','Kopi Sore','Senja'].map((title,i)=>canvasTexture(384,576,c=>{
  const rand=random(i*431+92);
  c.fillStyle=['#c75936','#14566b','#276653','#8c3832','#283757'][i];c.fillRect(0,0,384,576);
  c.fillStyle='#f7c663';c.beginPath();c.arc(266,260,98,0,2*pi);c.fill();
  c.fillStyle='#fff2d7';c.font='italic bold 63px Georgia';c.fillText(title,27,94,340);
  c.font='bold 18px Arial';c.fillText(['J A K A R T A','S E L A S A   S O R E','K A M P U S   H I J A U','S E D U H   L O K A L','K O T A   D E P O K'][i],32,135);
  for(let j=0;j<3;j++){
    c.fillStyle=['#eb9952','#477471','#142f43'][j];
    for(let k=-1;k<14;k++){
      const h=rand()*103+210-j*49,x=k*34;
      if(i===2){c.beginPath();c.arc(x,554-h,53,0,2*pi);c.fill()}
      else {c.fillRect(x,530-h,31,183);c.fillRect(x+9,520-h,15,21)}
      c.fillRect(x,573-h,40,h);
    }
  }
  c.fillStyle='#f2d7ab';c.font='bold 21px Arial';c.fillText('JELAJAH   /   0'+(i+1),26,541);
}));
export function destination(stop:Stop,side:number,label:string){
  const gmr=stop.code==='B06';
  const towardCity=side<0&&stop.code!=='B01'&&!(stop.code==='B21'&&label.includes('4'))&&!(stop.code==='B20'&&label.includes('3'));
  const express=stop.code==='C21'&&/^[1-4]/.test(label);
  const tracks=label.split('|').map(Number);
  const otherLine=stop.code==='T09'&&tracks.every(n=>n<=2)?'KA Bandara':
    stop.code==='T01'&&!tracks.includes(5)?tracks.includes(3)?'KA Bandara':'Lin Cikarang':
    stop.code==='R01'&&tracks.every(n=>n<=2)?'Lin Cikarang':'';
  const end=otherLine?otherLine:west?(stop===stops.at(-1)||towardCity&&stop!==stops[0]?stops[0]:stops.at(-1)!).name:isPriuk?(stop.code==='TP01'||!towardCity&&stop.code!=='TP05'?'Tanjung Priuk':'Jakarta Kota'):express?'KA Jarak Jauh':isLoop?loopDestination(stop,side>0):gmr?'Kereta antarkota':towardCity?'Jakarta Kota':stop===stops.at(-1)?'Peron kedatangan':stop.z>=stops[20].z?stops.at(-1)!.name:stop.code==='B21'?'Bogor • Nambo':'Depok • '+stops.at(-1)!.name;
  return canvasTexture(768,186,c=>{
    c.fillStyle='#13273e';c.fillRect(0,0,768,186);
    c.fillStyle='#f6c455';c.font='bold 74px Arial';c.textAlign='center';c.fillText(label,112,105,194);
    c.font='bold 23px Arial';c.fillText('JALUR',112,145);
    c.fillStyle='#94a0a8';c.fillRect(227,31,2,126);
    c.fillStyle='#fff7e8';c.font='bold 57px Arial';c.textAlign='left';c.fillText(end,260,89,483);
    c.fillStyle='#c6d5d8';c.font='27px Arial';c.fillText(otherLine?'Transit   /   Transfer':west?'Commuter Line   /   '+lineName():express?'Kereta Api Indonesia':isPriuk?'Commuter Line   /   Lin Tanjung Priuk':isLoop?'Commuter Line   /   Lin Cikarang':gmr?'Keberangkatan':'Commuter Line   /   Lin Bogor',263,142,476);
  });
}
function mapCase(m:Model,x:number,z:number,map:T.Texture,ad:T.Texture){
  shade(m,x,z,1.73,.61);
  for(const d of [-.483,.483]){
    m.box(inox,[x+d,1.054,z],[.065,2.096,.088]);
    m.box(frame,[x+d,.055,z],[.163,.108,.257],2);
  }
  m.box(enamel,[x,1.366,z],[.951,1.367,.126]);
  m.box(white,[x,2.086,z],[1.036,.064,.171],2);
  for(const s of [-1,1])m.sign(s===1?map:ad,[x,1.366,z+s*.068],[.884,1.259],s>0?0:pi,true);
}
function vending(m:Model,x:number,z:number,ad:T.Texture){
  shade(m,x,z,1.98,1.34);
  m.box(rubber,[x,.101,z],[1.01,.18,.712]);
  m.box(white,[x,1.123,z],[1.117,1.966,.753]);
  m.box(enamel,[x,1.13,z+.387],[1.088,1.877,.071]);
  m.sign(products,[x-.089,1.411,z+.43],[.826,1.112],0,true);
  for(let i=0;i<5;i++){
    m.box(inox,[x-.089,.86+i*.276,z+.444],[.849,.025,.062],2);
    m.box(lit,[x-.089,.879+i*.276,z+.477],[.823,.011,.018],0);
  }
  m.box(rubber,[x+.428,1.381,z+.441],[.164,.654,.093],2);
  m.box(lit,[x+.428,1.57,z+.494],[.118,.073,.012],0);
  for(let i=0;i<3;i++)for(let j=0;j<4;j++)
    m.box(inox,[x+.39+i*.039,1.461-j*.046,z+.49],[.03,.03,.014],2);
  m.box(rubber,[x,.542,z+.427],[.832,.259,.047]);
  m.box(inox,[x,.598,z+.467],[.778,.074,.057],2);
  for(const s of [-1,1])m.sign(ad,[x+s*.565,1.298,z],[.717,1.091],s*pi/2);
  m.sign(ad,[x,1.184,z-.385],[.966,1.469],pi);
  for(let j=0;j<5;j++)m.box(frame,[x,.294+.031*j,z-.385],[.806,.013,.021],2);
}
function recycle(m:Model,x:number,z:number){
  shade(m,x,z,1.81,.92);
  m.box(rubber,[x,.091,z],[1.167,.15,.405],2);
  for(let i=0;i<3;i++){
    const px=x+(i-1)*.39;
    m.box(inox,[px,.48,z],[.378,.711,.414]);
    m.box(bins[i],[px,.91,z],[.388,.216,.429]);
    m.box(inox,[px,1.018,z],[.392,.037,.441],2);
    for(const side of [-1,1]){
      m.box(rubber,[px,.907,z+side*.221],[.278,.103,.018],2);
      m.box(white,[px,.965,z+side*.233],[.306,.017,.037],2);
      m.sign(labels[i],[px,.528,z+side*.211],[.253,.249],side>0?0:pi);
    }
  }
}
function seats(m:Model,x:number,z:number,s:number,red:boolean){
  const seat=red?vermilion:inox;
  m.box(frame,[x,.386,z],[.083,.075,2.163],2);
  shade(m,x,z,1.126,3.296);
  for(const dz of [-.822,.822]){
    m.box(frame,[x,.216,z+dz],[.077,.421,.102]);
    m.box(inox,[x,.044,z+dz],[.548,.076,.091]);
  }
  for(let j=0;j<4;j++){
    const p=z+(j-1.5)*.536;
    for(let k=0;k<4;k++)m.box(seat,[x+s*(.203-k*.122),.476,p],[.108,.051,.502],2);
    for(let k=0;k<4;k++)m.box(seat,[x-s*(.202+k*.019),.577+k*.105,p],[.055,.089,.496],2,[0,0,s*.18]);
    m.beam(frame,[x,.389,p],[x-s*.326,.96,p],.041,.045,2);
  }
  for(const dz of [-1.06,0,1.06]){
    m.box(inox,[x,.687,z+dz],[.431,.042,.035],2);
    for(const k of [-.191,.191])m.box(frame,[x+k,.564,z+dz],[.035,.244,.038],2);
  }
}
const clockFace=new T.MeshBasicMaterial({map:clock,transparent:true,alphaTest:.48});
function fixture(m:Model,x:number,z:number,s:number,y:number,round:boolean,idx:number){
  shade(m,x,z,round?1.48:1.13,round?1.48:1.13);
  const w=round ? 0.374:.213;
  for(const d of [-1,1]){
    m.box(inox,[x+d*(round ? 0.183:.119),1.335,z+.124],[.035,2.417,.036],2);
    if(!round)for(const f of [-1,1])m.box(inox,[x+.151*d,.328,z+.142*f],[.039,.043,.04],2);
    if(round&&d===1)m.cylinder(frame,[x,.455,z],.728,.05);
  }
  m.box(frame,[x,2.545,z],[.478,.071,.47],2);
  if(idx%2===1){
    m.box(white,[x+s*w,1.345,z],[.182,.493,.264],2);
    m.box(vermilion,[x+s*(w+.097),1.353,z],[.042,.341,.222],2);
    m.box(white,[x+s*(w+.125),1.349,z],[.022,.121,.123],2);
    m.box(inox,[x+s*(w-.035),1.942,z],[.034,1.188,.035],2);
  }
  if(idx%4===0){
    const h=y-.831;
    m.box(frame,[x,h,z],[1.396,.072,.093],2);
    m.box(enamel,[x+s*.618,h-.133,z],[.257,.343,.224],2);
    for(let j=0;j<6;j++)m.box(rubber,[x+s*.618,h-.026-j*.043,z+.12],[.216,.018,.027],2);
  }
  if(idx%5===3){
    const px=x-s*.804;
    m.box(frame,[px,(y+2.796)/2,z+.016],[.048,y-2.796,.052],2);
    m.cylinder(enamel,[px,2.73,z],.616,.141,[pi/2,0,0]);
    for(const f of [-1,1])m.plane(clockFace,[px,2.73,z+f*.076],[.577,.577],[0,f>0?0:pi,0]);
  }
}
const clockWarning=canvasTexture(448,100,c=>{
  c.fillStyle='#14233b';c.fillRect(0,0,448,100);c.fillStyle='#ffc653';
  c.font='bold 58px Arial';c.fillText('↑  Keluar',24,72);
  c.fillStyle='#eee';c.font='32px Arial';c.fillText('Exit',345,69);
});
export function concourse(m:Model,stop:Stop,compact:boolean){
  const n=west?70+Number(stop.code.slice(1)):isPriuk?60+Number(stop.code.slice(2)):isLoop?30+Number(stop.code.slice(1)):Number(stop.code.slice(1)),map=diagram(stop),crowd=passengers(m);
  const art=posters[n===1?0:n<=8?1:n===17||n===18?2:n>=19?4:3];
  const randomize=random(1859+n*761);
  const walk=(x:number,z:number,f:number,staff=false)=>{
    let style=Math.floor(randomize()*7);
    if(style===6)style=7;
    crowd.add(staff?6:style,x,z,f*pi/2+(randomize()-.5)*1.273,staff?1:.892+randomize()*.128);
    shade(m,x,z,.867,.789);
  };
  function dress(x:number,s:number,y:number,z:number,idx:number,span:number,island:boolean){
    const d=z-stop.z;
    const elevated=n>=2&&n<=8;
    const inOffice=(n===10||n===16&&s>0||n===17&&s<0)&&d>-86&&d< -56;
    if(!inOffice)fixture(m,x,z,s,y,elevated,idx);
    const next=z+span*.5;
    // Alternating fixtures leave an open corridor on both sides of each bay.
    const bay=(idx+(x>8?3:0)+(n===1?0:n%6))%8;
    const spaced=span>6.1;
    if(!inOffice){
      if(bay===0||bay===4)seats(m,x,next,s,n===18||n===10);
      if(bay===1||bay===5){
        mapCase(m,x,z+1.404,map,art);
        recycle(m,x,z+2.084);
      }
      if(bay===3&&spaced&&n!==13)vending(m,x,next,art);
      if(bay===6){
        for(const f of [-1,1]){
          m.box(frame,[x+f*.799,(y+2.89)/2,next],[.038,y-2.89,.042],2);
          m.sign(n%2===0?warning:clockWarning,[x,2.89,next+f*.051],[2.243,.406],f>0?0:pi,true);
        }
        m.box(frame,[x,2.89,next],[2.285,.435,.094],2);
      }
      const busy=west?['R01','R02','R03','R06','R08','R09','R12','R20','T01','T09','T11'].includes(stop.code):isLoop?['C10','C13','C15','C21','C26','C12'].includes(stop.code):n===1||n===5||n===6||n===10||n===11||n===14||n===19||n===20||n===22||n===25;
      if((idx%2===0||busy)&&d<28&&d>-158){
        const pos=next+(randomize()-.5)*1.43;
        walk(x+s*(.909+randomize()*.42),pos,s,idx===22&&s===1);
        if(busy&&idx%3===0&&!compact)walk(x+s*1.16,pos+.916,s);
        if(!compact&&island&&idx%3===1)walk(x-s*1.221,next-.428,-s);
      }
    }
    // Suspended wiring tray with transverse rungs, ballast and twin tubes.
    const px=x+s*1.239,h=y-.402;
    m.box(frame,[px,h,z+1.704],[.243,.078,3.091],2);
    for(const f of [-1,1]){
      m.box(inox,[px+f*.112,h-.047,z+1.703],[.024,.064,3.084],2);
      m.box(lit,[px+f*.057,h-.085,z+1.699],[.033,.027,2.948],0);
      m.box(frame,[x-s*.639+f*.149,y-.423,next],[.038,.077,span+.036],2);
    }
    m.box(rubber,[x-s*.64,y-.427,next],[.171,.046,span+.035],2);
    if(!compact)for(let i=0;i<14;i++)
      m.box(inox,[x-s*.64,y-.468,z+i*span/14],[.351,.026,.052],2);
    if(!elevated&&n!==1){
      for(const f of [-1,1])m.sign(tape,[x,2.393,z+f*.164],[.226,.119],f>0?0:pi);
    }
  }
  function details(x:number,s:number,lo:number,hi:number,island:boolean){
    const z=stop.z;
    for(let a=lo;a<hi-2.6;a+=2.98){
      m.box(riser,[x+s*2.667,-.391,z+a+1.489],[.039,.364,2.962],2);
      m.box(drain,[x+s*2.678,-.199,z+a+1.489],[.053,.071,2.972],2);
      if(Math.abs(x-trainX)<9){
        for(const h of [-.286,-.496])m.box(inox,[x+s*2.697,h,z+a+.13],[.031,.039,.058],2);
      }
    }
    if(Math.abs(x-trainX)>9){
      // Far islands are visible through the carriage and from the reverse cab.
      if(!compact&&(!island||s===1)){
        for(const a of [-143,-69,-32,27]){
          walk(x+s*1.27,z+a+randomize()*3,s);
          if(island)walk(x-s*1.16,z+a+1+randomize()*3,-s);
        }
      }
      return;
    }
    const dir=x+s*4.35>trainX+1?-1:1;
    if(n!==9&&n!==6){
      const end=marker(stop,1);
      // Staff face the train. Leave a clear strip at the door centre.
      if(dir>0){
        walk(x+s*.53,end-1.62,s,true);
        walk(x+s*1.57,end-3.66,s);
        if(!compact&&n%3!==1)walk(x+s*.9,end-4.04,s);
        if(n!==1)walk(x+s*1.52,end-8.31,s);
      }else{
        walk(x+s*1.29,end-2.84,s);
        if(!compact)walk(x+s*.93,end-4.08,s);
        walk(x+s*1.47,z-151.18,s,true);
      }
    }
    for(let car=0;car<8;car++)for(const offset of [2.676,7.331,12.219,16.874]){
      const pos=(n===9?z:marker(stop,dir))-dir*(car*19.89+offset);
      for(const dir of [-1,1]){
        const j=pos+dir*.929;
        m.box(white,[x+s*1.676,.013,j],[.739,.015,.055],2);
        m.box(white,[x+s*1.343,.013,j+dir*.137],[.056,.015,.297],2);
        m.plane(boarding,[x+s*1.694,.024,j+dir*.279],[.427,.251],[-pi/2,0,-s*pi/2]);
      }
    }
    if(!island)for(let a=lo+7;a<hi-9;a+=31.78){
      const p=x-s*2.296,az=z+a;
      if(n>=2&&n<=8&&n!==6){
        m.box(frame,[p,1.184,az],[.094,1.434,2.623],2);
        for(let i=0;i<3;i++)m.sign(posters[(n+i+Math.abs(Math.round(a)))%5],
          [p+s*.057,1.182,az+(i-1)*.844],[.801,1.294],s*pi/2);
      }
    }
  }
  return {dress,details,finish:crowd.finish};
}
