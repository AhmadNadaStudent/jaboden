// Run against Vite. Exercise keyboard, pointer lock, cab and touch controls.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {mkdir} from 'node:fs/promises';
await mkdir('work',{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
const errors=[];
try{
  for(const mobile of [false,true]){
    const page=await browser.newPage({viewport:mobile?{width:780,height:380}:{width:1240,height:720},
      hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'});
    page.on('pageerror',err=>{console.log(err.message);errors.push(err.message)});
    await page.route(/\/src\/main\.ts(\?.*)?$/,async r=>{
      const response=await r.fetch();
      await r.fulfill({response,body:(await response.text()).replace('function draw() {',
        'window.tripState = () => [mode,run?.position,run?.clock,run?.speed,run?.notch]; function draw() {')});
    });
    await page.addInitScript(()=>{
      const original=CanvasRenderingContext2D.prototype.fillText;
      window.labels=new Map();
      CanvasRenderingContext2D.prototype.fillText=function(label,x,y,...args){
        if(this.canvas.id==='atlas-map')window.labels.set(label,{x:x+6,y});
        return original.call(this,label,x,y,...args);
      };
    });
    const station=async name=>{
      const position=await page.evaluate(label=>window.labels.get(label),name);
      assert.ok(position,name+' missing from map');
      const map=page.locator('#atlas-map');
      if(mobile)await map.tap({position});else await map.click({position});
    };
    const confirm=page.locator('#atlas-confirm[open]');
    const heldEscape=async()=>{
      await page.keyboard.down('Escape');await page.keyboard.down('Escape');
      await page.keyboard.up('Escape');
    };
    const shot=label=>page.screenshot({path:'work/atlas-'+label+'.jpg',quality:90});
    const state=()=>page.evaluate(()=>window.tripState());
    const key=k=>page.keyboard.press(k);
    const dialog=page.locator('#atlas[open]');
    const waitMap=()=>dialog.waitFor({timeout:8000});
    const closed=()=>dialog.waitFor({state:'hidden',timeout:5000});
    const scale=()=>page.locator('#atlas-scale').innerText();
    const data=page.waitForResponse(r=>r.url().endsWith('jabodetabek-map.json')&&r.ok());
    const url=process.env.JABODEN_URL||'http://127.0.0.1:5173';
    await page.goto(url+(mobile?'/?line=rangkas&station=0':'/'));
    await page.locator('#enter:enabled').waitFor();
    if(mobile)await page.tap('#map-toggle');else await key('m');
    await waitMap();await data;
    await page.waitForTimeout(190);
    await shot(mobile?'landscape':'desktop');
    const initial=await scale();
    if(!mobile){
      assert.equal(await page.locator('#atlas-name').innerText(),'Manggarai');
      await page.locator('#atlas-map').click({position:{x:620,y:326}});
      assert.match(await page.locator('#atlas-tag').innerText(),/stasiun/i);
      assert.equal(await confirm.locator('label').count(),2);
      await heldEscape();await waitMap();assert.equal(await confirm.count(),0);
      await station('Cikini');
      await page.click('#transfer-cancel');
      assert.equal(await page.locator('#visit').getAttribute('value'),'b7');
      await page.mouse.move(550,300);await page.mouse.down();await page.mouse.move(710,390,{steps:4});await page.mouse.up();
      await page.mouse.wheel(0,-510);
      await page.waitForFunction(s=>document.querySelector('#atlas-scale').innerText!==s,initial);
      await key('0');await shot('network');
      await key('Home');assert.equal(await scale(),initial);
      await key('m');await closed();
      await page.click('#enter');
      await page.waitForTimeout(250);
      await key('m');await waitMap();await heldEscape();await closed();
      await page.waitForTimeout(150);
      assert.equal((await state())[0],'walking');
      await key('m');await waitMap();await station('Cikini');
      await page.click('#transfer-go');await closed();
      assert.equal(await page.locator('#visit').getAttribute('value'),'b6');
      assert.equal((await state())[0],'walking');
      await key('m');await waitMap();await station('Manggarai');
      await shot('confirm');
      await confirm.getByText('Lin Cikarang').click();
      await page.click('#transfer-go');await closed();
      assert.equal(await page.locator('#visit').getAttribute('value'),'c13');
      assert.equal((await state())[0],'walking');
      await key('b');
    }else{
      const session=await page.context().newCDPSession(page);
      const fingers=(type,span)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:span?
        [{x:390-span,y:155},{x:390+span,y:155}]:[]});
      await fingers('touchStart',40);await fingers('touchMove',130);await fingers('touchEnd',0);
      await page.waitForFunction(s=>document.querySelector('#atlas-scale').innerText!==s,initial);
      await page.tap('#atlas-fit');
      await page.setViewportSize({width:390,height:844});
      await shot('portrait-fit');
      await page.tap('#atlas-locate');
      await shot('portrait');
      await station('Duri');await shot('transfer-touch');
      await confirm.getByText('Lin Tangerang').tap();await page.tap('#transfer-go');
      assert.equal(await page.locator('#visit').getAttribute('value'),'t0');
      await page.setViewportSize({width:780,height:380});
      await closed();await page.tap('#drive');
    }
    await page.locator('#route-map').waitFor();
    for(let i=0;i<6;i++)await key('w');
    await page.waitForFunction(()=>window.tripState()[3]>0,null,{timeout:18000});
    if(mobile)await page.tap('#route-map');else await page.click('#route-map');
    await waitMap();
    const before=await state();
    assert.equal(before[0],'driving');
    await shot(mobile?'touch':'cab');
    await station(mobile?'Duri':'Manggarai');
    assert.equal(await confirm.count(),0);
    await key('w');await key('x');await key('b');
    await page.waitForTimeout(220);
    assert.deepEqual(await state(),before);
    await page.click('#atlas-close');await closed();
    await key('Space');await closed();
    assert.equal(await page.evaluate(()=>document.activeElement===document.querySelector('#viewport canvas')),true);
    await page.waitForFunction(z=>window.tripState()[1]>z,before[1]);
    await key('m');await waitMap();await heldEscape();await closed();
    assert.equal((await state())[0],'driving');
    await key('Escape');assert.equal((await state())[0],'paused');
    await key('m');await waitMap();await heldEscape();await closed();
    assert.equal((await state())[0],'paused');
    await key('Escape');assert.equal((await state())[0],'driving');
    console.log(mobile?'touch':'desktop','PASS',before,await state());
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
