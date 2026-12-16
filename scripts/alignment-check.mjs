import {build} from 'esbuild';
import assert from 'node:assert/strict';

// Bundle the same modules the browser uses, without a DOM or GPU.
globalThis.location=new URL('http://localhost/');
const entry=await build({stdin:{contents:`
  export {networkLines, scheduledTrains} from './src/network';
  export {linePoint,physicalLoopEnd,returnJoin,mirrorZ} from './src/geometry';
  export {branchStart,layout,jatiRoutes,jatiFork} from './src/layout';
  export {itinerary} from './src/line';
  export {trainPoint} from './src/railPosition';`,resolveDir:process.cwd()},
  bundle:true,write:false,platform:'node',format:'esm'});
const {networkLines,scheduledTrains,linePoint,physicalLoopEnd,returnJoin,mirrorZ,jatiRoutes,jatiFork,branchStart,layout,itinerary,trainPoint}
  =await import('data:text/javascript;base64,'+Buffer.from(entry.outputFiles[0].contents).toString('base64'))
   .catch(e=>{throw new Error(e.message)});

let error=0;
for(const {id,stops} of networkLines){
  for(let z=stops[0].z;z<stops.at(-1).z;z+=10){
    const d=linePoint(id,z).distanceTo(linePoint(id,z+10));
    error=Math.max(error,Math.abs(10-d));
  }
}
const hosts=[['rangkas','cikarang',16,5,-1],['tangerang','cikarang',17,4,-1],['priuk',false,0,3,1]];
let offset=0;
for(const [line,host,i,lane,dir] of hosts){
  const owner=itinerary(host)[i],gap=layout(owner).rails[lane]-5.55;
  for(let dz=-112;dz<=112;dz+=2){
    const a=linePoint(line,itinerary(line)[0].z-52.5+dz);
    const z=owner.z-52.5+dir*dz;
    const b=linePoint(host,z),h=linePoint(host,z+1).sub(b).normalize();
    b.x+=gap*h.z;b.z-=gap*h.x;
    offset=Math.max(offset,a.distanceTo(b));
  }
}
const byId=(t,id)=>scheduledTrains(t).find(k=>k.id===id);
const consist=(t,id)=>{const k=byId(t,id);if(!k)throw Error(id);return trainPoint(k,k.front-k.length*k.dir/2)};
const turn=consist(19080-.01,'KA 801').distanceTo(consist(19080,'KA 802'));
let hop=0;
for(const [id,start,end] of [['KA 26',23240,23300],['KA 809',21235,21610]]){
  let prev;
  for(let t=start;t<end;t++){
    const v=consist(t,id);
    if(prev)hop=Math.max(hop,v.distanceTo(prev));
    prev=v;
  }
}
const toe=linePoint(false,branchStart).distanceTo(linePoint(true,branchStart));
console.log({error,offset,turn,hop,toe});
assert.ok(error<.14&&offset<.15&&turn<.25&&hop<33&&toe<.01);
for(let i=-2;i<420;i++){
  const at=branchStart+i;
  for(const id of [false,true]){
    const d=linePoint(id,at).distanceTo(linePoint(id,at+1));
    assert.ok(Math.abs(d-1)<.04,'Citayam '+id+' '+i+' '+d);
  }
}

// Jatinegara has two passenger chainages but only one physical throat.
// Compare both bogie paths with the rails in the Matraman frame, allowing
// for the different arc lengths on the inside and outside of a curve.
const jng=itinerary('cikarang')[11].z;
assert.ok(Math.abs(mirrorZ(physicalLoopEnd)-jatiFork)<1e-5);
const westPoint=(at,x)=>{
  const p=linePoint('cikarang',at);
  const u=linePoint('cikarang',at+1).sub(linePoint('cikarang',at-1)).normalize();
  p.x+=(x-5.55)*u.z;p.z-=(x-5.55)*u.x;
  return p;
};
let joint=0,drift=0;
for(const dir of [-1,1])for(const stock of [false,true]){
  const train={line:'cikarang',stock,dir};
  for(const z of [physicalLoopEnd,returnJoin]){
    const gap=trainPoint(train,z-.001).distanceTo(trainPoint(train,z+.001));
    joint=Math.max(joint,gap);
  }
  for(let z=physicalLoopEnd;z<returnJoin;z+=.5){
    const p=trainPoint(train,z);
    const at=mirrorZ(z);
    const dist=u=>{
      const s=jatiRoutes(u-jng);
      const x=stock?(dir>0?s.north:s.outer):(dir>0?s.inbound:s.outbound);
      return westPoint(u,x).distanceToSquared(p);
    };
    let a=at-4,b=at+4;
    for(let i=0;i<18;i++){
      const step=(b-a)/3;
      if(dist(a+step)<dist(b-step))b-=step;else a+=step;
    }
    drift=Math.max(drift,Math.sqrt(dist((a+b)/2)));
  }
}
console.log('Jatinegara (m)',{joint,drift});
assert.ok(joint<.03&&drift<.048);
