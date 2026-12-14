import * as T from 'three';
import {Model,paint,random,canvasTexture} from './model';
import {trainX,northJoin} from './line';
import {parallelX} from './layout';
import {pose} from './geometry';
import {foliage} from './details';

const steel=paint(0x696966,.51,.34),charcoal=paint(0x252a2e),concrete=paint(0x928c80);
const white=paint(0xdeddd2),ochre=paint(0xe6ac34),red=paint(0xb82531),brick=paint(0x994e34);
const silver=paint(0xb4b5b1,.42,.35),glass=paint(0x33444a,.25,.29),jade=paint(0x447166);
const lit=new T.MeshBasicMaterial({color:0xffebbc});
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
  // The two running lines (0 and 1) remain available to scheduled services.
  for(const [i,offset,n] of [[2,-148,8],[6,-167,8],[3,107,8],[4,299,8],[9,99,8]]){
    parkedCars(stock,paths.get(i)!,z+offset,n);
  }
  // Rigid cars have already been projected onto the line. Keep their
  // batches inside a separate group so bend() only warps the ground.
  m.root.add(stock.finish());

  // Service paths, drains and cable boxes on the station approach.
  for(let d=54;d<495;d+=3){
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

  for(const [x,d] of [[21.7,90],[30,202],[24,325],[13.8,395],[46.63,79],[56,275],[33,456]]){
    mast(m,x,z+d,true);
  }
  for(const [x,d] of [[25,209],[26,363],[20,438],[57,294]])hut(m,x,z+d);
  for(const [x,d] of [[-17,113],[-16,211],[62,313],[75,397],[59,455],[-21,298],[32,412],[27,483]]){
    const h=13+rng()*16;
    m.box(concrete,[x,h*.5-1,z+d],[13,h,15],2);
    m.box(white,[x,h-1,z+d],[13.52,.58,15.39],2);
    m.box(steel,[x+2,h,z+d],[5.272,2.11,6.21],2);
    for(let y=h-3;y>1;y-=3.111)for(const side of [-1,1]){
      m.box(glass,[x+side*6.526,y,z+d],[.12,1.534,13.91],2);
      m.box(glass,[x,y,z+d+side*7.526],[11.85,1.534,.12],2);
      m.box(white,[x,y-1,z+d+side*7.686],[12.41,.167,.68],2);
    }
    for(let j=-5;j<=5;j+=2.5)for(const side of [-1,1])
      m.box(white,[x+j,h*.5-1,z+d+side*7.622],[.227,h,.241],2);
  }
  for(let d=218;d<481;d+=8){
    const x=34+3*Math.cos(d/37),v=z+d,h=3+rng()*6;
    m.box(steel,[x,h/2-1,v],[.351,h,.354],2);
    for(let j=0;j<10;j++)m.plane(foliage[Math.floor(rng()*foliage.length)],
      [x+rng()*3-1.5,h-1+rng()*2,v+rng()*5-2.5],[6.19,6.43],[rng()*.55,rng()*Math.PI,0]);
  }

  // Keep gantry columns out of the paths of every converging siding.
  for(let v=Math.floor((z+490-northJoin)/18)*18+northJoin;v>z+62;v-=18){
    const d=v-z;
    const occupied=[trainX,parallelX(v)];
    for(const [i,path] of paths)occupied.push(path(v));
    for(const [lo,hi] of [[12,22],[28,41],[49,62],[71,81]]){
      if(hi>78&&d<205)continue;
      for(let x=lo;x<hi;x+=.5){
        if(occupied.some(at=>Math.abs(at-x)<2.86))continue;
        if(d<185&&x<parallelX(v))continue;
        if(x>=22&&x<=29&&[209,363,438].some(p=>Math.abs(p-d)<6))continue;
        mast(m,x,v);
        break;
      }
    }
  }
}
