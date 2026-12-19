/**
 * Safe GLB optimizer for 空想阁 · LJWen V2 (`main/public/models/study_*_v8.glb`):
 * - Preserves 100% native pixel dimensions for every texture painted by `lettering.js` / `bench.js`
 *   AND every close-up artwork/print/engraving texture (re-encoding WebP q84 only if smaller).
 * - Resizes only background furniture/floor/normal/ARM/roughness maps conservatively (512px max, WebP q74).
 * - Deduplicates accessors/textures, preserves ALL `TEXCOORD_1` (`uv1`) attributes,
 *   node names, and mesh names, and re-packs with high-precision quantize + EXT_meshopt_compression.
 * - Reports exact before/after raw & gzip sizes.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, quantize } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUB_MDL = path.join(ROOT, 'public', 'models');

// NEVER resize these: lettering.js/bench.js draw onto them with native pixel coordinates,
// or they are close-up focal artworks/prints/engravings inspected in detail.
const PRESERVE_NATIVE_SIZE_TEXTURES = new Set([
  'hero_4books_v7_atlas',
  'taped_poster_v2_albedo',
  'personal_pb_frame',
  'pin_note_sub120',
  'pin_note_quote',
  'pin_note_starcard',
  'pin_note_todo',
  'pin_note_receipt',
  'pin_note_ticket',
  'walkie_label',
  'poster_gta6_leonida',
  'hero_messi',
  'hero_osako',
  'hero_vingegaard',
  'huashan_sunrise_frame',
  'starry_night_v12_albedo',
  'ballon_dor_engraving_v14_albedo',
  'ballon_dor_engraving_v14_normal',
  'ballon_dor_engraving_v14_rough',
  'alphabet_wall_v12',
  'keyboard_blackberry_75_atlas',
  'tomorrow_tape',
  'chime_catcher_v12',
  'shelf_books_atlas',
  'sticky_note_v2',
  'cat_tabby_v8_albedo',
  'ball_trionda_2026_albedo',
]);

function countUv1Prims(doc) {
  let uv1 = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      if (prim.getAttribute('TEXCOORD_1')) uv1 += 1;
    }
  }
  return uv1;
}

function fileStats(p) {
  const buf = fs.readFileSync(p);
  const gz = zlib.gzipSync(buf, { level: 9 });
  return { raw: buf.byteLength, gz: gz.byteLength };
}

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'meshopt.decoder': MeshoptDecoder,
    'meshopt.encoder': MeshoptEncoder,
  });

const models = ['study_room_v8.glb', 'study_hero_v8.glb', 'study_dynamic_v8.glb'];
let totalRawBefore = 0;
let totalGzBefore = 0;
let totalRawAfter = 0;
let totalGzAfter = 0;

for (const name of models) {
  const filePath = path.join(PUB_MDL, name);
  const before = fileStats(filePath);
  totalRawBefore += before.raw;
  totalGzBefore += before.gz;

  const doc = await io.read(filePath);
  const uv1Before = countUv1Prims(doc);
  const nodeNamesBefore = new Set(doc.getRoot().listNodes().map((n) => n.getName()).filter(Boolean));

  let texSaved = 0;
  for (const tex of doc.getRoot().listTextures()) {
    const rawImg = tex.getImage();
    if (!rawImg || rawImg.byteLength < 1024) continue;
    const tName = tex.getName() || '';
    const keepNative = PRESERVE_NATIVE_SIZE_TEXTURES.has(tName);
    const maxDim = 512;
    const quality = keepNative ? 84 : 74;
    const orig = Buffer.from(rawImg);
    const meta = await sharp(orig).metadata();
    const needsResize = !keepNative && ((meta.width || 0) > maxDim || (meta.height || 0) > maxDim);
    const pipeline = sharp(orig);
    if (needsResize) {
      pipeline.resize({ width: maxDim, height: maxDim, fit: 'inside', withoutEnlargement: true });
    }
    const encoded = await pipeline.webp({ quality, effort: 5 }).toBuffer();
    if (encoded.byteLength < orig.byteLength) {
      texSaved += orig.byteLength - encoded.byteLength;
      tex.setImage(new Uint8Array(encoded));
      tex.setMimeType('image/webp');
    }
  }

  await doc.transform(
    dedup(),
    quantize({
      quantizePosition: 14,
      quantizeNormal: 10,
      quantizeTexcoord: 14,
    }),
    meshopt({ encoder: MeshoptEncoder, level: 'high' }),
  );

  const uv1After = countUv1Prims(doc);
  if (uv1After !== uv1Before) {
    throw new Error(`uv1 mismatch in ${name}: ${uv1Before} -> ${uv1After}`);
  }
  const nodeNamesAfter = new Set(doc.getRoot().listNodes().map((n) => n.getName()).filter(Boolean));
  for (const nm of nodeNamesBefore) {
    if (!nodeNamesAfter.has(nm)) {
      throw new Error(`Lost node name in ${name}: ${nm}`);
    }
  }

  await io.write(filePath, doc);
  const after = fileStats(filePath);
  totalRawAfter += after.raw;
  totalGzAfter += after.gz;
  console.log(
    `[OPT] ${name.padEnd(22)} raw ${(before.raw / 1024).toFixed(0)}→${(after.raw / 1024).toFixed(0)} KB | gz ${(before.gz / 1024).toFixed(0)}→${(after.gz / 1024).toFixed(0)} KB | texSaved ${(texSaved / 1024).toFixed(0)} KB | uv1=${uv1After}`,
  );
}

console.log(
  `[TOTAL] raw ${(totalRawBefore / 1024).toFixed(0)}→${(totalRawAfter / 1024).toFixed(0)} KB | gz ${(totalGzBefore / 1024).toFixed(0)}→${(totalGzAfter / 1024).toFixed(0)} KB (-${(((totalGzBefore - totalGzAfter) / totalGzBefore) * 100).toFixed(1)}%)`,
);
