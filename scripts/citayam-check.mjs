// Run against the Vite server. Read actual walk and train state from the
// rendered scene, leaving the production build free of debug globals.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {mkdir} from 'node:fs/promises';
const before=process.argv.includes('--before');
const dir='work/citayam-'+(before?'before':'after');
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
  const p=await browser.newPage({viewport:{width:1200,height:675},reducedMotion:'reduce'});
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
  await p.route(/\/src\/main\.ts(\?.*)?$/,async r=>{
    const response=await r.fetch();
    const body=(await response.text()).replace('function draw() {',`
      window.inspectCitayam = () => {
        const stop=stops[visit],dir=parkedDirection();
        const project=(x,z)=>camera.position.clone().set(x-trainX,0,0).applyMatrix4(pose(z));
        const front=marker(stop,dir);
        const positions=train.children.map(c=>camera.position.clone().set(trainX,0,0).applyMatrix4(c.matrix));
        return {code:stop.code,dir,walk:walkPos.y-stop.z,nose:front-stop.z,
          x:walkPos.x,track:dir===1?trainX:parallelX(front),carErrors:positions.map((pos,i)=>{
            const z=front-dir*(19.55/2+i*19.89);
            return pos.distanceTo(project(dir===1?trainX:parallelX(z),z));
          })};
      };
      function draw() {`);
    assert.ok(body.includes('inspectCitayam'));
    await r.fulfill({response,body});
  });
  for(const line of ['bogor','nambo']){
    for(const to of [23,0]){
      const key=line+(to===0?'-return':'');
      await p.goto((process.env.JABODEN_URL||'http://127.0.0.1:5173')+'/?line='+line+'&station=20&from=20&to='+to);
      await p.locator('#enter:enabled').waitFor();
      await p.screenshot({path:dir+'/'+key+'.jpg'});
      const state=await p.evaluate(()=>window.inspectCitayam());
      console.log(key,state.dir,state.walk,state.nose,Math.max(...state.carErrors));
      if(before)break;
      assert.equal(state.code,'B22');
      assert.equal(state.dir,Math.sign(to-20));
      assert.ok(state.walk<50&&state.walk> -165);
      assert.ok(Math.abs(state.track-state.x)>2.5&&Math.abs(state.track-state.x)<4.4);
      assert.equal(state.carErrors.length,8);
      assert.ok(Math.max(...state.carErrors)<.24);
      await p.click('#enter');
      // Move toward the nearest platform end, including the road side.
      await p.keyboard.down('Shift');
      await p.keyboard.down('s');
      await p.waitForTimeout(1900);
      await p.keyboard.up('s');
      await p.keyboard.up('Shift');
      const end=await p.evaluate(()=>window.inspectCitayam());
      assert.ok((end.walk-state.walk)*state.dir>0);
      assert.ok(end.walk<50&&end.walk> -165);
      await p.keyboard.press('Escape');
    }
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
