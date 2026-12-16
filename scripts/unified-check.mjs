import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
await mkdir('work',{recursive:true});
const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
const browser=await chromium.launch({channel:'chrome',timeout:120000,args:['--enable-unsafe-swiftshader']});
const errors=[];
try{
  for(const mobile of [false,true]){
    const p=await browser.newPage({viewport:mobile?{width:780,height:390}:{width:1200,height:675},
      hasTouch:mobile,isMobile:mobile,deviceScaleFactor:mobile?1.5:1});
    p.on('pageerror',e=>{console.error(e);errors.push(e.message)});
    await p.route(/\/src\/main\.ts(\?.*)?$/,async r=>{
      const response=await r.fetch();
      const body=(await response.text()).replace('function draw() {',`
        window.renderNow=draw;
        window.moveTo=visitStation;
        window.clockNow=()=>run?.clock??worldClock;
        window.setNow=t=>{worldClock=t;draw()};
        window.stats=()=>({
          track:line.root.userData,traffic:fleet.root.userData,
          blocks:line.root.children.filter(x=>x.userData.physical).map(x=>[x.userData.physical,x.uuid]),
          memory:{...renderer.info.memory},active:currentLine(),clock:worldClock
        });
        window.hubView=(x,y,z,tx,ty,tz)=>{
          camera.position.set(x,y,z);camera.lookAt(tx,ty,tz);
          line.update(0,camera.position);showManggarai(camera.position);
          fleet.update(camera.position,fleet.sample(worldClock));
          renderer.shadowMap.needsUpdate=true;
          film.draw(0,false,0,0);
          return renderer.domElement.toDataURL('image/jpeg',.92);
        };
        function draw() {`);
      await r.fulfill({response,body});
    });
    p.setDefaultTimeout(120000);
    await p.goto(base+'/?line=bogor&station=7&from=7&to=8&time=61200',{waitUntil:'commit'});
    await p.waitForSelector('#drive:enabled').catch(async error=>{
      console.error((await p.locator('body').innerText()).slice(0,400));
      throw error;
    });
    await p.screenshot({path:'work/unified-after-'+mobile+'.jpg'});
    const times=await p.evaluate(async()=>{
      const g=document.querySelector('#viewport canvas').getContext('webgl2'),a=[];
      const pix=new Uint8Array(4);
      for(let i=0;i<17;i++){
        await new Promise(requestAnimationFrame);
        const s=performance.now();
        window.renderNow();g.readPixels(1,1,1,1,g.RGBA,g.UNSIGNED_BYTE,pix);
        if(i>3)a.push(+(performance.now()-s).toFixed(1));
      }
      return a.sort((a,b)=>a-b);
    });
    console.log(mobile?'Touch':'Desktop','Median render+readback',times[6],'ms',times);
    const snap=()=>p.evaluate(()=>window.stats());
    const move=async(line,i)=>p.evaluate(([line,i])=>window.moveTo(line,i),[line,i]);
    await p.evaluate(()=>window.setNow(23245));
    const a=await snap();
    console.log('Manggarai',a.track,a.traffic,a.memory);
    assert.ok(a.track.tiers.every(n=>n>0));
    assert.equal(a.blocks.length,new Set(a.blocks.map(b=>b[0])).size);
    for(const id of ['KA 1161','KA 5028','KA 26','KA 813'])assert.ok(a.traffic.visible.includes(id),id);
    await move('cikarang',13);
    const b=await snap(),ids=new Map(a.blocks);
    assert.equal(b.clock,a.clock);
    assert.equal(b.active,'cikarang');
    for(const id of ['KA 1161','KA 26','KA 813'])assert.ok(b.traffic.visible.includes(id),id);
    assert.ok(b.blocks.filter(([k,v])=>ids.get(k)===v).length>=a.blocks.length*.80);
    if(!mobile){
      for(const [key,args] of Object.entries({
        levels:[-72,25,132,7,0,-74],ground:[-8,-12,19,-20,-12,-60],
        north:[57,34,-477,7,-10,-101],south:[-59,32,396,4,-9,22],
      })){
        const data=await p.evaluate(args=>window.hubView(...args),args);
        await writeFile('work/unified-'+key+'.jpg',Buffer.from(data.split(',')[1],'base64'));
      }
      const samples=[];
      for(let j=0;j<2;j++){
        for(const [id,i] of [['priuk',0],['priuk',1],['rangkas',0],['tangerang',0],[true,22],[false,21],['cikarang',26],['cikarang',31],[false,7]]){
          await move(id,i);
          const state=await snap();
          assert.equal(state.clock,a.clock);
          assert.ok(state.track.cached<=16);
          assert.ok(state.track.lines.length>0,id+' '+i);
          if(!j)await p.screenshot({path:'work/unified-'+id+i+'.jpg'});
        }
        samples.push((await snap()).memory);
      }
      console.log('Memory after repeated circuit',samples);
      assert.ok(samples[1].textures<=samples[0].textures+12);
    }
    await p.click('#drive');
    await p.waitForSelector('[data-mode=driving]');
    const now=await p.evaluate(()=>window.clockNow());
    assert.ok(now>=23245&&now<23255);
    await p.close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
