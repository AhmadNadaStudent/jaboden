import {chromium} from 'playwright-core';
import {writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';

const label=process.argv.includes('--before')?'before-':'';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1120,height:630},reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
try{
  await mkdir('work',{recursive:true});
  // Read the actual WebGL frame in the station's local coordinate system.
  await page.route(/\/src\/main\.ts(\?.*)?$/,async request=>{
    const response=await request.fetch();
    const source=(await response.text()).replace('function draw() {',`
      window.mri=(args,cpn)=>{
        const z=cpn||stops[visit].z;
        line.update(z);
        if(cpn)train.visible=false;
        const view=(x,y,d)=>camera.position.clone().set(x-trainX,y,0).applyMatrix4(pose(z+d));
        camera.fov=args[6]||63;
        camera.updateProjectionMatrix();
        camera.position.copy(view(...args));
        camera.lookAt(view(...args.slice(3)));
        renderer.shadowMap.needsUpdate=true;
        film.draw(0,false,z,0);
        return renderer.domElement.toDataURL('image/png');
      };
      function draw() {`);
    await request.fulfill({response,body:source});
  });
  async function visit(line,station,end,views){
    await page.goto((process.env.JABODEN_URL||'http://127.0.0.1:5173')+'/?line='+line+'&station='+station+'&from='+station+'&to='+end+'&time=36000');
    await page.locator('#drive:enabled').waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({path:'work/mri-'+label+line+'.png'});
    for(const [name,args] of Object.entries(views)){
      const frame=await page.evaluate(async ([args,name])=>{
        const {depotSites}=await import('/src/line.ts');
        return window.mri(args,name.startsWith('depot')?depotSites[name.endsWith('2')?1:0].z:null);
      },[args,name]);
      assert.ok(frame.length>40000,name);
      await writeFile('work/mri-'+label+name+'.png',Buffer.from(frame.split(',')[1],'base64'));
      console.log(name);
    }
  }
  await visit('cikarang',13,14,{
    approach:[26,25,-288,6,10,-126,51], ground:[2.3,1.6,41,6,2,-12],
    viaduct:[10,16,-250,9,15,-153,53], east:[58,15,-120,7,8,-65],
    west:[-25,23,176,6,9,0,49], beams:[12.6,1.6,-23,5,3,-94],
    hall:[5,9.62,-22,17,9.83,-59],roof:[31,32,-197,12,15,-46,51],
    entry:[5.55,2,-267,5.55,2,-132,63], north:[5.55,2,236,5.55,3,45,62],
    depotYard:[-51,17,-164,-13,1,-45,51], depot:[6,10,58,-23,2,-7,58],depot2:[10,5,-125,27,2,-48,58]
  });
  await visit('bogor',7,8,{stairs:[2.78,1.6,-14.1,-.5,.51,-32],under:[13,-12.4,29,6,-11,-44],upper:[2.49,1.6,26,0,2,-22],side:[-43,8,94,6,-3,-54]});
  await visit('nambo',7,21,{branch:[39,14,-188,7,-3,-40]});
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
