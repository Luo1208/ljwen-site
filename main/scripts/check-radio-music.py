"""Check for the *record* in a browser capture, not just non-silent output.

Pass the night MP3, starting within half a second before the button press.
Requires ffmpeg, numpy, scipy. No production asset is written.
"""
from pathlib import Path
import subprocess
import sys

import numpy as np
from scipy.signal import correlate

sr = 24000


def mono(path):
    data = subprocess.check_output([
        'ffmpeg', '-loglevel', 'error', '-i', str(path),
        '-ar', str(sr), '-ac', '1', '-f', 'f32le', '-',
    ])
    return np.frombuffer(data, '<f4').astype(float)


def compare(song, audio, start, end):
    a, b = round(sr * start), round(sr * end)
    x = song[a:b]
    lag = correlate(audio[a:b + sr // 2], x, mode='valid').argmax()
    y = audio[a + lag:b + lag]
    alignment = (x @ y) / max(1e-12, np.sqrt((x @ x) * (y @ y)))
    level = 20 * np.log10(max(1e-12, (x @ y) / (x @ x) * np.sqrt(np.mean(x*x))))
    print(f'{start}–{end}s: offset {lag / sr:.4f}s, correlation {alignment:.3f}, music {level:.1f} dBFS')
    if alignment < .70 or level < -36:
        raise SystemExit('Music missing or masked in the night capture')
    return lag


song = mono(Path(__file__).resolve().parents[1] / 'public/audio/vinyl/hawkins-1984.mp3')
audio = mono(sys.argv[1])
if len(audio) < sr * 18:
    raise SystemExit('Need a night capture through the last relay contact')
first = compare(song, audio, 3.27, 4.66)
last = compare(song, audio, 11.72, 17)
if abs(first - last) > sr * .02:
    raise SystemExit('Music drifted by over 20ms between shelf and wall')

if '--answer' in sys.argv:
    # Match the slowed opening relay in the final browser mix. The MP3 decoder
    # can trim initial padding, so search a small window around the music clock.
    source = mono(Path(__file__).resolve().parents[1] / 'public/audio/foley/walkie-night.mp3')
    t = np.arange(round(.064 * sr))
    click = np.interp(t * .82, t, source[:len(t)])
    cue = first + round(22.04 * sr)
    start = cue - round(.06 * sr)
    window = audio[start:cue + round(.12 * sr)]
    if len(window) < len(click):
        raise SystemExit('Missing return to the receiver')
    match = start + correlate(window, click, mode='valid').argmax()
    segment = audio[match:match + len(click)]
    signal = click * ((segment @ click) / (click @ click))
    alignment = (segment @ click) / np.sqrt((segment @ segment) * (click @ click))
    rain = audio[start - round(.25 * sr):start]
    margin = 10 * np.log10(max(1e-12, np.mean(signal**2)) / max(1e-12, np.mean(rain**2)))
    print(f'Return contact: {match/sr:.4f}s, correlation {alignment:.3f}, {margin:.1f} dB over preceding bed')
    if not (alignment > .55 and margin >= 8):
        raise SystemExit('Return relay missing or too quiet against the room')
