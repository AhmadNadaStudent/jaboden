// Parse the GAPEKA 2026 tables into independent KRL workings for NPCs.
// Unlike departures in import-loop, a turnback does not require a full loop.
// Input is the same work/loop-pages.json from KP DJKA 116/2026.
import {readFileSync,writeFileSync} from 'node:fs';
const pages=JSON.parse(readFileSync('work/loop-pages.json','utf8'));
const {names,chainage}=JSON.parse(readFileSync('src/cikarang.json','utf8'));
const codes='CKR TLM CIT TB BKST BKS KRI CUK KLDB BUA KLD JNG MTR MRI SUD SUDB THB DU AK KPB RJW KMO PSE GST KMT POK JNG KLD BUA KLDB CUK KRI BKS BKST TB CIT TLM CKR'.split(' ');
const minutes=s=>{
  const [h,m,sec]=s.split(':').map(Number);
  return (h<3?h+24:h)*60+m+sec/60;
};
const table=pages.map(row=>row[1]).join('\n');
const trips=new Map();
for(const match of table.matchAll(/KA (\d+) \(Commuter Line Cikarang\)([\s\S]*?)(?=KA \d+ \(|$)/g)){
  const id=match[1];
  const calls=[];
  for(const line of match[2].split('\n')){
    const code=line.match(/\(([A-Z]+)\)\s+\d+/)?.[1];
    if(!code||!codes.includes(code))continue;
    const times=(line.match(/\d\d:\d\d:\d\d/g)??[]).map(minutes);
    calls.push({code,time:times.at(-1),wait:times.length===2?times[1]-times[0]:0});
  }
  if(calls.length<2)continue;
  for(const start of codes.keys())for(const dir of [1,-1]){
    const at=i=>start+i*dir;
    if(trips.has(id)||calls.some(({code},i)=>codes[at(i)]!==code))continue;
    const times=calls.map(t=>t.time),dwell={};
    if(times[0]===undefined||times.at(-1)===undefined)continue;
    let last=0;
    for(const [i,t] of calls.entries()){
      if(t.time===undefined)continue;
      if(t.wait)dwell[i]=t.wait;
      // Retain every published time. Interpolate only missing "Berh Sb" rows.
      const metres=j=>Math.abs(chainage[at(j)]-chainage[at(last)])+500*(j-last);
      for(let j=last+1;j<i;j++)times[j]=Math.round(60*(times[last]+metres(j)/metres(i)*(t.time-t.wait-times[last])))/60;
      last=i;
    }
    if(times.some((v,i)=>!Number.isFinite(v)||i&&v<=times[i-1]+(dwell[i]||0)))continue;
    trips.set(id,{id,start,end:names[at(calls.length-1)],dir,times,dwell});
  }
}
if(trips.size<300)throw Error('Incomplete Cikarang source');
console.log('KRL workings',trips.size);
writeFileSync('src/traffic-cikarang.json',JSON.stringify([...trips.values()])+'\n');
