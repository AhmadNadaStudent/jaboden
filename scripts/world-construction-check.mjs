// Dev server integration test. All writes, including autosave, stay in memory.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']});
const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:850}});
 page.setDefaultTimeout(45000);
 page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,250))});
 await page.addInitScript(()=>localStorage.setItem('jaboden.graphics.v1',location.search.includes('station=6')?'high':'medium'));
 let disk={version:1,edits:{},custom:[],updatedAt:''};
 await page.route('**/__editor/**',async r=>{
   if(r.request().url().endsWith('/overrides')){
     if(r.request().method()==='GET')return r.fulfill({json:disk});
     disk=r.request().postDataJSON().store;
     return r.fulfill({json:{ok:true}});
   }
   if(r.request().method()==='GET')return r.continue();
   return r.fulfill({json:{ok:true}});
 });
 await page.route(/\/src\/worldEditor\.ts(\?.*)?$/,async r=>{
   const res=await r.fetch();
   const body=(await res.text()).replace('const sfxManager = createSfxManager',
     'window.lab={kit,scene,select,store:getOverrideStore,lookupKeyForHit,getLiveTarget,pivot,camera,controls,canvas};const sfxManager = createSfxManager');
   await r.fulfill({response:res,body});
 });
 const ready=async()=>{await page.waitForFunction(()=>window.lab&&document.querySelector('#ed-workshop button'));await page.waitForTimeout(1000)};
 const op=name=>page.locator('[data-op="'+name+'"]').first().click();
 const state=()=>page.evaluate(()=>lab.store());
 const key=async(...keys)=>{for(const k of keys)await page.keyboard.press(k)};
 const add=async type=>{await key('Shift+a');await page.locator('[data-add="'+type+'"]').click()};
 const move=async(axis,amount)=>key('g',axis,...String(amount),'Enter');
 await page.goto(base+'/world?edit=1&line=bogor&x=30&y=9&z=725&yaw=0&pitch=-.4&time=25080');
 await ready();
 assert.ok(await page.evaluate(()=>lab.scene.getObjectByName('Sinyal lintasan')?.children.some(n=>n.visible&&n.children.at(-1).isMesh)),'world signal lens');
 const draw=async()=>{await key('Shift+a');await page.click('#ed-draw-rail')};
 await draw();
 for(const x of [340,510,680])await page.mouse.click(x,560);
 await key('Enter');
 const firstRail=(await state()).curves.at(-1);
 assert.equal(firstRail.points.length,3);
 await draw();await page.mouse.click(910,560);await page.mouse.click(684,560);
 const joinedRail=(await state()).curves.at(-1);
 assert.notEqual(joinedRail.id,firstRail.id);
 assert.deepEqual(joinedRail.points.at(-1),firstRail.points.at(-1));
 await draw();await page.mouse.click(450,590);await key('Escape');
 assert.equal((await state()).curves.length,2);
 await key('Control+z','Control+z');assert.equal((await state()).curves.length,0);
 console.log('Rail drawing, endpoint snap, cancel and undo passed');
 const adaptive=await page.evaluate(async()=>{
   const {newCurve,polyline}=await import('/src/curveData.ts');
   const flat=newCurve('road',[[0,0,0],[30,0,0]]);
   const bend=newCurve('road',[[0,0,0],[30,0,0]]);
   bend.handles=[[6,0,18],[6,0,18]];
   const elbow=newCurve('road',[[0,0,0],[20,0,0],[20,0,20]]);
   elbow.bezier=false;elbow.radius=5;
   const rounded=polyline(elbow);
   if(rounded.length<6||Math.abs(rounded[1].x-15)>.001||Math.abs(rounded.at(-2).z-5)>.001)throw Error('bad corner radius');
   return [polyline(flat).length,polyline(bend).length];
 });
 assert.equal(adaptive[0],2);assert.ok(adaptive[1]>8);
 // Long path: verify residency, LOD, seam reuse and bounded cache lifetime.
 const streaming=await page.evaluate(async()=>{
   const {newCurve}=await import('/src/curveData.ts');
   const {syncCurves,updateCurves}=await import('/src/curveRuntime.ts');
   const {trackFinish}=await import('/src/track.ts');
   const c=newCurve('rail',Array.from({length:101},(_,i)=>[i*30,0,0]));
   c.bezier=false;
   const eye=lab.camera.position.clone().set(0,0,0);
   lab.store().curves.push(c);
   const rebuild=()=>{syncCurves(lab.scene);updateCurves(eye)};
   rebuild();
   const root=lab.scene.children.find(v=>v.userData.curveRoot);
   const near=root.children.find(n=>n.children.some(m=>m.isInstancedMesh));
   const bed=near.children.find(m=>m.material===trackFinish.ballast);
   const head=near.children.find(m=>m.material===trackFinish.steel);
   if(!bed?.material.map||!bed.material.normalMap||!head)throw Error('Missing default track finish');
   bed.geometry.computeBoundingBox();head.geometry.computeBoundingBox();
   const bounds=bed.geometry.boundingBox;
   if(Math.abs(bounds.max.z-bounds.min.z-3.91)>.001||Math.abs(head.geometry.boundingBox.max.y)>.001)throw Error('Incorrect rail profile');
   const ids=()=>root.children.map(v=>v.id);
   const first=ids();
   const lod=root.children.some(n=>n.children.some(m=>m.isInstancedMesh))&&root.children.some(n=>!n.children.some(m=>m.isInstancedMesh));
   rebuild();const reused=JSON.stringify(first)===JSON.stringify(ids());
   c.points[32][2]=3;
   rebuild();
   const stable=first.filter(id=>ids().includes(id)).length;
   updateCurves(eye.set(0,0,12000));const evicted=!root.children.length;
   lab.store().curves.pop();rebuild();
   return {cells:first.length,lod,reused,stable,evicted};
 });
 console.log('3 km curve',streaming);
 assert.ok(streaming.cells>3&&streaming.cells<20&&streaming.lod&&streaming.reused&&streaming.stable>0&&streaming.evicted);
 const tags=await page.evaluate(()=>{
   const tags={};
   lab.scene.traverse(m=>{
     if(!m.isInstancedMesh)return;
     for(let i=0;i<m.count;i++){
       const k=lab.lookupKeyForHit(m,i);
       if(!k?.includes('|@'))continue;
       const t=lab.getLiveTarget(k);
       if(t?.part)tags[t.part.name]??=k;
     }
   });
   return tags;
 });
 console.log('Tagged examples',tags);
 assert.ok(tags.Lampu);
 await page.evaluate(k=>lab.select({kind:'procedural',key:k}),tags.Lampu);
 assert.equal(await page.evaluate(()=>lab.kit.selected().length),4);
 await move('x',2);
 assert.equal(Object.keys((await state()).edits).length,4);
 await key('Control+z');assert.equal(Object.keys((await state()).edits).length,0);
 await key('Control+Shift+z');assert.equal(Object.keys((await state()).edits).length,4);
 await page.evaluate(k=>lab.select({kind:'procedural',key:k},false,true),tags.Lampu);
 assert.equal(await page.evaluate(()=>lab.kit.selected().length),1);
 await key('Escape');
 for(const name of ['Pagar','Jalan','Sungai']){
   assert.ok(tags[name]);
   await page.evaluate(k=>lab.select({kind:'procedural',key:k}),tags[name]);
   await op('convert');assert.ok((await state()).curves[0].source.length);
   await op('delete');assert.equal((await state()).curves.length,0);
 }
 await add('box');await move('x',-3);
 await add('cyl');await move('x',3);
 const original=(await state()).custom;
 // Project each part into the viewport. Exercise real picking and Shift toggling.
 await key('Escape');
 const projected=await page.evaluate(()=>lab.store().custom.map(o=>{
   const v=lab.camera.position.clone().fromArray(o.pos).project(lab.camera);
   return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2];
 }));
 await page.mouse.click(...projected[0]);
 await page.keyboard.down('Shift');
 await page.mouse.click(...projected[1]);
 await page.keyboard.up('Shift');
 assert.equal(await page.evaluate(()=>lab.kit.selected().length),2);
 await key('Control+g');
 assert.equal((await state()).groups[0].members.length,2);
 await move('y',2);
 for(const [i,o] of (await state()).custom.entries())assert.ok(Math.abs(o.pos[1]-original[i].pos[1]-2)<.001);
 await key('Shift+d','Escape');assert.equal((await state()).custom.length,2);
 await page.evaluate(()=>lab.select({kind:'custom',id:lab.store().custom[0].id}));
 await op('save');await op('linked');await move('x',7);
 let st=await state();
 assert.equal(st.groups.length,2);assert.equal(st.prefabs.length,1);
 const x=st.custom[2].pos[0];
 await page.evaluate(()=>lab.select({kind:'custom',id:lab.store().custom[0].id},false,true));
 await move('x',1);
 assert.ok(Math.abs((await state()).custom[2].pos[0]-x-1)<.01);
 await key('Escape');
 for(const type of ['scatter','wire','trees','lamps','river','road','fence','rail']){
   await key('Shift+a');await page.locator('[data-curve-add="'+type+'"]').click();
   await move('y',1);
   await op('insert');await op('extend');await op('drop');
   await op('mode/procedural');
 }
 st=await state();
 assert.equal(st.curves.length,8);
 assert.ok(st.curves.every(c=>c.points.length===4));
 for(const f of ['wire','left','right','lamps'])await page.locator('[data-param="'+f+'"]').check();
 await page.waitForTimeout(600);
 await page.screenshot({path:'work/world-generators.png'});
 const baked=await page.evaluate(()=>{
   const ids=new Set();
   lab.scene.traverse(m=>{if(m.userData.curveId){
     ids.add(m.userData.curveId);
     if(!Number.isFinite(m.boundingSphere?.radius??m.geometry.boundingSphere.radius))throw Error('non-finite bounds');
   }});
   return ids.size;
 });
 assert.equal(baked,8);
 await op('mode/edit');
 await page.keyboard.down('Control');await page.mouse.click(380,570);await page.keyboard.up('Control');
 assert.equal((await state()).curves.at(-1).points.length,5);
 await key('Control+z');assert.equal((await state()).curves.at(-1).points.length,4);
 await page.screenshot({path:'work/world-knots.png'});
 await key('Escape');await op('active');
 st=await state();
 const bound=st.curves.find(c=>c.bind);
 assert.ok(bound,'expected eligible segment');
 assert.equal(bound.bind.line,false,'Bogor active rail');
 assert.ok(await page.locator('[data-op="auto"]').count(),'bound tangent controls');
 const position=()=>page.evaluate(async()=>{
   const {linePoint,trackPoint}=await import('/src/geometry.ts');
   const {withAlignment}=await import('/src/line.ts');
   const {line,start,end}=lab.store().curves.find(c=>c.bind).bind;
   const axle=withAlignment(line,()=>trackPoint((start+end)/2,1));
   if(axle.distanceTo(linePoint(line,(start+end)/2))>.0001)throw Error('train left its alignment');
   return axle.toArray();
 });
 const initial=await position();
 await move('y',1);
 const changed=await position();
 console.log('Track patch',bound.bind.key,initial,changed);
 assert.ok(changed[1]-initial[1]>.98);
 await key('Control+z');assert.deepEqual(await position(),initial);
 await key('Control+Shift+z');assert.deepEqual(await position(),changed);
 await page.waitForTimeout(1100);
 assert.equal(disk.curves.length,9);
 await page.reload();await ready();assert.deepEqual(await position(),changed);
 assert.equal((await state()).groups.length,2);
 const handle=await page.evaluate(async()=>{
   const {bogorCurves}=await import('/src/bogorCurves.ts');
   const {allBlocks}=await import('/src/spatial.ts');
   const spans=[...bogorCurves.values()].map(c=>c.bind).sort((a,b)=>a.start-b.start);
   if(allBlocks().some(b=>b.id===false&&!b.stop&&!bogorCurves.has(b.key))||spans.some((b,i)=>i&&b.start!==spans[i-1].end))throw Error('Gap in Bogor curves');
   console.log(spans.length);
   const c=lab.store().curves.find(c=>c.bind);
   lab.select({kind:'kit',id:c.id});
   const v=lab.camera.position.clone().fromArray(c.points[4]).add(lab.camera.position.clone().fromArray(c.handles[4])).project(lab.camera);
   return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2,spans.length];
 });
 console.log('Bogor spans / handle',handle);
 const offAxis=()=>page.evaluate(async()=>{
   const {linePoint}=await import('/src/geometry.ts');
   const {start,end}=lab.kit.curve().bind;
   return linePoint(false,(start+end)/2+4).y;
 });
 const y0=await offAxis();
 await page.mouse.click(handle[0],handle[1]);
 await move('y',1);
 assert.ok(await offAxis()>y0+.2,'handle changes alignment');
 await key('Control+z');
 assert.equal(await offAxis(),y0);
 await op('turnout');
 const link=(await state()).curves.at(-1);
 assert.equal(link.turnout[0].id,bound.id);
 const triggered=()=>page.evaluate(async()=>{
   const {switchSites}=await import('/src/layout.ts');
   const {withAlignment}=await import('/src/line.ts');
   const {start,end}=lab.store().curves.find(v=>v.bind).bind;
   return withAlignment(false,()=>switchSites().some(v=>Math.abs(v-(start+end)/2)<2));
 });
 assert.ok(await triggered());
 await key('Control+z');assert.ok(!await triggered());
 await key('Control+Shift+z');assert.ok(await triggered());
 await page.waitForTimeout(1150);await page.reload();await ready();assert.ok(await triggered());
 await op('curve/'+link.id);await op('delete');assert.ok(!await triggered());
 await page.evaluate(()=>{
   lab.select({kind:'custom',id:lab.store().custom[0].id});
   lab.select({kind:'kit',id:lab.store().curves[0].id},true);
 });
 await key('Control+g');
 const nested=await state();assert.equal(nested.groups[0].parent,nested.groups[2].id);
 await move('y',2);
 const shifted=await state();
 assert.ok(Math.abs(shifted.curves[0].points[0][1]-nested.curves[0].points[0][1]-2)<.01);
 assert.ok(Math.abs(shifted.groups[0].pos[1]-nested.groups[0].pos[1]-2)<.01);
 await key('Control+z','Control+Shift+g');assert.equal((await state()).groups.length,2);
 await page.evaluate(()=>lab.select({kind:'custom',id:lab.store().custom[0].id}));
 await key('Control+Shift+g');assert.equal((await state()).groups.length,1);
 // Cikini B08. Click the same post as the reported single-selection case.
 disk={version:1,edits:{},custom:[],updatedAt:''};
 await page.goto(base+'/world?edit=1&line=bogor&station=6&x=38.67&y=-3.72&z=-1537.8&yaw=2.964&pitch=-.477&time=25080');
 await ready();
 await op('mode/procedural');
 const clickPost=async()=>{
   const [x,y]=await page.evaluate(async()=>{
     // Project the nearest generated post rather than its former fixed position.
     const {platforms}=await import('/src/layout.ts');
     const {stops}=await import('/src/line.ts');
     const posts=platforms(stops.find(s=>s.code==='B08')).map(({x})=>{
       const target=lab.getLiveTarget(`false/B08|@station-end/B08/${x}/1|0`);
       return lab.camera.position.clone().setFromMatrixPosition(target.origWorld);
     });
     const p=posts.sort((a,b)=>a.distanceTo(lab.camera.position)-b.distanceTo(lab.camera.position))[0].project(lab.camera);
     return [(p.x+1)*innerWidth/2,(1-p.y)*innerHeight/2];
   });
   await page.mouse.click(x,y);
 };
 await clickPost();
 const selected=()=>page.evaluate(()=>lab.kit.selected().map(k=>k.slice(2)));
 const keys=await selected();
 console.log('Cikini post',keys.length,keys[0]);
 await page.screenshot({path:'work/cikini-selection.png'});
 assert.equal(keys.length,19);
 assert.ok(keys.every(k=>k.startsWith('false/B08|@station-end/')));
 const snapshot=()=>page.evaluate(keys=>keys.map(k=>{
   const {mesh,instanceId,origWorld}=lab.getLiveTarget(k);
   const current=origWorld.clone();
   mesh.getMatrixAt(instanceId,current);
   return current.premultiply(mesh.matrixWorld).elements.slice(12,15);
 }),keys);
 const originalPost=await snapshot();
 await move('x',2);
 const movedPost=await snapshot();
 assert.equal(Object.keys((await state()).edits).length,keys.length);
 movedPost.forEach((pos,i)=>pos.forEach((v,axis)=>assert.ok(Math.abs(v-originalPost[i][axis]-(axis===0?2:0))<.001)));
 await key('Control+z');
 assert.deepEqual(await snapshot(),originalPost);
 await key('Escape');
 await op('mode/object');
 // All components, including both textured faces, resolve to this assembly.
 const same=await page.evaluate(keys=>keys.every(key=>{
   lab.select({kind:'procedural',key});
   return lab.kit.selected().length===keys.length&&keys.every(k=>lab.kit.selected().includes('p:'+k));
 }),keys);
 assert.equal(same,true);
 await op('mode/edit');
 assert.equal((await selected()).length,1);
 await op('mode/object');
 assert.equal((await selected()).length,19);
 assert.deepEqual(errors,[]);
 console.log('Pass: assemblies, overrides, groups, linked prefabs, generators, active alignment, undo, reload');
}finally{await browser.close()}
