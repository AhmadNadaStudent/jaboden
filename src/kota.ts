import * as T from 'three';
import {occupiedByOther,reserved} from './clearance';
import {Model,paint,random,canvasTexture} from './model';
import {trainX,northJoin} from './line';
import {parallelX} from './layout';
import {pose} from './geometry';
import {foliage} from './details';

const steel=paint(0x696966,.51,.34),charcoal=paint(0x252a2e),concrete=paint(0x928c80);
const white=paint(0xdeddd2),ochre=paint(0xe6ac34),red=paint(0xb82531),brick=paint(0x994e34);
const silver=paint(0xb4b5b1,.42,.35),glass=paint(0x33444a,.25,.29),jade=paint(0x447166);
const navy=paint(0x163254),asphalt=paint(0x4c4e50),orange=paint(0xe07428);
const lit=new T.MeshBasicMaterial({color:0xffebbc});
const sigGreen=new T.MeshBasicMaterial({color:0x4ce680});
const kalogBanner=canvasTexture(768,128,c=>{
  c.fillStyle='#143257';c.fillRect(0,0,768,128);
  c.fillStyle='#e57724';c.fillRect(0,110,768,18);
  c.fillStyle='#ffffff';c.font='bold 62px Arial';c.textAlign='center';
  c.fillText('KAI LOGISTIK  •  JAKK',384,82,720);
});
type Alignment=(z:number)=>number;

// Side glazing, the door leaves and the steel fluting share one panel per car.
const sidePanel=canvasTexture(2048,256,c=>{
  c.fillStyle='#bdbfbb';c.fillRect(0,0,2048,256);
  for(let y=203;y<256;y+=8){
    c.fillStyle='#848786';c.fillRect(0,y,2048,4);
    c.fillStyle='#e0dfd9';c.fillRect(0,y+4,2048,2);
  }
  c.fillStyle='#b62232';
  for(const [y,h] of [[12,8],[150,5],[159,31]])c.fillRect(0,y,2048,h);
  const window=(x:number,w:number)=>{
    c.fillStyle='#24282a';c.fillRect(x,39,w,98);
    c.fillStyle='#445459';c.fillRect(x+5,44,w-10,88);
    c.fillStyle='#8a988b';c.fillRect(x+5,51,w-10,14);
    c.fillStyle='#e4d7ab';c.fillRect(x+8,54,w-16,3);
    for(let i=x+23;i<x+w-10;i+=34){
      c.fillStyle='#bdbcab';c.fillRect(i,48,2,84);
      c.fillRect(i-6,69,12,3);
    }
    c.fillStyle='#283c43';c.fillRect(x+5,111,w-10,21);
  };
  for(let i=0;i<4;i++){
    const x=264+507*i;
    c.strokeStyle='#575a5c';c.lineWidth=4;c.strokeRect(x-76,31,152,220);
    c.fillStyle='#cc8837';c.fillRect(x-3,33,6,218);
    for(const s of [-1,1])window(x+36*s-23,46);
    if(i<3)for(let j=0;j<2;j++)window(x+103+j*153,148);
  }
  window(35,106);window(1902,106);
});

function parkedCars(stock:Model,path:Alignment,start:number,count:number){
  const axle=(z:number)=>new T.Vector3(path(z)-trainX,0,0).applyMatrix4(pose(z));
  const up=new T.Vector3(0,1,0);
  // Use the same two rail contact points as the live train, with lighter
  // bodies for stock seen from the other side of the yard.
  for(let car=0;car<count;car++){
    const center=start+9.83+car*20;
    const a=axle(center-7.045),b=axle(center+7.045);
    stock.frame=new T.Matrix4().lookAt(b,a,up).setPosition(a.lerp(b,.5));
    stock.box(silver,[0,1.39,0],[2.795,2.55,19.66]);
    stock.box(steel,[0,2.747,0],[2.56,.167,19.64],2);
    stock.box(steel,[0,3.015,0],[1.987,.467,4.73],2);
    stock.box(silver,[0,3.27,0],[2.025,.086,4.82],2);
    stock.box(charcoal,[0,.041,0],[2.61,.286,19.64],2);
    stock.box(steel,[0,-.26,0],[2.246,.387,8.86],2);
    if(car)stock.box(charcoal,[0,1.21,-10],[1.704,2.329,.39],2);
    for(const side of [-1,1]){
      stock.sign(sidePanel,[side*1.403,1.396,0],[19.61,2.5],side*Math.PI/2);
      stock.box(charcoal,[0,-.303,side*7.045],[2.14,.496,3.363],2);
      stock.box(charcoal,[side,3.042,0],[.05,.28,4.04],2);
      if(car%3===1){
        stock.beam(charcoal,[side*.448,2.856,4.69],[side*.448,4.47,6.28],.069);
        stock.beam(charcoal,[side*.448,4.47,6.28],[side*.448,6.08,4.69],.067);
      }
    }
    if(car%3===1)stock.box(steel,[0,6.088,4.69],[1.88,.07,.23],2);
    if(car!==0&&car!==count-1)continue;
    const dir=car===0?-1:1;
    const front=(d:number)=>dir*(9.83+d);
    stock.box(charcoal,[0,1.815,front(.013)],[2.74,1.707,.048],2);
    stock.box(red,[0,.745,front(.02)],[2.78,.48,.056],2);
    stock.box(white,[0,.47,front(.02)],[2.78,.076,.054],2);
    stock.box(ochre,[0,2.492,front(.05)],[.622,.102,.041],2);
    stock.box(charcoal,[0,.045,front(.147)],[.446,.285,.507],2);
    for(const side of [-1,1]){
      stock.box(glass,[side*.638,1.893,front(.047)],[1.225,1.014,.04],2);
      stock.box(red,[side*.856,-.008,front(.044)],[1.016,.662,.093],2);
      stock.cylinder(white,[side*1.066,1.166,front(.078)],.203,.091,[Math.PI/2,0,0]);
      stock.cylinder(red,[side*.813,1.166,front(.078)],.128,.092,[Math.PI/2,0,0]);
      stock.beam(steel,[side*.346,1.436,front(.084)],[side*.86,2.14,front(.084)],.034);
    }
  }
}

function mast(m:Model,x:number,z:number,tower=false){
  const top=tower?13.7:7.19;
  m.box(concrete,[x,-.33,z],[.628,1.386,.652],2);
  for(const side of [-1,1]){
    m.box(steel,[x+side*.163,(top+.22)/2,z],[.079,top-.2,.229]);
    m.box(ochre,[x+side*.165,.996,z],[.086,.64,.242],2);
    if(!tower)m.beam(steel,[x,top-1.82,z],[x+side*1.75,top,z],.112);
  }
  for(let k=0;k<(tower?17:9);k++)m.beam(steel,[x+(k%2 ? .16:-.16),.39+k*.78,z],
    [x+(k%2 ? -.16:.16),1.17+k*.78,z],.047,.054,2);
  if(!tower)return;
  m.box(charcoal,[x,top,z],[2.35,.146,1.07],2);
  for(let i=-1;i<=1;i++){
    m.box(steel,[x+i*.717,top+.411,z],[.66,.675,.49],2);
    for(const s of [-1,1])m.box(lit,[x+i*.717,top+.392,z+s*.259],[.551,.49,.055],2,[s*.28,0,0]);
  }
}

function hut(m:Model,x:number,z:number){
  m.box(concrete,[x,-.48,z],[5.45,1.098,8.87],2);
  m.box(white,[x,1.838,z],[4.673,3.54,8.035]);
  m.box(jade,[x,.48,z],[4.714,.87,8.132],2);
  for(const s of [-1,1]){
    m.box(brick,[x+s*1.429,4.064,z],[3.094,.198,9.05],3,[0,0,-s*.31]);
    m.box(steel,[x+s*2.68,3.39,z],[.11,.16,9.111],2);
    m.box(glass,[x,2.08,z+s*4.053],[4.14,1.58,.093],2);
    for(const dx of [-1.44,-.72,0,.72,1.44])m.box(white,[x+dx,2.08,z+s*4.126],[.088,1.62,.1],2);
    for(let k=-2;k<=2;k++){
      m.box(glass,[x+s*2.347,2.08,z+k*1.39],[.107,1.58,1.294],2);
      m.box(steel,[x+s*2.356,2.4,z+k*1.39],[.126,.076,1.297],2);
    }
  }
}

export function kotaYard(m:Model,z:number,paths:Map<number,Alignment>){
  const rng=random(202611),stock=new Model();
  // The two Bogor running lines (0, 1) and the Priuk through pair (3, 4)
  // remain clear for scheduled services. Platform furniture already adds a consist on siding 5.
  for(const [i,offset,n] of [[2,-148,8],[6,-167,8],[7,-155,8],[8,-140,8],[9,55,8]]){
    parkedCars(stock,paths.get(i)!,z+offset,n);
  }
  // Rigid cars have already been projected onto the line. Keep their
  // batches inside a separate group so bend() only warps the ground.
  m.root.add(stock.finish());

  // Service paths, drains, cable boxes and dwarf shunting signals on the station approach.
  for(let d=54;d<260;d+=3){
    const v=z+d;
    m.box(concrete,[1.47,-.943,v],[1.6,.217,2.96],2);
    m.box(steel,[.463,-.979,v],[.373,.148,3.02],2);
    for(const x of [.255,.663,2.32])m.box(concrete,[x,-.872,v],[.093,.147,3.02],2);
    if(d%24===0){
      m.box(concrete,[1.059,-.669,v],[.879,.624,.744],2);
      m.box(steel,[1.059,.121,v],[.705,1.12,.619],2);
      m.box(white,[1.059,.706,v],[.773,.087,.732],2);
      m.box(ochre,[1.059,.257,v-.316],[.393,.203,.041],2);
    }
    if(d%9===0){
      const x=parallelX(v)+2.25;
      if(d<102||d>217){
        m.box(steel,[x,-.559,v],[.173,.933,.191],2);
        m.box(white,[x,-.042,v],[.31,.262,.266],2);
        m.box(red,[x,.067,v],[.325,.088,.273],2);
      }
    }
    for(let j=0;j<3;j++){
      const x=j===0?-1.1:j===1&&d>201?14.2:31.3;
      if(x>20&&d<249)continue;
      const h=.26+rng()*(j===1 ? .69:1.21);
      for(let f=0;f<3;f++)m.plane(foliage[Math.floor(rng()*foliage.length)],
        [x+rng()-.5,-1+h*.4,v+rng()*2],[2.31,h],[0,rng()*3.14,0]);
    }
  }

  // Yard signal masts & dwarf shunting signals in the Jakarta Kota throat.
  for(const [x,d] of [[16.4,86],[36.2,118],[46.8,142],[62.5,112],[69.2,168]]){
    const v=z+d;
    if(occupiedByOther(false,v,x,1.2,1.2,-1,6.5))continue;
    m.box(concrete,[x,-.45,v],[.52,.9,.52],2);
    m.box(steel,[x,2.4,v],[.16,5.2,.16],2);
    m.box(charcoal,[x,4.7,v],[.42,1.18,.34],2);
    m.box(sigGreen,[x,4.96,v-.18],[.18,.18,.04],0);
    m.box(ochre,[x,4.66,v-.18],[.18,.18,.04],0);
    m.box(red,[x,4.36,v-.18],[.18,.18,.04],0);
  }
  for(const [x,d] of [[21.7,90],[30,202],[46.63,79],[56,225],[68.5,134],[14.2,164]]){
    if(!occupiedByOther(false,z+d,x,1.5,1.5,-1,14))mast(m,x,z+d,true);
  }
  for(const [x,d] of [[25,209],[57,232],[41.5,158]]){
    if(!occupiedByOther(false,z+d,x,3.2,4.8,-1,5))hut(m,x,z+d);
  }

  // KAI Logistik / KALog Express Jakarta Kota warehouse & loading bay (south side).
  for(const d of [84,142]){
    const x=-21.5,v=z+d;
    if(!reserved(false,v,x,9.5,24)&&!occupiedByOther(false,v,x,9.5,24,-1,10)){
      m.box(asphalt,[x+10.5,-1.28,v],[7.5,.32,46],0);
      m.box(white,[x,2.9,v],[15,8.2,44],2);
      m.box(navy,[x+7.55,6.1,v],[.2,1.3,44],2);
      m.box(orange,[x+7.58,5.3,v],[.22,.35,44],2);
      m.box(silver,[x-3.9,7.6,v],[8.2,.24,45],3,[0,0,.16]);
      m.box(silver,[x+3.9,7.6,v],[8.2,.24,45],3,[0,0,-.16]);
      m.sign(kalogBanner,[x+7.7,6.1,v],[12.5,2.05],Math.PI/2,true);
      for(let k=-16;k<=16;k+=8){
        m.box(charcoal,[x+7.56,1.1,v+k],[.16,3.6,4.2],2);
        m.box(silver,[x+8.6,3.2,v+k],[2.6,.18,5.1],2);
        // Parked delivery box trucks & shipping containers at the loading dock.
        const cMat=[orange,navy,red,jade][Math.abs(k/8)%4];
        m.box(cMat,[x+10.8,.35,v+k+1.8],[2.4,2.55,5.6],2);
        m.box(white,[x+10.8,-.05,v+k-1.9],[2.25,1.8,1.8],2);
        m.box(glass,[x+10.8,.32,v+k-2.82],[2,.78,.08],2);
      }
    }
  }

  // South side urban backdrop: Pinangsia & Jl. Mangga Dua Raya boulevard, heritage shophouses & mid-rises.
  for(let d=-160;d<=320;d+=18){
    const v=z+d;
    // Jl. Mangga Dua Raya / Pinangsia access road along south side.
    if(!reserved(false,v,-35,6.2,9.2)){
      m.box(asphalt,[-35,-1.32,v],[11,.3,18.2],0);
      m.box(white,[-35,-1.15,v],[.14,.02,6.2],0);
    }
    // Second row of varied ruko & Kota Tua commercial blocks south of the road.
    const x=-50-rng()*6,h=8+rng()*14;
    if(!reserved(false,v,x,9.5,9)&&!occupiedByOther(false,v,x,9.5,9,-1,h+4)){
      const mat=[white,concrete,silver][Math.floor(rng()*3)];
      m.box(mat,[x,h*.5-1.2,v],[14,h,16],2);
      m.box(rng()<.55?brick:steel,[x,h-1.05,v],[14.8,.55,16.6],2);
      for(let y=1.4;y<h-2.2;y+=3.1){
        m.box(glass,[x+7.06,y,v],[.14,1.5,13.6],2);
        m.box(white,[x+7.18,y-.85,v],[.45,.18,14.2],2);
      }
      if(d%36===0){
        // Pitched colonial terracotta roof & parapet accent.
        for(const s of [-1,1])m.box(brick,[x+s*3.6,h+.15,v],[7.8,.25,16.8],2,[0,0,-s*.24]);
      }
    }
  }
  for(const [x,d] of [[-17,225],[-20,298],[-42,105],[-44,210],[-46,305]]){
    const h=15+rng()*18;
    if(reserved(false,z+d,x,8.2,8.8)||occupiedByOther(false,z+d,x,8.2,8.8,-1,h+3))continue;
    m.box(concrete,[x,h*.5-1,z+d],[14,h,16],2);
    m.box(white,[x,h-1,z+d],[14.6,.58,16.5],2);
    m.box(steel,[x+2,h,z+d],[5.4,2.1,6.2],2);
    for(let y=h-3;y>1;y-=3.111)for(const side of [-1,1]){
      m.box(glass,[x+side*7.04,y,z+d],[.12,1.534,14.6],2);
      m.box(glass,[x,y,z+d+side*8.04],[12.6,1.534,.12],2);
      m.box(white,[x,y-1,z+d+side*8.2],[13.2,.167,.68],2);
    }
    for(let j=-5;j<=5;j+=2.5)for(const side of [-1,1])
      m.box(white,[x+j,h*.5-1,z+d+side*8.12],[.227,h,.241],2);
  }

  // North side (Kota Tua / Jl. Kemukus / Jl. Kampung Bandan): populate the previously bare north flank.
  for(let d=-168;d<=232;d+=18){
    const v=z+d;
    // Roadside lane & trees outside the north yard wall.
    const rdX=97;
    if(!reserved(false,v,rdX,6,9.2)&&!occupiedByOther(false,v,rdX,6,9.2,-1,4)){
      m.box(asphalt,[rdX,-1.32,v],[10.4,.3,18.2],0);
      m.box(white,[rdX,-1.15,v],[.14,.02,5.8],0);
      if(d%36===0&&!reserved(false,v,rdX-6,2.2,4)){
        const th=4.2+rng()*3.4;
        m.box(steel,[rdX-6,th*.5-1.2,v],[.3,th,.3],0);
        for(let j=0;j<6;j++)m.plane(foliage[j%foliage.length],[rdX-6+rng()*2-1,th-1+rng()*1.6,v+rng()*3-1.5],[4.6,4.4],[j*.28,rng()*3.14,0]);
      }
    }
    // Row 1: Kota Tua heritage offices & Mangga Dua ruko facing the yard.
    const bx=112+rng()*4,h=8+rng()*12;
    if(!reserved(false,v,bx,9.5,9)&&!occupiedByOther(false,v,bx,9.5,9,-1,h+4)){
      const heritage=d<20;
      m.box(heritage?white:concrete,[bx,h*.5-1.2,v],[14,h,16],2);
      if(heritage){
        for(const s of [-1,1])m.box(brick,[bx+s*3.6,h-.1,v],[7.8,.28,16.8],2,[0,0,-s*.26]);
        m.box(jade,[bx-7.05,.6,v],[.16,2.2,15.6],2);
      }else{
        m.box(rng()<.5?brick:steel,[bx,h-1.05,v],[14.6,.5,16.6],2);
        m.box(rng()<.5?navy:orange,[bx-7.08,2.2,v],[.24,.6,15],2);
      }
      for(let y=2.2;y<h-2.1;y+=3.1){
        m.box(glass,[bx-7.06,y,v],[.14,1.55,13.6],2);
        m.box(white,[bx-7.18,y-.85,v],[.42,.16,14.2],2);
      }
    }
    // Row 2: taller background Kota Tua / Ancol skyline blocks on the far north.
    if(d%36===0){
      const tx=136+rng()*10,th=16+rng()*22;
      if(!reserved(false,v,tx,12,13)&&!occupiedByOther(false,v,tx,12,13,-1,th+3)){
        m.box(rng()<.5?concrete:silver,[tx,th*.5-1.2,v],[19,th,21],2);
        m.box(white,[tx,th-1.1,v],[19.6,.55,21.6],2);
        for(let y=2;y<th-2.5;y+=3.4){
          m.box(glass,[tx-9.55,y,v],[.14,1.65,18.5],2);
          m.box(glass,[tx,y,v-10.55],[16.8,1.65,.14],2);
        }
      }
    }
  }

  // Keep gantry columns out of the paths of every converging siding.
  for(let v=Math.floor((z+252-northJoin)/18)*18+northJoin;v>z+62;v-=18){
    const d=v-z;
    const used=[trainX,parallelX(v)];
    for(const [i,path] of paths)used.push(path(v));
    for(const [lo,hi] of [[12,22],[28,41],[49,62],[71,81]]){
      if(hi>78&&d<205)continue;
      for(let x=lo;x<hi;x+=.5){
        if(used.some(at=>Math.abs(at-x)<2.86))continue;
        if(d<185&&x<parallelX(v))continue;
        if(x>=22&&x<=29&&Math.abs(209-d)<6)continue;
        if(occupiedByOther(false,v,x,1.5,1.5,-1,8))continue;
        mast(m,x,v);
        break;
      }
    }
  }
}
