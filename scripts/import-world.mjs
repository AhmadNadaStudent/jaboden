// Offline import. Install the same preparation dependencies as import-atlas.mjs.
// OpenFreeMap / OpenMapTiles. Data © OpenStreetMap contributors, ODbL 1.0.
import {VectorTile} from '../work/map-tools/node_modules/@mapbox/vector-tile/index.js';
import Pbf from '../work/map-tools/node_modules/pbf/index.js';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';

const read=name=>JSON.parse(readFileSync('src/'+name+'.json'));
const main=read('alignment'),loop=read('cikarang');
function point(data,i,[u,v]=[0,0]){
  const d=data.chainage[i],j=data.geometry.findIndex(p=>p[0]>=d);
  const [a,x,y]=data.geometry[j-1],[b,X,Y]=data.geometry[j];
  return [u+x+(X-x)*(d-a)/(b-a),v+y+(Y-y)*(d-a)/(b-a)];
}
const anchor=point(loop,13),delta=point(main,7).map((x,i)=>x-anchor[i]);
const cells=new Map(),z=12,n=2**z;
const east=x=>Math.round((x*360/n-286.8161327)*110670);
const south=y=>Math.round((-6.1374743-Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI)*110588);
for(const [data,[u,v]] of [[main,[0,0]],[read('nambo'),[0,0]],[read('priuk'),[0,0]],
  [loop,delta],[read('rangkas'),point(loop,16,delta)],[read('tangerang'),point(loop,17,delta)]]){
  for(const [,a,b] of data.geometry)for(const dx of [-1600,1600])for(const dy of [-1600,1600]){
    const x=Math.floor((286.8161327+(a+u+dx)/110670)*n/360);
    const y=Math.floor((1-Math.asinh(Math.tan((-6.1374743-(b+v+dy)/110588)*Math.PI/180))/Math.PI)*n/2);
    cells.set(x+'-'+y,{x,y});
  }
}
const source=await fetch('https://tiles.openfreemap.org/planet');
if(!source.ok)throw Error(source.statusText);
const [url]=(await source.json()).tiles;
function bucket(layer,kind){
  if(layer==='landuse'){
    if(kind==='residential')return 'housing';
    if(['commercial','retail','industrial'].includes(kind))return 'business';
    if(kind==='railway')return 'yard';
  }
  if(layer==='landcover')return ['grass','wood','wetland'].includes(kind)?'green':null;
  if(layer==='park')return 'green';
  if(layer==='water')return 'water';
  if(layer==='waterway')return 'river';
  if(layer==='transportation'){
    if(['motorway','trunk'].includes(kind))return 'major';
    if(['primary','secondary','tertiary'].includes(kind))return 'road';
    if(kind==='minor')return 'local';
    if(kind==='rail')return 'rail';
  }
}
const output='dev/world-map/';
mkdirSync(output,{recursive:true});
const index={};
let bytes=0;
async function tile([key,{x,y}]){
  const link=url.replace('{z}',z).replace('{x}',x).replace('{y}',y);
  const r=await fetch(link);
  if(!r.ok)throw Error(r.status+' '+link);
  const {layers}=new VectorTile(new Pbf(new Uint8Array(await r.arrayBuffer())));
  const paths={};
  for(const name of ['landuse','landcover','park','water','waterway','transportation']){
    const l=layers[name];
    if(!l)continue;
    for(let i=0;i<l.length;i++){
      const f=l.feature(i),k=bucket(name,f.properties.class);
      if(!k||f.type<2)continue;
      for(const path of f.loadGeometry()){
        if(path.length<2)continue;
        const coords=path.map(p=>east(x+p.x/f.extent)+' '+south(y+p.y/f.extent));
        (paths[k]??=[]).push('M'+coords.join(' ')+(f.type===3?'Z':''));
      }
    }
  }
  const text=JSON.stringify(Object.fromEntries(Object.entries(paths).map(([k,v])=>[k,v.join('')])));
  bytes+=text.length;
  writeFileSync(output+key+'.json',text+'\n');
  index[key]=[east(x),south(y),east(x+1),south(y+1)];
}
const queue=[...cells];
console.log(url,queue.length,'tiles');
for(let i=0;i<queue.length;i+=3)await Promise.all(queue.slice(i,i+3).map(tile));
writeFileSync('src/world-tiles.json',JSON.stringify(index,Object.keys(index).sort())+'\n');
console.log(bytes,'bytes');
