import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
try {
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/train-sfx-check',r=>r.fulfill({contentType:'text/html',body:'<button></button>'}));
  await page.goto(base+'/train-sfx-check');
  const report=await page.evaluate(async()=>{
    const {trainAudio,Driving,noseZ}=await import('/scripts/pa-fixture.ts');
    const {geometry,layout,network}=await import('/scripts/check-network.ts');
    const {createTrainMotion}=await import('/src/motion.ts');
    const {samples}=await import('/src/sfx.ts');
    const {BrakeAir,prepareTrainClip}=await import('/src/trainSounds.ts');
    const check=(ok,msg)=>{if(!ok)throw Error(msg)};
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    const until=async(fn,ms=3000)=>{
      const end=performance.now()+ms;
      while(!fn()){
        if(performance.now()>end)throw Error('Timeout: '+fn);
        await wait(20);
      }
    };
    for(const fps of [15,60,120]){
      const air=new BrakeAir();
      air.advance(0,0,false,true);
      check(air.reservoir===722,'Door air consumption');
      let bursts=0;
      for(let i=0;i<fps;i++)if(air.advance(1/fps,-8,false,false))bursts++;
      check(bursts===1&&air.running&&air.cylinder===500,'Brake fill');
      for(let i=0;i<fps*5;i++)air.advance(1/fps,0,false,false);
      check(air.cylinder===0&&air.reservoir>680&&air.running,'Compressor hysteresis');
      for(let i=0;i<fps*24;i++)air.advance(1/fps,0,false,false);
      check(!air.running&&air.reservoir>775&&air.reservoir<=780,'Cut-out');
    }

    // Identify actual decoded recordings at the source and observe their output gains.
    const ac=new AudioContext(),lengths=new Map();
    const clips=['airUp','cpStart','cpLoop','cpEnd','flange','flange1','flange2',
      'points','points1','points2','springL','springR'];
    for(const id of clips){
      const raw=await ac.decodeAudioData(await (await fetch(samples[id])).arrayBuffer());
      const buf=prepareTrainClip(ac,id,raw);
      check(buf.getChannelData(0).some(x=>Math.abs(x)>.015),'Silent '+id);
      if(id==='airUp')check(buf.duration<.9&&buf.duration>.7,'AirUp onset');
      lengths.set(buf.length,id.startsWith('spring')?'spring':id);
    }
    await ac.close();
    const dest=new WeakMap(),events=[];
    const connect=AudioNode.prototype.connect,start=AudioBufferSourceNode.prototype.start;
    AudioNode.prototype.connect=function(out,...args){dest.set(this,out);return connect.call(this,out,...args)};
    AudioBufferSourceNode.prototype.start=function(...args){
      const id=lengths.get(this.buffer?.length),gain=dest.get(this);
      if(id)events.push({id,node:this,gain:gain.gain,pan:dest.get(gain)?.pan?.value,at:this.context.currentTime});
      return start.apply(this,args);
    };
    const plays=id=>events.filter(e=>e.id===id);
    const first=id=>plays(id)[0];
    const sound=trainAudio(document.querySelector('button'));
    sound.setAnnouncerMode('off');
    sound.setVolume('ads',0);
    const run=new Driving(7,10),motion=createTrainMotion();
    const mix=()=>sound.mix(run,[],0,motion);
    sound.setActive(true,run);
    run.setHandle(-8);
    for(let i=0;i<60;i++){run.tick(1/60);mix()}
    await until(()=>first('cpStart')&&first('airUp'));
    const clock=first('cpStart').node.context;
    sound.setActive(false,run);
    await until(()=>clock.state==='suspended');
    const paused=clock.currentTime;
    await wait(120);
    check(clock.currentTime===paused,'Paused compressor clock');
    sound.setActive(true,run);
    run.setHandle(0);
    await until(()=>{run.tick(.02);mix();return first('cpLoop')},8000);
    const loop=first('cpLoop'),attack=first('cpStart');
    check(loop.node.loop&&Math.abs(loop.at-attack.at-attack.node.buffer.duration)<.2,'Loop handoff');
    let ended=false;
    loop.node.onended=()=>{ended=true};
    for(let i=0;i<120;i++){run.tick(.2);mix()}
    await until(()=>first('cpEnd')&&ended);
    for(const id of ['cpStart','cpLoop','cpEnd','airUp'])check(plays(id).length===1,'Duplicate '+id);

    // Use real survey points and body motion, including a reverse movement.
    const sites=layout.switchSites();
    const single=sites.find((z,i)=>!layout.inFork(z)&&z-sites[i-1]>60&&sites[i+1]-z>60);
    const paired=sites.find((z,i)=>sites[i+1]-z<30);
    async function cross(site,speed,gear,id){
      const before=plays(id).length;
      run.speed=speed;run.gear=gear;run.elapsed+=4;
      const at=site+layout.bogies[gear<0?1:0];
      run.distance=at-gear-noseZ;motion.update(run,.05);mix();
      run.elapsed+=.1;run.distance+=2*gear;motion.update(run,.05);mix();
      await until(()=>plays(id).length===before+1);
    }
    await cross(single,7,-1,'points2');
    await cross(single,13,1,'points');
    await cross(single,20,1,'points1');
    await cross(paired,10,1,'points1');
    await cross(paired,6,1,'points2');
    const pans=plays('spring').map(e=>e.pan);
    check(pans.some(v=>v<-.5)&&pans.some(v=>v>.5),'Left/right suspension');

    let mild,sharp;
    for(let z=network.stops[0].z;z<network.stops.at(-1).z;z+=4){
      const k=Math.max(geometry.curvature(z-2.73),geometry.curvature(z-16.82)*.78);
      if(k>.0013&&k<.0015)mild=z;
      if(k>.0045)sharp=z;
    }
    check(mild&&sharp,'Curve fixtures');
    run.distance=mild-noseZ;mix();
    await until(()=>first('flange1')?.gain.value>.01);
    run.distance=sharp-noseZ;mix();
    await until(()=>first('flange2')?.gain.value>.03&&first('flange')?.gain.value>.08&&first('flange1').gain.value<.001);
    run.speed=0;mix();
    await until(()=>['flange','flange1','flange2'].every(id=>first(id).gain.value<.001));
    sound.setActive(false);
    return {decoded:clips.length,compressor:events.filter(e=>e.id.startsWith('cp')).map(e=>e.id),
      switches:events.filter(e=>e.id.startsWith('points')).map(e=>e.id),pans};
  });
  assert.deepEqual(errors,[]);
  console.log(report);
} finally {await browser.close()}
