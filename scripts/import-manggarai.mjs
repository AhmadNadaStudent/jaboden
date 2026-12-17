// Optional reconstruction of the Manggarai workshop and surrounding blocks.
// OpenFreeMap / OpenMapTiles © OpenStreetMap contributors, ODbL 1.0.
// Same preparation dependencies and east/south origin as import-world.mjs.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {VectorTile} from '../work/map-tools/node_modules/@mapbox/vector-tile/index.js';
import Pbf from '../work/map-tools/node_modules/pbf/index.js';
const snapshot='20261214_190122_pt';
const east=x=>Math.round((x*360/16384-286.8161327)*110670);
const south=y=>Math.round((-6.1374743-Math.atan(Math.sinh(Math.PI*(1-2*y/16384)))*180/Math.PI)*110588);
const paths={lane:'',yard:'',roof0:'',roof1:'',roof2:'',roof3:'',warehouse:''};
const sheds=[],sidings=[],homes=[];
// Fit a rectangle to the longest facade, retaining the orientation of
// individual alleys. Only ship the small neighbourhood beside the viaduct.
function dwelling(ps,x,y){
  const dx=x-3767,dy=y-8139;
  const across=.796*dx-.605*dy,along=.605*dx+.796*dy;
  if(across<-214||across>20||along<470||along>782)return;
  let longest=0,angle=0,area=0;
  for(let i=1;i<ps.length;i++){
    const [a,b]=ps[i-1],[c,d]=ps[i],length=Math.hypot(c-a,d-b);
    if(length>longest){angle=Math.atan2(d-b,c-a);longest=length}
    area+=a*d-b*c;
  }
  const u=Math.cos(angle),v=Math.sin(angle);
  const xs=ps.map(([a,b])=>a*u+b*v),ys=ps.map(([a,b])=>b*u-a*v);
  const w=Math.max(...xs)-Math.min(...xs),d=Math.max(...ys)-Math.min(...ys);
  if(Math.min(w,d)<3||Math.max(w,d)>25||Math.abs(area)<w*d)return;
  const a=Math.min(...xs)+w/2,b=Math.min(...ys)+d/2;
  // Position and dimensions in decimetres. Inset to leave space for eaves.
  homes.push([Math.round((a*u-b*v)*10),Math.round((a*v+b*u)*10),
    Math.floor(w*8.5),Math.floor(d*8.5),Math.round(angle*180/Math.PI)]);
}
for(const i of [13054,13055])for(const j of [8474,8475]){
  const file='work/ofm-'+i+'-'+j+'.pbf';
  if(!existsSync(file)){
    const res=await fetch('https://tiles.openfreemap.org/planet/'+snapshot+'/14/'+i+'/'+j+'.pbf');
    if(!res.ok)throw Error(res.statusText);
    writeFileSync(file,new Uint8Array(await res.arrayBuffer()));
  }
  const {layers}=new VectorTile(new Pbf(readFileSync(file)));
  for(const layer of [layers.building,layers.transportation])for(let k=0;k<layer.length;k++){
    const f=layer.feature(k),{class:kind,service}=f.properties;
    const building=layer===layers.building,yard=kind==='rail'&&service==='yard';
    if(!building&&!yard&&kind!=='service'&&kind!=='minor')continue;
    for(const ring of f.loadGeometry()){
      const ps=ring.map(p=>[east(i+p.x/f.extent),south(j+p.y/f.extent)]);
      const xs=ps.map(p=>p[0]),ys=ps.map(p=>p[1]);
      const left=Math.min(...xs),top=Math.min(...ys);
      const w=Math.max(...xs)-left,d=Math.max(...ys)-top,x=left+w/2,y=top+d/2;
      if(x<2310||x>6420||y<6940||y>9040||x<east(i)||x>=east(i+1)||y<south(j)||y>=south(j+1))continue;
      const inWorkshop=x>3620&&x<4010&&y>8250&&y<8850;
      if(building){
        if(w<4||d<4||w*d<31)continue;
        if(!inWorkshop)dwelling(ps,x,y);
        if(inWorkshop&&d>80)sheds.push([left,top,w,d]);
      }else if(inWorkshop&&yard){
        // Clip service tracks at the workshop boundary.
        const dist=([u,v])=>(v-8054)*.60-(u-3714)*.80-99;
        let path=[];
        for(let j=0;j<ps.length;j++){
          const b=ps[j],v=dist(b);
          if(j>0){
            const a=ps[j-1],u=dist(a);
            if((u>=0)!==(v>=0)){
              path.push(a.map((n,k)=>Math.round(n+(b[k]-n)*u/(u-v))));
              if(v<0){if(path.length>1)sidings.push(path);path=[]}
            }
          }
          if(v>=0)path.push(b);
        }
        if(path.length>1)sidings.push(path);
      }
      const key=building?w*d>=660?'warehouse':'roof'+Math.abs((left*3+top)%4):yard?'yard':'lane';
      paths[key]+='M'+ps.map(p=>p.join(' ')).join(' ')+(building?'Z':'');
    }
  }
}
writeFileSync('dev/world-map/manggarai.json.gz',gzipSync(JSON.stringify(paths),{level:9}));
writeFileSync('src/manggarai-yard.json',JSON.stringify({sheds,sidings,homes})+'\n');
console.log(sheds.length,'workshops,',sidings.length,'siding segments,',homes.length,'homes');
