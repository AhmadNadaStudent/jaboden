// Offline import of the published time, direction, and number at each stop.
import {readFileSync,writeFileSync} from 'node:fs';
const common=Array.from(readFileSync('src/line.ts','utf8').matchAll(/name:'([^']+)'/g),m=>m[1]).slice(0,20);
for(const branch of ['bogor','nambo']){
const nambo=branch==='nambo';
const stations=[...common,'Citayam',...(nambo?['Pondokrajeg','Cibinong','Nambo']:['Bojonggede','Cilebut','Bogor'])];
const trips=new Map();
for(const [i,name] of stations.entries()){
  const slug=name.toLowerCase().replaceAll(' ','-');
  const path=i===0?'jakk26':i===19?'dp26':'schedule-'+slug;
  const html=readFileSync('work/'+path+'.html','utf8');
  const rows=html.matchAll(/data-t="(\d+)"\s+data-q="(\w+) bogor [^"]+"[^>]*>\s*<span class="t">([^<]+)<\/span>\s*<span class="n"><b>([^<]+)<\/b>/g);
  let count=0;
  for(const [,t,id,time,route] of rows){
    const [origin,end]=route.split(' → ');
    if(!end)throw Error(route);
    if(!trips.has(id))trips.set(id,{id:id.toUpperCase(),origin,end,minutes:stations.map(()=>null)});
    const row=trips.get(id);
    if(row.end!==end||row.origin!==origin)throw Error(id+' different routes');
    row.minutes[i]=Number(t);
    count++;
  }
  console.log(name,count);
}
// Extract the text of the GAPEKA Jawa 2026 attachment with PyMuPDF
// (PDF pages 876–1155, get_text(sort=True)). "Berh Sb" rows do not
// state the minute. Use 168Railway's published times in those gaps.
const codes='JAKK JAY MGB SW JUA GDD CKI MRI TEB CW DRN PSMB PSM TNT LNA UP UI POC DPB DP CTA'.split(' ').concat(nambo?['PDRG','CBN','NMO']:['BJD','CLT','BOO']);
const raw=readFileSync('work/gapeka-petaks.txt','utf8').split(/^KA /m);
const tables=new Map(raw.filter(v=>/^\d+\w? \(Commuter Line Bogor\)/.test(v)&&v.includes('Kecepatan')).map(v=>[v.split(' ')[0],v]));
const result=[];
function minutesOf(text){
  const [h,m,s]=text.split(':').map(Number);
  return (h<3?h+24:h)*60+m+s/60;
}
for(const {id,origin,end,minutes} of trips.values()){
  const indices=minutes.flatMap((v,i)=>v==null?[]:[i]);
  if(indices.length<2)continue;
  const north=['Jakarta Kota','Manggarai','Depok','Citayam'].includes(end)&&!['Jakarta Kota','Manggarai'].includes(origin)&&!(origin==='Depok'&&end==='Citayam');
  if(north)indices.reverse();
  const start=indices[0];
  const times=indices.map(i=>minutes[i]);
  for(let i=1;i<times.length;i++){
    if(times[i]<times[i-1]-720)times[i]+=1440;
    if(times[i]<=times[i-1]||times[i]-times[i-1]>15||Math.abs(indices[i]-indices[i-1])!==1)throw Error([id,origin,end,indices,times].join('/'));
  }
  const table=tables.get(id);
  if(!table)throw Error('Unmatched '+id);
  const dwell={};
  let pass;
  for(const [,code,speed,arrival,departure] of table.matchAll(/\((\w+)\) +(\d+) +(Ls|-|\d+:\d+:\d+) +(-|\d+:\d+:\d+)/g)){
    if(code==='GMR'){pass=minutesOf(departure);continue}
    const j=indices.indexOf(codes.indexOf(code));
    if(j===-1)continue;
    if(![0,70,80].includes(+speed))throw Error('Check taspat '+id+' '+code);
    times[j]=minutesOf(departure==='-'?arrival:departure);
    if(arrival!=='-'&&departure!=='-')dwell[j]=times[j]-minutesOf(arrival);
  }
  // KA 1228 has two 1-minute estimates shorter than the minimum run
  // at 80 km/h. Reallocate spare time from the adjacent long intervals,
  // retaining every explicitly timed stop and the Gambir passing time.
  if(id==='1228'){times[5]+=1;times[6]+=2;times[10]+=1;times[11]+=1}
  if(times.some((t,j)=>j>0&&t<=times[j-1]))throw Error('Time order '+id+' '+times);
  result.push({id,end,start,dir:north?-1:1,times,dwell,pass});
}
console.log(result.length,Array.from(new Set(result.map(t=>t.start+' '+t.dir+' '+t.end))));
console.log('Gambir pass times',result.filter(t=>t.pass).length);
if(result.length>300)writeFileSync(nambo?'src/timetable-nambo.json':'src/timetable.json','[\n'+result.map(t=>JSON.stringify(t)).join(',\n')+'\n]\n');
}
