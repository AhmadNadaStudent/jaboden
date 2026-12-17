import {trainLength} from './line';
import {passengerDemand} from './demand';
import {curvature} from './geometry';
import {crossings,closure,warningRadius,warningGain} from './crossings';
import {bogies,switchSites,ease} from './layout';
import {adList,ads,braking,motors,samples,traction,type AdId,type Clip} from './sfx';
import {announcerLabels,createAnnouncer,type AnnouncerMode,type Conductor} from './announcer';
import type {Driving} from './driving';

const running=['run0','run2','run4','run6'] as const;
const bands=[15,35,60,80];

const envClips=new Set<Clip>(['crossingBell','crossingTetot','crossingPulse','station','envStation','envCity','ambCabin','ambPlatform']);
const storageKey='jaboden.audio.v2';

export type OpposingTrain=import('./crossings').Movement & {id?:string};
export type AudioChannel='master'|'sfx'|'env'|'announcer'|'ads';
export type AudioMix=Record<AudioChannel,number>;
export const defaultMix: AudioMix={master:1,sfx:1,env:1,announcer:1,ads:1};

type Layer={node:AudioBufferSourceNode;gain:AudioParam;panner?:StereoPannerNode;volume:number;rate:number};
type OpposingState={front:number;clock:number;speed:number;ahead:number};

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

// PA and adverts share one set of ceiling speakers. Two short, filtered
// reflections put the dry mono signal between the walls without a feedback loop.
function carriageSpeakers(ac:AudioContext,master:GainNode){
  const input=ac.createBiquadFilter(),direct=ac.createStereoPanner(),level=ac.createGain();
  input.type='lowpass';
  input.frequency.value=9000;
  input.connect(direct).connect(level).connect(master);
  const walls=ac.createBiquadFilter();
  walls.type='lowpass';
  walls.frequency.value=3600;
  input.connect(walls);
  for(const [seconds,pan,amount] of [[.013,-.86,.18],[.026,.8,.13]]){
    const delay=ac.createDelay(.05),side=ac.createStereoPanner(),bounce=ac.createGain();
    delay.delayTime.value=seconds;
    side.pan.value=pan;
    bounce.gain.value=amount;
    walls.connect(delay).connect(side).connect(bounce).connect(level);
  }
  function position(run:Driving,yaw:number){
    const now=ac.currentTime,open=run.doorProgress;
    const distance=run.camera===3?1/(1+Math.abs(run.remaining)/55):1;
    const volume=run.outside?(.43+.42*open)*distance:.96;
    const cutoff=run.outside?2550+4050*open:9000;
    const pan=run.camera===3?Math.sign(run.doorSide)*.38:Math.sin(yaw)*.23;
    level.gain.setTargetAtTime(volume,now,.09);
    input.frequency.setTargetAtTime(cutoff,now,.09);
    direct.pan.setTargetAtTime(pan,now,.09);
  }
  return {input,position};
}

export function trainAudio(
  button:HTMLButtonElement,
  announcerButton?:HTMLButtonElement,
  mixerRoot?:HTMLElement,
){
  let context:AudioContext|undefined,master:GainNode,sfxBus:GainNode,envBus:GainNode,paBus:GainNode,adBus:GainNode,adTone:BiquadFilterNode;
  let speakers:ReturnType<typeof carriageSpeakers>;
  const announcer=createAnnouncer();
  const crewKey='jaboden.conductor';
  try{
    const selected=localStorage.getItem(crewKey);
    if(selected==='pria'||selected==='wanita')announcer.setConductor(selected);
  }catch{/* Storage unavailable */}
  const clips=new Map<Clip,Promise<AudioBuffer>>();
  const adClips=new Map<AdId,Promise<AudioBuffer>>();
  const layers=new Map<Clip,Layer>();
  const voices=new Map<Clip,AudioBufferSourceNode>();
  let adVoice:AudioBufferSourceNode|undefined;
  let adSeq=0,adIndex=0,adLeg='',nextAd=0;
  const lengths:Record<AdId,number>={dialog:71,dataSpot:12,krlAccess:32,wifiKrl:18,sarungAtlas:15};
  const mixVol:AudioMix=loadStoredMix();
  let enabled=true,active=false,generation=0,warning=false;
  let hornRequest=0;
  let trip:Driving|undefined,doors:Driving['doorPhase']='closed';
  let previous=0,notch=0,gear=1,moving=false;
  const opposingState=new Map<string,OpposingState>();
  const lastWhoosh=new Map<string,number>();

  function busFor(id:Clip){return envClips.has(id)?envBus:sfxBus}

  let ducked=false;
  function applyBusGains(){
    if(!context||!master)return;
    const now=context.currentTime;
    master.gain.setTargetAtTime(enabled?mixVol.master:0,now,.03);
    sfxBus.gain.setTargetAtTime(mixVol.sfx*(ducked?.69:1),now,ducked?.065:.38);
    envBus.gain.setTargetAtTime(mixVol.env*(ducked?.56:1),now,ducked?.075:.42);
    paBus.gain.setTargetAtTime(mixVol.announcer,now,.03);
    adBus.gain.setTargetAtTime(mixVol.ads,now,.03);
  }

  function persistMix(){
    try{localStorage.setItem(storageKey,JSON.stringify(mixVol))}catch{/* ignore */}
  }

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

  function loadAd(id:AdId){
    const cached=adClips.get(id);
    if(cached)return cached;
    const ac=context!;
    const buffer=fetch(ads[id]).then(async response=>{
      if(!response.ok)throw Error(String(response.status));
      return ac.decodeAudioData(await response.arrayBuffer());
    });
    buffer.catch(error=>{
      console.warn('Klip iklan gagal dimuat',id,error);
      adClips.delete(id);
    });
    adClips.set(id,buffer);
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

  async function playAd(id:AdId,automatic=false){
    const ac=context,stamp=generation;
    if(!ac||!enabled||!active||mixVol.ads<=.005)return;
    if(adVoice||announcer.isPlaying())return;
    const token=++adSeq;
    const buffer=await loadAd(id).catch(()=>undefined);
    if(!buffer||generation!==stamp||token!==adSeq||!enabled||!active)return;
    if(adVoice||announcer.isPlaying())return;
    if(automatic&&(!trip||trip.arrived||trip.remaining<425+Math.max(trip.speed,22.23)*(buffer.duration+2)))return;
    announcer.hold(true);
    const source=ac.createBufferSource(),gain=ac.createGain();
    source.buffer=buffer;
    gain.gain.value=.76;
    source.connect(gain).connect(adTone);
    adVoice=source;
    source.onended=()=>{
      if(adVoice===source){adVoice=undefined;announcer.hold(false)}
      source.disconnect();
      gain.disconnect();
    };
    source.start();
  }

  // One reusable source per loop. The mix can change while its WAV decodes.
  function layer(id:Clip,volume:number,rate=1,pan?:number){
    const ac=context!;
    let item=layers.get(id);
    if(!item && volume<=0)return;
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
      master.gain.value=enabled?mixVol.master:0;
      const limiter=context.createDynamicsCompressor();
      limiter.threshold.value=-6;
      limiter.ratio.value=12;
      limiter.knee.value=4;
      master.connect(limiter).connect(context.destination);

      sfxBus=context.createGain();
      sfxBus.gain.value=mixVol.sfx;
      sfxBus.connect(master);

      envBus=context.createGain();
      envBus.gain.value=mixVol.env;
      envBus.connect(master);

      paBus=context.createGain();
      paBus.gain.value=mixVol.announcer;
      speakers=carriageSpeakers(context,master);
      paBus.connect(speakers.input);

      adBus=context.createGain();
      adBus.gain.value=mixVol.ads;
      adTone=context.createBiquadFilter();
      adTone.type='lowpass';
      adTone.frequency.value=12000;
      adTone.connect(adBus).connect(speakers.input);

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

  let platformGain=1;
  function platform(name:string,clock:number){
    platformGain=.12+.95*passengerDemand(name,clock);
    if(context&&enabled&&active&&!trip){
      layer('envStation',.58*platformGain,1,-.21*.72);
      layer('ambPlatform',.18*platformGain,1,-.21);
    }
  }
  function mix(run?:Driving,traffic?:OpposingTrain[],yaw=0){
    if(!context||!enabled||!active)return;
    const near=run?Math.min(Math.abs(run.position-run.startZ),Math.abs(run.remaining)):0;
    const opening=run?.doorProgress??0;
    // Door side is defined relative to the direction of travel.
    const platformPan=run?(run.doorSide>0?-1:1)*(run.camera===1?.64*Math.cos(yaw):
      run.camera===2?.44*Math.cos(yaw-.36)*(run.rear?-1:1):-.32):-.21;
    const stationNear=run?Math.max(0,1-near/165):1;

    // Living multi-layer environment staging:
    // 1) KAI Westminster chime near stations / Manggarai platform
    const chimeLevel=run
      ?(run.outside?.21+.06*opening:.09+.08*opening)*Math.max(0,1-near/145)
      :.34;
    layer('station',chimeLevel,1,platformPan*.36);
    // 2) Living commuter platform concourse murmur & station bustle
    const platformCrowd=run
      ?(run.outside?.48+.14*opening:.21+.22*opening)*stationNear
      :.58;
    const gain=run?.last&&run.target
      ?.12+.95*passengerDemand((Math.abs(run.position-run.startZ)<Math.abs(run.remaining)?run.last:run.target).name,run.clock)
      :platformGain;
    layer('envStation',platformCrowd*gain,1,platformPan*.72);
    // 3) Living Jakarta-Depok urban twilight corridor breeze & distant road flow
    const cityAir=run
      ?(run.outside ? .48:.14+.12*opening)
      :.46;
    layer('envCity',cityAir*(1+.26*Math.sin((run?.position??0)/97)));
    layer('ambPlatform',gain*stationNear*(run?(run.outside?.13:.05)+.075*opening:.18),1,platformPan);
    layer('ambCabin',run?ease(run.speed,1,9)*(run.outside ? .08:.19):0,run?.speed?Math.min(1.08,.87+run.speed*.01):1,-platformPan*.28);

    announcer.update(run);
    if(!run){
      stopAd();
      layer('passbyBody',0,1,0);
      return;
    }

    speakers.position(run,yaw);
    if(adTone){
      const now=context.currentTime;
      adTone.frequency.setTargetAtTime(run.outside?4200+2200*opening:12000,now,.08);
      adBus.gain.setTargetAtTime(mixVol.ads*(run.pedalCountdown ? .16:1)*(run.outside?.65:1),now,.08);
    }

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
      const room=(run.remaining-425)/Math.max(22.23,run.speed);
      nextAd=run.elapsed+5;
      if(mixVol.announcer>.005&&announcer.remind(run,room)){
        nextAd=run.elapsed+14;
      }else if(mixVol.ads>.005)for(let i=0;i<adList.length;i++){
        const index=(adIndex+i)%adList.length,id=adList[index];
        if(room<lengths[id]+2)continue;
        adIndex=index+1;
        nextAd=run.elapsed+lengths[id]+14;
        void playAd(id,true);
        break;
      }
    }

    const speaking=(announcer.isPlaying()&&mixVol.announcer>.005)||Boolean(adVoice&&mixVol.ads>.005);
    if(speaking!==ducked){
      ducked=speaking;
      applyBusGains();
    }
    controls(run);
    if(doors!==run.doorPhase){
      doors=run.doorPhase;
      if(doors==='opening')void play('openDoor',announcer.isPlaying()?.18:.41,1,platformPan);
      if(doors==='closing')void play('closeDoor',announcer.isPlaying()?.21:.41,1,platformPan);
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
      for(const point of switchSites()){
        const at=point+offset;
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
    if(!run){
      adLeg='';
      nextAd=0;
    }
    if(context)for(const item of layers.values()){
      item.gain.cancelScheduledValues(context.currentTime);
      item.gain.value=item.volume=0;
    }
    if(playing&&enabled){
      start();
      if(!context)return;
      if(run)for(const id of ['horn','alarm','openDoor','closeDoor','points','pedalDown','pedalUp','pedalReset','passbyWhoosh','crossingTetot','crossingBell','crossingPulse'] as const)void load(id);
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
    void playAd(id??adList[adIndex++%adList.length]);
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
