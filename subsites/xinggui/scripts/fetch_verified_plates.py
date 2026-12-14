#!/usr/bin/env python3
"""Fetch, optimize, and manifest verified openly-licensed spacecraft plates for subsites/xinggui."""
from __future__ import annotations

import json
import time
import urllib.parse
import urllib.request
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "images"
OUT_DIR.mkdir(parents=True, exist_ok=True)
MANIFEST_PATH = ROOT / "scripts" / "asset_manifest.json"
ARCHIVE_IMAGES = ROOT.parent.parent / "archive" / "xinggui-v0" / "lab-upgrade" / "public" / "images"

UA = {"User-Agent": "OrbitManualCurator/1.0 (https://ljwen.com; me@ljwen.com)"}

# Curated, subject-matched, openly licensed candidates (visually audited after download)
PLATES = [
    {
        "id": "cz5",
        "kind": "photo",
        "kindLabel": "发射场实拍",
        "subject": "长征五号遥五运载火箭（嫦娥五号任务）垂直转运",
        "mission": "长征五号运载火箭 / 嫦娥五号任务",
        "sourceType": "commons",
        "commonsTitle": "File:Long March 5 Y5 rollout.png",
        "license": "CC BY 3.0",
        "attribution": "中国新闻社 / Wikimedia Commons",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Long_March_5_Y5_rollout.png",
    },
    {
        "id": "tiangong",
        "kind": "photo",
        "kindLabel": "在轨实拍",
        "subject": "天宫空间站三舱 T 字构型在轨实拍",
        "mission": "天宫空间站 / 中国载人航天工程",
        "sourceType": "commons",
        "commonsTitle": "File:Rear view of Tiangong Space Station.jpg",
        "license": "CC BY 4.0",
        "attribution": "中国载人航天工程办公室 (CMSEO) / Wikimedia Commons",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Rear_view_of_Tiangong_Space_Station.jpg",
    },
    {
        "id": "change5",
        "kind": "photo",
        "kindLabel": "总装实拍",
        "subject": "嫦娥五号探测器总装与出厂测试现场",
        "mission": "嫦娥五号月球采样返回任务",
        "sourceType": "commons",
        "commonsTitle": "File:Chang-e 5 assembly factory test 1.png",
        "license": "CC BY 4.0",
        "attribution": "中国新闻社 / Wikimedia Commons",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Chang-e_5_assembly_factory_test_1.png",
    },
    {
        "id": "tianwen1",
        "kind": "photo",
        "kindLabel": "火星实拍",
        "subject": "天问一号着陆平台与祝融号火星车乌托邦平原合影",
        "mission": "天问一号 / 祝融号火星车",
        "sourceType": "commons",
        "commonsTitle": "File:Zhurong-with-lander-selfie.png",
        "license": "CC BY 4.0",
        "attribution": "CNSA / 中国新闻网 / Wikimedia Commons",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Zhurong-with-lander-selfie.png",
    },
    {
        "id": "queqiao2",
        "kind": "model-photo",
        "kindLabel": "模型实拍",
        "subject": "鹊桥二号中继星实体展示模型（4.2 m 伞状天线构型）",
        "mission": "鹊桥二号月球中继星（航天五院展品）",
        "sourceType": "commons",
        "commonsTitle": "File:Queqiao 2 relay satellite model.png",
        "license": "CC BY 3.0",
        "attribution": "中国新闻社 / Wikimedia Commons",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Queqiao_2_relay_satellite_model.png",
    },
    {
        "id": "shenzhou",
        "kind": "photo",
        "kindLabel": "总装实拍",
        "subject": "神舟载人飞船在酒泉卫星发射中心总装测试",
        "mission": "神舟载人飞船",
        "sourceType": "commons",
        "commonsTitle": "File:Shenzhou spacecraft ground test.png",
        "license": "CC BY 4.0",
        "attribution": "中国新闻网 / Wikimedia Commons",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Shenzhou_spacecraft_ground_test.png",
    },
    {
        "id": "saturn5",
        "kind": "photo",
        "kindLabel": "任务实拍",
        "subject": "阿波罗 11 号土星五号运载火箭从肯尼迪航天中心 39A 工位点火升空",
        "mission": "阿波罗 11 号 / 土星五号",
        "sourceType": "commons",
        "commonsTitle": "File:Apollo 11 Launch - GPN-2000-000630.jpg",
        "license": "Public Domain (NASA)",
        "attribution": "NASA (GPN-2000-000630)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Apollo_11_Launch_-_GPN-2000-000630.jpg",
    },
    {
        "id": "apollo-lm",
        "kind": "photo",
        "kindLabel": "在轨实拍",
        "subject": "阿波罗 11 号“鹰”号登月舱在月球轨道着陆构型实拍",
        "mission": "阿波罗 11 号登月舱（指令舱视角）",
        "sourceType": "commons",
        "commonsTitle": "File:Apollo 11 Lunar Module Eagle in landing configuration in lunar orbit from the Command and Service Module Columbia.jpg",
        "license": "Public Domain (NASA)",
        "attribution": "NASA / Michael Collins (AS11-44-6581)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Apollo_11_Lunar_Module_Eagle_in_landing_configuration_in_lunar_orbit_from_the_Command_and_Service_Module_Columbia.jpg",
    },
    {
        "id": "voyager1",
        "kind": "illustration",
        "kindLabel": "官方示意图",
        "subject": "旅行者号探测器星际航行构型官方概念图（3.7 m 天线与 13 m 磁强计桁架）",
        "mission": "旅行者计划（NASA/JPL）",
        "sourceType": "commons",
        "commonsTitle": "File:Voyager spacecraft.jpg",
        "license": "Public Domain (NASA/JPL)",
        "attribution": "NASA / JPL（官方任务示意图）",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Voyager_spacecraft.jpg",
    },
    {
        "id": "hubble",
        "kind": "photo",
        "kindLabel": "在轨实拍",
        "subject": "STS-125 维修任务后漂浮在地球弧线上方的哈勃空间望远镜",
        "mission": "哈勃空间望远镜 / STS-125",
        "sourceType": "commons",
        "commonsTitle": "File:HST-SM4.jpeg",
        "license": "Public Domain (NASA)",
        "attribution": "NASA / STS-125 Crew",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:HST-SM4.jpeg",
    },
    {
        "id": "jwst",
        "kind": "photo",
        "kindLabel": "总装实拍",
        "subject": "詹姆斯·韦伯空间望远镜 18 块镀金六边形主镜在戈达德洁净室完整展开",
        "mission": "詹姆斯·韦伯空间望远镜（NASA/ESA/CSA）",
        "sourceType": "commons",
        "commonsTitle": "File:James Webb Space Telescope Mirror Seen in Full Bloom (33433274343).jpg",
        "license": "Public Domain (NASA)",
        "attribution": "NASA Goddard / Chris Gunn",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:James_Webb_Space_Telescope_Mirror_Seen_in_Full_Bloom_(33433274343).jpg",
    },
    {
        "id": "curiosity",
        "kind": "photo",
        "kindLabel": "火星实拍",
        "subject": "好奇号火星车在盖尔陨石坑 Buckskin 岩层自拍拼接影像",
        "mission": "火星科学实验室 / 好奇号",
        "sourceType": "local-archive",
        "archiveFile": "curiosity.jpg",
        "license": "Public Domain (NASA/JPL-Caltech/MSSS)",
        "attribution": "NASA / JPL-Caltech / MSSS (PIA19808)",
        "sourceUrl": "https://photojournal.jpl.nasa.gov/catalog/PIA19808",
    },
    {
        "id": "perseverance",
        "kind": "photo",
        "kindLabel": "火星实拍",
        "subject": "毅力号火星车与机智号无人直升机在杰泽罗陨石坑同框自拍",
        "mission": "火星 2020 / 毅力号与机智号",
        "sourceType": "local-archive",
        "archiveFile": "perseverance.jpg",
        "license": "Public Domain (NASA/JPL-Caltech/MSSS)",
        "attribution": "NASA / JPL-Caltech / MSSS (PIA24542)",
        "sourceUrl": "https://photojournal.jpl.nasa.gov/catalog/PIA24542",
    },
    {
        "id": "parker",
        "kind": "photo",
        "kindLabel": "总装实拍",
        "subject": "帕克太阳探测器在洁净室展开电场天线并进行集成测试",
        "mission": "帕克太阳探测器（NASA/JHUAPL）",
        "sourceType": "local-archive",
        "archiveFile": "parker.jpg",
        "license": "Public Domain (NASA)",
        "attribution": "NASA / Kim Shiflett (KSC-20180419-PH_KLS01_0054)",
        "sourceUrl": "https://images.nasa.gov/details/KSC-20180419-PH_KLS01_0054",
    },
    {
        "id": "newhorizons",
        "kind": "photo",
        "kindLabel": "总装实拍",
        "subject": "新视野号探测器在肯尼迪航天中心洁净室进行发射前集成测试",
        "mission": "新视野号（NASA/JHUAPL）",
        "sourceType": "commons",
        "commonsTitle": "File:New Horizons 1.jpg",
        "license": "Public Domain (NASA)",
        "attribution": "NASA / KSC",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:New_Horizons_1.jpg",
    },
    {
        "id": "cassini",
        "kind": "photo",
        "kindLabel": "总装实拍",
        "subject": "卡西尼-惠更斯号探测器在 JPL 航天器总装厂房内实拍",
        "mission": "卡西尼-惠更斯号（NASA/ESA/ASI）",
        "sourceType": "nasa",
        "nasaId": "PIA04603",
        "license": "Public Domain (NASA/JPL)",
        "attribution": "NASA / JPL (PIA04603)",
        "sourceUrl": "https://photojournal.jpl.nasa.gov/catalog/PIA04603",
    },
    {
        "id": "rosetta",
        "kind": "photo",
        "kindLabel": "在轨实拍",
        "subject": "罗塞塔号太阳翼与 67P 楚留莫夫彗星同框自拍（菲莱 CIVA 相机）",
        "mission": "罗塞塔与菲莱号（ESA）",
        "sourceType": "commons",
        "commonsTitle": "File:Rosetta and 67P-Churyumov-Gerasimenko (55518050611).png",
        "license": "CC BY-SA 4.0 (原始数据 ESA/Rosetta/Philae/CIVA, CC BY-SA 3.0 IGO)",
        "attribution": "ESA / Rosetta / Philae / CIVA (处理：semeion.photo)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Rosetta_and_67P-Churyumov-Gerasimenko_(55518050611).png",
    },
    {
        "id": "hayabusa2",
        "kind": "model-photo",
        "kindLabel": "模型实拍",
        "subject": "隼鸟二号探测器全尺寸实体展示模型（JAXA 筑波宇宙中心）",
        "mission": "隼鸟二号小行星采样返回任务（JAXA）",
        "sourceType": "commons",
        "commonsTitle": "File:Full-scale model of Hayabusa 2, JAXA 01.jpg",
        "license": "CC BY 4.0",
        "attribution": "Σ64 / Wikimedia Commons",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Full-scale_model_of_Hayabusa_2,_JAXA_01.jpg",
    },
]


def fetch_commons_thumb_url(title: str, target_w: int = 1280) -> str:
    params = urllib.parse.urlencode({
        "action": "query",
        "format": "json",
        "titles": title,
        "prop": "imageinfo",
        "iiprop": "url|size",
        "iiurlwidth": str(target_w),
    })
    req = urllib.request.Request("https://commons.wikimedia.org/w/api.php?" + params, headers=UA)
    with urllib.request.urlopen(req, timeout=25) as r:
        data = json.loads(r.read().decode())
    pages = data.get("query", {}).get("pages", {})
    for p in pages.values():
        ii = (p.get("imageinfo") or [{}])[0]
        return ii.get("thumburl") or ii.get("url") or ""
    return ""


def fetch_nasa_image_url(nasa_id: str) -> str:
    url = f"https://images-api.nasa.gov/asset/{urllib.parse.quote(nasa_id)}"
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=25) as r:
        data = json.loads(r.read().decode())
    items = [it.get("href", "") for it in data.get("collection", {}).get("items", [])]
    for pref in ("~medium.jpg", "~large.jpg", "~orig.jpg", "~small.jpg"):
        match = next((u for u in items if u.lower().endswith(pref)), None)
        if match:
            return match.replace("http://", "https://")
    return ""


def save_optimized_webp(src_path: Path, dst_path: Path, max_w: int = 1200) -> tuple[int, int]:
    with Image.open(src_path) as im:
        im = im.convert("RGB")
        w, h = im.size
        if w > max_w:
            nh = round(h * max_w / w)
            im = im.resize((max_w, nh), Image.Resampling.LANCZOS)
        im.save(dst_path, "WEBP", quality=84, method=6)
        return im.size


def download_to_webp(url: str, dst_path: Path, max_w: int = 1200) -> tuple[int, int]:
    tmp = dst_path.with_suffix(".tmp")
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=35) as resp:
                tmp.write_bytes(resp.read())
            break
        except Exception:
            if attempt == 2:
                raise
            time.sleep(2 * (attempt + 1))
    size = save_optimized_webp(tmp, dst_path, max_w=max_w)
    tmp.unlink(missing_ok=True)
    return size


def main() -> None:
    manifest: dict[str, dict] = {}
    # Remove any legacy .jpg files in subsites/xinggui/public/images so only crisp verified .webp remain
    for old in OUT_DIR.glob("*.jpg"):
        old.unlink()

    for spec in PLATES:
        cid = spec["id"]
        dst = OUT_DIR / f"{cid}.webp"
        if spec["sourceType"] == "local-archive":
            src = ARCHIVE_IMAGES / spec["archiveFile"]
            w, h = save_optimized_webp(src, dst)
            print(f"[LOCAL->WEBP] {cid}.webp ({w}x{h}, {dst.stat().st_size/1024:.1f} KB)")
        elif spec["sourceType"] == "commons":
            img_url = fetch_commons_thumb_url(spec["commonsTitle"], target_w=1280)
            if not img_url:
                raise RuntimeError(f"Missing Commons URL for {cid}: {spec['commonsTitle']}")
            w, h = download_to_webp(img_url, dst)
            print(f"[COMMONS->WEBP] {cid}.webp ({w}x{h}, {dst.stat().st_size/1024:.1f} KB)")
            time.sleep(0.4)
        elif spec["sourceType"] == "nasa":
            img_url = fetch_nasa_image_url(spec["nasaId"])
            if not img_url:
                raise RuntimeError(f"Missing NASA URL for {cid}: {spec['nasaId']}")
            w, h = download_to_webp(img_url, dst)
            print(f"[NASA->WEBP] {cid}.webp ({w}x{h}, {dst.stat().st_size/1024:.1f} KB)")
            time.sleep(0.3)

        manifest[cid] = {
            "file": f"images/{cid}.webp",
            "w": w,
            "h": h,
            "kind": spec["kind"],
            "kindLabel": spec["kindLabel"],
            "subject": spec["subject"],
            "mission": spec["mission"],
            "license": spec["license"],
            "attribution": spec["attribution"],
            "sourceUrl": spec["sourceUrl"],
        }

    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    total_kb = sum((OUT_DIR / f"{p['id']}.webp").stat().st_size for p in PLATES) / 1024
    print(f"DONE: {len(manifest)} verified plates written ({total_kb:.1f} KB total)")


if __name__ == "__main__":
    main()
