// Rebuild with node scripts/import-west.mjs after downloading each public
// https://api.openstreetmap.org/api/0.6/relation/{id}/full.json as
// work/west-osm-{id}.json. Geometry © OpenStreetMap contributors, ODbL 1.0.
// Service order checked against https://168railway.com/gapeka-2026/krl/
// rangkasbitung and tangerang. OSM relation membership alone omits Cikoya.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const lines=[
  ['rangkas',15094546,2922215,[
    'Tanah Abang','Palmerah','Kebayoran','Pondok Ranji','Jurang Mangu','Sudimara','Rawa Buntu',
    'Serpong','Cisauk','Cicayur','Jatake','Parung Panjang','Cilejit','Daru','Tenjo','Tigaraksa',
    'Cikoya','Maja','Citeras','Rangkasbitung'
  ]],
  ['tangerang',17193463,2922235,[
    'Duri','Grogol','Pesing','Taman Kota','Bojong Indah','Rawa Buaya','Kalideres',
    'Poris','Batuceper','Tanah Tinggi','Tangerang'
  ]]
];
const key=s=>s.replaceAll(' ','').toLowerCase();
const round=d=>+d.toFixed(3);
function readRoute(id,names){
  const elements=JSON.parse(readFileSync('work/west-osm-'+id+'.json','utf8')).elements;
  const byId=new Map(elements.map(e=>[e.type+e.id,e]));
  const route=byId.get('relation'+id);
  const ways=route.members.filter(m=>m.type==='way').map(m=>byId.get('way'+m.ref));
  const ids=[];
  for(const [i,way] of ways.entries()){
    const slice=way.nodes.slice();
    if(i===0?ways[1].nodes.includes(slice[0]):slice.at(-1)===ids.at(-1))slice.reverse();
    if(i)assert.equal(slice.shift(),ids.at(-1),'Track gap at way '+way.id);
    ids.push(...slice);
  }
  const nodes=ids.map(n=>byId.get('node'+n));
  const station=n=>n.tags?.railway==='stop'&&n.tags.name;
  if(key(station(nodes.find(station)))===key(names.at(-1)))nodes.reverse();
  // Duri has two stop positions along the same approach. The one used by
  // the reverse service is explicitly flagged as its last passenger stop.
  const listed=new Set(route.members.filter(m=>m.type==='node').map(m=>m.ref));
  const stops=names.map(name=>{
    const matches=nodes.filter(n=>station(n)&&key(n.tags.name)===key(name));
    const point=matches.length===1?matches[0]:matches.find(n=>listed.has(n.id));
    assert(point,'Missing stop '+name+' in relation '+id);
    return point;
  });
  return {nodes,stops,bridges:ways.filter(w=>w.tags?.bridge==='yes'),version:route.version};
}

// Integrate the WGS84 local east/south components in metres, consistent
// with the Cikarang and Tanjung Priuk rail frames.
function metreDelta(p,q){
  const rad=Math.PI/180,lat=(p.lat+q.lat)*rad/2,e2=.00669437999014;
  const k=Math.sqrt(1-e2*Math.sin(lat)**2),scale=6378137*rad/k;
  return [(q.lon-p.lon)*scale*Math.cos(lat),(p.lat-q.lat)*scale*(1-e2)/(k*k)];
}

for(const [line,id,reverseId,names] of lines){
  const {nodes,stops,bridges:spans,version}=readRoute(id,names);
  const reverse=readRoute(reverseId,names);
  if(line==='rangkas'){
    // The outbound relation starts at the south end of Tanah Abang.
    // Continue along ways 496016697, 1311960885 and 383138086 to cover
    // the entire platform before measuring its midpoint.
    assert.equal(nodes[0].id,3863495024);
    nodes.unshift(
      {id:3863495027,lat:-6.1839375,lon:106.8105483},
      {id:3863495025,lat:-6.185531,lon:106.8106944},
      {id:12143796826,lat:-6.1859363,lon:106.8107358}
    );
  }
  let distance=0,east=0,south=0;
  const points=nodes.map((n,i)=>{
    const [x,y]=metreDelta(nodes[i-1]??n,n);
    distance+=Math.hypot(x,y);east+=x;south+=y;
    return [distance,east,south];
  });
  function project(n){
    let nearest=Infinity,d;
    for(let i=1;i<nodes.length;i++){
      const [x,y]=metreDelta(nodes[i-1],n),[u,v]=metreDelta(nodes[i-1],nodes[i]);
      const t=Math.min(1,Math.max(0,(x*u+y*v)/(u*u+v*v)));
      const r=Math.hypot(x-t*u,y-t*v);
      if(r<nearest){nearest=r;d=points[i-1][0]+t*Math.hypot(u,v)}
    }
    assert(nearest<45,'Outlying platform or crossing at node '+n.id);
    return d;
  }
  const centres=stops.map((s,i)=>{
    // At Tangerang the two service stops are side-by-side at the buffers.
    // Use the midpoint of mapped platform way 787308982 instead.
    if(names[i]==='Tangerang')return project({lat:-6.17685,lon:106.632027});
    return (points[nodes.indexOf(s)][0]+project(reverse.stops[i]))*.5;
  });
  const first=centres[0],last=centres.at(-1);
  const chainage=centres.map(d=>round(d-first));
  function sample(d){
    const i=points.findIndex(p=>p[0]>=d);
    if(i===0)return points[0];
    const a=points[i-1],b=points[i],t=(d-a[0])/(b[0]-a[0]);
    return [d,a[1]+t*(b[1]-a[1]),a[2]+t*(b[2]-a[2])];
  }
  const origin=sample(first);
  const geometry=[origin,...points.filter(p=>p[0]>first&&p[0]<last),sample(last)]
    .map(p=>p.map((v,i)=>round(v-origin[i])));
  for(const list of [chainage,geometry.map(p=>p[0])]){
    assert(list.every((d,i)=>!i||d>list[i-1]),'Non-monotone '+line);
  }

  // Match carriageways on the two rail lines, preserving unconfirmed
  // sites as metadata only. Avoid double barriers on a divided street.
  const sites=[];
  for(const list of [nodes,reverse.nodes])for(const n of list){
    if(n.tags?.railway!=='level_crossing')continue;
    const d=round(project(n)-first);
    if(d<0||d>chainage.at(-1))continue;
    const b=n.tags['crossing:barrier'];
    sites.push({d,gate:['full','half','double_half'].includes(b),none:b==='no'});
  }
  const groups=[];
  for(const site of sites.sort((a,b)=>a.d-b.d)){
    if(!groups.length||site.d-groups.at(-1)[0].d>18)groups.push([]);
    groups.at(-1).push(site);
  }
  const crossings=[],unverifiedCrossings=[],ungatedCrossings=[];
  for(const group of groups){
    const active=group.some(s=>s.gate),absent=group.some(s=>s.none);
    const d=round((group[0].d+group.at(-1).d)*.5);
    if(active&&!absent)crossings.push(d);
    else if(absent&&!active)ungatedCrossings.push(d);
    else unverifiedCrossings.push(d);
  }
  const byNode=new Map(nodes.map((node,i)=>[node.id,round(points[i][0]-first)]));
  const bridges=spans.map(w=>[byNode.get(w.nodes[0]),byNode.get(w.nodes.at(-1))].sort((a,b)=>a-b))
    .filter(([a,b])=>b>0&&a<chainage.at(-1)).sort((a,b)=>a[0]-b[0]);
  const data={
    source:'© OpenStreetMap contributors, ODbL 1.0 · https://www.openstreetmap.org/relation/'+id+' · https://www.openstreetmap.org/relation/'+reverseId,
    relation:id,version,reverseId,reverseVersion:reverse.version,names,chainage,
    crossings,unverifiedCrossings,ungatedCrossings,bridges,geometry
  };
  for(const d of crossings){
    const nearest=chainage.findIndex(s=>Math.abs(d-s)<250);
    if(nearest>=0)console.log('Nearby barrier',names[nearest],round(d-chainage[nearest]));
  }
  console.log(line,geometry.length,'points',chainage,crossings);
  writeFileSync('src/'+line+'.json',JSON.stringify(data)+'\n');
}
