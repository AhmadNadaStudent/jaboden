import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';

// Use the actual Web Audio clock and local MP3s. Instrument only the test page.
const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
try {
  const page=await browser.newPage();
  await page.route('**/pa-check',r=>r.fulfill({contentType:'text/html',body:'<button></button>'}));
  let attempted=0;
  await page.route('**/announcer/jaboden/auto-next-kampung-bandan.mp3*',r=>r.request().resourceType()==='fetch'&&++attempted===1?r.abort('failed'):r.continue());
  await page.goto(base+'/pa-check');
  const result=await page.evaluate(async()=>{
    const {trainAudio,Driving,noseZ,selectLine}=await import('/scripts/pa-fixture.ts');
    const sleep=ms=>new Promise(r=>setTimeout(r,ms));
    const until=async(cond,ms=10000)=>{
      const end=performance.now()+ms;
      while(!cond()){
        if(performance.now()>end)throw Error('PA timeout '+JSON.stringify({started,ended,stopped}));
        await sleep(50);
      }
    };
    const ids=new WeakMap(),started=[],ended=[],stopped=[];
    const read=Response.prototype.arrayBuffer,decode=AudioContext.prototype.decodeAudioData;
    Response.prototype.arrayBuffer=async function(){
      const array=await read.call(this);
      if(this.url.includes('/announcer/'))ids.set(array,this.url.split('/').pop().split('.mp3')[0]);
      return array;
    };
    AudioContext.prototype.decodeAudioData=async function(array){
      const id=ids.get(array),buffer=await decode.call(this,array);
      if(id)ids.set(buffer,id);
      return buffer;
    };
    const proto=AudioBufferSourceNode.prototype,start=proto.start,stop=proto.stop;
    // Identify the SFX and environment buses by the two saved slider levels.
    const connect=AudioNode.prototype.connect,buses=[];
    AudioNode.prototype.connect=function(target,...args){
      if(this instanceof GainNode&&target instanceof GainNode&&[.83,.71].some(v=>Math.abs(this.gain.value-v)<.001))
        buses.push({gain:this.gain,expected:this.gain.value});
      return connect.call(this,target,...args);
    };
    let clock;
    proto.start=function(...args){
      const id=ids.get(this.buffer);
      if(id){
        clock=this.context;
        started.push(id);
        const due=args[0]+this.buffer.duration;
        this.addEventListener('ended',()=>ended.push({id,early:due-this.context.currentTime}));
      }
      return start.apply(this,args);
    };
    proto.stop=function(...args){
      if(ids.has(this.buffer))stopped.push(ids.get(this.buffer));
      return stop.apply(this,args);
    };
    const sound=trainAudio(document.querySelector('button')),run=new Driving(7,10,61200);
    sound.setConductor('pria');
    sound.setVolume('sfx',.83);
    sound.setVolume('env',.71);
    run.distance+=90;run.speed=13;run.elapsed=9;
    sound.setActive(true,run);
    await until(()=>started.length>0);
    sound.mix(run);
    await sleep(300);
    if(buses.length!==2||buses.some(b=>Math.abs(b.gain.value-b.expected)>.001))
      throw Error('PA changed SFX/environment levels during the station chime');
    sound.setActive(false,run);
    await until(()=>clock.state==='suspended');
    const paused=clock.currentTime;
    await sleep(250);
    if(paused!==clock.currentTime)throw Error('PA advanced during pause');
    sound.setActive(true,run);
    await until(()=>clock.state==='running');
    // Force arrivals close together to stress the shared PA queue.
    run.distance=run.targetZ-noseZ-260;run.elapsed=90;sound.mix(run);
    run.distance=run.targetZ-noseZ;run.speed=0;sound.mix(run);
    run.tick(19);sound.mix(run);
    run.tick(6);sound.mix(run);
    run.distance+=90;run.speed=12;run.elapsed+=9;sound.mix(run);
    await until(()=>!sound.paBusy(),75000);
    selectLine('cikarang');
    const hop=new Driving(13,16,61200);
    if(hop.target.name!=='Sudirman')throw Error('unexpected loop order');
    hop.distance+=83;hop.speed=12;
    sound.setConductor('wanita');
    sound.setActive(true,hop);
    hop.distance=hop.targetZ-noseZ-210;sound.mix(hop);
    hop.distance=hop.targetZ-noseZ;hop.speed=0;sound.mix(hop);
    hop.tick(19);sound.mix(hop);hop.tick(6);sound.mix(hop);
    if(hop.target.name!=='BNI City')throw Error('missing BNI City');
    hop.distance+=83;hop.speed=11;sound.mix(hop);
    hop.distance=hop.targetZ-noseZ-210;sound.mix(hop);
    await until(()=>!sound.paBusy(),65000);
    selectLine('priuk');
    const port=new Driving(0,4,61200);
    port.distance+=95;port.speed=13;
    sound.setActive(true,port);
    port.distance=port.targetZ-noseZ-240;sound.mix(port);
    await until(()=>!sound.paBusy(),30000);
    return {started,ended,stopped};
  });
  console.log(result);
  const next=name=>['chime-station','auto-next-'+name,'auto-next-en','auto-stop-'+name];
  const arrival=name=>['chime-station','auto-stop-'+name,'auto-gap','auto-gap-en'];
  assert.deepEqual(result.started,[
    ...next('tebet'),...arrival('tebet'),'pria-open','pria-close',...next('cawang'),
    ...next('sudirman'),...arrival('sudirman'),'wanita-open','wanita-close',
    ...next('bni-city'),...arrival('bni-city'),
    ...next('kampung-bandan'),...arrival('kampung-bandan')]);
  assert.deepEqual(result.ended.map(x=>x.id),result.started);
  assert.ok(result.ended.every(x=>x.early<.05));
  assert.deepEqual(result.stopped,[]);
  assert.equal(attempted,2);
} finally {await browser.close()}
