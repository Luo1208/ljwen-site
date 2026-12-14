"""Station Four, C. Pass directory of dry voice takes as argv[1].
edge-tts voice / rate / pitch / text (source MP3, before cutting):
comein: en-US-AvaMultilingualNeural +21% +9Hz Four! Come in! Are you still there?
panic:  en-US-AvaMultilingualNeural +19% +13Hz Wait! Wait! Don't answer it!
anybody: en-US-AvaMultilingualNeural +15% +16Hz Hello? Hello! Can you hear me?
breath-gap: en-US-AndrewMultilingualNeural -15% -5Hz I can hear you... breathing.
now-see: en-US-AndrewMultilingualNeural -14% -7Hz Now, I see you.
"""
from pathlib import Path
import json, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

root = Path(__file__).resolve().parents[1]
score = json.loads((root/'src/data/radioScore.json').read_text())
out = root/'public/audio/foley'
sr = 24000
rng = np.random.default_rng(413)
def time(d):
    return np.arange(round(sr*d))/sr

def band(x, lo, hi):
    return sosfilt(butter(3, [lo, hi], btype='bandpass', fs=sr, output='sos'), x)

def norm(x):
    return x / max(1e-6, abs(x).max())

def noise(t, lo, hi):
    return norm(band(rng.standard_normal(len(t)), lo, hi))

def take(name, a, b):
    raw = subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(Path(sys.argv[1])/(name+'.mp3')),
                                   '-f','f32le','-ar',str(sr),'-ac','1','-'])
    return norm(np.frombuffer(raw, dtype='<f4')[round(sr*a):round(sr*b)])

def place(start, x, peak, pan=0):
    i = round(sr*start)
    n = min(len(x), len(mix)-i)
    edge = np.minimum(1., np.minimum(np.arange(n), np.arange(n)[::-1])/110)
    y = norm(x)[:n] * edge * peak
    mix[i:i+n] += y[:,None] * np.sqrt([1-pan,1+pan])

def contact(start, gain, pan, pitch=1):
    t = time(.17)
    x = noise(t, 1200, 6800)*np.exp(-178*t)
    x += .17*np.sin(t*2880*pitch)*np.exp(-34*t)+.07*np.sin(t*1250)*np.exp(-27*t)
    place(start, x, gain, pan)
    place(start+.024, x, gain*.28, pan)

def receiver(start, x, pan, gain=.28):
    t = np.arange(len(x))/sr
    # A fraying carrier, not a uniformly filtered studio reading.
    y = band(np.tanh(band(x,310,3640)*6), 395, 3320)
    y *= (.91+.09*np.sin(38*t))*(1-.89*np.exp(-((t-.28)/.013)**2))
    place(start,y,gain,pan)
    place(start+.038,y,.036,-pan)

def inhale(start, duration, level, pan):
    t = time(duration)
    env = np.interp(t/duration,[0,.25,.67,.82,1],[0,.27,.91,1,0])
    grain = noise(t,28,95)
    place(start,(noise(t,500,3100)+.6*noise(t,200,700))*env*(.6+grain),level,pan)

def voice(start, x, speed, pan=0):
    # Warp vowels and drive two irregular vocal folds with the actual syllable
    # envelope. Leave consonants in a separate band above the distortion.
    t = time(len(x)/sr/speed)
    drift = .058*np.cos(np.pi*t/t[-1]) + .043*np.sin(13*t) + .034*noise(t,22,52)
    index = np.cumsum(1+drift)
    y = np.interp(index/index[-1]*(len(x)-1),np.arange(len(x)),x)
    body = band(y,52,8500)
    air = np.sqrt(np.maximum(0, fftconvolve(body**2,np.ones(410)/410,'same')))
    grain = noise(t,14,75)
    phase = np.cumsum((39+9*np.sin(5*t)+8*grain-9*t/t[-1])*2*np.pi/sr)
    fold = np.sin(phase)+.42*np.sin(2.07*phase)+.36*grain
    rasp = band(np.tanh(5*body*(1+.84*fold)),90,1450)
    throat = band(np.tanh(2.9*fold+2*body)*air,32,460)
    clear = np.tanh(body*2.9) + 1.9*band(y,1380,8200)
    # Let the final, half-whispered word cut through the tail of "you".
    if t[-1] > 1.8:
        clear *= 1 + .52*np.interp(t,[1.10,1.29,2.2],[0,1,.88])
    place(start,clear,.423,pan)
    place(start,rasp,.128,pan)
    place(start,throat,.213,-pan)
    # A breath reaches the ear just ahead of the heavier, resonant source.
    place(start-.032,noise(t,600,5130)*air**.7,.125,.73)
    place(start+.019,band(body*(1+fold),140,900),.105,-.61)
    for side in [-1,1]:
        r = time(1.83)
        tail = noise(r,90,2250)*np.exp(-r*3.6)
        place(start+.061,fftconvolve(clear*(.18+.82*(t/t[-1])**3),tail),.09,.85*side)

def growl():
    t = time(3.5)
    env = np.interp(t,[0,.12,.37,.68,.83,1.17,1.77,2.36,3.5],[0,.13,.94,.61,.86,.68,.29,.08,0])
    for k, side in enumerate([.46,-.72]):
        breath = noise(t, 18, 90)
        f = np.interp(t,[0,.32,.7,.93,1.7,3.5],[44,96,69,82,43,26])*(1-.16*k)
        phase = np.cumsum(2*np.pi*f*(1+.11*breath+.042*np.sin(78*t))/sr)
        folds = np.tanh(2.6*np.sin(phase)+1.2*np.sin(phase*.504)+breath)
        rasp = noise(t,115,2300)*(.35+.65*folds**2)
        x = band(folds,42,495)+.8*band(folds,450,895)+rasp
        x *= env*(1+.12*np.sin(t*81))
        place(score['roar']+k*.32,x,.253,side)
        r = time(1.55)
        place(score['roar']+.17+k*.33,fftconvolve(x,noise(r,70,1250)*np.exp(-r*3.1)),.099,-side)

def underscore(night):
    # Print the shelf record into the radio stem at a fixed cue. Independent
    # transport, no extra request, sample-accurate ducking under both lines.
    music = np.frombuffer(subprocess.check_output(['ffmpeg','-loglevel','error','-i',
        str(root/'public/audio/vinyl/hawkins-1984.mp3'),'-ar',str(sr),'-ac','1','-f','f32le','-']),'<f4')
    t = np.arange(len(mix))/sr
    if night:
        cues = [(0,0),(.55,.11),(2.85,.16),(3.25,.39),(4.61,.38),(4.95,.035),
                (5.47,.018),(7.6,.046),(8.26,.31),(10.51,.48),(12,.36),(16.86,.5),
                (17.72,.008),(19.47,.008),(19.63,.25),(20.1,.16),(21.52,0)]
        bed = music[:len(t)]*np.interp(t,*zip(*cues))
    else:
        # Daytime: narrowband radio-bleedthrough underscore that swells gently after the whisper
        # and dissolves smoothly over 2.4 seconds into analog squelch hiss + rain (zero abrupt cut!).
        cues = [(0,0),(.65,.16),(2.95,.21),(3.28,.045),(3.60,.016),(5.35,.032),
                (5.95,.20),(6.45,.17),(7.25,.085),(8.05,.022),(8.62,0)]
        raw_bed = music[:len(t)]*np.interp(t,*zip(*cues))
        bed = .72*band(raw_bed, 320, 3100) + .28*band(raw_bed, 110, 4800)
    mix[:] += bed[:,None]
    # Slightly different reflections on each side, mono-compatible dry centre.
    for ch,delay in enumerate([.041,.063]):
        n = round(sr*delay)
        mix[n:,ch] += .19*band(bed[:-n],180,3800)
    print('music rms dB',round(20*np.log10(np.mean(bed**2)**.5),1))

intro = np.zeros((round(sr*3.3),2))
mix = intro
contact(.013,.23,-.5)
receiver(.097,take('comein',.07,.45),-.43)
receiver(.54,take('comein',.69,1.15),-.32)
inhale(.92,.28,.094,-.31)
receiver(1.14,take('comein',1.41,2.24),-.14)
receiver(1.965,take('panic',.88,1.42),-.18,.32)
receiver(2.46,take('panic',1.73,2.41),-.46,.335)
t = time(3.18)
carrier = noise(t,540,5000)*np.interp(t,[0,.06,.18,1.65,1.87,2.06,2.98,3.12,3.18],[0,1,.24,.24,.85,.24,.2,.85,0])
place(.02,carrier,.138,-.45)
contact(3.14,.14,-.43)
targets = (False,) if '--day-only' in sys.argv else (False, True)
for night in targets:
    name = 'night' if night else 'day'
    mix = np.zeros((round(sr*score[name+'End']),2))
    mix[:len(intro)] = intro
    underscore(night)
    if night:
        offset = score['wallOffset']
        inhale(3.25,.71,.087,.72)
        inhale(4.35,.61,.126,-.27)
        contact(score['candleOut'],.105,-.12,.52)
        inhale(5.12,.57,.081,.64)
        voice(score['breath'],take('breath-gap',.134,1.91),.832)
        growl()
        for i,at in enumerate(score['contacts']):
            at += offset
            contact(at,.16 if i<4 else .11,0,rng.uniform(.78,1.33))
            t = time(.62)
            coil = np.sin(2*np.pi*t*(99+i*.35))+.25*np.sin(2*np.pi*t*305)
            place(at+score['lag'],coil*np.sin(t/.62*np.pi)**2,.022)
        last = offset+score['contacts'][-1]+score['lag']
        inhale(last-.49,.39,.046,-.78)
        voice(last-.12,take('now-see',.132,1.13),.813,-.16)
        contact(last+1.36,.13,.09,.54)
    else:
        inhale(3.18,.35,.085,.74)
        voice(3.55,take('breath-gap',.134,1.91),.832)
        # Warm desk lamp holds back the breach: distant voice fades into fraying squelch hiss & soft relay drop-out
        receiver(5.76,take('anybody',.04,.58),-.34,.25)
        receiver(6.48,take('anybody',.84,1.42),-.42,.18)
        t_tail = time(2.55)
        squelch_env = np.interp(t_tail,[0,.22,.65,1.25,1.95,2.55],[0,.42,.72,.38,.09,0])
        hiss = noise(t_tail, 620, 4400) * squelch_env * (.88 + .12*np.sin(27*t_tail))
        place(5.72, hiss, .092, -.40)
        contact(7.58, .085, -.40, .86)
        # Ultra-gentle trailing silence taper so nothing ever clicks or stops abruptly
        taper = np.linspace(1.0, 0.0, round(sr * 0.45))[:, None]
        mix[-len(taper):] *= taper
    mix *= min(1,.87/np.abs(mix).max())
    p = out/('walkie-'+name+'.mp3')
    subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(sr),'-ac','2','-i','-',
                    '-c:a','libmp3lame','-b:a','96k',str(p)],input=mix.astype('<f4').tobytes(),check=True)
    print(name, p.stat().st_size, 'peak', np.max(np.abs(mix)))
