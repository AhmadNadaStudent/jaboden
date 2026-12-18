// Use a private Vite root so both source writes and autosaves stay off the game files.
import assert from 'node:assert/strict';
import {cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';

const project=process.cwd(), prefix=resolve('work','sfx-test-');
await mkdir(resolve('work'),{recursive:true});
const root=await mkdtemp(prefix);
let server,browser;
try{
  for(const folder of ['src','SFX'])await cp(folder,join(root,folder),{recursive:true});
  process.chdir(root);
  await writeFile('src/sfx-overrides.json',JSON.stringify({version:1,clips:{},zones:[]}));
  await writeFile('index.html','<link rel="icon" href="data:,"><div id="sfx"></div>');
  server=await createServer({root,cacheDir:join(root,'node_modules/.vite'),configFile:join(project,'vite.config.ts'),
    server:{host:'127.0.0.1',port:0},optimizeDeps:{entries:[],include:['three']}});
  await server.listen();
  const base='http://127.0.0.1:'+server.httpServer.address().port;
  browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
  const page=await browser.newPage();
  page.setDefaultTimeout(10000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',res=>{if(res.status()>=400)errors.push([res.status(),res.url()])});
  await page.goto(base);
  await page.evaluate(async()=>{
    const {createSfxManager}=await import('/src/sfxManager.ts');
    const {createAnnouncer}=await import('/src/announcer.ts');
    const manager=createSfxManager(document.querySelector('#sfx'),{
      overlayScene:{add(){}},toast:msg=>window.notice=msg,requestRender(){},
    });
    manager.open();
    const ctx=new AudioContext();
    const pa=createAnnouncer();
    pa.attach(ctx,ctx.createGain());
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.context===ctx)window.scheduled.push(this.buffer.duration);
      return start.apply(this,args);
    };
    window.announce=()=>{
      window.scheduled=[];
      pa.stop();
      pa.announce({target:{name:'Tebet'},next:1,end:2,remaining:600,startZ:0,targetZ:1200});
    };
  });
  async function chime(){
    await page.evaluate(()=>window.announce());
    await page.waitForFunction(()=>window.scheduled.length===4);
    return page.evaluate(()=>window.scheduled[0]);
  }
  async function pick(action,file){
    const pending=page.waitForEvent('filechooser');
    await page.click('#sfx-'+action+'-btn');
    await (await pending).setFiles(file);
    await page.waitForFunction(()=>!document.querySelector('#sfx-replace-btn').disabled);
  }
  const station='SFX/announcer/chime-station.mp3';
  const original=await readFile(station);
  const duration=await chime();
  assert.ok(Math.abs(duration-2.32)<.03);
  await page.fill('#sfx-search','chime');
  await page.click('[data-key="pa:chime-station"]');
  const alt=resolve('SFX/announcer/chime-terminus.mp3');
  await pick('upload',alt);
  assert.match(await page.evaluate(()=>window.notice),/File kustom/);
  assert.deepEqual(await readFile(station),original);
  assert.ok(Math.abs(await chime()-1.95)<.03);
  await page.click('#sfx-undo');
  assert.equal(await chime(),duration);
  await page.click('#sfx-redo');
  assert.ok(Math.abs(await chime()-1.95)<.03);
  await pick('replace',{name:'broken.mp3',mimeType:'audio/mpeg',buffer:Buffer.from('broken')});
  assert.match(await page.evaluate(()=>window.notice),/tidak bisa dibaca/);
  const replace=resolve('SFX/announcer/jaboden/auto-gap.mp3');
  page.once('dialog',d=>d.dismiss());
  await pick('replace',replace);
  assert.deepEqual(await readFile(station),original);
  page.once('dialog',d=>d.accept());
  await pick('replace',replace);
  assert.match(await page.evaluate(()=>window.notice),/Cadangan/);
  assert.deepEqual(await readFile(station),await readFile(replace));
  assert.ok(Math.abs(await chime()-3.05)<.03);
  await page.waitForFunction(()=>document.querySelector('#sfx-save-pill').dataset.state==='saved');
  assert.deepEqual(JSON.parse(await readFile('src/sfx-overrides.json','utf8')).clips,{});
  const backups='work/sfx-backups/audio';
  const files=await readdir(backups);
  assert.equal(files.length,1);
  assert.deepEqual(await readFile(join(backups,files[0])),original);
  await page.fill('#sfx-search','wesel');
  await page.click('[data-key="points1"]');
  assert.match(await page.textContent('#sfx-cur-title'),/Cepat/);
  assert.match(await page.textContent('[data-key="points2"]'),/Pelan/);
  const oldPoint=await readFile('SFX/Point1.wav');
  page.once('dialog',d=>d.accept());
  await pick('replace',resolve('SFX/Point2.wav'));
  assert.ok((await readFile('SFX/clack-fast.wav')).equals(await readFile('SFX/Point2.wav')));
  assert.ok((await readFile('SFX/Point1.wav')).equals(oldPoint));
  assert.match(await page.textContent('#sfx-time'),/00:02\.5/);
  assert.deepEqual(errors,[]);
  console.log('Passed custom audio, undo/redo, validation, cancel, MP3/WAV writes, backups and cached PA playback');
}finally{
  await browser?.close();
  await server?.close();
  process.chdir(project);
  if(root.startsWith(prefix))await rm(root,{recursive:true,force:true});
}
