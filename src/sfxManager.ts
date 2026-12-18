import * as T from 'three';
import { ads, samples, type AdId, type Clip } from './sfx';
import { announcerClips } from './announcer';
import {
  getClipOverride,
  getSfxStore,
  markClipReplaced,
  replaceSfxStore,
  resolveClipUrl,
  setClipOverride,
  snapshotSfxStore,
  type SfxOverrideStore,
  type SpatialSoundZone,
} from './sfxOverrides';

export type SfxCategory = 'all' | 'horn' | 'motor' | 'cab' | 'env' | 'ads' | 'pa' | 'modified';

export interface SfxCatalogItem {
  key: string;
  label: string;
  category: Exclude<SfxCategory, 'all' | 'modified'>;
  defaultUrl: string;
  defaultLoop?: boolean;
}

export interface SfxBackupEntry {
  file: string;
  mtime: string;
  size: number;
  editCount: number;
  customCount: number;
}

export interface SfxManagerHost {
  overlayScene: T.Scene;
  getCamera: () => T.PerspectiveCamera;
  getSelectedPosition: () => T.Vector3 | null;
  focusPoint: (point: T.Vector3, radius: number) => void;
  requestRender: () => void;
  toast: (msg: string) => void;
  onCountChange?: () => void;
}

const SFX_DRAFT_KEY = 'jaboden.sfxEditor.draft.v1';
const MAX_SFX_HISTORY = 60;

const CLIP_META: Record<Clip, { label: string; category: Exclude<SfxCategory, 'all' | 'modified' | 'ads' | 'pa'>; loop?: boolean }> = {
  horn: { label: 'Klakson Utama (Klaxon0)', category: 'horn' },
  secondary: { label: 'Klakson Kedua (Klaxon1)', category: 'horn' },
  openDoor: { label: 'Pintu Buka (dooropn)', category: 'horn' },
  closeDoor: { label: 'Pintu Tutup (doorcls)', category: 'horn' },
  departure: { label: 'Desis Keberangkatan (departure)', category: 'horn' },
  hornCC206: { label: 'Klakson Balasan KA Jarak Jauh (CC 206)', category: 'horn' },
  semboyan41: { label: 'Semboyan 41 · Peluit Kondektur KA Jarak Jauh', category: 'horn' },
  semboyan35: { label: 'Semboyan 35 · Suling Berangkat CC 206', category: 'horn' },
  hornKRL: { label: 'Klakson Balasan KRL', category: 'horn' },
  alarm: { label: 'Alarm Deadman (relay2)', category: 'horn', loop: true },

  motor0: { label: 'Motor Traksi 0', category: 'motor', loop: true },
  motor1: { label: 'Motor Traksi 1', category: 'motor', loop: true },
  motor2: { label: 'Motor Traksi 2', category: 'motor', loop: true },
  motor3: { label: 'Motor Traksi 3 · Tarikan Awal', category: 'motor', loop: true },
  motor4: { label: 'Motor Traksi 4', category: 'motor', loop: true },
  motor5: { label: 'Motor Traksi 5', category: 'motor', loop: true },
  motor6: { label: 'Motor Traksi 6', category: 'motor', loop: true },
  motor7: { label: 'Motor Traksi 7', category: 'motor', loop: true },
  runCrawl: { label: 'Roda Pelan · Gemuruh', category: 'motor', loop: true },
  runKnock: { label: 'Roda Pelan · Ketukan Rel', category: 'motor' },
  run0: { label: 'Deru Roda Rendah (Run0)', category: 'motor', loop: true },
  run2: { label: 'Deru Roda Sedang (Run2)', category: 'motor', loop: true },
  run4: { label: 'Deru Roda Cepat (Run4)', category: 'motor', loop: true },
  run6: { label: 'Deru Roda Maks (Run6)', category: 'motor', loop: true },
  idle: { label: 'Dengung Kabin (Loop)', category: 'motor', loop: true },
  cpStart: { label: 'Kompresor Mulai (CpStart)', category: 'motor' },
  cpLoop: { label: 'Kompresor Mengisi (CpLoop)', category: 'motor', loop: true },
  cpEnd: { label: 'Kompresor Berhenti (CpEnd)', category: 'motor' },
  springL: { label: 'Suspensi Kiri (SpringL)', category: 'motor' },
  springR: { label: 'Suspensi Kanan (SpringR)', category: 'motor' },
  points: { label: 'Wesel Sedang (Point)', category: 'motor' },
  points1: { label: 'Wesel Cepat (Point1)', category: 'motor' },
  points2: { label: 'Wesel Pelan (Point2)', category: 'motor' },
  pointRing: { label: 'Wesel · Denting Besi', category: 'motor' },
  flange: { label: 'Decit Flens (Flange0)', category: 'motor', loop: true },
  flange1: { label: 'Gesekan Tikungan Landai (Flange1)', category: 'motor', loop: true },
  flange2: { label: 'Gesekan Tikungan Tajam (Flange2)', category: 'motor', loop: true },
  passbyWhoosh: { label: 'Hempasan Papasan (Whoosh)', category: 'motor' },
  passbyBody: { label: 'Deru Papasan (Body)', category: 'motor', loop: true },
  powerCoach: { label: 'Kereta Pembangkit', category: 'motor', loop: true },
  singingRails: { label: 'Dengung Rel (Singing Rails)', category: 'motor', loop: true },

  controller: { label: 'Tuas MC Naik/Turun', category: 'cab' },
  off: { label: 'Tuas MC Netral', category: 'cab' },
  apply: { label: 'Rem Masuk (br+)', category: 'cab' },
  release: { label: 'Rem Lepas (br-)', category: 'cab' },
  full: { label: 'Rem Penuh (brmax)', category: 'cab' },
  brakeOff: { label: 'Rem Lepas Penuh (broff)', category: 'cab' },
  air: { label: 'Desis Udara Rem (Air)', category: 'cab' },
  airHigh: { label: 'Desis Udara Tinggi', category: 'cab' },
  airZero: { label: 'Desis Udara Nol', category: 'cab' },
  airUp: { label: 'Tekanan Rem Naik (AirUp)', category: 'cab' },
  shoe: { label: 'Kampas Rem KRL', category: 'cab', loop: true },
  brakeStop: { label: 'Rem KRL · Menjelang Berhenti', category: 'cab', loop: true },
  forward: { label: 'Reverser Maju', category: 'cab' },
  reverse: { label: 'Reverser Mundur', category: 'cab' },
  pedalDown: { label: 'Deadman Pedal Injak', category: 'cab' },
  pedalUp: { label: 'Deadman Pedal Lepas', category: 'cab' },
  pedalReset: { label: 'Relay Pedal Reset', category: 'cab' },

  station: { label: 'Ambience Stasiun Utama', category: 'env', loop: true },
  envStation: { label: 'Lingkungan Stasiun (WAV)', category: 'env', loop: true },
  envCity: { label: 'Lingkungan Kota (WAV)', category: 'env', loop: true },
  ambCabin: { label: 'Ambience Kabin', category: 'env', loop: true },
  ambPlatform: { label: 'Keramaian Peron', category: 'env', loop: true },
  crossingTetot: { label: 'Palang Perlintasan · Tetot', category: 'env', loop: true },
  crossingBell: { label: 'Palang Perlintasan · Lonceng', category: 'env', loop: true },
  crossingPulse: { label: 'Palang Perlintasan · Pulsa', category: 'env', loop: true },
};

const AD_LABELS: Record<AdId, string> = {
  sarungAtlas: 'Iklan Sarung Atlas',
  dialog: 'Iklan Dialog KRL',
  wifiKrl: 'Iklan WiFi KRL',
  krlAccess: 'Iklan KRL Access',
  dataSpot: 'Iklan Paket Data',
  lps: 'LPS · Ku Aman Ada LPS',
  grabBike: 'GrabBike Hemat',
  qris: 'GoPay Merchant · QRIS',
  goFood: 'GoFood · Group Order',
  shopee11: 'Shopee 11.11 · No Na',
  film: 'Spot Film · Brand New Day (Konsep)',
  bca: 'BCA · The New Gacha',
  shopee12: 'Shopee 12.12 · Birthday Sale',
};

const ICO = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5l13 7-13 7z"/></svg>',
  stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="1.5"/></svg>',
  loop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>',
  volOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9.5 9.5 0 0 1 0 14"/></svg>',
  volOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4z"/><path d="M23 9l-6 6M17 9l6 6"/></svg>',
  upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4m0 0l-5 5m5-5 5 5M4 20h16"/></svg>',
  reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  save: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/></svg>',
  spatial: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2.5"/><path d="M7.5 7.5a6.5 6.5 0 0 0 0 9M16.5 7.5a6.5 6.5 0 0 1 0 9M4.5 4.5a10.5 10.5 0 0 0 0 15M19.5 4.5a10.5 10.5 0 0 1 0 15"/></svg>',
};

function buildCatalog(): SfxCatalogItem[] {
  const list: SfxCatalogItem[] = [];
  for (const key of Object.keys(samples) as Clip[]) {
    const meta = CLIP_META[key];
    list.push({
      key,
      label: meta?.label ?? key,
      category: meta?.category ?? 'cab',
      defaultUrl: samples[key],
      defaultLoop: meta?.loop,
    });
  }
  for (const id of Object.keys(ads) as AdId[]) {
    list.push({
      key: 'ad:' + id,
      label: AD_LABELS[id] ?? id,
      category: 'ads',
      defaultUrl: ads[id],
    });
  }
  for (const [id, url] of Object.entries(announcerClips).sort(([a], [b]) => a.localeCompare(b))) {
    list.push({
      key: 'pa:' + id,
      label: 'PA · ' + id,
      category: 'pa',
      defaultUrl: url,
    });
  }
  return list;
}

function fmtSec(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00.0';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

function fmtDateTime(iso: string) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function createSfxManager(container: HTMLElement, host: SfxManagerHost) {
  const catalog = buildCatalog();
  const catalogMap = new Map(catalog.map(item => [item.key, item]));

  let ac: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let analyser: AnalyserNode | null = null;
  const bufferCache = new Map<string, AudioBuffer>();

  // Active preview playback state
  let selectedKey = 'horn';
  let playingKey: string | null = null;
  let activeSource: AudioBufferSourceNode | null = null;
  let activeGain: GainNode | null = null;
  let activeBuffer: AudioBuffer | null = null;
  let previewRequest = 0;
  let uploading = false;
  let previewLoop = false;
  let playStartAcTime = 0;
  let playStartOffset = 0;
  let playRate = 1;
  let rafId = 0;

  // Spatial 3D zone live preview nodes & overlay markers
  let spatialPreviewOn = false;
  interface SpatialVoice {
    zoneId: string;
    clipKey: string;
    url: string;
    source: AudioBufferSourceNode;
    gain: GainNode;
    panner: StereoPannerNode | null;
  }
  const spatialVoices = new Map<string, SpatialVoice>();
  const zoneOverlay = new T.Group();
  zoneOverlay.name = 'EditorSoundZones';
  zoneOverlay.visible = false;
  host.overlayScene.add(zoneOverlay);

  // UI & persistence state
  let subView: 'clips' | 'zones' = 'clips';
  let category: SfxCategory = 'all';
  let searchQuery = '';
  let autosaveEnabled = true;
  let saveTimer = 0;
  let saveState: 'saved' | 'saving' | 'dirty' | 'error' = 'saved';
  let saveLabel = 'Siap';
  let undoStack: SfxOverrideStore[] = [];
  let redoStack: SfxOverrideStore[] = [];
  let sfxBackups: SfxBackupEntry[] = [];
  let pendingDraft: SfxOverrideStore | null = null;

  function ensureAudio(): AudioContext {
    if (!ac) {
      ac = new AudioContext();
      masterGain = ac.createGain();
      masterGain.gain.value = 1;
      analyser = ac.createAnalyser();
      analyser.fftSize = 256;
      masterGain.connect(analyser);
      analyser.connect(ac.destination);
    }
    if (ac.state === 'suspended') void ac.resume();
    return ac;
  }

  function currentClipUrl(key: string): string {
    const item = catalogMap.get(key);
    return resolveClipUrl(key, item?.defaultUrl ?? '');
  }

  async function loadAudioBuffer(key: string): Promise<AudioBuffer> {
    const url = currentClipUrl(key);
    if (!url) throw new Error('URL audio tidak ditemukan');
    const cacheKey = `${key}|${url}`;
    const hit = bufferCache.get(cacheKey);
    if (hit) return hit;
    const ctx = ensureAudio();
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const decoded = await ctx.decodeAudioData(await res.arrayBuffer());
    bufferCache.set(cacheKey, decoded);
    if (bufferCache.size > 40) {
      const first = bufferCache.keys().next().value;
      if (first) bufferCache.delete(first);
    }
    return decoded;
  }

  function stopPreview(silent = false) {
    previewRequest++;
    if (activeSource) {
      try {
        activeSource.onended = null;
        activeSource.stop();
        activeSource.disconnect();
      } catch {}
      activeSource = null;
    }
    if (activeGain) {
      try { activeGain.disconnect(); } catch {}
      activeGain = null;
    }
    playingKey = null;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (!silent) updatePlayerDeckUI();
  }

  async function playPreview(key: string, offsetSec = 0) {
    selectedKey = key;
    stopPreview(true);
    const request = previewRequest;
    const ctx = ensureAudio();
    try {
      const buffer = await loadAudioBuffer(key);
      if (selectedKey !== key || request !== previewRequest) return;
      activeBuffer = buffer;
      const ov = getClipOverride(key);
      const vol = ov?.muted ? 0 : (ov?.volume ?? 1);
      const pitch = ov?.pitch ?? 1;

      const src = ctx.createBufferSource();
      const g = ctx.createGain();
      src.buffer = buffer;
      src.loop = previewLoop;
      src.playbackRate.value = pitch;
      g.gain.value = vol;
      src.connect(g).connect(masterGain!);

      const safeOffset = Math.max(0, Math.min(offsetSec, Math.max(0, buffer.duration - 0.02)));
      activeSource = src;
      activeGain = g;
      playingKey = key;
      playStartAcTime = ctx.currentTime;
      playStartOffset = safeOffset;
      playRate = pitch;

      src.onended = () => {
        if (activeSource === src) {
          activeSource = null;
          activeGain = null;
          playingKey = null;
          if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
          updatePlayerDeckUI();
          drawWaveform();
        }
      };

      src.start(0, safeOffset);
      updatePlayerDeckUI();
      startVisualizerLoop();
    } catch (err) {
      host.toast('Gagal memutar audio: ' + (err instanceof Error ? err.message : String(err)));
      updatePlayerDeckUI();
    }
  }

  function currentPlaybackTime(): number {
    if (!activeBuffer) return 0;
    if (!playingKey || !ac) return playStartOffset;
    const elapsed = (ac.currentTime - playStartAcTime) * playRate;
    const pos = playStartOffset + elapsed;
    return previewLoop && activeBuffer.duration > 0 ? pos % activeBuffer.duration : Math.min(activeBuffer.duration, pos);
  }

  function applyLivePreviewParams() {
    if (!playingKey || playingKey !== selectedKey || !ac || !activeSource || !activeGain) return;
    const ov = getClipOverride(selectedKey);
    const vol = ov?.muted ? 0 : (ov?.volume ?? 1);
    const pitch = ov?.pitch ?? 1;
    // Preserve continuous playhead when playbackRate changes mid-play.
    const pos = currentPlaybackTime();
    playStartOffset = pos;
    playStartAcTime = ac.currentTime;
    playRate = pitch;
    activeGain.gain.setTargetAtTime(vol, ac.currentTime, 0.02);
    activeSource.playbackRate.setTargetAtTime(pitch, ac.currentTime, 0.02);
    activeSource.loop = previewLoop;
  }

  function drawWaveform() {
    const canvas = container.querySelector<HTMLCanvasElement>('#sfx-wave');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0d1016';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    if (activeBuffer && selectedKey) {
      const ch = activeBuffer.getChannelData(0);
      const step = Math.max(1, Math.floor(ch.length / w));
      ctx.fillStyle = 'rgba(110, 168, 255, 0.38)';
      for (let x = 0; x < w; x++) {
        let min = 1;
        let max = -1;
        const start = x * step;
        const end = Math.min(ch.length, start + step);
        for (let i = start; i < end; i++) {
          const v = ch[i];
          if (v < min) min = v;
          if (v > max) max = v;
        }
        const yTop = ((1 - max) * 0.5) * h;
        const yBot = ((1 - min) * 0.5) * h;
        ctx.fillRect(x, yTop, 1, Math.max(1, yBot - yTop));
      }

      const dur = activeBuffer.duration || 1;
      const cur = currentPlaybackTime();
      const px = Math.max(0, Math.min(w, (cur / dur) * w));
      ctx.fillStyle = 'rgba(255, 157, 59, 0.14)';
      ctx.fillRect(0, 0, px, h);
      ctx.fillStyle = '#ff9d3b';
      ctx.fillRect(px - 1, 0, 2, h);
    }

    // Real-time live frequency bars overlay while playing
    if (playingKey && analyser) {
      const freq = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteFrequencyData(freq);
      const bars = 28;
      const barW = w / bars;
      ctx.fillStyle = 'rgba(255, 184, 108, 0.65)';
      for (let i = 0; i < bars; i++) {
        const v = freq[Math.floor((i * freq.length) / bars)] / 255;
        const bh = v * (h * 0.55);
        ctx.fillRect(i * barW + 1, h - bh, Math.max(1, barW - 2), bh);
      }
    }
  }

  function startVisualizerLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    const tick = () => {
      drawWaveform();
      const timeEl = container.querySelector<HTMLElement>('#sfx-time');
      if (timeEl && activeBuffer) {
        timeEl.textContent = `${fmtSec(currentPlaybackTime())} / ${fmtSec(activeBuffer.duration)}`;
      }
      if (playingKey) rafId = requestAnimationFrame(tick);
      else rafId = 0;
    };
    rafId = requestAnimationFrame(tick);
  }

  // Spatial 3D Zones overlay & live preview
  const zoneMarkerGeo = new T.OctahedronGeometry(0.6, 0);
  const zoneRingGeo = new T.RingGeometry(0.97, 1, 48);
  zoneRingGeo.rotateX(-Math.PI / 2);

  function rebuildZoneMarkers() {
    while (zoneOverlay.children.length) {
      const ch = zoneOverlay.children.pop()!;
      ch.traverse(o => {
        if (o instanceof T.Mesh && o.material instanceof T.Material) o.material.dispose();
      });
    }
    for (const z of getSfxStore().zones) {
      const grp = new T.Group();
      grp.position.set(z.pos[0], z.pos[1], z.pos[2]);
      const color = z.muted ? 0x64748b : 0x38bdf8;
      const dot = new T.Mesh(
        zoneMarkerGeo,
        new T.MeshBasicMaterial({ color, wireframe: true, depthTest: false, toneMapped: false }),
      );
      dot.renderOrder = 995;
      const ring = new T.Mesh(
        zoneRingGeo,
        new T.MeshBasicMaterial({ color, side: T.DoubleSide, transparent: true, opacity: 0.55, depthTest: false, toneMapped: false }),
      );
      ring.scale.setScalar(z.radius);
      ring.renderOrder = 994;
      grp.add(dot, ring);
      zoneOverlay.add(grp);
    }
    host.requestRender();
  }

  function stopSpatialPreview() {
    for (const v of spatialVoices.values()) {
      try {
        v.source.stop();
        v.source.disconnect();
        v.gain.disconnect();
        v.panner?.disconnect();
      } catch {}
    }
    spatialVoices.clear();
  }

  function updateSpatialAudio() {
    if (!spatialPreviewOn) return;
    const ctx = ensureAudio();
    const cam = host.getCamera();
    const right = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).normalize();
    const zones = getSfxStore().zones;
    const activeIds = new Set<string>();

    for (const z of zones) {
      if (z.muted) continue;
      const pos = new T.Vector3(...z.pos);
      const dist = cam.position.distanceTo(pos);
      if (dist > z.radius * 1.15) continue;
      activeIds.add(z.id);
      const atten = Math.max(0, 1 - dist / Math.max(1, z.radius));
      const targetVol = atten * atten * z.volume;
      const toZone = pos.sub(cam.position).normalize();
      const pan = Math.max(-0.9, Math.min(0.9, toZone.dot(right)));

      const existing = spatialVoices.get(z.id);
      const url = currentClipUrl(z.clip);
      if (existing && existing.clipKey === z.clip && existing.url === url) {
        existing.gain.gain.setTargetAtTime(targetVol, ctx.currentTime, 0.08);
        existing.source.playbackRate.setTargetAtTime(z.pitch, ctx.currentTime, 0.08);
        existing.panner?.pan.setTargetAtTime(pan, ctx.currentTime, 0.08);
      } else {
        if (existing) {
          try { existing.source.stop(); existing.source.disconnect(); } catch {}
          spatialVoices.delete(z.id);
        }
        const placeholderId = z.id;
        void loadAudioBuffer(z.clip).then(buf => {
          if (!spatialPreviewOn || spatialVoices.has(placeholderId) || currentClipUrl(z.clip) !== url) return;
          const src = ctx.createBufferSource();
          const g = ctx.createGain();
          const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
          src.buffer = buf;
          src.loop = z.loop;
          src.playbackRate.value = z.pitch;
          g.gain.value = targetVol;
          if (panner) {
            panner.pan.value = pan;
            src.connect(g).connect(panner).connect(masterGain!);
          } else {
            src.connect(g).connect(masterGain!);
          }
          src.start();
          spatialVoices.set(placeholderId, { zoneId: placeholderId, clipKey: z.clip, url, source: src, gain: g, panner });
        }).catch(() => {});
      }
    }

    for (const [id, voice] of spatialVoices) {
      if (!activeIds.has(id)) {
        try {
          voice.source.stop();
          voice.source.disconnect();
          voice.gain.disconnect();
          voice.panner?.disconnect();
        } catch {}
        spatialVoices.delete(id);
      }
    }
  }

  // Persistence, Autosave, Undo/Redo, Backups
  function writeLocalDraft() {
    try {
      const snap = snapshotSfxStore();
      snap.updatedAt = new Date().toISOString();
      localStorage.setItem(SFX_DRAFT_KEY, JSON.stringify(snap));
    } catch {}
  }

  function clearLocalDraft() {
    try { localStorage.removeItem(SFX_DRAFT_KEY); } catch {}
    pendingDraft = null;
  }

  function checkLocalDraft() {
    try {
      const raw = localStorage.getItem(SFX_DRAFT_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw) as SfxOverrideStore;
      const disk = getSfxStore();
      if (
        JSON.stringify(draft.clips ?? {}) !== JSON.stringify(disk.clips ?? {}) ||
        JSON.stringify(draft.zones ?? []) !== JSON.stringify(disk.zones ?? [])
      ) {
        pendingDraft = draft;
      } else {
        localStorage.removeItem(SFX_DRAFT_KEY);
      }
    } catch {}
  }

  function pushUndo(before: SfxOverrideStore) {
    undoStack.push(before);
    if (undoStack.length > MAX_SFX_HISTORY) undoStack.shift();
    redoStack = [];
  }

  async function saveToDisk(forceBackup = false, label = '') {
    window.clearTimeout(saveTimer);
    saveState = 'saving';
    saveLabel = forceBackup ? 'Backup SFX…' : 'Menyimpan SFX…';
    updateSaveBadge();
    try {
      const res = await fetch('/__editor/sfx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ store: snapshotSfxStore(), forceBackup, label }),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      getSfxStore().updatedAt = data.updatedAt ?? new Date().toISOString();
      clearLocalDraft();
      saveState = 'saved';
      saveLabel = 'SFX Tersimpan';
      updateSaveBadge();
      if (forceBackup) {
        host.toast('SFX tersimpan & backup dibuat: ' + (data.backupFile ?? 'ok'));
        void refreshBackups();
      } else if (data.backupFile) {
        void refreshBackups();
      }
    } catch {
      saveState = 'error';
      saveLabel = 'Draft SFX lokal';
      updateSaveBadge();
      if (forceBackup) host.toast('Gagal simpan SFX ke disk — draft tetap aman di browser');
    }
  }

  function scheduleAutosave() {
    writeLocalDraft();
    host.onCountChange?.();
    if (!autosaveEnabled) {
      saveState = 'dirty';
      saveLabel = 'SFX belum disimpan';
      updateSaveBadge();
      return;
    }
    saveState = 'dirty';
    saveLabel = 'Autosave SFX…';
    updateSaveBadge();
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => { void saveToDisk(false); }, 700);
  }

  async function refreshBackups() {
    try {
      const res = await fetch('/__editor/sfx/backups', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      sfxBackups = Array.isArray(data.backups) ? data.backups : [];
    } catch {}
  }

  function undo(): boolean {
    if (!undoStack.length) return false;
    const url = currentClipUrl(selectedKey);
    const current = snapshotSfxStore();
    const prev = undoStack.pop()!;
    redoStack.push(current);
    replaceSfxStore(prev);
    applyLivePreviewParams();
    rebuildZoneMarkers();
    scheduleAutosave();
    render();
    if (url !== currentClipUrl(selectedKey)) void selectClip(selectedKey, Boolean(playingKey));
    host.toast('Undo SFX');
    return true;
  }

  function redo(): boolean {
    if (!redoStack.length) return false;
    const url = currentClipUrl(selectedKey);
    const current = snapshotSfxStore();
    const next = redoStack.pop()!;
    undoStack.push(current);
    replaceSfxStore(next);
    applyLivePreviewParams();
    rebuildZoneMarkers();
    scheduleAutosave();
    render();
    if (url !== currentClipUrl(selectedKey)) void selectClip(selectedKey, Boolean(playingKey));
    host.toast('Redo SFX');
    return true;
  }

  function updateSaveBadge() {
    const pill = container.querySelector<HTMLElement>('#sfx-save-pill');
    const txt = container.querySelector<HTMLElement>('#sfx-save-text');
    if (pill) pill.dataset.state = saveState;
    if (txt) txt.textContent = saveLabel;
  }

  function updatePlayerDeckUI() {
    const item = catalogMap.get(selectedKey);
    const ov = getClipOverride(selectedKey);
    const playBtn = container.querySelector<HTMLButtonElement>('#sfx-play');
    const loopBtn = container.querySelector<HTMLButtonElement>('#sfx-loop');
    const muteBtn = container.querySelector<HTMLButtonElement>('#sfx-mute');
    const titleEl = container.querySelector<HTMLElement>('#sfx-cur-title');
    const subEl = container.querySelector<HTMLElement>('#sfx-cur-sub');
    const volEl = container.querySelector<HTMLInputElement>('#sfx-vol');
    const volOut = container.querySelector<HTMLElement>('#sfx-vol-out');
    const pitchEl = container.querySelector<HTMLInputElement>('#sfx-pitch');
    const pitchOut = container.querySelector<HTMLElement>('#sfx-pitch-out');
    const undoB = container.querySelector<HTMLButtonElement>('#sfx-undo');
    const redoB = container.querySelector<HTMLButtonElement>('#sfx-redo');

    if (titleEl) titleEl.textContent = item?.label ?? selectedKey;
    for (const button of container.querySelectorAll<HTMLButtonElement>('.sfx-files button')) {
      button.disabled = uploading;
    }
    if (subEl) {
      subEl.textContent = ov?.customFile
        ? `Custom: ${ov.customFile.split('/').pop()}`
        : `${selectedKey} · ${item?.defaultUrl.split('?')[0].split('/').pop()}`;
      subEl.title = subEl.textContent;
    }
    if (playBtn) {
      const isPlaying = playingKey === selectedKey;
      playBtn.innerHTML = (isPlaying ? ICO.stop : ICO.play) + (isPlaying ? 'Stop' : 'Putar');
      playBtn.classList.toggle('accent', isPlaying);
    }
    if (loopBtn) {
      loopBtn.classList.toggle('active', previewLoop);
      loopBtn.innerHTML = ICO.loop + 'Loop';
    }
    if (muteBtn) {
      const muted = Boolean(ov?.muted);
      muteBtn.classList.toggle('danger', muted);
      muteBtn.classList.toggle('live-on', !muted);
      muteBtn.innerHTML = (muted ? ICO.volOff : ICO.volOn) + (muted ? 'Muted' : 'Aktif');
    }
    const vol = Math.round((ov?.volume ?? 1) * 100);
    const pitch = ov?.pitch ?? 1;
    if (volEl && document.activeElement !== volEl) volEl.value = String(vol);
    if (volOut) volOut.textContent = `${vol}%`;
    if (pitchEl && document.activeElement !== pitchEl) pitchEl.value = String(pitch);
    if (pitchOut) pitchOut.textContent = `${pitch.toFixed(2)}×`;
    if (undoB) undoB.disabled = undoStack.length === 0;
    if (redoB) redoB.disabled = redoStack.length === 0;
    const timeEl = container.querySelector<HTMLElement>('#sfx-time');
    if (timeEl) timeEl.textContent = `${fmtSec(currentPlaybackTime())} / ${fmtSec(activeBuffer?.duration ?? 0)}`;
    updateSaveBadge();
  }

  function filteredCatalog(): SfxCatalogItem[] {
    const q = searchQuery.trim().toLowerCase();
    return catalog.filter(item => {
      if (category === 'modified') {
        if (!getClipOverride(item.key)) return false;
      } else if (category !== 'all' && item.category !== category) {
        return false;
      }
      if (q && !item.label.toLowerCase().includes(q) && !item.key.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  async function selectClip(key: string, autoplay = false) {
    selectedKey = key;
    const item = catalogMap.get(key);
    previewLoop = Boolean(item?.defaultLoop);
    activeBuffer = null;
    playStartOffset = 0;
    updatePlayerDeckUI();
    drawWaveform();
    if (autoplay) {
      await playPreview(key, 0);
    } else {
      stopPreview(true);
      const request = previewRequest;
      const buffer = await loadAudioBuffer(key).catch(() => null);
      if (request !== previewRequest) return;
      activeBuffer = buffer;
      updatePlayerDeckUI();
      drawWaveform();
    }
    if (selectedKey !== key) return;
    for (const row of container.querySelectorAll<HTMLElement>('.sfx-row')) {
      const isSel = row.dataset.key === key;
      row.classList.toggle('selected', isSel);
      if (isSel) row.scrollIntoView({ block: 'nearest' });
    }
  }

  async function changeAudio(key: string, file: File, overwrite: boolean) {
    if (uploading) return;
    const item = catalogMap.get(key)!;
    const target = decodeURIComponent(new URL(item.defaultUrl, location.href).pathname);
    const ext = target.slice(target.lastIndexOf('.')).toLowerCase();
    if (!file.size || file.size > 15 * 1024 * 1024) {
      host.toast('Pilih file audio yang tidak kosong, maksimal 15 MB.');
      return;
    }
    if (overwrite && !file.name.toLowerCase().endsWith(ext)) {
      host.toast(`Pilih file ${ext} untuk menimpa sumber. Gunakan file kustom untuk format lain.`);
      return;
    }
    uploading = true;
    updatePlayerDeckUI();
    try {
      const ctx = ensureAudio();
      const bytes = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(bytes.slice(0)).catch(() => null);
      if (!decoded?.length) throw new Error('Audio tidak bisa dibaca.');
      if (overwrite && !window.confirm(
        `Timpa ${target.slice(1)} dengan ${file.name} (${fmtSec(decoded.duration)})?\n\n` +
        'File lama dicadangkan di work/sfx-backups/audio/. Undo hanya berlaku untuk pengaturan klip.'
      )) return;
      const endpoint = overwrite ? 'replace?target=' + encodeURIComponent(target) : 'upload?name=' + encodeURIComponent(file.name);
      const res = await fetch('/__editor/sfx/' + endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: bytes,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Upload gagal');
      const before = snapshotSfxStore();
      if (overwrite) {
        markClipReplaced(key, data.revision);
      } else {
        setClipOverride(key, { customFile: data.url });
      }
      if (!overwrite || before.clips[key]?.customFile) {
        pushUndo(before);
        scheduleAutosave();
      }
      host.toast(overwrite ? `File diganti. Cadangan di work/sfx-backups/audio/${data.backup}` : 'File kustom dipakai untuk ' + item.label);
      if (subView === 'clips') renderClipRows();
      if (selectedKey === key) await selectClip(key, true);
    } catch (err) {
      host.toast('Gagal mengganti file. ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      uploading = false;
      updatePlayerDeckUI();
    }
  }

  function render() {
    const st = getSfxStore();
    const modCount = Object.keys(st.clips).length;
    const zoneCount = st.zones.length;

    container.innerHTML = `
      ${pendingDraft ? `
      <div class="ed-draft-banner">
        <strong>Draft SFX lokal belum tersimpan ditemukan!</strong>
        <span>Dari ${fmtDateTime(pendingDraft.updatedAt)} (${Object.keys(pendingDraft.clips).length} klip, ${pendingDraft.zones.length} zona).</span>
        <div class="ed-btn-row">
          <button type="button" class="ed-btn accent" id="sfx-restore-draft">Pulihkan</button>
          <button type="button" class="ed-btn" id="sfx-discard-draft">Abaikan</button>
        </div>
      </div>` : ''}

      <div class="ed-btn-grid">
        <button type="button" class="ed-btn ${subView === 'clips' ? 'active' : ''}" id="sfx-view-clips">Klip SFX (${modCount} edit)</button>
        <button type="button" class="ed-btn ${subView === 'zones' ? 'active' : ''}" id="sfx-view-zones">Zona 3D (${zoneCount})</button>
      </div>

      <div class="ed-card sfx-deck">
        <h4>
          <span>Live Preview SFX</span>
          <span class="ed-save-pill" id="sfx-save-pill" data-state="${saveState}"><span class="ed-save-dot"></span><span id="sfx-save-text">${saveLabel}</span></span>
        </h4>
        <div class="ed-meta">
          <strong id="sfx-cur-title"></strong>
          <span id="sfx-cur-sub"></span>
        </div>
        <canvas id="sfx-wave" width="268" height="36" title="Klik untuk scrub / loncat posisi audio"></canvas>
        <div class="sfx-time-row">
          <small id="sfx-time">00:00.0 / 00:00.0</small>
          <div class="ed-btn-row">
            <button type="button" class="ed-mini-btn" id="sfx-undo" title="Undo SFX (Ctrl+Z)">↶</button>
            <button type="button" class="ed-mini-btn" id="sfx-redo" title="Redo SFX (Ctrl+Shift+Z)">↷</button>
            <button type="button" class="ed-mini-btn" id="sfx-save-btn" title="Simpan & Backup SFX (Ctrl+S)">${ICO.save}</button>
          </div>
        </div>
        <div class="sfx-controls">
          <button type="button" class="ed-btn" id="sfx-play">${ICO.play}Putar</button>
          <button type="button" class="ed-btn" id="sfx-loop" title="Putar berulang">${ICO.loop}Loop</button>
          <button type="button" class="ed-btn live-on" id="sfx-mute" title="Bisukan klip ini di simulator">${ICO.volOn}Aktif</button>
          <button type="button" class="ed-btn danger" id="sfx-reset-clip" title="Reset pengaturan dan lepaskan file kustom">${ICO.reset}</button>
        </div>
        <div class="sfx-files">
          <button type="button" class="ed-btn" id="sfx-upload-btn" title="Pakai salinan terpisah. Reset untuk kembali ke sumber.">${ICO.upload}File kustom</button>
          <button type="button" class="ed-btn accent" id="sfx-replace-btn" title="Ganti isi file sumber dengan format yang sama. File lama dicadangkan.">Timpa file asli</button>
        </div>
        <label class="ed-field">
          <span>Volume</span>
          <input type="range" id="sfx-vol" min="0" max="200" step="2" value="100">
          <small id="sfx-vol-out" class="sfx-num">100%</small>
        </label>
        <label class="ed-field">
          <span>Pitch</span>
          <input type="range" id="sfx-pitch" min="0.25" max="2.5" step="0.05" value="1">
          <small id="sfx-pitch-out" class="sfx-num">1.00×</small>
        </label>
        <input type="file" id="sfx-upload-file" accept=".wav,.mp3,.ogg,.flac,.m4a" hidden>
        <input type="file" id="sfx-replace-file" hidden>
      </div>

      ${subView === 'clips' ? `
      <div class="ed-card sfx-lib-card">
        <h4>Pustaka SFX (${catalog.length} klip)</h4>
        <label class="ed-field">
          <input type="text" id="sfx-search" placeholder="Cari klakson, motor, palang, PA…" value="${searchQuery.replace(/"/g, '&quot;')}">
        </label>
        <div class="sfx-cats" id="sfx-cats">
          ${([
            ['all', 'Semua'],
            ['horn', 'Klakson/Pintu'],
            ['motor', 'Motor/Rel'],
            ['cab', 'Kabin/Rem'],
            ['env', 'Lingkungan'],
            ['ads', 'Iklan'],
            ['pa', 'PA'],
            ['modified', `Edit (${modCount})`],
          ] as [SfxCategory, string][]).map(([id, lbl]) => `<button type="button" class="ed-mini-btn ${category === id ? 'active' : ''}" data-cat="${id}">${lbl}</button>`).join('')}
        </div>
        <div class="ed-list sfx-list" id="sfx-list"></div>
      </div>` : `
      <div class="ed-card">
        <h4>Sumber Suara 3D (${zoneCount})</h4>
        <div class="ed-btn-row">
          <button type="button" class="ed-btn ${spatialPreviewOn ? 'accent' : ''}" id="sfx-spatial-toggle">${ICO.spatial}${spatialPreviewOn ? 'Preview 3D: ON' : 'Preview 3D: OFF'}</button>
          <button type="button" class="ed-btn" id="sfx-add-zone">+ Taruh di Kamera</button>
        </div>
        <div class="ed-list" id="sfx-zone-list"></div>
      </div>`}
    `;

    // Draft recovery handlers
    container.querySelector<HTMLButtonElement>('#sfx-restore-draft')?.addEventListener('click', () => {
      if (!pendingDraft) return;
      const before = snapshotSfxStore();
      replaceSfxStore(pendingDraft);
      pushUndo(before);
      clearLocalDraft();
      rebuildZoneMarkers();
      void saveToDisk(true, 'pulih-draft');
      render();
      void selectClip(selectedKey);
    });
    container.querySelector<HTMLButtonElement>('#sfx-discard-draft')?.addEventListener('click', () => {
      clearLocalDraft();
      render();
    });

    // Subview toggles
    container.querySelector<HTMLButtonElement>('#sfx-view-clips')!.onclick = () => { subView = 'clips'; render(); };
    container.querySelector<HTMLButtonElement>('#sfx-view-zones')!.onclick = () => { subView = 'zones'; render(); };

    // Live Preview Deck controls
    const waveCanvas = container.querySelector<HTMLCanvasElement>('#sfx-wave')!;
    waveCanvas.onclick = e => {
      if (!activeBuffer) return;
      const r = waveCanvas.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      void playPreview(selectedKey, frac * activeBuffer.duration);
    };

    container.querySelector<HTMLButtonElement>('#sfx-play')!.onclick = () => {
      if (playingKey === selectedKey) stopPreview();
      else void playPreview(selectedKey, 0);
    };
    container.querySelector<HTMLButtonElement>('#sfx-loop')!.onclick = () => {
      previewLoop = !previewLoop;
      if (activeSource) activeSource.loop = previewLoop;
      updatePlayerDeckUI();
    };
    container.querySelector<HTMLButtonElement>('#sfx-mute')!.onclick = () => {
      const before = snapshotSfxStore();
      const cur = getClipOverride(selectedKey);
      setClipOverride(selectedKey, { muted: !cur?.muted });
      pushUndo(before);
      applyLivePreviewParams();
      scheduleAutosave();
      updatePlayerDeckUI();
      if (subView === 'clips') renderClipRows();
    };

    let sliderUndoBefore: SfxOverrideStore | null = null;
    const volInput = container.querySelector<HTMLInputElement>('#sfx-vol')!;
    volInput.onpointerdown = () => { sliderUndoBefore = snapshotSfxStore(); };
    volInput.oninput = () => {
      const v = Number(volInput.value) / 100;
      setClipOverride(selectedKey, { volume: v });
      applyLivePreviewParams();
      const out = container.querySelector<HTMLElement>('#sfx-vol-out');
      if (out) out.textContent = `${Math.round(v * 100)}%`;
    };
    volInput.onchange = () => {
      if (sliderUndoBefore) { pushUndo(sliderUndoBefore); sliderUndoBefore = null; }
      scheduleAutosave();
      if (subView === 'clips') renderClipRows();
    };

    const pitchInput = container.querySelector<HTMLInputElement>('#sfx-pitch')!;
    pitchInput.onpointerdown = () => { sliderUndoBefore = snapshotSfxStore(); };
    pitchInput.oninput = () => {
      const p = Number(pitchInput.value);
      setClipOverride(selectedKey, { pitch: p });
      applyLivePreviewParams();
      const out = container.querySelector<HTMLElement>('#sfx-pitch-out');
      if (out) out.textContent = `${p.toFixed(2)}×`;
    };
    pitchInput.onchange = () => {
      if (sliderUndoBefore) { pushUndo(sliderUndoBefore); sliderUndoBefore = null; }
      scheduleAutosave();
      if (subView === 'clips') renderClipRows();
    };

    container.querySelector<HTMLButtonElement>('#sfx-undo')!.onclick = () => { undo(); };
    container.querySelector<HTMLButtonElement>('#sfx-redo')!.onclick = () => { redo(); };
    container.querySelector<HTMLButtonElement>('#sfx-save-btn')!.onclick = () => { void saveToDisk(true, 'manual'); };

    for (const action of ['upload', 'replace']) {
      const input = container.querySelector<HTMLInputElement>(`#sfx-${action}-file`)!;
      const overwrite = action === 'replace';
      container.querySelector<HTMLButtonElement>(`#sfx-${action}-btn`)!.onclick = () => {
        const key = selectedKey;
        if (overwrite) input.accept = catalogMap.get(key)!.defaultUrl.split('?')[0].slice(-4);
        input.onchange = () => {
          const file = input.files?.[0];
          if (file) void changeAudio(key, file, overwrite);
          input.value = '';
        };
        input.click();
      };
    }

    container.querySelector<HTMLButtonElement>('#sfx-reset-clip')!.onclick = async () => {
      if (!getClipOverride(selectedKey)) {
        host.toast('Klip ini sudah dalam pengaturan asli');
        return;
      }
      const before = snapshotSfxStore();
      setClipOverride(selectedKey, null);
      pushUndo(before);
      bufferCache.clear();
      scheduleAutosave();
      host.toast('Pengaturan direset ke file sumber saat ini.');
      await selectClip(selectedKey, Boolean(playingKey));
      if (subView === 'clips') renderClipRows();
    };

    if (subView === 'clips') {
      const searchInput = container.querySelector<HTMLInputElement>('#sfx-search')!;
      searchInput.oninput = () => {
        searchQuery = searchInput.value;
        renderClipRows();
      };
      for (const btn of container.querySelectorAll<HTMLButtonElement>('#sfx-cats button')) {
        btn.onclick = () => {
          category = btn.dataset.cat as SfxCategory;
          for (const b of container.querySelectorAll<HTMLButtonElement>('#sfx-cats button')) {
            b.classList.toggle('active', b === btn);
          }
          renderClipRows();
        };
      }
      renderClipRows();
    } else {
      container.querySelector<HTMLButtonElement>('#sfx-spatial-toggle')!.onclick = () => {
        spatialPreviewOn = !spatialPreviewOn;
        if (!spatialPreviewOn) stopSpatialPreview();
        else updateSpatialAudio();
        render();
        host.toast(spatialPreviewOn ? 'Preview 3D Spatial aktif — terbang mendekati zona suara' : 'Preview 3D Spatial mati');
      };
      container.querySelector<HTMLButtonElement>('#sfx-add-zone')!.onclick = () => {
        const before = snapshotSfxStore();
        const cam = host.getCamera();
        const basePos = host.getSelectedPosition() ?? cam.position.clone().addScaledVector(
          new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion),
          10,
        );
        const item = catalogMap.get(selectedKey);
        const zone: SpatialSoundZone = {
          id: 'snd-' + Date.now().toString(36),
          label: item?.label ?? selectedKey,
          clip: selectedKey,
          pos: [Math.round(basePos.x * 10) / 10, Math.round(basePos.y * 10) / 10, Math.round(basePos.z * 10) / 10],
          radius: 65,
          volume: 0.85,
          pitch: 1,
          loop: true,
        };
        getSfxStore().zones.push(zone);
        pushUndo(before);
        rebuildZoneMarkers();
        scheduleAutosave();
        render();
        host.toast(`Zona suara 3D ditambahkan (${zone.label})`);
      };
      renderZoneRows();
    }

    updatePlayerDeckUI();
    drawWaveform();
  }

  function renderClipRows() {
    const listEl = container.querySelector<HTMLElement>('#sfx-list');
    if (!listEl) return;
    listEl.replaceChildren();
    const items = filteredCatalog();
    const shown = items.slice(0, 80);
    if (!shown.length) {
      listEl.innerHTML = `<div class="ed-empty">Tidak ada klip SFX yang cocok.</div>`;
      return;
    }
    for (const item of shown) {
      const ov = getClipOverride(item.key);
      const row = document.createElement('div');
      row.className = 'ed-item sfx-row' + (item.key === selectedKey ? ' selected' : '');
      row.dataset.key = item.key;
      const badges: string[] = [];
      if (ov?.muted) badges.push('Muted');
      if (ov?.volume !== undefined) badges.push(`${Math.round(ov.volume * 100)}%`);
      if (ov?.pitch !== undefined) badges.push(`${ov.pitch.toFixed(2)}×`);
      if (ov?.customFile) badges.push('Custom');
      row.innerHTML = `
        <div class="ed-item-main">
          <div class="ed-item-title">${item.label}</div>
          <div class="ed-item-sub">${item.key}${badges.length ? ' · ' + badges.join(' · ') : ''}</div>
        </div>
        <div class="ed-item-actions">
          <button type="button" class="ed-mini-btn" data-act="play" title="Live Preview">▶</button>
        </div>
      `;
      row.onclick = e => {
        const playBtn = (e.target as HTMLElement).closest('button[data-act="play"]');
        if (playBtn) {
          if (playingKey === item.key) stopPreview();
          else void selectClip(item.key, true);
        } else {
          void selectClip(item.key, false);
        }
      };
      listEl.append(row);
    }
    if (items.length > shown.length) {
      const more = document.createElement('div');
      more.className = 'ed-empty';
      more.textContent = `Menampilkan ${shown.length} dari ${items.length} klip — gunakan pencarian untuk menyaring.`;
      listEl.append(more);
    }
  }

  function renderZoneRows() {
    const listEl = container.querySelector<HTMLElement>('#sfx-zone-list');
    if (!listEl) return;
    listEl.replaceChildren();
    const zones = getSfxStore().zones;
    if (!zones.length) {
      listEl.innerHTML = `<div class="ed-empty">Belum ada zona suara 3D. Pilih klip di atas lalu klik <b>+ Taruh di Kamera</b>.</div>`;
      return;
    }
    for (const z of zones) {
      const card = document.createElement('div');
      card.className = 'ed-card';
      card.innerHTML = `
        <h4>
          <span>${z.muted ? '[Muted] ' : ''}${z.label}</span>
          <div class="ed-item-actions">
            <button type="button" class="ed-mini-btn" data-z="focus" title="Fokus kamera">◎</button>
            <button type="button" class="ed-mini-btn" data-z="mute">${z.muted ? 'On' : 'Mute'}</button>
            <button type="button" class="ed-mini-btn" data-z="del">✕</button>
          </div>
        </h4>
        <div class="ed-meta">Klip: <code>${z.clip}</code> · (${z.pos.join(', ')})</div>
        <label class="ed-field"><span>Radius (m)</span><input type="range" min="5" max="250" step="5" data-f="radius" value="${z.radius}"><small class="sfx-num">${z.radius}m</small></label>
        <label class="ed-field"><span>Volume</span><input type="range" min="0" max="2" step="0.05" data-f="volume" value="${z.volume}"><small class="sfx-num">${Math.round(z.volume * 100)}%</small></label>
      `;
      card.querySelector<HTMLButtonElement>('[data-z="focus"]')!.onclick = () => {
        host.focusPoint(new T.Vector3(...z.pos), Math.min(35, Math.max(8, z.radius * 0.4)));
      };
      card.querySelector<HTMLButtonElement>('[data-z="mute"]')!.onclick = () => {
        const before = snapshotSfxStore();
        z.muted = !z.muted;
        pushUndo(before);
        rebuildZoneMarkers();
        scheduleAutosave();
        renderZoneRows();
      };
      card.querySelector<HTMLButtonElement>('[data-z="del"]')!.onclick = () => {
        const before = snapshotSfxStore();
        getSfxStore().zones = getSfxStore().zones.filter(item => item.id !== z.id);
        pushUndo(before);
        rebuildZoneMarkers();
        scheduleAutosave();
        render();
      };
      let beforeRange: SfxOverrideStore | null = null;
      for (const input of card.querySelectorAll<HTMLInputElement>('input[data-f]')) {
        input.onpointerdown = () => { beforeRange = snapshotSfxStore(); };
        input.oninput = () => {
          const f = input.dataset.f as 'radius' | 'volume';
          z[f] = Number(input.value);
          const lbl = input.nextElementSibling;
          if (lbl) lbl.textContent = f === 'radius' ? `${z.radius}m` : `${Math.round(z.volume * 100)}%`;
          if (f === 'radius') rebuildZoneMarkers();
          updateSpatialAudio();
        };
        input.onchange = () => {
          if (beforeRange) { pushUndo(beforeRange); beforeRange = null; }
          scheduleAutosave();
        };
      }
      listEl.append(card);
    }
  }

  function renderBackupSection(targetEl: HTMLElement) {
    const sec = document.createElement('div');
    sec.className = 'ed-card';
    sec.innerHTML = `
      <h4>Backup SFX (${sfxBackups.length}) <button type="button" class="ed-mini-btn" id="sfx-bk-refresh">↻</button></h4>
      <div class="ed-meta">File aktif: <code>src/sfx-overrides.json</code><br>${Object.keys(getSfxStore().clips).length} klip dimodifikasi · ${getSfxStore().zones.length} zona 3D</div>
      <div class="ed-btn-grid">
        <button type="button" class="ed-btn accent" id="sfx-bk-snap">Snapshot SFX</button>
        <button type="button" class="ed-btn" id="sfx-bk-export">Ekspor SFX JSON</button>
      </div>
      <div class="ed-list" id="sfx-bk-list"></div>
    `;
    sec.querySelector<HTMLButtonElement>('#sfx-bk-refresh')!.onclick = async () => {
      await refreshBackups();
      renderBackupSection(targetEl);
    };
    sec.querySelector<HTMLButtonElement>('#sfx-bk-snap')!.onclick = async () => {
      await saveToDisk(true, 'manual');
      await refreshBackups();
      renderBackupSection(targetEl);
    };
    sec.querySelector<HTMLButtonElement>('#sfx-bk-export')!.onclick = () => {
      const blob = new Blob([JSON.stringify(snapshotSfxStore(), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `jaboden-sfx-overrides-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      host.toast('Backup SFX JSON diunduh');
    };
    const list = sec.querySelector<HTMLElement>('#sfx-bk-list')!;
    if (!sfxBackups.length) {
      list.innerHTML = `<div class="ed-empty">Belum ada backup SFX di <code>work/sfx-backups/</code>.</div>`;
    } else {
      for (const b of sfxBackups) {
        const row = document.createElement('div');
        row.className = 'ed-item';
        row.innerHTML = `
          <div class="ed-item-main">
            <div class="ed-item-title">${b.file}</div>
            <div class="ed-item-sub">${fmtDateTime(b.mtime)} · ${b.editCount} klip · ${b.customCount} zona</div>
          </div>
          <div class="ed-item-actions"><button type="button" class="ed-mini-btn">Pulihkan</button></div>
        `;
        row.querySelector('button')!.onclick = async () => {
          const before = snapshotSfxStore();
          try {
            const res = await fetch('/__editor/sfx/restore', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ file: b.file }),
            });
            const data = await res.json();
            if (!res.ok || !data.ok) throw new Error(data.error || 'Gagal');
            replaceSfxStore(data.store);
            pushUndo(before);
            clearLocalDraft();
            bufferCache.clear();
            rebuildZoneMarkers();
            render();
            void selectClip(selectedKey);
            await refreshBackups();
            host.toast('Backup SFX dipulihkan!');
          } catch {
            host.toast('Gagal memulihkan backup SFX');
          }
        };
        list.append(row);
      }
    }
    const existing = targetEl.querySelector('#sfx-backup-wrapper');
    if (existing) existing.replaceWith(sec);
    else targetEl.append(sec);
    sec.id = 'sfx-backup-wrapper';
  }

  return {
    onEditorToggle(active: boolean) {
      zoneOverlay.visible = active;
      if (active) {
        checkLocalDraft();
        void refreshBackups();
        rebuildZoneMarkers();
      } else {
        stopPreview(true);
        stopSpatialPreview();
      }
    },
    open() {
      render();
      void selectClip(selectedKey, false);
    },
    render,
    renderBackupSection,
    refreshBackups,
    updateSpatialAudio,
    saveToDisk,
    undo,
    redo,
    stopAll() {
      stopPreview();
      stopSpatialPreview();
    },
    getModifiedCount() {
      const st = getSfxStore();
      return Object.keys(st.clips).length + st.zones.length;
    },
  };
}
