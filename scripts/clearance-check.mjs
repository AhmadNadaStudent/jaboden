import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';

const browser=await chromium.launch({channel:'chrome'});
try{
  const page=await browser.newPage();
  page.on('pageerror',console.error);
  const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
  // Use the real section builders in isolation without loading the GPU,
  // rendering 200 km at once or shipping any inspector hooks to the game.
  await page.route('**/inspect',r=>r.fulfill({contentType:'text/html',body:'<div/>'}));
  await page.route(/\/src\/spatial\.ts(\?.*)?$/,async r=>{
    const response=await r.fetch();
    await r.fulfill({response,body:(await response.text())+'\nexport const sections=Array.from(cells.values()).flat();'});
  });
  await page.route(/\/src\/route\.ts(\?.*)?$/,async r=>{
    const response=await r.fetch();
    const text=await response.text();
    const m=text.match(/from\s+["']([^"']*layout\.ts[^"']*)["']/);
    const addImport=m?`import { loopSection as __loopSection, jatiRoutes as __routes } from "${m[1]}";\n`:'';
    const hook='window.__inspect={withAlignment,trainX,parallelX,get stops(){return stops},limitsAt,loopSection:__loopSection,routes:__routes};'+
      'window.section=(item,tier)=>withAlignment(item.id,()=>build(item,tier));function build(item, tier) {';
    await r.fulfill({response,body:addImport+text.replace('function build(item, tier) {', hook)});
  });
  await page.goto(base+'/inspect');
  const report=await page.evaluate(async()=>{
    const {createRun}=await import('/src/route.ts');
    const {sections}=await import('/src/spatial.ts');
    const {linePoint}=await import('/src/geometry.ts');
    const {approach}=await import('/src/railPosition.ts');
    createRun();
    const {withAlignment,trainX,parallelX,loopSection}=window.__inspect;
    const grid=new Map(),hits=[],seen=new Set(),steel=new Map();
    const targets=sections.filter(b=>['C15','C14','C10','C09','B01','B09'].includes(b.stop?.code));
    const cell=v=>Math.floor(v/16);
    let samples=0,volumes=0;
    // Sample train positions independently of the placement index.
    function add(p,id,z,running){
      const key=cell(p.x)*65536+cell(p.z);
      const bucket=grid.get(key)||[];
      bucket.push({x:p.x,y:p.y,z:p.z,id,at:Math.round(z),running});
      grid.set(key,bucket);samples++;
    }
    for(const block of sections){
      if(block.stop&&block.stop.code!=='B09')continue;
      const {id,start,end}=block;
      withAlignment(id,()=>{
        const jng=id==='cikarang'?window.__inspect.stops[11].z:Infinity;
        if(id==='cikarang'&&window.__inspect.stops[11].code!=='C15')throw Error('Invalid test alignment');
        for(let z=start;z<end;z+=1.5){
          const p=linePoint(id,z),t=linePoint(id,z+1).sub(linePoint(id,z-1)).normalize();
          const running=new Set([trainX,parallelX(z)]);
          if(z>=jng+83&&z<=jng+219){
            const {inbound,outbound,expressIn,expressOut}=window.__inspect.routes(z-jng);
            for(const x of [inbound,outbound,expressIn,expressOut])running.add(x);
          }
          const lanes=new Set(running);
          const hubSiding=(id==='priuk'||id==='rangkas'||id==='tangerang')&&z<2280;
          if(typeof id==='string'&&!hubSiding){
            const s=loopSection(z,id);
            for(const x of [...s.rightTracks,...s.leftTracks])lanes.add(x);
          }
          for(const x of lanes){
            add({x:p.x+(x-trainX)*t.z,y:p.y,z:p.z-(x-trainX)*t.x},id,z,running.has(x));
          }
        }
      });
    }
    for(const dir of [-1,1])for(let z=-1170;z<1170;z+=1.5){
      if(z<=-180||z>=55)add(approach(z,dir,z>0,linePoint(false,0)),'lead',z,true);
    }
    // Check large structures, walls, and tall vertical columns (masts/piers/trees).
    const parkedColors=new Set(['a6a69d','b4b5b1','22272c','636764','b43a31','566264','384951']);
    function check(group,key,tier,ownerId,storeSteel=false){
      group.updateMatrixWorld(true);
      group.traverse(o=>{
        if(!o.isInstancedMesh||!['BoxGeometry','CylinderGeometry'].includes(o.geometry.type))return;
        const mat=o.matrixWorld.clone();
        const hex=o.material.color.getHexString();
        for(let i=0;i<o.count;i++){
          o.getMatrixAt(i,mat);mat.premultiply(o.matrixWorld);
          const a=mat.elements;
          const h=Math.abs(a[5]);
          if(storeSteel&&hex==='999993'&&Math.abs(h-.047)<.002){
            const x=a[12],z=a[14],key=cell(x)*65536+cell(z);
            const list=steel.get(key)??[];
            list.push([x-a[8]/2,a[13]-a[9]/2,z-a[10]/2,a[8],a[9],a[10]]);
            steel.set(key,list);
          }
          if(h<1.8)continue;
          const w=Math.hypot(a[0],a[2]),d=Math.hypot(a[8],a[10]);
          const tallColumn=h>=3&&w>=.08&&d>=.08;
          if(!tallColumn&&(w<1.8&&d<1.8||w<.22||d<.22))continue;
          volumes++;
          const x=a[12],y=a[13],z=a[14],nx=a[0]/w,nz=a[2]/w;
          const r=Math.hypot(w,d)/2+1.45;
          search:for(let j=cell(x-r);j<=cell(x+r);j++)for(let k=cell(z-r);k<=cell(z+r);k++){
            const list=grid.get(j*65536+k);
            if(!list)continue;
            for(const p of list){
              if(y-h*.5>p.y+3.35||y+h*.5<p.y+.15)continue;
              const dx=p.x-x,dz=p.z-z;
              if(Math.abs(dx*nx+dz*nz)>w*.5+1.35||Math.abs(dz*nx-dx*nz)>d*.5+1.35)continue;
              // Parked trains intentionally occupy non-running storage sidings of their own station.
              if(!p.running&&String(p.id)===String(ownerId)&&parkedColors.has(hex)&&w<3.1&&h<3.4)continue;
              hits.push([key,tier,p.id,p.at,p.running?1:0,...[x,y,z,w,h,d].map(v=>+v.toFixed(2)),hex]);
              break search;
            }
          }
        }
      });
    }
    const {createStation}=await import('/src/station.ts');
    const {loadEnvironment}=await import('/src/surfaces.ts');
    const {scene}=createStation(false,await loadEnvironment());
    const mri=scene.getObjectByName('Manggarai · B09 / C13');
    if(!mri)throw Error('Missing interchange');
    check(mri,'B09/C13',0,false,true);
    const {bukitDuri}=await import('/src/bukitDuri.ts');
    check(withAlignment(false,bukitDuri),'B09/BUD',0,false,false);
    for(const block of sections){
      seen.add(block.id);
      for(const tier of [0,1,2,3]){
        if(!tier&&block.stop?.code==='B09')continue;
        const node=window.section(block,tier);
        check(node,block.key,tier,block.id,!tier&&targets.some(s=>s.center.distanceTo(block.center)<1150));
        node.traverse(o=>{if(o.isInstancedMesh)o.dispose()});
      }
    }
    // The turnout test also checks the actual generated railheads on
    // each side, including gaps between chunks and different route owners.
    const gaps={};
    for(const s of targets){
      const {name,z}=s.stop;
      const routes=[[s.id,z]];
      if(name==='Jatinegara')routes.push(['cikarang',window.__inspect.withAlignment('cikarang',()=>window.__inspect.stops[26].z)]);
      const branch=({Duri:'tangerang','Tanah Abang':'rangkas','Jakarta Kota':'priuk'})[name];
      if(branch)routes.push([branch,withAlignment(branch,()=>window.__inspect.stops[0].z)]);
      for(const [id,at] of routes)withAlignment(id,()=>{
        let max=0,worst;
        for(let u=name==='Jakarta Kota'?-155:-540;u<=540;u+=1){
          if(branch&&id===branch&&u< -155)continue;
          const z=at+u,p=linePoint(id,z),t=linePoint(id,z+1).sub(linePoint(id,z-1)).normalize();
          for(const lane of [trainX,parallelX(z)])for(const sign of [-1,1]){
            const shift=lane-trainX+sign*.535;
            const x=p.x+t.z*shift,y=p.y-.593,h=p.z-t.x*shift;
            let best=Infinity;
            for(let i=cell(x-4);i<=cell(x+4);i++)for(let j=cell(h-4);j<=cell(h+4);j++){
              for(const [cx,cy,cz,dx,dy,dz] of steel.get(i*65536+j)??[]){
                const f=Math.max(0,Math.min(1,((x-cx)*dx+(y-cy)*dy+(h-cz)*dz)/(dx*dx+dy*dy+dz*dz)));
                best=Math.min(best,(x-cx-f*dx)**2+(y-cy-f*dy)**2+(h-cz-f*dz)**2);
              }
            }
            if(best>max){max=best;worst=[u,lane,sign]}
          }
        }
        gaps[name+' '+(id===false?'bogor':id)+' '+Math.round(at)]=[Math.sqrt(max),worst];
      });
    }
    return {lines:seen.size,blocks:sections.length,samples,volumes,hits,gaps};
  });
  await mkdir('work',{recursive:true});
  await writeFile('work/clearance.json',JSON.stringify(report));
  const {hits,...counts}=report;
  const groups={};
  for(const h of hits){
    const k=h[0]+' -> '+h[2]+' (t'+h[1]+' '+h[11]+' '+h[8]+'x'+h[9]+'x'+h[10]+')';
    (groups[k]??=[]).push(h);
  }
  console.log(counts,'intersections',hits.length);
  for(const [k,v] of Object.entries(groups).sort((a,b)=>b[1].length-a[1].length).slice(0,45)){
    console.log(String(v.length).padStart(4),k,'z='+v[0][3],'run='+v[0][4],'pos=',v[0].slice(5,8).join(','));
  }
  assert.equal(report.lines,6);
  assert.ok(report.volumes>10000);
  if(!process.argv.includes('--report')){
    assert.equal(hits.length,0);
    assert.ok(Object.keys(report.gaps).length>=10,'Missing interchange or branch');
    // Both nominal wheel paths must lie on the 96 mm wide railheads.
    for(const [location,[gap,worst]] of Object.entries(report.gaps)){
      assert.ok(Number.isFinite(gap)&&gap<.048,location+' offset '+gap+' m at '+worst);
    }
  }
}finally{await browser.close()}
