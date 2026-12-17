import {chromium} from 'playwright-core';
import {strict as assert} from 'node:assert';

const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
  for(const quality of ['ultra','high','medium','low']){
    const p=await browser.newPage({viewport:{width:960,height:540}});
    p.setDefaultTimeout(100000);
    const errors=[];
    p.on('pageerror',err=>{errors.push(err.message);console.log(err.message)});
    p.on('console',m=>{if(m.type()==='error'||/GL_INVALID|GL_INVALID_OPERATION|WebGL: INVALID/.test(m.text())){
      console.log(m.text().slice(0,800));errors.push(m.text().slice(0,200));
    }});
    await p.addInitScript(q=>{
      localStorage.setItem('jaboden.graphics.v1',q);
      if(q==='low')localStorage.setItem('jaboden.graphics.effects.v1',JSON.stringify({base:q,options:{reflections:1,fog:1,ao:0,cascades:1,occlusion:1}}));
    },quality);
    // Deterministic camera poses, with actual GPU draws. Hooks live only in this test.
    await p.route(/\/src\/main\.ts(\?.*)?$/,async r=>{
      const response=await r.fetch();
      const src=(await response.text()).replaceAll('requestAnimationFrame(animate)','0')
        .replace('function draw() {','window.testScene={draw,renderer,film,line,scene,camera,angle:(hour)=>{worldClock=hour*3600;draw()}}; function draw() {');
      await r.fulfill({response,body:src});
    });
    await p.goto(base);
    await p.waitForSelector('#drive:enabled');
    const probe=await p.evaluate(async()=>{
      const {renderer,scene,line,camera}=window.testScene;
      const {graphics}=await import('/src/graphics.ts');
      const result={radii:graphics.radii,shadows:scene.children.filter(o=>o.isDirectionalLight).map(s=>s.shadow.map.width),tiers:line.root.userData.tiers};
      if(graphics.target){
        const cull=(await import('/src/occlusion.ts')).sceneryCulling();
        const active=()=>{let n=0;scene.traverseVisible(()=>n++);return n};
        const before=active();
        result.hidden=cull.hide(scene,camera,800);
        cull.restore();
        if(before!==active())throw Error('Culling state leaked');
        let layers=0;
        scene.traverseVisible(o=>{if(o.layers.isEnabled(28))layers++});
        if(!layers)throw Error('Missing reflection surfaces');
        result.reflectors=layers;
      }
      result.gl=renderer.getContext().getError();
      return result;
    });
    console.log(quality,probe);
    assert.equal(probe.gl,0);
    assert.equal(probe.radii[0],{low:175,medium:300,high:500,ultra:5350}[quality]);
    assert.equal(probe.shadows.length,['ultra','low'].includes(quality)?3:1);
    const shot=name=>p.screenshot({path:'work/render-'+name+'.jpg',quality:94});
    await shot(quality);
    if(quality==='ultra')assert.ok(probe.reflectors>0);
    if(quality==='ultra'){
      const levels=await p.evaluate(async()=>{
        const {fogAt}=await import('/src/optics.ts');
        return [0,2,5,6,7,12,17,23.99,29].map(hour=>fogAt(hour*3600));
      });
      assert.deepEqual(levels.slice(4),[0,0,0,0,1]);
      assert.ok(levels[0]===0&&levels[1]>0&&levels[1]<levels[2]&&levels[2]===1&&levels[3]>0&&levels[3]<1);
      await p.evaluate(()=>window.testScene.angle(5));
      await shot('dawn');
      await p.evaluate(()=>window.testScene.angle(12));
      await shot('noon');
      await p.evaluate(()=>window.testScene.angle(20));
      await shot('night');
      await p.evaluate(()=>window.testScene.angle(17));
      await p.locator('#drive').click();
      await p.evaluate(()=>window.testScene.draw());
      await shot('cab');
      await p.keyboard.press('2');
      await p.evaluate(()=>window.testScene.draw());
      await shot('exterior');
      const sizes=await p.evaluate(()=>{
        const {film,renderer}=window.testScene;
        const sizes=[renderer.domElement.width];
        for(let i=1;i<=40;i++)film.frameBudget(i*50,true);
        sizes.push(renderer.domElement.width);
        window.testScene.draw();
        if(renderer.getContext().getError())throw Error('Resize down');
        for(let i=1;i<=1100;i++)film.frameBudget(2000+i*12,true);
        sizes.push(renderer.domElement.width);
        window.testScene.draw();
        if(renderer.getContext().getError())throw Error('Resize up');
        return sizes;
      });
      console.log('Dynamic resolution',sizes);
      assert.ok(sizes[0]>sizes[1]&&sizes[2]===sizes[0]);
    }
    assert.deepEqual(errors,[]);
    await p.close();
  }
}finally{await browser.close()}
