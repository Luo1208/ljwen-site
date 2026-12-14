"""Subset local Noto Serif SC, Noto Sans SC, and LXGW WenKai (Pen) into
self-hosted WOFF2 fonts covering 100% of every character used across main/
(while preserving all previously included glyphs so Canvas textures/props never lose glyphs).
Zero external CDN dependencies!
"""
from __future__ import annotations

import glob
import os
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.subset import Subsetter, Options, load_font, save_font
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "src"
OUT_DIR = ROOT / "public" / "fonts"
OUT_DIR.mkdir(parents=True, exist_ok=True)

# Baseline ASCII + punctuation + Roman numerals + common dynamic UI/math/clock glyphs
BASELINE = (
    "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
    " !\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~"
    "，。、；：？！“”‘’（）【】《》—…·「」『』└◂▸→←↑↓↗⇄×÷±°•●○▲■□█∞⅓"
    "ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ一二三四五六七八九十零百千万亿年月日时分秒毫秒"
    "空想阁罗竣文先生档案造物手记藏录此刻来信纸本返回进入离开关闭展开开启静音"
)

chars: set[str] = set(BASELINE)

scan_paths: list[Path] = [
    ROOT / "index.html",
    ROOT / "vite.config.ts",
    ROOT / "public" / "audio" / "vinyl" / "tracks.json",
]
for ext in ("*.ts", "*.tsx", "*.js", "*.css", "*.json"):
    scan_paths.extend(Path(p) for p in glob.glob(str(SRC_DIR / "**" / ext), recursive=True))

for p in scan_paths:
    if p.exists():
        chars.update(p.read_text(encoding="utf-8"))

# Also union existing glyph sets from current WOFF2 files so no dynamic/canvas glyph is ever dropped
existing_cjk: set[int] = set()
for existing_name in ("noto-serif-sc-subset.woff2", "noto-sans-sc-subset.woff2", "pen.woff2"):
    existing_path = OUT_DIR / existing_name
    if existing_path.exists():
        f = TTFont(str(existing_path))
        cmap = f.getBestCmap() or {}
        for cp in cmap:
            if 0x20 <= cp <= 0xFFFF and not (0xD800 <= cp <= 0xDFFF):
                existing_cjk.add(cp)

unicodes = sorted(
    existing_cjk | {ord(c) for c in chars if 0x20 <= ord(c) <= 0xFFFF and not (0xD800 <= ord(c) <= 0xDFFF)}
)
cjk_total = [cp for cp in unicodes if 0x4E00 <= cp <= 0x9FFF]
print(f"Collected {len(unicodes)} unique codepoints ({len(cjk_total)} CJK ideographs) from main/")

WENKAI_CANDIDATES = [
    Path(os.environ["LJWEN_WENKAI_TTF"]) if os.environ.get("LJWEN_WENKAI_TTF") else Path("__missing__"),
    Path(r"C:\Windows\Fonts\LXGWWenKai-Regular.ttf"),
]
wenkai_src = next((p for p in WENKAI_CANDIDATES if p.exists()), None)

JOBS: list[tuple[Path, Path]] = [
    (Path(r"C:\Windows\Fonts\NotoSerifSC-VF.ttf"), OUT_DIR / "noto-serif-sc-subset.woff2"),
    (Path(r"C:\Windows\Fonts\NotoSansSC-VF.ttf"), OUT_DIR / "noto-sans-sc-subset.woff2"),
]
if wenkai_src:
    JOBS.append((wenkai_src, OUT_DIR / "pen.woff2"))
else:
    print("WARNING: LXGW WenKai source TTF not found; skipping pen.woff2 re-subsetting")

for src_ttf, dst_woff2 in JOBS:
    if not src_ttf.exists():
        raise FileNotFoundError(f"Missing local font: {src_ttf}")
    opts = Options()
    opts.flavor = "woff2"
    opts.layout_features = ["kern", "liga", "tnum", "chws", "vchw", "halt"]
    opts.desubroutinize = False
    opts.hinting = False
    font = load_font(str(src_ttf), opts)
    src_cmap = font.getBestCmap() or {}
    supported = [cp for cp in unicodes if cp in src_cmap]
    missing_cjk = [chr(cp) for cp in unicodes if cp not in src_cmap and 0x4E00 <= cp <= 0x9FFF]
    if missing_cjk:
        raise RuntimeError(f"Source font {src_ttf.name} missing CJK glyphs: {''.join(missing_cjk)}")
    subsetter = Subsetter(options=opts)
    subsetter.populate(unicodes=supported)
    subsetter.subset(font)
    if "fvar" in font:
        instantiateVariableFont(font, {"wght": 400}, inplace=True)
    save_font(font, str(dst_woff2), opts)

    verify = TTFont(str(dst_woff2))
    out_cmap = verify.getBestCmap() or {}
    cjk_absent = [chr(cp) for cp in cjk_total if cp not in out_cmap]
    if cjk_absent:
        raise RuntimeError(f"Generated {dst_woff2.name} missing CJK glyphs: {''.join(cjk_absent)}")
    print(f"Generated {dst_woff2.name}: {dst_woff2.stat().st_size/1024:.1f} KB ({len(cjk_total)} CJK verified, 0 missing)")
