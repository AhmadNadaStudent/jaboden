import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
await mkdir('work',{recursive:true});
const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
const errors=[];
try{
  const page=await browser.newPage({viewport:{width:1080,height:600},reducedMotion:'reduce'});
  page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
  page.on('console',msg=>{if(msg.type()==='error')console.error(msg.text().slice(0,200))});
  await page.route(/\/src\/main\.ts(\?.*)?$/,async r=>{
    const response=await r.fetch();
    await r.fulfill({response,body:(await response.text()).replace('function draw() {',
      'window.checkRide=()=>run;window.refreshHUD=draw;window.walkState=()=>[worldClock,walkPos.y,yaw];function draw() {')});
  });
  await page.route(/\/src\/world\.ts(\?.*)?$/,async r=>{
    const response=await r.fetch();
    await r.fulfill({response,body:(await response.text()).replace('function draw() {',
      `window.viewAngle=()=>yaw;
       window.flight=(id,i,dist)=>{
         const path=corridor(id);
         trackFocus=false;altitude=98;pitch=-.61;
         p.copy(path.at(path.stops[i].z+dist));draw();
         return {focusLine,clock,position:camera.position.toArray(),
            ids:line.root.children.filter(x=>x.userData.physical).map(x=>x.uuid)};
       };
       function draw() {`)});
  });
  const shot=name=>page.screenshot({path:'work/review-'+name+'.jpg',quality:90});
  await page.goto(base+'/world?line=cikarang&station=15&time=61200');
  await page.locator('#world-panel strong').waitFor();
  await page.waitForTimeout(600);await shot('world');
  const pan=async()=>{
    const angle=await page.evaluate(()=>window.viewAngle());
    await page.mouse.move(517,340);
    await page.mouse.move(597,340);
    await page.waitForFunction(a=>window.viewAngle()!==a,angle);
  };
  await pan();
  await page.mouse.click(540,300);
  await page.waitForFunction(()=>document.pointerLockElement===document.querySelector('#viewport canvas'));
  await pan();
  const before=await page.locator('#world-panel small').innerText();
  await page.keyboard.down('e');await page.waitForTimeout(600);await page.keyboard.up('e');
  await page.waitForFunction(b=>document.querySelector('#world-panel small').innerText!==b,before);
  await page.keyboard.press('m');
  await page.waitForFunction(()=>!document.pointerLockElement);
  const heading=await page.evaluate(()=>window.viewAngle());
  await page.mouse.move(372,244);
  assert.equal(await page.evaluate(()=>window.viewAngle()),heading);
  await page.click('#atlas-trains');await shot('services');
  assert.match(await page.locator('#atlas-name').innerText(),/\d+ KA aktif/);
  await page.click('#atlas-fit');await shot('network');
  console.log(await page.locator('#atlas-name').innerText());
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.querySelector('#atlas').open);
  await pan();
  console.log('Freecam hover, pointer lock, map release and resume passed');
  const flight=await page.evaluate(()=>{
    const result=[];
    for(let d=930;d>0;d-=55)result.push(window.flight(false,7,d));
    for(let d=-150;d<1100;d+=55)result.push(window.flight('cikarang',13,d));
    return result;
  });
  assert.equal(flight[0].focusLine,false);
  assert.equal(flight.at(-1).focusLine,'cikarang');
  for(let i=1;i<flight.length;i++){
    const prev=flight[i-1],next=flight[i];
    assert.ok(next.clock>=prev.clock);
    assert.ok(Math.hypot(...next.position.map((v,j)=>v-prev.position[j]))<91);
    assert.ok(next.ids.some(id=>prev.ids.includes(id)),'Unnecessary scene reset');
  }
  console.log('Freecam across Tebet – Manggarai – Sudirman passed');
  await page.goto(base+'/?line=cikarang&station=15&from=15&to=18&time=61200');
  await page.click('#drive:enabled');
  await page.waitForFunction(()=>window.checkRide?.());
  const info=await page.evaluate(async()=>{
    const {scheduledTrains}=await import('/src/network.ts');
    const {scheduledExpress}=await import('/src/intercity.ts');
    let active=0,express=0,max=0,bad=0;
    for(let t=0;t<86400;t+=60){
      const services=scheduledExpress(t);
      express+=services.length;
      for(const s of services){
        if(s.limit>0&&s.speed*3.6>s.limit+.001)bad++;
        max=Math.max(max,s.speed*3.6);
      }
      if(t%600===0){
        const current=scheduledTrains(t);
        if(current.some(x=>!Number.isFinite(x.p.x+x.p.y+x.speed)))throw Error('Invalid map train');
        if(new Set(current.map(x=>x.id)).size!==current.length)throw Error('Duplicate map train');
        active+=current.length;
      }
    }
    const run=window.checkRide();
    const widths=[0,9,10,99,100].map(k=>{
      run.speed=k/3.6;window.refreshHUD();
      return document.querySelector('.readout').offsetWidth;
    });
    run.speed=0;
    return {active,express,max,bad,widths};
  });
  console.log(info);
  assert.equal(new Set(info.widths).size,1);
  assert.equal(info.bad,0);
  const pedal=page.locator('[data-control=Space]');
  await page.keyboard.down('Space');
  assert.equal(await pedal.getAttribute('aria-pressed'),'true');
  await shot('pedal');
  await page.keyboard.up('Space');
  assert.equal(await pedal.getAttribute('aria-pressed'),'false');
  await page.waitForFunction(()=>!document.querySelector('[data-control=Space]').classList.contains('ack'));
  await pedal.click();
  assert.equal(await pedal.evaluate(el=>el.classList.contains('ack')),true);
  await page.keyboard.press('b');await shot('leave');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.querySelector('[data-mode=driving]')&&!document.querySelector('#leave-cab').open);
  await page.evaluate(async()=>{
    const line=await import('/src/line.ts');
    const r=window.checkRide();r.distance=line.dukuhOrigin+823-line.noseZ;r.speed=0;
    window.refreshHUD();
  });
  await page.waitForTimeout(400);await shot('karet');
  await page.setViewportSize({width:390,height:844});
  await shot('phone');
  await page.setViewportSize({width:780,height:380});await shot('landscape');
  await page.keyboard.press('b');
  await page.click('#leave-cab button[value=leave]');
  await page.waitForFunction(()=>document.querySelector('[data-mode=walking]'));
  for(const shift of [null,'ShiftLeft','ShiftRight']){
    if(shift)await page.keyboard.down(shift);
    await page.keyboard.down('w');
    const [t,z,yaw]=await page.evaluate(()=>window.walkState());
    await page.waitForFunction(start=>window.walkState()[0]-start>.19,t);
    const [end,at]=await page.evaluate(()=>window.walkState());
    await page.keyboard.up('w');
    if(shift)await page.keyboard.up(shift);
    const speed=(z-at)/Math.cos(yaw)/(end-t);
    console.log(shift??'walking',speed.toFixed(2));
    assert.ok(Math.abs(speed-(shift?8.4:2.65))<.001);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
