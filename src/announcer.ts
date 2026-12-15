import { isLoop,isNambo } from './line';
import type { Driving } from './driving';

export type AnnouncerMode = 'mixed' | 'kondektur' | 'template' | 'off';
export const announcerModes: readonly AnnouncerMode[] = ['mixed', 'kondektur', 'template', 'off'];
export const announcerLabels: Record<AnnouncerMode, string> = {
  mixed: 'PA: Campur',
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

const doorClosePool = [
  'kon-door-close-1',
  'kon-door-close-3',
  'kon-door-close-2',
  'kon-door-close-4',
] as const;

function buildSteps(
  kind: EventKind,
  mode: Exclude<AnnouncerMode, 'off'>,
  code: string,
  opts: { isTerminus?: boolean; side?: 'left' | 'right'; variant?: number } = {},
): Step[] {
  const variant = opts.variant ?? 0;
  const useKondektur =
    mode === 'kondektur' ||
    (mode === 'mixed' && (kind === 'doorOpen' || kind === 'doorClose'));

  // Only use recorded clips. Never splice a Bogor station into a loop PA.
  if(/^(C|T|R)/.test(code)){
    if(kind==='doorClose')return [{clip:useKondektur?doorClosePool[variant%doorClosePool.length]:'chime-station'}];
    if(kind==='doorOpen'&&useKondektur)return [{clip:opts.side==='left'?'kon-door-open-left':'kon-door-open-right'}];
    return kind==='approach'?[{clip:opts.isTerminus?'chime-terminus':'chime-station'}]:[];
  }
  // The branch names use their own recordings because they share codes.
  if(code.startsWith('ext-')){
    if(kind==='doorOpen')return useKondektur
      ? [{clip:opts.side==='left'?'kon-door-open-left':'kon-door-open-right'}]
      : [{clip:'chime-station'},{clip:code},{clip:'tpl-arrive-id',gap:.1}];
    if(kind==='doorClose')return [{clip:useKondektur?doorClosePool[variant%doorClosePool.length]:'chime-station'}];
    if(kind==='next')return [{clip:useKondektur?'kon-next-pre':'tpl-next-id'},{clip:code,gap:.06}];
    if(opts.isTerminus)return [{clip:'chime-terminus'},{clip:'tpl-terminus-pre-id'},{clip:code,gap:.06},{clip:'tpl-terminus-post-id',gap:.15}];
    return [{clip:'chime-station'},{clip:code,gap:.08},{clip:'tpl-arrive-id',gap:.11}];
  }
  if (useKondektur) {
    if (kind === 'doorOpen') {
      if (opts.side === 'left') {
        return [{ clip: 'kon-door-open-left', gain: 0.98 }];
      }
      if (variant % 2 === 0) {
        return [
          { clip: 'kon-door-open-right', gain: 0.98 },
          { clip: `pst-${code}`, gap: 0.04, gain: 0.92 },
        ];
      }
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
    return [{ clip: 'kon-arrive-belongings', gain: 0.98 }];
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
    if (announcerClips[fullNext]) {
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
  if (announcerClips[fullArr]) {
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
    if(queue.length>=3)return;
    queue.push(steps);
    void drain();
  }
  let lastReminder = -Infinity;
  let reminderIndex = 0;
  let mode: AnnouncerMode = 'mixed';
  let legKey = '';
  let lastElapsed = 0;
  let doorOpenCount = 0;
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
    const promise = fetch(url).then(async (res) => {
      if (!res.ok) throw new Error(String(res.status));
      return ac.decodeAudioData(await res.arrayBuffer());
    });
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
    const buffers = await Promise.all(steps.map((s) => loadClip(s.clip).catch(() => undefined)));
    if (token !== seqId || !context || !paTone) return;
    loading = false;
    let cursor = context.currentTime + 0.03;
    const scheduled: AudioBufferSourceNode[] = [];
    for (let i = 0; i < steps.length; i++) {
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

  function trigger(kind: EventKind, run: Driving) {
    if (mode === 'off') return;
    const variant =
      kind === 'doorOpen' ? doorOpenCount++ : kind === 'doorClose' ? doorCloseCount++ : 0;
    if(kind==='approach' && mode!=='template' && run.target.name==='Citayam' && run.direction>0 && run.end>20 && !isNambo){
      void playSequence([{clip:'kon-transit-citayam'}]);
      return;
    }
    const id=isLoop?(run.target.code==='C13'?'B09':run.target.code):run.next>=20?'ext-'+run.target.name.toLowerCase().replaceAll(' ','-'):run.target.code;
    // The transfer clips name only the next stop in Indonesian and English.
    // Reuse them on inbound western workings at the same physical station.
    if(kind==='next'&&(id==='R01'||id==='T01')){
      const clip=id==='R01'?'next-C10-west':'next-C09-west';
      if(announcerClips[clip]){
        void playSequence([{clip,gain:.96}]);
        return;
      }
    }
    if(isLoop&&kind==='next'){
      const code=run.target.code;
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
      side: run.doorSide > 0 ? 'left' : 'right',
      variant,
    });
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

    // 2) Approaching next station (or final destination)
    if (run.remaining > 45 && run.remaining <= 380 && !fired.has('approach')) {
      fired.add('approach');
      trigger('approach', run);
      return;
    }

    // 3) Next station announcement shortly after departing
    const traveled = run.direction * (run.position - run.startZ);
    if (run.speed > 4.5 && traveled >= 75 && run.remaining > 430 && !fired.has('next')) {
      fired.add('next');
      trigger('next', run);
    }
  }

  function announce(run?: Driving) {
    if (!run || mode === 'off') return;
    if (run.arrived) {
      if (run.next !== run.end && (run.doorPhase === 'closing' || run.dwellLeft <= 10)) {
        trigger('doorClose', run);
      } else {
        trigger('doorOpen', run);
      }
      return;
    }
    if (run.remaining <= 380) {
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
    if(mode==='off'||mode==='template'||isPlaying()||!fired.has('next')||elapsed-lastReminder<145)return false;
    const clip=reminderIndex%2?'kon-emisi':'kon-safety';
    if(room<(clip==='kon-safety'?31:24))return false;
    lastReminder=elapsed;
    reminderIndex++;
    void playSequence([{clip,gain:.94}]);
    return true;
  }
  return { attach, hold, readyForSpot:()=>mode==='off'||fired.has('next'), remind, update, announce, stop, resetLeg, setMode, cycleMode, getMode, isPlaying };
}
