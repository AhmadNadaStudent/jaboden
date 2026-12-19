import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';

// Exercise the normal streamed meshes, including saved curves and the
// independent station scenery, at the same time as the cab's wheel path.
const browser=await chromium.launch({channel:'chrome'});
try{
  const page=await browser.newPage();
  await page.route('**/check-yard',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await page.goto((process.env.JABODEN_URL||'http://127.0.0.1:5173')+'/check-yard');
  const report=await page.evaluate(async()=>{
    const {createRun}=await import('/src/route.ts');
    const {createStation}=await import('/src/station.ts');
    const {loadEnvironment}=await import('/src/surfaces.ts');
    const {getOverrideStore}=await import('/src/overrides.ts');
    const {patchAlignment,trackPoint,linePoint}=await import('/src/geometry.ts');
    const {yardPaths,yardPoint}=await import('/src/yardRoutes.ts');
    const {yardRoads,setRoad}=await import('/src/dispatch.ts');
    const {withAlignment,noseZ}=await import('/src/line.ts');
    const {Driving}=await import('/src/driving.ts');
    const {steel}= (await import('/src/track.ts')).trackFinish;
    const saved=getOverrideStore().curves;
    patchAlignment(saved);
    const original=yardPaths().north.dipo;
    const edit=structuredClone(original.curve);
    const middle=original.length/2;
    edit.points[Math.round((edit.points.length-1)/2)][0]+=1.5;
    const link=structuredClone(yardPaths().south.approach.curve);
    link.points.at(-1)[0]+=2;
    patchAlignment([...saved,edit,link]);
    const {approach:lead,road}=yardPaths().south;
    if(lead.at(lead.length).distanceTo(road.at(0))>.001)throw Error('Broken workshop joint');
    if(yardPaths().north.dipo.at(middle).distanceTo(original.at(middle))<.1)throw Error('Stale curve');
    patchAlignment(saved);
    if(yardPaths().north.dipo.at(middle).distanceTo(original.at(middle))>.001)throw Error('Stale reset');

    const env=await loadEnvironment(),run=createRun(env),{scene}=createStation(false,env);
    run.root.add(scene.getObjectByName('Manggarai · B09 / C13'));
    const grid=new Map(),samples=[],seen=new Set(),hits=new Set();
    const cell=x=>Math.floor(x/16);
    function sampleWheels(road,z,p,t){
      const right=p.clone().set(t.z,0,-t.x).normalize();
      const sample={p,z,road,wheels:[-1,1].map(sign=>{
        const wheel=p.clone().addScaledVector(right,sign*.535);
        wheel.y-=.593;
        return {wheel,gap:Infinity};
      })};
      const key=cell(p.x)*65536+cell(p.z);
      if(!grid.has(key))grid.set(key,[]);
      grid.get(key).push(sample);
      samples.push(sample);
    }
    for(const road of yardRoads)withAlignment(road.line,()=>{
      const dir=road.dir,entry=dir>0?road.a:road.b,stop=(dir>0?road.b:road.a)-6*dir;
      const toe=trackPoint(entry,dir);
      setRoad(road,'branch');
      if(trackPoint(entry,dir).distanceTo(toe)>.03)throw Error('Disconnected '+road.name);
      for(let z=entry+dir;dir*(stop-z)>=0;z+=dir){
        const p=trackPoint(z,dir),t=trackPoint(z+1,dir).sub(trackPoint(z-1,dir));
        if(p.distanceTo(yardPoint(road,z))>.001)throw Error('Wrong route '+road.name);
        sampleWheels(road.label,z,p,t);
      }
      const cab=Object.assign(Object.create(Driving.prototype),{direction:dir,distance:stop+dir-noseZ,speed:4,notch:2});
      cab.stopAtBuffer(stop-dir);
      if(cab.speed||cab.notch||Math.abs(cab.position-stop)>.001)throw Error('Overrun '+road.name);
      setRoad(road,'auto');
    });
    const {approach}=await import('/src/railPosition.ts');
    for(const airport of [false,true])for(const dir of [-1,1]){
      const at=z=>approach(z,dir,airport,linePoint(false,0));
      for(let z=airport?55:-1170;z<=(airport?1170:-180);z++){
        sampleWheels((airport?'Tebet ':'Cikini ')+dir,z,at(z),at(z+1).sub(at(z-1)));
      }
    }
    const containers=[],buildings=[];
    let idleCars=0;
    function intersects(a,b){
      const x=a.x-b.x,z=a.z-b.z;
      const c=Math.abs(a.nx*b.nx+a.nz*b.nz),t=Math.abs(a.nz*b.nx-a.nx*b.nz);
      return Math.abs(a.y-b.y)<a.h+b.h&&
        Math.abs(x*a.nx+z*a.nz)<a.w+c*b.w+t*b.d&&Math.abs(z*a.nx-x*a.nz)<a.d+c*b.d+t*b.w&&
        Math.abs(x*b.nx+z*b.nz)<b.w+c*a.w+t*a.d&&Math.abs(z*b.nx-x*b.nz)<b.d+c*a.d+t*a.w;
    }
    const color=steel.color.clone();
    function inspect(o){
      if(o.name.endsWith('· Tidak berdinas'))idleCars++;
      if(!o.isInstancedMesh||o.geometry.type!=='BoxGeometry')return;
      const matrix=o.matrixWorld.clone();
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,matrix);
        const a=matrix.premultiply(o.matrixWorld).elements;
        const x=a[12],y=a[13],z=a[14],h=Math.abs(a[5]);
        const w=Math.hypot(a[0],a[2]),d=Math.hypot(a[8],a[10]);
        if(w<.07||d<.07||y+h/2< -24.61)continue;
        const cargo=Math.abs(d-2.44)<.001&&(Math.abs(w-12.19)<.001||Math.abs(w-6.05)<.001)&&Math.abs(h-2.57)<.02;
        if(cargo||d>=5&&w>=4&&h>=4){
          (cargo?containers:buildings).push({x,y,z,w:w/2,d:d/2,h:h/2,nx:a[0]/w,nz:a[2]/w});
        }
        if(o.instanceColor)o.getColorAt(i,color);else color.copy(o.material.color);
        const rail=color.equals(steel.color)||color.getHex()===steel.color.getHex();
        const head=rail&&Math.abs(h-.047)<.002&&Math.abs(w-.096)<.002;
        const r=Math.hypot(w,d)/2+1.4;
        for(let j=cell(x-r);j<=cell(x+r);j++)for(let k=cell(z-r);k<=cell(z+r);k++){
          for(const sample of grid.get(j*65536+k)??[]){
            if(head){
              for(const contact of sample.wheels){
                const {wheel}=contact;
                const dx=wheel.x-x,dy=wheel.y-y,dz=wheel.z-z;
                const u=Math.max(-.5,Math.min(.5,(dx*a[8]+dy*a[9]+dz*a[10])/(d*d+a[9]*a[9])));
                const gap=Math.hypot(dx-u*a[8],dy-u*a[9],dz-u*a[10]);
                contact.gap=Math.min(contact.gap,gap);
              }
              continue;
            }
            const {p}=sample,margin=h>1?1.34:.68;
            if(y+h/2<p.y-.545||y-h/2>p.y+3.55)continue;
            if(Math.abs((p.x-x)*a[0]+(p.z-z)*a[2])>w*(w/2+margin))continue;
            if(Math.abs((p.x-x)*a[8]+(p.z-z)*a[10])>d*(d/2+margin))continue;
            hits.add([sample.road,sample.z,color.getHexString(),x.toFixed(1),z.toFixed(1)].join(' '));
          }
        }
      }
    }
    const cameras=[
      ['cikarang',50340],['cikarang',51300],['priuk',2400],['priuk',3000],
      ['cikarang',36100],['cikarang',36600],[false,-930],[false,-500],
      [false,-100],[false,200],[false,550],[false,970],
    ];
    for(const [id,z] of cameras){
      run.update(z,linePoint(id,z),630);
      run.root.updateMatrixWorld(true);
      for(const group of run.root.children){
        if(group.userData.tier||seen.has(group))continue;
        seen.add(group);group.traverse(inspect);
      }
    }
    const worst={};
    for(const {road,z,wheels} of samples)for(const {gap} of wheels){
      if(!worst[road]||gap>worst[road].gap)worst[road]={gap,z};
    }
    for(const a of containers){
      if(buildings.some(b=>intersects(a,b))||containers.some(b=>a!==b&&intersects(a,b)))hits.add('Cargo '+a.x+' '+a.z);
    }
    return {samples:samples.length,idleCars,containers:containers.length,worst,hits:hits.size,examples:[...hits].slice(0,10)};
  });
  console.log(report);
  assert.equal(report.hits,0);
  assert.equal(report.idleCars,28);
  assert.ok(report.containers>50);
  assert.equal(Object.keys(report.worst).length,7);
  for(const [name,{gap,z}] of Object.entries(report.worst))assert.ok(gap<.048,name+' at '+z);
}finally{await browser.close()}
