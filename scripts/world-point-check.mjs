import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage({viewport:{width:1920,height:998}});
 page.on('pageerror',console.error);
 await page.addInitScript(()=>{
   const connect=AudioNode.prototype.connect;
   AudioNode.prototype.connect=function(dest,...args){
     if(dest===this.context.destination){window.meter=this.context.createAnalyser();connect.call(this,meter)}
     return connect.call(this,dest,...args);
   };
 });
 await page.route('**/__editor/**',r=>r.request().method()==='GET'?r.continue():r.fulfill({json:{ok:true}}));
 await page.route(/\/src\/worldEditor\.ts(\?.*)?$/,async r=>{
   const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('const sfxManager = createSfxManager','window.lab={kit,camera};const sfxManager = createSfxManager')});
 });
 await page.goto((process.env.JABODEN_URL||'http://127.0.0.1:5173')+'/world?edit=1&line=cikarang&x=5.9&y=-9.7&z=284.5&yaw=.54&pitch=-.66');
 await page.waitForFunction(()=>window.lab);await page.waitForTimeout(3500);
 const coords=await page.evaluate(async()=>{
   const {branches,worldBranch}=await import('/src/railBranches.ts');const key=[...branches.keys()].find(k=>k.includes('runningLeft 0:3609'));
   if(!key)throw Error([...branches.keys()].filter(k=>k.includes('runningLeft 0')).join(' '));
   const c=worldBranch(key);window.key=key;
   return [key,c.points,c.points.map(p=>{const v=lab.camera.position.clone().fromArray(p).project(lab.camera);return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2]}),[...branches.keys()].map(worldBranch).filter(v=>v.points.some(q=>Math.hypot(...q.map((x,i)=>x-c.points[0][i]))<.4)).map(v=>v.id)];
 });
 await page.mouse.click(...coords[2][1]);await page.mouse.click(...coords[2][0]);
 const read=()=>page.evaluate(()=>[lab.kit.curve()?.id,document.querySelector('[data-point]')?.value,lab.kit.curve()?.points[0],lab.kit.curve()?.handles[0]]);
 const before=await read();console.log(before);assert.equal(before[0],coords[0]);assert.equal(before[1],'0');
 const keys=async(...seq)=>{for(const k of seq)await page.keyboard.press(k);return read()};
 const moved=await keys('g','g','0','.','4','Enter');assert.notDeepEqual(moved[2],before[2]);
 const gap=await page.evaluate(async()=>{
   const {getOverrideStore}=await import('/src/overrides.ts');
   const peer=getOverrideStore().curves.find(c=>c.id==='lane:cikarang/36000.5:Jalur balik:36000.5:36108.5');
   return Math.min(...peer.points.map(p=>Math.hypot(...p.map((v,i)=>v-lab.kit.curve().points[0][i]))));
 });console.log('Join gap',gap);assert.ok(gap<.025);
 const rotated=await keys('r','1','5','Enter');assert.notDeepEqual(rotated[3],moved[3]);
 const scaled=await keys('s','0','.','5','Enter');assert.ok(Math.abs(Math.hypot(...scaled[3])/Math.hypot(...rotated[3])-.5)<.01);
 assert.deepEqual((await keys('g','x','1','Escape'))[2],scaled[2]);
 await page.waitForFunction(()=>{if(!window.meter)return false;const a=new Float32Array(meter.fftSize);meter.getFloatTimeDomainData(a);return a.some(v=>Math.abs(v)>.00001)});
 await page.locator('#ed-sound').click();await page.waitForFunction(()=>meter.context.state==='suspended');
 await page.locator('#ed-sound').click();await page.waitForFunction(()=>meter.context.state==='running');
 console.log('G G, R, S, cancel, nonzero world audio and mute passed');
}finally{await browser.close()}
