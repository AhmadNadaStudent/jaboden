import {Quaternion,Vector3,type Camera} from 'three';
import {trainPoint,type Movement} from './railPosition';
import {coachPitch,departureCues,locoLength} from './intercity';
import {trainLength} from './line';
import {ease} from './layout';
import {crawlRate,runningMix} from './trainSounds';
import {samples} from './sfx';
import {resolveClipUrl,sfxPitchScale,sfxVolumeScale} from './sfxOverrides';

type Sound='passbyWhoosh'|'passbyBody'|'powerCoach'|'singingRails'|'runCrawl'|'hornKRL'|'hornCC206'|'semboyan41'|'semboyan35';
type Voice={node:AudioBufferSourceNode;pan:PannerNode;gain:GainNode;filter:BiquadFilterNode;url:string};
// The wind burst peaks 437 ms into passby-whoosh.wav.
const peak=.437;
export function trafficAudio(ac:AudioContext,bus:AudioNode,load:(id:Sound)=>Promise<AudioBuffer>){
  const voices=new Map<string,Voice>(),seen=new Set<string>(),slaps=new Set<string>();
  const signalled=new Set<string>();
  const nearby=new Set<string>(),inv=new Quaternion(),velocity=new Vector3();
  const nose=new Vector3(),axis=new Vector3(),point=new Vector3(),local=new Vector3();
  const start=new Vector3(),end=new Vector3(),span=new Vector3(),nearest=new Vector3();
  const playerCab=new Vector3();
  const neighbours=new Map<string,number>(),replies=new Map<string,number>(),cooldowns=new Map<string,number>();
  function greet(){
    const now=ac.currentTime;
    let index=0;
    for(const [key] of [...neighbours].sort((a,b)=>a[1]-b[1])){
      if(now<(cooldowns.get(key)??0))continue;
      replies.set(key,now+.55+Math.min(index*.18,.54)+Math.random()*.35);
      cooldowns.set(key,now+4);
      index++;
    }
  }
  function release(key:string,v:Voice){
    voices.delete(key);
    v.gain.gain.setTargetAtTime(0,ac.currentTime,.025);
    if(v.node.buffer)v.node.stop(ac.currentTime+.15);
  }
  function clear(){
    for(const {node,pan} of voices.values()){
      if(node.buffer)node.stop();
      pan.disconnect();
    }
    voices.clear();
    slaps.clear();
    signalled.clear();
    neighbours.clear();
    replies.clear();
    cooldowns.clear();
  }
  function update(camera:Camera,trains:Movement[],cab:boolean,player?:Movement,platform=false){
    seen.clear();
    nearby.clear();
    const now=ac.currentTime;
    neighbours.clear();
    if(player)trainPoint(player,player.front,playerCab).y+=1.4;
    for(const [k,at] of replies)if(now>at+.5)replies.delete(k);
    for(const [k,until] of cooldowns)if(now>=until)cooldowns.delete(k);
    const onPlatform=platform||(!player&&!cab);
    inv.copy(camera.quaternion).invert();
    function emit(key:string,id:Sound,pos:Vector3,volume:number,rate:number,lead=0){
      const name=key+':'+id,whoosh=id==='passbyWhoosh',horn=id==='hornKRL'||id==='hornCC206';
      const signal=id==='semboyan41'||id==='semboyan35';
      // Leave headroom for the near ear when a nose, body and power coach overlap.
      volume*=.62*sfxVolumeScale(id);
      if(volume<.0001)return;
      rate*=sfxPitchScale(id);
      const url=resolveClipUrl(id,samples[id]);
      let v=voices.get(name);
      if(v&&v.url!==url){release(name,v);v=undefined}
      if(!v){
        if(whoosh&&slaps.has(key))return;
        if(whoosh)slaps.add(key);
        if(signal){
          seen.add(name);
          if(signalled.has(name))return;
          signalled.add(name);
        }
        const node=ac.createBufferSource(),pan=ac.createPanner(),gain=ac.createGain(),filter=ac.createBiquadFilter();
        node.loop=!(whoosh||horn||signal);gain.gain.value=0;node.playbackRate.value=rate;
        pan.panningModel='HRTF';pan.distanceModel='inverse';
        pan.refDistance=id==='semboyan35'?52:id==='semboyan41'?17:horn?25:id==='singingRails'?42:id==='powerCoach'?8:5;
        pan.rolloffFactor=id==='singingRails'?.62:1.15;
        node.connect(filter).connect(gain).connect(pan).connect(bus);
        const dispose=()=>{node.disconnect();gain.disconnect();filter.disconnect();pan.disconnect();if(voices.get(name)?.node===node)voices.delete(name)};
        node.onended=dispose;
        v={node,pan,gain,filter,url};voices.set(name,v);
        load(id).then(buffer=>{
          if(voices.get(name)?.node!==node)return dispose();
          // Join a departure in progress at its timetable offset, including decode time.
          const elapsed=(ac.currentTime-now-lead)*rate;
          if(signal&&elapsed>=buffer.duration)return dispose();
          node.buffer=buffer;
          if(signal){node.start(0,Math.max(0,elapsed));return}
          if(horn){node.start();return}
          // The camera may cross the nose between frames. Skip only the
          // elapsed lead-in so the peak still coincides with the pass.
          const offset=Math.min(peak,buffer.duration/4)+elapsed;
          if(whoosh&&offset>=buffer.duration)return dispose();
          // Adjacent trains should not run the very same loop in phase.
          let seed=0;
          for(const char of key)seed=(Math.imul(seed,31)+char.charCodeAt(0))>>>0;
          node.start(0,whoosh?Math.max(0,offset):(ac.currentTime+(seed%997)*.173)%buffer.duration);
        },()=>{
          if(whoosh&&voices.get(name)?.node===node)slaps.delete(key);
          dispose();
        });
      }
      seen.add(name);
      local.copy(pos).sub(camera.position).applyQuaternion(inv);
      const {pan,node,filter,gain}=v;
      pan.positionX.value=local.x;pan.positionY.value=local.y;pan.positionZ.value=local.z;
      // Preserve the initial valve transient and bell harmonics nearby.
      const cc206=id==='hornCC206'||id==='semboyan35';
      filter.frequency.setTargetAtTime((cab?(cc206||signal?5100:3400):14500)/(1+local.length()/75),now,.04);
      gain.gain.setTargetAtTime(volume,now,cc206?.009:.028);
      node.playbackRate.setTargetAtTime(rate,now,.05);
    }
    function pass(t:Movement,own=false){
      const len=t.length??trainLength,key=t.id;
      trainPoint(t,t.front,nose);nose.y+=1.4;
      const remaining=!own&&t.stock&&t.dispatch?t.dispatch.remaining:Infinity;
      const departing=remaining<=departureCues.raise;
      if(departing)replies.delete(key);
      // Select by cab-to-cab distance, even when the camera is on a platform.
      if(player&&!own&&!departing){
        const gap=nose.distanceTo(playerCab);
        if(gap<150)neighbours.set(key,gap);
        const horn=t.stock?'hornCC206':'hornKRL';
        const at=replies.get(key);
        const due=at!==undefined&&now>=at;
        if(due||voices.has(key+':'+horn)){
          if(due)replies.delete(key);
          emit(key,horn,nose,cab?.75:1.12,1);
        }
      }
      const distance=nose.distanceTo(camera.position);
      if(distance>Math.max(len+95,175))return;
      trainPoint(t,t.front+t.dir*3,axis);axis.y+=1.4;axis.sub(nose).normalize();
      const ahead=point.copy(camera.position).sub(nose).dot(axis);
      const relative=t.speed-(player&&!platform?player.speed*axis.dot(velocity):0);
      const speed=Math.abs(relative);
      if(distance<42)nearby.add(key);
      const rate=Math.min(1.24,.76+speed/55);
      const range=onPlatform?87.5:175;
      if(distance<range&&ahead>0&&relative>0&&t.speed>2){
        const level=ease(t.speed,2,15)*ease(range-distance,0,onPlatform?55:110)*ease(ahead,1,18);
        emit(key,'singingRails',nose,level*(cab?.15:onPlatform?.31:.62),.94+.09*ease(t.speed,5,26));
      }
      if(t.stock){
        if(remaining<=departureCues.horn){
          emit(key,'semboyan35',nose,cab?.76:1.06,1,remaining-departureCues.horn);
        }else if(remaining<=departureCues.whistle){
          trainPoint(t,t.front-t.dir*(locoLength+1.5*coachPitch),point);point.y+=1.55;
          emit(key,'semboyan41',point,cab?.32:.68,1,remaining-departureCues.whistle);
        }
        trainPoint(t,t.front-t.dir*(len-coachPitch/2),point);point.y+=1.7;
        emit(key,'powerCoach',point,(cab?.23:.49)*ease(95-point.distanceTo(camera.position),0,38),1);
      }
      const kmh=Math.abs(t.speed)*3.6;
      const slow=own?0:ease(kmh,0,5)*Math.sqrt(1-runningMix(kmh));
      if(speed<4.2&&!slow)return;
      const seconds=relative?ahead/relative:Infinity;
      if(speed>=9.5&&distance<38&&seconds<=peak/(rate*sfxPitchScale('passbyWhoosh'))&&
        (seconds>=-.15||voices.has(key+':passbyWhoosh'))){
        emit(key,'passbyWhoosh',nose,(cab?.32:.51)*(.35+.65*ease(speed,9.5,32)),rate,seconds);
      }
      if(distance>len+85)return;
      // Project listener onto each curved consist, not onto its nose tangent alone.
      let best=Infinity;
      start.copy(nose);
      for(let d=0;d<len;d+=20){
        trainPoint(t,t.front-t.dir*Math.min(len,d+20),end);end.y+=1.4;
        span.copy(end).sub(start);
        const u=point.copy(camera.position).sub(start).dot(span)/Math.max(.001,span.lengthSq());
        point.copy(start).addScaledVector(span,Math.max(0,Math.min(1,u)));
        const dist=point.distanceTo(camera.position);
        if(dist<best){best=dist;nearest.copy(point)}
        start.copy(end);
      }
      const doppler=1+.09*Math.sign(relative)*Math.tanh(ahead/14);
      // The player's wheels and motors are already audible in the platform camera.
      const reach=ease(85-best,0,50);
      if(slow)emit(key,'runCrawl',nearest,(cab?.12:.31)*slow*reach,crawlRate(kmh)*doppler);
      emit(key,'passbyBody',nearest,(own?.26:cab?.33:.59)*ease(speed,4.2,26)*reach,rate*doppler);
    }
    if(player&&platform)pass(player,true);
    else if(player){
      trainPoint(player,player.front+player.dir,velocity).sub(trainPoint(player,player.front,point)).normalize();
    }
    for(const t of trains)pass(t);
    for(const key of slaps)if(!nearby.has(key))slaps.delete(key);
    for(const name of signalled)if(!seen.has(name))signalled.delete(name);
    for(const [k,v] of voices)if(!seen.has(k))release(k,v);
  }
  return {update,clear,greet};
}
