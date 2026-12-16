// Reproducible audit of OSM full-relation snapshots in work/. Distances in
// metres on the train's actual ordered ways, not straight-line distances.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const read=file=>JSON.parse(readFileSync(file+'.json','utf8'));
const routes={bogor:'B',nambo:'osm-16877211',priuk:'priuk-route',cikarang:'loop-15094545'};
const results={};
function check(line,nodes,points,first=0,other=[]){
  const data=read('src/'+(line==='bogor'?'alignment':line));
  const length=data.geometry.at(-1)[0];
  const switches=[],gates=[];
  function add(node,d){
    if(d<0||d>length)return;
    const t=node.tags;
    if(t?.railway==='switch')switches.push(round(d));
    if(t?.railway==='level_crossing'&&(/^(half|double_half|yes|full)$/.test(t['crossing:barrier'])||/^JPL (81|85)$/.test(t.ref)))gates.push(round(d));
    if(node.id===4842998634)console.log('Karet',d,'offset',d-data.chainage[14]);
  }
  nodes.forEach((n,i)=>add(n,points[i][0]-first));
  for(const [n,d] of other)add(n,d);
  const barriers=data.crossings??[10536.173,34637,35755,36181,37740,...(line==='nambo'?[41423]:[40266,50887])];
  const unmatched=gates.filter(d=>!barriers.some(b=>Math.abs(b-d)<25));
  const missing=barriers.filter(d=>!gates.some(b=>Math.abs(b-d)<25));
  console.log(line,'switches',switches.length,'barriers',barriers.length,'extra',unmatched,'missing',missing);
  assert.equal(unmatched.length+missing.length,0,'Check changed barrier tags for '+line);
  results[line]=switches;
}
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

  check(line,nodes,points,first,reverse.nodes.filter(n=>n.tags?.railway==='level_crossing').map(n=>[n,project(n)-first]));
}
for(const [line,file] of Object.entries(routes)){
  const raw=read('work/'+file).elements,rel=raw.find(n=>n.type==='relation'),map=new Map(raw.map(n=>[n.type+n.id,n]));
  const ways=rel.members.filter(n=>n.type==='way').map(n=>map.get('way'+n.ref));
  const stops=rel.members.filter(n=>n.type==='node');
  const ids=[];
  for(const [i,w] of ways.entries()){
    const a=w.nodes.slice();
    if(i?ids.at(-1)===a.at(-1):ways[1].nodes.includes(a[0]))a.reverse();
    if(i)assert.equal(ids.at(-1),a.shift());
    ids.push(...a);
  }
  const nodes=ids.slice(ids.indexOf(stops[0].ref),ids.lastIndexOf(stops.at(-1).ref)+1).map(id=>map.get('node'+id));
  let d=0;
  const points=nodes.map((n,i)=>[d+=Math.hypot(...metreDelta(nodes[i-1]??n,n))]);
  assert(Math.abs(d-read('src/'+(line==='bogor'?'alignment':line)).geometry.at(-1)[0])<1,line+' length '+d);
  check(line,nodes,points);
}
if(process.argv.includes('--write'))writeFileSync('src/switches.json',JSON.stringify(results)+'\n');
