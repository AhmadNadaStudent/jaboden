// node scripts/import-atlas.mjs
// Preparation only: npm install --prefix work/map-tools @mapbox/vector-tile@2.0.4 pbf@4.0.1
// OpenFreeMap / OpenMapTiles. Data © OpenStreetMap contributors, ODbL 1.0.
import {VectorTile} from '../work/map-tools/node_modules/@mapbox/vector-tile/index.js';
import Pbf from '../work/map-tools/node_modules/pbf/index.js';
import {writeFileSync} from 'node:fs';

const source=await fetch('https://tiles.openfreemap.org/planet');
if(!source.ok)throw Error(source.statusText);
const [url]=(await source.json()).tiles;
const map={water:[],river:[],road:[],major:[],green:[]};
for(const x of [814,815,816,817])for(const y of [529,530]){
  const response=await fetch(url.replace('{z}',10).replace('{x}',x).replace('{y}',y));
  if(!response.ok)throw Error(response.statusText);
  const {layers}=new VectorTile(new Pbf(new Uint8Array(await response.arrayBuffer())));
  for(const name of ['water','waterway','transportation','landcover','park']){
    const layer=layers[name];
    if(!layer)continue;
    for(let i=0;i<layer.length;i++){
      const feature=layer.feature(i),kind=feature.properties.class;
      const bucket=name==='water'?map.water:name==='waterway'?map.river:
        name==='park'||name==='landcover'&&kind==='wood'?map.green:
        name!=='transportation'?null:['motorway','trunk'].includes(kind)?map.major:
        ['primary','secondary'].includes(kind)?map.road:null;
      if(!bucket)continue;
      for(const path of feature.loadGeometry()){
        const points=[];
        let visible=false;
        for(const p of path){
          const lon=(x+p.x/feature.extent)*360/1024-180;
          const lat=Math.atan(Math.sinh(Math.PI*(1-(y+p.y/feature.extent)/512)))*180/Math.PI;
          // Local east/south in metres, with Jakarta Kota as origin.
          const u=Math.round((lon-106.8161327)*110670),v=Math.round((-6.1374743-lat)*110588);
          if(u>=-73000&&u<=50500&&v>=-16000&&v<=59000)visible=true;
          points.push(u,v);
        }
        if(visible&&points.length>=4)bucket.push(points);
      }
    }
  }
}
console.log(url,Object.entries(map).map(([k,v])=>[k,v.length]));
if(!map.water.length||!map.major.length)throw Error('Incomplete basemap');
writeFileSync('public/jabodetabek-map.json',JSON.stringify(map)+'\n');
