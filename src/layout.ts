import measuredSwitches from './switches.json';
import {carCount,carPitch,loopStart,west,westStops,isRegional,isPriuk,priukStops,isLoop,loopStops,onLayoutChange,isNambo, stops, gambir, trainX, type Stop} from './line';

export const doubleTrack = trainX+4.25;
export const islandPitch = 8.7;
export const yards=[stops[0],gambir,stops[12],stops[18],stops[19],stops[20],stops[23]];
onLayoutChange(()=>{if(!isRegional)yards[yards.length-1]=stops[23]});
// Cross-sections are ordered from the driver's right towards the left.
// The outbound rail stays on the map alignment. Other tracks fan out.
export function layout(stop:Stop){
  const x=trainX, p=islandPitch, pair=4.25;
  if(profiles[stop.code])return loopLayout(stop);
  if(stop.name==='Bogor'){
    const rails=Array.from({length:8},(_,i)=>x+Math.floor(i/2)*(p+pair)+(i%2)*pair);
    return {rails,numbers:[8,7,6,5,4,3,2,1],sides:true};
  }
  if(stop.name==='Pondok Rajeg')return {rails:[x],numbers:[1],sides:true};
  if(stop.name==='Nambo')return {rails:Array.from({length:8},(_,i)=>x+i*pair),numbers:[1,2,3,4,5,6,7,8],sides:false};
  if(stop.name==='Bojong Gede'||stop.name==='Cilebut')return {rails:[x,x+p],numbers:[2,1],sides:true};
  if(stop.code===stops[0].code){
    const rails=[x];
    for(let i=1;i<11;i++)rails.push(rails[i-1]+(i%2?p:pair));
    return {rails,numbers:[11,10,9,8,7,6,5,4,3,2,1],sides:true};
  }
  if(stop.code===stops[18].code)return {rails:[x,x+p,x+p+pair],numbers:[3,2,1],sides:true};
  if(stop.code===stops[19].code)return {rails:[x,x+p,x+p+pair,x+2*p+pair],numbers:[4,3,2,1],sides:false};
  if(stop.code===gambir.code||stop.code===stops[12].code)return {rails:[x-p,x,x+pair,x+pair+p],numbers:[4,3,2,1],sides:false};
  return {rails:[x,x+pair],numbers:[2,1],sides:true};
}
export function platforms(stop:Stop) {
  const {rails,numbers,sides}=layout(stop);
  const p:{x:number;side:number;island:boolean;label:string}[]=[];
  const edges=profiles[stop.code]?profiles[stop.code].edges:stop.name==='Nambo'?'r':undefined;
  if(sides||edges?.includes('r'))p.push({x:rails[0]-4.35,side:1,island:false,label:String(numbers[0])});
  for(let i=1;i<rails.length;i++)if(rails[i]-rails[i-1]>7){
    p.push({x:(rails[i-1]+rails[i])/2,side:-1,island:true,label:numbers[i]+'   |   '+numbers[i-1]});
  }
  if(stop.code==='B14')p.push({x:rails[0]-4.35,side:1,island:false,label:'4'});
  if((sides||edges?.includes('l'))&&rails.length>1)p.push({x:rails[rails.length-1]+4.35,side:-1,island:false,label:String(numbers.at(-1))});
  return p;
}
// Additional airport lead settles alongside the main pair before JPL 14.
// This distance is shared by the track mesh, NPCs, barriers and portals.
export function airportSpacing(z:number){
  return (4.25+21.65*(1-ease(z,300,674)))*(1-ease(z,867,1012));
}
export function ease(v:number,start:number,end:number){
  const t=Math.max(0,Math.min(1,(v-start)/(end-start)));
  return t*t*(3-2*t);
}
// Both directions share the same rail on the branch, except at loops.
// OSM 11611942201 is the common toe, 11611942202 crosses the returning
// Bogor track and 3549574264 leads out onto the single-track branch.
export const branchStart=stops[20].z+361.111;
export const branchClear=stops[20].z+453.218;
// Shared crossing curve, tangent to the southbound rail at its toe.
export function crossingOffset(z:number){
  const m=Math.max(0,z-branchStart);
  return 4.25*(m<16?m*m/32:m-8)/50;
}
export const inFork=(z:number)=>!isRegional&&z>=branchStart-15&&z<branchStart+347;
function pairs(){return isNambo?[
  [-Infinity,branchStart],
  [stops[22].z-315,stops[22].z+207],
]:[[-Infinity,Infinity]]}
export let pairedRanges=pairs();
onLayoutChange(()=>{pairedRanges=pairs()});
export const mirrorZ=(z:number)=>loopStops[0].z+loopStops[37].z-105-z;
export const returnJoin=loopStops[26].z-155;
export function parallelX(z:number){
  // The return service follows the same physical platform tapers in
  // reverse. Rebuilding the asymmetric entry/exit eases shifts the axles.
  if(isLoop&&z>=returnJoin)return loopSection(mirrorZ(z),'cikarang').other;
  if(west==='tangerang'&&z<stops[0].z+205){
    // Both Tangerang directions share platform track 5 at Duri.
    return trainX+(loopSection(z).other-trainX)*ease(z-stops[0].z,76,205);
  }
  if(isRegional)return loopSection(z).other;
  if(isNambo&&z>stops[20].z+110){
    const separation=Math.max(0,1-crossingOffset(z)/4.25)
      +ease(z-stops[22].z,-315,-170)*(1-ease(z-stops[22].z,75,207));
    return trainX+4.25*separation;
  }
  if(!isNambo)for(const s of [stops[21],stops[22]]){
    const d=z-s.z;
    if(d>=-380&&d<268)return doubleTrack+(islandPitch-4.25)*ease(d,-380,-174)*(1-ease(d,74,268));
  }
  for(const s of [stops[0],stops[18],stops[19]]){
    const d=z-s.z;
    if(d< -427||d>297)continue;
    const width=s===stops[0]?islandPitch:s===stops[18]?islandPitch+4.25:2*islandPitch+4.25;
    return doubleTrack+(width-4.25)*ease(d,-427,-176)*(1-ease(d,73,297));
  }
  return doubleTrack;
}

// Train-local +X is the driver's left. Select the platform adjacent
// to the running rail and convert its side when the train faces north.
export function platformSide(stop:Stop,direction:number){
  const x=direction>0?trainX:parallelX(stop.z);
  const nearest=platforms(stop).reduce((a,b)=>Math.abs(b.x-x)<Math.abs(a.x-x)-.001?b:a);
  return Math.sign(nearest.x-x)*direction;
}

// Branch geometry is approximate. Wheel events use the OSM survey below.
export const junctions=[
  {stop:stops[0],from:76,to:163,branch:1},
  {stop:gambir,from:-281,to:-170,branch:-1},
  {stop:gambir,from:185,to:74,branch:-1},
  {stop:stops[7],from:-365,to:-310,branch:1},
  {stop:stops[7],from:165,to:220,branch:1},
  {stop:stops[12],from:-281,to:-170,branch:-1},
  {stop:stops[12],from:185,to:74,branch:-1},
  {stop:stops[18],from:-305,to:-170,branch:1},
  {stop:stops[18],from:209,to:74,branch:1},
  {stop:stops[19],from:-308,to:-170,branch:1},
  {stop:stops[19],from:212,to:74,branch:1}
].map(j=>({...j,at:j.stop.z+j.from+Math.sign(j.to-j.from)*21}));
export type Junction=typeof junctions[number];

// Gap indices are zero-based, in transverse order. At an island the
// second running track has to move as well as the platform and its signs.
type Profile={count:number;pair:number;islands:number[];edges:string};
function section(count:number,pair:number,islands:number[],edges=''):Profile{
  return {count,pair,islands,edges};
}
const side=section(2,0,[],'rl'),island=section(2,0,[0]);
const hub=section(8,2,[0,2,4,6]),ddt=section(4,2,[2]);
const profiles:Record<string,Profile>={
  R01:section(6,0,[0,2,4],'l'),R02:side,R03:section(3,0,[1],'rl'),
  R04:side,R05:side,R06:section(3,0,[1],'rl'),R07:side,R08:section(4,1,[0,2],'r'),
  R09:side,R10:side,R11:side,R12:section(4,1,[0,2],'r'),R13:side,
  R14:section(3,1,[0],'l'),R15:section(2,0,[0],'l'),R16:section(4,1,[0,2],'r'),R17:side,
  R18:section(3,0,[1],'r'),R19:section(3,0,[0,1]),R20:section(9,2,[0,2,4,6]),
  T01:section(5,0,[1,3],'r'),T02:side,T03:side,T04:side,T05:side,T06:section(3,0,[1],'r'),
  T07:side,T08:side,T09:section(4,2,[1],'rl'),T10:side,T11:section(4,0,[1],'rl'),
  TP01:section(11,3,[0,2,4,6,8],'l'),TP02:side,TP03:side,
  TP04:section(2,0,[],'l'),TP05:section(8,5,[0,2,4,6]),
  C26:hub,C25:side,C24:island,C23:section(4,1,[0,2]),C22:island,C21:section(8,4,[0,2,4,6]),
  C20:ddt,C19:section(6,3,[2,4]),C18:ddt,C17:ddt,C16:ddt,C15:hub,
  C14:island,C13:section(8,2,[1,3,5]),C12:side,C11:side,C10:section(6,2,[0,2,4],'r'),
  C09:section(5,2,[0,2],'l'),C08:section(3,1,[1],'r'),C07:section(3,1,[0],'l'),
  C06:section(4,1,[1],'r'),C05:section(4,1,[0,2],'rl'),C04:section(6,2,[1,3],'rl'),
  C03:side,C02:side,C01:side,
};
function loopLayout(stop:Stop){
  const {count,pair,islands}=profiles[stop.code];
  const flip=loopStops.indexOf(stop)>25;
  const positions=[0];
  for(let i=0;i<count-1;i++)positions.push(positions[i]+(islands.includes(i)?(stop.code==='C14'?8.35:islandPitch):4.25));
  if(flip)positions.reverse();
  const center=positions[flip?count-2-pair:pair];
  const rails=positions.map(n=>trainX+(n-center)*(flip?-1:1));
  const numbers=positions.map((_,i)=>stop.code==='TP02'?8-i:flip||stop.code.startsWith('TP')||['T01','T10','R01','R05','R11','R15'].includes(stop.code)?count-i:i+1);
  return {rails,numbers,sides:false};
}
function yard(stop:Stop,index:number){
  const {rails}=loopLayout(stop);
  const p=rails.indexOf(trainX);
  const {edges}=profiles[stop.code];
  const gaps=(xs:number[])=>xs.slice(1).map((x,i)=>Math.abs(x-xs[i]));
  return {stop,index,pitch:rails[p+1]-trainX,edges,
    right:gaps(rails.slice(0,p+1).reverse()),left:gaps(rails.slice(p+1))};
}
export const loopYards=loopStops.map(yard),priukYards=priukStops.map(yard);
const westYards={rangkas:westStops.rangkas.map(yard),tangerang:westStops.tangerang.map(yard)};
export const bogies=[2.73,16.82] as const;
export const axleHalfSpacing=.73;
// Distances from the nose, using the same car spacing and wheels as the 205.
export const axleOffsets=Array.from({length:carCount},(_,car)=>bogies.flatMap(center=>[
  car*carPitch+center-axleHalfSpacing,car*carPitch+center+axleHalfSpacing,
])).flat();
// Signed distance from the cab nose to the first wheelset of the cab car
// in the current direction of travel, including reverse shunting.
export function cabAxleOffset(direction:number,gear:number){
  return direction*axleOffsets[gear<0?3:0];
}
// Coordinates from the ordered ways of the six OSM passenger relations.
const shifted=(values:number[],base=loopStart)=>values.map(d=>d+base);
const mainPoints=shifted(measuredSwitches.bogor,stops[0].z);
const branchPoints=shifted(measuredSwitches.nambo,stops[0].z);
export const westSwitches={rangkas:shifted(measuredSwitches.rangkas),tangerang:shifted(measuredSwitches.tangerang)};
export const priukSwitches=shifted(measuredSwitches.priuk);
const measuredLoop=shifted(measuredSwitches.cikarang);
let activeMain=mainPoints,activeBranch=branchPoints;
export function setTurnoutSites(sites:number[]){
  function merge(base:number[],extra:number[]){
    const result=base.slice();
    for(const z of extra)if(!result.some(v=>Math.abs(z-v)<2))result.push(z);
    return result.sort((a,b)=>a-b);
  }
  activeMain=merge(mainPoints,sites);
  activeBranch=merge(branchPoints,sites.filter(z=>z<branchStart));
}
export const switchSites=()=>west?westSwitches[west]:isPriuk?priukSwitches:isLoop?loopSwitches:isNambo?activeBranch:activeMain;
const sectionSource=()=>west??(isPriuk?'priuk':'cikarang');
// One west throat serves both arms of the Cikarang loop. The two north
// roads continue to Pondok Jati, the south pair climbs towards Matraman.
// The two arms use independent track frames beyond this turnout.
export const jatiFork=loopStops[11].z+262;
export const jatiCrossing=[83,219] as const;
// Keep surveyed intermediate sites. Both services cross the same curve ends.
const jatiEnds=jatiCrossing.map(d=>loopStops[11].z+d);
export const loopSwitches=[...measuredLoop,...[...jatiEnds,...jatiEnds.map(mirrorZ)]
  .filter(z=>!measuredLoop.some(site=>Math.abs(site-z)<2))].sort((a,b)=>a-b);
// Both loop legs share one physical ladder, in the west throat's frame.
export function jatiCenters(z:number){
  const s=loopSection(z,'cikarang'),d=z-loopStops[11].z;
  const xs=[...s.rightTracks,trainX,s.other,...s.leftTracks];
  if(d>=jatiCrossing[0]&&d<=jatiCrossing[1]){
    const r=jatiRoutes(d);
    xs.push(r.inbound,r.outbound,r.expressIn,r.expressOut);
  }
  return xs.sort((a,b)=>a-b);
}
export function jatiEquipment(z:number,side:number){
  const xs=[-.6,0,.6,1.3].flatMap(k=>jatiCenters(z+k));
  return (side<0?Math.min(...xs):Math.max(...xs))+side*1.85;
}
const jatiNorth=trainX-4.25;
export function jatiRoutes(d:number){
  const south=doubleTrack+(islandPitch-4.25)*(1-ease(d,74,273));
  const outer=jatiNorth-islandPitch+(islandPitch-4.25)*ease(d,75,184);
  const t=ease(d,...jatiCrossing);
  // Both connecting roads start and end tangent to the through tracks.
  const inbound=south+(jatiNorth-south)*t;
  const outbound=trainX+(outer-trainX)*t;
  const expressIn=jatiNorth+(south-jatiNorth)*t;
  const expressOut=outer+(trainX-outer)*t;
  return {south,north:jatiNorth,outer,inbound,outbound,expressIn,expressOut};
}
export function loopSection(z:number,source:'rangkas'|'tangerang'|'cikarang'|'priuk'=sectionSource()){
  const west=source==='rangkas'||source==='tangerang'?source:null,isPriuk=source==='priuk',isLoop=source==='cikarang';
  const station=(west?westYards[west]:isPriuk?priukYards:loopYards).find(s=>{
    if(isLoop&&s.index===11)return z>=s.stop.z-389&&z<=s.stop.z+345;
    return z>=s.stop.z-389&&z<=s.stop.z+280;
  });
  const d=station?z-station.stop.z:Infinity;
  const jngRet=isLoop&&station?.index===26;
  const jngWest=isLoop&&station?.index===11&&d>0;
  const width=ease(d,-382,-184)*(1-ease(d,74,273));
  let other=doubleTrack+((station?.pitch??4.25)-4.25)*width;
  if(jngRet&&d< -105){
    const {inbound,outbound}=jatiRoutes(-105-d);
    other=trainX+inbound-outbound;
  }
  function rails(side:'left'|'right',start:number,sign:number,through:boolean){
    if(jngRet&&d< -155)return [];
    if(jngWest&&side==='right')return z<=jatiFork?[jatiNorth,jatiRoutes(d).outer]:[];
    const gaps=station?.[side]??[],xs:number[]=[];
    let x=start;
    for(let j=0;j<Math.max(gaps.length,through?2:0);j++){
      // Keep all tracks parallel alongside the entire platform, even
      // for the outermost roads in Jakarta Kota's eleven-track fan.
      const step=isPriuk||west?j*.48:j;
      let scale:number;
      if(jngWest){
        // Merge outer sidings first. Removing an inner entry while the
        // outer rail still exists swaps indices and produces diagonal spikes.
        const begin=73+(gaps.length-1-j)*40;
        scale=1-ease(d,begin,begin+66);
      }else{
        scale=ease(d,-379+27*step,-269+24*step)*(1-ease(d,164-step*24,269-step*26));
      }
      const base=through&&j<2?4.25:0;
      const gap=base+((gaps[j]??0)-base)*scale;
      if(gap>.001)xs.push(x+=sign*gap);
    }
    return xs;
  }
  // The intercity pair is north of the KRL pair on the eastern trunk.
  const rightTracks=rails('right',trainX,-1,isLoop&&z>=loopStops[5].z&&z<=loopStops[11].z);
  const leftTracks=rails('left',other,1,isLoop&&z>=loopStops[26].z&&z<=loopStops[32].z);
  // Outside C13 these platform roads continue on separate graded
  // alignments. Keeping flat returns here would cut through the ramps.
  if(isLoop&&station?.index===13){
    if(d>80)rightTracks.length=0;
    if(d< -155)leftTracks.splice(3);
  }
  // Kampung Bandan IRL: 3 tracks approaching from Angke / Jakarta Gudang,
  // tapering cleanly down to 2 tracks immediately east toward Rajawali.
  if(isLoop){
    const kd=z-loopStops[19].z;
    if(kd>=-1260&&kd<=285){
      const approach3=ease(kd,-1250,-1110)*(1-ease(kd,74,225));
      const islandW=ease(kd,-355,-184)*(1-ease(kd,74,225));
      const gap=4.25*approach3+(islandPitch-4.25)*islandW;
      rightTracks.length=0;
      leftTracks.length=0;
      if(gap>.001)rightTracks.push(trainX-gap);
    }
  }
  // Bekasi, north to south: 1 / 2-3 through intercity / 4 /
  // 5-6 commuter / 7 / 8 storage. Track 4 splits from the inner
  // intercity rail, rather than displacing the through pair at a switch.
  const bekasi=station?.stop.code==='C21';
  const side=station?.index===5?-1:1;
  let siding:number|undefined;
  if(bekasi){
    const lanes=side<0?rightTracks:leftTracks;
    const through=side<0?d>=0:d<=0;
    const fade=ease(d,-379,-269)*(1-ease(d,164,269));
    const base=side<0?trainX:other;
    const inner=base+side*(4.25*(through?1:fade)+8.7*width);
    const outer=inner+side*4.25*(through?1:fade);
    lanes.length=0;
    if(through||fade>0){
      lanes.push(inner,outer);
      const fork=ease(d,-305,-185)*(1-ease(d,73,194));
      if(fork>0){
        siding=inner-side*8.7*fork;
        lanes.push(outer+side*8.7*fork);
      }
    }
  }
  const margin=(edge:string)=>2.8+(station?.edges.includes(edge)?5.32*width:0);
  const left=(rightTracks.at(-1)??trainX)-margin('r');
  const right=(leftTracks.at(-1)??other)+margin('l');
  return {other,left,right,siding,
    rightTracks:siding!==undefined&&side<0?[siding,...rightTracks]:rightTracks,
    leftTracks:siding!==undefined&&side>0?[siding,...leftTracks]:leftTracks,
    runningRight:rightTracks,runningLeft:leftTracks};
}
