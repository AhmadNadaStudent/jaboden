import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const sfxDir = path.join(root, 'SFX');
const adsDir = path.join(sfxDir, 'ads');
fs.mkdirSync(adsDir, { recursive: true });

const srcDir = process.argv[2];
if (!srcDir || !fs.existsSync(srcDir)) {
  console.error('Usage: node work/build-env-ads.mjs <scratch-env-ads-dir>');
  process.exit(1);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jaboden-env-ads-'));
const sr = 44100;

function ffmpeg(args) {
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args], { stdio: 'pipe' });
}

function readMonoWav(filePath) {
  const tmp = path.join(tmpDir, path.basename(filePath) + '.mono.wav');
  ffmpeg(['-i', filePath, '-ar', String(sr), '-ac', '1', '-sample_fmt', 's16', tmp]);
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

function writeMonoWav(filePath, samples) {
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

function writeOut(tmpFile, destPath) {
  const data = fs.readFileSync(tmpFile);
  for (let i = 0; i < 10; i++) {
    try {
      fs.writeFileSync(destPath, data);
      return;
    } catch (err) {
      if (i === 9) throw err;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200 * (i + 1));
    }
  }
}

function makeSeamlessLoopWav(rawSamples, af, destPath, outSr = 22050) {
  const n = rawSamples.length;
  const tripled = new Float32Array(n * 3);
  tripled.set(rawSamples, 0);
  tripled.set(rawSamples, n);
  tripled.set(rawSamples, n * 2);
  const triIn = path.join(tmpDir, path.basename(destPath) + '.tri.wav');
  const triOut = path.join(tmpDir, path.basename(destPath) + '.tri.out.wav');
  writeMonoWav(triIn, tripled);
  ffmpeg(['-i', triIn, '-af', af, '-ar', String(sr), '-ac', '1', '-sample_fmt', 's16', triOut]);
  const filt = readMonoWav(triOut);
  const overlap = Math.min(Math.floor(0.6 * sr), Math.floor(n / 6));
  const cycle = new Float32Array(n);
  for (let i = 0; i < n; i++) cycle[i] = filt[n + i] ?? 0;
  for (let i = 0; i < overlap; i++) {
    const theta = (Math.PI * 0.5 * i) / overlap;
    const gIn = Math.sin(theta);
    const gOut = Math.cos(theta);
    const tail = filt[n * 2 + i] ?? cycle[i];
    cycle[i] = tail * gOut + cycle[i] * gIn;
  }
  const wav44 = path.join(tmpDir, path.basename(destPath) + '.44.wav');
  const wavOut = path.join(tmpDir, path.basename(destPath) + '.out.wav');
  writeMonoWav(wav44, cycle);
  // Resample to clean gapless PCM WAV (no MP3 encoder priming/padding stutter on Web Audio loops!)
  ffmpeg(['-i', wav44, '-ar', String(outSr), '-ac', '1', '-sample_fmt', 's16', wavOut]);
  writeOut(wavOut, destPath);
}

// Pick the steadiest non-spiky window of length `len` from a recording
function findSteadyWindow(raw, len, minStart, maxEnd) {
  const step = Math.floor(2 * sr);
  const win = Math.floor(0.5 * sr);
  let bestStart = minStart;
  let bestScore = Infinity;
  for (let s = minStart; s + len < Math.min(raw.length, maxEnd); s += step) {
    const blocks = [];
    for (let p = s; p + win <= s + len; p += win) {
      let sum = 0;
      for (let k = 0; k < win; k++) sum += raw[p + k] * raw[p + k];
      blocks.push(Math.sqrt(sum / win));
    }
    const mean = blocks.reduce((a, b) => a + b, 0) / blocks.length;
    if (mean < 0.008) continue;
    const variance = blocks.reduce((a, b) => a + (b - mean) ** 2, 0) / blocks.length;
    const maxRms = Math.max(...blocks);
    // Prefer low relative variance and no sudden loud spikes
    const score = Math.sqrt(variance) / mean + (maxRms / mean - 1) * 0.6;
    if (score < bestScore) {
      bestScore = score;
      bestStart = s;
    }
  }
  return bestStart;
}

// =========================================================================
// 1) LIVING STATION PLATFORM AMBIENCE (SFX/env-station.wav, 14s gapless WAV)
// Diffused commuter concourse murmur (layered multi-offset station walla
// with soft canopy breeze & hall air — no competing station PA words!)
// =========================================================================
function buildStationAmbience() {
  const srcFile = path.join(srcDir, 'src_NjALNRzhoTI.mp3');
  const raw = readMonoWav(srcFile);
  const dur = 14.0;
  const n = Math.floor(dur * sr);
  const xfade = Math.floor(2.4 * sr);
  const total = n + xfade;
  // Pick 4 quiet/steady non-overlapping slices across the concourse recording
  // and blend 2 forward + 2 time-reversed so intelligible PA words dissolve
  // into a natural, warm commuter crowd walla with zero train-passby spikes.
  const offsets = [
    findSteadyWindow(raw, total, Math.floor(4 * sr), Math.floor(38 * sr)),
    findSteadyWindow(raw, total, Math.floor(38 * sr), Math.floor(72 * sr)),
    findSteadyWindow(raw, total, Math.floor(72 * sr), Math.floor(104 * sr)),
    findSteadyWindow(raw, total, Math.floor(104 * sr), Math.floor(raw.length - total - sr)),
  ];

  // Gentle pink elevated-platform air breeze & subtle concourse HVAC bed
  let seed = 9091;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 0xffffffff) * 2 - 1; };
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0;
  for (let k = 0; k < sr; k++) {
    const w = rand();
    b0 = 0.997 * b0 + w * 0.028;
    b1 = 0.985 * b1 + w * 0.030;
    b2 = 0.950 * b2 + w * 0.040;
    b3 = 0.870 * b3 + w * 0.040;
    b4 = 0.975 * b4 + (b0 + b1 + b2 * 0.5 + b3 * 0.25) * 0.025;
  }

  const ext = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const t = i / sr;
    const w = rand();
    b0 = 0.997 * b0 + w * 0.028;
    b1 = 0.985 * b1 + w * 0.030;
    b2 = 0.950 * b2 + w * 0.040;
    b3 = 0.870 * b3 + w * 0.040;
    b4 = 0.975 * b4 + (b0 + b1 + b2 * 0.5 + b3 * 0.25) * 0.025;
    const air = (b0 * 0.35 + b4 * 1.45) * (0.36 + 0.04 * Math.sin(2 * Math.PI * (t / dur)));

    const c0 = raw[offsets[0] + i] ?? 0;
    const c1 = raw[offsets[1] + (total - 1 - i)] ?? 0;
    const c2 = raw[offsets[2] + i] ?? 0;
    const c3 = raw[offsets[3] + (total - 1 - i)] ?? 0;
    const walla = (c0 * 0.24 + c1 * 0.26 + c2 * 0.24 + c3 * 0.26) * 0.48;
    ext[i] = walla + air;
  }
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = ext[i];
  for (let i = 0; i < xfade; i++) {
    const theta = (Math.PI * 0.5 * i) / xfade;
    out[i] = ext[i] * Math.sin(theta) + ext[n + i] * Math.cos(theta);
  }
  makeSeamlessLoopWav(
    out,
    'highpass=f=140:poles=2,lowpass=f=2200:poles=2,equalizer=f=900:t=q:w=1.2:g=-3.5,aecho=0.86:0.80:45|98|155:0.22|0.14|0.08,acompressor=threshold=-26dB:ratio=2.2:attack=40:release=300,loudnorm=I=-24:TP=-2.5:LRA=3',
    path.join(sfxDir, 'env-station.wav'),
  );
  console.log(`Generated SFX/env-station.wav (4-layer diffused concourse walla)`);
}

// =========================================================================
// 2) LIVING JAKARTA-DEPOK TWILIGHT CITY CORRIDOR AMBIENCE (SFX/env-city.wav)
// Silky, continuous distant arterial traffic & warm viaduct evening breeze!
// Zero 16Hz modulation, zero MP3 loop gap — completely smooth and organic.
// =========================================================================
function buildCityAmbience() {
  const dur = 14.0;
  const n = Math.floor(dur * sr);
  const xfade = Math.floor(2.4 * sr);
  const total = n + xfade;
  const ext = new Float32Array(total);
  let seed = 202609;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 0xffffffff) * 2 - 1; };

  // Two independent noise generators for uncorrelated road bed & viaduct air
  let seed2 = 774103;
  const rand2 = () => { seed2 = (seed2 * 1664525 + 1013904223) >>> 0; return (seed2 / 0xffffffff) * 2 - 1; };

  let r0 = 0, r1 = 0, r2 = 0, r3 = 0;
  let p0 = 0, p1 = 0, p2 = 0, p3 = 0, p4 = 0;
  // Warm up filters for 1s so start has zero DC/transient settling
  for (let k = 0; k < sr; k++) {
    const x = rand();
    r0 = 0.995 * r0 + x * 0.032;
    r1 = 0.988 * r1 + r0 * 0.048;
    r2 = 0.965 * r2 + x * 0.025;
    r3 = 0.930 * r3 + r2 * 0.065;
    const y = rand2();
    p0 = 0.997 * p0 + y * 0.029;
    p1 = 0.985 * p1 + y * 0.032;
    p2 = 0.950 * p2 + y * 0.044;
    p3 = 0.870 * p3 + y * 0.042;
    p4 = 0.975 * p4 + (p1 + p2 * 0.65 + p3 * 0.35) * 0.025;
  }

  for (let i = 0; i < total; i++) {
    const t = i / sr;
    const x = rand();
    // Smooth distant Jakarta arterial highway hum (steady, ultra-gentle slow ebb)
    r0 = 0.995 * r0 + x * 0.032;
    r1 = 0.988 * r1 + r0 * 0.048;
    r2 = 0.965 * r2 + x * 0.025;
    r3 = 0.930 * r3 + r2 * 0.065;
    const trafficSwell = 0.90 + 0.07 * Math.sin(2 * Math.PI * (t / dur)) + 0.03 * Math.sin(2 * Math.PI * (2 * t / dur) + 1.2);
    const traffic = (r1 * 2.4 + r3 * 1.1) * trafficSwell;

    // Silky twilight elevated-viaduct breeze (smooth multi-pole pink air, no harsh flutter)
    const y = rand2();
    p0 = 0.997 * p0 + y * 0.029;
    p1 = 0.985 * p1 + y * 0.032;
    p2 = 0.950 * p2 + y * 0.044;
    p3 = 0.870 * p3 + y * 0.042;
    p4 = 0.975 * p4 + (p1 + p2 * 0.65 + p3 * 0.35) * 0.025;
    const airSwell = 0.88 + 0.12 * Math.sin(2 * Math.PI * (t / dur) + 2.1);
    const breeze = (p0 * 0.45 + p4 * 1.65) * airSwell;

    ext[i] = traffic * 0.62 + breeze * 0.48;
  }

  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = ext[i];
  for (let i = 0; i < xfade; i++) {
    const theta = (Math.PI * 0.5 * i) / xfade;
    out[i] = ext[i] * Math.sin(theta) + ext[n + i] * Math.cos(theta);
  }
  makeSeamlessLoopWav(
    out,
    'highpass=f=85:poles=2,lowpass=f=3600:poles=2,equalizer=f=320:t=q:w=1.2:g=1.5,loudnorm=I=-25:TP=-3.0:LRA=3',
    path.join(sfxDir, 'env-city.wav'),
  );
  console.log('Generated SFX/env-city.wav (smooth Jakarta-Depok twilight ambience)');
}

// =========================================================================
// 3) 3 REAL KRL JABODETABEK IN-TRAIN AUDIO ADS (SFX/ads/*.mp3)
// Processed with realistic KRL cabin ceiling-speaker PA acoustics so they
// sound genuinely played inside the JR 205 cabin during long stretches!
// =========================================================================
function buildKrlAds() {
  // Subtle in-train ceiling PA speaker character (clear, crisp, realistic cabin broadcast!)
  const cabinPaAd = (dur) => {
    const fadeOut = Math.max(0.2, dur - 0.25).toFixed(2);
    return [
      'highpass=f=210:poles=2',
      'lowpass=f=6800:poles=2',
      'equalizer=f=2100:t=q:w=1.3:g=2.2',
      'acompressor=threshold=-20dB:ratio=3.0:attack=6:release=75:makeup=1.5',
      'aecho=0.88:0.80:22|46:0.14|0.07',
      'loudnorm=I=-17.5:TP=-2.0:LRA=7',
      `afade=t=in:st=0:d=0.08,afade=t=out:st=${fadeOut}:d=0.22`,
    ].join(',');
  };

  // Ad 1: KRL Access (real Commuter Line Indonesia voice spot — clean 31s: "Wah, keren! Aku mau deh pakai KRL Access... the best choice for urban transport!")
  const ad1Tmp = path.join(tmpDir, 'ad-krl-access.mp3');
  ffmpeg([
    '-ss', '41.4', '-t', '31.2',
    '-i', path.join(srcDir, 'src_zpXeI3zzTFA.mp3'),
    '-af', cabinPaAd(31.2),
    '-ar', '24000', '-ac', '1', '-b:a', '56k', ad1Tmp,
  ]);
  writeOut(ad1Tmp, path.join(adsDir, 'ad-krl-access.mp3'));

  // Ad 2: Sarung Atlas (real Commuter Line Indonesia audio spot — clean 14.8s single spot: 0:00.2 - 0:15.0)
  const ad2Tmp = path.join(tmpDir, 'ad-sarung-atlas.mp3');
  ffmpeg([
    '-ss', '0.2', '-t', '14.8',
    '-i', path.join(srcDir, 'src_XCWdxHLxFEM.mp3'),
    '-af', cabinPaAd(14.8),
    '-ar', '24000', '-ac', '1', '-b:a', '56k', ad2Tmp,
  ]);
  writeOut(ad2Tmp, path.join(adsDir, 'ad-sarung-atlas.mp3'));

  // Ad 3: WiFi Gratis KRL (real KRL Commuter Line ad — clean 17.5s spot: 0:44.0 - 1:01.5)
  const ad3Tmp = path.join(tmpDir, 'ad-wifi-krl.mp3');
  ffmpeg([
    '-ss', '44.0', '-t', '17.5',
    '-i', path.join(srcDir, 'src_W5lcP20zNv0.mp3'),
    '-af', cabinPaAd(17.5),
    '-ar', '24000', '-ac', '1', '-b:a', '56k', ad3Tmp,
  ]);
  writeOut(ad3Tmp, path.join(adsDir, 'ad-wifi-krl.mp3'));

  console.log('Generated 3 authentic KRL in-train audio ads in SFX/ads/');
}

buildStationAmbience();
buildCityAmbience();
buildKrlAds();

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log('All living ambience & KRL ad SFX ready!');
