import { airSpec, type Clip } from './sfx';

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

// Stock recordings only. Leave the files, editor previews and custom replacements intact.
export function prepareTrainClip(ac: AudioContext, id: Clip, input: AudioBuffer) {
  const rate = input.sampleRate;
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
  if (id !== 'cpLoop' && id !== 'flange1' && id !== 'flange2') return input;
  // Overlap the ends once at decode time to avoid a click on every lap.
  const overlap = Math.round(rate * .025);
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
