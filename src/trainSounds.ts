import { airSpec, type Clip } from './sfx';
import { axleHalfSpacing, ease } from './layout';

// The regular running recordings already have brisk wheel noise baked in.
export const runningMix = (kmh:number) => ease(kmh, 18, 32);
export const crawlRate = (kmh:number) => .88 + .19 * ease(kmh, 0, 25);

// Short rough patches, separated by stretches of quiet rail. Derive the
// position and timbre from track distance, so both axles find the same spot
// even when the train stops between them. Positions are in metres.
export function rollingContacts(from:number, to:number, heading:number,
  hit:(fraction:number, slot:number, level:number)=>void) {
  const spacing=12;
  for(let axle=0;axle<2;axle++){
    const offset=axle*heading*2*axleHalfSpacing;
    const start=from-offset,end=to-offset;
    const last=Math.floor(Math.max(start,end)/spacing);
    for(let i=Math.floor(Math.min(start,end)/spacing);i<=last;i++){
      const seed=Math.imul(i,0x9e3779b1)>>>0;
      const z=i*spacing+1+(seed&255)/36;
      const level=(.56+((seed>>>8)&255)/580)*(axle?.81:1);
      const slot=2*(seed%3)+axle;
      const fraction=(z-start)/(end-start);
      if(fraction>0&&fraction<=1)hit(fraction,slot,level);
      if(seed&0x10000){
        const echo=(z+.58+((seed>>>17)&255)/700-start)/(end-start);
        if(echo>0&&echo<=1)hit(echo,(slot+2)%strikeCount,level*.56);
      }
    }
  }
}

// Pick once per turnout passage. Both wheels share the choice even if the
// train stops between them. Leave at least three quiet bogies between rings.
export function ringingBogies(count:number) {
  const picked=new Set<number>();
  for(let i=Math.floor(Math.random()*4);i<count;i+=4+Math.floor(Math.random()*3))picked.add(i);
  return picked;
}

// Matching 80 ms windows in the sustained part of each 44.1 kHz recording.
// The attack plays once. The crossfade lands on the sample just before start.
const hornCues = {
  horn:      { frames: 171008, onset: 2866, start: 66591, end: 96048 },
  secondary: { frames: 218112, onset: 8247, start: 67473, end: 179438 },
};

// Called once at decode time on the simulator's own buffer, never the editor's.
export function prepareHornLoop(id: keyof typeof hornCues, buffer: AudioBuffer) {
  const cue = hornCues[id], rate = buffer.sampleRate, n = buffer.length;
  const frame = (i: number) => Math.round(i * rate / 44100);
  // A replacement can have any duration. Keep its attack and loop the middle.
  const original = Math.abs(n - frame(cue.frames)) <= 2;
  const start = original ? frame(cue.start) : Math.floor(n * .32);
  const end = original ? frame(cue.end) : Math.ceil(n * .74);
  const overlap = Math.min(Math.round(rate * .08), start, end - start);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const samples = buffer.getChannelData(ch);
    for (let i = 0; i < overlap; i++) {
      const j = end - overlap + i;
      const weight = .5 - .5 * Math.cos(Math.PI * (i + 1) / overlap);
      samples[j] += (samples[start - overlap + i] - samples[j]) * weight;
    }
  }
  return { offset: original ? frame(cue.onset) / rate : 0, start: start / rate, end: end / rate };
}

// Audio only. The train's braking force and stopping distance stay in Driving.
export class BrakeAir {
  cylinder = 0;
  reservoir = (airSpec.cutIn + airSpec.cutOut) / 2;
  running = false;
  private rising = false;
  private nextBurst = 0;

  // Return the pressure demand at the start of a fill, once per application.
  advance(dt: number, notch: number, emergency: boolean, doorStroke: boolean) {
    const target = emergency ? airSpec.emergency : airSpec.service * Math.max(0, -notch) / 8;
    const demand = target - this.cylinder;
    const change = Math.max(-airSpec.vent * dt, Math.min(airSpec.fill * dt, demand));
    this.cylinder += change;

    // Estimated air use: cylinder filling, one charge per door stroke and
    // slow leakage. A full 100 kPa recharge takes about 20 seconds.
    this.reservoir -= Math.max(0, change) * .12 + (doorStroke ? 8 : 0) + .15 * dt;
    if (this.running) {
      this.reservoir = Math.min(airSpec.cutOut, this.reservoir + 5.2 * dt);
      if (this.reservoir >= airSpec.cutOut) this.running = false;
    } else if (this.reservoir <= airSpec.cutIn) {
      this.running = true;
    }

    this.nextBurst = Math.max(0, this.nextBurst - dt);
    const burst = change > 0 && !this.rising && !this.nextBurst;
    if (burst) this.nextBurst = 1;
    this.rising = change > 0;
    return burst ? demand : 0;
  }
}

// Stock banks contain three pre-cut pairs, without synthesized overtones.
export const strikeCount = 6;
const strikeSeconds = {points: .148, points1: .125, points2: .170, runKnock: .145};

// Shuffle each trio without repeating a pair at the boundary. Both axles
// resolve the same variant even across frames, stops and reverse crossings.
export function strikeSlot(site:number, axle:number) {
  const bogie=Math.floor(axle/2), group=Math.floor(bogie/3);
  const seed=Math.imul(Math.round(site*100),0x9e3779b1)>>>0;
  const order=(seed>>>group)&1 ? [0,1,2] : [1,0,2];
  return 2*((seed%3+order[bogie%3])%3)+axle%2;
}

// Only the simulator's decoded copy is cut. Keep the original and editor preview intact.
export function prepareTrainClip(ac: AudioContext, id: Clip, input: AudioBuffer, custom = false) {
  const rate = input.sampleRate;
  if (id === 'points' || id === 'points1' || id === 'points2' || id === 'runKnock') {
    // In-place replacements keep the stock URL. A single uploaded impact
    // must not be sliced into six fragments when the game reloads.
    const bank = !custom && Math.abs(input.length - rate*strikeSeconds[id]*strikeCount) <= 2;
    const onset = bank ? 0 : Math.max(0, input.getChannelData(0).findIndex(x=>Math.abs(x)>.015) - Math.round(rate*.003));
    const n = bank ? Math.floor(input.length/strikeCount) : Math.min(input.length-onset,Math.round(rate*.18));
    const out = ac.createBuffer(input.numberOfChannels, strikeCount * n, rate);
    const attack = Math.min(n / 4, rate * .003), release = Math.min(n / 3, rate * .044);
    for (let ch = 0; ch < input.numberOfChannels; ch++) {
      const src = input.getChannelData(ch), dst = out.getChannelData(ch);
      for (let slot=0;slot<strikeCount;slot++) {
        const start = bank ? Math.round(slot*input.length/strikeCount) : onset;
        for (let i = 0; i < n; i++) {
          const fade = Math.min(1, i / attack, (n - 1 - i) / release);
          dst[slot * n + i] = src[start+i] * fade;
        }
      }
    }
    return out;
  }
  if (custom) return input;
  if (id === 'departure' && Math.abs(input.duration-12.2)<.01) {
    // Keep only the initial air release, before the recorded train rushes by.
    const n = Math.round(rate*.75);
    const out = ac.createBuffer(input.numberOfChannels,n,rate);
    for(let ch=0;ch<input.numberOfChannels;ch++){
      const from=input.getChannelData(ch), to=out.getChannelData(ch);
      for(let i=0;i<n;i++)to[i]=from[i]*.48*Math.min(1,i/(.025*rate))*((n-1-i)/n)**2;
    }
    return out;
  }
  if (id === 'airUp') {
    // Isolate the valve onset before the background voices. Block the large
    // DC offset before bringing up the quiet mechanical sound.
    const n = Math.min(input.length, Math.round(rate * .84));
    const out = ac.createBuffer(input.numberOfChannels, n, rate);
    const decay = Math.exp(-2 * Math.PI * 180 / rate);
    for (let ch = 0; ch < input.numberOfChannels; ch++) {
      const src = input.getChannelData(ch), dst = out.getChannelData(ch);
      let high = 0;
      for (let i = 1; i < n; i++) {
        high = decay * (high + src[i] - src[i - 1]);
        dst[i] = high * 12 * Math.min(1, (n - 1 - i) / (.09 * rate));
      }
    }
    return out;
  }
  // Use the best-correlated end windows in the stock idle and low-speed
  // recordings. A fixed fade can put the motor tones out of phase.
  const fadeSeconds = {
    idle: .025986, motor0: .036553, motor3: .061361, motor7: .021723, run0: .020408,
    cpLoop: .025, flange1: .025, flange2: .025,
  } as Partial<Record<Clip, number>>;
  if (!fadeSeconds[id]) return input;
  const overlap = Math.round(rate * fadeSeconds[id]);
  if (input.length <= 2 * overlap) return input;
  const out = ac.createBuffer(input.numberOfChannels, input.length - overlap, rate);
  for (let ch = 0; ch < input.numberOfChannels; ch++) {
    const src = input.getChannelData(ch), dst = out.getChannelData(ch);
    dst.set(src.subarray(overlap));
    for (let i = 0; i < overlap; i++) {
      const j = dst.length - overlap + i;
      dst[j] += (src[i] - dst[j]) * i / overlap;
    }
  }
  return out;
}
