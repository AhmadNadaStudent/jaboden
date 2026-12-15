import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
const p=await browser.newPage({viewport:{width:1216,height:690},reducedMotion:'reduce'});
p.setDefaultTimeout(19000);
const errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack?.slice(0,450))});
p.on('console',e=>{if(e.type()==='error'){console.log(e.text().slice(0,350));errors.push(e.text().slice(0,120))}});
const shot=async name=>{
  await p.waitForTimeout(220);
  if(['reverse','mobile-map','wide'].includes(name)){
    const rect=await p.locator('#route-map').boundingBox();
    assert.ok(rect&&Math.abs((rect.width-2)/(rect.height-2)-198/148)<.02,'Stretched map '+name);
  }
  await p.screenshot({path:'work/loop-'+name+'.png'});
  console.log(name);
};
try{
  await p.route(/\/src\/main\.ts(\?.*)?$/,async r=>{
    const response=await r.fetch();
    const source=(await response.text()).replace('function draw() {',`
      window.inspectRun=()=>run;
      window.preview=(origin,end,hour,camera,dist)=>{
        run=new Driving(origin,end,hour*3600);
        setDestination(run.finalStop.name);
        run.camera=camera;run.distance+=dist*run.direction;
        setMode("driving");yaw=0;pitch=-.17;draw();
      };
      function draw() {`);
    await r.fulfill({response,body:source});
  });
  await p.goto(base+'/');
  await p.locator('#drive:enabled').waitFor();
  await p.click('#visit');
  assert.equal(await p.locator('#station-list button').count(),58);
  await p.click('[data-filter=C]');
  assert.equal(await p.locator('#station-list button').count(),26);
  await shot('picker');
  await p.fill('#station-query','c26');
  await p.locator('#station-query').press('Enter');
  await p.waitForURL(/line=cikarang/);
  await shot('cikarang');
  await p.click('#route-choice');
  await shot('menu');
  await p.click('#reverse');
  assert.equal(await p.locator('#origin').inputValue(),'37');
  assert.equal(await p.locator('#end').inputValue(),'0');
  await p.click('#select-route');
  await p.click('#drive');
  await p.locator('#route-map').waitFor();
  await p.keyboard.press('w');
  await p.waitForFunction(()=>window.inspectRun()?.speed>0);
  await shot('reverse');
  const handle=async(id,level)=>{
    const rect=await p.locator(id).boundingBox();
    await p.mouse.click(rect.x+rect.width/2,rect.y+(1-level)*(rect.height-18)+9);
  };
  await handle('#power',1);
  await p.waitForFunction(()=>window.inspectRun().notch===5);
  await handle('#brake',.5);
  await p.waitForFunction(()=>window.inspectRun().notch===-4);
  await p.click('[data-control=KeyS]');
  await p.waitForFunction(()=>window.inspectRun().notch===0);
  console.log('Handles P5 / B4 / N passed');
  const logic=await browser.newPage();
  await logic.route('**/loop-logic',r=>r.fulfill({contentType:'text/html',body:'<title>Loop</title>'}));
  await logic.goto(base+'/loop-logic');
  const summary=await logic.evaluate(async()=>(await import('/scripts/check-loop.ts')).checkLoop());
  await logic.close();
  assert.deepEqual(summary,[[37,false,true],[38,true,true]]);
  console.log('Stop patterns, gates, geometry OK',summary);
  for(const [name,...args] of [['bekasi-east',32,37,17,2,0],['bekasi-west',5,37,8,1,0],['gate',0,37,11,1,238],['cpn',10,37,11,2,1800],['cpn-east',26,37,14,1,880],['station',13,37,10,2,4],['mri',13,37,10,1,0],['matraman',12,37,10,2,0],['canal',13,37,15,1,1760],['senen',21,37,17,1,861],['night',32,0,19,1,0]]){
    await p.evaluate(a=>window.preview(...a),args);await shot(name);
  }
  await p.goto(base+'/?line=cikarang&station=11&from=11&to=37');
  await p.locator('#drive:enabled').waitFor();
  await shot('jatinegara');
  await p.setViewportSize({width:390,height:844});
  await p.click('#visit');await shot('mobile');
  await p.fill('#station-query','Sudirman');
  await p.click('#station-list button');
  await p.click('#drive');
  await shot('mobile-map');
  await p.click('[data-control=KeyX]');
  await p.waitForFunction(()=>window.inspectRun().notch===-1);
  await p.setViewportSize({width:844,height:390});await shot('wide');
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
