"""Master the clock ticks and night ambience. For radio use make_radio_prototype.py.

Generates and ffmpeg-masters into `v2-prototype/public/audio/foley/`:
  1. `clock-tick.mp3` & `clock-tock.mp3` — Rich mahogany-case mechanical anchor-escapement tick-tock
     (warm wooden resonance + dual pallet click, unmistakably audible yet soothingly cozy above rain!)
  2. `night-city-bed.mp3` — Seamless 22s stereo distant rainy European night city + indoor warm room tone
     (enveloping Felix-grade acoustic bed so the study feels sheltered inside a living rainy night!)
"""
from pathlib import Path
import subprocess
import tempfile
import wave
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
FOLEY_DIR = ROOT / "public" / "audio" / "foley"
FOLEY_DIR.mkdir(parents=True, exist_ok=True)
SR = 44100


def write_wav_mono(path: Path, samples: np.ndarray, sr: int = SR):
    s = np.clip(samples, -0.98, 0.98)
    pcm = (s * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def write_wav_stereo(path: Path, left: np.ndarray, right: np.ndarray, sr: int = SR):
    inter = np.empty((len(left), 2), dtype=np.float32)
    inter[:, 0] = np.clip(left, -0.98, 0.98)
    inter[:, 1] = np.clip(right, -0.98, 0.98)
    pcm = (inter * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def run_ffmpeg(args: list[str]):
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", *args]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg failed: {' '.join(cmd)}\n{res.stderr}")


def bandpass_fft(x: np.ndarray, sr: int, f_lo: float, f_hi: float) -> np.ndarray:
    n = len(x)
    freqs = np.fft.rfftfreq(n, 1.0 / sr)
    spec = np.fft.rfft(x)
    mask = np.ones_like(freqs)
    if f_lo > 0:
        mask *= 1.0 / (1.0 + (f_lo / np.maximum(freqs, 1e-3)) ** 4)
    if f_hi > 0:
        mask *= 1.0 / (1.0 + (freqs / f_hi) ** 4)
    return np.fft.irfft(spec * mask, n=n).astype(np.float32)


def make_clock_ticks(tmp: Path):
    """Synthesize warm, resonant antique walnut-case regulator clock tick & tock."""
    rng = np.random.default_rng(1889)
    for name, is_tock in [("clock-tick", False), ("clock-tock", True)]:
        dur = 0.24
        n = int(SR * dur)
        t = np.arange(n, dtype=np.float32) / SR

        # 1) Primary anchor-pallet impulse (brass tooth hitting escapement wheel)
        imp1 = rng.normal(0.0, 1.0, n).astype(np.float32) * np.exp(-t * (220.0 if not is_tock else 195.0))
        f_hi = 2480.0 if not is_tock else 1920.0
        click1 = bandpass_fft(imp1, SR, f_hi * 0.65, f_hi * 1.45) * 1.35

        # 2) Subtle secondary mechanical recoil click 9.5ms later (signature of real mechanical clock!)
        t2 = np.maximum(0.0, t - 0.0095)
        imp2 = rng.normal(0.0, 1.0, n).astype(np.float32) * np.exp(-t2 * 310.0) * (t >= 0.0095)
        click2 = bandpass_fft(imp2, SR, 1200.0, 3200.0) * 0.42

        # 3) Warm hollow walnut/mahogany cabinet resonant modes (gives cozy wooden body instead of harsh needle click!)
        f_body1 = 365.0 if not is_tock else 292.0
        f_body2 = 840.0 if not is_tock else 685.0
        body = (
            0.42 * np.sin(2 * np.pi * f_body1 * t) * np.exp(-t * 48.0)
            + 0.28 * np.sin(2 * np.pi * f_body2 * t + 0.4) * np.exp(-t * 72.0)
            + 0.16 * np.sin(2 * np.pi * (f_body1 * 0.52) * t) * np.exp(-t * 34.0)
        )
        # Soft transient attack smoothing (0.6 ms)
        attack = np.minimum(1.0, t / 0.0006)
        sig = (click1 + click2 + body) * attack
        # Normalize cleanly with headroom
        sig = sig / (np.max(np.abs(sig)) + 1e-6) * 0.88

        wav_p = tmp / f"{name}.wav"
        mp3_p = FOLEY_DIR / f"{name}.mp3"
        write_wav_mono(wav_p, sig, SR)
        run_ffmpeg([
            "-i", str(wav_p),
            "-af", "highpass=f=110,lowpass=f=4800,aecho=0.8:0.75:26:0.12",
            "-ar", "24000", "-ac", "1", "-b:a", "48k",
            str(mp3_p),
        ])
        print(f"[AUDIO] {mp3_p.name} -> {mp3_p.stat().st_size / 1024:.1f} KB", flush=True)


def make_night_city_bed(tmp: Path):
    """Seamless 22s stereo distant rainy European night city bed + warm room tone."""
    rng = np.random.default_rng(4204)
    loop_sec = 22.0
    xfade_sec = 3.0
    total_sec = loop_sec + xfade_sec
    n = int(SR * total_sec)
    t = np.arange(n, dtype=np.float32) / SR

    # Independent stereo pink/brownian urban horizon rumble (wet boulevards 4 floors below!)
    def make_brown_bed(seed_offset: int):
        r = np.random.default_rng(4204 + seed_offset)
        white = r.normal(0.0, 1.0, n).astype(np.float32)
        low_city = bandpass_fft(white, SR, 38.0, 260.0) * 0.72
        mid_mist = bandpass_fft(r.normal(0.0, 1.0, n).astype(np.float32), SR, 240.0, 1050.0) * 0.24
        # Gentle slow atmospheric wind swell across roofs
        wind_env = 0.72 + 0.28 * np.sin(2 * np.pi * t / 11.0 + seed_offset * 1.1) * np.cos(2 * np.pi * t / 7.33)
        return (low_city + mid_mist * wind_env).astype(np.float32)

    bed_l = make_brown_bed(1)
    bed_r = make_brown_bed(2)

    # Add 2 very gentle, muffled distant wet-asphalt passing cars gliding softly L->R and R->L
    for car_t0, dur, direction in [(4.8, 5.2, 1.0), (14.2, 4.8, -1.0)]:
        i0 = int(car_t0 * SR)
        ilen = int(dur * SR)
        if i0 + ilen < n:
            tc = np.linspace(0.0, 1.0, ilen, dtype=np.float32)
            env = np.maximum(0.0, np.sin(tc * np.pi)) ** 2.2
            car_n = bandpass_fft(rng.normal(0.0, 1.0, ilen).astype(np.float32), SR, 110.0, 620.0)
            # Subtle Doppler-like sheen
            pan = 0.5 + 0.36 * direction * (tc * 2.0 - 1.0)
            gl = np.sqrt(1.0 - pan) * env * 0.22
            gr = np.sqrt(pan) * env * 0.22
            bed_l[i0:i0 + ilen] += car_n * gl
            bed_r[i0:i0 + ilen] += car_n * gr

    # Warm cozy wooden-room subtle acoustic floor (imperceptible silence filler that kills "vacuum deadness"!)
    room_w = bandpass_fft(rng.normal(0.0, 1.0, n).astype(np.float32), SR, 70.0, 420.0) * 0.08
    bed_l += room_w
    bed_r += room_w

    # Seamless crossfade tail back onto head for 100% click-free infinite loop
    n_loop = int(SR * loop_sec)
    n_xf = int(SR * xfade_sec)
    fade_in = np.sin(np.linspace(0.0, np.pi * 0.5, n_xf, dtype=np.float32)) ** 2
    fade_out = 1.0 - fade_in

    out_l = bed_l[:n_loop].copy()
    out_r = bed_r[:n_loop].copy()
    out_l[:n_xf] = out_l[:n_xf] * fade_in + bed_l[n_loop:n_loop + n_xf] * fade_out
    out_r[:n_xf] = out_r[:n_xf] * fade_in + bed_r[n_loop:n_loop + n_xf] * fade_out

    pk = max(np.max(np.abs(out_l)), np.max(np.abs(out_r)), 1e-6)
    out_l = out_l / pk * 0.45
    out_r = out_r / pk * 0.45

    wav_p = tmp / "night-city-bed.wav"
    mp3_p = FOLEY_DIR / "night-city-bed.mp3"
    write_wav_stereo(wav_p, out_l, out_r, SR)
    run_ffmpeg([
        "-i", str(wav_p),
        "-af", "highpass=f=36,lowpass=f=1450,alimiter=limit=0.85",
        "-ar", "24000", "-ac", "2", "-b:a", "40k",
        str(mp3_p),
    ])
    print(f"[AUDIO] {mp3_p.name} -> {mp3_p.stat().st_size / 1024:.1f} KB", flush=True)


def main():
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        make_clock_ticks(tmp)
        make_night_city_bed(tmp)


if __name__ == "__main__":
    main()
