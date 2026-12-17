import {chromium,devices} from 'playwright-core';
import assert from 'node:assert/strict';

const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
  for(const mobile of [false,true]){
    const width=mobile?844:1024;
    const p=await browser.newPage({...(mobile?devices['Pixel 5']:{}),deviceScaleFactor:1,
      viewport:{width,height:mobile?390:576}});
    const errors=[];
    p.on('pageerror',err=>{console.error(err.message);errors.push(err.message)});
    p.setDefaultTimeout(45000);
    await p.addInitScript(()=>localStorage.setItem('jaboden.graphics.v1','low'));
    const hit=id=>mobile?p.locator(id).tap():p.locator(id).click();
    await p.goto(base+'/');
    await p.waitForSelector('#drive:enabled');
    const badge=p.locator('#fps');
    assert.ok(await badge.isHidden());
    await hit('#settings-toggle');
    await hit('#show-fps');
    assert.equal(await p.evaluate(()=>localStorage.getItem('jaboden.fps.v1')),'1');
    await p.reload();
    await p.waitForSelector('#enter:enabled');
    await hit('#enter');
    await p.waitForSelector('[data-mode=walking]');
    await p.keyboard.down('KeyW');
    await p.waitForFunction(()=>/^[1-9]\d* FPS$/.test(document.querySelector('#fps').textContent));
    await p.keyboard.up('KeyW');
    const walk=await badge.boundingBox();
    assert.ok(walk.x>width*.75&&walk.y<60,JSON.stringify(walk));
    await p.screenshot({path:'work/fps-walk-'+width+'.jpg'});
    if(mobile)await hit('#board');else await p.keyboard.press('b');
    await p.waitForSelector('[data-mode=driving]');
    await p.keyboard.press('w');
    for(const w of mobile?[844,390]:[1024]){
      if(w!==width)await p.setViewportSize({width:w,height:844});
      await p.waitForFunction(()=>/^[1-9]\d* FPS$/.test(document.querySelector('#fps').textContent));
      await p.waitForTimeout(220);
      const a=await badge.boundingBox(),b=await p.locator('#settings-toggle').boundingBox();
      const hud=await p.locator('.readout').boundingBox();
      console.log(w,await badge.innerText(),a,b,hud);
      assert.ok(a.x+a.width<b.x&&Math.abs(a.y+a.height/2-b.y-b.height/2)<3);
      assert.ok(a.x>hud.x+hud.width||a.y>=hud.y+hud.height);
      await p.screenshot({path:'work/fps-cab-'+w+'.jpg'});
    }
    await hit('#settings-toggle');
    await hit('#show-fps');
    assert.ok(await badge.isHidden());
    assert.deepEqual(errors,[]);
    await p.close();
  }
}finally{await browser.close()}
