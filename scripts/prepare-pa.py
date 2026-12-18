"""Render Jaboden's offline PA library. Run from the repo root with Python 3.12.
Use --elevenlabs to cut only the automatic PA from work/elevenlabs and --check
to audit all committed clips without the sources. The default renders crew only.
Dependencies: numpy, scipy, soundfile>=0.13 and npm ci. Only --fetch requires
edge-tts and sends the conductor script and public station names to that service.
"""
import argparse
import asyncio
import hashlib
import json
import os
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal

RATE = 24000
CACHE = Path("work/pa-raw")
OUT = Path("SFX/announcer/jaboden")
VOICES = {"pria": ("Ardi", "+18%", "-3Hz"),
          "wanita": ("Gadis", "+20%", "-12Hz")}
READ_AS = {"Tebet": "Tebeth", "Duren Kalibata": "Durén Kalibata",
           "Metland Telagamurni": "Metland Telaga Murni",
           "Jakarta International Stadium": "Jakarta Internasional Stedium",
           "Batuceper": "Batu Ceper", "Rangkasbitung": "Rangkas Bitung"}
# This is the order on the two masters, independent of future route changes.
RECORDED = """
jakarta-kota jayakarta mangga-besar sawah-besar juanda gondangdia cikini manggarai tebet cawang
duren-kalibata pasar-minggu-baru pasar-minggu tanjung-barat lenteng-agung universitas-pancasila
universitas-indonesia pondok-cina depok-baru depok citayam bojong-gede cilebut bogor
pondok-rajeg cibinong nambo cikarang metland-telagamurni cibitung tambun bekasi-timur bekasi
kranji cakung klender-baru buaran klender jatinegara matraman sudirman bni-city tanah-abang
duri angke kampung-bandan rajawali kemayoran pasar-senen gang-sentiong kramat pondok-jati ancol
jakarta-international-stadium tanjung-priuk palmerah kebayoran pondok-ranji jurang-mangu
sudimara rawa-buntu serpong cisauk cicayur jatake parung-panjang cilejit daru tenjo tigaraksa
cikoya maja citeras rangkasbitung grogol pesing taman-kota bojong-indah rawa-buaya kalideres
poris batuceper tanah-tinggi tangerang
""".split()
# Sentence boundaries in the quiet gaps of BLOK 1 v1, including the pauses
# within the bilingual terminal announcements.
TEMPLATES = {
    "gap": (0, 3.05), "gap-en": (3.05, 6.28), "next-en": (6.28, 7.55),
    "final": (7.55, 17.30), "final-en": (17.30, 24.07),
    "open": (24.07, 25.37), "close": (25.37, 27.89),
    "nambo": (27.89, 32.32), "bogor": (32.32, 36.68),
    "disembark": (36.68, 43.34), "underpass": (43.34, 48.17),
    "crossing": (48.17, 54.97), "belongings": (54.97, 61.39),
    "clean": (61.39, 68.95), "priority": (68.95, 75.46),
}
MIC = {
    "open": "Pintu dibuka, pintu dibuka.",
    "close": "Pintu ditutup, pintu ditutup.",
    "open-2": "Hati-hati, pintu dibuka. Pintu dibuka.",
    "close-2": "Hati-hati, pintu ditutup. Pintu ditutup.",
    "next": "Para pengguna, stasiun berikutnya,",
    "arrival": "Sesaat lagi kita akan tiba di stasiun,",
    "gap": "Hati-hati melangkah, perhatikan celah peron.",
    "final": "Stasiun akhir. Periksa kembali barang bawaan Anda. Terima kasih.",
    "belongings": "Para pengguna, mohon selalu menjaga barang bawaan Anda. Pastikan tidak ada yang tertinggal saat turun dari kereta. Terima kasih.",
    "clean": "Mohon perhatian. Mari kita jaga kebersihan bersama, dengan tidak makan dan minum di dalam kereta. Terima kasih.",
    "priority": "Para pengguna, mohon berikan tempat duduk prioritas kepada yang berhak. Terima kasih atas perhatian Anda.",
    "nambo": "Transit bagi penumpang tujuan Pondok Rajeg, Cibinong, dan Nambo.",
    "bogor": "Transit bagi penumpang tujuan Bojong Gede, Cilebut, dan Bogor.",
}

def stations():
    # Use the actual route data, including both branches with reused B23/B24 codes.
    script = """
      globalThis.location = new URL('http://localhost/');
      const bundle = require('esbuild').buildSync({entryPoints:['src/line.ts'],
        platform:'node', format:'cjs', bundle:true, write:false});
      const lib = {};
      new Function('module', bundle.outputFiles[0].text)(lib);
      console.log(JSON.stringify([...new Set([false,true,'cikarang','priuk','rangkas','tangerang']
        .flatMap(line=>lib.exports.itinerary(line).map(s=>s.name)))]));
    """
    return json.loads(subprocess.check_output(["node", "-e", script]))

NAMES = stations()

def scripts():
    for role in VOICES:
        for key, line in MIC.items():
            yield role, key, line
    for name in NAMES:
        key = name.lower().replace(" ", "-")
        spoken = READ_AS.get(name, name)
        for role in VOICES:
            yield role, f"stop-{key}", spoken + "."

def raw_path(role, line):
    token = hashlib.sha256(str((VOICES[role], line)).encode()).hexdigest()[:18]
    return CACHE / (token + ".mp3")

async def fetch(items):
    import edge_tts
    limit = asyncio.Semaphore(3)
    async def synth(role, key, line):
        path = raw_path(role, line)
        if path.exists():
            return
        name, rate, pitch = VOICES[role]
        async with limit:
            for attempt in range(5):
                try:
                    tmp = path.with_suffix(f".{os.getpid()}.tmp")
                    voice = edge_tts.Communicate(line, f"id-ID-{name}Neural", rate=rate, pitch=pitch)
                    await asyncio.wait_for(voice.save(str(tmp)), 40)
                    if sf.info(tmp).duration < .32:
                        raise ValueError("empty line")
                    tmp.replace(path)
                    return
                except Exception as error:
                    print(key, type(error).__name__, flush=True)
                    if attempt == 4:
                        raise
                    await asyncio.sleep(2 ** attempt)
    for n in range(0, len(items), 24):
        await asyncio.gather(*(synth(*item) for item in items[n:n+24]))
        print("Ready", min(n+24, len(items)), "/", len(items), flush=True)


def read(path):
    data, rate = sf.read(path)
    if data.ndim == 2:
        data = data.mean(axis=1)
    if rate != RATE:
        data = signal.resample_poly(data, RATE, rate)
    return data

def band(x, low, high):
    return signal.sosfilt(signal.butter(3, [low, high], "bandpass", fs=RATE, output="sos"), x)

def level(x, target):
    # Measure active 20 ms frames. Long pauses must not boost short names.
    blocks = x[:len(x)//480*480].reshape(-1, 480)
    power = np.mean(blocks**2, axis=1)
    active = np.sqrt(np.mean(power[power > power.max() * .008]))
    return x * target / active

def fade(x, seconds=.012):
    n = min(len(x)//2, int(seconds*RATE))
    x[:n] *= np.linspace(0, 1, n)
    x[-n:] *= np.linspace(1, 0, n)
    return x

def render(role, key, x):
    voiced = np.flatnonzero(np.abs(x) > .001)
    # Keep quiet initial consonants and breaths, and the decay after the final word.
    x = x[max(0,voiced[0]-1800):voiced[-1]+3600]
    # Shorten only silent gaps. No cuts into consonants or vowels.
    for i in np.flatnonzero(np.diff(voiced) > RATE*.39)[::-1]:
        left = voiced[i] - max(0, voiced[0]-1800)
        right = left + voiced[i+1] - voiced[i]
        pad = int(RATE * .09)
        x = np.r_[x[:left+pad], x[right-pad:]]
    # A handset is brighter and narrower than the recorded station voice.
    # The mic opens once per sentence, not on every component of a name.
    x = band(x, 290, 3750)
    x = band(.36*np.tanh(level(x + .5*band(x, 900, 2400), .4)), 210, 4100)
    if not key.startswith("stop-") and key not in ("gap", "final", "nambo", "bogor"):
        click = read("SFX/announcer/kon-door-close-3.mp3")[:4800]
        x = np.r_[fade(level(band(click, 180, 3450), .036)), x]
    rng = np.random.default_rng(int(hashlib.sha1((role+key).encode()).hexdigest()[:8], 16))
    noise = rng.standard_normal(len(x)) * .004
    # Irregular, brief contact noise, stronger at the edges of a transmission.
    for p in [560, len(x)-1350, *rng.integers(0, len(x)-1200, size=len(x)//12000)]:
        duration = rng.integers(120, 970)
        noise[p:p+duration] += rng.standard_normal(duration)*np.hanning(duration)*.023
    x += band(noise, 540, 5300)
    if key.startswith("stop-"):
        x = signal.resample_poly(x, 97, 100)
    return fade(x)

# The short field takes below retain the real cadence of the door calls.
# Timestamps in seconds, measured before any rate conversion.
def take(name, start, end):
    if name.startswith("loop-"):
        tool = os.environ.get("FFMPEG", "ffmpeg")
        raw = subprocess.check_output([tool, "-v", "error", "-ss", str(start),
                                      "-t", str(end-start), "-i", f"work/{name}.webm",
                                      "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"])
        x = np.frombuffer(raw, dtype="<f4").astype(float)
    else:
        data = read(f"SFX/announcer/{name}.mp3")
        x = data[round(start*RATE):round(end*RATE)]
    return fade(x, .034)

def field(name, start, end, mic=False):
    x = band(take(name, start, end), 260 if mic else 195, 3800 if mic else 6200)
    # Attenuate the room bed only in quiet passages, keeping breaths intact.
    env = np.sqrt(np.maximum(0, signal.fftconvolve(x*x, np.ones(1440)/1440, 'same')))
    x *= .27+.73*np.minimum(1, env/(np.percentile(env, 85)*.38))
    return fade(.64*np.tanh(level(x, .196)), .017)

def recording(role, key):
    if key == "belongings":
        # A complete safety reminder from the same field library as the doors.
        return (field("kon-safety", 1.61, 9.76, True) if role == "pria"
                else field("kon-safety-loop", .10, 8.48, True))
    if key not in ("open", "open-2", "close", "close-2"):
        return None
    second = key.endswith("-2")
    if role == "pria":
        if key.startswith("open"):
            speech = field("kon-door-open-generic", .58 if second else .76, 2.426, True)
        elif second:
            speech = field("kon-door-close-3", .685, 2.756, True)
        else:
            speech = np.r_[field("kon-door-close-3", .68, 1.424, True), np.zeros(3500),
                           field("kon-door-close-3", 3.93, 5.02, True)]
    else:
        source = "loop-WzA7Op0HU7c"
        if key.startswith("open"):
            speech = np.r_[field(source, 365.58 if second else 365.74, 366.80, True),
                           np.zeros(2060), field(source, 1986.51, 1987.855, True)]
        else:
            # Two Indonesian calls. The secondary take omits the English clause.
            speech = (np.r_[field(source, 2077.52, 2078.89, True), np.zeros(3310),
                            field(source, 2080.25, 2082.5, True)] if second
                      else field(source, 2077.52, 2082.5, True))
    click = level(band(take("kon-door-close-3", 0, .204), 210, 3450), .035)
    tail = level(band(take("kon-door-open-generic", 4.49, 4.76), 210, 3400), .025)
    call = np.r_[click, speech, tail]
    # Preserve the low PA noise floor between words and add short contact crackles.
    rng = np.random.default_rng(len(call))
    noise = rng.normal(0, .003, len(call))
    for i in [1050, len(call)-1900, *rng.integers(0, len(call)-960, size=3)]:
        noise[i:i+740] += rng.normal(0, .024, 740)*np.hanning(740)
    return fade(call + band(noise, 560, 4650))

def library(items, sample):
    OUT.mkdir(parents=True, exist_ok=True)
    for role, key, line in items:
        path = raw_path(role, line)
        if sample and not path.exists():
            continue
        x = recording(role, key)
        if x is None:
            x = render(role, key, read(path))
        sf.write(OUT/f"{role}-{key}.mp3", x, RATE, compression_level=.48)

def automatic_keys():
    yield from TEMPLATES
    for name in NAMES:
        for prefix in ("next-", "stop-"):
            yield prefix + name.lower().replace(" ", "-")

def station_cuts(x, groups):
    # 10 ms frames. BLOK 2 has one deliberate pause between the preamble
    # and the name. BLOK 3 has just the name. Never split on a consonant.
    frames = x[:len(x)//240*240].reshape(-1, 240)
    active = np.flatnonzero(np.mean(frames**2, axis=1) > 10**(-44/10))
    spans = np.split(active, np.flatnonzero(np.diff(active) > 17)+1)
    if len(spans) != groups*len(RECORDED):
        raise ValueError(f"Unexpected number of phrases ({len(spans)}), check master or pauses")
    for i in range(0, len(spans), groups):
        start = max(0, spans[i][0]-8)
        end = spans[i+groups-1][-1]+13
        yield x[start*240:end*240]

def elevenlabs():
    folder = Path("work/elevenlabs")
    if set(RECORDED) != {n.lower().replace(" ", "-") for n in NAMES}:
        raise ValueError("Station list changed, verify the recorded names")
    main = read(folder/"BLOK 1 v1.mp3")
    if abs(len(main)/RATE - 75.47) > .05:
        raise ValueError("Check the BLOK 1 sentence boundaries")
    takes = {key: main[round(a*RATE):round(b*RATE)] for key, (a,b) in TEMPLATES.items()}
    for block, prefix, groups in ((2, "next-", 2), (3, "stop-", 1)):
        cuts = station_cuts(read(folder/f"BLOK {block} v2.mp3"), groups)
        for name, clip in zip(RECORDED, cuts, strict=True):
            takes[prefix+name] = clip
    # Keep room reflections and speaker EQ in Web Audio so they follow the
    # listener. Here control rumble, loudness and peaks before MP3 encoding.
    OUT.mkdir(parents=True, exist_ok=True)
    for key, x in takes.items():
        x = band(x, 95, 9500)
        x = fade(.66*np.tanh(level(x, .215)), .016)
        sf.write(OUT/f"auto-{key}.mp3", x, RATE, compression_level=.48)

def audit(items):
    levels, peaks, times = [], [], []
    paths = [OUT/f"{role}-{key}.mp3" for role, key, _ in items]
    paths.extend(OUT/f"auto-{key}.mp3" for key in automatic_keys())
    for path in paths:
        x = read(path)
        peak = abs(x).max()
        db = 20*np.log10(peak / abs(level(x, 1)).max())
        assert .23 < len(x)/RATE < 14 and .1 < peak < .98 and -23 < db < -15, (path, peak, db, len(x)/RATE)
        levels.append(db)
        peaks.append(peak)
        times.append(len(x)/RATE)
    print(f"{len(paths)} clips, {len(NAMES)} stations, peak {max(peaks):.3f}, "
          f"active RMS {min(levels):.1f} to {max(levels):.1f} dBFS, {sum(times):.1f} seconds")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--elevenlabs", action="store_true", help="Rebuild automatic PA from the three local MP3 masters")
    parser.add_argument("--fetch", action="store_true", help="Populate work/pa-raw via Edge TTS")
    parser.add_argument("--sample", action="store_true", help="Render only the cached lines")
    parser.add_argument("--check", action="store_true", help="Verify the committed clips offline")
    args = parser.parse_args()
    entries = list(scripts())
    if args.elevenlabs and (args.fetch or args.sample or args.check):
        parser.error("Use --elevenlabs on its own")
    if args.fetch:
        CACHE.mkdir(parents=True, exist_ok=True)
        asyncio.run(fetch(entries))
    if args.elevenlabs:
        elevenlabs()
    elif not args.check:
        library(entries, args.sample)
    if not args.sample:
        audit(entries)
