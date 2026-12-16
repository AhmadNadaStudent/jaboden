import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {mkdir,readFile} from 'node:fs/promises';

const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
const errors=[];
try{
  await mkdir('work',{recursive:true});
  const page=await browser.newPage({viewport:{width:1440,height:760}});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',msg=>{if(msg.type()==='error')console.error(msg.text().slice(0,200))});
  // Keep tests off the system clipboard.
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{
    writeText:async value=>{window.copied=value}
  }}));
  const controls=page.locator('.world-coords');
  const shot=name=>page.screenshot({path:'work/'+name+'.jpg',quality:92});
  const location='line=cikarang&x=1279.4&y=-5.4&z=1647.5&yaw=.46769&pitch=-.33161&time=25080&zoom=1';
  await page.goto(base+'/world?'+location);
  await controls.waitFor();
  const position=await controls.innerText();
  console.log(position);
  assert.match(position,/X 1279.4 +Y -5.4 +Z 1647.5.*BL 296°.*-19°/);
  await page.waitForTimeout(650);await shot('Jatinegara-Matraman');
  await page.click('#world-copy');
  const copied=await page.evaluate(()=>window.copied);
  assert.ok(copied.includes('Jatinegara')&&copied.includes('CH '));
  const url=new URL(copied.split(' | ').at(-1));
  assert.equal(url.searchParams.get('zoom'),'1.0000');
  await page.goto(url.href);
  await controls.waitFor();
  assert.equal(await controls.innerText(),position);
  await page.click('#world-minimap-wrap');
  await page.waitForSelector('dialog[open]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog[open]',{state:'hidden'});
  const download=page.waitForEvent('download',{timeout:75000});
  await page.click('#world-export');
  const file=await download;
  await file.saveAs('work/Jatinegara-Matraman.glb');
  const bytes=await readFile('work/Jatinegara-Matraman.glb');
  assert.equal(bytes.subarray(0,4).toString(),'glTF');
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
  assert.ok(gltf.meshes.length>8&&gltf.accessors.every(a=>!a.min||[...a.min,...a.max].every(Number.isFinite)));
  console.log('GLB',bytes.length,'bytes, meshes',gltf.meshes.length,'materials',gltf.materials.length);
  for(const [width,height] of [[390,844],[844,390],[360,720]]){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(220);
    const boxes=await page.locator('#world-panel,#world-minimap-wrap,#world-pad').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
    assert.ok(boxes.every(b=>b.x>=0&&b.right<=width&&b.bottom<=height));
    const [,map,pad]=boxes;
    assert.ok(map.right<=pad.left||!pad.width);
    await shot('world-'+width);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
