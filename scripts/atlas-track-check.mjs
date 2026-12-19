import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome'});
try{
 const p=await browser.newPage({viewport:{width:1200,height:800}}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/probe.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
 await p.goto((process.env.JABODEN_URL||'http://127.0.0.1:5173')+'/probe.html');
 await p.evaluate(async()=>{
  const doc=new DOMParser().parseFromString(await (await fetch('/')).text(),'text/html');
  document.body.replaceChildren(doc.querySelector('#atlas'),doc.querySelector('#atlas-confirm'));
  await import('/src/style.css');
  const l=await import('/src/line.ts'),a=await import('/src/atlas.ts'),d=await import('/src/dispatch.ts');
  l.selectLine(false);const atlas=a.createAtlas(()=>{},()=>{});
  const r=d.roads.find(r=>r.name==='Manggarai'&&r.dir===1&&r.line===false);
  window.mode=()=>d.mode(r);
  window.openMap=canVisit=>atlas.open({canVisit,z:0,offset:0,yaw:Math.PI,clock:'02:00',seconds:7200,here:l.stops[7]});
  window.openMap(true);
 });
 await p.click('#atlas-switches');
 const floors=p.locator('#atlas-floors');
 assert.equal(await floors.locator('[aria-pressed=true]').innerText(),'Atas');
 await floors.getByText('Bawah').click();
 assert.equal(await floors.locator('[aria-pressed=true]').innerText(),'Bawah');
 await floors.getByText('Atas').click();
 const box=await p.locator('#atlas-map').boundingBox();
 const click=async dx=>{
  const [x,y]=await p.evaluate(async dx=>{
   const {linePoint,sceneToMap}=await import('/src/geometry.ts'),{Vector2}=await import('/node_modules/three/build/three.module.js');
   const origin=linePoint(false,0),v=linePoint(false,-30);
   const delta=sceneToMap(new Vector2(v.x+dx/3.6,v.z)).sub(sceneToMap(new Vector2(origin.x,origin.z)));
   return delta.multiplyScalar(3.6).toArray();
  },dx);
  await p.mouse.click(box.x+box.width/2+x,box.y+box.height/2+y);
 };
 await click(-40);console.log(await p.locator('.atlas-info').innerText());
 if(process.env.ATLAS_CAPTURE)await p.screenshot({path:process.env.ATLAS_CAPTURE});
 assert.equal(await p.evaluate(()=>window.mode()),'branch');
 await click(0);assert.equal(await p.evaluate(()=>window.mode()),'main');
 await p.click('#atlas-reset');assert.equal(await p.evaluate(()=>window.mode()),'auto');
 await p.click('#atlas-close');await p.evaluate(()=>window.openMap(false));await click(-40);
 assert.match(await p.locator('#atlas-name').innerText(),/Terkunci/);assert.equal(await p.evaluate(()=>window.mode()),'auto');
 assert.deepEqual(errors,[]);console.log('Direct track selection, schedule reset and occupancy lock passed');
}finally{await browser.close()}
