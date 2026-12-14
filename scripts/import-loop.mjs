// Inputs in work/: relation/{id}/full.json from api.openstreetmap.org/api/0.6
// and [pageNumber, page.get_text(sort=True)] pairs from GAPEKA Jawa 2026 (PyMuPDF).
// Geometry © OpenStreetMap contributors, ODbL 1.0.
import {readFileSync, writeFileSync} from 'node:fs';
const read=name=>JSON.parse(readFileSync('work/'+name+'.json','utf8'));
const id=15094545;
const raw=JSON.parse(readFileSync('work/loop-'+id+'.json','utf8')).elements;
const relation=raw.find(el=>el.type==='relation' && el.id===id);
const lookup=new Map(raw.map(o=>[o.type+o.id,o]));
const members=relation.members.map(m=>lookup.get(m.type+m.ref));
const stops=members.filter(s=>s.type==='node');
const nodes=[];
for(const w of members.filter(w=>w.type==='way')){
  const ids=w.nodes.slice();
  if(nodes.length && nodes.at(-1)===ids.at(-1))ids.reverse();
  if(nodes.length && nodes.at(-1)!==ids[0])throw Error('Disconnected way '+w.id);
  nodes.push(...ids.slice(nodes.length?1:0));
}
const points=nodes.slice(nodes.indexOf(stops[0].id),nodes.lastIndexOf(stops.at(-1).id)+1).map(id=>lookup.get('node'+id));
const rad=Math.PI/180, a=6378137, e2=0.00669437999014;
let east=0,south=0,d=0;
const fix=n=>+n.toFixed(3);
const geometry=points.map((p,i)=>{
  const last=points[i-1]??p;
  const lat=(p.lat+last.lat)/2*rad;
  const k=Math.sqrt(1-e2*Math.sin(lat)**2);
  const x=(p.lon-last.lon)*rad*a*Math.cos(lat)/k;
  const z=(last.lat-p.lat)*rad*a*(1-e2)/k**3;
  east+=x;south+=z;d+=Math.hypot(x,z);
  return [fix(d),fix(east),fix(south)];
});

const pse=read('loop-2922163').elements.find(p=>p.type==='node'&&p.tags?.name==='Pasar Senen');
stops.splice(22,0,pse);
const nearest=p=>(p.lat-pse.lat)**2+(p.lon-pse.lon)**2;
const senen=points.reduce((a,b)=>nearest(a)<nearest(b)?a:b);
const chainage=stops.map(s=>geometry[points.indexOf(s===pse?senen:s)][0]);
if(chainage.some((v,i)=>i&&v<=chainage[i-1]))throw Error('Invalid station order');
const names=stops.map(s=>s.tags.name);
// Merge separate mapped carriageways. Include numbered Bekasi crossings,
// even when the barrier tag on one of the rails is missing.
const gates=[];
for(const [i,{tags}] of points.entries()){
  if(tags?.railway!=='level_crossing'||!(/^(half|double_half|yes|full)$/.test(tags['crossing:barrier'])||/^JPL (81|85)$/.test(tags.ref)))continue;
  const at=geometry[i][0];
  if(!gates.length||at-gates.at(-1)[0]>42)gates.push([]);
  gates.at(-1).push(at);
}
const crossings=gates.map(g=>Math.round((g[0]+g.at(-1))/2));
const json=JSON.stringify({relation:id,version:relation.version,updated:relation.timestamp,names,chainage,crossings,geometry})+'\n';
for(const path of ['src/cikarang','public/lin-cikarang'])writeFileSync(path+'.json',json);

const codes='CKR TLM CIT TB BKST BKS KRI CUK KLDB BUA KLD JNG MTR MRI SUD SUDB THB DU AK KPB RJW KMO PSE GST KMT POK JNG KLD BUA KLDB CUK KRI BKS BKST TB CIT TLM CKR'.split(' ');
const table=read('loop-pages').map(row=>row[1]).join('\n');
const minutes=s=>{
  const [h,m,sec]=s.split(':').map(Number);
  return (h<3?h+24:h)*60+m+sec/60;
};
const halves=new Map();
for(const match of table.matchAll(/KA (\d+) \(Commuter Line Cikarang\)([\s\S]*?)(?=KA \d+ \(Commuter Line Cikarang\)|$)/g)){
  const no=Number(match[1]);
  if(no<5505||no>=6089)continue;
  const entries=[];
  for(const row of match[2].split('\n')){
    const code=row.match(/\(([A-Z]+)\)\s+\d+/)?.[1];
    if(!code||!codes.includes(code))continue;
    const t=(row.match(/\d\d:\d\d:\d\d/g)??[]).map(minutes);
    entries.push({code,time:t.at(-1),wait:t.length===2?t[1]-t[0]:0});
  }
  if(entries.length>1)halves.set(no,entries);
}
const trips=[];
for(const [no,rows] of halves){
  if(!(no%2)||rows.at(-1).code!=='KPB')continue;
  const tail=halves.get(no+1);
  if(!tail||tail[0].code!=='KPB')continue;
  const dir=no>=6000?-1:1;
  const start=dir>0?codes.indexOf(rows[0].code):codes.lastIndexOf(rows[0].code);
  const calls=[...rows.slice(0,-1),...tail];
  calls[rows.length-1]={...tail[0],wait:tail[0].time-rows.at(-1).time};
  if(calls.some(({code},i)=>codes[start+i*dir]!==code))continue;
  const times=calls.map(r=>r.time),dwell={};
  const at=i=>chainage[start+dir*i];
  let last=0;
  for(const [i,row] of calls.entries()){
    if(row.time===undefined)continue;
    if(row.wait)dwell[i]=row.wait;
    // Berh Sb rows give a stop but no public minute. Distribute the running
    // time using measured segment lengths plus a dwell allowance.
    for(let k=last+1;k<i;k++){
      const u=(Math.abs(at(k)-at(last))+500*(k-last))/(Math.abs(at(i)-at(last))+500*(i-last));
      times[k]=Math.round(times[last]+u*(row.time-row.wait-times[last]));
    }
    last=i;
  }
  if(times.some((t,i)=>!Number.isFinite(t)||i>0&&t<=times[i-1])||Object.values(dwell).some(t=>t<0))continue;
  trips.push({id:no+'/'+(no+1),start,end:names[start+dir*(calls.length-1)],dir,times,dwell});
}
for(const dir of [1,-1]){
  const runs=trips.filter(t=>t.dir===dir);
  const full=runs.filter(t=>t.times.length===codes.length);
  console.log(dir,runs.length,full.map(t=>t.id));
  if(!full.length)throw Error('Missing full loop');
}
writeFileSync('src/timetable-cikarang.json',JSON.stringify(trips)+'\n');
