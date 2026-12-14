import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),args:['--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
p.setDefaultTimeout(18000);
const err=[];
p.on('pageerror',e=>{err.push(e.message);console.log(e.message)});
p.on('console',e=>{if(e.type()==='error')console.log(e.text().slice(0,360))});
const snap=async name=>{
 await p.screenshot({path:'work/touch-'+name+'.png'});
 console.log(name);
};
const cdp=await p.context().newCDPSession(p);
async function touch(type,...points){
 await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({x,y,id}))});
}
try{
 await p.route(/\/src\/main\.ts(\?.*)?$/,async r=>{
   const response=await r.fetch();
   const body=(await response.text()).replace('function draw() {',`
   window.stamp=Math.random();
   window.state=()=>({mode,zoom:camera.zoom,yaw,axis:stick.axis.toArray(),cam:run?.camera,rear:run?.rear,branch:isNambo,end:stops[23].name});
   window.spot=(meters,cam=1,inv=false,zoom=1)=>{
     run=new Driving(inv?21:meters>3650?21:20,inv?0:23,12*3600);
     run.distance=stops[20].z+meters-7;
     run.camera=cam;run.speed=0;
     yaw=0;pitch=-.13;
     camera.zoom=zoom;resize();draw();
   };
   function draw() {`);
   await r.fulfill({response,body});
 });
 await p.goto(process.env.JABODEN_URL||'http://127.0.0.1:5173/');
 await p.locator('#drive:enabled').waitFor();
 await p.evaluate(()=>{
   window.events=[];
   for(const type of ['pointerdown','pointerup','click'])document.addEventListener(type,e=>{
     const target=e.target.closest('button');
     if(target)window.events.push(type+' '+(target.dataset.control||target.id)+' '+e.pointerType);
   },true);
 });
 const stamp=await p.evaluate(()=>window.stamp);
 await p.locator('#enter').tap();
 const rect=await p.locator('.movement-pad').boundingBox();
 const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
 await touch('touchStart',[x,y]);
 await touch('touchMove',[x+21,y-31]);
 await p.waitForFunction(()=>window.state().axis[0]>.2);
 await snap('analog');
 await touch('touchEnd');
 await p.waitForFunction(()=>window.state().axis[0]===0);
 await p.locator('#board').tap();
 await snap('portrait');
 for(const [id,notch] of [['power','P5'],['brake','B8']]){
   const box=await p.locator('#'+id).boundingBox();
   const x=box.x+box.width/2;
   await touch('touchStart',[x,box.y+box.height-8]);
   await touch('touchMove',[x,box.y+box.height*.5]);await touch('touchMove',[x,box.y+6]);
   await touch('touchEnd');
   await p.waitForFunction(n=>document.querySelector('#notch').textContent===n,notch);
 }
 await p.locator('[data-control=KeyS]').tap();
 await p.waitForFunction(()=>document.querySelector('#notch').textContent==='N');
 console.log('Touch P5, B8, neutral OK');
 await p.locator('[data-control=Digit2]').tap();
 await p.waitForFunction(()=>window.state().cam===2);
 await touch('touchStart',[133,311],[219,311]);
 await touch('touchMove',[120,311],[237,311]);
 await touch('touchMove',[100,311],[254,311]);
 await p.waitForFunction(()=>window.state().zoom>1.3);
 await touch('touchEnd');
 console.log('pinch OK');
 await touch('touchStart',[195,412]);
 await touch('touchMove',[232,412]);
 await touch('touchMove',[294,412]);
 await p.waitForFunction(()=>Math.abs(window.state().yaw)>.1);
 await touch('touchEnd');
 console.log('orbit OK');
 await p.locator('[data-control=Digit2]').tap();
 await p.waitForFunction(()=>window.state().rear&&window.state().zoom===1);
 await p.setViewportSize({width:844,height:390});
 await snap('rear');
 await p.locator('[data-control=Digit2]').tap();
 await p.locator('[data-control=Digit2]').tap();
 await p.waitForFunction(()=>window.state().rear);
 await p.locator('[data-control=KeyW]').tap();
 await p.waitForFunction(()=>document.querySelector('#notch').textContent==='P1');
 await p.mouse.move(420,185);await p.mouse.wheel(0,-170);
 await p.waitForFunction(()=>window.state().zoom>1.1);
 await p.keyboard.press('0');
 await p.waitForFunction(()=>window.state().zoom===1);
 await p.locator('#pause').tap();
 await p.locator('#enter').tap();
 await p.locator('#pause').tap();
 await p.locator('#visit').tap();
 await p.locator('#station-list [data-value="n21"]').tap();
 await p.waitForFunction(()=>window.state().end==='Nambo');
 assert.equal(await p.evaluate(()=>window.stamp),stamp);
 await p.locator('#visit').tap();
 await p.locator('#station-list [data-value="b21"]').tap();
 await p.waitForFunction(()=>window.state().end==='Bogor');
 assert.equal(await p.evaluate(()=>window.stamp),stamp);
 await p.locator('#route-choice').tap();
 await p.locator('#branch').selectOption('nambo');
 await p.locator('#choose-origin').tap();
 await p.locator('#station-list [data-value="20"]').tap();
 await p.locator('#choose-end').tap();
 await p.locator('#station-list [data-value="23"]').tap();
 await p.locator('#select-route').tap();
 assert.equal(await p.evaluate(()=>window.stamp),stamp);
 await p.locator('#drive').tap();
 await p.setViewportSize({width:960,height:510});
 await p.evaluate(()=>window.spot(322,1,false,1.6));await snap('fork');
 await p.evaluate(()=>window.spot(520,2));await snap('fork-back');
 await p.evaluate(()=>window.spot(39,1,false,1.3));await snap('citayam');
 await p.evaluate(()=>window.spot(3716,1,false,1.36));await snap('gate');
 await p.evaluate(()=>window.spot(413,1,true,1.25));await snap('reverse');
 assert.deepEqual(err,[]);
 console.log('PASS Android, analog, pinch/scroll, rear, Bogor-Nambo, gate');
}catch(e){
 console.log('Last state',await p.evaluate(()=>[window.state?.(),window.events]));
 throw e;
}finally{await browser.close()}
