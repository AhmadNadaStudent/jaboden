// Input from https://api.openstreetmap.org/api/0.6/relation/16877210/full.json
// © OpenStreetMap contributors. Geometry licensed under ODbL 1.0.
import {readFileSync, writeFileSync} from 'node:fs';
const raw=JSON.parse(readFileSync('work/B.json','utf8')).elements;
const relation=raw.find(el=>el.type==='relation' && el.id===16877210);
const lookup=new Map(raw.map(o=>[o.type+o.id,o]));
const members=relation.members.map(m=>lookup.get(m.type+m.ref));
const stops=members.filter(s=>s.type==='node').slice(0,20);
const nodes=[];
for(const w of members.filter(w=>w.type==='way')){
  const ids=w.nodes.slice();
  if(nodes.length && nodes.at(-1)===ids.at(-1))ids.reverse();
  if(nodes.length && nodes.at(-1)!==ids[0])throw Error('Disconnected way '+w.id);
  nodes.push(...ids.slice(nodes.length?1:0));
}
const points=nodes.slice(nodes.indexOf(stops[0].id),nodes.indexOf(stops.at(-1).id)+1).map(id=>lookup.get('node'+id));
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
if(chainage.some((d,i)=>i && d<chainage[i-1]))throw Error('Unexpected station order');
const g=points.reduce((best,p,i)=>Math.abs(p.lat+6.17667)<Math.abs(points[best].lat+6.17667)?i:best,0);
const data={relation:relation.id,version:relation.version,updated:relation.timestamp,chainage,gambir:geometry[g][0],geometry};
console.log(data.updated,geometry.length,chainage,'Gambir',data.gambir);
writeFileSync('src/alignment.json',JSON.stringify(data)+'\n');
