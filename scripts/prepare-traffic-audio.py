"""Build traffic sounds from SFX/Point*.wav and the local WAVs in work/railrefs."""
import argparse
import subprocess
from pathlib import Path

import numpy as np
import scipy.signal as signal
import soundfile as sf
from scipy.ndimage import maximum_filter1d

ROOT = Path(__file__).resolve().parents[1]
RATE = 48000


def read(folder, name, low, high):
    audio, rate = sf.read(folder / (name + '.wav'), always_2d=True)
    mono = signal.resample_poly(audio.mean(1), RATE, rate)
    band = signal.butter(3, [low, high], fs=RATE, btype='band', output='sos')
    return signal.sosfiltfilt(band, mono)


def level(audio, peak, rms):
    return audio * min(peak / abs(audio).max(), rms / audio.std())


def impact(body, cue, track, seconds, ms, accent):
    # Keep the attack and low resonance of the original underfloor recording.
    # End crowded cuts before the next axle. All slots retain the same length.
    count = round(ms * RATE / 1000)
    begin = round(cue[0] * RATE)
    end = min(count, round(cue[-1] * RATE)) if len(cue) > 1 else count
    base = np.zeros(count)
    base[:end] = body[begin:begin+end]
    fade = round(.023 * RATE)
    base[:144] *= np.linspace(0, 1, 144)
    base[end-fade:end] *= np.linspace(1, 0, fade)

    # A short accent from the reference adds metal without carrying over
    # the hiss between impacts. Its transient lands 10 ms into the slot.
    center = int(seconds * RATE)
    center += np.argmax(abs(track[center-480:center+720])) - 480
    top = track[center-480:center-480+count].copy()
    u = np.minimum(1, np.arange(count) / (.078 * RATE))
    top *= np.minimum(1, u * 32) * np.cos(u * np.pi / 2)**1.6
    sound = base / base.std() + level(top, 6, 1) * accent
    return level(sound, .81, .135)


def loop(track, start, duration):
    overlap = int(.32 * RATE)
    begin = int(start * RATE)
    sound = track[begin:begin + int(duration * RATE) + overlap].copy()
    fade = np.linspace(0, 1, overlap)
    sound[-overlap:] = sound[-overlap:] * (1 - fade) + sound[:overlap] * fade
    return sound[overlap:]


def slow_roll(folder, out):
    # Two quiet sections of a real departure, either side of a passenger's
    # voice. Keep the stereo movement of the cabin and cut stationary rumble.
    audio = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-ss', '1762', '-i', str(folder.parent / 'cli225-xjVOKdMn7xY.webm'),
        '-t', '9', '-ac', '2', '-ar', str(RATE), '-f', 'f32le', '-'])
    stereo = np.frombuffer(audio, dtype='<f4').reshape(-1, 2)
    filt = signal.butter(3, [65, 4100], fs=RATE, btype='band', output='sos')
    stereo = signal.sosfiltfilt(filt, stereo, axis=0)
    a = stereo[round(.7*RATE):round(3.04*RATE)]
    b = stereo[round(4.72*RATE):round(7.95*RATE)]
    n = round(.32*RATE)
    u = np.linspace(0, np.pi/2, n)[:, None]
    def join(left, right):
        return left[-n:] * np.cos(u) + right[:n] * np.sin(u)
    bed = np.concatenate([a[n:-n], join(a,b), b[n:-n], join(b,a)])
    # Periodic resampling keeps the seam continuous across the loop.
    bed = signal.resample_poly(bed, 1, 2, axis=0, padtype='wrap')
    # Browser decoders can pad the resampled tail with zero. Put the seam
    # where both channels and their slopes are close to zero.
    slope = bed - np.roll(bed, 1, axis=0)
    seam = np.argmin(abs(bed).max(axis=1) + abs(slope).max(axis=1))
    bed = np.roll(bed, -seam, axis=0)
    sf.write(out / 'crawl.wav', level(bed, .78, .12), RATE//2)

    # Six individual wheel contacts from the departure at 10:32, before
    # the PA starts. Exclude conversations and the loud door impact.
    wheel = read(folder, 'w0Pedq1m_Q0', 52, 1600)
    hits = []
    for start in [11.386, 11.683, 12.05, 12.244, 12.416, 12.588]:
        i = round(start*RATE)
        hit = wheel[i:i+round(.145*RATE)].copy()
        hit[:576] *= np.linspace(0, 1, 576)
        hit[-2016:] *= np.linspace(1, 0, 2016)
        hits.append(level(hit, .77, .15))
    sf.write(out / 'wheel-knock.wav', np.concatenate(hits), RATE)


def wheels(folder, out):
    """Build the slow wheels and the optional steel overtone."""
    out.mkdir(parents=True, exist_ok=True)
    stock = ROOT / 'SFX'
    slow_roll(folder, out)

    # A short strike excites several damped, inharmonic steel modes. Keep
    # this tail separate so it never changes the original impact banks.
    steel = read(stock, 'Point1', 850, 6100)
    start = round(.449 * RATE)
    t = np.arange(round(.38 * RATE)) / RATE
    tap = steel[start:start+len(t)] * np.exp(-t/.019)
    ring = tap / np.max(abs(tap))
    for hz, decay, gain in [(1093,.055,.17), (1637,.091,.39), (1652,.063,.18),
                            (2495,.076,.31), (3408,.039,.25), (4689,.026,.16)]:
        ring += gain * np.sin(2*np.pi*hz*t) * np.exp(-t/decay)
    ring *= np.minimum(1, t/.002) * np.minimum(1, (t[-1]-t)/.045)
    sf.write(out / 'point-ring.wav', level(ring, .84, .12), RATE)


def build(folder, out):
    out.mkdir(parents=True, exist_ok=True)
    a = read(folder, '6Sep35erpaw', 725, 4600)
    b = read(folder, 'uUicbe1We40', 620, 5100)
    # Keep each pair adjacent. The runtime picks one pair per bogie.
    for name, original, ms, cues, first, second in [
        ('slow', 'Point2', 170, [(.166,), (.347,), (.545,), (.727,), (1.475,), (1.65,)],
         [.54, .945, 1.83, 2.255], [5.405, 5.575]),
        ('medium', 'Point', 148, [(1.037,), (1.44,), (1.191,), (1.598,.092), (1.93,), (2.08,)],
         [4.435, 4.675, 5.46, 5.875], [10.385, 10.535]),
        ('fast', 'Point1', 125, [(.445,), (1.046,), (.826,), (2.113,), (.338,.096), (.737,.084)],
         [6.91, 7.34], [6.08, 6.205, 13.795, 14.005]),
    ]:
        body = read(ROOT / 'SFX', original, 42, 5100)
        accents = [(b, t) for t in first] + [(a, t) for t in second]
        sounds = [impact(body, cue, track, t, ms, strength) for cue, (track, t), strength
                  in zip(cues, accents, [.14, .16, .18, .16, .25, .23], strict=True)]
        sf.write(out / f'clack-{name}.wav', np.concatenate(sounds), RATE)
    coach = loop(read(folder, 'ffby-Jl_byk', 45, 6200), 3.2, 6)
    sf.write(out / 'power-coach.wav', level(coach, .83, .16), RATE)

    # Keep the rising resonance between the metallic snaps. A short lookahead
    # reduces the snaps before the crossfade, without adding synthetic tones.
    rail = read(folder, 'Dc2ubFnxnp4', 390, 6400)
    peaks = maximum_filter1d(abs(rail), size=int(.045 * RATE))
    envelope = signal.sosfiltfilt(signal.butter(2, 14, fs=RATE, output='sos'), peaks)
    rail /= np.maximum(1, envelope / .035) ** .78
    singing = loop(rail, 8.14, 7.46)
    sf.write(out / 'singing-rails.wav', level(singing, .78, .13), RATE)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=ROOT / 'work/railrefs')
    parser.add_argument('--out', type=Path, default=ROOT / 'SFX')
    parser.add_argument('--wheels-only', action='store_true', help='Build slow rolling and the optional turnout ring only')
    args = parser.parse_args()
    wheels(args.source, args.out)
    if not args.wheels_only:
        build(args.source, args.out)
