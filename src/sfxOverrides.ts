import bundledSfx from './sfx-overrides.json';

export type Vec3 = [number, number, number];

export interface SfxClipOverride {
  volume?: number;
  pitch?: number;
  muted?: boolean;
  customFile?: string;
  note?: string;
}

export interface SpatialSoundZone {
  id: string;
  label: string;
  clip: string;
  pos: Vec3;
  radius: number;
  volume: number;
  pitch: number;
  loop: boolean;
  muted?: boolean;
}

export interface SfxOverrideStore {
  version: 1;
  updatedAt: string;
  clips: Record<string, SfxClipOverride>;
  zones: SpatialSoundZone[];
}

function clamp(v: number, lo: number, hi: number, fallback: number) {
  return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;
}

export function cloneSfxStore(src: Partial<SfxOverrideStore> | null | undefined): SfxOverrideStore {
  const clips: Record<string, SfxClipOverride> = {};
  if (src?.clips && typeof src.clips === 'object') {
    for (const [k, v] of Object.entries(src.clips)) {
      if (!v || typeof v !== 'object') continue;
      const entry: SfxClipOverride = {};
      if (v.volume !== undefined && Number.isFinite(Number(v.volume))) {
        entry.volume = clamp(Number(v.volume), 0, 2, 1);
      }
      if (v.pitch !== undefined && Number.isFinite(Number(v.pitch))) {
        entry.pitch = clamp(Number(v.pitch), 0.25, 2.5, 1);
      }
      if (v.muted) entry.muted = true;
      if (typeof v.customFile === 'string' && v.customFile.trim()) entry.customFile = v.customFile.trim();
      if (typeof v.note === 'string' && v.note.trim()) entry.note = v.note.trim();
      if (Object.keys(entry).length > 0) clips[k] = entry;
    }
  }
  const zones: SpatialSoundZone[] = [];
  if (Array.isArray(src?.zones)) {
    for (const z of src.zones) {
      if (!z || typeof z.id !== 'string' || typeof z.clip !== 'string') continue;
      zones.push({
        id: z.id,
        label: String(z.label || 'Sumber Suara'),
        clip: z.clip,
        pos: [Number(z.pos?.[0]) || 0, Number(z.pos?.[1]) || 0, Number(z.pos?.[2]) || 0],
        radius: clamp(Number(z.radius), 3, 500, 60),
        volume: clamp(Number(z.volume), 0, 2, 0.8),
        pitch: clamp(Number(z.pitch), 0.25, 2.5, 1),
        loop: z.loop !== false,
        ...(z.muted ? { muted: true } : {}),
      });
    }
  }
  return {
    version: 1,
    updatedAt: typeof src?.updatedAt === 'string' ? src.updatedAt : '',
    clips,
    zones,
  };
}

let store: SfxOverrideStore = cloneSfxStore(bundledSfx as Partial<SfxOverrideStore>);
let initialized = false;
const listeners = new Set<() => void>();

export function onSfxOverridesChange(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

function notify() {
  for (const fn of listeners) fn();
}

export async function initSfxOverrides(): Promise<SfxOverrideStore> {
  if (initialized) return store;
  initialized = true;
  if (import.meta.env.DEV) {
    try {
      const res = await fetch('/__editor/sfx', { cache: 'no-store' });
      if (res.ok) {
        store = cloneSfxStore(await res.json());
        notify();
      }
    } catch {
      // Keep bundled fallback
    }
  }
  return store;
}

export function getSfxStore(): SfxOverrideStore {
  return store;
}

export function snapshotSfxStore(): SfxOverrideStore {
  return cloneSfxStore(store);
}

export function replaceSfxStore(next: Partial<SfxOverrideStore>): SfxOverrideStore {
  store = cloneSfxStore(next);
  notify();
  return store;
}

export function getClipOverride(key: string): SfxClipOverride | undefined {
  return store.clips[key];
}

export function setClipOverride(key: string, patch: SfxClipOverride | null) {
  if (!patch) {
    delete store.clips[key];
  } else {
    const merged: SfxClipOverride = { ...(store.clips[key] ?? {}), ...patch };
    if (merged.volume !== undefined && Math.abs(merged.volume - 1) < 0.001) delete merged.volume;
    if (merged.pitch !== undefined && Math.abs(merged.pitch - 1) < 0.001) delete merged.pitch;
    if (!merged.muted) delete merged.muted;
    if (!merged.customFile) delete merged.customFile;
    if (!merged.note) delete merged.note;
    if (Object.keys(merged).length === 0) delete store.clips[key];
    else store.clips[key] = merged;
  }
  notify();
}

// A source overwrite keeps the filename. Refresh decoded buffers and the
// browser cache in this session without storing dev URLs in the JSON.
const revisions = new Map<string, string>();
export function markClipReplaced(key: string, revision: string) {
  revisions.set(key, revision);
  setClipOverride(key, { customFile: undefined });
}

export function resolveClipUrl(key: string, fallbackUrl: string): string {
  const custom = store.clips[key]?.customFile;
  if (custom) return custom;
  const revision = revisions.get(key);
  if (!revision) return fallbackUrl;
  return fallbackUrl + (fallbackUrl.includes('?') ? '&' : '?') + 'sfx=' + revision;
}

export function sfxIsMuted(key: string): boolean {
  return Boolean(store.clips[key]?.muted);
}

export function sfxVolumeScale(key: string): number {
  const ov = store.clips[key];
  if (!ov) return 1;
  if (ov.muted) return 0;
  return ov.volume ?? 1;
}

export function sfxPitchScale(key: string): number {
  return store.clips[key]?.pitch ?? 1;
}
