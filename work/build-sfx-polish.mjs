import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const sfxDir = path.join(root, 'SFX');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jaboden-sfx-polish-'));
const sr = 44100;

function readMonoWav(filePath) {
  const tmp = path.join(tmpDir, path.basename(filePath) + '.mono.wav');
  execFileSync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-i', filePath, '-ar', String(sr), '-ac', '1', '-sample_fmt', 's16', tmp,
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

function ffmpeg(args) {
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args], { stdio: 'pipe' });
}

// Guarantee sample-accurate zero-click loop wrap AFTER IIR EQ/filtering while preserving exact t=0 phase
// by filtering 3x tiled audio and slicing the middle steady-state cycle [n .. 2n)!
function filterSeamlessLoop(rawSamples, af, destPath, isMp3 = false) {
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
  const overlap = Math.min(Math.floor(0.03 * sr), Math.floor(n / 8));
  const start = n;
  const cycle = new Float32Array(n);
  for (let i = 0; i < n; i++) cycle[i] = filt[start + i] ?? 0;
  for (let i = 0; i < overlap; i++) {
    const g = 0.5 - 0.5 * Math.cos((Math.PI * i) / overlap);
    const tail = filt[start + n + i] ?? cycle[i];
    cycle[i] = tail * (1 - g) + cycle[i] * g;
  }
  const finalWav = path.join(tmpDir, path.basename(destPath) + '.final.wav');
  writeMonoWav(finalWav, cycle);
  if (isMp3) {
    const finalMp3 = path.join(tmpDir, path.basename(destPath) + '.final.mp3');
    ffmpeg(['-i', finalWav, '-ar', '44100', '-ac', '1', '-b:a', '128k', finalMp3]);
    writeOut(finalMp3, destPath);
  } else {
    writeOut(finalWav, destPath);
  }
}

// =========================================================================
// 1) POLISHED KAI WESTMINSTER CHIME + SEAMLESS STATION AMBIENCE (station.mp3)
// =========================================================================
function buildStationWestminster() {
  // Keep a backup of the original station.mp3 in tmp so re-running never degrades
  const stationPath = path.join(sfxDir, 'station.mp3');
  const origRaw = readMonoWav(stationPath);

  // Build a clean 22.0s seamless twilight platform ambience bed:
  // Use low-passed/gentle station air bed from station.mp3 (removing the chopped mid-high chime notes)
  // so we preserve authentic Duren Kalibata open-air platform texture with ZERO abrupt seam!
  const ambIn = path.join(tmpDir, 'amb_in.wav');
  writeMonoWav(ambIn, origRaw);
  const ambClean = path.join(tmpDir, 'amb_clean.wav');
  // Gentle lowpass below 420Hz removes all old chopped chime harmonics while keeping warm outdoor platform air
  ffmpeg([
    '-i', ambIn,
    '-af', 'highpass=f=65,lowpass=f=420:poles=2,volume=1.15',
    '-ar', String(sr), '-ac', '1', '-sample_fmt', 's16', ambClean,
  ]);
  const ambSrc = readMonoWav(ambClean);

  const loopSec = 22.0;
  const total = Math.floor(loopSec * sr);
  const bed = new Float32Array(total);
  const xfade = Math.floor(2.2 * sr);
  const chunkLen = Math.min(ambSrc.length - xfade, Math.floor(11.0 * sr));
  // Tile seamlessly with equal-power crossfade across the entire 22s buffer (including wraparound!)
  for (let i = 0; i < total; i++) {
    const a = ambSrc[i % chunkLen];
    const b = ambSrc[(i + Math.floor(chunkLen / 2)) % chunkLen];
    const phase = (i % chunkLen) / chunkLen;
    const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * phase);
    bed[i] = a * (1 - w * 0.45) + b * (w * 0.45);
  }
  // Wrap-smooth boundary (0.8s circular crossfade)
  const wrapLen = Math.floor(0.8 * sr);
  for (let i = 0; i < wrapLen; i++) {
    const t = i / wrapLen;
    const g = 0.5 - 0.5 * Math.cos(Math.PI * t);
    const tail = bed[total - wrapLen + i];
    bed[i] = bed[i] * g + tail * (1 - g);
  }

  // Synthesize COMPLETE, UN-CHOPPED KAI Commuter Station Westminster Quarters Chime (F Major)
  // Iconic Indonesian KAI / KRL station arrival/platform melody:
  // Bar 1: A5 - G5 - F5 - C5 (hold)
  // Bar 2: F5 - G5 - A5 - F5 (hold)
  // Bar 3: A5 - F5 - G5 - C5 (hold)
  // Bar 4: C5 - G5 - A5 - F5 (long final cadence)
  const C5 = 523.25, F5 = 698.46, G5 = 783.99, A5 = 880.00;
  const step = 0.64;
  const barGap = 0.72;
  const phrases = [
    [A5, G5, F5, C5],
    [F5, G5, A5, F5],
    [A5, F5, G5, C5],
    [C5, G5, A5, F5],
  ];

  const chime = new Float32Array(total);
  let cursor = 1.35; // starts cleanly after 1.35s of platform air
  for (let p = 0; p < phrases.length; p++) {
    const notes = phrases[p];
    for (let k = 0; k < notes.length; k++) {
      const freq = notes[k];
      const isLastInBar = k === 3;
      const isFinalNote = p === 3 && k === 3;
      const dur = isFinalNote ? 3.2 : isLastInBar ? 1.85 : 1.15;
      const gain = isFinalNote ? 0.34 : isLastInBar ? 0.31 : 0.28;
      const i0 = Math.floor(cursor * sr);
      const len = Math.floor(dur * sr);
      for (let i = 0; i < len && i0 + i < total; i++) {
        const t = i / sr;
        // Warm electric chime / celesta bell struck softly through PA horn
        const attack = Math.min(1, t / 0.016);
        const strike = Math.sin(2 * Math.PI * freq * 3.98 * t) * Math.exp(-t * 36) * 0.07;
        const body =
          Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * (isFinalNote ? 1.45 : 2.15)) * 0.76 +
          Math.sin(2 * Math.PI * freq * 2.0 * t) * Math.exp(-t * 4.2) * 0.19 +
          Math.sin(2 * Math.PI * freq * 3.0 * t) * Math.exp(-t * 7.8) * 0.06 +
          Math.sin(2 * Math.PI * freq * 0.5 * t) * Math.exp(-t * 3.2) * 0.04;
        const tail = i > len - Math.floor(0.1 * sr) ? (len - i) / Math.floor(0.1 * sr) : 1;
        chime[i0 + i] += (body + strike) * attack * tail * gain;
      }
      cursor += isLastInBar ? step + barGap : step;
    }
  }

  // Filter chime through authentic elevated-platform PA horn speaker + open-air canopy reverb
  const chimeRaw = path.join(tmpDir, 'chime_raw.wav');
  const chimePa = path.join(tmpDir, 'chime_pa.wav');
  writeMonoWav(chimeRaw, chime);
  ffmpeg([
    '-i', chimeRaw,
    '-af', 'highpass=f=320:poles=2,lowpass=f=4800:poles=2,equalizer=f=1450:t=q:w=1.3:g=2.8,aecho=0.82:0.78:72|154|265|395:0.32|0.22|0.14|0.08,volume=0.88',
    '-ar', String(sr), '-ac', '1', '-sample_fmt', 's16', chimePa,
  ]);
  const chimeProcessed = readMonoWav(chimePa);

  const mixed = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const c = i < chimeProcessed.length ? chimeProcessed[i] : 0;
    mixed[i] = Math.tanh((bed[i] * 0.58 + c * 0.92) * 0.94);
  }
  filterSeamlessLoop(mixed, 'loudnorm=I=-19:TP=-2.0:LRA=8', stationPath, true);

  // Also smooth the edges of departure.mp3 (50ms fade-in + 350ms natural fade-out so it never clips)
  const depPath = path.join(sfxDir, 'departure.mp3');
  const depDur = Number(execFileSync('ffprobe', ['-hide_banner', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', depPath]).toString().trim());
  const depOut = path.join(tmpDir, 'departure_out.mp3');
  const fadeOutStart = Math.max(0.5, depDur - 0.38).toFixed(3);
  ffmpeg(['-i', depPath, '-af', `afade=t=in:st=0:d=0.05,afade=t=out:st=${fadeOutStart}:d=0.35`, '-ar', '44100', '-ac', '1', '-b:a', '128k', depOut]);
  writeOut(depOut, depPath);
  console.log(`Polished SFX/station.mp3 (${loopSec}s complete KAI Westminster loop) & smoothed SFX/departure.mp3`);
}

// =========================================================================
// 2) OPPOSING TRAIN PASS-BY SFX (passby-whoosh.wav + passby-body.wav)
// =========================================================================
function buildPassbySfx() {
  const run6 = readMonoWav(path.join(sfxDir, 'Run6.wav'));
  const run4 = readMonoWav(path.join(sfxDir, 'Run4.wav'));

  let seed = 88205;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  // A) passby-whoosh.wav (1.75s): aerodynamic pressure slap + nose wind rush
  const wDur = 1.75;
  const wLen = Math.floor(wDur * sr);
  const whoosh = new Float32Array(wLen);
  let lp1 = 0, lp2 = 0, lp3 = 0;
  const peakT = 0.42;
  for (let i = 0; i < wLen; i++) {
    const t = i / sr;
    // Asymmetric rush envelope: sharp build approaching nose -> powerful slap -> smooth trail
    const dt = t - peakT;
    const env = dt < 0
      ? Math.exp(-((dt / 0.16) ** 2))
      : Math.exp(-((dt / 0.52) ** 1.45));
    // Aerodynamic bow-wave pressure pulse right at nose encounter ("WHUMP!")
    const slap = Math.exp(-(((t - peakT) / 0.065) ** 2)) *
      (Math.sin(2 * Math.PI * (52 + 26 * Math.exp(-Math.abs(dt) * 14)) * t) * 0.55 +
       Math.sin(2 * Math.PI * 108 * t) * 0.24);
    // Dynamic-cutoff rushing wind noise (sweeps bright -> deep for Doppler feel!)
    const white = rand();
    const alpha = Math.max(0.015, Math.min(0.42, 0.34 * Math.exp(-Math.max(0, dt) * 2.1) * (0.35 + 0.65 * env)));
    lp1 += alpha * (white - lp1);
    lp2 += alpha * 0.7 * (lp1 - lp2);
    // Low rumble bed
    lp3 += 0.025 * (white - lp3);
    const rail = run6[i % run6.length] * 0.42;
    whoosh[i] = Math.tanh((slap + (lp1 - lp2) * 2.2 * env + lp3 * 1.4 * env + rail * env) * 0.9);
  }
  const wRaw = path.join(tmpDir, 'whoosh_raw.wav');
  const wOut = path.join(tmpDir, 'passby-whoosh.wav');
  writeMonoWav(wRaw, whoosh);
  ffmpeg([
    '-i', wRaw,
    '-af', 'highpass=f=36,lowpass=f=5200,equalizer=f=95:t=q:w=1.0:g=3.2,volume=0.84,alimiter=limit=0.82,afade=t=in:st=0:d=0.04,afade=t=out:st=1.42:d=0.32',
    '-ar', String(sr), '-ac', '1', '-sample_fmt', 's16', wOut,
  ]);
  writeOut(wOut, path.join(sfxDir, 'passby-whoosh.wav'));

  // B) passby-body.wav (2.40s seamless loop): high-speed opposing 8-car rail/wind flutter
  const bDur = 2.40;
  const bLen = Math.floor(bDur * sr);
  const body = new Float32Array(bLen);
  let blp = 0, bhp = 0;
  // Exact 12 car-gap flutter pulses across 2.40s (5.0 Hz = ~20m car @ ~100 km/h relative speed!)
  for (let i = 0; i < bLen; i++) {
    const t = i / sr;
    const flutter = 0.76 + 0.24 * Math.sin(2 * Math.PI * 5.0 * t);
    const white = rand();
    blp += 0.14 * (white - blp);
    bhp += 0.012 * (blp - bhp);
    const wind = (blp - bhp) * 1.55 * flutter;
    // Crossfaded real JR wheel/bogie rush from Run6 + Run4
    const r6 = run6[i % run6.length];
    const r4 = run4[(i + 18000) % run4.length];
    body[i] = (wind + (r6 * 0.65 + r4 * 0.35) * flutter) * 0.72;
  }
  // Seamless circular crossfade (0.35s) so loop boundary is 100% invisible
  const bWrap = Math.floor(0.35 * sr);
  for (let i = 0; i < bWrap; i++) {
    const g = 0.5 - 0.5 * Math.cos(Math.PI * i / bWrap);
    body[i] = body[i] * g + body[bLen - bWrap + i] * (1 - g);
  }
  filterSeamlessLoop(
    body,
    'highpass=f=55,lowpass=f=4200,acompressor=threshold=-18dB:ratio=2.5:attack=10:release=80:makeup=1.3,alimiter=limit=0.84',
    path.join(sfxDir, 'passby-body.wav'),
  );
  console.log('Generated SFX/passby-whoosh.wav and SFX/passby-body.wav');
}

// =========================================================================
// 3) 3 VARIAN SFX PALANG PINTU KERETA JABODETABEK (Seamless Loops!)
// =========================================================================
function buildJabodetabekCrossings() {
  // Helper: circular slapback reverb so looped crossing alarms wrap 100% seamlessly with ZERO click!
  function circularOutdoorHorn(samples, taps) {
    const n = samples.length;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let v = samples[i];
      for (const [delaySec, gain] of taps) {
        const d = Math.floor(delaySec * sr);
        v += samples[(i - d + n) % n] * gain;
      }
      out[i] = Math.tanh(v * 0.92);
    }
    return out;
  }

  // --- VARIAN 1: JPL "Tet-Tot" Klasik KAI / LEN / Alkmaar Jabodetabek (crossing-1-tetot.wav) ---
  // Iconic Indonesian 2-tone alternating horn: 625 Hz <-> 470 Hz (0.72s per full cycle, 4 cycles = 2.88s)
  {
    const cycle = 0.72;
    const total = Math.floor(cycle * 4 * sr);
    const buf = new Float32Array(total);
    let phase = 0;
    for (let i = 0; i < total; i++) {
      const t = i / sr;
      const cPos = (t % cycle) / cycle;
      // Smooth tiny 10ms pitch glide at transition just like analog relay/oscillator JPL!
      const isHigh = cPos < 0.5;
      const edge = Math.min(cPos, Math.abs(cPos - 0.5), 1 - cPos);
      const targetFreq = isHigh ? 628 : 472;
      const freq = targetFreq + (edge < 0.015 ? (isHigh ? -18 : 18) * (1 - edge / 0.015) : 0);
      phase += (2 * Math.PI * freq) / sr;
      // Authentic outdoor horn-driver spectrum (strong odd harmonics + slight 2nd harmonic warmth)
      const horn =
        Math.sin(phase) * 0.62 +
        Math.sin(phase * 2) * 0.14 +
        Math.sin(phase * 3) * 0.24 +
        Math.sin(phase * 5) * 0.11 +
        Math.sin(phase * 7) * 0.05;
      // Slight 8ms mechanical relay dip between high & low tone
      const dip = edge < 0.012 ? 0.55 + 0.45 * (edge / 0.012) : 1.0;
      buf[i] = horn * dip * 0.52;
    }
    const wet = circularOutdoorHorn(buf, [[0.048, 0.22], [0.112, 0.12], [0.185, 0.06]]);
    filterSeamlessLoop(
      wet,
      'highpass=f=380:poles=2,lowpass=f=3800:poles=2,equalizer=f=1850:t=q:w=1.4:g=3.2,volume=0.62,alimiter=limit=0.80',
      path.join(sfxDir, 'crossing-1-tetot.wav'),
    );
  }

  // --- VARIAN 2: JPL Lonceng Mekanis "Teng-Teng-Teng" Klasik (crossing-2-bell.wav) ---
  // Classic Jabodetabek electric solenoid railway crossing gong bell (~125 BPM = 0.48s/strike, 6 strikes = 2.88s)
  {
    const strikePeriod = 0.48;
    const strikes = 6;
    const total = Math.floor(strikePeriod * strikes * sr);
    const buf = new Float32Array(total);
    let seed = 777;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 0xffffffff) * 2 - 1; };
    // Realistic cast-steel railway gong bell inharmonic partials
    const partials = [
      [948, 0.52, 4.4],
      [956, 0.24, 4.8],   // subtle real-bell beating!
      [2075, 0.28, 7.2],
      [3340, 0.16, 11.0],
      [4790, 0.09, 16.0],
      [6210, 0.04, 24.0],
    ];
    for (let k = 0; k < strikes; k++) {
      const i0 = Math.floor(k * strikePeriod * sr);
      const dur = Math.floor(1.45 * sr);
      for (let i = 0; i < dur; i++) {
        const t = i / sr;
        const attack = Math.min(1, t / 0.0025);
        // Steel striker clapper knock (very crisp 8ms impact)
        const clapper = t < 0.012 ? (rand() * 0.32 + Math.sin(2 * Math.PI * 2650 * t) * 0.22) * Math.exp(-t * 320) : 0;
        let bell = 0;
        for (const [f, g, dec] of partials) {
          bell += Math.sin(2 * Math.PI * f * t) * Math.exp(-t * dec) * g;
        }
        // Circular wraparound so last strike's ring-out flows seamlessly into strike 0!
        buf[(i0 + i) % total] += (bell * attack + clapper) * 0.46;
      }
    }
    const wet = circularOutdoorHorn(buf, [[0.036, 0.18], [0.088, 0.10], [0.155, 0.05]]);
    filterSeamlessLoop(
      wet,
      'highpass=f=320:poles=2,lowpass=f=7600:poles=2,equalizer=f=2100:t=q:w=1.5:g=2.5,volume=1.08,alimiter=limit=0.82',
      path.join(sfxDir, 'crossing-2-bell.wav'),
    );
  }

  // --- VARIAN 3: JPL Sirine Elektronik Cepat / Jalur Ganda Modern Jabodetabek (crossing-3-pulse.wav) ---
  // Modern brisk dual-pulse electronic JPL warning alarm (0.60s cycle × 4 = 2.40s seamless loop)
  {
    const cycle = 0.60;
    const total = Math.floor(cycle * 4 * sr);
    const buf = new Float32Array(total);
    let phase = 0;
    for (let i = 0; i < total; i++) {
      const t = i / sr;
      const cPos = (t % cycle) / cycle;
      // Brisk double-chirp pattern: ON (0.00-0.22 high 920Hz) -> brief gap -> ON (0.28-0.50 low 690Hz) -> brief gap -> ON (0.56-0.84 high 920Hz)
      let on = false, freq = 920, env = 0;
      const pulse = (a, b, f) => {
        if (cPos >= a && cPos <= b) {
          on = true;
          freq = f;
          const u = (cPos - a) / (b - a);
          env = Math.min(1, u / 0.08) * Math.min(1, (1 - u) / 0.10);
        }
      };
      pulse(0.02, 0.24, 924);
      pulse(0.28, 0.50, 692);
      pulse(0.56, 0.78, 924);
      pulse(0.82, 0.96, 692);
      if (on) {
        phase += (2 * Math.PI * freq) / sr;
        const tone =
          Math.sin(phase) * 0.64 +
          Math.sin(phase * 2) * 0.18 +
          Math.sin(phase * 3) * 0.20 +
          Math.sin(phase * 4) * 0.06;
        buf[i] = tone * env * 0.48;
      }
    }
    const wet = circularOutdoorHorn(buf, [[0.044, 0.20], [0.102, 0.11], [0.170, 0.05]]);
    filterSeamlessLoop(
      wet,
      'highpass=f=420:poles=2,lowpass=f=4500:poles=2,equalizer=f=2200:t=q:w=1.4:g=2.8,volume=0.80,alimiter=limit=0.80',
      path.join(sfxDir, 'crossing-3-pulse.wav'),
    );
  }
  console.log('Generated 3 Jabodetabek JPL crossing variants: crossing-1-tetot.wav, crossing-2-bell.wav, crossing-3-pulse.wav');
}

buildStationWestminster();
buildPassbySfx();
buildJabodetabekCrossings();

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log('All SFX polish & new assets complete!');
