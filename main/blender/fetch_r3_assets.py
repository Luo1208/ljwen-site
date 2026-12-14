"""Download the study's CC0 Poly Haven assets for Blender:
- Leather, dark wood and rough linen
- Rich warm wood floorboards (`wood_floor` / best available oak plank floor)
- Real high-detail CC0 furniture & props:
  * `mid_century_lounge_chair` (Eames-style cognac leather reading chair)
  * `book_encyclopedia_set_01` (scanned hardcover books)
  * `side_table_01` (lounge side table)
  * `modern_arm_chair_01` (desk chair)
  * `potted_plant_02` (lush indoor foliage plant)
  * `round_spectacles` (reading glasses)
All downloaded at 1k resolution into `v2-prototype/raw-assets/` for Blender Cycles import & Meshopt compression.
"""
import json
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "raw-assets"
TEX_DIR = ROOT / "tex"
MDL_DIR = ROOT / "models"
TEX_DIR.mkdir(parents=True, exist_ok=True)
MDL_DIR.mkdir(parents=True, exist_ok=True)

HEADERS = {"User-Agent": "ljwen-study-v2-builder/1.0"}


def get_json(url: str):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode("utf-8"))


def download_file(url: str, dest: Path):
    if dest.exists() and dest.stat().st_size > 1000:
        return False
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=45) as r:
        dest.write_bytes(r.read())
    return True


def fetch_texture(asset_id: str, out_name: str):
    print(f"[TEX] Checking {asset_id} -> {out_name}")
    files = get_json(f"https://api.polyhaven.com/files/{asset_id}")
    out = TEX_DIR / out_name
    out.mkdir(parents=True, exist_ok=True)

    slot_map = {
        "albedo": ["Diffuse", "col", "albedo"],
        "normal": ["nor_gl", "Normal"],
        "arm": ["arm", "Rough", "ao"],
    }
    for local_key, api_keys in slot_map.items():
        for ak in api_keys:
            if ak in files and "1k" in files[ak]:
                fmt = "jpg" if "jpg" in files[ak]["1k"] else next(iter(files[ak]["1k"].keys()))
                url = files[ak]["1k"][fmt]["url"]
                dest = out / f"{local_key}.{fmt}"
                downloaded = download_file(url, dest)
                print(f"  {'DL' if downloaded else 'CACHED'} {dest.name} ({dest.stat().st_size/1024:.1f} KB)")
                break


def fetch_model(asset_id: str):
    print(f"[MDL] Checking {asset_id}")
    files = get_json(f"https://api.polyhaven.com/files/{asset_id}")
    gltf_info = files.get("gltf", {}).get("1k", {}).get("gltf")
    if not gltf_info:
        print(f"  WARN: no 1k gltf for {asset_id}")
        return
    base = MDL_DIR / asset_id
    base.mkdir(parents=True, exist_ok=True)
    main_url = gltf_info["url"]
    main_name = main_url.split("/")[-1]
    download_file(main_url, base / main_name)
    includes = gltf_info.get("include", {})
    for rel_path, meta in includes.items():
        download_file(meta["url"], base / rel_path)
    total_kb = sum(p.stat().st_size for p in base.rglob("*") if p.is_file()) / 1024
    print(f"  READY {asset_id}: {main_name} ({total_kb:.1f} KB raw)")


if __name__ == "__main__":
    # 1. Pick best warm wood floor texture from Poly Haven
    all_tex = get_json("https://api.polyhaven.com/assets?t=textures")
    floor_candidates = [k for k in all_tex.keys() if ("wood_floor" in k or "parquet" in k or "laminate_floor" in k or "wood_planks" in k) and "worn" not in k and "damaged" not in k]
    print("Floor candidates:", floor_candidates[:10])
    chosen_floor = "wood_floor" if "wood_floor" in all_tex else (
        "laminate_floor_02" if "laminate_floor_02" in all_tex else floor_candidates[0]
    )

    for texture in ("brown_leather", "dark_wood", "rough_linen"):
        fetch_texture(texture, texture)
    fetch_texture(chosen_floor, "oak_floor")

    # 2. Fetch CC0 Cozy Study Furniture & Real Books & Curios
    for mid in [
        "mid_century_lounge_chair",
        "book_encyclopedia_set_01",
        "side_table_01",
        "modern_arm_chair_01",
        "potted_plant_02",
        "round_spectacles",
    ]:
        try:
            fetch_model(mid)
        except Exception as e:
            print(f"  ERR {mid}: {e}")
    print("[DONE] All Round 3 CC0 Poly Haven assets ready!")
