// Run with a dev server. Disable the animation loop only in this test page.
// A readback after each batch includes GPU work without measuring vsync.
import {chromium} from 'playwright-core';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu',...(process.platform==='win32'?['--use-angle=d3d11']:[])]});
const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
const result={browser:browser.version(),preset:'medium',viewport:[1280,720],samples:[]};
try{
 for(const world of [true,false]){
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
  await page.addInitScript(()=>localStorage.setItem('jaboden.graphics.v1','medium'));
  await page.route('**/__editor/**',r=>r.request().method()==='GET'?r.continue():r.abort());
  await page.route(world?/\/src\/world\.ts(\?.*)?$/:/\/src\/main\.ts(\?.*)?$/,async r=>{
    const response=await r.fetch();
    const body=(await response.text()).replaceAll(world?'requestAnimationFrame(step)':'requestAnimationFrame(animate)','0')
      .replace('function draw() {','window.testView={renderer,scene,camera,line,'+(world?'editor,':'')+'step(i){yaw=0.46769+.04*Math.sin(i/10);'+(world?'clock=25080;':'worldClock=25080;')+'draw()}}; function draw() {');
    await r.fulfill({response,body});
  });
  await page.goto(base+(world?'/world?line=cikarang&x=1279.4&y=-5.4&z=1647.5&yaw=.46769&pitch=-.33161&time=25080&zoom=1':'/?line=bogor&station=7&time=25080'));
  await page.waitForFunction(()=>window.testView&&document.querySelector('#world-load').hidden,null,{timeout:120000});
  await page.waitForTimeout(1800);
  for(const mode of world?['freecam','editor',...(process.env.BENCH_CURVES?['curves']:[])]:['simulator']){
    const sample=await page.evaluate(async mode=>{
      const {renderer:r,step,editor}=window.testView;
      if(editor)editor.setEnabled(mode!=='freecam');
      if(mode==='curves'){
        for(const k of ['rail','road','river','fence','trees','lamps'])document.querySelector('[data-curve-add="'+k+'"]').click();
      }
      const gl=r.getContext(),gpu=gl.getExtension('WEBGL_debug_renderer_info'),pixel=new Uint8Array(4);
      const sync=()=>gl.readPixels(1,1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      r.info.autoReset=false;
      for(let i=0;i<24;i++)step(i);
      sync();
      const rates=[],cpu=[],calls=[],triangles=[];
      for(let b=0;b<5;b++){
        const start=performance.now();
        for(let i=0;i<24;i++){
          r.info.reset();
          const t=performance.now();
          step(i);
          cpu.push(performance.now()-t);
          calls.push(r.info.render.calls);triangles.push(r.info.render.triangles);
        }
        sync();rates.push(+(24000/(performance.now()-start)).toFixed(2));
        await new Promise(done=>setTimeout(done,50));
      }
      const pct=(a,p=.5)=>+a.slice().sort((x,y)=>x-y)[Math.floor(a.length*p)].toFixed(2);
      return {mode,gpu:gpu?gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL):'',buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],
        fps:pct(rates),rates,cpuMs:[pct(cpu),pct(cpu,.95)],calls:pct(calls),triangles:pct(triangles),geometries:r.info.memory.geometries,gl:gl.getError()};
    },mode);
    console.log(sample);assert.equal(sample.gl,0);result.samples.push(sample);
  }
  assert.deepEqual(errors,[]);await page.close();
 }
 if(process.argv[2])await writeFile(process.argv[2],JSON.stringify(result,null,2)+'\n');
}finally{await browser.close()}
