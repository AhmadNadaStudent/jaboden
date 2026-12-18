import { isIOS } from './graphics';
import { isNambo } from './line';
import { resolveClipUrl, sfxIsMuted, sfxPitchScale, sfxVolumeScale } from './sfxOverrides';
import type { Driving } from './driving';

export type AnnouncerMode = 'mixed' | 'kondektur' | 'template' | 'off';
export const announcerModes: readonly AnnouncerMode[] = ['mixed', 'kondektur', 'template', 'off'];
export const announcerLabels: Record<AnnouncerMode, string> = {
  mixed: 'PA: Kombinasi',
  kondektur: 'PA: Kondektur',
  template: 'PA: Otomatis',
  off: 'PA: Mati',
};

type Step = { clip: string; gap?: number; gain?: number };
type EventKind = 'next' | 'approach' | 'doorOpen' | 'doorClose';

const rawUrls = import.meta.glob([
  '../SFX/announcer/jaboden/*.mp3',
  '../SFX/announcer/chime-station.mp3',
  '../SFX/announcer/chime-terminus.mp3',
], {
  eager: true,
  query: '?url&no-inline',
  import: 'default',
}) as Record<string, string>;

export const announcerClips: Record<string, string> = Object.fromEntries(
  Object.entries(rawUrls).map(([file, url]) => {
    const id = file.split('/').pop()!.replace(/\.mp3$/i, '');
    return [id, url];
  }),
);

export type Conductor = 'auto' | 'pria' | 'wanita';
type Voice = Exclude<Conductor, 'auto'>;

function voiceFor(run: Driving, preference: Conductor): Voice {
  if (preference !== 'auto') return preference;
  // Hold the same crew for the entire service, even on the return half of a loop.
  const seed = run.origin + run.end + Math.floor(run.startTime / 60);
  return seed % 2 ? 'pria' : 'wanita';
}

const closingLead = 6; // dwellLeft includes the 3.72 s sliding door travel
const reminders = ['belongings', 'clean', 'priority'] as const;
// The field recordings on these approaches include matching access advice.
const stationAdvice: Record<string, string> = { Tebet: 'underpass', Cawang: 'crossing', Depok: 'disembark' };
const phrase = (clip: string, gap = 0): Step => ({ clip, gap });

export function approachDistance(run: Driving, speed = run.speed) {
  const length = Math.abs(run.targetZ - run.startZ);
  return Math.min(length * .55, Math.max(380, speed * (run.next === run.end ? 31 : 21)));
}

export function announcement(kind: EventKind, mode: AnnouncerMode, run: Driving, preference: Conductor): Step[] {
  if (mode === 'off') return [];
  const voice = voiceFor(run, preference);
  const live = mode === 'kondektur';
  const speaker = live ? voice : 'auto';
  const terminus = run.next === run.end;
  // B23 and B24 each denote two different places. Transfers also change codes.
  const name = run.target.name.toLowerCase().replaceAll(' ', '-');
  const station = phrase(speaker + '-stop-' + name);
  if (kind === 'doorOpen' || kind === 'doorClose') {
    if (kind === 'doorClose' && terminus) return [];
    const action = kind === 'doorOpen' ? 'open' : 'close';
    if (mode === 'template') return [phrase('auto-' + action)];
    const variant = Math.abs(run.next - run.origin) % 3 === 0 ? '-2' : '';
    return [phrase(voice + '-' + action + variant)];
  }

  const bell = { clip: 'chime-station', gain: .78 };
  if (kind === 'next') {
    if (live) return [phrase(voice + '-next'), station];
    return [bell, phrase('auto-next-' + name, .07), phrase('auto-next-en', .2), station];
  }

  const steps = [live ? phrase(voice + '-arrival') :
    terminus ? { clip: 'chime-terminus', gain: .78 } : bell, station];
  if (terminus) steps.push(phrase(speaker + '-final', .12));
  if (!terminus && name === 'citayam' && run.direction > 0) {
    steps.push(phrase(speaker + (isNambo ? '-bogor' : '-nambo'), .14));
  }
  steps.push(phrase(speaker + '-gap', .16));
  if (!live) steps.push(phrase(terminus ? 'auto-final-en' : 'auto-gap-en', .18));
  return steps;
}

export function createAnnouncer() {
  let context: AudioContext | undefined;
  let output: GainNode | undefined;
  const cache = new Map<string, Promise<AudioBuffer>>();
  let activeSources: AudioBufferSourceNode[] = [];
  let seqId = 0;
  let loading = false;
  const queue: Step[][]=[];
  let held=false;
  // Ads hold the same PA channel until the AudioBufferSource finishes.
  function hold(value:boolean){held=value;if(!held)void drain()}
  function playSequence(steps:Step[]){
    if(mode==='off'||!context||!steps.length)return;

    queue.push(steps);
    void drain();
  }
  let lastReminder = -Infinity;
  let reminderIndex = 0;
  let mode: AnnouncerMode = 'mixed';
  let legKey = '';
  let lastElapsed = 0;
  let preference: Conductor = 'auto';
  const fired = new Set<EventKind>();

  function attach(ac: AudioContext, master: GainNode) {
    if (context === ac) return;
    context = ac;
    output = master;
  }

  function loadClip(id: string): Promise<AudioBuffer> {
    const baseUrl = announcerClips[id];
    const url = baseUrl ? resolveClipUrl('pa:' + id, baseUrl) : undefined;
    if (!url || !context) return Promise.reject(new Error(`Unknown announcer clip: ${id}`));
    const existing = cache.get(url);
    if (existing) {
      cache.delete(url);
      cache.set(url, existing);
      return existing;
    }
    const ac = context;
    const decode = async () => {
      const res=await fetch(url,{signal:AbortSignal.timeout?.(9000)});
      if (!res.ok) throw new Error(String(res.status));
      return ac.decodeAudioData(await res.arrayBuffer());
    };
    const promise=decode().catch(decode);
    promise.catch((err) => {
      console.warn('Klip announcer gagal dimuat', id, err);
      if (cache.get(url) === promise) cache.delete(url);
    });
    // Decoded audio can otherwise grow to hundreds of MB over multiple routes.
    if (cache.size >= (isIOS ? 14 : 32)) cache.delete(cache.keys().next().value!);
    cache.set(url, promise);
    return promise;
  }

  function stop() {
    queue.length=0;
    seqId++;
    loading = false;
    for (const src of activeSources) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    activeSources = [];
  }

  async function drain() {
    if (!context || !output || mode === 'off'||held||loading||activeSources.length) return;
    const steps=queue.shift();
    if(!steps)return;
    const token = ++seqId;
    loading = true;
    let buffers:AudioBuffer[];
    try{
      buffers=await Promise.all(steps.map(s=>loadClip(s.clip)));
    }catch{
      // Never play a prefix or suffix on its own after a failed download.
      const fallback=await loadClip('chime-station').catch(()=>undefined);
      buffers=fallback?[fallback]:[];
    }
    if (token !== seqId || !context || !output) return;
    loading = false;
    let cursor = context.currentTime + 0.03;
    const scheduled: AudioBufferSourceNode[] = [];
    for (let i = 0; i < buffers.length; i++) {
      const buf = buffers[i];
      if (!buf) continue;
      const step = steps[i];
      const paKey = 'pa:' + step.clip;
      if (sfxIsMuted(paKey)) continue;
      cursor += step.gap ?? 0;
      const src = context.createBufferSource();
      const g = context.createGain();
      src.buffer = buf;
      const pitch = sfxPitchScale(paKey);
      src.playbackRate.value = pitch;
      g.gain.value = (step.gain ?? 1) * sfxVolumeScale(paKey);
      src.connect(g).connect(output);
      src.onended = () => {
        src.disconnect();
        g.disconnect();
        const idx = activeSources.indexOf(src);
        if (idx >= 0) activeSources.splice(idx, 1);
        if(!activeSources.length)void drain();
      };
      src.start(cursor);
      scheduled.push(src);
      cursor += buf.duration / Math.max(0.25, pitch);
    }
    activeSources = scheduled;
    if(!scheduled.length)void drain();
  }

  function trigger(kind: EventKind, run: Driving) {
    playSequence(announcement(kind, mode, run, preference));
  }

  function warm(run: Driving) {
    for (const kind of ['next','approach','doorOpen','doorClose'] as const) {
      for (const {clip} of announcement(kind, mode, run, preference)) {
        void loadClip(clip).catch(() => {});
      }
    }
  }

  function resetLeg(run?: Driving) {
    legKey = run ? `${run.last.code}->${run.target.code}@${run.next}` : '';
    lastElapsed = run?.elapsed ?? 0;
    fired.clear();
    if (!run) { lastReminder = -Infinity; reminderIndex = 0; }
  }

  function update(run?: Driving) {
    if (!run || mode === 'off') return;

    const currentLeg = `${run.last.code}->${run.target.code}@${run.next}`;
    if (currentLeg !== legKey || run.elapsed + 0.05 < lastElapsed) {
      if(run.elapsed+.05<lastElapsed)stop();
      resetLeg(run);
      warm(run);
    }
    lastElapsed = run.elapsed;

    // 1) Station dwell door events (highest priority)
    if (run.arrived) {
      if (run.doorPhase === 'opening' && !fired.has('doorOpen')) {
        fired.add('doorOpen');
        trigger('doorOpen', run);
      } else if (
        run.next !== run.end &&
        (run.dwellLeft <= closingLead || run.doorPhase === 'closing') &&
        !fired.has('doorClose')
      ) {
        fired.add('doorClose');
        trigger('doorClose', run);
      }
      return;
    }

    if (run.gear <= 0 || run.speed <= 0.5) return;

    // Sudirman–BNI City is only 502 m. Reserve separate departure and
    // approach windows even on short hops, including the terminal leg.
    const length=Math.abs(run.targetZ-run.startZ);
    const approach=approachDistance(run);
    if (run.remaining > 45 && run.remaining <= approach && !fired.has('approach')) {
      fired.add('approach');
      trigger('approach', run);
      return;
    }

    // 3) Next station announcement shortly after departing
    const traveled = run.direction * (run.position - run.startZ);
    if (run.speed > 4.5 && traveled >= Math.min(75,length*.085) && run.remaining > approach && !fired.has('approach') && !fired.has('next')) {
      fired.add('next');
      trigger('next', run);
    }
  }

  function announce(run?: Driving) {
    if (!run || mode === 'off'||queue.length>0) return;
    if (run.arrived) {
      if (run.next !== run.end && (run.doorPhase === 'closing' || run.dwellLeft <= closingLead)) {
        trigger('doorClose', run);
      } else {
        trigger('doorOpen', run);
      }
      return;
    }
    if (run.remaining <= Math.min(380,Math.abs(run.targetZ-run.startZ)*.55)) {
      trigger('approach', run);
    } else {
      trigger('next', run);
    }
  }

  function setMode(next: AnnouncerMode) {
    mode = next;
    if (mode === 'off') stop();
  }

  function cycleMode(): AnnouncerMode {
    const idx = announcerModes.indexOf(mode);
    const next = announcerModes[(idx + 1) % announcerModes.length];
    setMode(next);
    return next;
  }

  function getMode(): AnnouncerMode {
    return mode;
  }

  function isPlaying(): boolean {
    return loading || activeSources.length > 0 || queue.length > 0;
  }

  // Leave enough time for an uninterrupted advisory before the approach.
  function remind(run: Driving, room: number) {
    if (mode==='off'||held||isPlaying()||!fired.has('next')||
        fired.has('approach')||run.elapsed-lastReminder<145||room<15) return false;
    const automatic = mode === 'template';
    const advice = automatic && stationAdvice[run.target.name];
    const speaker = automatic ? 'auto' : voiceFor(run, preference);
    const clip = speaker + '-' + (advice || reminders[reminderIndex % reminders.length]);
    if (sfxVolumeScale('pa:' + clip) === 0 || room < 2 + 9 / sfxPitchScale('pa:' + clip)) return false;
    if (!advice) reminderIndex++;
    lastReminder = run.elapsed;
    playSequence([{clip,gain:.94}]);
    return true;
  }

  function setConductor(value: Conductor) { preference = value; }
  return { attach, hold, readyForSpot:()=>mode==='off'||fired.has('next'), remind, update, announce,
    stop, resetLeg, setMode, cycleMode, getMode, isPlaying, setConductor, conductor:()=>preference };
}
