import * as T from 'three';
import {canvasTexture,Model,paint,random} from './model';
import {depotScenery} from './depot';
import {isPriuk,depotSites,stops,trainX,type Stop} from './line';
import {layout,loopSection,platforms} from './layout';
import {track,secondX,viaduct,limitsAt} from './track';
import {waysideLamp} from './night';
import {catenary,foliage} from './details';
import {byCrossing} from './crossings';
import {bend} from './geometry';
import {intercityX} from './intercity';

const concrete=paint(0xb2b2a8),frame=paint(0x495766),ceramic=paint(0xe4e2d5);
const glass=paint(0x375c70,.23,.26),roof=paint(0x8995a0,.47,.36),red=paint(0xab3832);
const brick=paint(0x975841),rust=paint(0xbb723d),tree=paint(0x534235);
const water=paint(0x446c6a,.21,.3),grass=paint(0x536841),road=paint(0x4c5052);
const light=new T.MeshStandardMaterial({color:0xfff9dd,emissive:0xfff3c6,emissiveIntensity:2.1});
const transfer:Record<string,string>={
  TP01:'Lin Bogor',TP02:'Lin Cikarang',TP03:'Ancol',TP04:'Stadion JIS',TP05:'Pelabuhan',
  C26:'KA Lokal  •  Walahar',C21:'KA Jarak Jauh  /  Lin Cikarang',C15:'KA Jarak Jauh',
  C13:'Lin Bogor  /  KA Bandara',C12:'Dukuh Atas  •  MRT  /  LRT',C11:'KA Bandara',
  C10:'Lin Rangkasbitung',C09:'Lin Tangerang  /  KA Bandara',C07:'Lin Tanjung Priok',C04:'KA Jarak Jauh'
};

export function loopArchitecture(m:Model,props:Model,stop:Stop,accent:T.Material){
  const {rails}=layout(stop),{z,code}=stop;
  const center=(rails[0]+rails.at(-1)!)/2,span=rails.at(-1)!-rails[0]+7;
  const hub=rails.length>=6;
  if(isPriuk)harbour(m,stop,center,span);
  const modern=(!isPriuk&&hub)||code==='TP04'||['C09','C20','C12','C11','C16','C17','C18','C22','C25','C24','C23'].includes(code);
  const panel=canvasTexture(768,144,c=>{
    c.fillStyle='#10294d';c.fillRect(0,0,768,144);
    c.font='bold 76px Arial';c.fillStyle='#ffca45';c.fillText('↗',18,98);
    c.fillStyle='#f8fbff';c.font='bold 57px Arial';c.fillText(transfer[code]??'Keluar    /    Exit',108,93,625);
  });
  const hall=z-83,depth=code==='C10'?46:hub?27:13;
  if(modern){
    const width=span+(hub?14:21);
    const cladding=code==='C10'?rust:code==='C23'?accentBlue:accent;
    // High concourse spanning both running lines, louvres and a ventilated
    // roof. All vertical supports sit inside platforms or beyond the yard.
    m.box(concrete,[center,8.39,hall],[width,1.03,depth]);
    m.box(glass,[center,10.71,hall],[width-.49,3.83,depth-.51]);
    m.box(roof,[center,12.77,hall],[width+3,.3,depth+3]);
    for(const d of [-1,1]){
      const face=hall+d*depth/2;
      m.box(cladding,[center,9.11,face],[width,.59,.32]);
      for(let j=-width/2;j<width/2;j+=1.61){
        m.box(ceramic,[center+j,10.86,face],[.107,3.47,.17],2);
        if(code==='C10'||code==='C21')m.box(cladding,[center+j+.45,11.18,face+d*.32],[.15,3.16,.73],2,[0,.42,0]);
      }
      for(let j=0;j<3;j++)m.box(roof,[center,12.45-j*.19,face+d*.17],[width,.084,.37],2);
      m.sign(panel,[center,10.48,face+d*.26],[7.63,1.43],d<0?Math.PI:0,true);
      const entry=center+d*(span/2+1.46);
      m.box(concrete,[entry,3.11,hall],[4.1,9.52,depth-.3]);
      for(let j=0;j<5;j++)m.box(glass,[entry-d*2.07,1.58+j*1.27,hall],[.12,1,depth-1.46],2);
    }
  }
  for(const {x,side,island} of platforms(stop)){
    if(code==='C14'){
      for(let d=-165;d<50;d+=24){
        const pz=z+d;
        m.cylinder(concrete,[x,.24,pz],.54,.48);
        for(let j=0;j<7;j++)props.plane(foliage[j%foliage.length],[x,.87,pz],[.86,.97],[.13,j*.78,0]);
      }
    }
    if(['C23','C24','C12','C21'].includes(code)){
      // Segmental roof and exposed fascia on the newer stations.
      const y=hub?5.24:rails.length>=4?4.71:4.14;
      for(let d=-162;d<39;d+=3){
        for(let j=-3;j<4;j++){
          const t=j*.172;
          m.box(code==='C23'?accentBlue:roof,[x+5.84*Math.sin(t),y+.53-5.84*(1-Math.cos(t)),z+d],[1.06,.114,3.12],2,[0,0,-t]);
        }
      }
    }
    if(code==='C08'||code==='C05'||code==='C06'){
      for(let d=-154;d<54;d+=4){
        const edge=x+side*2.69;
        m.box(frame,[edge,-.46,z+d],[.089,1.01,.112]);
        m.beam(frame,[edge,-.81,z+d],[edge,-.119,z+d+4],.08);
      }
    }
    if(code==='C10'||code==='C09'||code==='C04'){
      for(let d=-151;d<44;d+=14){
        const y=code==='C09'?4.55:5.12;
        m.box(ceramic,[x,y-.11,z+d],[5.7,.145,.32],2);
        for(const s of [-1,1])m.beam(ceramic,[x,y-1.92,z+d],[x+s*2.38,y-.27,z+d],.167);
      }
    }
    if(modern){
      for(const off of [-5,5])m.box(concrete,[x,3.99,hall+off],[.68,8,.79]);
      m.box(frame,[x,3.87,hall],[1.94,7.79,3.79]);
      for(const d of [-1,1]){
        m.box(glass,[x,3.71,hall+d*1.93],[1.81,7.41,.1]);
        m.box(roof,[x,1.12,hall+d*2],[1.37,2.24,.07]);
        m.box(frame,[x,1.12,hall+d*2.05],[.051,2.24,.06]);
      }
    }else if(!island){
      const out=x-side*2.31;
      m.box(ceramic,[out,1.62,hall],[1.51,3.33,25]);
      m.box(brick,[out,3.51,hall],[2.71,.24,26]);
      for(let i=-4;i<=4;i++)m.box(glass,[out+side*.77,1.62,hall+i*2.56],[.08,1.69,1.82]);
    }
    for(const pos of [-128,-39,12]){
      const y=hub?3.98:3.26;
      props.box(frame,[x,y,z+pos],[3.28,.68,.096]);
      for(const d of [-1,1]){
        props.sign(panel,[x,y,z+pos+d*.056],[3.22,.603],d<0?Math.PI:0,true);
        props.box(frame,[x+d*1.24,y+.74,z+pos],[.036,1.45,.049]);
      }
    }
  }
  if(code==='C10'||code==='C09'||code==='C23'||code==='C24'){
    // Covered stairs to the elevated passenger concourse.
    for(const sign of [-1,1]){
      const x=center+sign*(span/2+4.1);
      for(let j=0;j<38;j++){
        const y=8.77-j*.245,at=hall+depth/2+j*.365;
        m.box(ceramic,[x,y,at],[2.8,.37,.413],2);
        for(const s of [-1,1])m.box(glass,[x+s*1.34,y+.6,at],[.081,1.24,.41],2);
        m.box(code==='C23'?accentBlue:roof,[x,y+3,at],[3.24,.144,.49],2,[.59,0,0]);
      }
    }
  }
  if(code==='C07'){
    const length=36,angle=.36,at=z+97;
    for(let i=0;i<length;i+=3){
      const offset=i-length/2;
      m.box(concrete,[center+angle*offset,7.86,at+offset],[span+12,.82,3.72],2);
      for(const s of [-1,1]){
        const x=center+s*(span/2+4)+angle*offset;
        m.box(ceramic,[x,8.76,at+offset],[.48,1.07,3.16],2);
        if(i%15===0)m.box(concrete,[x,3.1,at+offset],[1.32,9.17,1.3]);
        if(i%6===0)m.box(light,[center+s*3.64,7.392,at+offset],[.193,.105,3.57],0);
      }
    }
  }
}


// Modelled landmarks on the harbour branch. Distances are in the same
// rail frame as the platform so that they follow the surveyed alignment.
function harbour(m:Model,stop:Stop,center:number,span:number){
  const {code,z}=stop;
  if(code==='TP01'||code==='TP05'){
    const priuk=code==='TP05',dir=priuk?1:-1;
    const face=z+(priuk?83:-189);
    const height=priuk?14:11;
    m.box(ceramic,[center,4.8,face],[span+7,11.7,2]);
    m.box(roof,[center,10.8,face],[span+8,.37,5]);
    for(let x=-span/2+2;x<span/2;x+=4){
      const wall=face-dir*1.1;
      m.box(glass,[center+x,6.9,wall],[3.6,4.68,.22]);
      for(let i=-1;i<=1;i++)m.box(frame,[center+x+i*.97,6.9,wall-dir*.13],[.09,4.68,.12]);
      m.box(frame,[center+x,2.16,wall],[2.84,4.27,.14]);
    }
    for(const x of layout(stop).rails){
      const end=face-dir*9;
      m.box(frame,[x,.03,end],[2.66,.29,.32]);
      for(const s of [-1,1]){
        m.beam(frame,[x+s*.57,-.57,end+dir*1.4],[x+s*.57,.11,end],.18);
        m.box(red,[x+s*.79,.05,end-dir*.17],[.65,.24,.094]);
      }
    }
    if(priuk){
      // Broad gabled steel shed, split skylights and exposed ties.
      const half=span/2+2;
      for(let j=-156;j<81;j+=3)for(const side of [-1,1]){
        const slope=4.5/half;
        m.box(j%15===0?glass:roof,[center+side*half/2,height-2.25,z+j],[Math.hypot(half,4.5)+.04,.17,3.09],2,[0,0,-side*Math.atan(slope)]);
        if(j%12)continue;
        const x=center+side*(half-.6);
        m.box(frame,[x,4.15,z+j],[.38,10.7,.38]);
        m.beam(frame,[x,9.33,z+j],[center,height-.24,z+j],.28);
        m.beam(frame,[x,8.54,z+j],[center,8.54,z+j],.22);
        for(let k=0;k<8;k++){
          const a=(x-center)/8;
          m.beam(frame,[x-k*a,8.54,z+j],[x-(k+.5)*a,9.36+(k+.5)*.54,z+j],.118);
          m.beam(frame,[x-(k+1)*a,8.54,z+j],[x-(k+.5)*a,9.36+(k+.5)*.54,z+j],.118);
        }
      }
    }
  }
  if(code==='TP02'){
    // Kampung Bandan. Tracks 7 and 8 run above the six-track lower yard.
    const offset=z+99;
    m.box(concrete,[center,-9.19,offset],[157,1.65,52]);
    for(const lane of [-19,-14.75,-6.05,-1.8,6.9,11.15]){
      m.box(frame,[center,-8.26,offset+lane],[156,.25,3.58]);
      for(const sign of [-1,1])m.box(roof,[center,-8.03,offset+lane+sign*.535],[156,.18,.11]);
      m.box(frame,[center,-2.97,offset+lane],[156,.045,.045]);
    }
    for(const lane of [-10.4,2.55,15.5]){
      m.box(concrete,[center,-7.99,offset+lane],[148,1.43,5.36]);
      for(const s of [-1,1])m.box(rust,[center,-7.25,offset+lane+s*2.34],[148,.06,.32]);
      for(let dx=-68;dx<=68;dx+=12){
        m.box(frame,[center+dx,-5.41,offset+lane],[.22,4.19,.22]);
        m.box(roof,[center+dx,-3.39,offset+lane],[12,.19,5.35]);
      }
    }
    for(let dz=-170;dz<=138;dz+=24){
      if(dz>68&&dz<127)continue;
      for(const side of [-1,1])m.box(concrete,[center+side*5,-6.29,z+dz],[1.05,7.57,1.73]);
    }
  }
  if(code==='TP04'){
    const x=center-161;
    // Pedestrian forecourt, access lanes and landscaping beside the stadium.
    for(let i=-183;i<=183;i+=3){
      m.box(concrete,[center-65,-2.6,z+i],[121,.43,3.49],0);
      m.box(road,[center-16,-2.24,z+i],[12,.16,3.31],0);
      if(i%6===0)m.box(ceramic,[center-16,-2.14,z+i],[.13,.03,3.16],0);
      m.box(water,[center+40,-2.29,z+i],[42,.21,3.51],0);
      m.box(concrete,[center+18,-1.81,z+i],[2.18,1.33,3.52],0);
      m.box(grass,[center+80,-2.54,z+i],[45,.68,3.48],0);
      if(i%12)continue;
      for(const a of [-26,16,62]){
        m.box(tree,[center+a,.42,z+i],[.37,5.8,.43]);
        for(let j=0;j<7;j++)m.plane(foliage[j%foliage.length],[center+a,3.6+.57*Math.sin(i+j),z+i],[5.4,5.6],[j*.27,j*1.5,0]);
      }
      if(i%24===0){
        m.box(frame,[center-23,1.41,z+i],[.124,7.48,.123]);
        m.box(light,[center-22.47,5.14,z+i],[1.31,.12,.33],0);
      }
    }
    for(let i=-153;i<=153;i+=3){
      const arc=Math.sqrt(Math.max(0,1-(i/155)**2)),edge=x+112*arc;
      m.box(concrete,[edge-7,27,z+i],[14,58,3.38],2);
      m.box(glass,[edge+.5,24,z+i],[1.39,36,3.42],2);
      m.box(roof,[edge-9,56,z+i],[27,1.33,3.45],2);
      if(i%6===0)m.beam(ceramic,[edge-2,4,z+i],[edge+3.8,54,z+i],1.1,1.9);
      if(i%12===0)for(const side of [-1,1])m.beam(ceramic,[edge+2,10,z+i],[edge+4,49,z+i+side*12],.61);
    }
    const label=canvasTexture(1024,128,c=>{
      c.fillStyle='white';c.textAlign='center';c.font='bold 81px Arial';
      c.fillText('JAKARTA INTERNATIONAL STADIUM',512,101,1018);
    });
    m.sign(label,[x+117,42,z],[47,5.88],Math.PI/2,true);
    m.box(concrete,[center-13,7.32,z-59],[51,.77,5.11]);
    for(const d of [-1,1])m.box(glass,[center-13,8.6,z-59+2.47*d],[51,2.36,.11]);
  }
}

type Neighborhood=(m:Model,z:number,rand:()=>number,station:boolean,ground:boolean,margin:number)=>void;
export function loopScenery(alongLine:Neighborhood){
  const showDepot=depotScenery();
  const pool=new Map<number,T.Group>();
  function section(at:number){
    const existing=pool.get(at);
    if(existing)return existing;
    const m=new Model(),rand=random(at*29+19),end=at+108;
    const elevated=isPriuk?Math.abs(at+54-stops[1].z)<378:at>stops[12].z-610&&at<stops[12].z+380;
    viaduct(m,at,end,false,!elevated);
    const first=isPriuk?Math.max(at,stops[0].z-180):at;
    const last=isPriuk?Math.min(end,stops[4].z+74):end;
    track(m,trainX,first,last);
    track(m,secondX,first,last,z=>loopSection(z).other);
    // Shared longitudinal slices prevent seams where the relief lines
    // merge or the paired tracks spread around a single island.
    const sections=Array.from({length:37},(_,i)=>loopSection(at+i*3));
    for(const side of ['runningRight','runningLeft'] as const){
      const lanes=Math.max(...sections.map(s=>s[side].length));
      for(let lane=0;lane<lanes;lane++){
        const offset=(z:number)=>{
          const s=loopSection(z);
          return s[side][lane]??s[side].at(-1)??(side==='runningRight'?trainX:s.other);
        };
        let start=at;
        for(let i=0;i<=36;i++){
          const a=at+i*3;
          if(i<36&&Math.max(sections[i][side].length,sections[i+1][side].length)>lane)continue;
          if(start<a&&a>first&&start<last)track(m,offset(Math.max(start,first)),Math.max(start,first),Math.min(a,last),offset,true);
          start=a+3;
        }
      }
    }
    if(!isPriuk)for(const i of [5,32]){
      const a=Math.max(at,stops[i].z-305),b=Math.min(end,stops[i].z+194);
      const offset=(z:number)=>{
        const s=loopSection(z);
        return s.siding??(i===5?s.runningRight:s.runningLeft)[0];
      };
      if(b>a)track(m,offset(a),a,b,offset,true);
    }
    // Connect the inner express track to the far running line at each throat.
    if(!isPriuk)for(const i of [5,11,26,32]){
      const z=stops[i].z,enter=i===5||i===26,dir=i<=11?-1:1;
      const a=Math.max(at,z+(enter?-379:164)),b=Math.min(end,z+(enter?-269:269));
      if(b>a)track(m,intercityX(a,dir),a,b,t=>intercityX(t,dir),true);
    }
    for(let z=at;z<end;z+=18){
      if(isPriuk&&(z<stops[0].z-180||z>stops[4].z+74))continue;
      if(!isPriuk&&Math.abs(z-stops[13].z+50)<133)continue; // soffit-mounted contact lines
      if(!byCrossing(z,5)){
        const [l,r]=limitsAt(z),[l2,r2]=limitsAt(z+18);
        catenary(m,z,l,r,l2,r2);
      }
      if(!byCrossing(z+9,5))waysideLamp(m,z+9,z+9);
    }
    for(let z=at;z<end;z+=9){
      if(byCrossing(z,12))continue;
      const station=stops.some(s=>z>s.z-230&&z<s.z+110);
      const depot=depotSites.find(site=>Math.abs(z-site.z)<384);
      const canal=!isPriuk&&z>stops[13].z+292&&z<stops[16].z-194;
      const industrial=isPriuk?z>stops[3].z+280:z<stops[3].z+450||z>stops[34].z-450;
      const [left,right]=limitsAt(z);
      if(isPriuk&&Math.abs(z-stops[1].z-99)<29)continue;
      if(!isPriuk&&Math.abs(z-stops[13].z+50)<273)continue; // shared station district
      if(depot){
        const x=depot.side<0?right:left;
        m.box(road,[x-depot.side*6,-1.17,z],[10,.17,9.23],2);
        m.box(ceramic,[x-depot.side*19,3,z],[13,10,8.73]);
        for(const h of [1,4,6.48])m.box(glass,[x-depot.side*12.42,h,z],[.17,1.1,7.78]);
      }else if(canal){
        // West Flood Canal, towpath and high-rise frontage at Dukuh Atas.
        m.box(water,[left-15,-2.15,z],[24,.13,9.79],0);
        for(const d of [2,28])m.box(concrete,[left-d,-1.17,z],[2.44,2.36,9.41],2);
        m.box(road,[right+5,-.94,z],[9,.14,9.34],0);
        if(z%36===0){
          const x=right+24,h=27+rand()*61;
          m.box(glass,[x,h/2-2,z],[19,h,27]);
          for(let i=1;i<h-1;i+=3.58)m.box(roof,[x,i,z],[19.33,.48,27.38],2);
          for(let j=-12;j<13;j+=4)m.box(frame,[x-9.56,h/2-2,z+j],[.18,h,.18],2);
        }
      }else if(industrial&&z%54<36){
        if(z%54===18){
          const x=left-17;
          m.box(ceramic,[x,3.13,z],[23,9.91,31]);
          m.box(roof,[x,8.22,z],[24,.37,32]);
          m.box(accentBlue,[x+11.57,6.4,z],[.24,1.3,31]);
          for(let k=-2;k<=2;k++){
            m.box(frame,[x+11.58,1.4,z+k*5.74],[.162,4.61,4.39]);
            m.box(roof,[x+12.39,3.88,z+k*5.74],[1.93,.15,4.71]);
          }
          for(let j=0;j<2;j++)for(let k=0;k<5;k++){
            const bx=right+9+j*8,bz=z+k*3.38-7;
            m.box([red,accentBlue,rust,frame][(j+k)%4],[bx,.37,bz],[6.21,2.68,2.47]);
            for(let t=-1;t<=1;t+=.2)m.box(frame,[bx-3.119,.38,bz+t],[.039,2.645,.044],0);
          }
        }
      }else if(!isPriuk||Math.abs(z-stops[3].z)>186)alongLine(m,z,rand,station,!elevated,station?7:1);
      for(const side of [-1,1]){
        if(depot&&side===depot.side)continue;
        const x=side<0?left:right;
        if(elevated){
          const lane=x+side*5.45;
          m.box(road,[lane,-5.54,z],[10.9,.25,9.57],2);
          m.box(creamRoad,[lane,-5.387,z],[.14,.02,4.41],2);
          m.box(concrete,[lane+side*4.85,-5.12,z],[1.37,.69,9.33],2);
          if(rand()<.37){
            const dir=rand()<.5?-1:1;
            const cx=lane+dir*2.19,body=[frame,ceramic,red,accentBlue][Math.floor(rand()*4)];
            m.box(body,[cx,-4.88,z],[1.79,.64,4.23]);
            m.box(glass,[cx,-4.293,z],[1.62,.57,2.63]);
            m.box(body,[cx,-3.97,z],[1.63,.11,2.61]);
            for(const s of [-1,1]){
              m.box(body,[cx+s*.808,-4.29,z],[.048,.58,.12]);
              for(const d of [-1,1]){
                m.cylinder(frame,[cx+s*.815,-5.12,z+d*1.37],.62,.23,[0,0,Math.PI/2]);
                m.box(d===dir?light:red,[cx+s*.606,-4.87,z+d*2.126],[.411,.183,.047]);
              }
            }
          }
          if(z%18===0){
            m.box(tree,[x+side*12,-3.39,z],[.28,5.51,.32]);
            for(let j=0;j<6;j++)m.plane(foliage[j%foliage.length],[x+side*12,-.89+rand()*1.47,z],[4.54,5.23],[j*.32,j*1.51,0]);
          }
        }
        m.box(grass,[x+side*15,elevated?-6.13:-2.67,z],[30,.55,9.63],0);
        if(!elevated&&rand()<.47&&!station){
          const tx=x+side*2.33;
          m.box(tree,[tx,1.49,z],[.33,5.72,.35]);
          for(let i=0;i<6;i++)m.plane(foliage[i%foliage.length],[tx,3.32+rand()*2,z+rand()*2],[4.39,4.14],[.23*i,rand()*3.14,0]);
        }
      }
    }
    const group=m.finish();
    bend(group,0,false);
    pool.set(at,group);
    return group;
  }
  return (root:T.Group,focus:number)=>{
    if(!isPriuk)showDepot(root,focus);
    const first=Math.floor((focus-486)/108)*108,limit=focus+486;
    for(const [key,group] of pool)if(key<first||key>limit){
      for(const child of group.children)if(child instanceof T.InstancedMesh){child.dispose();child.geometry.dispose()}
      pool.delete(key);
    }
    for(let at=first;at<=limit;at+=108)root.add(section(at));
  };
}
const creamRoad=paint(0xe4d8ae),accentBlue=paint(0x35628a);
