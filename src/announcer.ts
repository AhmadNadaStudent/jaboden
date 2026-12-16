import { isNambo,isRegional } from './line';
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

const rawUrls = import.meta.glob('../SFX/announcer/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

export const announcerClips: Record<string, string> = Object.fromEntries(
  Object.entries(rawUrls).map(([file, url]) => {
    const id = file.split('/').pop()!.replace(/\.mp3$/i, '');
    return [id, url];
  }),
);

// These original MP3s contain partial sentences or an adjacent PA.
// The bilingual templates use separate, complete station-name recordings.
const incomplete=new Set(['next-B05','next-B13','arr-B09','arr-B12','arr-B13','arr-B17','arr-B19']);
const interchange:Record<string,string>={R01:'C10',T01:'C09',TP01:'B01',TP02:'C07'};
const fullClip=(key:string)=>!incomplete.has(key)&&announcerClips[key];

const doorClosePool = [
  'kon-door-close-1',
  'kon-door-close-3',
  'kon-door-close-2',
] as const;

function buildSteps(
  kind: EventKind,
  mode: Exclude<AnnouncerMode, 'off'>,
  code: string,
  opts: { isTerminus?: boolean; variant?: number } = {},
): Step[] {
  const variant = opts.variant ?? 0;
  const useKondektur =
    mode === 'kondektur' ||
    (mode === 'mixed' && (kind === 'doorOpen' || kind === 'doorClose'));

  // Only use recorded clips. Never splice a Bogor station into a loop PA.
  if(/^[CTR]/.test(code)){
    const name=code==='C13'?'st-B09':'st-'+code;
    const arrival='arr-'+code;
    if(kind==='approach'&&fullClip(arrival))return [{clip:arrival}];
    if((kind==='approach'||kind==='next')&&announcerClips[name]){
      if(kind==='next')return [{clip:'tpl-next-id'},{clip:name,gap:.06}];
      return [{clip:'chime-station'},{clip:name,gap:.1},{clip:'tpl-arrive-id',gap:.14}];
    }
    if(kind==='doorClose')return [{clip:useKondektur?doorClosePool[variant%doorClosePool.length]:'chime-station'}];
    if(kind==='doorOpen')return useKondektur?[{clip:'kon-door-open-generic'}]:[{clip:'tpl-arrive-id'}];
    if(kind==='approach')return [{clip:opts.isTerminus?'chime-terminus':'chime-station'},
      {clip:'kon-arrive-reminder',gap:.12}];
    // A complete recorded advisory when no station name exists in the library.
    return [{clip:'chime-station'},{clip:'kon-safety-loop',gap:.1}];
  }
  // The branch names use their own recordings because they share codes.
  if(code.startsWith('ext-')){
    if(kind==='doorOpen')return useKondektur
      ? [{clip:'kon-door-open-generic'}]
      : [{clip:'chime-station'},{clip:code},{clip:'tpl-arrive-id',gap:.1}];
    if(kind==='doorClose')return [{clip:useKondektur?doorClosePool[variant%doorClosePool.length]:'chime-station'}];
    if(kind==='next')return [{clip:useKondektur?'kon-next-pre':'tpl-next-id'},{clip:code,gap:.06}];
    if(opts.isTerminus)return [{clip:'chime-terminus'},{clip:'tpl-terminus-pre-id'},{clip:code,gap:.06},{clip:'tpl-terminus-post-id',gap:.15}];
    return [{clip:'chime-station'},{clip:code,gap:.08},{clip:'tpl-arrive-id',gap:.11}];
  }
  if (useKondektur) {
    if (kind === 'doorOpen') {
      // The side-specific recordings end mid-sentence.
      return [{ clip: 'kon-door-open-generic', gain: 0.98 }];
    }
    if (kind === 'doorClose') {
      const clip = doorClosePool[variant % doorClosePool.length];
      return [{ clip, gain: 0.98 }];
    }
    if (kind === 'next') {
      return [
        { clip: 'kon-next-pre', gain: 0.98 },
        { clip: `pst-${code}`, gap: 0.05, gain: 0.92 },
      ];
    }
    // approach / terminus in pure Kondektur mode
    return [{ clip: 'kon-arrive-reminder', gain: 0.98 }];
  }

  // Authentic KAI Commuter automated template announcer (jernih, real voice + real chime)
  if (kind === 'doorOpen') {
    return [
      { clip: 'chime-station', gain: 0.9 },
      { clip: `st-${code}`, gap: 0.05 },
      { clip: 'tpl-arrive-id', gap: 0.08 },
    ];
  }
  if (kind === 'doorClose') {
    return [{ clip: 'chime-station', gain: 0.92 }];
  }
  if (kind === 'next') {
    const fullNext = `next-${code}`;
    if (fullClip(fullNext)) {
      return [{ clip: fullNext, gain: 1.0 }];
    }
    return [
      { clip: 'tpl-next-id', gain: 1.0 },
      { clip: `st-${code}`, gap: 0.04 },
      { clip: 'tpl-next-en', gap: 0.25 },
      { clip: `st-${code}`, gap: 0.04 },
    ];
  }

  // approach / terminus
  if (opts.isTerminus) {
    if (code === 'B01' && announcerClips['tpl-terminus-B01']) {
      return [{ clip: 'tpl-terminus-B01', gain: 1.0 }];
    }
    return [
      { clip: 'tpl-terminus-pre-id', gain: 1.0 },
      { clip: `st-${code}`, gap: 0.04 },
      { clip: 'tpl-terminus-post-id', gap: 0.14 },
      { clip: 'tpl-terminus-pre-en', gap: 0.28 },
      { clip: `st-${code}`, gap: 0.04 },
      { clip: 'tpl-terminus-post-en', gap: 0.14 },
    ];
  }

  const fullArr = `arr-${code}`;
  if (fullClip(fullArr)) {
    return [{ clip: fullArr, gain: 1.0 }];
  }
  return [
    { clip: 'chime-station', gain: 0.95 },
    { clip: `st-${code}`, gap: 0.05 },
    { clip: 'tpl-arrive-id', gap: 0.08 },
    { clip: 'chime-station', gap: 0.25, gain: 0.88 },
    { clip: `st-${code}`, gap: 0.05 },
    { clip: 'tpl-arrive-en', gap: 0.08 },
  ];
}

export function createAnnouncer() {
  let context: AudioContext | undefined;
  let paBus: GainNode | undefined;
  let paTone: BiquadFilterNode | undefined;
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
  let doorCloseCount = 0;
  const fired = new Set<EventKind>();

  function attach(ac: AudioContext, master: GainNode) {
    if (context === ac && paBus) return;
    context = ac;
    paTone = ac.createBiquadFilter();
    paTone.type = 'lowpass';
    paTone.frequency.value = 14000;
    paBus = ac.createGain();
    paBus.gain.value = 0.96;
    paTone.connect(paBus).connect(master);
  }

  function loadClip(id: string): Promise<AudioBuffer> {
    const existing = cache.get(id);
    if (existing) return existing;
    const url = announcerClips[id];
    if (!url || !context) return Promise.reject(new Error(`Unknown announcer clip: ${id}`));
    const ac = context;
    const decode = async () => {
      const res=await fetch(url,{signal:AbortSignal.timeout?.(9000)});
      if (!res.ok) throw new Error(String(res.status));
      return ac.decodeAudioData(await res.arrayBuffer());
    };
    const promise=decode().catch(decode);
    promise.catch((err) => {
      console.warn('Klip announcer gagal dimuat', id, err);
      cache.delete(id);
    });
    cache.set(id, promise);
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
    if (!context || !paTone || mode === 'off'||held||loading||activeSources.length) return;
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
    if (token !== seqId || !context || !paTone) return;
    loading = false;
    let cursor = context.currentTime + 0.03;
    const scheduled: AudioBufferSourceNode[] = [];
    for (let i = 0; i < buffers.length; i++) {
      const buf = buffers[i];
      if (!buf) continue;
      const step = steps[i];
      cursor += step.gap ?? 0;
      const src = context.createBufferSource();
      const g = context.createGain();
      src.buffer = buf;
      g.gain.value = step.gain ?? 1;
      src.connect(g).connect(paTone);
      src.onended = () => {
        src.disconnect();
        g.disconnect();
        const idx = activeSources.indexOf(src);
        if (idx >= 0) activeSources.splice(idx, 1);
        if(!activeSources.length)void drain();
      };
      src.start(cursor);
      scheduled.push(src);
      cursor += buf.duration;
    }
    activeSources = scheduled;
    if(!scheduled.length)void drain();
  }

  function recordingId(run:Driving){
    if(isRegional)return interchange[run.target.code]??run.target.code;
    return run.next>=20?'ext-'+run.target.name.toLowerCase().replaceAll(' ','-'):run.target.code;
  }
  function trigger(kind: EventKind, run: Driving) {
    if (mode === 'off') return;
    const variant = kind === 'doorClose' ? doorCloseCount++ : 0;
    if(kind==='approach' && mode!=='template' && run.target.name==='Citayam' && run.direction>0 && run.end>20 && !isRegional && !isNambo){
      void playSequence([{clip:'kon-transit-citayam'}]);
      return;
    }
    const id=recordingId(run);
    // Interchange recordings can also serve other lines.
    if(id.startsWith('C')&&kind==='next'){
      const code=id;
      const east=(run.next>=26)===(run.direction>0);
      const best='next-'+code+(east?'-east':'-west');
      const other='next-'+code+(east?'-west':'-east');
      const clip=announcerClips[best]?best:other;
      // The recording at the Cikarang end specifically says "stasiun akhir".
      if(announcerClips[clip]&&(code!=='C26'||run.next===run.end)){
        void playSequence([{clip,gain:.96}]);
        return;
      }
    }
    const steps = buildSteps(kind, mode, id, {
      isTerminus: run.next === run.end,
      variant,
    });
    if(steps.some(s=>s.clip==='kon-safety-loop'))lastReminder=run.elapsed;
    void playSequence(steps);
  }

  function syncEnvironment(run?: Driving) {
    if (!context || !paBus || !paTone) return;
    const now = context.currentTime;
    if (!run) {
      paBus.gain.setTargetAtTime(0.75, now, 0.08);
      paTone.frequency.setTargetAtTime(8000, now, 0.08);
      return;
    }
    const doorsOpen = run.doorPhase !== 'closed';
    const targetGain = run.outside ? (doorsOpen ? 0.84 : 0.48) : 0.98;
    const targetFreq = run.outside ? (doorsOpen ? 7200 : 3200) : 14000;
    paBus.gain.setTargetAtTime(targetGain, now, 0.08);
    paTone.frequency.setTargetAtTime(targetFreq, now, 0.08);
  }

  function resetLeg(run?: Driving) {
    legKey = run ? `${run.last.code}->${run.target.code}@${run.next}` : '';
    lastElapsed = run?.elapsed ?? 0;
    fired.clear();
    if(!run)lastReminder=-Infinity;
  }

  function update(run?: Driving) {
    syncEnvironment(run);
    if (!run || mode === 'off') return;

    const currentLeg = `${run.last.code}->${run.target.code}@${run.next}`;
    if (currentLeg !== legKey || run.elapsed + 0.05 < lastElapsed) {
      if(run.elapsed+.05<lastElapsed)stop();
      resetLeg(run);
      // Warm complete phrases before traction or a station scene loads.
      const id=recordingId(run);
      const keys=new Set(['next-'+id+'-east','next-'+id+'-west',...doorClosePool]);
      if(id==='ext-citayam')keys.add('kon-transit-citayam');
      for(const kind of ['next','approach','doorOpen','doorClose'] as const){
        if(kind==='next'&&(announcerClips['next-'+id+'-west']||announcerClips['next-'+id+'-east']))continue;
        for(const step of buildSteps(kind,mode,id,{isTerminus:run.next===run.end}))keys.add(step.clip);
      }
      for(const key of keys)if(fullClip(key))void loadClip(key).catch(()=>{});
    }
    lastElapsed = run.elapsed;

    // 1) Station dwell door events (highest priority)
    if (run.arrived) {
      if (run.doorPhase === 'opening' && !fired.has('doorOpen')) {
        fired.add('doorOpen');
        trigger('doorOpen', run);
      } else if (
        run.next !== run.end &&
        (run.dwellLeft <= 10 || run.doorPhase === 'closing') &&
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
    const lead=run.next===run.end?31:21;
    const approach=Math.min(length*.55,Math.max(380,run.speed*lead));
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
      if (run.next !== run.end && (run.doorPhase === 'closing' || run.dwellLeft <= 10)) {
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
  function remind(elapsed:number,room:number){
    if(mode==='off'||mode==='template'||held||isPlaying()||!fired.has('next')||elapsed-lastReminder<145)return false;
    const clip=reminderIndex%2?'kon-emisi':'kon-safety-loop';
    if(room<(clip==='kon-safety-loop'?23:24))return false;
    lastReminder=elapsed;
    reminderIndex++;
    void playSequence([{clip,gain:.94}]);
    return true;
  }
  return { attach, hold, readyForSpot:()=>mode==='off'||fired.has('next'), remind, update, announce, stop, resetLeg, setMode, cycleMode, getMode, isPlaying };
}
