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
    const {BrakeAir,prepareTrainClip,rollingContacts}=await import('/src/trainSounds.ts');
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
      'points','points1','points2','springL','springR','horn','secondary',
      'pointRing','runCrawl','runKnock','run0','idle','motor0','motor3','motor7','shoe','brakeStop','departure','hornKRL','hornCC206','singingRails'];
    for(const id of clips){
      const raw=await ac.decodeAudioData(await (await fetch(samples[id])).arrayBuffer());
      const buf=prepareTrainClip(ac,id,raw);
      check(buf.getChannelData(0).some(x=>Math.abs(x)>.015),'Silent '+id);
      if(id==='airUp')check(buf.duration<.9&&buf.duration>.7,'AirUp onset');
      if(id==='departure')check(buf.duration<1,'Fast recorded train on departure');
      if(['idle','motor0','motor3','motor7','run0'].includes(id)){
        const overlap=raw.length-buf.length;
        check(overlap>0&&overlap<raw.sampleRate*(id==='motor3'?.07:.05),'Missing end blend '+id);
        for(let ch=0;ch<buf.numberOfChannels;ch++){
          const error=buf.getChannelData(ch).at(-1)-raw.getChannelData(ch)[overlap-1];
          check(Math.abs(error)<.002,'Loop click '+id);
        }
      }
      if(id==='runCrawl'){
        check(buf.numberOfChannels===2,'Missing stereo rail texture');
        for(let ch=0;ch<2;ch++){
          const x=buf.getChannelData(ch);
          check(Math.abs(x.at(-1)-x[0])<.04,'Discontinuous slow roll');
        }
      }
      if(id==='hornCC206'){
        const x=buf.getChannelData(0);
        check(buf.duration>1&&buf.duration<2.2&&x.every(v=>Math.abs(v)<.95),'CC206 reply length or clipping');
        check(x.subarray(buf.sampleRate*.8).some(v=>Math.abs(v)>.01),'Missing horn decay');
      }
      // The departure edit and the fast bank are both 750 ms.
      if(id==='departure')continue;
      if(id.startsWith('points')){
        check(buf.duration/6<=.18,'Multi-impact recording '+id);
        for(let slot=0;slot<6;slot++){
          const slice=buf.getChannelData(0).subarray(slot*buf.length/6,(slot+1)*buf.length/6);
          const attack=slice.findIndex(x=>Math.abs(x)>.18);
          check(attack>=0&&attack<buf.sampleRate*.025,'Late wheel impact '+id+' '+slot);
          check(slice[0]===0&&slice.at(-1)===0,'Unfaded wheel impact '+id);
        }
      }
      lengths.set(buf.length,id.startsWith('spring')?'spring':id);
    }
    // A single hit replacing a bank on disk keeps its original URL.
    const replacement=ac.createBuffer(1,Math.round(ac.sampleRate*.13),ac.sampleRate);
    replacement.getChannelData(0)[Math.round(ac.sampleRate*.03)]=.8;
    const custom=prepareTrainClip(ac,'points1',replacement).getChannelData(0);
    for(let i=0;i<6;i++){
      check(custom.subarray(i*custom.length/6,(i+1)*custom.length/6).some(x=>x>.6),'Missing custom wheel strike');
    }
    await ac.close();
    const dest=new WeakMap(),events=[],echoTaps=[];
    const connect=AudioNode.prototype.connect,start=AudioBufferSourceNode.prototype.start;
    AudioNode.prototype.connect=function(out,...args){
      if(this instanceof DelayNode&&this.delayTime.value>.06)echoTaps.push(this);
      dest.set(this,out);
      return connect.call(this,out,...args);
    };
    AudioBufferSourceNode.prototype.start=function(...args){
      const id=lengths.get(this.buffer?.length),gain=dest.get(this);
      if(id)events.push({id,node:this,gain:gain.gain,pan:dest.get(gain)?.pan?.value,at:this.context.currentTime,args});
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
      run.speed=0;run.gear=gear;run.elapsed+=4;
      const at=site+(gear<0?17.55:2);
      // Settle at the new fixture without triggering a crossing on the way
      // back or resetting which suspension spring takes the next impact.
      run.distance=at-.3*gear-noseZ;
      for(let i=0;i<20;i++)motion.update(run,.1);
      mix();
      run.speed=speed;run.distance+=.2*gear;motion.update(run,.2/speed);mix();
      check(Math.abs(motion.joltRoll)<.00001,'Early jolt');
      run.elapsed+=.2/speed;run.distance+=.2*gear;motion.update(run,.2/speed);mix();
      check(Math.abs(motion.joltRoll)>.0004,'No jolt at leading axle');
      await until(()=>plays(id).length===before+1);
    }
    check(layout.cabAxleOffset(-1,1)===-2&&layout.cabAxleOffset(-1,-1)===-17.55,'Northbound axle offsets');
    await cross(single,7,-1,'points2');
    await cross(single,13,1,'points');
    await cross(single,20,1,'points1');
    await cross(paired,10,1,'points');
    await cross(paired,6,1,'points2');
    const pans=plays('spring').map(e=>e.pan);
    check(pans.some(v=>v<-.5)&&pans.some(v=>v>.5),'Left/right suspension');

    // An isolated turnout lets us count every axle, including both ends and
    // pairs which crossed within one low-FPS frame. No timers after stopping.
    const site=sites.find((z,i)=>!layout.inFork(z)&&z-sites[i-1]>200&&sites[i+1]-z>200);
    check(site!==undefined,'Missing isolated turnout');
    const cadence=[];
    for(const kmh of [30,80]){
      const speed=kmh/3.6;
      const id=kmh===30?'points2':'points1',base=plays(id).length,prior=plays('pointRing').length;
      run.gear=1;run.speed=0;run.distance=site+1.8-noseZ;mix();
      run.speed=speed;run.distance+=2;run.elapsed+=2/speed;mix();
      await until(()=>plays(id).length>=base+2);
      const [a,b]=plays(id).slice(base);
      check(Math.abs(b.args[1]-a.args[1]-a.args[2])<1e-6&&b.args[2]===a.args[2],'Wrong strike slices');
      const spacing=b.args[0]-a.args[0];
      check(Math.abs(spacing-1.46/speed)<.001,'Incorrect axle cadence');
      cadence.push({kmh,ms:Math.round(spacing*10000)/10});
      run.speed=0;mix();await wait(280);mix();
      check(plays(id).length===base+2,'Phantom rolling while stopped');
      run.speed=speed;
      while(run.position<site+network.trainLength){
        run.distance+=2;run.elapsed+=2/speed;mix();
      }
      await until(()=>plays(id).length>=base+32);
      check(plays(id).length===base+32,'Expected 16 bogies and 32 axles');
      const rings=plays('pointRing').slice(prior);
      check([6,8].includes(rings.length),'Expected 3–4 pairs of steel rings, got '+rings.length);
      check(rings.every(e=>e.args.length===1&&plays(id).slice(base).some(hit=>
        Math.abs(e.args[0]-hit.args[0]-.008)<.00001)),'Ring without a matching wheel');
      const offsets=plays(id).slice(base).map(e=>e.args[1]);
      check(new Set(offsets).size===6&&offsets.every((v,i)=>i<2||v!==offsets[i-2]),'Repeated bogie pattern');
      check(plays(id).at(-1).gain.value<a.gain.value*.5,'Rear impact as loud as the cab');
    }
    const backing=plays('points2').length;
    run.gear=-1;run.speed=2.5;
    while(run.position>site){
      run.distance-=.5;run.elapsed+=.2;mix();
    }
    await until(()=>plays('points2').length>=backing+32);
    check(plays('points2').length===backing+32,'Reverse crossings');
    run.gear=1;run.speed=20;

    let mild,sharp,straight;
    for(let z=network.stops[0].z;z<network.stops.at(-1).z;z+=4){
      const k=Math.max(geometry.curvature(z-2.73),geometry.curvature(z-16.82)*.78);
      if(k>.0013&&k<.0015)mild=z;
      if(k>.0045)sharp=z;
      if(k<.0001)straight=z;
    }
    check(mild&&sharp,'Curve fixtures');
    run.distance=mild-noseZ;mix();
    await until(()=>first('flange1')?.gain.value>.01);
    run.distance=sharp-noseZ;mix();
    await until(()=>first('flange2')?.gain.value>.03&&first('flange')?.gain.value>.08&&first('flange1').gain.value<.001);
    run.speed=0;mix();
    await until(()=>['flange','flange1','flange2'].every(id=>first(id).gain.value<.001));
    run.distance=straight-noseZ;run.speed=18;
    const brake=async notch=>{
      run.setHandle(notch);run.elapsed+=2;mix();await wait(450);
      check(['flange','flange1','flange2'].every(id=>first(id).gain.value<.001),'Brake triggered a flange on straight track');
      return first('shoe').gain.value;
    };
    const light=await brake(-3),firm=await brake(-6),hard=await brake(-8);
    check(light>.01&&firm>light&&hard>firm,'Brake friction '+[light,firm,hard]);
    run.speed=2;mix();
    await until(()=>first('brakeStop')?.gain.value>.07&&first('run0')?.gain.value<.001);
    check(first('runCrawl')?.gain.value>.06,'Missing slow roll');
    run.speed=0;mix();
    await until(()=>['shoe','brakeStop','runCrawl'].every(id=>first(id).gain.value<.001));
    await brake(0);
    // Both wheelsets reach the same patch, 1.46 m apart. Reversing and
    // different update rates must not change which patches are crossed.
    function contacts(speed,fps,heading){
      const hits=[];
      const step=speed/fps*heading;
      const origin=heading>0?0:118;
      for(let i=0;i<Math.round(120/Math.abs(step));i++){
        // Share the exact endpoint with the following frame, as the mixer does.
        const from=origin+i*step,to=origin+(i+1)*step;
        rollingContacts(from,to,heading,(u,slot)=>{
          hits.push([Math.round((from+(to-from)*u)*1000),slot]);
        });
      }
      return hits.sort((a,b)=>a[0]-b[0]);
    }
    for(const heading of [1,-1]){
      const hits=contacts(2,15,heading);
      check(JSON.stringify(hits)===JSON.stringify(contacts(5,60,heading)),'Frame-dependent slow wheel spacing');
      check(new Set(hits.map(([,slot])=>slot)).size===6,'Repeating one slow wheel sample');
      check(hits.some(([z],i)=>i&&z-hits[i-1][0]>4000),'No quiet rail between impacts');
      for(const [z,slot] of hits){
        if(slot%2===0)check(hits.some(([next,s])=>next===z+heading*1460&&s===slot+1),'Unpaired slow wheel');
      }
    }
    const counts=[];
    for(const kmh of [6,12]){
      run.speed=0;run.distance=Math.ceil(straight/12)*12+2-noseZ;mix();
      const n=plays('runKnock').length;
      run.speed=kmh/3.6;
      for(let i=0;i<120;i++){
        run.distance+=.3;run.elapsed+=.3/run.speed;mix();
        if(i%20===19)await wait(0);
      }
      await wait(40);
      counts.push(plays('runKnock').length-n);
      check(plays('runKnock').slice(n).every(e=>Math.abs(e.args[2]-.145)<.001),'Whole wheel bank played');
      run.speed=0;mix();
    }
    check(counts[0]>=6&&counts[0]===counts[1],'Different knock count over the same distance '+counts);
    run.distance=run.startZ-noseZ;
    run.speed=0;run.setHandle(0);mix();
    await until(()=>first('runCrawl').gain.value<.001);
    run.setHandle(1);mix();
    check(run.notch===1,'Cannot select P1 at start');
    await until(()=>first('motor3')?.gain.value>.21);
    const pull=first('motor3'),lowRate=pull.node.playbackRate.value;
    check(pull.node.loop&&first('runCrawl').gain.value<.001,'Traction must start before rolling');
    run.setHandle(5);mix();
    await until(()=>pull.gain.value>.49);
    run.speed=3;mix();
    await until(()=>pull.node.playbackRate.value>lowRate+.2);
    run.setHandle(0);mix();
    await until(()=>pull.gain.value<.001);
    run.setHandle(5);mix();
    await until(()=>pull.gain.value>.35);
    run.setHandle(-2);mix();
    await until(()=>pull.gain.value<.001);
    run.speed=8;run.setHandle(5);mix();await wait(350);
    check(pull.gain.value<.001,'Startup motor carried into cruise');
    run.speed=0;run.setHandle(0);mix();
    for(const id of ['horn','secondary']){
      await sound.horn(id==='secondary');
      await sound.horn(id==='secondary');
      const {node,at}=first(id),buf=node.buffer;
      check(plays(id).length===1&&node.loop&&node.loopStart>0&&node.loopEnd<buf.duration,'Held '+id);
      for(let ch=0;ch<buf.numberOfChannels;ch++){
        const data=buf.getChannelData(ch);
        const a=Math.round(node.loopStart*buf.sampleRate),b=Math.round(node.loopEnd*buf.sampleRate);
        check(Math.abs(data[b-1]-data[a-1])<.00001,'Loop seam '+id);
      }
      let stopped=false;
      node.addEventListener('ended',()=>{stopped=true});
      await until(()=>clock.currentTime>at+buf.duration+.1,6500);
      check(!stopped,'Held horn ended early');
      const echo=dest.get(dest.get(dest.get(echoTaps.at(-1))));
      check(echo?.gain.value===0,'Audible echo while holding '+id);
      const meter=clock.createAnalyser(),samples=new Float32Array(meter.fftSize);
      connect.call(echo,meter);
      sound.releaseHorn();
      await wait(275);
      meter.getFloatTimeDomainData(samples);
      check(samples.some(x=>Math.abs(x)>.005),'Missing release echo '+id);
      await until(()=>stopped,800);
    }
    sound.horn();sound.releaseHorn();
    await until(()=>plays('horn').length===2);
    await until(()=>plays('horn')[1].gain.value<.005,800);
    await sound.horn(true);
    const held=plays('secondary')[1].node;
    let cancelled=false;
    held.addEventListener('ended',()=>{cancelled=true});
    sound.setActive(false,run);
    await until(()=>clock.state==='suspended');
    sound.setActive(true,run);
    await until(()=>cancelled,800);
    sound.setActive(false);
    // At the same position, compare the free platform, platform camera,
    // and a moving exterior camera. Only the platform halves range and level.
    const {PerspectiveCamera}=await import('/node_modules/three/build/three.module.js');
    const {trainPoint}=await import('/src/railPosition.ts');
    const camera=new PerspectiveCamera(),ref=network.stops[3].z;
    const player={id:'@player',line:false,front:ref,dir:1,speed:0};
    const npc={id:'other',line:false,front:ref+95,dir:-1,speed:22};
    camera.position.copy(trainPoint(player,ref));camera.position.y+=1.6;
    sound.setActive(true,run);
    const spatial=(platform=false,listener=player,trains=[npc])=>sound.spatialTraffic(camera,trains,false,listener,platform);
    const railGain=e=>dest.get(dest.get(e.node)).gain.value;
    spatial(true);await wait(160);
    check(!first('singingRails'),'Platform rails beyond 87.5 m');
    spatial();await until(()=>first('singingRails')&&railGain(first('singingRails'))>.15);
    npc.front=ref+24;
    spatial();await wait(250);
    const open=railGain(first('singingRails'));
    for(const platform of [true,false]){
      spatial(platform,platform?player:null);await wait(250);
      check(Math.abs(railGain(first('singingRails'))/open-.5)<.015,'Platform rail volume');
    }
    const distant={...npc,id:'out-of-range',front:ref+190,stock:undefined};
    for(const secondary of [false,true]){
      const krlBase=plays('hornKRL').length,ccBase=plays('hornCC206').length;
      npc.stock=secondary?'NGSS2':undefined;
      const other={...npc,id:'far',front:ref+70,stock:secondary?undefined:'NGSS2'};
      const extra={...npc,id:'arriving',front:ref+45,stock:undefined};
      const pair=[other,npc,distant];
      const update=(list=pair)=>spatial(false,player,list);
      update();
      if(!secondary){
        await sound.horn();await wait(510);sound.releaseHorn();
        await wait(950);update();await wait(100);
        check(plays('hornKRL').length===krlBase&&plays('hornCC206').length===ccBase,'Long horn got a reply');
      }
      await sound.horn(secondary);await wait(120);sound.releaseHorn();
      update();await wait(300);
      check(plays('hornKRL').length===krlBase&&plays('hornCC206').length===ccBase,'Instant NPC reply');
      await until(()=>{update();return plays('hornKRL').length>krlBase&&plays('hornCC206').length>ccBase},2500);
      for(const id of ['hornKRL','hornCC206']){
        const ev=plays(id).at(-1);
        check(!ev.node.loop&&dest.get(dest.get(dest.get(ev.node))) instanceof PannerNode,'Unpositioned NPC horn '+id);
      }
      check(plays('hornKRL').length===krlBase+1&&plays('hornCC206').length===ccBase+1,'Out-of-range or duplicate NPC reply');
      await sound.horn(secondary);sound.releaseHorn();
      await wait(1250);update();await wait(70);
      check(plays('hornKRL').length===krlBase+1&&plays('hornCC206').length===ccBase+1,'Repeated reply during cooldown');
      if(!secondary){
        update([...pair,extra]);
        await sound.horn();await wait(120);sound.releaseHorn();
        await until(()=>{update([...pair,extra]);return plays('hornKRL').length===krlBase+2},2200);
        check(plays('hornCC206').length===ccBase+1,'Cooldown train replied again');
      }
      sound.setActive(false);
      if(!secondary)sound.setActive(true,run);
    }
    return {decoded:clips.length,compressor:events.filter(e=>e.id.startsWith('cp')).map(e=>e.id),
      switches:events.filter(e=>e.id.startsWith('points')).length,cadence,pans,counts,
      replies:events.filter(e=>e.id==='hornKRL'||e.id==='hornCC206').map(e=>e.id)};
  });
  assert.deepEqual(errors,[]);
  console.log(report);
} finally {await browser.close()}
