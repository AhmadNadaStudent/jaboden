"""Render Jaboden's offline PA library. Run from the repo root with Python 3.12.
Dependencies: edge-tts, numpy, scipy, soundfile>=0.13, and the repo's npm ci.
Only public station names and the lines below are sent to the voice service.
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
VOICES = {"auto": ("Gadis", "+9%", "+0Hz"),
          "pria": ("Ardi", "+18%", "-3Hz"),
          "wanita": ("Gadis", "+20%", "-12Hz")}
READ_AS = {"Tebet": "Tebeth", "Duren Kalibata": "Durén Kalibata",
           "Metland Telagamurni": "Metland Telaga Murni",
           "Jakarta International Stadium": "Jakarta Internasional Stedium",
           "Batuceper": "Batu Ceper", "Rangkasbitung": "Rangkas Bitung"}
TRANSIT = {"Manggarai", "Jatinegara", "Tanah Abang", "Duri", "Kampung Bandan", "Citayam"}
AUTO = {
    "gap": "Hati-hati melangkah, perhatikan celah peron.",
    "gap-en": "Plis mind the platform gap.",
    "next-en": "Next station.",
    "final": "Stasiun akhir. Pastikan tidak ada barang bawaan Anda yang tertinggal.",
    "final-en": "This is the last station. Plis check your belongings.",
    "open": "Pintu dibuka.",
    "close": "Hati-hati, pintu akan ditutup.",
    "nambo": "Transit bagi penumpang tujuan Pondok Rajeg, Cibinong, dan Nambo.",
    "bogor": "Transit bagi penumpang tujuan Bojong Gede, Cilebut, dan Bogor.",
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
    "nambo": AUTO["nambo"], "bogor": AUTO["bogor"],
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
    for role, lines in (("auto", AUTO), ("pria", MIC), ("wanita", MIC)):
        for key, line in lines.items():
            yield role, key, line
    for name in NAMES:
        key = name.lower().replace(" ", "-")
        spoken = READ_AS.get(name, name)
        label = "stasiun transit " if name in TRANSIT else ""
        yield "auto", f"next-{key}", f"Stasiun berikutnya, {label}{spoken}."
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
        pad = int(RATE * (.145 if role == "auto" else .09))
        x = np.r_[x[:left+pad], x[right-pad:]]
    if role == "auto":
        x = band(x, 260, 3850)
        # Match the distance, slightly bright PA speaker and short cabin tail
        # of the human lead-in. Keep station names intelligible in mono.
        t = np.arange(5200)/RATE
        impulse = np.random.default_rng(205).normal(size=len(t))*.020*np.exp(-20*t)
        impulse[0], impulse[310], impulse[890] = 1, -.18, .14
        x = signal.fftconvolve(x, impulse)[:len(x)]
        x = .61*np.tanh(level(x + .35*band(x, 1300, 3250), .17))
    else:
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
        x = signal.resample_poly(x, 98 if role == "auto" else 97, 100)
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
    if role == "auto":
        if key.startswith("next-") and key != "next-en":
            stop = key[5:]
            name = next(s for s in NAMES if s.lower().replace(" ", "-") == stop)
            raw = read(raw_path("auto", READ_AS.get(name, name)+"."))
            transit = [field("next-B09", 4.17, 5.32)] if name in TRANSIT else []
            return np.concatenate([field("next-B10", 2.56, 4.045), *transit, render(role, "stop-"+stop, raw)])
        takes = {
            "gap": ("arr-B02", 3.74, 7.19),
            "gap-en": ("arr-B08", 9.86, 12.9),
            "next-en": ("next-B10", 6.97, 8.145),
            "final-en": ("tpl-terminus-post-en", 0, 5.2),
        }
        if key in takes:
            return field(*takes[key])
        return None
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
        if role == 'auto':
            # Extend a quiet stretch of interior air under the station name.
            # This keeps the room from switching to digital silence mid-call.
            ambience = band(take("arr-B08", 1.79, 2.44), 210, 2800)
            bed = np.resize(np.r_[ambience, ambience[::-1]], len(x))
            x = fade(x + level(bed, .0075))
        sf.write(OUT/f"{role}-{key}.mp3", x, RATE, compression_level=.48)

def audit(items):
    levels, peaks, times = [], [], []
    for role, key, _ in items:
        path = OUT/f"{role}-{key}.mp3"
        x = read(path)
        peak = abs(x).max()
        db = 20*np.log10(peak / abs(level(x, 1)).max())
        assert .23 < len(x)/RATE < 14 and .1 < peak < .98 and -23 < db < -15, (path, peak, db, len(x)/RATE)
        levels.append(db)
        peaks.append(peak)
        times.append(len(x)/RATE)
    print(f"{len(items)} clips, {len(stations())} stations, peak {max(peaks):.3f}, "
          f"active RMS {min(levels):.1f} to {max(levels):.1f} dBFS, {sum(times):.1f} seconds")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch", action="store_true", help="Populate work/pa-raw via Edge TTS")
    parser.add_argument("--sample", action="store_true", help="Render only the cached lines")
    parser.add_argument("--check", action="store_true", help="Verify the committed clips offline")
    args = parser.parse_args()
    entries = list(scripts())
    if args.fetch:
        CACHE.mkdir(parents=True, exist_ok=True)
        asyncio.run(fetch(entries))
    if not args.check:
        library(entries, args.sample)
    if not args.sample:
        audit(entries)
