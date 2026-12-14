import {curvature} from './geometry';
import {ease,junctions} from './layout';
import {braking,motors,samples,traction,type Clip} from './sfx';
import {announcerLabels,createAnnouncer,type AnnouncerMode} from './announcer';
import type {Driving} from './driving';

const bogies=[2.73,16.82];
const running=['run0','run2','run4','run6'] as const;
const bands=[15,35,60,80];
const trainLength=159;
export type OpposingTrain={id?:string;front:number;dir:number};
type Layer={node:AudioBufferSourceNode;gain:AudioParam;panner?:StereoPannerNode;volume:number;rate:number};

export function trainAudio(button:HTMLButtonElement,announcerButton?:HTMLButtonElement){
  let context:AudioContext|undefined,master:GainNode;
  const announcer=createAnnouncer();
  const clips=new Map<Clip,Promise<AudioBuffer>>();
  const layers=new Map<Clip,Layer>();
  const voices=new Map<Clip,AudioBufferSourceNode>();
  let enabled=true,active=false,generation=0,warning=false;
  let hornRequest=0;
  let trip:Driving|undefined,doors:Driving['doorPhase']='closed';
  let previous=0,notch=0,gear=1,moving=false;
  const prevAhead=new Map<string,number>();
  const lastWhoosh=new Map<string,number>();

  function load(id:Clip){
    const cached=clips.get(id);
    if(cached)return cached;
    const ac=context!;
    const buffer=fetch(samples[id]).then(async response=>{
      if(!response.ok)throw Error(String(response.status));
      return ac.decodeAudioData(await response.arrayBuffer());
    });
    buffer.catch(error=>{
      console.warn('Rekaman gagal dimuat',id,error);
      button.title='Rekaman tidak tersedia sepenuhnya';
      clips.delete(id);
    });
    clips.set(id,buffer);
    return buffer;
  }

  // One reusable source per loop. The mix can change while its WAV decodes.
  function layer(id:Clip,volume:number,rate=1,pan?:number){
    const ac=context!;
    let item=layers.get(id);
    if(!item){
      const node=ac.createBufferSource(),output=ac.createGain();
      output.gain.value=0;
      node.loop=true;
      let panner:StereoPannerNode|undefined;
      if(pan!==undefined&&typeof ac.createStereoPanner==='function'){
        panner=ac.createStereoPanner();
        panner.pan.value=pan;
        node.connect(output).connect(panner).connect(master);
      }else{
        node.connect(output).connect(master);
      }
      item={node,gain:output.gain,panner,volume:0,rate:1};
      layers.set(id,item);
      load(id).then(buffer=>{
        node.buffer=buffer;
        node.start();
      },()=>{layers.delete(id);node.disconnect();output.disconnect();panner?.disconnect()});
    }
    if(item.panner&&pan!==undefined){
      item.panner.pan.setTargetAtTime(pan,ac.currentTime,.06);
    }
    if(Math.abs(item.volume-volume)>.0005||(!volume&&item.volume)){
      item.volume=volume;
      item.gain.setTargetAtTime(volume,ac.currentTime,.065);
    }
    if(Math.abs(item.rate-rate)>.001){
      item.rate=rate;
      item.node.playbackRate.setTargetAtTime(rate,ac.currentTime,.045);
    }
  }

  async function play(id:Clip,volume:number,rate=1,pan?:number){
    const ac=context,stamp=generation;
    if(!ac||!enabled||!active)return;
    const horn=id==='horn'||id==='secondary';
    const request=horn?++hornRequest:0;
    const buffer=await load(id).catch(()=>undefined);
    if(!buffer||generation!==stamp||(horn&&request!==hornRequest))return;
    if(id==='alarm'&&!warning)return;
    const source=ac.createBufferSource(),gain=ac.createGain();
    source.buffer=buffer;
    source.playbackRate.value=rate;
    gain.gain.value=volume;
    let panner:StereoPannerNode|undefined;
    if(pan!==undefined&&typeof ac.createStereoPanner==='function'){
      panner=ac.createStereoPanner();
      panner.pan.value=pan;
      source.connect(gain).connect(panner).connect(master);
    }else{
      source.connect(gain).connect(master);
    }
    voices.get(id)?.stop();
    voices.set(id,source);
    source.onended=()=>{
      if(voices.get(id)===source)voices.delete(id);
      source.disconnect();
      gain.disconnect();
      panner?.disconnect();
    };
    if(id==='alarm'){
      // Start on the buzzer in relay2.wav. Retain a short rest between pulses.
      source.loop=true;
      source.loopStart=.58;
      source.loopEnd=2.18;
      source.start(0,1.22);
    }else source.start();
    return source;
  }

  function start(){
    if(!window.AudioContext){button.disabled=true;return}
    if(!context){
      context=new AudioContext();
      master=context.createGain();
      master.gain.value=.78;
      const limiter=context.createDynamicsCompressor();
      limiter.threshold.value=-6;
      limiter.ratio.value=12;
      limiter.knee.value=4;
      master.connect(limiter).connect(context.destination);
      announcer.attach(context,master);
    }
    if(context.state!=='running')void context.resume();
  }

  function controls(run:Driving){
    const next=run.notch;
    if(run.gear!==gear)void play(run.gear>0?'forward':'reverse',.88);
    if(next!==notch){
      if(Math.max(next,notch)>0)void play(next<=0||next===5?'off':'controller',3);
      if(next<0&&next<notch)void play(next===-8?'full':'apply',.87);
      if(notch<0&&next>notch){
        void play(next>=0?'brakeOff':'release',.87);
        if(next>=0)void play('airZero',.28);
        else if(notch<=-5)void play('airHigh',1.45);
        else void play('air',2.1);
      }
    }
    notch=next;
    gear=run.gear;
  }

  function mix(run?:Driving,traffic?:OpposingTrain[]){
    if(!context||!enabled||!active)return;
    const near=run?Math.min(Math.abs(run.position-run.startZ),Math.abs(run.remaining)):0;
    layer('station',run?(run.outside ? .44:.26)*Math.max(0,1-near/145):.55);
    announcer.update(run);
    if(!run){
      layer('passbyBody',0,1,0);
      return;
    }
    controls(run);
    if(doors!==run.doorPhase){
      doors=run.doorPhase;
      if(doors==='opening')void play('openDoor',.42);
      if(doors==='closing')void play('closeDoor',.42);
    }
    if(warning!==(run.pedalCountdown>0)){
      const acknowledged=warning&&!run.pedalCountdown&&!run.emergency&&run.speed>0;
      warning=run.pedalCountdown>0;
      if(warning)void play('alarm',.6);
      else{
        voices.get('alarm')?.stop();
        if(acknowledged)void play('pedalReset',run.outside ? .18:.76);
      }
    }
    const speed=run.speed,kmh=speed*3.6;
    const motion=ease(kmh,0,6);
    layer('idle',run.outside ? .22:.92);
    for(let i=0;i<running.length;i++){
      const rise=i===0?1:ease(kmh,bands[i-1],bands[i]);
      const fall=i===running.length-1?0:ease(kmh,bands[i],bands[i+1]);
      const level=motion*Math.sqrt(rise*(1-fall))*(run.outside ? .35:.235);
      layer(running[i],level,Math.min(1.16,.58+.42*kmh/bands[i]));
    }

    const tables=notch<0?braking:traction;
    const row=Math.round(kmh*5),a=tables[0][row],b=tables[1][row];
    const effort=notch===0?0:Math.min(1,.54+Math.abs(notch)*.095);
    const motorLevel=motion*effort*(run.outside ? .75:1);
    for(const {id,index,trim} of motors){
      const sample=a?.index===index?a:b?.index===index?b:undefined;
      layer(id,sample?motorLevel*sample.level*trim:0,sample?.rate??1);
    }
    layer('shoe',notch<0?motion*(1-ease(kmh,8,28))*.39:0);
    const curve=Math.max(curvature(run.position-run.direction*bogies[0]),
      curvature(run.position-run.direction*bogies[1])*.78);
    layer('flange',ease(curve,.00065,.0055)*ease(speed,1,7)*(run.outside ? .29:.17));

    // Point.wav already contains a sequence of wheel impacts. Play it
    // once when the leading bogie crosses the switch, in either direction.
    if(speed>0&&Math.abs(run.position-previous)<8){
      const offset=run.direction*bogies[run.gear<0?1:0];
      for(const j of junctions){
        const at=j.at+offset;
        if((previous<at&&run.position>=at)||(previous>at&&run.position<=at))
          void play('points',(run.outside ? .88:.69)*(.4+.6*ease(speed,0,12)));
      }
    }
    previous=run.position;
    if(!moving&&speed>.03&&speed<3&&near<30&&run.gear>0)void play('departure',run.outside ? .73:.41);
    if(speed>.03)moving=true;
    if(speed===0&&moving){
      moving=false;
      voices.get('departure')?.stop();
    }

    // Opposing train pass-by Doppler rush & aerodynamic nose slap on adjacent track.
    const listenerZ=run.camera===3?run.targetZ:run.position;
    const sidePan=run.outside ? (run.direction>0?-.45:.45) : (run.direction>0?-.65:.65);
    let bodyLevel=0,bodyRate=1;
    const seen=new Set<string>();
    if(traffic?.length){
      for(let i=0;i<traffic.length;i++){
        const other=traffic[i];
        if(other.dir===run.direction)continue;
        const key=other.id??('t'+i);
        seen.add(key);
        // ahead > 0: opposing nose approaching; -159..0: alongside opposing 8-car body; < -159: tail cleared
        const ahead=run.direction*(other.front-listenerZ);
        const prev=prevAhead.get(key);
        prevAhead.set(key,ahead);
        const closing=Math.max(12,speed+18);
        const speedScale=Math.min(1.24,Math.max(.82,.72+closing/55));
        if(prev!==undefined&&prev>14&&ahead<=14&&ahead>-45){
          const now=context.currentTime;
          if(now-(lastWhoosh.get(key)??-99)>8){
            lastWhoosh.set(key,now);
            void play('passbyWhoosh',(run.outside ? .78:.56)*Math.min(1.15,.65+closing/45),speedScale,sidePan);
          }
        }
        // Envelope across the 159m passing body with smooth approach & tail fade
        const env=ahead>0
          ? ease(46-ahead,0,46)
          : ahead>=-trainLength
            ? 1
            : ease(48-(-trainLength-ahead),0,48);
        if(env>bodyLevel){
          bodyLevel=env;
          // Doppler pitch drops naturally from approaching (+10%) -> abeam -> receding (-10%)
          const doppler=ahead>0 ? 1+.11*(ahead/46) : ahead>=-trainLength ? 1-.06*(-ahead/trainLength) : .94-.08*Math.min(1,(-trainLength-ahead)/48);
          bodyRate=doppler*speedScale;
        }
      }
    }
    for(const k of prevAhead.keys())if(!seen.has(k))prevAhead.delete(k);
    layer('passbyBody',bodyLevel*(run.outside ? .58:.36),bodyRate,sidePan);
  }

  function setActive(playing:boolean,run?:Driving){
    generation++;
    active=playing;
    warning=false;
    trip=run;
    doors=run?.doorPhase??'closed';
    previous=run?.position??0;
    moving=(run?.speed??0)>.03;
    notch=run?.notch??0;
    gear=run?.gear??1;
    prevAhead.clear();
    lastWhoosh.clear();
    for(const source of voices.values())source.stop();
    voices.clear();
    announcer.stop();
    if(!run)announcer.resetLeg(undefined);
    if(context)for(const item of layers.values()){
      item.gain.cancelScheduledValues(context.currentTime);
      item.gain.value=item.volume=0;
    }
    if(playing&&enabled){
      start();
      if(!context)return;
      if(run)for(const id of ['horn','alarm','openDoor','closeDoor','points','pedalDown','pedalUp','pedalReset','passbyWhoosh'] as const)void load(id);
      mix(run);
    }else if(context)void context.suspend();
  }

  button.onclick=()=>{
    enabled=!enabled;
    button.setAttribute('aria-pressed',String(enabled));
    button.setAttribute('aria-label',enabled?'Matikan suara':'Nyalakan suara');
    setActive(active,trip);
    button.blur();
  };
  function syncAnnouncerButton(){
    if(!announcerButton)return;
    const mode=announcer.getMode();
    announcerButton.textContent=announcerLabels[mode];
    announcerButton.setAttribute('aria-pressed',String(mode!=='off'));
    announcerButton.setAttribute('aria-label','Gaya pengumuman: '+announcerLabels[mode]);
  }
  syncAnnouncerButton();
  if(announcerButton){
    announcerButton.onclick=()=>{
      announcer.cycleMode();
      syncAnnouncerButton();
      announcerButton.blur();
    };
  }
  function horn(secondary=false){
    if(!enabled||!active)return;
    start();
    voices.get(secondary?'horn':'secondary')?.stop();
    void play(secondary?'secondary':'horn',secondary ? .52:.65);
  }
  function pedal(pressed:boolean){
    if(!enabled||!active||!trip)return;
    start();
    const level=trip.outside?(pressed?.11:.16):(pressed?.46:.72);
    void play(pressed?'pedalDown':'pedalUp',level);
  }
  function announce(){
    if(!enabled||!active||!trip)return;
    start();
    announcer.announce(trip);
  }
  function cycleAnnouncer(){
    const next=announcer.cycleMode();
    syncAnnouncerButton();
    return next;
  }
  function setAnnouncerMode(mode:AnnouncerMode){
    announcer.setMode(mode);
    syncAnnouncerButton();
  }
  return {setActive,mix,horn,pedal,announce,cycleAnnouncer,setAnnouncerMode,announcerMode:announcer.getMode};
}
