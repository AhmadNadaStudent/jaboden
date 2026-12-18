import {Model, paint, canvasTexture} from './model';
import {trainX, stops, gambir, type Stop} from './line';
import {islandPitch, junctions, layout, parallelX, ease, type Junction} from './layout';
import {track} from './track';
import {kotaYard} from './kota';
import {branchPath} from './railBranches';
import {isNambo} from './line';

function siding(m:Model,stop:Stop,x:number,a:number,b:number,path:(z:number)=>number){
  const owner=String(isNambo)+'/'+stop.code;
  const curve=branchPath(owner,stop.name+' · cabang '+x,a,b,path);
  track(m,x,a,b,curve,true);
  return curve;
}

const steel=paint(0x756e60,.43,.51), iron=paint(0x403932), box=paint(0x464d4b);
const concrete=paint(0x938778), stopRed=paint(0xad2823), pale=paint(0xe5e3d2), gold=paint(0xd2a120);
const green=paint(0x386258), glass=paint(0x405465,.25,.22), roof=paint(0x776c62);
const warning=canvasTexture(192,192,c=>{
  c.fillStyle='#fff6d4';c.fillRect(0,0,192,192);c.fillStyle='#222422';c.fillRect(6,6,180,180);
  c.fillStyle='#fff6d4';c.font='bold 128px Arial';c.fillText('S',53,144);
});

// A diverging approach and the actual audio trigger share the same frog.
function throat(m:Model,j:Junction,mirror=false){
  const dir=Math.sign(j.to-j.from);
  const start=j.stop.z+j.from, finish=j.stop.z+j.to;
  const a=mirror?parallelX(start):trainX;
  const b=j.branch<0?a+(mirror?1:-1)*islandPitch:
    j.stop.code===stops[0].code||j.stop.code===stops[7].code?parallelX(finish):trainX+islandPitch;
  const total=Math.abs(finish-start);
  const sign=Math.sign(b-a);
  function path(z:number){
    const t=Math.max(0,Math.min(total,(z-start)*dir));
    const r=t/21;
    if(r<=1)return a+sign*1.07*(.35*r+.65*r*r);
    const f=(t-21)/(total-21);
    const delta=Math.abs(a-b)-1.07;
    return a+sign*(1.07+delta*f*(2-f));
  }
  siding(m,j.stop,a,Math.min(start,finish),Math.max(start,finish),path);
  for(const s of [-1,1]){
    m.box(iron,[a+s*.392,-.596,j.at],[.065,.059,3.04],2);
    for(const d of [-1,1])m.box(steel,[a+s*.346,-.602,j.at+d*1.696],[.062,.064,.404],2,[0,-s*d*.205,0]);
  }
  for(let i=0;i<8;i++)m.box(iron,[a+sign*(.487-i*.021),-.606,start+dir*(i+.5)],[.046,.072,1.014],2,[0,-sign*dir*.021,0]);
  m.box(box,[a-sign*1.215,-.575,start+dir*3],[.377,.25,.786],2);
  m.box(gold,[a-sign*1.215,-.429,start+dir*3],[.41,.062,.81],2);
  m.box(steel,[a-sign*.641,-.707,start+dir*3],[1.6,.039,.074],2);
}

export function yardTracks(m:Model,stop:Stop){
  const {rails}=layout(stop);
  const z=stop.z;
  if(stop.name==='Bogor'||stop.name==='Nambo'||stop.name==='Citayam'){
    const terminal=stop.name!=='Citayam';
    for(let i=stop.name==='Nambo'?1:2;i<rails.length;i++){
      const a=-294-(i-2)*21,x=rails[i];
      siding(m,stop,x,z+a,z+(terminal?66:218),v=>{
        const f=ease(v-z,a,-171)*(terminal?1:1-ease(v-z,74,218));
        const main=parallelX(v);
        return main+(x-main)*f;
      });
    }
    if(terminal)for(const x of rails)buffer(m,x,z+64,-1);
    return;
  }
  const pair=stop.code===gambir.code||stop.code===stops[12].code;
  for(const j of junctions)if(j.stop.code===stop.code){
    throat(m,j);
    if(pair)throat(m,j,true);
  }
  if(pair||stop.code===stops[18].code||stop.code===stops[19].code){
    const active=pair?[rails[0],rails[3]]:[rails[1]];
    for(const x of active)siding(m,stop,x,z-170,z+74,()=>x);
    if(stop.code===stops[19].code){
      // Inner track 2 branches from the northbound relief track.
      const x=rails[2];
      siding(m,stop,x,z-337,z+228,v=>{
        const f=ease(v-z,-337,-170)*(1-ease(v-z,74,228));
        return parallelX(v)*(1-f)+x*f;
      });
    }
    return;
  }
  if(stop.code!==stops[0].code)return;
  // Station 11 and 10 are the through pair for the Bogor corridor.
  // The remaining terminal tracks taper into a ladder and storage leads.
  const paths=new Map<number,(v:number)=>number>();
  for(let i=2;i<rails.length;i++){
    const x=rails[i], through=i===4||i===9;
    const distance=through?255:i===3?245:128+(i%5)*31;
    const target=i<=3?1:i<=7?4:9;
    function side(v:number,idx:number){
      return rails[idx]+(idx===9?5:3)*ease(v-z,82,240);
    }
    const alignment=(v:number)=>{
      if(i===3)return x+(17.6-x)*ease(v-z,60,202);
      const f=through?0:ease(v-z,59,distance);
      const to=target===1?parallelX(v):side(v,target);
      return side(v,i)*(1-f)+to*f;
    };
    paths.set(i,alignment);
    // The Priuk tracks continue into the branch instead of ending at buffers.
    if(i===3||i===4){
      siding(m,stop,x,z-179,z+64,()=>x);
      continue;
    }
    paths.set(i,siding(m,stop,x,z-179,z+distance,alignment));
    if(through||i===3)buffer(m,alignment(z+distance),z+distance,-1);
  }
  for(const x of rails){
    buffer(m,x,z-178,1);
    m.box(iron,[x+1.222,1.148,z-178],[.108,2.755,.105],2);
    for(const h of [.36,1.126,1.896])m.box(gold,[x+1.222,h,z-178],[.115,.398,.116],2);
    m.box(box,[x+1.222,2.446,z-178],[.34,.421,.214],2);
    m.cylinder(stopRed,[x+1.222,2.446,z-177.881],.194,.143,[Math.PI/2,0,0]);
  }
  kotaHall(m,z-190);
  kotaYard(m,z,paths);
  for(let d=-184;d<=54;d+=6){
    m.box(pale,[-1.58,1.31,z+d],[.42,2.75,6.043],2);
    m.box(concrete,[-1.58,2.818,z+d],[.57,.302,6.063],2);
    m.box(green,[-1.338,.491,z+d],[.075,.951,6.014],2);
    m.box(pale,[-1.245,1.478,z+d-3],[.31,2.993,.318],3);
    m.box(concrete,[-1.232,2.986,z+d-3],[.427,.204,.423],2);
  }
  m.sign(warning,[trainX-2.12,2.36,z+41],[.497,.497],Math.PI,true);
  m.box(steel,[trainX-2.12,1.08,z+41.039],[.072,2.57,.074],2);
}

// The concourse runs across the buffer ends under a separate barrel vault.
function kotaHall(m:Model,z:number){
  const hallSign=canvasTexture(768,131,c=>{
    c.fillStyle='#112d48';c.fillRect(0,0,768,131);
    c.font='bold 75px Arial';c.fillStyle='#ffcc59';c.textAlign='center';
    c.fillText('↑  Keluar     Kota Tua',384,93,714);
  });
  for(const x of [7,19.93,32.86,45.79,58.72,71.65]){
    m.box(box,[x,3.978,z+9.97],[5.575,1.025,.219],2);
    m.sign(hallSign,[x,3.978,z+10.091],[5.428,.903],0,true);
    for(const s of [-1,1])m.box(steel,[x+s*1.89,5.511,z+9.97],[.07,2.891,.079],2);
  }
  m.box(concrete,[38,-.571,z-1],[80,1.141,24.13],2);
  m.box(pale,[38,2.89,z-11.7],[80,5.78,1],2);
  for(let i=0;i<22;i++){
    const x=.347+i*3.54;
    m.box(box,[x,2.142,z-11.12],[3.161,4.281,.273],2);
    m.box(glass,[x,2.016,z-10.94],[2.843,3.955,.097],2);
    for(const dx of [-.917,0,.917])m.box(pale,[x+dx,2.354,z-10.819],[.086,4.71,.098],2);
    m.box(pale,[x,3.054,z-10.824],[3.237,.094,.112],2);
    m.box(steel,[x,4.89,z-10.877],[2.751,.674,.14],2);
    if(i%2===0)for(const side of [-1,1]){
      m.box(pale,[x,2.864,z+10.83*side],[.566,5.724,.558],2);
      m.box(green,[x,.622,z+10.83*side],[.626,1.244,.635],2);
    }
  }
  const step=Math.PI/24;
  const point=(x:number,angle:number):[number,number,number]=>
    [x,5.638+10.87*Math.cos(angle),z+10.87*Math.sin(angle)];
  for(let k=-12;k<12;k++){
    const angle=(k+.5)*step;
    const y=5.638+11*Math.cos(angle),pz=z+11*Math.sin(angle);
    m.box(roof,[38,y,pz],[80,.168,1.485],3,[angle,0,0]);
    for(let x=-1;x<79;x+=7.08)m.beam(steel,point(x,k*step),point(x,(k+1)*step),.267,.295,2);
    for(const x of [-1.6,77.6]){
      m.box(glass,[x,y/2,pz],[.117,y,1.5],2);
      m.box(pale,[x,y/2,pz],[.282,y,.139],2);
    }
  }
}

function buffer(m:Model,x:number,z:number,dir:number){
  for(const s of [-1,1]){
    m.beam(iron,[x+s*.535,-.52,z+dir*.93],[x+s*.535,.49,z],.162);
    m.beam(iron,[x+s*.535,-.52,z-dir*.39],[x+s*.535,.49,z],.164);
  }
  m.box(stopRed,[x,.482,z],[2.18,.284,.236],2);
  for(const s of [-1,1])m.box(pale,[x+s*.692,.482,z],[.357,.285,.241],2);
}
