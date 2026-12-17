import {chromium,devices} from 'playwright-core';
import assert from 'node:assert/strict';

const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try {
  for(const mobile of [false,true]){
    const page=await browser.newPage({...(mobile?devices['Pixel 5']:{}),deviceScaleFactor:1,viewport:mobile?{width:390,height:844}:{width:1200,height:760}});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
    page.on('console',m=>{if(m.type()==='error'&&m.text().includes('THREE'))errors.push(m.text())});
    page.setDefaultTimeout(50000);
    await page.addInitScript(()=>{if(!localStorage.getItem('jaboden.graphics.v1'))localStorage.setItem('jaboden.graphics.v1','low')});
    const tap=s=>page.locator(s)[mobile?'tap':'click']();
    const pick=(key,n)=>page.selectOption('[data-effect='+key+']',String(n));
    const snap=async id=>{
      const bad=await page.evaluate(()=>Array.from(document.querySelectorAll('#settings-panel, #settings-panel [role=tabpanel]:not([hidden]), #settings-panel footer, #settings-panel button, #settings-panel select'))
        .filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+1).map(el=>el.id||el.innerText));
      await page.screenshot({path:'work/settings-'+id+'.jpg',quality:90});
      assert.deepEqual(bad,[]);
    };
    await page.goto(base);
    await page.waitForSelector('#drive:enabled');
    await tap('#settings-toggle');
    await tap('[data-quality=ultra]');
    await snap(mobile?'phone':'pc');
    await tap('#tab-effects');
    for(const [key,val] of Object.entries({ao:2,cascades:1,reflections:1,fog:1,target:4,occlusion:1,radius:4,msaa:2}))
      assert.equal(await page.inputValue('[data-effect='+key+']'),String(val));
    await pick('radius',2);
    await snap(mobile?'phone-advanced':'advanced');
    await tap('#restore-preset');
    assert.equal(await page.inputValue('[data-effect=radius]'),'4');
    await tap('#tab-audio');
    await tap('[data-pa=kondektur]');
    await tap('[data-conductor=pria]');
    await tap('#audio-mute');
    await snap(mobile?'phone-audio':'audio');
    if(!mobile)assert.ok(await page.locator('#audio-page').evaluate(el=>el.scrollHeight<=el.clientHeight));
    if(mobile){
      await page.setViewportSize({width:844,height:390});
      await tap('#tab-effects');
      await snap('landscape');
      await page.setViewportSize({width:320,height:568});
      await tap('#tab-screen');
      await snap('small');
    }
    await page.keyboard.press('Escape');
    await page.waitForSelector('#settings-panel',{state:'hidden'});
    await tap('#drive');
    if(!mobile){
      await page.keyboard.press('w');
      await page.waitForFunction(()=>parseInt(document.querySelector('#speed').textContent)>0);
    }
    await tap('#settings-toggle');
    const speed=await page.innerText('#speed');
    await page.keyboard.press('q');
    await page.waitForTimeout(650);
    assert.equal(await page.innerText('#speed'),speed);
    await tap('#tab-effects');
    assert.equal(await page.inputValue('[data-effect=radius]'),'0');
    await page.keyboard.press('m');
    assert.ok(await page.isHidden('#atlas'));
    await pick('radius',1);
    await pick('target',1);
    await snap(mobile?'cab-phone':'cab');
    await Promise.all([page.waitForEvent('load'),tap('#apply-graphics')]);
    await page.waitForSelector('#drive:enabled');
    await tap('#settings-toggle');
    await tap('#tab-effects');
    assert.equal(await page.inputValue('[data-effect=radius]'),'1');
    assert.equal(await page.inputValue('[data-effect=target]'),'1');
    await tap('#restore-preset');
    assert.equal(await page.inputValue('[data-effect=radius]'),'0');
    await tap('#settings-close');
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(mobile?'Android':'PC','OK');
  }
}finally{await browser.close()}
