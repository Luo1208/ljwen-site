/**
 * Stage 2 V8 Asset Packer (`@gltf-transform/core` + `meshoptimizer` + `sharp`):
 * - Welds duplicate vertices, deduplicates accessors/textures, compresses embedded textures to WebP,
 *   and applies `EXT_meshopt_compression` (`level: 'high'`) while STRICTLY preserving `TEXCOORD_1`!
 * - Reports BOTH raw disk sizes AND HTTP gzip transfer sizes (matching static Caddy HTTP/2 wire transfer)
 *   split into Pre-Gate (entry blocking) vs Post-Gate (lazy background: cold lightmaps + real CC0 rain audio)!
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, quantize, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const BLENDER = path.join(ROOT, 'blender');
const PUB_MDL = path.join(ROOT, 'public', 'models');
const PUB_TEX = path.join(ROOT, 'public', 'textures');
const PUB_AUD = path.join(ROOT, 'public', 'audio');

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder,
});

function fileStats(p) {
  const buf = fs.readFileSync(p);
  const gz = zlib.gzipSync(buf, { level: 9 });
  return { raw: buf.byteLength, gz: gz.byteLength };
}

// Per-texture width caps for the Stage 2 exports, applied before meshopt compression.
const SMART_TEXTURE_LIMITS = {
  'study_hero_v8.glb': {
    correspondence_folio: 16,
    tomorrow_waybill: 16,
    journal_spread_v7: 16,
    normal: 704,
    cat_tabby_v8_normal: 768,
    tomorrow_cardboard_albedo: 640,
    potted_plant_02_pot_nor_gl_1k: 512,
    potted_plant_02_leaves_nor_gl_1k: 640,
  },
  'study_room_v8.glb': {
    normal: 640,
    woven_rug: 576,
    starry_night_v12_normal: 768,
    book_encyclopedia_set_01_cover_arm_1k: 512,
    pbr_Mat_OakFloor_albedo: 768,
    mid_century_lounge_chair_nor_gl_1k: 640,
    mid_century_lounge_chair_arm_1k: 512,
    modern_arm_chair_01_legs_nor_gl_1k: 512,
    modern_arm_chair_01_legs_arm_1k: 512,
    modern_arm_chair_01_legs_diff_1k: 640,
    side_table_01_diff_1k: 704,
  },
};

async function packGlb(inputName, outputName, opts = {}) {
  const inputPath = path.join(BLENDER, inputName);
  const outputPath = path.join(PUB_MDL, outputName);
  const doc = await io.read(inputPath);

  await doc.transform(
    dedup(),
    weld({ tolerance: 0.0001 }),
    textureCompress({
      encoder: sharp,
      targetFormat: 'webp',
      quality: opts.quality ?? 74,
      resize: opts.maxTex ? [opts.maxTex, opts.maxTex] : [768, 768],
    }),
  );

  // Apply smart per-texture width caps for canvas-replaced placeholders & secondary normal maps
  const lims = SMART_TEXTURE_LIMITS[outputName] || {};
  for (const tex of doc.getRoot().listTextures()) {
    const nm = tex.getName() || '';
    const cap = lims[nm];
    if (cap && tex.getImage()) {
      const orig = Buffer.from(tex.getImage());
      const resized = await sharp(orig).resize({ width: cap, withoutEnlargement: true }).webp({ quality: 82, effort: 5 }).toBuffer();
      if (resized.length < orig.length) {
        tex.setImage(new Uint8Array(resized));
        tex.setMimeType('image/webp');
      }
    }
  }

  await doc.transform(
    quantize({
      quantizePosition: 12,
      quantizeNormal: 8,
      quantizeTexcoord: 12,
    }),
    meshopt({ encoder: MeshoptEncoder, level: 'high' }),
  );
  await io.write(outputPath, doc);

  let prims = 0;
  let uv1Prims = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      prims += 1;
      if (prim.getAttribute('TEXCOORD_1')) uv1Prims += 1;
    }
  }
  const st = fileStats(outputPath);
  console.log(
    `[PACK] ${outputName.padEnd(22)} -> raw ${(st.raw / 1024).toFixed(1).padStart(7)} KB | gzip ${(st.gz / 1024).toFixed(1).padStart(7)} KB | prims=${prims} (uv1=${uv1Prims})`,
  );
  return st;
}

// V10 Option B (Felix-grade fidelity · 8-10 MB Pre-Gate budget): crisp 1024px PBR + 2048px lightmaps!
const roomSt = await packGlb('stage2_room_raw.glb', 'study_room_v8.glb', { quality: 80, maxTex: 1024 });
const heroSt = await packGlb('stage2_hero_raw.glb', 'study_hero_v8.glb', { quality: 82, maxTex: 1024 });
const dynSt = await packGlb('stage2_dynamic_raw.glb', 'study_dynamic_v8.glb', { quality: 82, maxTex: 768 });

// Pre-Gate Textures (needed before Threshold Entry tear!)
const preGateTexFiles = [
  'entry_threshold_still.webp',
  'lm_room_warm_v8.webp',
  'lm_hero_warm_v8.webp',
  'env_study_warm_v8.webp',
  'classical_rain_4f_vista.webp',
  'classical_rain_4f_depth.webp',
  'classical_rain_4f_lights.webp',
];
// Post-Gate Lazy Assets (loaded silently right after entering room, Felix lkD strategy!)
const postGateTexFiles = ['lm_room_cold_v8.webp', 'lm_hero_cold_v8.webp', 'env_study_cold_v8.webp'];

let preTexRaw = 0;
for (const fn of preGateTexFiles) {
  const b = fs.statSync(path.join(PUB_TEX, fn)).size;
  preTexRaw += b;
  console.log(`[PRE ] ${fn.padEnd(28)} -> ${(b / 1024).toFixed(1).padStart(7)} KB`);
}
let postRaw = 0;
for (const fn of postGateTexFiles) {
  const b = fs.statSync(path.join(PUB_TEX, fn)).size;
  postRaw += b;
  console.log(`[POST] ${fn.padEnd(28)} -> ${(b / 1024).toFixed(1).padStart(7)} KB (lazy after entry)`);
}
const rainAudio = path.join(PUB_AUD, 'rain-window-cc0.mp3');
const audioBytes = fs.existsSync(rainAudio) ? fs.statSync(rainAudio).size : 0;
postRaw += audioBytes;
console.log(`[POST] rain-window-cc0.mp3          -> ${(audioBytes / 1024).toFixed(1).padStart(7)} KB (lazy after entry)`);

const glbRaw = roomSt.raw + heroSt.raw + dynSt.raw;
const glbGz = roomSt.gz + heroSt.gz + dynSt.gz;
const preRaw = glbRaw + preTexRaw;
const preWire = glbGz + preTexRaw; // WebP is already compressed; GLB Meshopt shrinks ~48% over HTTP gzip/zstd!
const grandRaw = preRaw + postRaw;
const grandWire = preWire + postRaw;

console.log('\n================ STAGE 2 V8 ASSET BUDGET AUDIT ================');
console.log(`GLB Pack (Room+Hero+Dyn)  : raw ${(glbRaw / 1048576).toFixed(2)} MB  | HTTP gzip ${(glbGz / 1048576).toFixed(2)} MB`);
console.log(`Pre-Gate Textures + 2 LM  : ${(preTexRaw / 1048576).toFixed(2)} MB`);
console.log(`PRE-GATE CORE TOTAL       : raw ${(preRaw / 1048576).toFixed(2)} MB  | HTTP wire ${(preWire / 1048576).toFixed(2)} MB  (Target: 8.00 - 10.00 MB Option B)`);
console.log(`POST-GATE (2 Cold LM+MP3) : ${(postRaw / 1048576).toFixed(2)} MB`);
console.log(`GRAND TOTAL (FULL STUDY)  : raw ${(grandRaw / 1048576).toFixed(2)} MB  | HTTP wire ${(grandWire / 1048576).toFixed(2)} MB  (Target: 5.00 - 12.00 MB)`);
console.log('===============================================================');
