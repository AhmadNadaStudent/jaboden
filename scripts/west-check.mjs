import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
  const p=await browser.newPage({viewport:{width:1220,height:710},reducedMotion:'reduce'});
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack?.slice(0,450))});
  p.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,280))});
  await p.route('**/west-logic',r=>r.fulfill({contentType:'text/html',body:'<title>Test</title>'}));
  await p.goto(base+'/west-logic');
  console.log(await p.evaluate(async()=>(await import('/scripts/check-west.ts')).checkWest()));
  if(!process.argv.includes('--logic')){
    const shot=async name=>p.screenshot({path:'work/west-'+name+'.jpg'});
    await p.goto(base+'/?line=rangkas&station=7');
    await p.locator('#drive:enabled').waitFor();
    assert.equal(await p.locator('#visit strong').innerText(),'Serpong');
    await shot('serpong');
    for(const [line,filter,n,index] of [['rangkas','R',20,10],['tangerang','T',11,7]]){
      if(filter==='T')await p.setViewportSize({width:390,height:844});
      await p.click('#visit');
      await p.click('[data-filter='+filter+']');
      assert.equal(await p.locator('#station-list button').count(),n);
      const fits=await p.locator('#line-filters').evaluate(e=>e.scrollWidth<=e.clientWidth+1);
      assert.ok(fits,'Filter overflow');
      await shot(line+'-picker');
      await p.click('[data-value='+line[0]+index+']');
      await p.waitForURL(new RegExp('line='+line));
      await p.click('#route-choice');
      await p.click(filter==='T'?'#reverse':'#whole-line');
      assert.equal(await p.locator('#stops li').count(),n);
      await shot(line+'-timetable');
      await p.click('#select-route');
      await shot(line+'-start');
      await p.click('#drive');
      await p.keyboard.press('w');
      await p.waitForTimeout(1400);
      await shot(line+'-drive');
      assert.ok(await p.locator('#route-map').isVisible());
      await p.keyboard.press('Escape');
      if(filter==='R'){
        await p.goto(base+'/');
        await p.locator('#drive:enabled').waitFor();
      }
    }
    // Return to the route dialog on a phone and change the line in place.
    await p.goto(base+'/?line=tangerang');
    await p.locator('#drive:enabled').waitFor();
    await p.click('#route-choice');
    await p.selectOption('#branch','rangkas');
    await p.click('#reverse');
    assert.equal(await p.locator('#origin').inputValue(),'19');
    await p.click('#select-route');
    assert.equal(await p.locator('#visit strong').innerText(),'Rangkasbitung');
    await shot('rk-back');
    await p.click('#route-choice');
    await p.selectOption('#branch','tangerang');
    await p.click('#whole-line');
    await p.click('#select-route');
    assert.equal(await p.locator('#visit strong').innerText(),'Duri');
    await shot('duri');
    assert.deepEqual(errors,[]);
  }
}finally{await browser.close()}
