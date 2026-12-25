#!/usr/bin/env node
/**
 * Safely link or unlink node_modules directories for isolated git worktrees.
 *
 * Uses NTFS junctions on Windows and directory symlinks on macOS/Linux.
 * Refuses to modify the primary workspace or overwrite/delete real directories.
 *
 * Usage:
 *   node scripts/worktree-deps.mjs --action Link
 *   node scripts/worktree-deps.mjs --action Unlink
 *   node scripts/worktree-deps.mjs --action Link --source-root /path/to/primary
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  symlinkSync,
  unlinkSync,
} from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { runCliMain, safeRealpath } from './cli-utils.mjs';

const DEFAULT_ROOT = path.resolve(import.meta.dirname, '..');

function normalizeAction(value) {
  const lower = String(value || '').trim().toLowerCase();
  if (lower === 'link') return 'Link';
  if (lower === 'unlink') return 'Unlink';
  throw new Error(`Invalid action '${value}'; expected 'Link' or 'Unlink'`);
}

export function parseWorktreeDepsArgs(argv) {
  const { values } = parseArgs({
    args: argv,
    strict: true,
    allowPositionals: false,
    options: {
      action: { type: 'string', short: 'a' },
      'source-root': { type: 'string', short: 's' },
    },
  });

  const action = values.action !== undefined ? normalizeAction(values.action) : 'Link';
  if (values['source-root'] !== undefined && !values['source-root'].trim()) {
    throw new Error('Missing value for --source-root');
  }
  const sourceRoot = values['source-root'] ?? '';

  return { action, sourceRoot };
}

export function parsePrimaryWorktreeFromPorcelain(stdout) {
  for (const rawLine of stdout.split(/\r?\n/)) {
    if (rawLine.startsWith('worktree ')) {
      const target = rawLine.slice('worktree '.length).trim();
      if (target) return target;
    }
  }
  throw new Error('Could not determine primary git worktree path.');
}

export function normalizePathForCompare(pathValue, platform = process.platform) {
  const resolved =
    platform === process.platform
      ? safeRealpath(pathValue)
      : platform === 'win32'
        ? path.win32.normalize(pathValue)
        : path.posix.normalize(pathValue);
  const trimmed = resolved.replace(/[\\/]+$/, '');
  return platform === 'win32' || platform === 'darwin' ? trimmed.toLowerCase() : trimmed;
}

function resolvePrimaryWorktree(currentRoot) {
  const stdout = execFileSync('git', ['-C', currentRoot, 'worktree', 'list', '--porcelain'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return parsePrimaryWorktreeFromPorcelain(stdout);
}

function lstatOrNull(targetPath) {
  try {
    return lstatSync(targetPath);
  } catch (err) {
    if (err && err.code === 'ENOENT') return null;
    throw err;
  }
}

export function runWorktreeDeps({
  action = 'Link',
  currentRoot = DEFAULT_ROOT,
  sourceRoot = '',
  logger = console,
} = {}) {
  const normalizedAction = normalizeAction(action);
  const resolvedCurrent = path.resolve(currentRoot);
  const resolvedSource = path.resolve(sourceRoot || resolvePrimaryWorktree(resolvedCurrent));

  if (!existsSync(resolvedSource)) {
    throw new Error(`Source root does not exist: ${resolvedSource}`);
  }

  if (normalizePathForCompare(resolvedCurrent) === normalizePathForCompare(resolvedSource)) {
    throw new Error(`Refusing to modify node_modules on the primary workspace: ${resolvedCurrent}`);
  }

  const relativeTargets = ['main/node_modules'];
  const subsitesRoot = path.join(resolvedSource, 'subsites');
  if (existsSync(subsitesRoot)) {
    const subsiteNames = readdirSync(subsitesRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b));
    for (const name of subsiteNames) {
      if (existsSync(path.join(subsitesRoot, name, 'node_modules'))) {
        relativeTargets.push(`subsites/${name}/node_modules`);
      }
    }
  }

  const linked = [];
  const unlinked = [];
  const skipped = [];

  for (const rel of relativeTargets) {
    const src = path.join(resolvedSource, ...rel.split('/'));
    const dst = path.join(resolvedCurrent, ...rel.split('/'));

    if (normalizedAction === 'Link') {
      if (!existsSync(src)) {
        logger.warn(`[WARN] Source missing, skipping: ${src}`);
        skipped.push(rel);
        continue;
      }

      const existing = lstatOrNull(dst);
      if (existing) {
        if (existing.isSymbolicLink()) {
          logger.log(`[SKIP] Link already exists: ${rel}`);
          skipped.push(rel);
          continue;
        }
        throw new Error(`Real directory already exists at ${dst}; refusing to overwrite.`);
      }

      mkdirSync(path.dirname(dst), { recursive: true });
      const linkType = process.platform === 'win32' ? 'junction' : 'dir';
      symlinkSync(src, dst, linkType);
      logger.log(`[LINKED] ${rel} -> ${src}`);
      linked.push(rel);
    } else {
      const existing = lstatOrNull(dst);
      if (!existing) {
        logger.log(`[SKIP] Not present: ${rel}`);
        skipped.push(rel);
        continue;
      }
      if (!existing.isSymbolicLink()) {
        throw new Error(`Refusing to remove non-symlink directory: ${dst}`);
      }
      unlinkSync(dst);
      logger.log(`[UNLINKED] ${rel}`);
      unlinked.push(rel);
    }
  }

  return { linked, unlinked, skipped };
}

runCliMain(import.meta.url, () => {
  runWorktreeDeps(parseWorktreeDepsArgs(process.argv.slice(2)));
});
