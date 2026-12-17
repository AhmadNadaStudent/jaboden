import {chromium,devices} from 'playwright-core';
import assert from 'node:assert/strict';

// Only fast-forward to the chosen test position. The native pause, arrival,
// platform and boarding actions are exercised through their public controls.
const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
  for(const mobile of [false,true]){
    const page=await browser.newPage(mobile?{...devices['Pixel 5'],deviceScaleFactor:1,viewport:{width:844,height:390}}:{viewport:{width:1024,height:576}});
    page.setDefaultTimeout(45000);
    const errors=[];
    page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)});
    await page.addInitScript(()=>localStorage.setItem('jaboden.graphics.v1','low'));
    await page.route(/\/src\/main\.ts(\?.*)?$/,async r=>{
      const response=await r.fetch();
      const source=(await response.text()).replace('function draw() {',`
        window.seek=([branch,a,b,seconds,off])=>{
          selectLine(branch);visit=from=a;to=b;arrival=undefined;stationLabel();
          run=new Driving(a,b,15*3600);
          run.distance=run.targetZ-noseZ+off;
          const index=run.next,name=run.target.name;
          run.tick(seconds);
          yaw=0;pitch=0;
          setMode('driving');draw();
          return {index,name,clock:run.clock,dir:run.direction,front:run.position};
        };
        window.inspectStop=()=>({mode,visit,from,to,worldClock,arrival,
          station:stops[visit].name,origin:run?.origin,dest:run?.end,
          eye:camera.position.toArray(),target:run?.next});
        function draw() {`);
      await r.fulfill({response,body:source});
    });
    await page.goto(base+'/');
    await page.waitForSelector('#drive:enabled');
    const action=selector=>mobile?page.locator(selector).tap():page.locator(selector).click();
    const pause=()=>mobile?action('#pause'):page.keyboard.press('Escape');
    const button=page.locator('#explore-stop');
    for(const [name,branch,a,b,wait,offset,final] of mobile?[
      ['mobile',false,7,10,8,1,false],
      ['mobile-end',true,22,23,5,0,true],
    ]:[
      ['away',false,6,10,1,-44,false],
      ['north',false,8,6,5,2,false],
      ['dwell','cikarang',13,17,26,0,false],
      ['terminal',false,1,0,5,-1,true],
      ['rangkas','rangkas',18,19,5,0,true],
      ['tangerang','tangerang',10,8,4,0,false],
      ['priuk','priuk',4,2,7,-2,false],
    ]){
      const expected=await page.evaluate(args=>window.seek(args),[branch,a,b,wait,offset]);
      if(!final)await pause();
      await page.waitForSelector('[data-mode=paused]');
      if(name==='away'){
        assert.ok(await button.isHidden());
        await action('#drive');
        continue;
      }
      await button.waitFor();
      assert.equal((await button.textContent()).trim(),final?'Lanjutkan eksplorasi':'Berhenti di sini');
      assert.ok((await page.locator('#scene-title').innerText()).includes(expected.name));
      if(['mobile','terminal','mobile-end'].includes(name))await page.screenshot({path:'work/stop-'+name+'.jpg'});
      await action('#explore-stop');
      await page.waitForSelector('[data-mode=walking]');
      const state=await page.evaluate(()=>window.inspectStop());
      assert.equal(state.visit,expected.index);
      assert.equal(state.from,expected.index);
      assert.equal(state.station,expected.name);
      assert.ok(Math.abs(state.worldClock-expected.clock)<4);
      assert.equal(state.arrival.dir,expected.dir);
      assert.equal(state.arrival.front,expected.front);
      assert.equal(Number(new URL(page.url()).searchParams.get('station')),state.visit);
      assert.notEqual(state.from,state.to);
      if(name==='north')assert.ok(state.eye[0]>11);
      if(['mobile','north','terminal'].includes(name))await page.screenshot({path:'work/stop-'+name+'-deck.jpg'});
      if(mobile)await action('#board');
      else await page.keyboard.press('b');
      await page.waitForSelector('[data-mode=driving]');
      const next=await page.evaluate(()=>window.inspectStop());
      assert.equal(next.origin,state.visit);
      assert.equal(next.dest,state.to);
      assert.equal(next.arrival,undefined);
      console.log(name,state.station,'->',next.dest);
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
}finally{await browser.close()}
