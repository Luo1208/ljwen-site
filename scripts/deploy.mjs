#!/usr/bin/env node
/**
 * Safely deploy built static output (main/dist/) to the remote static directory
 * configured in local gitignored `.env.deploy`, without touching Caddyfile or
 * breaking Docker bind-mount inodes.
 *
 * Usage:
 *   node scripts/deploy.mjs
 *   node scripts/deploy.mjs --skip-build
 *   node scripts/deploy.mjs --dry-run
 *   node scripts/deploy.mjs --skip-build --dry-run
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { gunzipSync } from 'node:zlib';

import { runBuildAll } from './build-all.mjs';
import { runCliMain } from './cli-utils.mjs';

const DEFAULT_ROOT = path.resolve(import.meta.dirname, '..');
const TAR_BLOCK_SIZE = 512;
const LIVE_VERIFY_TIMEOUT_MS = 15_000;

export function parseDeployArgs(argv) {
  const { values } = parseArgs({
    args: argv,
    strict: true,
    allowPositionals: false,
    options: {
      'skip-build': { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
    },
  });

  return {
    skipBuild: values['skip-build'],
    dryRun: values['dry-run'],
  };
}

export function parseEnvDeploy(text) {
  const cfg = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    const value = line.slice(eqIndex + 1).trim();
    if (key) cfg[key] = value;
  }

  const sshHost = cfg.DEPLOY_SSH_HOST || '';
  const remoteDir = cfg.DEPLOY_REMOTE_DIR || '';
  const publicUrl = cfg.DEPLOY_PUBLIC_URL || '';

  if (!sshHost || !remoteDir) {
    throw new Error('DEPLOY_SSH_HOST and DEPLOY_REMOTE_DIR must be set in .env.deploy');
  }

  return { sshHost, remoteDir, publicUrl };
}

export function buildTarPackSpec({
  distDir,
  archivePath,
  platform = process.platform,
}) {
  const isDarwin = platform === 'darwin';
  const command = isDarwin ? '/usr/bin/tar' : 'tar';
  const args = [
    ...(isDarwin ? ['--no-mac-metadata'] : []),
    '--no-xattrs',
    '--exclude=.DS_Store',
    '--exclude=._*',
    '-czf',
    archivePath,
    '-C',
    distDir,
    '.',
  ];
  const env = { ...process.env, COPYFILE_DISABLE: '1' };
  return { command, args, env };
}

export function findForbiddenArchiveEntries(entries) {
  return entries.filter((entry) => {
    const normalized = entry.replaceAll('\\', '/').replace(/\/+$/, '');
    const segments = normalized.split('/').filter(Boolean);
    return segments.some((seg) => seg === '.DS_Store' || seg.startsWith('._'));
  });
}

export function findForbiddenPaxKeys(paxKeys) {
  return paxKeys.filter(
    (key) => key.includes('SCHILY.xattr') || key.includes('LIBARCHIVE.xattr'),
  );
}

function readCString(buf, start, length) {
  const end = Math.min(start + length, buf.length);
  const nulIdx = buf.indexOf(0, start);
  const sliceEnd = nulIdx !== -1 && nulIdx < end ? nulIdx : end;
  return buf.subarray(start, sliceEnd).toString('utf8');
}

function isZeroBlock(buf, offset) {
  for (let i = 0; i < TAR_BLOCK_SIZE; i++) {
    if (buf[offset + i] !== 0) return false;
  }
  return true;
}

function verifyTarChecksum(header) {
  const storedStr = readCString(header, 148, 8).trim();
  const stored = Number.parseInt(storedStr, 8);
  if (!Number.isFinite(stored)) {
    throw new Error(`Invalid tar header checksum: '${storedStr}'`);
  }
  let unsignedSum = 0;
  let signedSum = 0;
  for (let i = 0; i < TAR_BLOCK_SIZE; i++) {
    const byte = i >= 148 && i < 156 ? 0x20 : header[i];
    unsignedSum += byte;
    signedSum += byte < 128 ? byte : byte - 256;
  }
  if (stored !== unsignedSum && stored !== signedSum) {
    throw new Error(`Tar header checksum mismatch (stored=${stored}, computed=${unsignedSum})`);
  }
}

function parseTarSize(header) {
  const first = header[124];
  if ((first & 0x80) !== 0) {
    let size = first & 0x7f;
    for (let i = 125; i < 136; i++) {
      size = size * 256 + header[i];
    }
    if (!Number.isSafeInteger(size) || size < 0) {
      throw new Error('Invalid tar entry base-256 size');
    }
    return size;
  }
  const raw = readCString(header, 124, 12).trim();
  if (!raw) return 0;
  if (!/^[0-7]+$/.test(raw)) {
    throw new Error(`Invalid tar entry octal size: '${raw}'`);
  }
  return Number.parseInt(raw, 8);
}

function parsePaxRecords(buf) {
  const records = [];
  let offset = 0;
  while (offset < buf.length) {
    if (buf[offset] === 0) break;
    const spaceIdx = buf.indexOf(0x20, offset);
    if (spaceIdx === -1) {
      throw new Error('Malformed PAX header: missing space delimiter');
    }
    const lenStr = buf.subarray(offset, spaceIdx).toString('ascii');
    if (!/^\d+$/.test(lenStr)) {
      throw new Error(`Malformed PAX header: invalid record length '${lenStr}'`);
    }
    const recordLen = Number.parseInt(lenStr, 10);
    if (
      !Number.isInteger(recordLen) ||
      recordLen <= spaceIdx - offset ||
      offset + recordLen > buf.length
    ) {
      throw new Error(`Malformed PAX header: invalid record length '${lenStr}'`);
    }
    const recordEnd = offset + recordLen;
    const payloadEnd = buf[recordEnd - 1] === 0x0a ? recordEnd - 1 : recordEnd;
    const eqIdx = buf.indexOf(0x3d, spaceIdx + 1);
    if (eqIdx === -1 || eqIdx >= payloadEnd) {
      throw new Error('Malformed PAX header: missing key=value separator');
    }
    const key = buf.subarray(spaceIdx + 1, eqIdx).toString('utf8');
    const value = buf.subarray(eqIdx + 1, payloadEnd).toString('utf8');
    records.push({ key, value });
    offset = recordEnd;
  }
  return records;
}

function parseTarArchive(tarBuffer) {
  const entries = [];
  const paxKeys = [];
  let offset = 0;
  let pendingGnuLongName = null;
  let pendingPaxPath = null;
  let pendingPaxSize = null;
  let globalPaxPath = null;

  while (offset < tarBuffer.length) {
    if (offset + TAR_BLOCK_SIZE > tarBuffer.length) {
      throw new Error('Truncated tar archive header');
    }
    if (isZeroBlock(tarBuffer, offset)) {
      break;
    }

    const header = tarBuffer.subarray(offset, offset + TAR_BLOCK_SIZE);
    verifyTarChecksum(header);

    const typeflag = String.fromCharCode(header[156]);
    const isMeta =
      typeflag === 'L' || typeflag === 'K' || typeflag === 'x' || typeflag === 'X' || typeflag === 'g';
    const headerSize = parseTarSize(header);
    const entrySize = !isMeta && pendingPaxSize !== null ? pendingPaxSize : headerSize;
    const dataStart = offset + TAR_BLOCK_SIZE;
    const dataEnd = dataStart + entrySize;

    if (dataEnd > tarBuffer.length) {
      throw new Error('Truncated tar archive: entry data exceeds buffer length');
    }

    const paddedDataBytes = Math.ceil(entrySize / TAR_BLOCK_SIZE) * TAR_BLOCK_SIZE;
    offset = dataStart + paddedDataBytes;

    if (typeflag === 'L') {
      pendingGnuLongName = readCString(tarBuffer, dataStart, entrySize);
      continue;
    }
    if (typeflag === 'K') {
      continue;
    }
    if (typeflag === 'x' || typeflag === 'X') {
      const records = parsePaxRecords(tarBuffer.subarray(dataStart, dataEnd));
      for (const { key, value } of records) {
        paxKeys.push(key);
        if (key === 'path') {
          pendingPaxPath = value;
        } else if (key === 'size' && /^\d+$/.test(value)) {
          const parsedSize = Number.parseInt(value, 10);
          if (Number.isSafeInteger(parsedSize) && parsedSize >= 0) {
            pendingPaxSize = parsedSize;
          }
        }
      }
      continue;
    }
    if (typeflag === 'g') {
      const records = parsePaxRecords(tarBuffer.subarray(dataStart, dataEnd));
      for (const { key, value } of records) {
        paxKeys.push(key);
        if (key === 'path') {
          globalPaxPath = value;
        }
      }
      continue;
    }

    const name = readCString(header, 0, 100);
    const magic = header.subarray(257, 263).toString('latin1');
    const prefix = magic === 'ustar\0' ? readCString(header, 345, 155) : '';
    const ustarPath = prefix ? `${prefix.replace(/\/+$/, '')}/${name}` : name;

    const entryPath = pendingPaxPath ?? pendingGnuLongName ?? globalPaxPath ?? ustarPath;
    pendingPaxPath = null;
    pendingPaxSize = null;
    pendingGnuLongName = null;

    if (entryPath) {
      entries.push(entryPath);
    }
  }

  return { entries, paxKeys };
}

export function listTarGzEntries(archivePath) {
  const tarBuffer = gunzipSync(readFileSync(archivePath));
  return parseTarArchive(tarBuffer).entries;
}

export function inspectTarGzArchive(archivePath) {
  const tarBuffer = gunzipSync(readFileSync(archivePath));
  const { entries, paxKeys } = parseTarArchive(tarBuffer);

  const forbiddenEntries = findForbiddenArchiveEntries(entries);
  if (forbiddenEntries.length > 0) {
    throw new Error(
      `Archive contains forbidden macOS metadata entries: ${forbiddenEntries.slice(0, 10).join(', ')}`,
    );
  }

  const forbiddenPaxKeys = findForbiddenPaxKeys(paxKeys);
  if (forbiddenPaxKeys.length > 0) {
    throw new Error(
      `Archive contains forbidden PAX extended attribute headers: ${forbiddenPaxKeys.slice(0, 10).join(', ')}`,
    );
  }

  if (!entries.some((entry) => /(?:^|\/)index\.html$/.test(entry.replaceAll('\\', '/')))) {
    throw new Error('Packed archive is missing index.html');
  }

  const sizeBytes = statSync(archivePath).size;
  return {
    archivePath,
    sizeBytes,
    entryCount: entries.length,
    entries,
    forbiddenEntries,
    forbiddenPaxKeys,
  };
}

export function packAndInspectDistArchive({
  distDir,
  archivePath,
  platform = process.platform,
}) {
  const spec = buildTarPackSpec({ distDir, archivePath, platform });
  execFileSync(spec.command, spec.args, {
    env: spec.env,
    stdio: 'pipe',
  });
  return inspectTarGzArchive(archivePath);
}

export function shellQuoteSingle(value) {
  return `'${String(value).replaceAll("'", "'\\''")}'`;
}

export async function verifyLiveEndpoints(
  publicUrl,
  { fetchImpl = globalThis.fetch, logger = console } = {},
) {
  const base = publicUrl.replace(/\/+$/, '');
  for (const endpoint of [`${base}/`, `${base}/about/`, `${base}/xinggui/`]) {
    const res = await fetchImpl(endpoint, {
      redirect: 'manual',
      signal: AbortSignal.timeout(LIVE_VERIFY_TIMEOUT_MS),
    });
    if (res.status !== 200) {
      throw new Error(`Live verification failed for ${endpoint} (HTTP ${res.status})`);
    }
    logger.log(`[PASS] ${endpoint} -> HTTP ${res.status}`);
  }
}

function formatStamp(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    '-',
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
  ].join('');
}

function countVinylTracks(distDir) {
  const vinylDir = path.join(distDir, 'audio', 'vinyl');
  if (!existsSync(vinylDir)) return 0;
  return readdirSync(vinylDir).filter((name) => name.toLowerCase().endsWith('.mp3')).length;
}

function defaultRunRemoteCommand(cmd, args) {
  execFileSync(cmd, args, { stdio: 'inherit' });
}

export async function runDeploy({
  rootDir = DEFAULT_ROOT,
  tempDir = os.tmpdir(),
  skipBuild = false,
  dryRun = false,
  platform = process.platform,
  runBuild = () => runBuildAll({ rootDir }),
  runRemoteCommand = defaultRunRemoteCommand,
  fetchImpl = globalThis.fetch,
  logger = console,
} = {}) {
  const envFile = path.join(rootDir, '.env.deploy');
  if (!existsSync(envFile)) {
    throw new Error(
      'Missing .env.deploy! Copy .env.deploy.example to .env.deploy and fill in your SSH alias.',
    );
  }

  const { sshHost, remoteDir, publicUrl } = parseEnvDeploy(readFileSync(envFile, 'utf8'));

  if (!skipBuild) {
    runBuild();
  }

  const distDir = path.join(rootDir, 'main', 'dist');
  if (!existsSync(path.join(distDir, 'index.html'))) {
    throw new Error('main/dist/index.html missing. Run node scripts/build-all.mjs first.');
  }

  const vinylCount = countVinylTracks(distDir);
  logger.log(`[INFO] Packaged vinyl tracks in dist: ${vinylCount} MP3 file(s)`);

  const stamp = formatStamp();
  const archiveName = `ljwen-dist-${stamp}.tar.gz`;
  const tmpTar = path.join(tempDir, archiveName);
  const remoteTar = `/tmp/${archiveName}`;

  try {
    logger.log('=== 1. Packing & verifying main/dist/ ===');
    const packed = packAndInspectDistArchive({ distDir, archivePath: tmpTar, platform });
    const tarMb = (packed.sizeBytes / (1024 * 1024)).toFixed(2);
    logger.log(
      `[OK] Packed ${tarMb} MB (${packed.entryCount} entries, 0 AppleDouble/.DS_Store/xattr headers) -> ${tmpTar}`,
    );

    const summary = {
      dryRun,
      vinylCount,
      archivePath: tmpTar,
      archiveSizeBytes: packed.sizeBytes,
      archiveEntryCount: packed.entryCount,
      forbiddenEntries: packed.forbiddenEntries,
      forbiddenPaxKeys: packed.forbiddenPaxKeys,
      sshHost,
      remoteDir,
    };

    if (dryRun) {
      logger.log(
        `[DRY-RUN] Verified clean archive; would upload and extract inside ${sshHost}:${remoteDir} (preserving bind-mount inode, never touching Caddyfile).`,
      );
      return summary;
    }

    logger.log(`=== 2. Uploading archive to ${sshHost} ===`);
    runRemoteCommand('scp', [tmpTar, `${sshHost}:${remoteTar}`]);

    logger.log('=== 3. Updating remote static directory in-place (preserving mount inode) ===');
    const qRemoteDir = shellQuoteSingle(remoteDir);
    const qRemoteTar = shellQuoteSingle(remoteTar);
    const remoteCmd = [
      'set -e',
      `test -d ${qRemoteDir}`,
      `find ${qRemoteDir} -mindepth 1 -maxdepth 1 -exec rm -rf {} +`,
      `tar -xzf ${qRemoteTar} -C ${qRemoteDir}`,
      `rm -f ${qRemoteTar}`,
      `ls -la ${qRemoteDir} | head -n 12`,
    ].join('; ');
    runRemoteCommand('ssh', [sshHost, remoteCmd]);

    if (publicUrl) {
      logger.log('=== 4. Verifying live endpoints ===');
      await verifyLiveEndpoints(publicUrl, { fetchImpl, logger });
    }

    logger.log('\n[DEPLOY COMPLETE] Static site updated cleanly (Caddyfile untouched).');
    return summary;
  } finally {
    rmSync(tmpTar, { force: true });
  }
}

runCliMain(import.meta.url, () => runDeploy(parseDeployArgs(process.argv.slice(2))));
