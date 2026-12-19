/**
 * Safe GLB optimizer for 空想阁 · LJWen V2 (`main/public/models/study_*_v8.glb`):
 * - Resizes oversized secondary/normal/ARM textures conservatively (512px max)
 *   while preserving crisp hero focal textures (768px max, WebP q78).
 * - Deduplicates accessors/textures, preserves ALL `TEXCOORD_1` (`uv1`) attributes,
 *   node names, and mesh names, and re-packs with quantize + EXT_meshopt_compression.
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

const HERO_TEXTURES = new Set([
  'hero_4books_v7_atlas',
  'starry_night_v12_albedo',
  'hero_vingegaard',
  'poster_gta6_leonida',
  'cat_tabby_v8_albedo',
  'shelf_books_atlas',
  'ball_trionda_2026_albedo',
  'taped_poster_v2_albedo',
  'sticky_note_v2',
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
    const isHero = HERO_TEXTURES.has(tName);
    const maxDim = isHero ? 768 : 512;
    const quality = isHero ? 78 : 72;
    const orig = Buffer.from(rawImg);
    const meta = await sharp(orig).metadata();
    const needsResize = (meta.width || 0) > maxDim || (meta.height || 0) > maxDim;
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
      quantizePosition: 12,
      quantizeNormal: 8,
      quantizeTexcoord: 12,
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
