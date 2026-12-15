import * as T from 'three';
import {Model,paint,canvasTexture} from './model';
import {depotSites,trainX} from './line';
import {bend,pose} from './geometry';
import {cc206} from './cc206';
import {track,secondX} from './track';
import {ease} from './layout';

const wall=paint(0xe0ded4),trim=paint(0x45505b),navy=paint(0x253851),orange=paint(0xe27727);
const windowGlass=paint(0x182d3a,.24,.2),roof=paint(0x888d92),concrete=paint(0x888377);
const red=paint(0xc33222);
const lamp=new T.MeshStandardMaterial({color:0xfff3c9,emissive:0xffedce,emissiveIntensity:2.1});
const label=canvasTexture(1024,128,c=>{
  c.fillStyle='#172f54';c.fillRect(0,0,1024,128);
  c.fillStyle='#f37e32';c.fillRect(0,114,1024,14);c.font='bold 74px Arial';
  c.fillStyle='white';c.fillText('DEPO LOKOMOTIF CIPINANG',22,85,975);
});
function depot(site:typeof depotSites[number]){
  const m=new Model(),side=site.side,z=site.z;
  const parked:T.Group[]=[];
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
    if(i<3)for(let j=0;j<3;j++){
      const engine=cc206(false,false);
      engine.matrixAutoUpdate=false;
      pose(z-80+i*49+j*22,engine.matrix);
      engine.matrix.multiply(new T.Matrix4().makeTranslation(rail-trainX,0,0));
      engine.matrixWorldNeedsUpdate=true;
      parked.push(engine);
    }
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
  const group=m.finish();bend(group,0,false);group.add(...parked);return group;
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
