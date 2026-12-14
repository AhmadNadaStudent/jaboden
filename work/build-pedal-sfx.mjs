import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const sfxDir = path.join(root, 'SFX');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krl-pedal-'));

function readMonoWav(filePath, targetSr = 44100) {
  const tmp = path.join(tmpDir, path.basename(filePath) + '.raw.wav');
  execFileSync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-i', filePath, '-ar', String(targetSr), '-ac', '1', '-sample_fmt', 's16', tmp,
  ]);
  const buf = fs.readFileSync(tmp);
  let off = 12;
  while (off < buf.length && buf.toString('ascii', off, off + 4) !== 'data') {
    off += 8 + buf.readUInt32LE(off + 4);
  }
  const len = buf.readUInt32LE(off + 4) / 2;
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) out[i] = buf.readInt16LE(off + 8 + i * 2) / 32768;
  return out;
}

function writeMonoWav(filePath, samples, sr = 44100) {
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
}

// Resample with linear interpolation to change pitch/speed naturally
function resample(src, rate) {
  const outLen = Math.max(1, Math.floor(src.length / rate));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * rate;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = src[idx] ?? 0;
    const b = src[Math.min(src.length - 1, idx + 1)] ?? 0;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

// Trim leading silence so transients align cleanly to 0ms
function trimStart(src, threshold = 0.03) {
  let i = 0;
  while (i < src.length && Math.abs(src[i]) < threshold) i++;
  return src.subarray(Math.max(0, i - 60));
}

function addLayer(dst, src, offsetSec, gain, sr = 44100, fadeOutSec = 0.025) {
  const start = Math.floor(offsetSec * sr);
  const fadeSamples = Math.floor(fadeOutSec * sr);
  for (let i = 0; i < src.length && start + i < dst.length; i++) {
    let env = 1;
    if (i > src.length - fadeSamples) env = Math.max(0, (src.length - i) / fadeSamples);
    dst[start + i] += src[i] * gain * env;
  }
}

const sr = 44100;
const mc = trimStart(readMonoWav(path.join(sfxDir, 'mc.wav'), sr), 0.025);
const relay = trimStart(readMonoWav(path.join(sfxDir, 'relay.wav'), sr), 0.03);

// Deterministic PRNG for physical spring/shoe micro-friction texture
let seed = 20546;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return (seed / 0xffffffff) * 2 - 1;
};

// 1) DEADMAN PEDAL DOWN (pedal-down.wav):
// Heavy steel foot switch pressed by driver's shoe against cab floorboard:
// - 0ms: rubber shoe contact + low steel floorboard thud (76Hz + 135Hz damped)
// - 14ms: deep heavy mechanical depression clunk (real JR cab mc.wav @ 0.66x speed)
// - 28ms: industrial limit-switch / deadman microswitch snap (real relay.wav @ 0.94x speed)
const down = new Float32Array(Math.floor(0.28 * sr));
for (let i = 0; i < down.length; i++) {
  const t = i / sr;
  // Cab steel floorboard thump (very tight, weighty, non-boomy)
  const thud =
    Math.sin(2 * Math.PI * (78 - 22 * Math.min(1, t / 0.05)) * t) * Math.exp(-t * 38) * 0.34 +
    Math.sin(2 * Math.PI * 142 * t) * Math.exp(-t * 54) * 0.18;
  // Subtle spring/shoe slide friction during initial 25ms travel
  const slide = t < 0.035 ? rand() * Math.sin(Math.PI * t / 0.035) * 0.035 : 0;
  down[i] = thud + slide;
}
addLayer(down, resample(mc.subarray(0, Math.floor(0.14 * sr)), 0.68), 0.010, 0.72, sr, 0.04);
addLayer(down, resample(relay.subarray(0, Math.floor(0.14 * sr)), 0.94), 0.026, 0.62, sr, 0.03);

const downRaw = path.join(tmpDir, 'pedal-down-raw.wav');
writeMonoWav(downRaw, down, sr);
execFileSync('ffmpeg', [
  '-y', '-hide_banner', '-loglevel', 'error',
  '-i', downRaw,
  '-af', 'highpass=f=45,lowpass=f=6800,equalizer=f=110:t=q:w=1.1:g=2.5,equalizer=f=2400:t=q:w=1.4:g=1.8,alimiter=limit=0.92,afade=t=out:st=0.22:d=0.055',
  '-ar', '44100', '-ac', '1', '-sample_fmt', 's16',
  path.join(sfxDir, 'pedal-down.wav'),
]);

// 2) DEADMAN PEDAL UP (pedal-up.wav):
// Spring-loaded steel foot pedal returning cleanly to upper stop when foot lifts:
// - 0ms: microswitch release click (real relay.wav @ 1.18x, softer)
// - 18ms: spring-return metallic top-stop clack (real mc.wav @ 1.18x, snappy)
// - 52ms: subtle damped mechanical housing settle/rebound
const up = new Float32Array(Math.floor(0.24 * sr));
for (let i = 0; i < up.length; i++) {
  const t = i / sr;
  // Brief coil spring release zing (heavily damped metallic resonance ~420Hz & 980Hz)
  const spring =
    (Math.sin(2 * Math.PI * 390 * t) * 0.05 + Math.sin(2 * Math.PI * 940 * t) * 0.025) *
    Math.exp(-t * 48) * Math.min(1, t / 0.008);
  // Top rubber-bumper knock at ~20ms
  const dt = t - 0.019;
  const knock = dt > 0 ? Math.sin(2 * Math.PI * 165 * dt) * Math.exp(-dt * 65) * 0.22 : 0;
  up[i] = spring + knock;
}
addLayer(up, resample(relay.subarray(0, Math.floor(0.11 * sr)), 1.22), 0.002, 0.44, sr, 0.02);
addLayer(up, resample(mc.subarray(0, Math.floor(0.11 * sr)), 1.24), 0.018, 0.56, sr, 0.03);
addLayer(up, resample(mc.subarray(0, Math.floor(0.06 * sr)), 1.45), 0.055, 0.16, sr, 0.02);

const upRaw = path.join(tmpDir, 'pedal-up-raw.wav');
writeMonoWav(upRaw, up, sr);
execFileSync('ffmpeg', [
  '-y', '-hide_banner', '-loglevel', 'error',
  '-i', upRaw,
  '-af', 'highpass=f=85,lowpass=f=7600,equalizer=f=1800:t=q:w=1.4:g=2.0,alimiter=limit=0.88,afade=t=out:st=0.18:d=0.055',
  '-ar', '44100', '-ac', '1', '-sample_fmt', 's16',
  path.join(sfxDir, 'pedal-up.wav'),
]);

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log('Generated SFX/pedal-down.wav and SFX/pedal-up.wav');
