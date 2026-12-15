"""Prepare the three supplied recordings in work/jpl-<video id>.webm.
Run from the project root with uv run --with numpy --with imageio-ffmpeg scripts/prepare-crossings.py.
"""
from pathlib import Path
import subprocess
import wave

import imageio_ffmpeg
import numpy as np

rate = 44100
takes = [
    ('SMv18yp55aM', '1-tetot', 3.1, 4.47, 4.55),
    ('PCqxD8q6GjU', '2-bell', .24, 3.21, 3.35),
    ('NEyaHBt58zw', '3-pulse', .69, 4.37, 4.55),
]
for video, name, start, low, high in takes:
    raw = subprocess.check_output([
        imageio_ffmpeg.get_ffmpeg_exe(), '-loglevel', 'error', '-i',
        str(Path('work', f'jpl-{video}.webm')), '-ac', '1', '-ar', str(rate),
        '-af', 'highpass=f=105', '-f', 'f32le', '-',
    ])
    x = np.frombuffer(raw, '<f4')[round(start * rate):]
    # Align the recurring alarm waveform before blending its last 95 ms.
    n = round(.095 * rate)
    lo, hi = round(low * rate), round(high * rate)
    assert len(x) > hi + n
    corr = np.correlate(x[lo:hi+n], x[:n], mode='valid')
    energy = np.cumsum(np.r_[0., x[lo:hi+n].astype(float)**2])
    end = lo + int(np.argmax(corr / np.sqrt(energy[n:] - energy[:-n] + 1e-12)))
    loop = x[:end].copy()
    weight = .5 + .5 * np.cos(np.linspace(0, np.pi, n))
    loop[:n] += (x[end:end+n] - x[:n]) * weight
    loop *= min(.14 / np.sqrt(np.mean(loop**2)), .84 / np.max(np.abs(loop)))
    print(video, round(len(loop)/rate, 4), 's, RMS', round(float(np.sqrt(np.mean(loop**2))), 3))
    assert abs(loop[0] - loop[-1]) < .09
    with wave.open(str(Path('SFX', f'crossing-{name}.wav')), 'wb') as out:
        out.setparams((1, 2, rate, len(loop), 'NONE', ''))
        out.writeframes(np.rint(loop * 32767).astype('<i2').tobytes())
