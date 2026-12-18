import {trainLength} from './line';
import {passengerDemand} from './demand';
import {curvature} from './geometry';
import {crossings,closure,warningRadius,warningGain} from './crossings';
import {bogies,switchSites,ease,inFork} from './layout';
import {adList,ads,braking,motors,samples,traction,type AdId,type Clip} from './sfx';
import {BrakeAir,prepareTrainClip} from './trainSounds';
import {getClipOverride,resolveClipUrl,sfxIsMuted,sfxPitchScale,sfxVolumeScale} from './sfxOverrides';
import {announcerLabels,approachDistance,createAnnouncer,type AnnouncerMode,type Conductor} from './announcer';
import type {Driving} from './driving';

const running=['run0','run2','run4','run6'] as const;
const bands=[15,35,60,80];

const envClips=new Set<Clip>(['crossingBell','crossingTetot','crossingPulse','station','envStation','envCity','ambCabin','ambPlatform']);
const storageKey='jaboden.audio.v2';

export type OpposingTrain=import('./crossings').Movement & {id?:string};
export type AudioChannel='master'|'sfx'|'env'|'announcer'|'ads';
export type AudioMix=Record<AudioChannel,number>;
export const defaultMix: AudioMix={master:1,sfx:1,env:1,announcer:1,ads:1};

type Layer={url:string;node:AudioBufferSourceNode;gain:AudioParam;panner?:StereoPannerNode;volume:number;rate:number};
type CachedClip={url:string;buffer:Promise<AudioBuffer>;seconds?:number};
type OpposingState={front:number;clock:number;speed:number;ahead:number};
type BodyMotion={bankRoll:number;swayRoll:number;joltRoll:number};

function clamp01(v:number){return Math.max(0,Math.min(1,Number.isFinite(v)?v:0))}

function loadStoredMix():AudioMix{
  try{
    const raw=localStorage.getItem(storageKey);
    if(!raw)return {...defaultMix};
    const parsed=JSON.parse(raw) as Partial<AudioMix>;
    return {
      master:clamp01(parsed.master??defaultMix.master),
      sfx:clamp01(parsed.sfx??defaultMix.sfx),
      env:clamp01(parsed.env??defaultMix.env),
      announcer:clamp01(parsed.announcer??defaultMix.announcer),
      ads:clamp01(parsed.ads??defaultMix.ads),
    };
  }catch{
    return {...defaultMix};
  }
}

// Duration in seconds and level trims for the five original spots. The two
// long recordings are about 6 dB quieter than the short data spot.
const spotInfo:Record<AdId,{seconds:number;gain:number}>={
  dialog:{seconds:70.8,gain:1.20},dataSpot:{seconds:12,gain:.64},
  krlAccess:{seconds:31.25,gain:1.18},wifiKrl:{seconds:17.14,gain:.75},
  sarungAtlas:{seconds:14.85,gain:.92},
};

function spotRoom(run:Driving){
  const speed=Math.max(22.23,run.speed,run.limit/3.6);
  return (run.remaining-Math.max(425,approachDistance(run,speed)))/speed;
}

// Draw without replacement among spots that fit. A long spot can wait for
// a longer leg without blocking a new round of the shorter ones.
function adRotation(){
  const key='jaboden.ads.played';
  let played:AdId[]=[];
  try{
    const saved=JSON.parse(localStorage.getItem(key)??'[]');
    if(Array.isArray(saved))played=saved.filter(id=>adList.includes(id));
  }catch{/* Private browsing can disable storage. */}
  function draw(eligible:AdId[]):AdId|undefined{
    const fresh=eligible.filter(id=>!played.includes(id));
    const pool=fresh.length?fresh:eligible.filter(id=>id!==played.at(-1));
    return pool.length?pool[Math.floor(Math.random()*pool.length)]:undefined;
  }
  function started(id:AdId,eligible:AdId[]){
    if(played.includes(id))played=played.filter(prev=>!eligible.includes(prev));
    played.push(id);
    try{localStorage.setItem(key,JSON.stringify(played))}catch{/* Keep the in-memory round. */}
  }
  return {draw,started};
}

// Mono ceiling speaker, cabinet resonance and early reflections from the
// carriage walls. Keep the ad, crew mic and automatic voice in the same space.
function carriageSpeakers(ac:AudioContext,master:GainNode){
  const input=ac.createBiquadFilter(),presence=ac.createBiquadFilter(),cone=ac.createBiquadFilter();
  input.channelCountMode='explicit';
  input.channelCount=1;
  input.type='highpass';
  input.frequency.value=220;
  presence.type='peaking';
  presence.frequency.value=1850;
  presence.Q.value=1.15;
  presence.gain.value=2.6;
  cone.type='lowpass';
  cone.frequency.value=5050;
  const direct=ac.createStereoPanner(),level=ac.createGain();
  input.connect(presence).connect(cone).connect(direct).connect(level).connect(master);
  const walls=ac.createBiquadFilter();
  walls.type='lowpass';
  walls.frequency.value=2950;
  const room=ac.createGain();
  cone.connect(walls).connect(room);
  for(const [seconds,pan,amount] of [[.011,-.86,.22],[.023,.8,.16],[.043,-.28,.086]]){
    const delay=ac.createDelay(.05),side=ac.createStereoPanner(),bounce=ac.createGain();
    delay.delayTime.value=seconds;
    side.pan.value=pan;
    bounce.gain.value=amount;
    room.connect(delay).connect(side).connect(bounce).connect(level);
  }
  function position(run:Driving,yaw:number){
    const now=ac.currentTime,open=run.doorProgress;
    const distance=run.camera===3?1/(1+Math.abs(run.remaining)/55):1;
    const volume=run.outside?(.32+.45*open)*distance:.93;
    const cutoff=run.outside?1900+2750*open:5050;
    const pan=run.camera===3?Math.sign(run.doorSide)*.38:Math.sin(yaw)*(run.rear?-.26:.26);
    level.gain.setTargetAtTime(volume,now,.09);
    cone.frequency.setTargetAtTime(cutoff,now,.09);
    room.gain.setTargetAtTime(run.outside?.24+.32*open:1-.3*open,now,.11);
    direct.pan.setTargetAtTime(pan,now,.09);
    return volume;
  }
  return {input,position};
}

export function trainAudio(
  button:HTMLButtonElement,
  announcerButton?:HTMLButtonElement,
  mixerRoot?:HTMLElement,
){
  let context:AudioContext|undefined,master:GainNode,sfxBus:GainNode,envBus:GainNode,paBus:GainNode,adBus:GainNode;
  let trainBus:GainNode,exterior:BiquadFilterNode,underfloor:BiquadFilterNode;
  let speakers:ReturnType<typeof carriageSpeakers>;
  const announcer=createAnnouncer();
  const crewKey='jaboden.conductor';
  try{
    const selected=localStorage.getItem(crewKey);
    if(selected==='pria'||selected==='wanita')announcer.setConductor(selected);
  }catch{/* Storage unavailable */}
  const clips=new Map<Clip,CachedClip>();
  const adClips=new Map<AdId,CachedClip>();
  const layers=new Map<Clip,Layer>();
  const voices=new Map<Clip,AudioBufferSourceNode>();
  let adVoice:AudioBufferSourceNode|undefined;
  let adSeq=0,adLeg='',nextAd=0;
  const rotation=adRotation();
  const mixVol:AudioMix=loadStoredMix();
  let enabled=true,active=false,generation=0,warning=false;
  let hornRequest=0;
  let trip:Driving|undefined,doors:Driving['doorPhase']='closed';
  let previous=0,notch=0,gear=1,moving=false;
  let air=new BrakeAir(),lastElapsed=0,pumpLoopAt=Infinity;
  let springRoll=0,nextSpring=0,nextPoint=0;
  const opposingState=new Map<string,OpposingState>();
  const lastWhoosh=new Map<string,number>();

  function busFor(id:Clip){
    if(envClips.has(id))return id==='ambCabin'?envBus:exterior;
    if(id==='alarm'||id==='passbyBody'||id==='passbyWhoosh')return sfxBus;
    if(id.startsWith('run')||id.startsWith('flange')||id.startsWith('motor')||
       id.startsWith('points')||id==='shoe')return underfloor;
    return trainBus;
  }

  let ducked=false;
  function applyBusGains(){
    if(!context||!master)return;
    const now=context.currentTime;
    master.gain.setTargetAtTime(enabled?mixVol.master:0,now,.03);
    sfxBus.gain.setTargetAtTime(mixVol.sfx*(ducked ? .64:1),now,ducked ? .06:.38);
    envBus.gain.setTargetAtTime(mixVol.env*(ducked ? .56:1),now,ducked ? .075:.42);
    paBus.gain.setTargetAtTime(mixVol.announcer,now,.03);
    adBus.gain.setTargetAtTime(mixVol.ads,now,.03);
  }

  function persistMix(){
    try{localStorage.setItem(storageKey,JSON.stringify(mixVol))}catch{/* ignore */}
  }

  function load(id:Clip){
    const cached=clips.get(id);
    const url=resolveClipUrl(id,samples[id]);
    if(cached?.url===url)return cached.buffer;
    const ac=context!;
    const custom=getClipOverride(id)?.customFile;
    const buffer=fetch(url).then(async response=>{
      if(!response.ok)throw Error(String(response.status));
      const decoded=await ac.decodeAudioData(await response.arrayBuffer());
      return custom?decoded:prepareTrainClip(ac,id,decoded);
    });
    buffer.catch(error=>{
      console.warn('Rekaman gagal dimuat',id,error);
      button.title='Rekaman tidak tersedia sepenuhnya';
      if(clips.get(id)?.buffer===buffer)clips.delete(id);
    });
    clips.set(id,{url,buffer});
    return buffer;
  }

  function loadAd(id:AdId){
    const cached=adClips.get(id);
    const url=resolveClipUrl('ad:'+id,ads[id]);
    if(cached?.url===url)return cached.buffer;
    const ac=context!;
    const buffer=fetch(url).then(async response=>{
      if(!response.ok)throw Error(String(response.status));
      const decoded=await ac.decodeAudioData(await response.arrayBuffer());
      const entry=adClips.get(id);
      if(entry?.url===url)entry.seconds=decoded.duration;
      return decoded;
    });
    buffer.catch(error=>{
      console.warn('Klip iklan gagal dimuat',id,error);
      if(adClips.get(id)?.buffer===buffer)adClips.delete(id);
    });
    adClips.set(id,{url,buffer});
    return buffer;
  }

  function stopAd(){
    adSeq++;
    if(!adVoice)return;
    try{
      adVoice.onended=null;
      adVoice.stop();
      adVoice.disconnect();
    }catch{/* ignore */}
    adVoice=undefined;
    announcer.hold(false);
  }

  async function playAd(requested?:AdId,automatic=false){
    const ac=context,stamp=generation;
    if(!ac||!enabled||!active||mixVol.ads<=.005)return;
    if(adVoice||announcer.isPlaying())return;
    const room=automatic&&trip?spotRoom(trip):Infinity;
    const eligible=adList.filter(id=>{
      const key='ad:'+id,url=resolveClipUrl(key,ads[id]),entry=adClips.get(id);
      // A replacement may be much shorter than the original. Check the
      // decoded duration again before reserving the PA channel.
      const seconds=entry?.url===url?entry.seconds:undefined;
      const estimate=seconds??(url===ads[id]?spotInfo[id].seconds:0);
      return sfxVolumeScale(key)>0 && estimate/sfxPitchScale(key)+2<=room;
    });
    const id=requested??rotation.draw(eligible);
    if(!id||!eligible.includes(id))return;
    const token=++adSeq;
    const buffer=await loadAd(id).catch(()=>undefined);
    if(!buffer||generation!==stamp||token!==adSeq||!enabled||!active)return;
    if(adVoice||announcer.isPlaying()||sfxVolumeScale('ad:'+id)===0)return;
    const rate=sfxPitchScale('ad:'+id),duration=buffer.duration/rate;
    if(automatic&&(!trip||trip.arrived||trip.emergency||trip.pedalCountdown||trip.gear<=0||
        trip.speed<=6||spotRoom(trip)<duration+2))return;
    announcer.hold(true);
    const source=ac.createBufferSource(),gain=ac.createGain();
    source.buffer=buffer;
    source.playbackRate.value=rate;
    gain.gain.value=spotInfo[id].gain*sfxVolumeScale('ad:'+id);
    source.connect(gain).connect(adBus);
    adVoice=source;
    source.onended=()=>{
      if(adVoice===source){adVoice=undefined;announcer.hold(false)}
      source.disconnect();
      gain.disconnect();
    };
    source.start();
    rotation.started(id,eligible);
    if(automatic&&trip)nextAd=trip.elapsed+duration+14;
  }

  // One reusable source per loop. The mix can change while its WAV decodes.
  function layer(id:Clip,volume:number,rate=1,pan?:number){
    const ac=context!;
    volume*=sfxVolumeScale(id);
    rate*=sfxPitchScale(id);
    let item=layers.get(id);
    if(!item && volume<=0)return;
    const url=resolveClipUrl(id,samples[id]);
    if(item && item.url!==url){
      if(item.node.buffer)item.node.stop();
      layers.delete(id);
      item=undefined;
      if(volume<=0)return;
    }
    if(!item){
      const node=ac.createBufferSource(),output=ac.createGain();
      output.gain.value=0;
      node.loop=true;
      let dest:AudioNode=busFor(id);
      // Keep speech from the distant platform as a murmur behind the onboard PA.
      if(id==='ambPlatform'){
        const filter=ac.createBiquadFilter();
        filter.type='lowpass';
        filter.frequency.value=690;
        filter.connect(dest);
        dest=filter;
      }
      let panner:StereoPannerNode|undefined;
      if(pan!==undefined&&typeof ac.createStereoPanner==='function'){
        panner=ac.createStereoPanner();
        panner.pan.value=pan;
        node.connect(output).connect(panner).connect(dest);
      }else{
        node.connect(output).connect(dest);
      }
      const disconnect=()=>{node.disconnect();output.disconnect();panner?.disconnect()};
      node.onended=disconnect;
      item={url,node,gain:output.gain,panner,volume:0,rate:1};
      layers.set(id,item);
      load(id).then(buffer=>{
        if(layers.get(id)!==item)return disconnect();
        node.buffer=buffer;
        node.start();
      },()=>{if(layers.get(id)===item)layers.delete(id);disconnect()});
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
    if(!ac||!enabled||!active||sfxIsMuted(id))return;
    const horn=id==='horn'||id==='secondary';
    const request=horn?++hornRequest:0;
    const buffer=await load(id).catch(()=>undefined);
    if(!buffer||generation!==stamp||(horn&&request!==hornRequest))return;
    if(id==='alarm'&&!warning)return;
    if(id==='cpStart'&&!air.running)return;
    const source=ac.createBufferSource(),gain=ac.createGain();
    source.buffer=buffer;
    source.playbackRate.value=rate*sfxPitchScale(id);
    gain.gain.value=volume*sfxVolumeScale(id);
    const dest=busFor(id);
    let panner:StereoPannerNode|undefined;
    if(pan!==undefined&&typeof ac.createStereoPanner==='function'){
      panner=ac.createStereoPanner();
      panner.pan.value=pan;
      source.connect(gain).connect(panner).connect(dest);
    }else{
      source.connect(gain).connect(dest);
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
      const full=buffer.duration>=2.18;
      source.loopStart=full ? .58:0;
      source.loopEnd=full?2.18:buffer.duration;
      source.start(0,full?1.22:0);
    }else source.start();
    return source;
  }

  function start(){
    if(!window.AudioContext){button.disabled=true;return}
    if(!context){
      context=new AudioContext();
      master=context.createGain();
      master.gain.value=enabled?mixVol.master:0;
      const limiter=context.createDynamicsCompressor();
      limiter.threshold.value=-6;
      limiter.ratio.value=12;
      limiter.knee.value=4;
      master.connect(limiter).connect(context.destination);

      sfxBus=context.createGain();
      sfxBus.gain.value=mixVol.sfx;
      sfxBus.connect(master);
      trainBus=context.createGain();
      trainBus.connect(sfxBus);
      underfloor=context.createBiquadFilter();
      underfloor.type='lowpass';
      underfloor.frequency.value=4200;
      underfloor.connect(trainBus);

      envBus=context.createGain();
      envBus.gain.value=mixVol.env;
      envBus.connect(master);
      exterior=context.createBiquadFilter();
      exterior.type='lowpass';
      exterior.frequency.value=14000;
      exterior.connect(envBus);

      paBus=context.createGain();
      paBus.gain.value=mixVol.announcer;
      speakers=carriageSpeakers(context,master);
      paBus.connect(speakers.input);

      adBus=context.createGain();
      adBus.gain.value=mixVol.ads;
      adBus.connect(speakers.input);

      announcer.attach(context,paBus);
    }
    applyBusGains();
    void context.resume();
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

  function stopPumpLoop(fade:boolean){
    pumpLoopAt=Infinity;
    const loop=layers.get('cpLoop');
    if(!loop)return;
    layers.delete('cpLoop');
    if(loop.node.buffer){
      const now=loop.node.context.currentTime;
      if(fade)loop.gain.setTargetAtTime(0,now,.035);
      loop.node.stop(fade?now+.2:now);
    }
  }

  function pneumatics(run:Driving){
    const dt=Math.max(0,run.elapsed-lastElapsed);
    lastElapsed=run.elapsed;
    const stroke=doors!==run.doorPhase&&(run.doorPhase==='opening'||run.doorPhase==='closing');
    const wasRunning=air.running;
    const burst=air.advance(dt,run.notch,run.emergency,stroke);
    if(burst)void play('airUp',(run.outside ? .32:.74)*(.56+.44*ease(burst,0,400)));

    const level=run.outside ? .32:.46;
    if(!wasRunning&&air.running){
      const cycle=air;
      // Keep the loop aligned with the actual attack, including pitch overrides
      // and pauses. A muted or missing attack should still allow the loop.
      void play('cpStart',level).then(source=>{
        if(air!==cycle||!air.running)return;
        const duration=source?.buffer?source.buffer.duration/source.playbackRate.value:0;
        pumpLoopAt=context!.currentTime+Math.max(0,duration-.09);
      });
    }else if(wasRunning&&!air.running){
      voices.get('cpStart')?.stop();
      stopPumpLoop(true);
      void play('cpEnd',level);
    }
    if(air.running&&context!.currentTime>=pumpLoopAt)layer('cpLoop',level);
  }

  function trackSounds(run:Driving,yaw:number,body?:BodyMotion){
    const speed=run.speed;
    const curve=Math.max(curvature(run.position-run.direction*bogies[0]),
      curvature(run.position-run.direction*bogies[1])*.78);
    // Crossfade the two rolling textures under the high flange squeal.
    // Flange2 has considerably hotter peaks than Flange1.
    const contact=ease(curve,.00065,.0026)*ease(speed,1,7)*(run.outside ? 1:.6);
    const tight=ease(curve,.0015,.0034);
    layer('flange1',contact*Math.sqrt(1-tight)*.105);
    layer('flange2',contact*Math.sqrt(tight)*.085);
    layer('flange',contact*ease(curve,.0013,.005)*.26);

    // Surveyed switch sites have positions only. Treat closely spaced toes
    // and the Citayam fork as groups. Each recording already spans several axles.
    let crossed=false;
    const continuous=Math.abs(run.position-previous)<12;
    if(speed>0&&continuous){
      const offset=run.direction*bogies[run.gear<0?1:0];
      const sites=switchSites();
      for(let i=0;i<sites.length;i++){
        const point=sites[i];
        const at=point+offset;
        if(!((previous<at&&run.position>=at)||(previous>at&&run.position<=at)))continue;
        crossed=true;
        if(run.elapsed<nextPoint)break;
        const group=inFork(point)||point-(sites[i-1]??-Infinity)<45||(sites[i+1]??Infinity)-point<45;
        const id=speed<9?'points2':group||speed>=18?'points1':'points';
        const level=(run.outside ? .88:.69)*(.4+.6*ease(speed,0,12));
        void play(id,level*(id==='points2' ? .68:1),.93+.14*ease(speed,2,22));
        nextPoint=run.elapsed+1.25;
        break;
      }
    }
    if(body){
      const roll=body.bankRoll+body.swayRoll;
      if(!continuous||speed<1.2)springRoll=roll;
      const delta=roll-springRoll;
      const jolt=crossed?body.joltRoll:0;
      if(speed>=1.2&&run.elapsed>=nextSpring&&(Math.abs(jolt)>.0004||Math.abs(delta)>.014)){
        // Local +X points left. Positive roll compresses the right spring.
        const side=Math.sign(jolt||delta);
        const strength=Math.max(ease(Math.abs(jolt),0,.005),ease(Math.abs(delta),.01,.04));
        const pan=side*.63*Math.cos(yaw)*(run.rear?-1:1);
        void play(side<0?'springL':'springR',(run.outside ? .55:1.12)*(.48+.52*strength),.94+.1*strength,pan);
        springRoll=roll;
        nextSpring=run.elapsed+2.2;
      }
    }
    previous=run.position;
  }

  let platformGain=1;
  function platform(name:string,clock:number){
    platformGain=.12+.95*passengerDemand(name,clock);
    if(context&&enabled&&active&&!trip){
      layer('envStation',.58*platformGain,1,-.21*.72);
      layer('ambPlatform',.18*platformGain,1,-.21);
    }
  }
  function mix(run?:Driving,traffic?:OpposingTrain[],yaw=0,body?:BodyMotion){
    if(!context||!enabled||!active)return;
    const near=run?Math.min(Math.abs(run.position-run.startZ),Math.abs(run.remaining)):0;
    const opening=run?.doorProgress??0;
    // Door side is defined relative to the direction of travel.
    const platformPan=run?(run.doorSide>0?-1:1)*(run.camera===1?.64*Math.cos(yaw):
      run.camera===2?.44*Math.cos(yaw-.36)*(run.rear?-1:1):-.32):-.21;
    const onPlatform=run?.camera===3;
    const stationDistance=onPlatform?0:near;
    const stationNear=Math.max(0,1-stationDistance/165);
    // Camera 3 stays at the target platform. Keep its crowd in place and
    // let the approaching train grow louder independently of the street.
    const trainGain=onPlatform?1/(1+Math.abs(run.remaining)/42):1;
    trainBus.gain.setTargetAtTime(trainGain,context.currentTime,.085);
    const trackCutoff=run?.outside?2400+10800*trainGain:4200+3200*opening;
    underfloor.frequency.setTargetAtTime(trackCutoff,context.currentTime,.1);
    exterior.frequency.setTargetAtTime(run&&!run.outside?1750+7600*opening:14000,context.currentTime,.1);

    // Living multi-layer environment staging:
    // 1) KAI Westminster chime near stations / Manggarai platform
    const chimeLevel=run
      ?(run.outside ? .19+.04*opening:.07+.06*opening)*Math.max(0,1-stationDistance/145)
      :.34;
    layer('station',chimeLevel,1,platformPan*.36);
    // 2) Living commuter platform concourse murmur & station bustle
    const platformCrowd=run
      ?(run.outside?.48+.14*opening:.21+.22*opening)*stationNear
      :.58;
    const gain=run?.last&&run.target
      ?.12+.95*passengerDemand((!onPlatform&&Math.abs(run.position-run.startZ)<Math.abs(run.remaining)?run.last:run.target).name,run.clock)
      :platformGain;
    layer('envStation',platformCrowd*gain,1,platformPan*.72);
    // 3) Living Jakarta-Depok urban twilight corridor breeze & distant road flow
    const cityAir=run
      ?(run.outside ? .48:.14+.12*opening)
      :.46;
    layer('envCity',cityAir*(1+.26*Math.sin((run?.viewZ??0)/97)),1,platformPan*.35);
    layer('ambPlatform',gain*stationNear*(run?(run.outside?.13:.05)+.075*opening:.18),1,platformPan);
    layer('ambCabin',run?trainGain*ease(run.speed,1,9)*(run.outside ? .045+.06*opening:.19):0,run?.speed?Math.min(1.08,.87+run.speed*.01):1,-platformPan*.28);

    announcer.update(run);
    if(!run){
      stopAd();
      layer('passbyBody',0,1,0);
      return;
    }

    const speakerGain=speakers.position(run,yaw);
    adBus.gain.setTargetAtTime(mixVol.ads*(run.pedalCountdown ? .16:1),context.currentTime,.08);

    // Reserve the approach window before starting a spot. Always allow
    // the current recording to finish, including across the leg boundary.
    const legKey=run.last.code+'-'+run.target.code;
    if(legKey!==adLeg){
      adLeg=legKey;
      nextAd=run.elapsed+13;
    }
    if(announcer.isPlaying()||run.arrived||run.remaining<400||run.emergency){
      nextAd=Math.max(nextAd,run.elapsed+4);
    }else if(!adVoice&&announcer.readyForSpot()&&!run.pedalCountdown&&run.gear>0&&run.speed>6&&run.elapsed>=nextAd){
      const room=spotRoom(run);
      nextAd=run.elapsed+5;
      if(mixVol.announcer>.005&&announcer.remind(run,room)){
        nextAd=run.elapsed+14;
      }else if(mixVol.ads>.005)void playAd(undefined,true);
    }

    const speaking=speakerGain>.2&&((announcer.isPlaying()&&mixVol.announcer>.005)||Boolean(adVoice&&mixVol.ads>.005));
    if(speaking!==ducked){
      ducked=speaking;
      applyBusGains();
    }
    controls(run);
    pneumatics(run);
    if(doors!==run.doorPhase){
      doors=run.doorPhase;
      const doorLevel=speaking ? .135:.31;
      if(doors==='opening')void play('openDoor',doorLevel,1,platformPan);
      if(doors==='closing')void play('closeDoor',doorLevel,1,platformPan);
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
    trackSounds(run,yaw,body);
    if(!moving&&speed>.03&&speed<3&&near<30&&run.gear>0)void play('departure',run.outside ? .73:.41);
    if(speed>.03)moving=true;
    if(speed===0&&moving){
      moving=false;
      voices.get('departure')?.stop();
    }

    // Opposing train pass-by Doppler rush & aerodynamic nose slap using TRUE relative speed.
    // Stopped opposing trains produce ZERO high-speed rush when the player is stopped/crawling!
    const listenerZ=run.viewZ;
    let nearest=warningRadius,site:ReturnType<typeof crossings>[number]|undefined;
    for(const s of crossings()){
      const d=Math.abs(s.z-listenerZ);
      if(d<nearest){nearest=d;site=s}
    }
    const audible=site?closure(site.z,run.position,run.direction,traffic)*
      warningGain(nearest)*(run.outside?.63:.34):0;
    for(const id of ['crossingBell','crossingPulse','crossingTetot'] as const)
      if(layers.has(id)||site?.sample===id)layer(id,site?.sample===id?audible:0);
    // Opposing traffic is on the driver's left. Orbiting to the other side
    // of a cab reverses the stereo field continuously.
    const sidePan=run.camera===1 ? -.72*Math.cos(yaw)
      :run.camera===2 ? (run.rear?-.62:.62)*Math.cos(yaw-.36) : run.doorSide>0 ? -.32 : .58;
    let bodyLevel=0,bodyRate=1,bodyPan=sidePan;
    const seen=new Set<string>();
    if(traffic?.length){
      for(let i=0;i<traffic.length;i++){
        const other=traffic[i];
        const same=other.dir===run.direction;
        const pan=other.right?-sidePan:sidePan;
        const length=other.length??trainLength;
        const key=other.id??('t'+i);
        seen.add(key);
        // Signed distance to the nose in the train's own direction of travel.
        const ahead=other.dir*(listenerZ-other.front);
        const prev=opposingState.get(key);
        let oppSpeed=prev?.speed??0;
        if(prev){
          const dt=run.clock-prev.clock;
          if(dt>.0005){
            const inst=Math.min(34,Math.abs(other.front-prev.front)/dt);
            oppSpeed=inst<.15?oppSpeed*.45:oppSpeed*.55+inst*.45;
          }else if(Math.abs(other.front-prev.front)<.05){
            oppSpeed=0;
          }
        }
        opposingState.set(key,{front:other.front,clock:run.clock,speed:oppSpeed,ahead});

        const relSpeed=Math.abs((run.camera===3?0:speed*run.gear)+(same?-oppSpeed:oppSpeed));
        const speedFactor=ease(relSpeed,4.2,26);
        const speedScale=Math.min(1.24,Math.max(.76,.70+relSpeed/52));

        // Aerodynamic nose slap only triggers at realistic closing speeds (>= 9.5 m/s ≈ 34 km/h)
        if(prev&&relSpeed>=9.5&&((prev.ahead>14&&ahead<=14&&ahead>-45)||(same&&prev.ahead<-14&&ahead>=-14&&ahead<45))){
          const now=context.currentTime;
          if(now-(lastWhoosh.get(key)??-99)>8){
            lastWhoosh.set(key,now);
            const whooshStrength=ease(relSpeed,9.5,32);
            void play('passbyWhoosh',(run.outside ? .78:.56)*(.35+.75*whooshStrength),speedScale,pan);
          }
        }
        // Envelope across the passing consist, scaled strictly by real relative speed
        const env=ahead>0
          ? ease(46-ahead,0,46)
          : ahead>=-length
            ? 1
            : ease(48-(-length-ahead),0,48);
        const level=env*speedFactor;
        if(level>bodyLevel){
          bodyLevel=level;bodyPan=pan;
          const doppler=ahead>0 ? 1+.11*(ahead/46) : ahead>=-length ? 1-.06*(-ahead/length) : .94-.08*Math.min(1,(-length-ahead)/48);
          bodyRate=doppler*speedScale;
        }
      }
    }
    for(const k of opposingState.keys())if(!seen.has(k))opposingState.delete(k);
    layer('passbyBody',bodyLevel*(run.outside ? .58:.36),bodyRate,bodyPan);
  }

  function setActive(playing:boolean,run?:Driving){
    // Suspend the shared audio clock on manual pause so a sentence and its
    // queued clips resume exactly where playback left off.
    if(context&&trip&&trip===run){
      active=playing;
      if(playing&&enabled){start();mix(run)}
      else void context.suspend();
      return;
    }
    generation++;
    stopPumpLoop(false);
    air=new BrakeAir();
    lastElapsed=run?.elapsed??0;
    springRoll=nextSpring=nextPoint=0;
    active=playing;
    warning=false;
    trip=run;
    doors=run?.doorPhase??'closed';
    previous=run?.position??0;
    moving=(run?.speed??0)>.03;
    notch=run?.notch??0;
    gear=run?.gear??1;
    opposingState.clear();
    lastWhoosh.clear();
    for(const source of voices.values())source.stop();
    voices.clear();
    announcer.stop();
    ducked=false;
    stopAd();
    announcer.resetLeg();
    adLeg='';
    nextAd=0;
    if(context)for(const item of layers.values()){
      item.gain.cancelScheduledValues(context.currentTime);
      item.gain.value=item.volume=0;
    }
    if(playing&&enabled){
      start();
      if(!context)return;
      if(run)for(const id of [
        'horn','alarm','openDoor','closeDoor','pedalDown','pedalUp','pedalReset','passbyWhoosh',
        'crossingTetot','crossingBell','crossingPulse','points','points1','points2','springL','springR',
        'airUp','cpStart','cpLoop','cpEnd',
      ] as const)void load(id);
      mix(run);
    }else if(context)void context.suspend();
  }

  function syncSoundUi(){
    const audible=enabled&&mixVol.master>.005;
    if(!mixerRoot)button.setAttribute('aria-pressed',String(audible));
    button.dataset.muted=String(!audible);
    button.setAttribute('aria-label',mixerRoot?'Pengaturan simulator':(audible?'Matikan suara':'Nyalakan suara'));
    if(!mixerRoot)return;
    const muteBtn=mixerRoot.querySelector<HTMLButtonElement>('#audio-mute');
    if(muteBtn){
      muteBtn.textContent=enabled?'Bisukan':'Aktifkan';
      muteBtn.setAttribute('aria-pressed',String(!enabled));
    }
    for(const input of mixerRoot.querySelectorAll<HTMLInputElement>('input[data-vol]')){
      const ch=input.dataset.vol as AudioChannel;
      const pct=Math.round(mixVol[ch]*100);
      if(input.value!==String(pct))input.value=String(pct);
      const out=input.closest('label')?.querySelector('output');
      if(out)out.textContent=pct+'%';
    }
  }

  function setMuted(muted:boolean){
    enabled=!muted;
    syncSoundUi();
    setActive(active,trip);
  }

  function setVolume(channel:AudioChannel,value:number){
    mixVol[channel]=clamp01(value);
    if(channel==='ads'&&mixVol.ads<=.005)stopAd();
    persistMix();
    applyBusGains();
    syncSoundUi();
  }

  function resetVolumes(){
    Object.assign(mixVol,defaultMix);
    enabled=true;
    persistMix();
    applyBusGains();
    syncSoundUi();
    setActive(active,trip);
  }

  function closeMixer(){
    if(!mixerRoot||mixerRoot.hidden)return;
    if(mixerRoot instanceof HTMLDialogElement&&mixerRoot.open)mixerRoot.close();
    mixerRoot.hidden=true;
    button.setAttribute('aria-expanded','false');
  }
  function isMixerOpen(){
    return Boolean(mixerRoot&&!mixerRoot.hidden);
  }

  if(mixerRoot){
    if(mixerRoot instanceof HTMLDialogElement){
      mixerRoot.addEventListener('cancel',e=>{e.preventDefault();closeMixer()});
      mixerRoot.addEventListener('click',e=>{
        if(e.target!==mixerRoot)return;
        const r=mixerRoot.getBoundingClientRect();
        if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeMixer();
      });
      for(const id of ['#settings-close','#settings-done'])mixerRoot.querySelector(id)?.addEventListener('click',closeMixer);
    }
    button.setAttribute('aria-expanded','false');
    button.onclick=(event)=>{
      event.stopPropagation();
      const open=mixerRoot.hidden;
      if(!open){closeMixer();return}
      mixerRoot.hidden=false;
      button.setAttribute('aria-expanded','true');
      syncSoundUi();syncAnnouncerButton();
      if(mixerRoot instanceof HTMLDialogElement)mixerRoot.showModal();
      mixerRoot.dispatchEvent(new Event('settings-open'));
    };
    mixerRoot.addEventListener('click',e=>e.stopPropagation());
    mixerRoot.addEventListener('pointerdown',e=>e.stopPropagation());
    for(const input of mixerRoot.querySelectorAll<HTMLInputElement>('input[data-vol]')){
      input.addEventListener('input',()=>{
        const ch=input.dataset.vol as AudioChannel;
        setVolume(ch,Number(input.value)/100);
      });
    }
    for(const paBtn of mixerRoot.querySelectorAll<HTMLButtonElement>('button[data-pa]')){
      paBtn.addEventListener('click',()=>{
        setAnnouncerMode(paBtn.dataset.pa as AnnouncerMode);
      });
    }
    for(const option of mixerRoot.querySelectorAll<HTMLButtonElement>('button[data-conductor]')){
      option.addEventListener('click',()=>setConductor(option.dataset.conductor as Conductor));
    }
    mixerRoot.querySelector<HTMLButtonElement>('#audio-mute')?.addEventListener('click',()=>{
      setMuted(enabled);
    });
    mixerRoot.querySelector<HTMLButtonElement>('#audio-reset')?.addEventListener('click',()=>{
      resetVolumes();
    });
    document.addEventListener('click',()=>closeMixer());
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&isMixerOpen()){e.preventDefault();closeMixer();e.stopImmediatePropagation()}});
  }else{
    button.onclick=()=>{
      setMuted(enabled);
      button.blur();
    };
  }
  syncSoundUi();

  function setConductor(value:Conductor){
    announcer.setConductor(value);
    try{localStorage.setItem(crewKey,value)}catch{/* Storage unavailable */}
    syncAnnouncerButton();
  }

  function syncAnnouncerButton(){
    const mode=announcer.getMode();
    if(announcerButton){
      announcerButton.textContent=announcerLabels[mode];
      announcerButton.setAttribute('aria-pressed',String(mode!=='off'));
      announcerButton.setAttribute('aria-label','Gaya pengumuman: '+announcerLabels[mode]);
    }
    if(mixerRoot){
      for(const option of mixerRoot.querySelectorAll<HTMLButtonElement>('button[data-conductor]')){
        option.setAttribute('aria-pressed',String(option.dataset.conductor===announcer.conductor()));
        option.disabled=mode==='template'||mode==='off';
      }
      for(const paBtn of mixerRoot.querySelectorAll<HTMLButtonElement>('button[data-pa]')){
        paBtn.setAttribute('aria-pressed',String(paBtn.dataset.pa===mode));
      }
    }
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
    const level=trip.outside?(pressed ? .11:.16):(pressed ? .46:.72);
    void play(pressed?'pedalDown':'pedalUp',level);
  }
  function announce(){
    if(!enabled||!active||!trip)return;
    start();
    announcer.announce(trip);
  }
  function playPromo(id?:AdId){
    if(!enabled||!active)return;
    start();
    void playAd(id);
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
  return {
    paBusy:()=>enabled&&mixVol.master>0&&mixVol.announcer>0&&context?.state==='running'&&announcer.isPlaying(),
    setActive,mix,platform,horn,pedal,announce,playPromo,
    cycleAnnouncer,setAnnouncerMode,setConductor,announcerMode:announcer.getMode,
    setVolume,setMuted,resetVolumes,closeMixer,isMixerOpen,
    getMix:()=>({...mixVol}),
  };
}
