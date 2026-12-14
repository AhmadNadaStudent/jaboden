import * as T from 'three';
import {Model,paint,canvasTexture} from './model';
import {pose} from './geometry';
import {trainX} from './line';
import {locomotive} from './depot';
import {coachPitch,locoLength,intercityX,type Service,type Stock} from './intercity';

const under=paint(0x272c32,.68,.24),weathered=paint(0x545960,.69,.23);
const silver=paint(0xb9c0c5,.39,.37),white=paint(0xe1e1d9,.6,.1);
const roof=paint(0x95999d,.51,.35),seal=paint(0x171c22);
const seat=paint(0x303d50),cloth=paint(0xbdc8ca);
const glass=new T.MeshStandardMaterial({color:0x305066,transparent:true,opacity:.43,depthWrite:false,roughness:.27,metalness:.11});
const strip=new T.MeshBasicMaterial({color:0xffefd4});
const tail=new T.MeshBasicMaterial({color:0xff2615,toneMapped:false});
const textures=new Map<string,T.Texture>();

// A cutout skin keeps the rounded window seals and fine livery in one
// batch. The seat backs and overhead lighting sit behind the glazing.
function panel(ng:boolean,power:boolean){
  const id=String(ng)+power;
  const existing=textures.get(id);
  if(existing)return existing;
  const tex=canvasTexture(2048,256,c=>{
    const metal=c.createLinearGradient(0,0,0,256);
    metal.addColorStop(0,ng?'#949fa5':'#b2b4b6');
    metal.addColorStop(.57,ng?'#e4e7e6':'#faf9f2');
    metal.addColorStop(1,ng?'#949ca5':'#cececa');
    c.fillStyle=metal;c.fillRect(0,0,2048,256);
    if(ng){
      c.fillStyle='#192435';c.fillRect(0,31,2048,112);
      c.fillStyle='#ef6128';c.fillRect(0,152,2048,16);
      c.fillStyle='#ee8026';c.fillRect(0,171,2048,3);
      c.fillStyle='#808a93';for(let y=194;y<245;y+=7)c.fillRect(0,y,2048,1);
    }else{
      c.fillStyle='#f07825';c.fillRect(0,14,2048,7);
      for(const [i,color] of ['#283e66','#878e99','#ed681a'].entries()){
        const y=145+14*i;
        c.beginPath();c.moveTo(0,y);c.lineTo(510,y);
        c.bezierCurveTo(850,y,840,y+44,1210,y+44);c.lineTo(2048,y+44);
        c.lineWidth=i===2?18:8;c.strokeStyle=color;c.stroke();
      }
    }
    const rect=(x:number,y:number,w:number,h:number,r:number,color:string|CanvasGradient)=>{
      c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
    };
    const glass=c.createLinearGradient(0,44,0,134);
    glass.addColorStop(0,'#263039');glass.addColorStop(.4,'#495b65');glass.addColorStop(.48,'#3b505e');glass.addColorStop(1,'#172d37');
    const n=ng?13:11,step=1516/n;
    for(let i=0;i<n;i++){
      const x=268+i*step,w=step-(ng?7:23);
      if(power&&i>1&&i<n-2){
        rect(x,47,w,98,3,'#333a44');
        for(let j=0;j<14;j++)rect(x+3,50+j*6.6,w-6,3,1,'#899098');
        continue;
      }
      rect(x-3,46,w+6,88,ng?4:11,'#242732');
      c.save();c.beginPath();c.roundRect(x,49,w,81,ng?4:9);c.clip();
      c.clearRect(x,49,w,81);c.restore();
    }
    for(const x of [48,1904]){
      rect(x,30,96,221,6,'#393c40');
      rect(x+3,33,90,215,5,ng?'#c4c8c6':'#ef7121');
      rect(x+20,55,56,85,9,'#191e25');rect(x+24,59,48,77,7,glass);
      rect(x+73,159,8,23,3,'#222');
    }
    rect(169,64,56,56,5,'#f9f9ee');
    c.fillStyle='#233756';c.font='bold 38px Arial';c.fillText(power?'P':ng?'1':'3',186,105);
    c.font='bold 18px Arial';c.fillStyle=ng?'#e9eef4':'#202a40';c.fillText(power?'PEMBANGKIT':ng?'EKSEKUTIF':'EKONOMI',169,139,93);
    c.font='italic 900 48px Arial';c.fillStyle='#183a64';c.fillText('KAI',342,230);
    c.fillStyle='#f07521';c.beginPath();c.moveTo(365,223);c.lineTo(424,202);c.lineTo(375,207);c.fill();
    c.fillStyle='#2d343c';c.fillRect(868,224,274,29);
    c.font='bold 19px monospace';c.fillStyle='white';c.fillText(power?'P   0 24   •   KAI':ng?'K1  0 25   •   KAI':'K3  0 93   •   KAI',899,245);
  });
  textures.set(id,tex);return tex;
}

function coach(ng:boolean,power:boolean){
  const m=new Model(),body=ng?silver:white;
  m.box(under,[0,.29,0],[2.78,.28,20]);
  const band=new T.MeshStandardMaterial({map:panel(ng,power),alphaTest:.5,side:T.DoubleSide,roughness:ng?.43:.72,metalness:ng?.21:0});
  m.box(body,[0,.999,0],[2.984,1.226,20]);
  m.box(body,[0,2.681,0],[2.984,.427,20]);
  m.box(glass,[0,2.04,0],[2.951,.864,19.93],0);
  for(const s of [-1,1]){
    m.box(body,[0,2.04,s*8.79],[2.984,.864,2.42]);
    m.box(strip,[s*.92,2.406,0],[.086,.052,15.6],0);
    m.box(weathered,[s*1.19,2.335,0],[.37,.048,15.6],0);
    for(let j=0;j<(ng?13:11);j++){
      const z=(j-(ng?6:5))*(ng?1.14:1.342);
      if(power&&Math.abs(z)<5.5)continue;
      m.box(seat,[s*.858,1.744,z],[.968,.386,.127],0);
      for(const d of [-1,1])m.box(cloth,[s*.858+d*.242,1.94,z],[.358,.131,.14],0);
      if((j+(s>0?1:0))%4===0){
        m.box(under,[s*1.089,1.889,z-.245],[.334,.349,.216],0);
        m.cylinder(under,[s*1.089,2.024,z-.282],.202,.182,[0,0,0],0);
      }
      m.box(weathered,[s*1.425,2.021,z+.28],[.065,.84,.062],0);
    }
  }
  m.box(roof,[0,2.99,0],[2.26,.24,20]);
  for(let j=-2;j<=2;j++)m.box(weathered,[0,-.004,j*2],[1.96,.59,1.72],2);
  for(const s of [-1,1]){
    m.plane(band,[1.499*s,1.64,0],[19.98,2.516],[0,s*Math.PI/2,0]);
    m.box(roof,[s*1.269,2.944,0],[.473,.15,20],2,[0,0,-s*.5]);
    m.box(body,[s*1.472,2.823,0],[.073,.078,20],2);
    m.box(under,[0,1.45,s*10.222],[1.32,2.29,.467],2);
    m.box(seal,[0,.31,s*10.25],[.47,.38,.52],2);
    const z=s*7.05;
    m.box(under,[0,-.026,z],[2.21,.39,3.26],2);
    m.box(silver,[0,3.212,z],[2.16,.28,2.61],2);
    for(let j=-4;j<=4;j++)m.box(weathered,[0,3.36,z+j*.236],[1.64,.023,.126],2);
    for(const d of [-1,1]){
      m.cylinder(under,[0,-.157,z+d*1.14],.84,1.54,[0,0,Math.PI/2],0);
      m.box(weathered,[d*1.111,-.041,z],[.183,.23,2.9],2);
      m.box(silver,[d*1.36,.194,s*9.06],[.37,.1,1.24],2);
      m.box(weathered,[d*1.51,1.228,s*8.521],[.045,.72,.047],2);
      if(power&&s<0)m.cylinder(tail,[d*1.13,1.629,-10.024],.17,.05,[Math.PI/2,0,0]);
    }
  }
  return m.finish();
}

const axle=new T.Matrix4(),front=new T.Vector3(),rear=new T.Vector3(),up=new T.Vector3(0,1,0);
function bogie(z:number,dir:number,v:T.Vector3){
  return v.set(intercityX(z,dir)-trainX,0,0).applyMatrix4(pose(z,axle));
}
function consist(stock:Stock,count:number){
  const m=new Model();locomotive(m,0,0,true);
  const group=new T.Group(),car=coach(stock==='NGSS2',false);
  group.add(m.finish());
  for(let i=0;i<count-1;i++)group.add(i===0?car:car.clone());
  group.add(coach(stock==='NGSS2',true));
  for(const part of group.children)part.matrixAutoUpdate=false;
  return group;
}

export function intercityFleet(scene:T.Scene){
  const pool=new Map<Stock,T.Group[]>();
  return (trains:Service[])=>{
    for(const groups of pool.values())for(const model of groups)model.visible=false;
    for(const t of trains){
      if(!t.stock||!t.length)continue;
      const groups=pool.get(t.stock)??[];
      let model=groups.find(item=>!item.visible);
      if(!model){
        model=consist(t.stock,Math.round((t.length-locoLength)/coachPitch));
        groups.push(model);pool.set(t.stock,groups);scene.add(model);
      }
      model.name=t.id+' '+t.end+' · '+t.stock;model.visible=true;
      model.children.forEach((part,i)=>{
        const z=t.front-t.dir*(i?locoLength+(i-.5)*coachPitch:locoLength/2);
        const half=t.dir*(i?7.05:5.23);
        bogie(z+half,t.dir,front);bogie(z-half,t.dir,rear);
        part.matrix.lookAt(front,rear,up).setPosition(front.lerp(rear,.5));
        part.matrixWorldNeedsUpdate=true;
      });
    }
  };
}
