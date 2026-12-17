import {chromium,devices} from 'playwright-core';
import assert from 'node:assert/strict';

// Run against vite preview, not the dev server.
const base=process.env.JABODEN_URL||'http://127.0.0.1:4173/';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
  const context=await browser.newContext({...devices['Pixel 5'],viewport:{width:844,height:390},deviceScaleFactor:1});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>{errors.push(e.message); console.error(e.message)});
  page.setDefaultTimeout(90000);
  await page.goto(base);
  await page.waitForFunction(()=>document.querySelector('#offline-status').textContent.includes('Siap dimainkan')&&navigator.serviceWorker.controller);
  const files=await page.evaluate(async()=>{
    const key=(await caches.keys()).find(k=>k.startsWith('jaboden-offline-'));
    return (await (await caches.open(key)).keys()).map(r=>r.url);
  });
  assert(files.length>375&&files.some(k=>k.endsWith('/index.html')));
  console.log('Cached',files.length);
  await page.locator('#settings-toggle').tap();
  await page.locator('#fullscreen').tap();
  await page.waitForFunction(()=>!!document.fullscreenElement);
  await page.locator('#fullscreen').tap();
  await page.waitForFunction(()=>!document.fullscreenElement);
  console.log('Fullscreen OK');
  for(const option of ['low','high','ultra','medium']){
    await page.locator('[data-quality='+option+']').tap();
    assert.equal(await page.locator('[data-quality='+option+']').getAttribute('aria-pressed'),'true');
  }
  await page.locator('[data-quality=low]').tap();
  await page.screenshot({path:'work/android-settings.jpg'});
  await context.setOffline(true);
  await Promise.all([page.waitForEvent('load'),page.locator('#apply-graphics').tap()]);
  await page.waitForFunction(()=>document.querySelector('#drive')?.disabled===false);
  assert.equal(await page.evaluate(()=>localStorage.getItem('jaboden.graphics.v1')),'low');
  const duration=await page.evaluate(async url=>{
    const response=await fetch(url);
    const ctx=new AudioContext();
    const buf=await ctx.decodeAudioData(await response.arrayBuffer());
    await ctx.close();
    return buf.duration;
  },files.find(k=>k.includes('auto-gap-')&&k.endsWith('.mp3')));
  assert(duration>1);
  await page.goto(new URL('?line=cikarang&station=13&from=13&to=15',base).href);
  await page.waitForSelector('#drive:enabled');
  assert.equal(await page.locator('.location strong').innerText(),'Manggarai');
  await page.locator('#map-toggle').tap();
  await page.waitForSelector('#atlas[open]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#atlas[open]',{state:'hidden'});
  await page.locator('#drive').tap();
  await page.waitForSelector('[data-mode=driving]');
  await page.waitForTimeout(1200);
  await page.screenshot({path:'work/android-offline.jpg'});
  assert.deepEqual(errors,[]);
  console.log('Offline drive, low graphics and PA OK',duration);
}finally{await browser.close()}
