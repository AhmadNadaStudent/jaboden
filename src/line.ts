import bogor from './alignment.json';
import nambo from './nambo.json';
import priuk from './priuk.json';
import cikarang from './cikarang.json';
import rangkas from './rangkas.json';
import tangerang from './tangerang.json';

export const westData={rangkas,tangerang};
export type WestLine=keyof typeof westData;
export const isWest=(branch:LineChoice):branch is WestLine=>branch==='rangkas'||branch==='tangerang';
export let west:WestLine|null=null;
// All corridors except the original Bogor/Nambo pair use the general station renderer.
export let isRegional=false;
export type LineChoice=WestLine|boolean|'cikarang'|'priuk';
export let isPriuk=false;
export let isLoop=false;
export const currentLine=():LineChoice=>west??(isPriuk?'priuk':isLoop?'cikarang':isNambo);
export const lineName=(line:LineChoice=currentLine())=>line==='rangkas'?'Lin Rangkasbitung':line==='tangerang'?'Lin Tangerang':line==='priuk'?'Lin Tanjung Priuk':line==='cikarang'?'Lin Cikarang':'Lin Bogor';
export const westColor=()=>west==='rangkas'?'#008054':'#a45c27';
export let isNambo=new URLSearchParams(location.search).get('line')==='nambo';
export const alignmentFor=(branch:boolean)=>branch?nambo:bogor;
const data=bogor;

// Positive chainage runs towards Depok. Manggarai anchors the local scene.
export const noseZ = 7;
export const trainX = 5.55;
export const carLength=19.55;
export const carPitch=carLength+.34;
export const carCount=8;
export const trainLength=carLength+(carCount-1)*carPitch;
export const manggarai = 7;
export const span = 108;
export const southJoin = 116;
export const northJoin = -244;
const at=(i:number)=>data.chainage[i]-data.chainage[manggarai]+noseZ;

const common:Stop[] = [
  {code:'B01', name:'Jakarta Kota', z:at(0), color:0x446e66},
  {code:'B02', name:'Jayakarta', z:at(1), color:0xc48038},
  {code:'B03', name:'Mangga Besar', z:at(2), color:0x477388},
  {code:'B04', name:'Sawah Besar', z:at(3), color:0x438476},
  {code:'B05', name:'Juanda', z:at(4), color:0x93614d},
  {code:'B07', name:'Gondangdia', z:at(5), color:0x43827a},
  {code:'B08', name:'Cikini', z:at(6), color:0x496778},
  {code:'B09', name:'Manggarai', z:at(7), color:0xad2637},
  {code:'B10', name:'Tebet', z:at(8), color:0x4b6570},
  {code:'B11', name:'Cawang', z:at(9), color:0x356a89},
  {code:'B12', name:'Duren Kalibata', z:at(10), color:0xc46c37},
  {code:'B13', name:'Pasar Minggu Baru', z:at(11), color:0x457269},
  {code:'B14', name:'Pasar Minggu', z:at(12), color:0x4b769a},
  {code:'B15', name:'Tanjung Barat', z:at(13), color:0xae7044},
  {code:'B16', name:'Lenteng Agung', z:at(14), color:0x547966},
  {code:'B17', name:'Universitas Pancasila', z:at(15), color:0x775649},
  {code:'B18', name:'Universitas Indonesia', z:at(16), color:0xd7a536},
  {code:'B19', name:'Pondok Cina', z:at(17), color:0x48766d},
  {code:'B20', name:'Depok Baru', z:at(18), color:0x456987},
  {code:'B21', name:'Depok', z:at(19), color:0xb34b37},
  {code:'B22', name:'Citayam', z:at(20), color:0x538e93},
];

// One continuous chainage around the racket. The common eastern section
// occurs twice, once on each running line. The two visits have distinct IDs.
const loopCodes=[26,25,24,23,22,21,20,19,18,17,16,15,14,13,12,11,10,9,8,7,6,5,4,3,2,1,15,16,17,18,19,20,21,22,23,24,25,26];
export const loopStart=2000;
export const dukuhOrigin=loopStart+cikarang.chainage[14];
// Midpoints of the two irrigation bridge spans in the OSM alignment.
// The two directions use separate track geometries and stop positions.
export function cikarangReach(z:number){
  const dir=z<loopStart+cikarang.chainage.at(-1)!/2?1:-1;
  const weir=loopStart+(dir===1?1993.345:90190.846);
  const u=1993.345+dir*(z-weir);
  const river=loopStart+(dir===1?416.697:91765.743);
  return {dir,weir,u,river};
}
// Projection of the Cipinang depot onto the outbound and returning tracks.
export const depotSites=[{z:loopStart+30464,side:-1},{z:loopStart+61718,side:1}];
// OSM stop_position nodes mark opposite ends of each trunk platform.
// Average the two chainages measured from Cikarang. The stop object is
// 52.5 m ahead of the midpoint between the two in-game cab markers.
function loopStationAt(i:number){
  const km=cikarang.chainage,last=km.length-1;
  if(i<=11||i>=26)return (km[i]+km[last]-km[last-i])/2+52.5;
  // Align the centre of the two stop boards with each platform midpoint.
  // The OSM BNI stop_position is near the west end of the airport platforms.
  if(i===14)return km[14]+75.5;
  if(i===15)return km[14]+577.5;
  // Kemayoran and Gang Sentiong have a crossing beyond the platform.
  return km[i]-([21,23].includes(i)?72:0);
}
export const loopStops:Stop[]=cikarang.names.map((name,i)=>({
  name, code:'C'+String(loopCodes[i]).padStart(2,'0'),
  z:loopStart+loopStationAt(i),
  color:[0x237299,0x346483,0x466d72,0x315d8a,0xaa4737][loopCodes[i]%5],
}));
export const priukStops:Stop[]=priuk.names.map((name,i)=>({
  name,code:'TP0'+(i+1),z:loopStart+priuk.chainage[i],color:[0x405773,0x365567,0x588c70,0x4e6774,0x487261][i],
}));
function westernStops(line:WestLine):Stop[]{
  const {names,chainage}=westData[line];
  const prefix=line==='rangkas'?'R':'T';
  return names.map((name,i)=>({
    name,code:prefix+String(i+1).padStart(2,'0'),
    z:loopStart+chainage[i]+52.5,
    color:(line==='rangkas'?[0x368573,0x397473,0x627d52,0x49866f]:[0xac6944,0xad7743,0x925837,0x885d41])[i%4],
  }));
}
export const westStops={rangkas:westernStops('rangkas'),tangerang:westernStops('tangerang')};
export const westBridge=(z:number)=>west?westData[west].bridges.find(([a,b])=>z>=loopStart+a&&z<loopStart+b):undefined;
// Approximate transitions. Keep the suburban cores and approaches built up.
export function openCountry(z:number){
  if(west!=='rangkas')return false;
  const d=z-loopStart;
  return (d>26720&&d<33100||d>35500&&d<70800)&&
    !stops.some(s=>Math.abs(z-s.z+52.5)<(['R12','R16','R18'].includes(s.code)?780:335));
}
export const passes=(stop:Stop,dir:number)=>dir>0&&(stop.code==='C04'||stop.code==='TP04');
export function itinerary(branch:LineChoice):Stop[]{
  if(isWest(branch))return westStops[branch];
  if(branch==='priuk')return priukStops;
  if(branch==='cikarang')return loopStops;
  const km=(i:number)=>(branch?nambo:bogor).chainage[i]-data.chainage[manggarai]+noseZ;
  return common.concat(branch?[
    {code:'B23',name:'Pondok Rajeg',z:km(21),color:0x496d72},
    {code:'B24',name:'Cibinong',z:km(22),color:0xa26645},
    {code:'B26',name:'Nambo',z:km(23),color:0x506977},
  ]:[
    {code:'B23',name:'Bojong Gede',z:km(21),color:0x405879},
    {code:'B24',name:'Cilebut',z:km(22),color:0x4b7b62},
    {code:'B25',name:'Bogor',z:km(23),color:0x637668},
  ]);
}
const mainLine=itinerary(false),spurLine=itinerary(true);
export let stops=isNambo?spurLine:mainLine;
const subscribers=new Set<()=>void>();
const dimensions=new Set<()=>void>();
export function onLineChange(refresh:()=>void){subscribers.add(refresh)}
export function onLayoutChange(refresh:()=>void){dimensions.add(refresh)}
function bindAlignment(branch:LineChoice){
  if(branch===currentLine())return;
  west=isWest(branch)?branch:null;
  isRegional=typeof branch==='string';
  isPriuk=branch==='priuk';
  isLoop=branch==='cikarang';
  isNambo=branch===true;
  stops=west?westStops[west]:isPriuk?priukStops:isLoop?loopStops:isNambo?spurLine:mainLine;
  terminus=stops.length-1;
  dimensions.forEach(refresh=>refresh());
}
export function selectLine(branch:LineChoice){
  if(branch===currentLine())return;
  bindAlignment(branch);
  subscribers.forEach(refresh=>refresh());
}

// Legacy model builders read live station/layout exports. Bind them only
// while baking a synchronous chunk, never notify the UI or rebuild signals.
export function withAlignment<T>(id:LineChoice,build:()=>T):T{
  const previous=currentLine();
  if(previous===id)return build();
  bindAlignment(id);
  try{return build()}finally{bindAlignment(previous)}
}

export const gambir = {code:'B06',name:'Gambir',z:data.gambir-data.chainage[manggarai]+noseZ,color:0x397956};
export type Stop = {code:string;name:string;z:number;color:number};
export let terminus = stops.length-1;
export const stopDistance = stops[manggarai+1].z - noseZ;

// Deck limits relative to stop.z. Keep the walking bounds and the stop
// board tied to the same geometry, especially at the Citayam crossing.
const standardDeck={lo:-166,hi:62};
const customDecks:Record<string,typeof standardDeck>={
  B01:{lo:-179,hi:47},B22:{lo:-166,hi:51},C14:{lo:-187,hi:63},
};
export const platformBounds=(stop:Stop)=>customDecks[stop.code]??standardDeck;

// Stop markers refer to the driving end. Both directions must keep all
// eight cars alongside the same platform, including Kota's buffer stops.
export function marker(stop:Stop,dir:number){
  if(dir<0)return stop.z-155;
  if(stop===gambir)return stop.z;
  // Leave room for the 8 m stopping tolerance and the platform camera.
  const margin=stop.code==='B01'?11:12;
  return stop.z+Math.min(50,platformBounds(stop).hi-margin);
}
