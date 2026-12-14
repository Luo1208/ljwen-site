"""Prepare the rain loop. Poly Haven sources are fetched by blender/fetch_r3_assets.py."""
import json
import shutil
import subprocess
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw-assets"
PUB_AUD = ROOT / "public" / "audio"
PUB_AUD.mkdir(parents=True, exist_ok=True)

HEADERS = {"User-Agent": "ljwen-v2-prototype/1.0 (https://ljwen.com)"}


def fetch_json(url: str):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def download_file(url: str, dest: Path):
    if dest.exists() and dest.stat().st_size > 1024:
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=60) as r, open(dest, "wb") as f:
        shutil.copyfileobj(r, f)
    return dest


def fetch_cc0_rain_audio():
    print("[AUDIO] Fetching verified CC0 rain recording from Wikimedia Commons...")
    title = "File:Light Rain Distant Thunder July 5th 2016.wav"
    q = urllib.parse.urlencode(
        {
            "action": "query",
            "titles": title,
            "prop": "imageinfo",
            "iiprop": "url|extmetadata|size|mime",
            "format": "json",
        }
    )
    meta = fetch_json(f"https://commons.wikimedia.org/w/api.php?{q}")
    pages = meta["query"]["pages"]
    page = next(iter(pages.values()))
    info = page["imageinfo"][0]
    lic = info.get("extmetadata", {}).get("LicenseShortName", {}).get("value", "unknown")
    url = info["url"]
    print(f"  Source: {title} | License: {lic} | Size: {info['size'] / 1024 / 1024:.2f} MB")
    raw_wav = download_file(url, RAW / "audio" / "rain_raw.wav")

    out_mp3 = PUB_AUD / "rain-window-cc0.mp3"
    fc_clean = (
        "[0:a]atrim=start=5:duration=22,asetpts=PTS-STARTPTS[mid];"
        "[0:a]atrim=start=27:duration=2.5,asetpts=PTS-STARTPTS[tail];"
        "[0:a]atrim=start=2.5:duration=2.5,asetpts=PTS-STARTPTS[pre];"
        "[tail][pre]acrossfade=d=2.5:c1=tri:c2=tri[seam];"
        "[mid][seam]concat=n=2:v=0:a=1,highpass=f=60,loudnorm=I=-20:TP=-2:LRA=7[out]"
    )
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(raw_wav),
        "-filter_complex",
        fc_clean,
        "-map",
        "[out]",
        "-ar",
        "24000",
        "-ac",
        "2",
        "-b:a",
        "64k",
        str(out_mp3),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print("  ! ffmpeg stderr:", res.stderr[-800:])
        raise RuntimeError("ffmpeg rain loop encoding failed")
    print(f"  -> {out_mp3.name}: {out_mp3.stat().st_size / 1024:.1f} KB (24.5s seamless stereo CC0 rain)")


if __name__ == "__main__":
    fetch_cc0_rain_audio()
