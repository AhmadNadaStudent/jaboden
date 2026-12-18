import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';

const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
try{
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/departure-check',r=>r.fulfill({contentType:'text/html',body:'<body></body>'}));
  await page.goto(base+'/departure-check');
  console.log(await page.evaluate(async()=>{
    const T=await import('/node_modules/three/build/three.module.js');
    const {scheduledExpress}=await import('/src/intercity.ts');
    const {scheduledTrains}=await import('/src/network.ts');
    const {trafficScene}=await import('/src/fleet.ts');
    const {trafficAudio}=await import('/src/trafficAudio.ts');
    const {trainPoint,placeOfficer}=await import('/src/railPosition.ts');
    const {samples}=await import('/src/sfx.ts');
    const table=(await import('/src/timetable-intercity.json')).default;
    const check=(ok,msg)=>{if(!ok)throw Error(msg)};
    const at=(clock,id='KA 2')=>scheduledExpress(clock).find(t=>t.id===id);
    const stations={},positions=new Set();
    for(const service of table){
      const id='KA '+service.id;
      for(const [key,time] of Object.entries(service.times)){
        const terminal=key===service.terminal;
        if(!terminal&&time.length===1){
          check(!at(time[0]-7,id)?.dispatch,'Pass-through '+id+' '+key);
          continue;
        }
        if(terminal&&!service.east){
          check(!at(time[0]+174,id)?.dispatch,'Arrival '+id);
          continue;
        }
        const dep=time.at(-1),t=at(dep-7,id);
        check(t?.dispatch?.remaining===7&&t.speed===0,'Missing stop '+id+' '+key);
        check(!at(dep+.5,id)?.dispatch,'Late departure '+id+' '+key);
        const agent=new T.Object3D();
        placeOfficer(t,agent);
        let gap=Infinity;
        for(let m=30;m<=70;m++)gap=Math.min(gap,agent.position.distanceTo(trainPoint(t,t.front-t.dir*m)));
        check(gap>2&&gap<4,'Officer position '+id+' '+key+' '+gap);
        stations[key]=(stations[key]||0)+1;
        positions.add(key+' '+t.dir+' '+gap.toFixed(1));
      }
    }
    check(at(86400+28792)?.dispatch?.remaining===8,'Next day');
    const scene=new T.Scene(),fleet=trafficScene(scene,new T.Group(),()=>{});
    const camera=new T.PerspectiveCamera(),train=at(28792);
    camera.position.copy(trainPoint(train,train.front-50));
    camera.position.y+=1.55;
    const pose=clock=>{
      const all=scheduledTrains(clock);
      check(all.every(t=>!t.dispatch||t.stock&&!t.airport),'Commuter or airport dispatch');
      fleet.update(camera.position,all.filter(t=>t.id==='KA 2'));
      return scene.getObjectByName('PPKA · Semboyan 40');
    };
    const staff=pose(28786);
    check(staff?.visible&&staff.children[0].rotation.z>-.3,'Missing waiting dispatcher');
    check(pose(28790).children[0].rotation.z< -2.7,'Paddle not raised');
    check(pose(28797).children[0].rotation.z>-.3,'Paddle not lowered');
    check(!pose(28801).visible,'Dispatcher after departure');

    const ac=new AudioContext(),buffers=new Map(),played=[];
    for(const id of ['semboyan41','semboyan35','hornCC206']){
      const buffer=await ac.decodeAudioData(await (await fetch(samples[id])).arrayBuffer());
      if(id!=='hornCC206'){
        check(buffer.duration>3.5&&buffer.duration<4,'Length '+id);
        const x=buffer.getChannelData(0);
        check(x.some(v=>Math.abs(v)>.09)&&x.every(v=>Math.abs(v)<.96),'Level '+id);
      }
      buffers.set(id,buffer);
    }
    const start=AudioBufferSourceNode.prototype.start,connect=AudioNode.prototype.connect;
    const dest=new WeakMap();
    AudioNode.prototype.connect=function(out,...args){
      dest.set(this,out);
      return connect.call(this,out,...args);
    };
    AudioBufferSourceNode.prototype.start=function(...args){
      for(const [id,buf] of buffers)if(this.buffer===buf){
        const pan=dest.get(dest.get(dest.get(this)));
        check(!this.loop&&pan.panningModel==='HRTF','Unpositioned '+id);
        played.push({id,node:this,offset:args[1],distance:Math.hypot(pan.positionX.value,pan.positionZ.value)});
      }
      return start.apply(this,args);
    };
    const mix=trafficAudio(ac,ac.destination,async id=>buffers.get(id)??ac.createBuffer(1,1000,ac.sampleRate));
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    const sample=async(clock,override={})=>{
      mix.update(camera,[{...at(clock),...override}],false);
      await wait(12);
    };
    await sample(28792,{stock:undefined});
    await sample(28797,{stock:undefined,airport:true});
    await sample(28790);
    check(!played.length,'Spurious sound');
    await sample(28791.02);
    await sample(28791.2);
    check(played.length===1&&played[0].id==='semboyan41'&&played[0].offset<.2,'Whistle');
    played[0].node.stop();
    await wait(45);
    await sample(28795.3);
    check(played.length===1,'Retriggered whistle');
    await sample(28795.87);
    await sample(28796.1);
    check(played.length===2&&played[1].id==='semboyan35'&&played[1].offset<.2,'Horn');
    check(played[0].distance<6&&played[1].distance>45,'Co-located departure sounds');
    await sample(28801);
    await sample(28793);
    check(played.length===3&&Math.abs(played[2].offset-2)<.1,'Late listener');
    mix.clear();
    await ac.close();
    return {trains:table.length,stations,positions:[...positions],signals:played.map(p=>p.id)};
  }));
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
