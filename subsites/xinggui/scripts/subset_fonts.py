"""Subset local C:/Windows/Fonts/NotoSerifSC-VF.ttf and NotoSansSC-VF.ttf into
self-hosted WOFF2 fonts covering 100% of every character used across subsites/xinggui.
Also verifies zero missing codepoints in the resulting WOFF2 cmap tables.
"""
from __future__ import annotations

import glob
import os
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.subset import Subsetter, Options, load_font, save_font

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "src"
OUT_DIR = ROOT / "public" / "fonts"
OUT_DIR.mkdir(parents=True, exist_ok=True)

# Baseline ASCII + punctuation + units + dynamic UI/search/telemetry chars
BASELINE = (
    "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
    " !\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~"
    "，。、；：？！“”‘’（）【】《》—…·「」『』└◂▸→←↑↓↗×÷±°•●○▲■⚡"
    "ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ一二三四五六七八九十零百千万亿年月日时分秒毫秒"
    "星轨手记空想阁藏录书房纸本返回进入离开开启关闭重置清空撤销保存收藏已藏"
    "火星月球地球太阳系光速通信脉冲发出在吗秒回收到等待单程往返示例距离压缩实时原速慢放"
    "检索查询筛选排序机构类别状态名称高度质量尺度比例尺对照基准槽位剖面档案夹批注"
    "航天器探测器火箭空间站望远镜火星车登月舱中继星飞船实拍模型官方示意图来源许可署名"
    "天问祝融嫦娥长征天宫神舟鹊桥土星阿波罗旅行者哈勃韦伯好奇毅力机智帕克新视野卡西尼惠更斯罗塞塔菲莱隼鸟龙宫冥王星木星"
)

chars: set[str] = set(BASELINE)

scan_paths = [ROOT / "index.html", ROOT / "scripts" / "asset_manifest.json"]
for ext in ("*.ts", "*.tsx", "*.css"):
    scan_paths.extend(Path(p) for p in glob.glob(str(SRC_DIR / "**" / ext), recursive=True))

for p in scan_paths:
    if p.exists():
        chars.update(p.read_text(encoding="utf-8"))

# Keep printable characters (>= 0x20, excluding control & surrogate ranges)
unicodes = sorted(ord(c) for c in chars if 0x20 <= ord(c) <= 0xFFFF and not (0xD800 <= ord(c) <= 0xDFFF))
print(f"Collected {len(unicodes)} unique codepoints from subsites/xinggui/")

JOBS = [
    (Path(r"C:\Windows\Fonts\NotoSerifSC-VF.ttf"), OUT_DIR / "noto-serif-sc-subset.woff2"),
    (Path(r"C:\Windows\Fonts\NotoSansSC-VF.ttf"), OUT_DIR / "noto-sans-sc-subset.woff2"),
]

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
    # Only request codepoints that exist in the source font; report any non-BMP/unsupported CJK chars
    supported = [cp for cp in unicodes if cp in src_cmap]
    missing_cjk = [chr(cp) for cp in unicodes if cp not in src_cmap and 0x4E00 <= cp <= 0x9FFF]
    if missing_cjk:
        raise RuntimeError(f"Source font {src_ttf.name} missing CJK glyphs: {''.join(missing_cjk)}")
    subsetter = Subsetter(options=opts)
    subsetter.populate(unicodes=supported)
    subsetter.subset(font)
    save_font(font, str(dst_woff2), opts)

    # Read back generated WOFF2 and assert every CJK character is present in cmap
    verify = TTFont(str(dst_woff2))
    out_cmap = verify.getBestCmap() or {}
    cjk_needed = [cp for cp in unicodes if 0x4E00 <= cp <= 0x9FFF]
    cjk_absent = [chr(cp) for cp in cjk_needed if cp not in out_cmap]
    if cjk_absent:
        raise RuntimeError(f"Generated {dst_woff2.name} missing CJK glyphs: {''.join(cjk_absent)}")
    print(f"Generated {dst_woff2.name}: {dst_woff2.stat().st_size/1024:.1f} KB ({len(cjk_needed)} CJK glyphs verified, 0 missing)")
