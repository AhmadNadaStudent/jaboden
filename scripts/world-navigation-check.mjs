import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage({viewport:{width:1440,height:850}});
 const errors=[];page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
 page.setDefaultTimeout(60000);
 await page.route(/\/src\/worldEditor\.ts(\?.*)?$/,async r=>{
   const response=await r.fetch();
   const body=(await response.text()).replace('const sfxManager = createSfxManager','window.lab={kit,camera,overlayScene,scene};const sfxManager = createSfxManager');
   await r.fulfill({response,body});
 });
 await page.route('**/__editor/**',r=>r.request().method()==='GET'?r.continue():r.fulfill({json:{ok:true}}));
 await page.goto((process.env.JABODEN_URL||'http://127.0.0.1:5173')+'/world?edit=1&line=bogor&x=30&y=9&z=725&yaw=0&pitch=-.4');
 await page.waitForSelector('#ed-workshop button');
 await page.mouse.move(620,400);await page.mouse.down({button:'right'});
 await page.waitForTimeout(350);
 const locked=await page.evaluate(()=>!!document.pointerLockElement);
 await page.mouse.up({button:'right'});await page.waitForTimeout(200);
 assert.ok(locked,'right drag must lock cursor');assert.equal(await page.evaluate(()=>!!document.pointerLockElement),false);
 console.log('RMB pointer lock and release passed');
 await page.waitForFunction(()=>window.lab?.overlayScene.getObjectByName('Kurva lintasan')?.geometry.attributes.position?.count>0);
 console.log('Wesel',await page.evaluate(async()=>{
   const marks=lab.overlayScene.getObjectByName('Wesel · titik gabung');
   const {merges}=await import('/src/turnoutOverlay.ts');
   const {newCurve,vector}=await import('/src/curveData.ts');
   const rail=(...points)=>({c:newCurve('rail',points),points:points.map(vector)});
   const trunk=rail([0,0,-20],[0,0,20]),fork=rail([0,0,0],[3,0,20]);
   if(merges([trunk,fork]).length!==1||merges([trunk,rail([0,0,20],[0,0,40]),rail([-10,0,0],[10,0,0]),rail([0,4,0],[3,4,20])]).length)throw Error('wrong turnout topology');
   if(!marks?.visible||!marks.geometry.attributes.position.count)throw Error('no turnout markers');
   return marks.geometry.attributes.position.count;
 }));
 const target=await page.evaluate(async()=>{
   const {branches,worldBranch}=await import('/src/railBranches.ts');
   for(const [key,entry] of branches){
     if(!entry.parallel)continue;
     const c=worldBranch(key);
     for(let i=1;i<c.points.length-1;i++){
       const v=lab.camera.position.clone().fromArray(c.points[i]).project(lab.camera);
       if(Math.abs(v.x)<.52&&Math.abs(v.y)<.74&&Math.abs(v.z)<1)return {key,x:(1+v.x)*innerWidth/2,y:(1-v.y)*innerHeight/2};
     }
   }
 });
 assert.ok(target,'parallel guide in view');await page.mouse.click(target.x,target.y);
 assert.equal(await page.evaluate(()=>lab.kit.curve()?.bind?.key),target.key);
 console.log('Picked',target.key);
 console.log(await page.evaluate(async()=>{
   const {branches,worldBranch}=await import('/src/railBranches.ts');
   const {yardTracks}=await import('/src/junction.ts');
   const {Model}=await import('/src/model.ts');
   const {withAlignment,itinerary,gambir}=await import('/src/line.ts');
   const {namboCurves,nativeRail,regionalCurves}=await import('/src/bogorCurves.ts');
   const {allBlocks}=await import('/src/spatial.ts');
   for(const b of allBlocks())if(!b.stop){
     const c=nativeRail(b.key);
     if(!c||!c.points.flat().every(Number.isFinite)||c.bind.end!==b.end)throw Error('missing span '+b.key);
   }
   const counts={};
   withAlignment(false,()=>{
     const stops=itinerary(false);
     for(const s of [stops[0],gambir,stops[7],stops[19],stops[23]]){
       yardTracks(new Model(),s);
       const keys=[...branches].filter(([,e])=>!e.parallel&&e.owner==='false/'+s.code);
       if(!keys.length||keys.some(([k])=>!worldBranch(k).points.flat().every(Number.isFinite)))throw Error('invalid siding: '+s.name);
       counts[s.name]=keys.length;
     }
   });
   const {branchStart}=await import('/src/layout.ts');
   const fork=namboCurves.get('true/'+branchStart);
   const {linePoint}=await import('/src/geometry.ts');
   if(!fork||linePoint(false,branchStart).distanceTo(lab.camera.position.clone().fromArray(fork.points[0]))>.05)throw Error('Citayam fork gap');
   const {branchPath,editBranch,workshopRails}=await import('/src/railBranches.ts');
   if(workshopRails.size!==33)throw Error('Missing workshop rails: '+workshopRails.size);
   const {trackPoint,pose,bend}=await import('/src/geometry.ts');
   const {readCurves}=await import('/src/curveData.ts');
   const {paint}=await import('/src/model.ts');
   return withAlignment(false,()=>{
     const selected=lab.kit.curve(),k=selected.bind.key,entry=branches.get(k);
     const {start:a,end:b}=selected.bind,i=Math.floor(selected.points.length/2),z=entry.local.points[i][2];
     const right=lab.camera.position.clone().setFromMatrixColumn(pose(z),0);
     const before=trackPoint(z,-1),main=trackPoint(z,1),joint=trackPoint(a,-1);
     const [edit]=readCurves([structuredClone(selected)]);
     edit.points[i]=before.clone().addScaledVector(right,.8).toArray();
     const rebuild=()=>branchPath(entry.owner,'Jalur balik',a,b,()=>{throw Error('missing original')},true);
     editBranch(k,edit);rebuild();
     const shift=before.distanceTo(trackPoint(z,-1));
     if(Math.abs(shift-.8)>.001||joint.distanceTo(trackPoint(a,-1))>.001||main.distanceTo(trackPoint(z,1))>.001)throw Error('lane isolation '+shift);
     editBranch(k);rebuild();
     if(before.distanceTo(trackPoint(z,-1))>.001)throw Error('restore');
     const m=new Model(),mat=paint(0xffffff);m.buildingZ=700;
     for(const dz of [-4,4])m.box(mat,[55,3,700+dz],[1,1,1]);
     const root=m.finish();bend(root,0,false);
     const mesh=root.children.find(c=>c.isInstancedMesh),p=pose(0),q=pose(0);
     mesh.getMatrixAt(0,p);mesh.getMatrixAt(1,q);
     const width=right.setFromMatrixPosition(p).distanceTo(main.setFromMatrixPosition(q));
     if(Math.abs(width-8)>.001)throw Error('facade deformed');
     return {counts,nambo:namboCurves.size,regional:regionalCurves.size,shift,width};
   });
 }));
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
