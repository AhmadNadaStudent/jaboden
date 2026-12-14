import * as T from 'three';
import {Model,paint,canvasTexture} from './model';
import {depotSites,trainX} from './line';
import {bend} from './geometry';
import {track,secondX} from './track';
import {ease} from './layout';

const wall=paint(0xe0ded4),trim=paint(0x45505b),navy=paint(0x253851),orange=paint(0xe27727);
const windowGlass=paint(0x182d3a,.24,.2),roof=paint(0x888d92),concrete=paint(0x888377);
const black=paint(0x1c2125),red=paint(0xc33222),cream=paint(0xddd9bd);
const lamp=new T.MeshStandardMaterial({color:0xfff3c9,emissive:0xffedce,emissiveIntensity:2.1});
const label=canvasTexture(1024,128,c=>{
  c.fillStyle='#172f54';c.fillRect(0,0,1024,128);
  c.fillStyle='#f37e32';c.fillRect(0,114,1024,14);c.font='bold 74px Arial';
  c.fillStyle='white';c.fillText('DEPO LOKOMOTIF CIPINANG',22,85,975);
});
const logo=canvasTexture(256,112,c=>{
  c.fillStyle='#deddd7';c.fillRect(0,0,256,112);
  c.font='900 italic 100px Arial';c.fillStyle='#1e3659';c.fillText('KAI',38,92);
  c.fillStyle='#ee7127';c.beginPath();c.moveTo(107,87);c.lineTo(214,37);c.lineTo(122,59);c.fill();
});

export function locomotive(m:Model,x:number,z:number,moving=false){
  if(moving){
    m.box(black,[x,2.82,z+7.87],[.64,.32,.18]);
    for(const side of [-1,1]){
      m.cylinder(lamp,[x+side*.135,2.82,z+7.97],.187,.062,[Math.PI/2,0,0]);
      m.cylinder(lamp,[x+side*1.075,.86,z+7.856],.175,.083,[Math.PI/2,0,0]);
      m.box(black,[x+side*.648,2.1,z+7.721],[1.234,.906,.053]);
      m.box(windowGlass,[x+side*.648,2.1,z+7.752],[1.137,.797,.037]);
      m.box(roof,[x+side*.65,2.575,z+7.862],[1.27,.057,.324],2,[.15,0,0]);
      m.box(black,[x+side*1.405,2.063,z+7.932],[.18,.32,.07]);
      m.box(trim,[x+side*1.343,2.2,z+7.83],[.036,.035,.28]);
      m.box(cream,[x+side*.864,1.413,z+7.781],[.384,.039,.034]);
      m.box(black,[x+side*.66,.17,z+7.93],[.075,.51,.086],2,[0,0,side*.33]);
      m.beam(black,[x+side*.48,1.72,z+7.79],[x+side*.93,2.27,z+7.79],.033);
      m.box(black,[x+side*1.288,1.43,z+7.76],[.041,1.47,.063]);
      for(let i=0;i<3;i++)m.box(trim,[x+side*1.29,-.24+i*.157,z+7.91],[.43,.05,.27]);
    }
    for(const at of [-3.8,-1.4,1.4,3.8])m.cylinder(trim,[x,3.05,z+at],1.62,.11);
  }
  m.box(black,[x,.09,z],[2.71,.64,15.47]);
  m.box(wall,[x,1.57,z],[2.35,2.53,10.69]);
  m.box(trim,[x,2.89,z],[2.43,.23,10.9]);
  for(const side of [-1,1]){
    const cab=z+side*6.45;
    m.box(wall,[x,1.54,cab],[2.94,2.43,2.53]);
    m.box(roof,[x,2.86,cab],[3.05,.22,2.67]);
    m.box(red,[x,-.12,cab+side*1.37],[2.89,.58,.24]);
    m.box(black,[x,.06,cab+side*1.62],[.38,.42,.66]);
    m.sign(logo,[x,1.28,cab+side*1.276],[1.22,.49],side>0?0:Math.PI,true);
    m.box(orange,[x+side*1.194,.82,z],[.07,.89,10.57]);
    m.sign(logo,[x+side*1.19,1.91,z],[2.22,.95],side*Math.PI/2,true);
    for(let i=-4;i<=4;i++)m.box(trim,[x+side*1.41,.81,z+i*1.11],[.052,1.11,.05]);
    m.box(trim,[x+side*1.41,1.35,z],[.04,.045,9.43]);
    for(const d of [-1,1]){
      m.box(windowGlass,[x+d*.648,2.1,cab+side*1.278],[1.162,.81,.043]);
      m.box(windowGlass,[x+d*1.481,2.1,cab],[.059,.84,1.39]);
      m.box(orange,[x+d*1.485,.82,cab],[.054,.68,2.48]);
      m.box(black,[x+d*.93,.86,cab+side*1.29],[.62,.29,.12]);
      for(const n of [-1,1])m.cylinder(cream,[x+d*.93+n*.138,.86,cab+side*1.36],.18,.074,[Math.PI/2,0,0]);
      for(let j=0;j<3;j++)m.cylinder(black,[x+d*.79,-.112,z+side*(3.66+j*1.57)],.962,.41,[0,0,Math.PI/2]);
      for(let j=0;j<9;j++)m.box(trim,[x+side*1.19,1.46+j*.124,z+d*3.19],[.042,.073,2.49],2);
    }
  }
}
function depot(site:typeof depotSites[number]){
  const m=new Model(),side=site.side,z=site.z;
  const x=(d:number)=>(side<0?trainX:secondX)+side*(8.5+d);
  // Non-electrified servicing roads fan out from the north side of the DDT.
  for(let d=-384;d<384;d+=3)m.box(concrete,[x(29),-1.63,z+d],[56,1.1,3.14],2);
  for(let i=0;i<6;i++){
    const start=-375+i*18;
    track(m,x(0),z+start,z+295,v=>{
      let offset=0;
      for(let j=0;j<=i;j++)offset+=(j===0?6:5.25)*ease(v-z,-375+j*18,-234+j*25);
      return x(offset);
    },true,false);
    const rail=x(6+5.25*i);
    m.box(red,[rail,-.19,z+295],[2.61,.24,.26]);
    if(i<3)for(let j=0;j<3;j++)locomotive(m,rail,z-80+i*49+j*22);
  }
  for(let b=0;b<2;b++){
    const center=z+(b===0?52:-70),cx=x(28);
    for(const d of [-1,1]){
      const sx=cx+d*8.69;
      m.box(roof,[cx+d*4.46,8.11,center],[9.32,.21,95],3,[0,0,-d*.126]);
      m.box(orange,[sx,6.41,center],[.32,.61,93]);
      m.box(wall,[sx,5.34,center],[.21,1.47,93]);
      m.box(windowGlass,[sx,3.91,center],[.18,1.39,93]);
      for(let j=-45;j<=45;j+=5){
        m.box(trim,[sx,3.11,center+j],[.27,8.74,.29]);
        m.box(lamp,[sx-d*1.8,6.3,center+j],[.19,.12,3.83],0);
        m.beam(trim,[sx,5.1,center+j],[cx,8.1,center+j],.14);
      }
      m.box(navy,[cx,6.46,center+d*46.55],[17.57,1.97,.29]);
      m.sign(label,[cx,6.46,center+d*46.72],[16.95,1.88],d>0?0:Math.PI,true);
    }
    m.sign(label,[cx-side*8.91,5.74,center],[23.58,2.39],-side*Math.PI/2,true);
  }
  for(let d=-186;d<280;d+=58){
    m.cylinder(trim,[x(17.94),5.12,z+d],.176,12.47);
    m.box(trim,[x(17.94),11.39,z+d],[3.49,.28,.29]);
    for(const dx of [-1,1])m.box(lamp,[x(17.94)+dx,11.21,z+d],[1.05,.11,.76]);
    m.box(wall,[x(46),3.98,z+d],[12.5,10,52]);
    m.box(roof,[x(46),9.16,z+d],[13.4,.42,53]);
    for(let j=-23;j<=23;j+=3.5)m.box(windowGlass,[x(39.72),5.71,z+d+j],[.14,2,2.91]);
  }
  const group=m.finish();bend(group,0,false);return group;
}

export function depotScenery(){
  const yards=new Map<number,T.Group>();
  return (root:T.Group,focus:number)=>{
    for(const site of depotSites){
      if(Math.abs(focus-site.z)>914)continue;
      if(!yards.has(site.z))yards.set(site.z,depot(site));
      root.add(yards.get(site.z)!);
    }
  };
}
