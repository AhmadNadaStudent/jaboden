import * as T from 'three';
import {Model,paint,canvasTexture} from './model';
import {pose} from './geometry';
import {trainX} from './line';
import {cc206} from './cc206';
import {chrome,coupler,enamel,finishVehicle,glazing,iron,logo,plate,rubber,shell,skin,steel,tail,tyre,wheelset} from './stockParts';
import {coachPitch,locoLength,intercityX,type Service,type Stock} from './intercity';

const roof=paint(0x999a98),aluminium=paint(0xc7c8c5),seat=paint(0x414350),bench=paint(0x66443e);
const strip=new T.MeshBasicMaterial({color:0xffefd4});
const display=plate('EKSEKUTIF','#17131a','#ff7049');
display.emissiveMap=display.map;display.emissive.setHex(0xffffff);
const displays=new Map<string,T.Material>();

// 100 drawing units per metre. Cut through the entire skin at both
// vestibules and in the saloon to show the seats beyond the tinted glass.
function panel(ng:boolean,power:boolean,dining:boolean){
  return skin(canvasTexture(4096,512,c=>{
    c.scale(2.048,2.048);
    const metal=c.createLinearGradient(0,0,0,250);
    const colours=ng?['#93999e','#e9e9e9','#b2b7bd','#e4e2df','#a4a8ae']:['#deddd7','#f6f4eb','#f3f2ed','#eae9e3','#c7c7c0'];
    colours.forEach((v,i)=>metal.addColorStop(i/4,v));
    c.fillStyle=metal;c.fillRect(0,0,2000,250);
    const rect=(x:number,y:number,w:number,h:number,r:number,color:string)=>{
      c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
    };
    const cut=(x:number,y:number,w:number,h:number,r:number)=>{
      c.save();c.globalCompositeOperation='destination-out';rect(x,y,w,h,r,'#000');c.restore();
    };
    const stripe=(a:number,b:number,fill:string)=>{
      c.beginPath();c.moveTo(a,162);c.lineTo(b,162);c.lineTo(b-18,185);c.lineTo(a-18,185);
      c.fillStyle=fill;c.fill();
    };
    if(ng){
      for(let x=0;x<2000;x++){
        c.fillStyle='rgba(53,55,66,'+(.045+.035*Math.sin(.061*x)+.02*Math.cos(.261*x))+')';
        c.fillRect(x,0,1,250);
      }
      rect(145,29,1710,121,0,'#a12a61');
      rect(145,36,1710,98,0,'#15161b');
      logo(c,181,63,74,34,true);
      c.font='italic bold 14px Arial';c.fillStyle='white';c.fillText(power?'Pembangkit':dining?'Restorasi':'Eksekutif',183,113);
    }else{
      stripe(-3,213,'#8a8f90');stripe(222,1793,'#ec7727');stripe(1802,2021,'#84898a');
      logo(c,197,127,56,26);
      c.fillStyle='#27334c';c.font='bold 13px Arial';c.fillText(power?'PEMBANGKIT':dining?'RESTORASI':'EKONOMI',257,151);
    }
    const n=ng?13:11,step=(ng?1545:1550)/n;
    for(let i=0;i<n;i++){
      const x=(ng?275:235)+i*step,w=step-(ng?7:28);
      if(dining&&Math.abs(i-(n-1)/2)<=1){
        rect(x,48,w,81,6,ng?'#202226':'#d0cec6');
        if(i===(n-1)/2){
          c.fillStyle='#ed7021';c.beginPath();c.arc(x+w/2,88,28,0,Math.PI*2);c.fill();
          const mid=x+w/2;
          rect(mid-9,72,5,32,2,'white');
          for(let j=-1;j<=1;j++)rect(mid-8+j*5,71,3,13,1,'white');
          rect(mid-13,81,13,5,2,'white');
          rect(mid+6,71,6,33,3,'white');rect(mid+3,71,6,20,3,'white');
        }
        continue;
      }
      if(power&&i>1&&i<n-2){
        rect(x,37,w,110,3,'#252a30');
        for(let j=0;j<23;j++)rect(x+2,39+j*4.6,w-4,2,0,'#878887');
        continue;
      }
      if(ng){
        rect(x-2,40,w+4,90,4,'#34353c');
        rect(x,42,w,86,3,'#0b0e14');
        cut(x+2,44,w-4,82,3);
      }else{
        rect(x-4,44,w+8,81,12,'#a4a3a1');
        rect(x-2,46,w+4,77,11,'#dddcd5');
        rect(x,48,w,73,10,'#1c1d23');
        cut(x+3,51,w-6,67,8);
        if(i===0||i===n-1){
          rect(x+1,70,w-2,5,0,'#1c2125');rect(x+1,70,w-2,2,0,'#e0dfda');
        }
      }
    }
    for(const x of [86,1914]){
      rect(x-47,19,94,210,4,'#656265');
      rect(x-44,22,88,205,3,'#312f2e');
      if(ng){
        rect(x-42,24,84,201,1,'#e9c4dd');
        c.fillStyle='#bd4a83';c.beginPath();c.moveTo(x-42,24);c.lineTo(x+42,51);c.lineTo(x+42,195);c.lineTo(x-42,216);c.fill();
        c.fillStyle='#942957';c.beginPath();c.moveTo(x+42,146);c.lineTo(x+42,225);c.lineTo(x-42,188);c.fill();
      }else rect(x-42,25,84,198,4,'#e76a21');
      rect(x-26,50,52,82,8,'#171a20');cut(x-22,55,44,72,6);
      rect(x-38,136,4,24,1,'#dddcd6');
      rect(x-27,235,54,8,0,'#414449');
      const d=x<100?1:-1;
      rect(x-66*d-9,31,18,22,2,'#2877a7');rect(x-66*d-6,37,12,3,0,'#e9eded');
      rect(x+84*d-9,13,18,18,0,'#b32927');
      c.fillStyle='#191d21';c.font='bold 12px Arial';c.fillText('F',x+84*d-4,26);
    }
    rect(839,217,322,24,0,'#191a1b');
    c.fillStyle='white';c.font='bold 17px monospace';
    c.fillText(power?'P  0  24':ng?'K1  0  24':'K3  0  94',847,235);
    c.font='11px monospace';c.fillText(ng?'BD   TS 220/380 V   BK 41.000 KG':'PSE   TS 220/380 V',968,233);
    rect(1063,218,1,22,0,'#ddd');
  }),ng?.23:.02);
}

function buildCoach(ng:boolean,power:boolean,dining:boolean){
  const m=new Model(),body=ng?aluminium:enamel,band=panel(ng,power,dining);
  m.box(tyre,[0,.244,0],[2.785,.182,19.99]);
  m.box(body,[0,.79,0],[2.972,1.16,19.999]);
  m.box(body,[0,2.56,0],[2.972,.293,19.998]);
  m.box(glazing(ng?0x172636:0x273639,ng?.74:.56),[0,1.889,0],[2.965,1.055,19.92],0);
  shell(m,ng?roof:body,[-10,10].map(z=>[
    [-1.495,2.694,z],[1.495,2.694,z],[1.464,2.788,z],[1.385,2.872,z],
    [1.24,2.944,z],[.983,2.989,z],[.641,3.018,z],[-.641,3.018,z],
    [-.983,2.989,z],[-1.24,2.944,z],[-1.385,2.872,z],[-1.464,2.788,z]]));
  for(let j=-2;j<=2;j++){
    m.box(iron,[0,-.022,j*1.869],[1.952,.48,1.638]);
    m.box(tyre,[0,.004,j*1.869],[2.023,.298,1.529]);
  }
  for(const s of [-1,1]){
    const yaw=s*Math.PI/2;
    m.plane(band,[s*1.495,1.46,0],[20,2.5],[0,yaw,0]);
    if(dining){
      m.box(aluminium,[s*.77,1.64,0],[1.14,.51,3.42],0);
      m.box(roof,[s*.51,3.104,0],[.67,.246,1.28]);
      for(const z of [-6.5,-4.54,-2.58,2.58,4.54,6.5]){
        m.box(enamel,[s*.87,1.562,z],[.986,.046,.68],0);
        for(const dir of [-1,1])m.box(bench,[s*.87,1.495,z+dir*.716],[1.014,.47,.119],0);
      }
    }else if(ng&&!power){
      m.box(iron,[s*1.498,2.56,0],[.021,.238,1.263]);
      m.plane(display,[s*1.513,2.56,0],[1.213,.2],[0,yaw,0]);
    }
    m.box(strip,[s*.655,2.365,0],[.125,.034,18.72],0);
    m.box(chrome,[s*1.178,2.287,0],[.414,.041,15.532],0);
    m.box(steel,[s*1.178,2.296,0],[.083,.067,15.532],0);
    if(!dining)for(let j=0;j<(ng?13:11);j++){
      const z=(j-(ng?6:5))*(ng?1.143:1.35);
      if(power&&Math.abs(z)<5.5)continue;
      for(let k=0;k<(ng?1:2);k++){
        const at=ng?z:z+(k-.5)*.992;
        m.box(ng?seat:bench,[s*.88,1.583,at],[1.027,.489,.143],0,[ng?.12:0,0,0]);
        if(ng)for(const d of [-1,1])m.box(enamel,[s*.88+d*.259,1.82,z+.052],[.377,.167,.135],0);
      }
    }
    m.box(steel,[s*1.463,2.733,0],[.063,.042,19.99]);
    m.box(roof,[s*1.114,2.985,0],[.052,.056,19.976]);
    m.box(body,[0,1.46,s*9.951],[2.972,2.5,.096]);
    m.box(body,[0,1.86,s*8.065],[2.867,1.166,.069]);
    m.box(tyre,[0,1.445,s*10.21],[1.452,2.21,.418]);
    for(let j=0;j<5;j++)m.box(rubber,[0,1.47,s*(10.044+j*.095)],[1.523,2.275,.052]);
    m.box(iron,[0,1.44,s*10.437],[1.082,2.161,.04]);
    m.box(tyre,[0,1.849,s*10.456],[.743,.689,.008]);
    m.frame=new T.Matrix4().makeRotationY(s>0?0:Math.PI);
    coupler(m,coachPitch/2-.009);
    m.frame=undefined;
    const z=s*7;
    m.box(tyre,[0,.064,z],[1.967,.309,3.061]);
    m.box(roof,[0,3.105,z],[1.943,.249,2.395]);
    for(const d of [-1,1]){
      m.cylinder(iron,[0,3.246,z+d*.556],.917,.045);
      for(let k=-3;k<=3;k++)m.box(steel,[k*.105,3.263,z+d*.556],[.028,.016,2*Math.sqrt(.20-.011*k*k)],0);
      wheelset(m,z+d*1.1);
      m.box(iron,[d*1.061,.033,z],[.226,.222,2.893]);
      m.cylinder(steel,[d*1.054,.063,z],.367,.189);
      m.box(iron,[d*1.292,.164,s*9.142],[.395,.065,.847]);
      for(const k of [-1,1]){
        m.box(steel,[d*1.493,.977,s*9.14+k*.537],[.032,1.005,.08]);
        m.box(chrome,[d*1.519,.97,s*9.14+k*.537],[.031,.944,.032]);
      }
      if(power&&s<0)m.cylinder(tail,[d*1.118,1.528,-10.022],.146,.067,[Math.PI/2,0,0]);
    }
  }
  return finishVehicle(m);
}

const cars=new Map<string,T.Group>();
export function coach(ng:boolean,power=false,dining=false){
  const key=String(ng)+power+dining;
  if(!cars.has(key))cars.set(key,buildCoach(ng,power,dining));
  return cars.get(key)!.clone();
}

function setService(model:T.Group,name:string){
  if(model.userData.service===name)return;
  model.userData.service=name;
  if(!displays.has(name)){
    const led=plate(name.toUpperCase(),'#17131a','#ff7049');
    led.emissiveMap=led.map;led.emissive.setHex(0xffffff);
    displays.set(name,led);
  }
  model.traverse(part=>{
    if(part instanceof T.Mesh&&(part.material===display||part.userData.service)){
      part.userData.service=true;part.material=displays.get(name);
    }
  });
}

const axle=new T.Matrix4(),front=new T.Vector3(),rear=new T.Vector3(),up=new T.Vector3(0,1,0);
function bogie(z:number,dir:number,v:T.Vector3){
  return v.set(intercityX(z,dir)-trainX,0,0).applyMatrix4(pose(z,axle));
}
function consist(stock:Stock,count:number){
  const group=new T.Group(),car=coach(stock==='NGSS2',false);
  group.add(cc206(true));
  for(let i=0;i<count-1;i++)group.add(i===0?car:car.clone());
  group.add(coach(stock==='NGSS2',true));
  for(const part of group.children)part.matrixAutoUpdate=false;
  return group;
}

export function intercityFleet(scene:T.Scene){
  const pool=new Map<Stock,T.Group[]>();
  return <S extends Service>(trains:S[],point?:(t:S,z:number,v:T.Vector3)=>T.Vector3)=>{
    for(const groups of pool.values())for(const model of groups)model.visible=false;
    for(const t of trains){
      if(!t.stock||!t.length)continue;
      const groups=pool.get(t.stock)??[];
      let model=groups.find(item=>!item.visible);
      if(!model){
        model=consist(t.stock,Math.round((t.length-locoLength)/coachPitch));
        groups.push(model);pool.set(t.stock,groups);scene.add(model);
      }
      if(t.stock==='NGSS2')setService(model,t.end);
      model.name=t.id+' '+t.end+' · '+t.stock;model.visible=true;
      model.children.forEach((part,i)=>{
        const z=t.front-t.dir*(i?locoLength+(i-.5)*coachPitch:locoLength/2);
        const half=t.dir*(i?7:4.335);
        if(point){point(t,z+half,front);point(t,z-half,rear)}
        else {bogie(z+half,t.dir,front);bogie(z-half,t.dir,rear)}
        part.matrix.lookAt(front,rear,up).setPosition(front.lerp(rear,.5));
        part.matrixWorldNeedsUpdate=true;
      });
    }
  };
}
