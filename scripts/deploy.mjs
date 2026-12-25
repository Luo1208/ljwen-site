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
import { fileURLToPath } from 'node:url';

import { runBuildAll } from './build-all.mjs';

const DEFAULT_ROOT = path.resolve(import.meta.dirname, '..');

export function parseDeployArgs(argv) {
  let skipBuild = false;
  let dryRun = false;

  for (const arg of argv) {
    if (arg === '--skip-build') {
      skipBuild = true;
    } else if (arg === '--dry-run') {
      dryRun = true;
    } else {
      throw new Error(`Unknown argument for deploy.mjs: ${arg}`);
    }
  }

  return { skipBuild, dryRun };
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
  baseEnv = process.env,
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
  const env = { ...baseEnv, COPYFILE_DISABLE: '1' };
  return { command, args, env };
}

export function findForbiddenArchiveEntries(entries) {
  return entries.filter((entry) => {
    const normalized = entry.replaceAll('\\', '/').replace(/\/+$/, '');
    const segments = normalized.split('/').filter(Boolean);
    return segments.some((seg) => seg === '.DS_Store' || seg.startsWith('._'));
  });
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

  const listOutput = execFileSync(spec.command, ['-tzf', archivePath], {
    env: spec.env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const entries = listOutput
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const forbiddenEntries = findForbiddenArchiveEntries(entries);
  if (forbiddenEntries.length > 0) {
    throw new Error(
      `Archive contains forbidden macOS metadata entries: ${forbiddenEntries.slice(0, 10).join(', ')}`,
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
  };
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
    const res = await fetchImpl(endpoint, { redirect: 'follow' });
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
      `[OK] Packed ${tarMb} MB (${packed.entryCount} entries, 0 AppleDouble/.DS_Store files) -> ${tmpTar}`,
    );

    if (dryRun) {
      logger.log(
        `[DRY-RUN] Verified clean archive; would upload and extract inside ${sshHost}:${remoteDir} (preserving bind-mount inode, never touching Caddyfile).`,
      );
      return {
        dryRun: true,
        vinylCount,
        archivePath: tmpTar,
        archiveSizeBytes: packed.sizeBytes,
        archiveEntryCount: packed.entryCount,
        forbiddenEntries: packed.forbiddenEntries,
        sshHost,
        remoteDir,
      };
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
    return {
      dryRun: false,
      vinylCount,
      archivePath: tmpTar,
      archiveSizeBytes: packed.sizeBytes,
      archiveEntryCount: packed.entryCount,
      forbiddenEntries: packed.forbiddenEntries,
      sshHost,
      remoteDir,
    };
  } finally {
    rmSync(tmpTar, { force: true });
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runDeploy(parseDeployArgs(process.argv.slice(2))).catch((err) => {
    console.error(`[ERROR] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
