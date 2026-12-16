// Run with Vite serving the app. Capture actual WebGL frames, including the
// game's tone mapping, at fixed track-relative viewpoints for regression review.
import {chromium} from 'playwright-core';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const version=process.argv[2]||'current';
if(!/^[a-z0-9-]+$/i.test(version))throw Error('Use a short alphanumeric label');
const dir='work/stations-'+version;
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1088,height:612},reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
const report={};
try{
  await page.route(/\/src\/main\.ts(\?.*)?$/,async request=>{
    const response=await request.fetch();
    const source=(await response.text()).replace('function draw() {',`
      window.aerial=(branch,index,args,hour)=>{
        selectLine(branch);
        visit=from=index;
        to=index===stops.length-1||passes(stops[index],1)?0:stops.length-1;
        worldClock=startTime=hour*3600;
        stationLabel();goToSpawn();draw();
        const stop=stops[visit],z=stop.z;
        const view=(x,y,d)=>camera.position.clone().set(x-trainX,y,0).applyMatrix4(pose(z+d));
        renderer.info.reset();renderer.info.autoReset=false;
        renderer.shadowMap.needsUpdate=true;
        if(args){
          const focus=z+args[2];
          if(Math.abs(args[2])>270) train.visible=false;
          camera.fov=args[6]||60;camera.updateProjectionMatrix();
          camera.position.copy(view(...args));
          line.update(focus,camera.position);
          showManggarai(camera.position);
          camera.lookAt(view(...args.slice(3)));
          sun.target.position.copy(view(6,0,args[2]));
          sun.position.copy(sunDir).setY(Math.abs(sunDir.y)).multiplyScalar(130).add(sun.target.position);
          film.draw(0,false,focus,0);
          train.visible=true;
        }else draw();
        const image=renderer.domElement.toDataURL('image/jpeg',.94);
        const {calls,triangles}=renderer.info.render;
        renderer.info.autoReset=true;
        return {image,calls,triangles,name:stop.name};
      };
      function draw() {`);
    assert.ok(source.includes('window.aerial'));
    await request.fulfill({response,body:source});
  });
  await page.goto(process.env.JABODEN_URL||'http://127.0.0.1:5173/');
  await page.locator('#drive:enabled').waitFor();
  await page.evaluate(async()=>{
    const {loopStart,loopStops,cikarangReach,marker}=await import('/src/line.ts');
    const {insideHall}=await import('/src/dukuhAtas.ts');
    const {default:km}=await import('/src/cikarang.json');
    const outbound=cikarangReach(loopStart),back=cikarangReach(loopStart+km.chainage.at(-1));
    for(const leg of [outbound,back]){
      for(const [d,len] of [[leg.weir,9],[leg.river,58]]){
        for(const side of [-1,1]){
          if(!km.geometry.some(([u])=>Math.abs(u+loopStart-d+side*len/2)<.6))throw Error('Bridge coordinate');
        }
      }
      for(const step of [-800,0,1300]){
        const sample=cikarangReach(leg.weir+step*leg.dir);
        if(Math.abs(sample.u-(1993.345+step))>.001)throw Error('Inconsistent fields');
      }
    }
    for(const dir of [-1,1]){
      const delta=marker(loopStops[15],dir)-marker(loopStops[14],dir);
      if(Math.abs(delta-502)>.01||!insideHall(marker(loopStops[15],dir)))throw Error('Airport stop alignment');
    }
  });
  async function shot(name,branch,index,args,hour=16){
    const {image,...stats}=await page.evaluate(a=>window.aerial(...a),[branch,index,args,hour]);
    assert.ok(image.length>28000,name);
    report[name]=stats;
    await writeFile(dir+'/'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'));
  }
  const west=process.argv.includes('--west');
  if(west){
    for(const [name,branch,index,view,hour] of [
      ['thb','rangkas',0,[-23,24,-171,9,5,-60,66],15],
      ['jatake','rangkas',10,[35,16,27,7,3,-67,58],15],
      ['cisadane','rangkas',7,[5.55,2,631,5.55,2,735,58],15],
      ['citeras','rangkas',18,[5.55,2,1280,5.55,2,1380,65],15],
      ['fields','rangkas',18,[36,18,1220,3,0,1300,61],15],
      ['duri','tangerang',0,[24,22,-186,6,0,-54,62],15],
      ['poris','tangerang',7,[5.55,2,-720,5.55,2,-615,62],16],
      ['night','tangerang',8,[5.55,2,-190,5.55,2,-75,60],20]
    ])await shot(name,branch,index,view,hour);
  }else{
  const views={
    fore:null,rail:[5.55,2,-245,5.55,2,-115,52],east:[9.8,2,155,9.8,2,32,56],
    canal:[7,5,-1175,7,4,-1050,56],across:[3,2,-51,62,8,-86,65],
    district:[38,31,-163,6,3,-31,63],river:[47,12,-25,7,6,33,61],
    entry:[9.8,2,-52,9.8,4,17,67],transfer:[42,14,-277,4,8,-207,57],
    west:[10,4,420,7,3,289,54],skyline:[5,8,-388,9,8,-206,57],
    night:[5.55,2,-260,5.55,3,-102,53],dusk:[-9,8,87,22,4,-12,55]
  };
  for(const [name,view] of Object.entries(views))await shot(name,'cikarang',14,view,name==='night'?20:name==='dusk'?17.72:15);
  const airport={
    bni:null,arrival:[5.55,2,-397,5.55,2,-271,53],atrium:[2,1.65,33,4,2.23,0,71],
    airport:[57,10,-51,9,9,-84,69],terminal:[9.8,2,210,9.8,2,135,54],
    link:[15,15,332,7,5,253,48],evening:[10,2,96,9,2,0,54]
  };
  for(const [name,view] of Object.entries(airport))await shot(name,'cikarang',15,view,name==='evening'?20:15);
  for(const [name,d] of [['fields',1780],['irrigation',2380],['metland',3050]]){
    await shot(name,'cikarang',0,[6,3,d,6,2,d+160,64],14);
    await shot(name+'-view','cikarang',0,[-24,28,d-90,40,0,d+60,67],15);
    await shot(name+'-back','cikarang',37,[5.55,3,-d-105,5.55,2,-d+85,59],15);
  }
  await shot('ckr-river','cikarang',0,[29,8,336,5,1,365,66],16);
  await shot('ckr-river-back','cikarang',37,[5.55,2,-488,5.55,2,-373,67],16);
  await shot('tlm-bridge','cikarang',0,[-40,18,1865,7,-1,1941,65],16);
  await shot('tlm','cikarang',1,null,16);
  }
  if(!process.argv.includes('--quick')){
    const sets=west?[['rangkas','r',0,19],['tangerang','t',0,10]]:[[false,'b',0,23],[true,'n',21,23],['cikarang','c',0,25],['priuk','p',0,4]];
    const sheet=await browser.newPage({viewport:{width:1280,height:1200}});
    for(const [branch,prefix,start,end] of sets){
      const photos=[];
      for(let i=start;i<=end;i++){
        const key=prefix+i;
        await shot(key,branch,i,null);
        const data=await (await import('node:fs/promises')).readFile(dir+'/'+key+'.jpg','base64');
        photos.push('<figure><img src="data:image/jpeg;base64,'+data+'"><b>'+key+'  '+report[key].name+'</b></figure>');
      }
      await sheet.setViewportSize({width:1280,height:200*Math.ceil(photos.length/4)});
      await sheet.setContent('<style>*{margin:0}body{background:#071429;display:grid;grid-template-columns:repeat(4,320px)}img{width:320px;height:180px;display:block}b{color:#fff;font:14px/20px Arial;padding-left:8px}</style>'+photos.join(''));
      await sheet.evaluate(()=>Promise.all([...document.images].map(image=>image.decode())));
      await sheet.screenshot({path:dir+'/'+prefix+'.jpg',clip:{x:0,y:0,width:1280,height:200*Math.ceil(photos.length/4)},fullPage:true});
      console.log(prefix,photos.length);
    }
  }
  await writeFile(dir+'/stats.json',JSON.stringify(report,null,2));
  console.log('Frames',Object.keys(report).length,west?report.thb:report.fore,west?report.duri:report.canal);
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
