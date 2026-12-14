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
// 1) POLISHED ORIGINAL KAI WESTMINSTER STATION LOOP (SFX/station.mp3)
// Keeps 100% of the real Duren Kalibata recording:
// - Removes camera-handling rub/rumble (<185Hz + adeclick + gentle afftdn)
// - Excludes the cut-off fragments (0.0-3.35s and 11.45-16.0s mic rub)
// - Preserves the complete 8-note Westminster chime (3.35-11.45s) + smooth real air tail
// =========================================================================
function buildStationWestminster() {
  const stationPath = path.join(sfxDir, 'station.mp3');
  const raw = readMonoWav(stationPath);
  if (raw.length < Math.floor(15.5 * sr)) {
    console.log('SFX/station.mp3 already repaired; skipping re-trim.');
    return;
  }
  const origWav = path.join(tmpDir, 'station_orig.wav');
  const cleanWav = path.join(tmpDir, 'station_clean.wav');
  writeMonoWav(origWav, raw);
  ffmpeg([
    '-i', origWav,
    '-af', 'highpass=f=185:poles=2,lowpass=f=6800:poles=2,afftdn=nf=-27:tn=1,adeclick',
    '-ar', String(sr), '-ac', '1', '-sample_fmt', 's16', cleanWav,
  ]);
  const src = readMonoWav(cleanWav);
  const slice = (t0, t1) => src.subarray(Math.floor(t0 * sr), Math.floor(t1 * sr));
  const chimeCore = slice(3.35, 11.45);
  const cleanAir = slice(7.10, 8.10);
  const cleanAirRev = new Float32Array(cleanAir.length);
  for (let i = 0; i < cleanAir.length; i++) cleanAirRev[i] = cleanAir[cleanAir.length - 1 - i];
  const preAir = slice(2.85, 3.70);

  const chunks = [chimeCore, cleanAir, cleanAirRev, preAir];
  const f = Math.floor(0.38 * sr);
  let total = chunks[0].length;
  for (let i = 1; i < chunks.length; i++) total += chunks[i].length - f;
  const stitched = new Float32Array(total);
  stitched.set(chunks[0], 0);
  let pos = chunks[0].length;
  for (let c = 1; c < chunks.length; c++) {
    const ch = chunks[c];
    for (let i = 0; i < f; i++) {
      const g = 0.5 - 0.5 * Math.cos((Math.PI * i) / f);
      stitched[pos - f + i] = stitched[pos - f + i] * (1 - g) + ch[i] * g;
    }
    stitched.set(ch.subarray(f), pos);
    pos += ch.length - f;
  }

  const wrap = Math.floor(0.45 * sr);
  const loopLen = stitched.length - wrap;
  const out = new Float32Array(loopLen);
  for (let i = 0; i < loopLen; i++) out[i] = stitched[i];
  for (let i = 0; i < wrap; i++) {
    const g = 0.5 - 0.5 * Math.cos((Math.PI * i) / wrap);
    out[i] = stitched[loopLen + i] * (1 - g) + out[i] * g;
  }

  const tmpWav = path.join(tmpDir, 'station_polished.wav');
  const tmpMp3 = path.join(tmpDir, 'station_polished.mp3');
  writeMonoWav(tmpWav, out);
  ffmpeg([
    '-i', tmpWav,
    '-af', 'equalizer=f=1150:t=q:w=1.2:g=1.6,alimiter=limit=0.88',
    '-ar', '44100', '-ac', '1', '-b:a', '128k', tmpMp3,
  ]);
  writeOut(tmpMp3, stationPath);
  console.log(`Repaired original SFX/station.mp3 (${(loopLen / sr).toFixed(2)}s clean seamless 8-note Westminster loop)`);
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
