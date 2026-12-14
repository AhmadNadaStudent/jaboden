import {onLineChange,isNambo, stops, gambir, trainX, type Stop} from './line';

export const doubleTrack = trainX+4.25;
export const islandPitch = 8.7;
export const yards=[stops[0],gambir,stops[12],stops[18],stops[19],stops[20],stops[23]];
onLineChange(()=>{yards[yards.length-1]=stops[23]});
// Cross-sections are ordered from the driver's right towards the left.
// The outbound rail stays on the map alignment. Other tracks fan out.
export function layout(stop:Stop){
  const x=trainX, p=islandPitch, pair=4.25;
  if(stop.name==='Bogor'){
    const rails=Array.from({length:8},(_,i)=>x+Math.floor(i/2)*(p+pair)+(i%2)*pair);
    return {rails,numbers:[8,7,6,5,4,3,2,1],sides:true};
  }
  if(stop.name==='Pondok Rajeg')return {rails:[x],numbers:[1],sides:true};
  if(stop.name==='Nambo'||stop.name==='Citayam')return {rails:[x,x+pair,x+pair+p],numbers:[3,2,1],sides:true};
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
  if(sides)p.push({x:rails[0]-4.35,side:1,island:false,label:String(numbers[0])});
  for(let i=1;i<rails.length;i++)if(rails[i]-rails[i-1]>7){
    p.push({x:(rails[i-1]+rails[i])/2,side:-1,island:true,label:numbers[i]+'   |   '+numbers[i-1]});
  }
  if(stop.code===stops[12].code)p.push({x:rails[0]-4.35,side:1,island:false,label:'4'});
  if(sides&&rails.length>1)p.push({x:rails[rails.length-1]+4.35,side:-1,island:false,label:String(numbers.at(-1))});
  return p;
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
export const inFork=(z:number)=>z>=branchStart-15&&z<branchStart+347;
function pairs(){return isNambo?[
  [-Infinity,branchStart],
  [stops[22].z-315,stops[22].z+207],
  [stops[23].z-315,Infinity],
]:[[-Infinity,Infinity]]}
export let pairedRanges=pairs();
onLineChange(()=>{pairedRanges=pairs()});
export function parallelX(z:number){
  if(isNambo&&z>stops[20].z+110){
    const separation=Math.max(0,1-crossingOffset(z)/4.25)
      +ease(z-stops[22].z,-315,-170)*(1-ease(z-stops[22].z,75,207))
      +ease(z-stops[23].z,-315,-170);
    return trainX+4.25*separation;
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

// Approximate crossing positions, shared by the rendered switch blades and
// the wheel events. Distances below are in metres from each stopping mark.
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
