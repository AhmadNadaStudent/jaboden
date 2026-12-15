// Inputs in work/: relation/{id}/full.json from api.openstreetmap.org/api/0.6
// and [pageNumber, page.get_text(sort=True)] pairs from GAPEKA Jawa 2026 (PyMuPDF).
// Geometry © OpenStreetMap contributors, ODbL 1.0.
import {readFileSync, writeFileSync} from 'node:fs';
const read=name=>JSON.parse(readFileSync('work/'+name+'.json','utf8'));
const id=17193008;
const raw=JSON.parse(readFileSync('work/priuk-route.json','utf8')).elements;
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


const chainage=stops.map(s=>geometry[points.indexOf(s)][0]);
// Relation predates the JIS stop. Project the station onto the line.
const jis=[-6.12301694,106.86039611];
let error=Infinity,at=0;
for(let i=1;i<points.length;i++){
  const p=points[i-1],q=points[i];
  const dx=q.lon-p.lon,dy=q.lat-p.lat;
  const t=Math.max(0,Math.min(1,((jis[1]-p.lon)*dx+(jis[0]-p.lat)*dy)/(dx*dx+dy*dy)));
  const delta=Math.hypot(p.lon+t*dx-jis[1],p.lat+t*dy-jis[0]);
  if(delta<error){error=delta;at=fix(geometry[i-1][0]+t*(geometry[i][0]-geometry[i-1][0]))}
}
if(error>.001||at<=chainage[2]||at>=chainage[3])throw Error('JIS projection');
chainage.splice(3,0,at);
const crossings=points.flatMap((p,i)=>p.tags?.railway==='level_crossing'&&p.tags?.['crossing:barrier']==='full'?[geometry[i][0]]:[]);
const names=['Jakarta Kota','Kampung Bandan','Ancol','Jakarta International Stadium','Tanjung Priuk'];
const data={source:'© OpenStreetMap contributors, ODbL 1.0 · https://www.openstreetmap.org/relation/'+id,names,chainage,crossings,geometry};
console.log(names,chainage,crossings);
const minutes=hhmm=>Number(hhmm.slice(0,2))*60+Number(hhmm.slice(3,5));
const trips=[];
for(const [,page] of read('priuk-pages').filter(([page])=>page>=1311)){
  for(const m of page.matchAll(/KA (22\d\d) \(Commuter Line Tanjungpriuk\) Lintas Pelayanan (JAKK|TPK)([\s\S]*?)(?=KA \d+|$)/g)){
    const times=m[3].match(/\d\d:\d\d:\d\d/g)?.map(minutes);
    if(!times||times.length!==2)throw Error(m[1]);
    const east=m[2]==='JAKK',start=times[0];
    // Local offsets from the published pattern. JIS is passed eastbound.
    trips.push({id:m[1],start:east?0:4,end:east?names[4]:names[0],dir:east?1:-1,
      times:[start,...(east?[3,8,12]:[5,9,14]).map(n=>n+start),times[1]],dwell:{}});
  }
}
if(new Set(trips.map(t=>t.id)).size!==64)throw Error('Incomplete services');
console.log(trips.length,trips[0],trips[1]);
for(const path of ['public/lin-priuk.json','src/priuk.json'])writeFileSync(path,JSON.stringify(data)+'\n');
writeFileSync('src/timetable-priuk.json',JSON.stringify(trips)+'\n');
