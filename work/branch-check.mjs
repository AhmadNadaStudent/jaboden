import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';

const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),
  args:[...(process.env.JABODEN_GPU?[]:['--use-angle=swiftshader']),'--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
const p=await browser.newPage({viewport:{width:1152,height:660},reducedMotion:'reduce'});
p.setDefaultTimeout(85000);
const errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
p.on('console',e=>{if(e.type()==='error'||e.text().includes('gagal')){errors.push(e.text());console.log(e.text().slice(0,500))}});
const visit=async id=>{
  await p.locator('#visit').click();
  await p.locator('#station-list [data-value="'+id+'"]').click();
};
const shot=async name=>p.screenshot({path:'work/jab-'+name+'.png'});
try{
  await p.route('**/work/check-empty.html*',r=>r.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,">'}));
  for(const branch of ['bogor','nambo']){
    await p.goto(base+'/work/check-empty.html?line='+branch);
    console.log(branch,await p.evaluate(async()=>{
      const {Driving}=await import('/src/driving.ts');
      const {network,layout,geometry}=await import('/scripts/check-network.ts');
      const {stops,marker,isNambo}=network;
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
        const key='auto-stop-'+s.name.toLowerCase().replaceAll(' ','-');
        check(announcerClips[key],key);
      }
      check(!isNambo||parallelX(stops[21].z)===5.55,'Nambo single track');
      const {closure,crossings,warningGain}=await import('/src/crossings.ts');
      const {locationAt}=geometry;
      const {branchStart}=layout;
      for(const sign of [-1,1]){
        check(warningGain(sign*66)===0&&warningGain(sign*80)===0,'audible outside 66 m');
        check(warningGain(sign*32)>0&&warningGain(sign*32)<1&&warningGain(0)===1,'gate sound fade');
      }
      const gate=crossings()[0].z;
      check(crossings().length===(isNambo?6:7),'barrier count');
      check(Math.abs(gate-821.415)<1&&Math.abs(locationAt(gate-8).y-locationAt(gate+8).y)<.01,'JPL 14 is at grade');
      for(const d of [1,-1]){
        check(closure(gate,gate-250*d,d)===0,'open crossing');
        check(closure(gate,gate-190*d,d)>.05&&closure(gate,gate-190*d,d)<.95,'moving gate');
        check(closure(gate,gate+155*d,d)===1,'tail still crossing');
        check(closure(gate,gate+250*d,d)===0,'clear crossing');
        check(closure(gate,gate+250*d,d,[{front:gate,dir:-d}])===1,'opposing train');
      }
      const nose=locationAt(branchStart);
      const branchPoint=locationAt(branchStart+320);
      const train=new Driving(20,23);
      train.control('Digit2');check(train.camera===2&&!train.rear,'lead camera');
      train.control('Digit2');check(train.rear,'tail camera');
      train.control('Digit1');check(!train.rear,'cab reset');
      network.selectLine(!isNambo);
      check(network.stops[23].name===(isNambo?'Bogor':'Nambo'),'switch service');
      check(locationAt(branchStart).distanceTo(nose)<.01,'misaligned switch');
      check(locationAt(branchStart+320).distanceTo(branchPoint)>15,'fork separation');
      for(let i=-2;i<420;i++){
        const a=locationAt(branchStart+i),b=locationAt(branchStart+i+1);
        check(Math.abs(a.distanceTo(b)-1)<.04,'jump on fork '+i);
      }
      network.selectLine(isNambo);
      check(network.stops===stops&&layout.pairedRanges[0][1]===(isNambo?branchStart:Infinity),'restored branch');
      return {legs,anchors,gates:crossings().length};
    }));
  }
  console.log('Audio',await p.evaluate(async()=>{
    const {Driving}=await import('/src/driving.ts');
    const {trainAudio}=await import('/src/audio.ts');
    const {ads,samples}=await import('/src/sfx.ts');
    const {announcerClips}=await import('/src/announcer.ts');
    const ac=new AudioContext(), clips={...ads,crossingTetot:samples.crossingTetot,crossingPulse:samples.crossingPulse,crossingBell:samples.crossingBell,whoosh:samples.passbyWhoosh,body:samples.passbyBody,
      ...Object.fromEntries(Object.entries(announcerClips).filter(([k])=>k.startsWith('auto-stop-')||['pria-belongings','pria-clean','auto-priority'].includes(k)))};
    clips.rails=samples.singingRails;clips.generator=samples.powerCoach;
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
      const ids=Array.isArray(id)?id:[id];
      for(let k=0;k<100;k++){
        for(const key of ids){
          const c=starts.slice(offset).find(s=>Math.abs(s.duration-seconds[key])<.001);
          if(c)return {...c,id:key};
        }
        await new Promise(ok=>setTimeout(ok,20));
      }
      throw Error('No playback '+id);
    };
    const sound=trainAudio(document.createElement('button'));
    sound.setAnnouncerMode('off');
    const {crossings}=await import('/src/crossings.ts');
    const heard=new Set();
    const delay=ms=>new Promise(ok=>setTimeout(ok,ms));
    for(const gate of crossings()){
      if(heard.has(gate.sample))continue;
      const ride=new Driving(20,23);
      ride.speed=13;ride.distance+=gate.z-ride.position;
      sound.setActive(true,ride);
      const channel=(await find(gate.sample)).node;
      const gain=dest.get(channel).gain;
      await delay(300);
      if(!channel.loop||gain.value<.25)throw Error('No warning at gate '+gate.sample);
      ride.distance+=66;sound.mix(ride);await delay(550);
      if(gain.value>.001)throw Error('Warning still audible at 66 m '+gate.sample);
      heard.add(gate.sample);
      sound.setActive(false);
    }
    if(heard.size!==3)throw Error('Missing crossing variant');
    const pans=[],spots=[];
    const {trainPoint}=await import('/src/railPosition.ts');
    const {stops}=await import('/src/line.ts');
    // Use the shared alignment north of Manggarai. The ad fixture is on
    // the Nambo branch, where an intercity train uses a different corridor.
    const ref=stops[3].z;
    const {PerspectiveCamera}=await import('/node_modules/three/build/three.module.js');
    const spatial=node=>dest.get(dest.get(dest.get(node)));
    // Wait for the audio clock, which can lag the page under software rendering.
    const rendered=async (ctx,seconds)=>{
      const target=ctx.currentTime+seconds;
      for(let i=0;ctx.currentTime<target;i++){
        if(i>=180)throw Error('Audio clock stalled: '+ctx.state);
        await delay(20);
      }
    };
    for(const dir of [1,-1]){
      const r=dir>0?new Driving(20,23):new Driving(23,0);
      r.speed=15;
      sound.setActive(true,r);
      const k=starts.length;
      const camera=new PerspectiveCamera();
      const other={id:'KA'+dir,front:ref,dir:-dir,line:false,speed:24,stock:'NGSS2',length:180};
      const origin=trainPoint(other,ref),forward=trainPoint(other,ref+other.dir*3).sub(origin).normalize();
      camera.position.copy(origin);camera.position.x-=5*forward.z;camera.position.z+=5*forward.x;camera.position.y+=1.6;
      camera.lookAt(camera.position.clone().add(forward));
      const player={id:'@player',front:ref,dir,line:false,speed:0};
      const mix=(d,cab=false)=>{
        other.front=ref+d*dir;sound.mix(r,[other]);sound.spatialTraffic(camera,[other],cab,player);
      };
      mix(58);const rails=(await find('rails',k)).node;
      const railGain=dest.get(dest.get(rails)).gain;
      await rendered(rails.context,.20);
      const open=railGain.value;
      mix(58,true);await rendered(rails.context,.20);
      if(!(open>0&&railGain.value<open*.35))throw Error('Cab rail attenuation '+[open,railGain.value,dir]);
      const body=spatial((await find('body',k)).node);
      const distance=p=>Math.hypot(p.positionX.value,p.positionY.value,p.positionZ.value);
      const far=distance(body);
      r.elapsed=1;mix(0);
      const w=await find('whoosh',k);
      const nose=spatial(w.node),x=nose.positionX.value;
      if(!(x<-4&&far>distance(body)*4&&body.rolloffFactor>0))throw Error('Near/far placement '+[x,far,distance(body)]);
      camera.rotateY(Math.PI);mix(0);
      if(nose.positionX.value<4||body.positionX.value<4)throw Error('Camera rotation');
      pans.push([x,nose.positionX.value]);
      mix(-170);const generator=spatial((await find('generator',k)).node);
      if(distance(generator)>9)throw Error('Generator not at rear coach');
      if(starts.slice(k).filter(s=>s.duration===seconds.whoosh).length!==1)
        throw Error('One nose should produce one whoosh');
      const nextTrain={...other,id:'next'+dir,front:ref+dir*55,stock:undefined};
      const mark=starts.length;
      sound.spatialTraffic(camera,[other,nextTrain],false);
      const secondBody=spatial((await find('body',mark)).node);
      if(secondBody===body||distance(secondBody)<40||distance(body)>12)
        throw Error('Passing trains must keep independent body positions');
      sound.spatialTraffic(camera,[other],false);
      if(dir===1){
        r.elapsed=19;mix(-300);
        const adIds=Object.keys(ads);
        const spot=await find(adIds,k);
        spots.push(spot.id);
        // Pause and resume during the clip, then cross the approach threshold.
        // The simulation must not send stop() to an in-flight recording.
        const stop=spot.node.stop.bind(spot.node);
        spot.node.stop=()=>{throw Error('spot interrupted')};
        const pos=r.distance;
        sound.setActive(false,r);sound.setActive(true,r);
        r.distance=r.targetZ-7-360;mix(-310);
        if(!spot.node.onended)throw Error('spot cancelled during approach');
        r.distance=pos;
        spot.node.stop=stop;stop();
        await new Promise(ok=>setTimeout(ok,100));
        // Fast-forward through two rounds. Never assume a fixed first spot.
        for(let i=1;i<adIds.length*2;i++){
          const offset=starts.length;
          r.elapsed+=100;mix(-310);
          const next=await find(adIds,offset);
          if(next.id===spots.at(-1))throw Error('Repeated spot '+next.id);
          spots.push(next.id);
          next.node.stop();
          await delay(100);
        }
        for(let i=0;i<spots.length;i+=adIds.length){
          if(new Set(spots.slice(i,i+adIds.length)).size!==adIds.length)throw Error('Incomplete ad round '+spots);
        }
        // The only spot that fits here is the shortened QRIS clip. Skip the slot if
        // it just played. Recreate the mixer to exercise saved history.
        const short=new Driving(20,23);
        short.speed=15;
        const speed=Math.max(22.23,short.limit/3.6);
        short.distance+=short.remaining-speed*34.5;
        const fresh=trainAudio(document.createElement('button'));
        fresh.setAnnouncerMode('off');
        fresh.setActive(true,short);
        const start=starts.length;
        short.elapsed=20;fresh.mix(short);
        if(spots.at(-1)!=='qris'){
          (await find('qris',start)).node.stop();
          await delay(100);
        }
        short.elapsed+=100;fresh.mix(short);
        await delay(250);
        const count=starts.slice(start).filter(s=>adIds.some(id=>Math.abs(s.duration-seconds[id])<.001)).length;
        if(count!==(spots.at(-1)==='qris'?0:1))throw Error('Repeated or oversized spot');
        fresh.setActive(false);
      }
      sound.setActive(false);
    }
    const r=new Driving(20,23);
    sound.setAnnouncerMode('mixed');
    sound.setConductor('pria');
    r.speed=14;r.distance+=110;
    sound.setActive(true,r);
    await find('auto-stop-pondok-rajeg');
    const endSequence=async()=>{
      for(const s of starts)if(!s.node.loop)try{s.node.stop()}catch{}
      await new Promise(ok=>setTimeout(ok,150));
    };
    await endSequence();
    r.elapsed=25;sound.mix(r);
    await find('pria-belongings');
    await endSequence();
    r.elapsed=180;sound.mix(r);
    const advisory=await find('pria-clean');
    const before=starts.length;
    sound.announce();
    await new Promise(ok=>setTimeout(ok,100));
    if(!advisory.node.onended||starts.slice(before).some(s=>!s.node.loop))throw Error('overlapping PA');
    await endSequence();
    await find('auto-stop-pondok-rajeg',before);
    await endSequence();
    sound.setAnnouncerMode('template');
    r.elapsed=350;sound.mix(r);
    await find('auto-priority',before);
    sound.setActive(false);
    return {decoded:Object.keys(seconds).length,gates:heard.size,pans,spots,reminders:3};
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
          setMode("driving");yaw=0;pitch=camera===1?0:-.17;draw();
        };
        window.rig=()=>run;
        function draw() {`).replace('if (!run.finished) {','if (!run.finished && !window.freeze) {');
      await r.fulfill({response,body:source});
    });
    await p.goto(base+'/');
    await p.locator('#drive:enabled').waitFor();
    assert.equal(await p.locator('#visit').getAttribute('value'),'b7');
    await shot('start');
    if(process.argv.includes('--all-stations')){
      await p.locator('#visit').click();
      const options=await p.locator('#station-list button').evaluateAll(items=>items.map(e=>[e.dataset.value,e.querySelector('span').textContent]));
      assert.equal(options.length,89);
      await p.keyboard.press('Escape');
      for(const [value,label] of options){
        await visit(value);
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
    await visit('b23');await shot('bogor');
    await p.locator('#drive').click();
    const mode=()=>p.locator('#experience').getAttribute('data-mode');
    await p.locator('#settings-toggle').click();
    await p.keyboard.press('Escape');
    assert.equal(await mode(),'driving');
    await p.keyboard.press('2');
    await p.keyboard.press('w');
    await p.keyboard.down('Escape');
    await p.keyboard.down('Escape'); // auto-repeat must not unpause
    await p.keyboard.up('Escape');
    assert.equal(await mode(),'paused');
    const paused=await p.evaluate(()=>{window.pausedRun=window.rig();return window.rig().elapsed});
    await p.waitForTimeout(180);
    assert.equal(await p.evaluate(()=>window.rig().elapsed),paused);
    await p.keyboard.press('Escape');
    assert.equal(await mode(),'driving');
    assert.ok(await p.evaluate(()=>window.pausedRun===window.rig()&&window.rig().camera===2&&window.rig().notch===1));
    await p.evaluate(()=>window.freeze=true);
    for(const [name,...args] of [['doors',0,23,17,3,0,5],['city',2,0,17,1,201],['arcade',22,23,15,1,0,1],['train',1,23,14,2,0,5],['bridge',20,23,9,1,0,2],['night',7,23,20,1,126],['noon',0,23,12,1,142],['dawn',7,23,6,1,120]]){
      await p.evaluate(a=>window.sim(...a),args);await shot(name);
    }
    await p.goto(base+'/?line=nambo&station=23&time=51400');
    await p.locator('#drive:enabled').waitFor();await shot('nambo');
    await p.setViewportSize({width:385,height:800});await shot('mobile');
    await p.locator('#route-choice').click();await shot('mobileroute');
    assert.equal(await p.locator('#origin option').count(),24);
    await p.locator('#whole-line').click();assert.equal(await p.locator('#stops li').count(),24);
    await p.locator('#select-route').click();await p.locator('#drive').click();
    await p.waitForFunction(()=>window.rig().origin===0&&window.rig().end===23);
    await p.keyboard.press('m');
    assert.ok(await p.locator('#atlas').isVisible());
    await p.keyboard.press('Escape');
    assert.equal(await mode(),'driving');
    await p.keyboard.press('b');
    await p.locator('#leave-cab[open]').waitFor();
    await p.keyboard.press('Escape');
    assert.equal(await mode(),'driving');
    await p.keyboard.press('b');
    await p.click('#leave-cab button[value=leave]');
    await p.waitForFunction(()=>document.querySelector('[data-mode=walking]'));
    assert.equal(await mode(),'walking');
    await p.keyboard.press('Escape');
    assert.equal(await mode(),'paused');
    await p.keyboard.press('Escape');
    assert.equal(await mode(),'walking');
    console.log('Browser UI and Esc pause/resume passed');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
