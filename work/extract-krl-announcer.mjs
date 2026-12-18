import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const outDir = path.join(root, 'SFX', 'announcer');
const src = process.argv[2];
if (src !== '--chime' && (!src || !fs.existsSync(src))) {
  console.error('Usage: node work/extract-krl-announcer.mjs <path-to-reference-audio.m4a>');
  process.exit(1);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krl-ref-extract-'));
fs.mkdirSync(outDir, { recursive: true });

function runFfmpeg(args) {
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args], { stdio: 'pipe' });
}

// One complete two-note cue before the English part of the Depok Baru take.
// The first cue has wheel impacts and the old B02 take has a second attack.
function extractStationChime() {
  const tmp = path.join(tmpDir, 'chime-station.mp3');
  // Leave the top end open for the in-game speaker. Bring out the recorded
  // overtones of the two bells without boosting the carriage hiss with them.
  const filter = 'atrim=start=6.16:end=8.48,asetpts=PTS-STARTPTS,' +
    'highpass=f=280,equalizer=f=1332:t=q:w=6:g=7,' +
    'equalizer=f=1557:t=q:w=6:g=6,equalizer=f=1998:t=q:w=6:g=5,' +
    'afade=t=in:d=0.025,afade=t=out:st=2.12:d=0.20,volume=3.6dB';
  runFfmpeg(['-i', path.join(outDir, 'arr-B20.mp3'), '-af', filter,
    '-ar', '24000', '-ac', '1', '-b:a', '96k', tmp]);
  writeOut(tmp, path.join(outDir, 'chime-station.mp3'));
}

if (src === '--chime') {
  try { extractStationChime(); }
  finally { fs.rmSync(tmpDir, { recursive: true, force: true }); }
  process.exit(0);
}

function writeOut(tmpMp3, destPath) {
  const data = fs.readFileSync(tmpMp3);
  for (let i = 0; i < 12; i++) {
    try {
      fs.writeFileSync(destPath, data);
      return;
    } catch (err) {
      if (i === 11) throw err;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200 * (i + 1));
    }
  }
}

// Clean studio restoration for automated KRL PIDS announcer (jernih, removes low train bogie rumble & steady HVAC hiss)
function cleanTemplateFilter(dur) {
  const fadeOutStart = Math.max(0.05, dur - 0.045).toFixed(3);
  return [
    'highpass=f=145:poles=2',
    'lowpass=f=8800:poles=2',
    'afftdn=nf=-25:tn=1',
    'equalizer=f=2600:t=q:w=1.2:g=2.2',
    'equalizer=f=320:t=q:w=1.0:g=-1.5',
    'acompressor=threshold=-20dB:ratio=2.4:attack=6:release=70:makeup=1.5',
    'loudnorm=I=-16:TP=-1.5:LRA=8',
    `afade=t=in:st=0:d=0.02,afade=t=out:st=${fadeOutStart}:d=0.04`,
  ].join(',');
}

// Authentic KRL kondektur PA handset mic filter (keeps the unmistakable gritty cabin PA character while removing rumble)
function cleanKondekturFilter(dur) {
  const fadeOutStart = Math.max(0.05, dur - 0.05).toFixed(3);
  return [
    'highpass=f=240:poles=2',
    'lowpass=f=3900:poles=2',
    'afftdn=nf=-29:tn=1',
    'equalizer=f=1350:t=q:w=1.3:g=3.0',
    'acompressor=threshold=-20dB:ratio=3.2:attack=5:release=65:makeup=2.0',
    'loudnorm=I=-15.5:TP=-1.5:LRA=7',
    `afade=t=in:st=0:d=0.02,afade=t=out:st=${fadeOutStart}:d=0.045`,
  ].join(',');
}

// Same real voice actress name routed through matching PA handset filter for Kondektur-only station callouts
function paFilterStation(dur) {
  const fadeOutStart = Math.max(0.05, dur - 0.04).toFixed(3);
  return [
    'highpass=f=310:poles=2',
    'lowpass=f=3300:poles=2',
    'afftdn=nf=-26:tn=1',
    'equalizer=f=1300:t=q:w=1.3:g=4.0',
    'equalizer=f=2200:t=q:w=1.6:g=2.5',
    'acompressor=threshold=-19dB:ratio=3.8:attack=5:release=60:makeup=2.0',
    'aecho=0.85:0.76:22:0.16',
    'loudnorm=I=-16:TP=-1.5:LRA=7',
    `afade=t=in:st=0:d=0.015,afade=t=out:st=${fadeOutStart}:d=0.035`,
  ].join(',');
}

function extractClip(id, start, end, style = 'template') {
  const dur = +(end - start).toFixed(3);
  const tmp = path.join(tmpDir, `${id}.mp3`);
  const af = style === 'kondektur' ? cleanKondekturFilter(dur) : style === 'pa-station' ? paFilterStation(dur) : cleanTemplateFilter(dur);
  const bitrate = style === 'kondektur' ? '48k' : '56k';
  runFfmpeg(['-ss', String(start), '-t', String(dur), '-i', src, '-af', af, '-ar', '24000', '-ac', '1', '-b:a', bitrate, tmp]);
  writeOut(tmp, path.join(outDir, `${id}.mp3`));
}

// 1) Core real template building blocks (REAL KAI Commuter voice actress & REAL KRL chimes!)
const coreTemplate = [
  ['chime-terminus',      92.80,  94.75],
  ['tpl-next-id',       1458.85, 1462.80], // [Chime] Stasiun berikutnya,
  ['tpl-next-en',       1463.75, 1466.95], // [Chime] Next station,
  ['tpl-arrive-id',        3.90,   7.30],  // Hati-hati melangkah, perhatikan celah peron.
  ['tpl-arrive-en',       11.00,  14.10],  // Watch your step, and please mind the platform gap.
  ['tpl-terminus-pre-id', 92.75,  97.50],  // [Chime] Sesaat lagi, kereta akan tiba di stasiun akhir,
  ['tpl-terminus-post-id',99.65, 108.05],  // Periksa kembali barang bawaan Anda... Kereta Commuter Indonesia.
  ['tpl-terminus-pre-en',108.30, 113.15],  // [Chime] Shortly we will arrive at final destination,
  ['tpl-terminus-post-en',115.00,120.20],  // Please mind your belongings. Thank you for commuting...
  ['tpl-terminus-B01',    92.75, 120.20],  // FULL uncut real Jakarta Kota terminus announcement (ID + EN)
];

// 2) All 20 REAL station names (exact real KAI Commuter announcer voice!)
const stationNames = [
  ['B01',   97.68,   99.42], // Stasiun Jakarta Kota
  ['B02',    2.55,    3.82], // Jayakarta
  ['B03',  560.15,  561.35], // Mangga Besar
  ['B04',  686.25,  687.55], // Sawah Besar
  ['B05',  780.40,  781.30], // Juanda
  ['B07',  973.25,  974.35], // Gondangdia
  ['B08', 1130.65, 1131.65], // Cikini
  ['B09', 1336.30, 1337.35], // Manggarai
  ['B10', 1462.80, 1463.70], // Tebet
  ['B11', 1637.35, 1638.35], // Cawang
  ['B12', 1844.15, 1845.75], // Duren Kalibata
  ['B13', 1934.70, 1936.40], // Pasar Minggu Baru
  ['B14', 2168.00, 2169.35], // Pasar Minggu
  ['B15', 2355.10, 2356.30], // Tanjung Barat
  ['B16', 2561.20, 2562.55], // Lenteng Agung
  ['B17', 2675.95, 2678.00], // Universitas Pancasila
  ['B18', 2864.10, 2866.05], // Universitas Indonesia
  ['B19', 3000.40, 3001.50], // Pondok Cina
  ['B20', 3197.90, 3199.30], // Depok Baru
  ['B21', 3329.70, 3330.75], // Depok
];

// 3) Uncut REAL full station arrival announcements straight from ref_full.m4a (ID + EN with real chime!)
const fullArrivals = [
  ['B02',    0.35,   14.20], // Jayakarta (ID + EN, crystal clear)
  ['B03',  558.20,  571.80], // Mangga Besar (ID + EN)
  ['B05',  776.80,  791.20], // Juanda (ID + EN)
  ['B07',  970.30,  984.60], // Gondangdia (ID + EN)
  ['B08', 1128.40, 1141.30], // Cikini (ID + EN)
  ['B09', 1326.80, 1341.80], // Manggarai (ID + EN)
  ['B10', 1548.20, 1565.50], // Tebet (ID + EN, real underpass announcement!)
  ['B11', 1707.50, 1720.80], // Cawang (real safety crossing announcement!)
  ['B12', 1842.00, 1856.60], // Duren Kalibata (ID + EN)
  ['B13', 1951.00, 1965.20], // Pasar Minggu Baru (ID + EN)
  ['B14', 2165.80, 2179.80], // Pasar Minggu (ID + EN)
  ['B15', 2362.00, 2376.20], // Tanjung Barat (ID + EN)
  ['B16', 2558.50, 2572.60], // Lenteng Agung (ID + EN)
  ['B17', 2668.40, 2681.50], // Universitas Pancasila (ID + EN)
  ['B18', 2861.50, 2876.30], // Universitas Indonesia (ID + EN)
  ['B19', 3013.20, 3022.50], // Pondok Cina (mind belongings)
  ['B20', 3195.50, 3207.40], // Depok Baru (ID + EN)
];

// 4) Uncut REAL full "Stasiun berikutnya / Next station" announcements straight from ref_full.m4a
const fullNext = [
  ['B05',  757.50,  771.20], // Stasiun berikutnya, Juanda / Next station, Juanda
  ['B07',  872.50,  885.50], // Stasiun berikutnya, Gondangdia / Next station, Gondangdia
  ['B09', 1310.20, 1324.50], // Stasiun berikutnya, Stasiun Transit Manggarai / Next station, Transit Station Manggarai
  ['B10', 1458.85, 1468.00], // Stasiun berikutnya, Tebet / Next station, Tebet
  ['B11', 1632.50, 1644.20], // Stasiun berikutnya, Cawang / Next station, Cawang
  ['B13', 1929.50, 1941.80], // Stasiun berikutnya, Pasar Minggu Baru / Next station, Pasar Minggu Baru
  ['B15', 2350.50, 2361.80], // Stasiun berikutnya, Tanjung Barat / Next station, Tanjung Barat
  ['B21', 3325.80, 3338.80], // Stasiun berikutnya, Depok + berikan jalan penumpang turun
];

// 5) 100% REAL Kondektur PA Mic clips straight from ref_full.m4a!
const kondekturClips = [
  ['kon-door-open-right',    24.00,   26.58], // Hati-hati pintu sebelah kanan akan dibuka
  ['kon-door-open-left',   3406.95, 3415.75], // Hati-hati penumpang perhatikan celah peron... pintu yang akan dibuka pintu sebelah kiri dari arah lajunya kereta
  ['kon-door-open-generic',1861.80, 1866.80], // Hati-hati pintu dibuka, hati-hati pintu dibuka, attention door will be open, pintu dibuka
  ['kon-door-close-1',       43.65,   50.55], // Hati-hati pintu akan ditutup, hati-hati pintu akan segera ditutup
  ['kon-door-close-2',      717.65,  723.10], // Dapat diberangkatkan kembali, hati-hati pintu akan ditutup, hati-hati pintu akan ditutup
  ['kon-door-close-3',     1743.00, 1751.30], // Pintu ditutup kembali, hati-hati pintu ditutup, attention door will be closed, pintu ditutup
  ['kon-door-close-4',     2206.45, 2214.20], // Persiapan diberangkatkan kembali, pintu ditutup, hati-hati pintu ditutup kembali, attention door will be closed
  ['kon-arrive-belongings',1974.80, 1985.80], // Periksa kembali tiket serta barang bawaan Anda, pastikan tidak ada yang tertinggal, hati-hati pintu dibuka
  ['kon-safety',            645.20,  674.00], // Kami menghimbau kepada seluruh penumpang untuk selalu menjaga barang bawaan Anda & kebersihan rangkaian
  ['kon-next-pre',          674.95,  676.65], // Stasiun berikutnya, Stasiun...
];

console.log(`Extracting ${coreTemplate.length} core template clips...`);
for (const [id, a, b] of coreTemplate) extractClip(id, a, b, 'template');

console.log(`Extracting ${stationNames.length} real station names (clean + PA mic)...`);
for (const [code, a, b] of stationNames) {
  extractClip(`st-${code}`, a, b, 'template');
  extractClip(`pst-${code}`, a, b, 'pa-station');
}

console.log(`Extracting ${fullArrivals.length} full uncut station arrival announcements...`);
for (const [code, a, b] of fullArrivals) extractClip(`arr-${code}`, a, b, 'template');
extractStationChime();

console.log(`Extracting ${fullNext.length} full uncut next-station announcements...`);
for (const [code, a, b] of fullNext) extractClip(`next-${code}`, a, b, 'template');

console.log(`Extracting ${kondekturClips.length} real Kondektur PA mic clips...`);
for (const [id, a, b] of kondekturClips) extractClip(id, a, b, 'kondektur');

// Southern branch recordings from the same source, keyed by station name
// because the two branches share some station codes.
const extensions = [
  ['kon-emisi', 4148.11, 4169.58],
  ['kon-transit-citayam', 3590.49, 3603.83],
  ['ext-citayam', 3592.17, 3592.72],
  ['ext-pondok-rajeg', 3597.46, 3598.14],
  ['ext-cibinong', 3598.125, 3598.62],
  ['ext-nambo', 3599.181, 3599.615],
  ['ext-bojong-gede', 3776.95, 3778.21],
  ['ext-cilebut', 3957.16, 3957.99],
  ['ext-bogor', 4245.53, 4246.34],
];
for (const [id, a, b] of extensions) {
  const dur = (b-a).toFixed(3);
  const af = 'highpass=f=220,lowpass=f=6800,loudnorm=I=-18:TP=-2:LRA=7,' +
    'afade=t=in:d=0.019,afade=t=out:st=' + (dur-.035).toFixed(3) + ':d=0.035';
  const tmp = path.join(tmpDir, id+'.mp3');
  runFfmpeg(['-ss', String(a), '-t', dur, '-i', src, '-af', af, '-ar', '24000', '-ac', '1', '-b:a', '64k', tmp]);
  writeOut(tmp,path.join(outDir,id+'.mp3'));
}

fs.rmSync(tmpDir, { recursive: true, force: true });

const files = fs.readdirSync(outDir).filter(f => f.endsWith('.mp3'));
const totalKB = files.reduce((sum, f) => sum + fs.statSync(path.join(outDir, f)).size, 0) / 1024;
console.log(`Done! ${files.length} authentic KRL reference MP3s in SFX/announcer (${totalKB.toFixed(1)} KB total)`);
