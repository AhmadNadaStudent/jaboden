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
  await p.screenshot({path:'work/priuk-'+name+'.png'});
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
  await p.click('[data-filter=TP]');
  assert.equal(await p.locator('#station-list button').count(),5);
  await p.fill('#station-query','Priok');
  await p.click('[data-value=p4]');
  await p.waitForURL(/line=priuk/);
  await shot('terminal');
  await p.click('#route-choice');
  await p.click('#whole-line');
  assert.equal(await p.locator('#stops li').count(),5);
  assert.match(await p.locator('#stops').innerText(),/lewat langsung/);
  await shot('timetable');
  await p.click('#select-route');
  await p.click('#drive');
  await p.keyboard.press('w');
  await p.waitForFunction(()=>window.inspectRun()?.speed>0);
  await shot('departure');
  const logic=await browser.newPage();
  await logic.route('**/port-logic',r=>r.fulfill({contentType:'text/html',body:'<title>TP</title>'}));
  await logic.goto(base+'/port-logic');
  const summary=await logic.evaluate(async()=>(await import('/scripts/check-priuk.ts')).checkPriuk());
  await logic.close();
  console.log(summary);
  assert.deepEqual(summary,[['TP01-TP02-TP03-TP05',32,1],['TP05-TP04-TP03-TP02-TP01',32,1]]);
  for(const [name,...args] of [['kpb',1,4,8,2,3],['ancol',2,4,14,1,0],['jis',3,0,16,2,15],['shed',4,0,12,1,1]]){
    await p.evaluate(args=>window.preview(...args),args);await shot(name);
  }
  await p.setViewportSize({width:390,height:844});
  await p.goto(base+'/?line=priuk&station=3&from=3&to=0');
  await p.locator('#drive:enabled').waitFor();
  assert.equal(await p.locator('#visit strong').innerText(),'JIS');
  await shot('jis-mobile');
  await p.click('#route-choice');
  await p.click('#reverse');
  await shot('timetable-mobile');
  await p.click('#select-route');
  await p.click('#drive');
  await shot('drive-mobile');
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
