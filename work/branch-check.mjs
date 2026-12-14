import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';

const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
const p=await browser.newPage({viewport:{width:1152,height:660},reducedMotion:'reduce'});
p.setDefaultTimeout(85000);
const errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
p.on('console',e=>{if(e.type()==='error'||e.text().includes('gagal')){errors.push(e.text());console.log(e.text().slice(0,500))}});
const shot=async name=>p.screenshot({path:'work/jab-'+name+'.png'});
try{
  await p.route('**/work/check-empty.html*',r=>r.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,">'}));
  for(const branch of ['bogor','nambo']){
    await p.goto(base+'/work/check-empty.html?line='+branch);
    console.log(branch,await p.evaluate(async()=>{
      const {Driving}=await import('/src/driving.ts');
      const {stops,marker,isNambo}=await import('/src/line.ts');
      const {departures,servicePosition}=await import('/src/operations.ts');
      const {platforms,parallelX}=await import('/src/layout.ts');
      const {limitsAt}=await import('/src/track.ts');
      const {positionSun}=await import('/src/optics.ts');
      const {azimuth}=await import('/src/geometry.ts');
      const check=(c,m)=>{if(!c)throw Error(m)};
      const east=clock=>{const v=positionSun(clock*3600);return Math.cos(azimuth)*v.x+Math.sin(azimuth)*v.z};
      check(east(7)>.7&&east(17)<-.7&&positionSun(12*3600).y>.8&&positionSun(20*3600).y<0,'sun position');
      check(stops.length===24,'stop count');
      for(let i=0;i<24;i++)for(let j=0;j<24;j++)if(i!==j)check(departures(i,j).length>0,'missing '+i+' '+j);
      let legs=0;
      for(const dir of [1,-1]){
        const r=new Driving(dir>0?0:23,dir>0?23:0);
        r.camera=2;
        for(let n=0;n<23;n++){
          const name=r.target.name;
          r.notch=5;
          for(let i=0;i<22000&&!r.arrived&&!r.overrun;i++){
            if(i%2400===0)r.control('Space');
            if(r.remaining<=r.speed**2/2.84)r.notch=-7;
            r.tick(.02);
          }
          check(r.arrived,name+' '+r.remaining);
          const x=dir>0?5.55:parallelX(r.targetZ),side=r.doorSide;
          check(platforms(r.target).some(v=>Math.abs(v.x-x)<4.4&&Math.sign(v.x-x)===side*dir),'Door '+name);
          const pos=r.position;
          r.tick(1.86);check(Math.abs(r.doorProgress-.5)<.01,'Half-open');
          r.control('KeyW');r.tick(2);
          check(r.position===pos&&r.speed===0&&r.notch===0&&r.doorPhase==='open','Lock');
          legs++;
          if(n===22){check(r.finished,'End');break}
          r.tick(18);check(r.doorPhase==='closing'&&!r.finished,'Close');
          r.tick(3.14);check(r.doorProgress===0&&r.position===pos&&r.camera===2&&r.target.name!==name,'Next leg');
        }
      }
      const trips=(await import(isNambo?'/src/timetable-nambo.json':'/src/timetable.json')).default;
      let anchors=0;
      for(const trip of trips)for(const [i,t] of trip.times.entries()){
        check(Math.abs(servicePosition(trip,t*60)-marker(stops[trip.start+i*trip.dir],trip.dir))<.01,'Timetable '+trip.id);
        anchors++;
      }
      for(let z=stops[0].z-165;z<stops[23].z+58;z+=1){
        const [a,b]=limitsAt(z);
        check(a<=3.211&&b>=parallelX(z)+2.339,'parapet at '+z);
      }
      const {announcerClips}=await import('/src/announcer.ts');
      for(const s of stops.slice(20)){
        const key='ext-'+s.name.toLowerCase().replaceAll(' ','-');
        check(announcerClips[key],key);
      }
      check(!isNambo||parallelX(stops[21].z)===5.55,'Nambo single track');
      return {legs,anchors};
    }));
  }
  console.log('Audio',await p.evaluate(async()=>{
    const {Driving}=await import('/src/driving.ts');
    const {trainAudio}=await import('/src/audio.ts');
    const {ads,samples}=await import('/src/sfx.ts');
    const {announcerClips}=await import('/src/announcer.ts');
    const ac=new AudioContext(), clips={...ads,whoosh:samples.passbyWhoosh,body:samples.passbyBody,
      ...Object.fromEntries(Object.entries(announcerClips).filter(([k])=>k.startsWith('ext-')||k.startsWith('kon-')))};
    const seconds={};
    for(const [id,url] of Object.entries(clips)){
      const buffer=await ac.decodeAudioData(await (await fetch(url)).arrayBuffer());
      if(buffer.duration<.29||!buffer.getChannelData(0).some(v=>Math.abs(v)>.025))throw Error('Silent clip '+id);
      seconds[id]=buffer.duration;
    }
    await ac.close();
    const starts=[],dest=new WeakMap(),link=AudioNode.prototype.connect,begin=AudioBufferSourceNode.prototype.start;
    AudioNode.prototype.connect=function(out,...args){dest.set(this,out);return link.call(this,out,...args)};
    AudioBufferSourceNode.prototype.start=function(...args){
      starts.push({node:this,pan:dest.get(dest.get(this))?.pan?.value,duration:this.buffer?.duration});
      return begin.apply(this,args);
    };
    const find=async(id,offset=0)=>{
      for(let k=0;k<100;k++){
        const c=starts.slice(offset).find(s=>Math.abs(s.duration-seconds[id])<.001);
        if(c)return c;
        await new Promise(ok=>setTimeout(ok,20));
      }
      throw Error('No playback '+id);
    };
    const sound=trainAudio(document.createElement('button'));
    sound.setAnnouncerMode('off');
    const pans=[];
    for(const dir of [1,-1]){
      const r=dir>0?new Driving(20,23):new Driving(23,0);
      r.speed=15;
      sound.setActive(true,r);
      const k=starts.length;
      const mix=d=>sound.mix(r,[{id:'KA'+dir,front:r.position+d*dir,dir:-dir}]);
      mix(21);r.elapsed=1;mix(9);
      const w=await find('whoosh',k);
      if(!(w.pan<-.5))throw Error('pan '+w.pan);
      pans.push(w.pan);
      if(dir===1){
        r.elapsed=19;mix(-300);
        const spot=await find('sarungAtlas');spot.node.stop();
        await new Promise(ok=>setTimeout(ok,100));
        r.elapsed=100;mix(-310);
        await find('dialog');
      }
      sound.setActive(false);
    }
    const r=new Driving(20,23);
    sound.setAnnouncerMode('mixed');
    r.speed=14;r.distance+=110;
    sound.setActive(true,r);
    await find('ext-pondok-rajeg');
    const endSequence=async()=>{
      for(const s of starts)if(!s.node.loop)try{s.node.stop()}catch{}
      await new Promise(ok=>setTimeout(ok,150));
    };
    await endSequence();
    r.elapsed=25;sound.mix(r);
    await find('kon-safety');
    await endSequence();
    r.elapsed=180;sound.mix(r);
    await find('kon-emisi');
    sound.setActive(false);
    return {decoded:Object.keys(seconds).length,pans,spots:2,reminders:2};
  }));
  if(!process.argv.includes('--logic')){
    await p.route(/\/src\/main\.ts(\?.*)?$/,async r=>{
      const response=await r.fetch();
      const source=(await response.text()).replace('function draw() {',`
        window.sim=(from,to,hour,camera=1,dist=0,wait=-1)=>{
          run=new Driving(from,to,hour*3600);
          setDestination(run.finalStop.name);
          run.camera=camera;
          run.distance+=dist*run.direction;
          if(wait>=0){run.distance=run.targetZ-7;run.tick(wait)}
          setMode("driving");yaw=0;pitch=-.17;draw();
        };
        window.rig=()=>run;
        function draw() {`).replace('if (!run.finished) {','if (!run.finished && !window.freeze) {');
      await r.fulfill({response,body:source});
    });
    await p.goto(base+'/');
    await p.locator('#drive:enabled').waitFor();
    assert.equal(await p.locator('#visit').inputValue(),'b7');
    await shot('start');
    if(process.argv.includes('--all-stations')){
      const options=await p.locator('#visit option').evaluateAll(items=>items.map(e=>[e.value,e.textContent]));
      for(const [value,label] of options){
        await p.locator('#visit').selectOption(value);
        if(value==='n21')await p.waitForURL(/line=nambo/);
        await p.locator('#drive:enabled').waitFor();
        await p.waitForFunction(s=>document.querySelector('#viewport').getAttribute('aria-label')==='Peron '+s,label);
        await shot('station-'+value);
        console.log('Platform',value,label);
      }
      await p.goto(base+'/');
      await p.locator('#drive:enabled').waitFor();
    }
    await p.locator('#route-choice').click();await shot('route');
    await p.locator('.route-close button').click();
    await p.locator('#visit').selectOption('b23');await shot('bogor');
    await p.locator('#drive').click();
    await p.evaluate(()=>window.freeze=true);
    for(const [name,...args] of [['doors',0,23,17,3,0,5],['city',2,0,17,1,201],['arcade',22,23,15,1,0,1],['train',1,23,14,2,0,5],['bridge',20,23,9,1,0,2],['night',7,23,20,1,126],['noon',0,23,12,1,142],['dawn',7,23,6,1,120]]){
      await p.evaluate(a=>window.sim(...a),args);await shot(name);
    }
    await p.goto(base+'/?line=nambo&station=23&time=51400');
    await p.locator('#drive:enabled').waitFor();await shot('nambo');
    await p.setViewportSize({width:385,height:800});await shot('mobile');
    await p.locator('#route-choice').click();await shot('mobileroute');
    assert.equal(await p.locator('#visit option').count(),27);
    await p.locator('#whole-line').click();assert.equal(await p.locator('#stops li').count(),24);
    await p.locator('#select-route').click();await p.locator('#drive').click();
    await p.waitForFunction(()=>window.rig().origin===0&&window.rig().end===23);
    console.log('Browser UI passed');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
