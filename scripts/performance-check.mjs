// Run against the dev server. Measure the same busy Manggarai view after
// warmup, independent of display refresh, with real GPU fences per batch.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';

const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu',...(process.platform==='win32'?['--use-angle=d3d11']:[])]});
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))});
  await page.addInitScript(()=>localStorage.setItem('jaboden.graphics.v1','ultra'));
  await page.route(/\/src\/main\.ts(\?.*)?$/,async route=>{
    const response=await route.fetch();
    const body=(await response.text()).replaceAll('requestAnimationFrame(animate)','0')
      .replace('function draw() {',`
        window.benchmark={renderer,scene,draw,train,line,camera,
          view(t,angle){worldClock=t;yaw=angle;draw()}};
        function draw() {`);
    await route.fulfill({response,body});
  });
  await page.goto(process.env.JABODEN_URL||'http://127.0.0.1:5173/');
  await page.waitForFunction(()=>window.benchmark&&!document.querySelector('#drive').disabled&&
    document.querySelector('#world-load').hidden,null,{timeout:180000});
  const run=async mode=>page.evaluate(async mode=>{
    const {renderer:r,scene,view,train,line}=window.benchmark;
    const gl=r.getContext(),pixel=new Uint8Array(4);
    const sync=()=>gl.readPixels(1,1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    const lights=scene.children.filter(l=>l.isDirectionalLight);
    const passes=lights.map(()=>0);
    const orig=r.renderBufferDirect;
    const draws=[],times=[],calls=[],triangles=[];
    r.info.autoReset=false;
    const step=i=>view(61260+i*.025,.018+.025*Math.sin(i/15));
    for(let i=0;i<32;i++)step(i);
    sync();
    for(let j=0;j<4;j++){
      const start=performance.now();
      for(let i=0;i<32;i++){
        r.info.reset();
        const t=performance.now();
        step(j*32+i);
        times.push(performance.now()-t);
        calls.push(r.info.render.calls);triangles.push(r.info.render.triangles);
      }
      sync();draws.push(32000/(performance.now()-start));
      await new Promise(done=>setTimeout(done,30));
    }
    // Count shadow passes separately so instrumentation cannot bias timings.
    const touched=new Set();
    r.renderBufferDirect=function(camera,...args){
      touched.add(camera);
      return orig.call(this,camera,...args);
    };
    for(let i=0;i<24;i++){
      touched.clear();step(i+128);
      lights.forEach((l,k)=>{if(touched.has(l.shadow.camera))passes[k]++});
    }
    r.renderBufferDirect=orig;
    let boards=0,rigid=0;
    scene.traverse(node=>{if(node.name==='Papan peron'&&node.isBatchedMesh)boards++});
    train.traverse(node=>{if(node.userData.carSlots)rigid++});
    const pct=(a,p)=>a.sort((x,y)=>x-y)[Math.floor(a.length*p)];
    return {mode,viewport:[gl.drawingBufferWidth,gl.drawingBufferHeight],
      fps:draws.map(Math.round),cpuMs:[pct(times,.5),pct(times,.95)].map(v=>+v.toFixed(2)),
      medianCalls:pct(calls,.5),medianTriangles:pct(triangles,.5),passes,
      multiDraw:r.extensions.has('WEBGL_multi_draw'),boards,rigid,tiers:line.root.userData.tiers,gl:gl.getError()};
  },mode);
  const platform=await run('Manggarai');
  console.log(platform);
  assert.ok(platform.rigid>0);
  if(platform.multiDraw)assert.ok(platform.boards>0);
  assert.equal(platform.gl,0);
  assert.deepEqual(platform.passes,[24,4,1]);
  await page.click('#drive');
  const cab=await run('Kabin');
  console.log(cab);
  assert.equal(cab.gl,0);
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
