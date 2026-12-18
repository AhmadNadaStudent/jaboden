"""Process local WAVs named after the video IDs listed in public/CREDITS.txt."""
import argparse
import subprocess
from pathlib import Path

import numpy as np
import scipy.signal as signal
import soundfile as sf

ROOT = Path(__file__).resolve().parents[1]
SR = 48000
ADS = {
    'lps': 'CS_UmtrABgE', 'grabbike': '_i_mQ11vGfs', 'qris': 'NeYt30dDsCg',
    'gofood': 'arJBWEKsYy4', 'shopee-11': 'K4X3eLp9_gY', 'film': '4WFIeHc6MaU',
    'bca': 'z_j7tnoJBTs', 'shopee-12': '5YbqHcCh5Ug',
}


def sample(seconds):
    return round(seconds * SR)


def read(folder, name, start=0, end=None):
    data, rate = sf.read(folder / (name + '.wav'), always_2d=True)
    mono = signal.resample_poly(data.mean(1), SR, rate)
    return mono[sample(start):sample(end) if end else None].copy()


def band(x, low, high):
    return signal.sosfiltfilt(signal.butter(3, [low, high], fs=SR, btype='band', output='sos'), x)


def normal(x, rms):
    return x * min(.86 / np.max(abs(x)), rms / x.std())


def splice(left, right, seconds):
    n = sample(seconds)
    mix = np.sin(np.linspace(0, np.pi/2, n))**2
    return np.r_[left[:-n], left[-n:]*(1-mix) + right[:n]*mix, right[n:]]


def edges(x, head, tail):
    x[:sample(head)] *= np.linspace(0, 1, sample(head))**2
    x[-sample(tail):] *= np.linspace(1, 0, sample(tail))**2
    return x


def cc206_take(folder):
    # The two bells enter separately around 5:55. Keep the original valve opening and decay.
    path = folder.parent / 'z_aKBsZUUS8.wav'
    rate = sf.info(path).samplerate
    audio, _ = sf.read(path, start=round(355.132*rate), stop=round(358.864*rate), always_2d=True)
    horn = signal.resample_poly(audio.mean(1), SR, rate)
    horn = signal.sosfiltfilt(signal.butter(4, [225, 9600], fs=SR, btype='band', output='sos'), horn)
    # Measured on this take. Balance the two fundamentals against the much
    # louder 820 Hz partial, retaining the air and harmonics above it.
    for hz, q, db in [(282, 6, 4), (408, 6, 4.5), (820, 7, -3.8), (4000, 6, -5), (2450, 1, 1.7)]:
        b, a = signal.iirpeak(hz, q, fs=SR)
        horn += (10**(db/20)-1) * signal.filtfilt(b, a, horn)
    return horn


def departure_signals(folder, out):
    # Semboyan 40 is visual. For 41 isolate the conductor from platform rumble.
    path = folder.parent / 'semboyan/OWUgLag-ZGA.wav'
    rate = sf.info(path).samplerate
    audio, _ = sf.read(path, start=round(511.72*rate), stop=round(515.65*rate), always_2d=True)
    whistle = band(signal.resample_poly(audio.mean(1), SR, rate), 1700, 6900)
    out.mkdir(parents=True, exist_ok=True)
    sf.write(out / 'semboyan-41.wav', normal(edges(whistle, .02, .22), .075), SR, subtype='PCM_24')
    sf.write(out / 'semboyan-35.wav', normal(edges(cc206_take(folder), .025, .34), .16), SR, subtype='PCM_24')


def cc206(folder, out):
    horn = cc206_take(folder)
    # Phase-matched by normalized correlation over the 78 ms overlap.
    call = splice(horn[:sample(.425)], horn[sample(2.423333333):], .078)
    reflected = signal.sosfiltfilt(signal.butter(2, 3000, fs=SR, output='sos'), call)
    reply = np.pad(call, (0, sample(.35)))
    for delay, gain in [(.108, .16), (.182, .095), (.323, .048)]:
        start = sample(delay)
        reply[start:start+len(reflected)] += gain * reflected
    out.mkdir(parents=True, exist_ok=True)
    sf.write(out / 'horn-cc206.wav', normal(edges(reply, .025, .41), .14), SR, subtype='PCM_24')


def build(folder, out):
    (out / 'ads').mkdir(parents=True, exist_ok=True)
    short = edges(read(ROOT / 'SFX', 'Klaxon0', .06, .49), .008, .19)
    reply = np.zeros(sample(1.05))
    for seconds, gain in [(0, 1), (.11, .27), (.23, .16), (.38, .085), (.58, .04)]:
        start = sample(seconds)
        reply[start:start+len(short)] += gain * short
    sf.write(out / 'horn-krl-reply.wav', normal(reply, .14), SR)
    # Start after the platform announcement, finish before the bystander.
    # The splice runs across the wrap, leaving no silent gap under sustained braking.
    for name, origin, start, end, low in [
        ('brake-shoe', '8RJu0dPLSdg', 3.74, 8.62, 840),
        ('brake-stop', '6BCW5BzduKQ', 7.15, 15.12, 1190),
    ]:
        x = band(read(folder, origin, start, end), low, 7700)
        cut = len(x)//2
        x = splice(x[cut:], x[:cut], .42)
        sf.write(out / (name + '.wav'), normal(x, .112), SR)

    for name, origin in ADS.items():
        x = read(folder, origin)
        if name == 'lps':
            # Remove 80 beats at 140 BPM on matching choruses, keeping the logo.
            x = splice(x[:sample(6.49)], x[sample(6.25 + 80*60/140):], .24)
        if name == 'qris':
            # Join the last full beat to the closing vocal after the crowd break.
            x = splice(x[:sample(7.75)], x[sample(15.8466875):], .07)
        # Remove sub-bass and control peaks before the in-game KRL speaker
        # EQ and reflections. No second copy of the room response in the files.
        x = edges(band(x, 135, 7900), .008, .034)
        x = normal(np.tanh(x * (.32 / x.std())), .125)
        dest = out / 'ads' / ('ad-' + name + '.mp3')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR),
                        '-ac', '1', '-i', '-', '-ar', '32000', '-b:a', '96k', str(dest)],
                       input=x.astype('<f4').tobytes(), check=True)
        print(name, round(len(x)/SR, 3), round(x.std(), 4))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=ROOT / 'work/railrefs/dec18')
    parser.add_argument('--out', type=Path, default=ROOT / 'SFX')
    only = parser.add_mutually_exclusive_group()
    only.add_argument('--cc206-only', action='store_true', help='Rebuild only the intercity horn reply')
    only.add_argument('--signals-only', action='store_true', help='Rebuild only the intercity departure signals')
    args = parser.parse_args()
    if not args.signals_only:
        cc206(args.source, args.out)
    if not args.cc206_only:
        departure_signals(args.source, args.out)
        if not args.signals_only:
            build(args.source, args.out)
