import {overpasses,roadSpace,wooded,trees} from './roads';
import {canalSection,groundBlocked,occupiedByOther,reserved} from './clearance';
import {worldMode} from './graphics';
import {dukuhStation,insideHall} from './dukuhAtas';
import {canalReach} from './canal';
import {metlandApproach,paddyScenery} from './paddies';
import * as T from 'three';
import {canvasTexture,Model,paint,random} from './model';
import {westScenery} from './westScenery';
import {westInsideHall} from './westArchitecture';
import {currentLine,isLoop,west,isPriuk,depotSites,stops,trainX,type Stop} from './line';
import {jatiFork,jatiRoutes,jatiCrossing,jatiEquipment,layout,loopSection,parallelX,platforms,ease} from './layout';
import {track,secondX,viaduct,limitsAt} from './track';
import {branchPath} from './railBranches';
import {serviceX,serviceYards} from './serviceYards';
import {waysideLamp} from './night';
import {catenary,foliage} from './details';
import {byCrossing} from './crossings';
import {bend,locationAt} from './geometry';
import {loopGrade} from './spatial';
import {intercityX} from './intercity';

const concrete=paint(0xb2b2a8),frame=paint(0x495766),ceramic=paint(0xe4e2d5);
const glass=paint(0x375c70,.23,.26),roof=paint(0x8995a0,.47,.36),red=paint(0xab3832);
const brick=paint(0x975841),rust=paint(0xbb723d),tree=paint(0x534235);
export const loopGround=paint(0x536841);
const water=paint(0x446c6a,.21,.3),road=paint(0x4c5052);
const light=new T.MeshStandardMaterial({color:0xfff9dd,emissive:0xfff3c6,emissiveIntensity:2.1});
const transfer:Record<string,string>={
  TP01:'Lin Bogor',TP02:'Lin Cikarang',TP03:'Ancol',TP04:'Stadion JIS',TP05:'Pelabuhan',
  C26:'KA Lokal  •  Walahar',C21:'KA Jarak Jauh  /  Lin Cikarang',C15:'KA Jarak Jauh',
  C13:'Lin Bogor  /  KA Bandara',
  C10:'Lin Rangkasbitung',C09:'Lin Tangerang  /  KA Bandara',C07:'Lin Tanjung Priok',C04:'KA Jarak Jauh'
};

export function loopArchitecture(m:Model,props:Model,stop:Stop,accent:T.Material){
  const {rails}=layout(stop),{z,code}=stop;
  if(code==='C12'||code==='C11')return dukuhStation(m,props,code==='C11');
  const center=(rails[0]+rails.at(-1)!)/2,span=rails.at(-1)!-rails[0]+7;
  const hub=rails.length>=6;
  if(isPriuk)harbour(m,stop,center,span);
  const modern=(!isPriuk&&hub)||code==='TP04'||['C09','C20','C16','C17','C18','C22','C25','C24','C23'].includes(code);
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
    // Kampung Bandan. Tracks 7 and 8 run above the three-track lower yard.
    // The crossing sits 60 m behind the TP02 reference mark. Leave
    // clearance over the actual C07 tracks and their overhead equipment.
    for(let dz=-170;dz<=138;dz+=24){
      if(dz> -104&&dz< -20)continue;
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
      m.box(loopGround,[center+80,-2.54,z+i],[45,.68,3.48],0);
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

type Neighborhood=(m:Model,z:number,rand:()=>number,station:boolean,ground:boolean,margin:number,world?:number,otherLead?:boolean,groundY?:number)=>void;
export function loopScenery(alongLine:Neighborhood){
  return (at:number,limit:number)=>{
    const m=new Model(),rand=random(at*29+19),end=limit;
    const elevated=west?false:isPriuk?Math.abs(at+54-stops[1].z)<378:at>stops[12].z-960&&at<stops[12].z+390;
    viaduct(m,at,end,false,!elevated);
    const first=isPriuk?Math.max(at,stops[0].z-180):at;
    const last=isPriuk||west==='tangerang'?Math.min(end,stops.at(-1)!.z+74):end;
    const duri=west==='tangerang'&&first<stops[0].z+205;
    const owner=currentLine()+'/'+at;
    const branch=(name:string,a:number,b:number,fn:(z:number)=>number,other=false)=>branchPath(owner,name,a,b,fn,other);
    if(isLoop)for(const site of serviceYards){
      const cargo=site.name==='Jakarta Gudang',cp=site.name==='Depo Cipinang';
      for(let i=0;i<(cp?1:3);i++){
        const a=Math.max(at,site.a+i*18),b=Math.min(end,site.b-i*18);if(b<=a)continue;
        const fn=branch(site.name+' '+i,a,b,z=>serviceX(site,z,i));
        track(m,fn(a),a,b,fn,true,false);
        for(let z=a;z<b;z+=3)m.box(concrete,[fn(z),-1.57,z+1.5],[4.5,.94,3.03]);
      }
      if(cp)continue;
      const mid=(site.a+site.b)/2;
      for(let j=-6;j<=6;j++){
        const z=mid+j*13;if(z<at||z>=end)continue;
        if(cargo){
          for(let k=0;k<3;k++)for(let h=0;h<(j%2?2:3);h++){
            const x=-24-k*3.1,y=.2+h*2.61;
            m.box([rust,accentBlue,brick,glass][(j+8+k+h)%4],[x,y,z],[2.44,2.58,12.16]);
            for(let n=-5;n<=5;n++)m.box(frame,[x+1.23,y,z+n],[.06,2.42,.055]);
          }
          if(j%4===0){for(const x of [-37,-21])m.box(rust,[x,4.8,z],[.65,12,.8]);m.box(rust,[-29,11,z],[19,.8,1.1])}
        }else{
          for(const x of [-21,-10])m.box(frame,[x,3.2,z],[.3,8.8,.4]);
          for(const side of [-1,1])m.box(roof,[-15.5+side*3,8,z],[6.25,.2,13.02],2,[0,0,-side*.14]);
          m.box(light,[-15.5,7.3,z],[.24,.1,10]);
        }
        m.box(ceramic,[-47,3,z],[15,8.4,12.98]);m.box(roof,[-47,7.3,z],[16,.3,13]);
        m.box(glass,[-39.45,4,z],[.1,1.7,11.8]);
      }
    }
    track(m,trainX,duri?Math.max(first,stops[0].z-173):first,last);
    if(duri){
      const a=Math.max(first,stops[0].z+76),b=Math.min(last,stops[0].z+205);
      if(b>a)track(m,trainX,a,b,branch('Duri',a,b,parallelX,true),true);
    }
    track(m,secondX,first,last,branch('Jalur balik',first,last,z=>loopSection(z).other,!duri));
    // Shared longitudinal slices prevent seams where the relief lines
    // merge or the paired tracks spread around a single island.
    const intervals=Math.ceil((end-at)/3);
    const sections=Array.from({length:intervals+1},(_,i)=>loopSection(Math.min(end,at+i*3)));
    for(const side of ['runningRight','runningLeft'] as const){
      const lanes=Math.max(...sections.map(s=>s[side].length));
      for(let lane=0;lane<lanes;lane++){
        const offset=(z:number)=>{
          const s=loopSection(z);
          return s[side][lane]??s[side].at(-1)??(side==='runningRight'?trainX:s.other);
        };
        let start=at;
        for(let i=0;i<=intervals;i++){
          const a=Math.min(end,at+i*3);
          if(i<intervals&&Math.max(sections[i][side].length,sections[i+1][side].length)>lane)continue;
          if((west||isPriuk)&&at<stops[0].z+280)continue;
          const fork=isLoop&&side==='runningRight'&&at<=jatiFork&&a>=jatiFork;
          const until=Math.min(a,last,fork?jatiFork:Infinity);
          const lo=Math.max(start,first);
          if(until>lo)track(m,offset(lo),lo,until,branch(side+' '+lane,lo,until,offset),true);
          start=a+3;
        }
      }
    }
    if(isLoop)for(const i of [5,32]){
      const a=Math.max(at,stops[i].z-305),b=Math.min(end,stops[i].z+194);
      const offset=(z:number)=>{
        const s=loopSection(z);
        return s.siding??(i===5?s.runningRight:s.runningLeft)[0];
      };
      if(b>a)track(m,offset(a),a,b,branch('Siding '+i,a,b,offset),true);
    }
    // Both ends of the Bekasi express pair use the outer through track.
    if(isLoop)for(const i of [5,32]){
      const z=stops[i].z,enter=i===5,dir=enter?-1:1;
      const a=Math.max(at,z+(enter?-379:164)),b=Math.min(end,z+(enter?-269:269));
      if(b>a)track(m,intercityX(a,dir),a,b,branch('Bekasi '+dir,a,b,t=>intercityX(t,dir)),true);
    }
    // One set of connecting rails for both services, all measured in the
    // same frame. No separate sections, walls or lamp posts inside the yard.
    if(isLoop){
      const jng=stops[11].z;
      const a=Math.max(at,jng+jatiCrossing[0]),b=Math.min(end,jng+jatiCrossing[1]);
      if(b>a){
        for(const dir of [-1,1]){
          const route=(v:number)=>dir>0?jatiRoutes(v-jng).outbound:jatiRoutes(v-jng).inbound;
          track(m,route(a),a,b,branch('Jatinegara '+dir,a,b,route),true,false);
          track(m,intercityX(a,dir),a,b,branch('Jatinegara KAJJ '+dir,a,b,v=>intercityX(v,dir)),true,false);
        }
      }
      // Switch point machines & yellow/black dwarf markers along the Jatinegara west ladder.
      for(const [dz,side] of [
        [jatiCrossing[0],-1],[98,-1],[114,-1],[152,1],
        [182,1],[jatiCrossing[1],-1],[248,1]
      ]){
        const vz=jng+dz;
        if(vz<at||vz>=end)continue;
        const sx=jatiEquipment(vz,side);
        if(occupiedByOther('cikarang',vz,sx,.8,1.2,-1.1,1.2))continue;
        m.box(frame,[sx,-.66,vz],[.58,.28,1.12],2);
        m.box(creamRoad,[sx,-.5,vz],[.54,.06,1.06],2);
        m.box(concrete,[sx+side*.55,-.6,vz+1.1],[.24,.46,.24],2);
        m.box(frame,[sx+side*.55,-.3,vz+1.1],[.26,.16,.2],2);
      }
    }
    for(let z=Math.ceil(at/18)*18;z<end;z+=18){
      if((isPriuk||west)&&z<stops[0].z+207)continue;
      if(z<first||z>last||west&&stops.some(s=>westInsideHall(s,z)))continue;
      if(isLoop&&(Math.abs(z-stops[13].z+50)<133||insideHall(z)))continue; // soffit-mounted contact lines
      if(!byCrossing(z,5)){
        const [l,r]=limitsAt(z),[l2,r2]=limitsAt(z+18);
        catenary(m,z,l,r,l2,r2,limitsAt(z));
      }
      if(!byCrossing(z+9,5))waysideLamp(m,z+9,z+9);
    }
    // Architectural repeats use exact multiples of nine metres. Section
    // origins follow survey chainage and can fall between those grid points.
    for(let z=Math.ceil(at/9)*9;z<end;z+=9){
      if((isPriuk||west)&&z<stops[0].z+248)continue;
      if(west){
        westScenery(m,z,rand,alongLine);
        continue;
      }
      if(isLoop&&!byCrossing(z,13))for(const s of [-1,1]){
        if(wooded(z,s))trees(m,z,s,limitsAt(z)[s>0?1:0]);
      }
      if(isLoop&&paddyScenery(m,z))continue;
      const crossing=byCrossing(z,12);
      if(isLoop&&canalSection(z)){
        const [left,right]=limitsAt(z);
        canalReach(m,z,left,right,crossing);
        continue;
      }
      if(crossing)continue;
      const station=stops.some(s=>z>s.z-230&&z<s.z+110);
      const depot=depotSites.find(site=>Math.abs(z-site.z)<384);
      const industrial=isPriuk?z>stops[3].z+280:z<stops[3].z+450||z>stops[34].z-450;
      const [left,right]=limitsAt(z);
      if(isLoop&&serviceYards.some(s=>s.name!=='Depo Cipinang'&&z>s.a-10&&z<s.b+10)){
        m.box(loopGround,[-24,-1.78,z],[68,1.1,9.1]);continue;
      }
      if(isLoop&&metlandApproach(m,z,left,right))continue;
      if(isPriuk&&Math.abs(z-stops[1].z+62)<61)continue;
      if(isLoop&&Math.abs(z-stops[19].z+148)<45)continue;
      if(isLoop&&Math.abs(z-stops[13].z+50)<540)continue; // shared station district
      // Jatinegara west throat landmarks: Dipo Lokomotif Jatinegara on the north (-X)
      // and Jl. Bekasi Barat commercial boulevard on the south (+X).
      const jngThroat=isLoop&&z>stops[11].z+80&&z<stops[11].z+445;
      const jngRetThroat=isLoop&&z>stops[26].z-540&&z<stops[26].z-140;
      // Kampung Bandan IRL green triangle southwest of the curve (-X) & WTC commercial north (+X).
      const kpbPark=isLoop&&z>stops[19].z-740&&z<stops[19].z-55;
      if(jngThroat){
        // South side (+X): Jl. Bekasi Barat wide avenue & dense urban shophouses.
        const rd=right+8.5;
        if(!groundBlocked('cikarang',z,rd,5.2,4.55,-1.15)){
          m.box(road,[rd,-1.35,z],[10.4,.28,9.02],2);
          m.box(creamRoad,[rd,-1.2,z],[.14,.02,4.2],2);
          m.box(concrete,[rd-5.1,-1.15,z],[.75,.4,9.02],2);
        }
        if(!reserved('cikarang',z,rd+11.5,5.8,4.6)&&!roadSpace('cikarang',z,rd+11.5,6)){
          const h=6+rand()*8;
          m.box(z%18===0?ceramic:concrete,[rd+11.5,h*.5-1.6,z],[10.5,h,8.6],2);
          m.box(z%27===0?brick:roof,[rd+11.5,h-1.5,z],[11,.36,8.8],2);
          for(let y=1.0;y<h-2;y+=3.1)m.box(glass,[rd+6.2,y,z],[.14,1.45,6.8],2);
        }
        if(z%18===0&&!reserved('cikarang',z,rd+5.4,1.8,2.4)){
          m.box(tree,[rd+5.4,1.4,z],[.32,5.4,.32],0);
          for(let j=0;j<5;j++)m.plane(foliage[j%foliage.length],[rd+5.4+rand()*1.6-.8,3.8+rand()*1.4,z+rand()*2-1],[4.4,4.2],[.2*j,rand()*3.14,0]);
        }
        // North side (-X): Dipo Lokomotif Jatinegara (terracotta heritage shed + dark corrugated bay).
        const dz=z-stops[11].z;
        const apronX=left-18;
        if(!groundBlocked('cikarang',z,apronX,15,4.55,-1.25))
          m.box(concrete,[apronX,-1.55,z],[30,.6,9.02],0);
        if(dz>145&&dz<325&&z%9===0){
          // Main terracotta-roofed locomotive shed + parallel dark-steel service bay.
          const shedX=left-26;
          if(!reserved('cikarang',z,shedX,11.5,5.5)){
            m.box(concrete,[shedX,3.2,z],[20,9.2,9.02],2);
            m.box(brick,[shedX-5.2,8.85,z],[11.2,.28,9.04],3,[0,0,.22]);
            m.box(brick,[shedX+5.2,8.85,z],[11.2,.28,9.04],3,[0,0,-.22]);
            m.box(glass,[shedX+10.05,5.1,z],[.14,2.1,7.8],2);
            m.box(frame,[shedX+10.05,1.2,z],[.16,4.6,5.2],2);
            m.box(rust,[shedX+10.12,7.1,z],[.22,.62,9.02],2);
          }
          const annexX=left-47;
          if(!reserved('cikarang',z,annexX,9.5,5.5)){
            m.box(frame,[annexX,2.6,z],[16,8,9.02],2);
            m.box(roof,[annexX,6.8,z],[17,.32,9.04],2);
            m.box(glass,[annexX+8.06,4.4,z],[.14,1.6,7.4],2);
          }
        }
        if(z%36===0&&!reserved('cikarang',z,left-6,1.2,1.2)){
          m.cylinder(frame,[left-6,5.4,z],.16,13);
          m.box(frame,[left-6,11.9,z],[2.4,.22,.28],2);
          m.box(light,[left-6,11.72,z],[1.9,.12,.55],0);
        }
        if(!worldMode)for(const side of [-1,1]){
          const x=side<0?left:right;
          for(let k=0;k<5;k++){
            const gx=x+side*(3+k*6);
            if(!groundBlocked(currentLine(),z,gx,3.0,4.55,-2.35))
              m.box(loopGround,[gx,-2.67,z],[6.0,.55,9.02],0);
          }
        }
        continue;
      }
      if(jngRetThroat){
        // Populate outer edges of the Pondok Jati–Jatinegara flyover curve (clear of Dipo wedge).
        alongLine(m,z,rand,false,true,4);
        for(const side of [-1,1]){
          const x=side<0?left:right;
          const tx=x+side*3.8;
          if(rand()<.55&&!reserved(currentLine(),z,tx,2.4,4.4)&&!roadSpace(currentLine(),z,tx,4)){
            m.box(tree,[tx,1.4,z],[.32,5.6,.34],0);
            for(let i=0;i<5;i++)m.plane(foliage[i%foliage.length],[tx,3.3+rand()*1.8,z+rand()*2-1],[4.5,4.2],[.2*i,rand()*3.14,0]);
          }
          if(!worldMode)for(let k=0;k<5;k++){
            const gx=x+side*(3+k*6);
            if(!groundBlocked(currentLine(),z,gx,3.0,4.55,-2.35))
              m.box(loopGround,[gx,-2.67,z],[6.0,.55,9.02],0);
          }
        }
        continue;
      }
      if(kpbPark){
        // Kampung Bandan southwest green triangle (-X): lush tropical woodland & parkland.
        if(!worldMode)for(let k=0;k<9;k++){
          const gx=left-(4+k*8);
          if(!groundBlocked('cikarang',z,gx,4.0,4.55,-2.25))
            m.box(loopGround,[gx,-2.58,z],[8.0,.62,9.02],0);
        }
        for(let t=0;t<3;t++){
          const tx=left-4-rand()*58;
          if(reserved('cikarang',z,tx,2.6,4.5))continue;
          const h=3.8+rand()*4.5;
          m.box(tree,[tx,h*.5-1.5,z],[.34,h,.36],0);
          for(let j=0;j<6;j++)m.plane(foliage[(j+t)%foliage.length],[tx+rand()*2.4-1.2,h-1.2+rand()*2,z+rand()*3-1.5],[5.2,4.8],[j*.25,rand()*3.14,0]);
        }
        // North/east side (+X): Ancol / WTC Mangga Dua commercial & logistics blocks.
        if(!worldMode)for(let k=0;k<6;k++){
          const gx=right+(4+k*8);
          if(!groundBlocked('cikarang',z,gx,4.0,4.55,-2.25))
            m.box(loopGround,[gx,-2.58,z],[8.0,.62,9.02],0);
        }
        if(z%36===0&&!reserved('cikarang',z,right+22,12,14)){
          const h=9+rand()*12;
          m.box(ceramic,[right+22,h*.5-1.5,z],[20,h,24],2);
          m.box(roof,[right+22,h-1.35,z],[21,.4,25],2);
          m.box(accentBlue,[right+11.9,h-3,z],[.22,1.1,23],2);
          for(let y=1.5;y<h-3.5;y+=3.2)m.box(glass,[right+11.92,y,z],[.14,1.6,21],2);
        }
        continue;
      }
      if(depot){
        const x=depot.side<0?right:left;
        m.box(road,[x-depot.side*6,-1.17,z],[10,.17,9.23],2);
        if(reserved(currentLine(),z,x-depot.side*19,6.7,4.5))continue;
        m.box(ceramic,[x-depot.side*19,3,z],[13,10,8.73]);
        for(const h of [1,4,6.48])m.box(glass,[x-depot.side*12.42,h,z],[.17,1.1,7.78]);
      }else if(industrial&&z%54<36){
        if(z%54===18){
          const x=left-17;
          if(reserved(currentLine(),z,x,13.7,16.4))continue;
          m.box(ceramic,[x,3.13,z],[23,9.91,31]);
          m.box(roof,[x,8.22,z],[24,.37,32]);
          m.box(accentBlue,[x+11.57,6.4,z],[.24,1.3,31]);
          for(let k=-2;k<=2;k++){
            m.box(frame,[x+11.58,1.4,z+k*5.74],[.162,4.61,4.39]);
            m.box(roof,[x+12.39,3.88,z+k*5.74],[1.93,.15,4.71]);
          }
          for(let j=0;j<2;j++)for(let k=0;k<5;k++){
            const bx=right+9+j*8,bz=z+k*3.38-7;
            if(reserved(currentLine(),bz,bx,3.3,1.3))continue;
            m.box([red,accentBlue,rust,frame][(j+k)%4],[bx,.37,bz],[6.21,2.68,2.47]);
            for(let t=-1;t<=1;t+=.2)m.box(frame,[bx-3.119,.38,bz+t],[.039,2.645,.044],0);
          }
        }
      }else if(isLoop||Math.abs(z-stops[3].z)>186){
        const base=isLoop&&z>33300&&z<36480?loopGrade(z)-locationAt(z).y:undefined;
        alongLine(m,z,rand,station,!elevated,station?7:1,z,false,base);
      }
      const groundY=elevated&&isLoop?loopGrade(z)-locationAt(z).y:-6.13;
      const lift=groundY+6.13;
      if(elevated&&isLoop&&z%27===0&&groundY<-5.4){
        const center=(left+right)/2;
        if(!occupiedByOther('cikarang',z,center,1.65,1.3,groundY-1,-3)){
          const height=-4-groundY+1;
          m.box(concrete,[center,-4-height/2,z],[2.16,height,2.06],2);
          m.box(concrete,[center,-3.94,z],[right-left-.42,1.12,2.41],2);
          m.box(frame,[center,-3.47,z],[right-left-.68,.24,2.42],2);
        }
      }
      for(const side of [-1,1]){
        if(depot&&side===depot.side||wooded(z,side)||roadSpace(currentLine(),z,side<0?left:right,10))continue;
        const x=side<0?left:right;
        if(elevated){
          const lane=x+side*5.45;
          const roadClear=!occupiedByOther(currentLine(),z,lane,6.4,5.2,lift-6.5,1.5)&&
            !groundBlocked(currentLine(),z,lane,6.4,5.2,lift-5.2);
          if(roadClear){
            m.box(road,[lane,lift-5.54,z],[10.9,.25,9.57],2);
            m.box(creamRoad,[lane,lift-5.387,z],[.14,.02,4.41],2);
            m.box(concrete,[lane+side*4.85,lift-5.12,z],[1.37,.69,9.33],2);
            if(rand()<.37){
              const dir=rand()<.5?-1:1;
              const cx=lane+dir*2.19,body=[frame,ceramic,red,accentBlue][Math.floor(rand()*4)];
              m.box(body,[cx,lift-4.88,z],[1.79,.64,4.23]);
              m.box(glass,[cx,lift-4.293,z],[1.62,.57,2.63]);
              m.box(body,[cx,lift-3.97,z],[1.63,.11,2.61]);
              for(const s of [-1,1]){
                m.box(body,[cx+s*.808,lift-4.29,z],[.048,.58,.12]);
                for(const d of [-1,1]){
                  m.cylinder(frame,[cx+s*.815,lift-5.12,z+d*1.37],.62,.23,[0,0,Math.PI/2]);
                  m.box(d===dir?light:red,[cx+s*.606,lift-4.87,z+d*2.126],[.411,.183,.047]);
                }
              }
            }
          }
          if(z%18===0&&!reserved(currentLine(),z,x+side*12,2.4)&&!occupiedByOther(currentLine(),z,x+side*12,2.6,3.2,lift-6.2,1)){
            m.box(tree,[x+side*12,lift-3.39,z],[.28,5.51,.32]);
            for(let j=0;j<6;j++)m.plane(foliage[j%foliage.length],[x+side*12,lift-.89+rand()*1.47,z],[4.54,5.23],[j*.32,j*1.51,0]);
          }
        }
        const gy=elevated?groundY:-2.67;
        if(!worldMode)for(let k=0;k<5;k++){
          const gx=x+side*(3+k*6);
          if(!groundBlocked(currentLine(),z,gx,3.0,4.55,gy+.3))
            m.box(loopGround,[gx,gy,z],[6.0,.55,9.02],0);
        }
        if(!elevated&&rand()<.47&&!station){
          const tx=x+side*3.12;
          if(reserved(currentLine(),z,tx,2.46,4.5))continue;
          m.box(tree,[tx,1.49,z],[.33,5.72,.35]);
          for(let i=0;i<6;i++)m.plane(foliage[i%foliage.length],[tx,3.32+rand()*2,z+rand()*2],[4.39,4.14],[.23*i,rand()*3.14,0]);
        }
      }
    }
    const group=m.finish();
    bend(group,0,false);
    overpasses(group,at,end);
    return group;
  };
}
const creamRoad=paint(0xe4d8ae),accentBlue=paint(0x35628a);
