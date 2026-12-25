#!/usr/bin/env node
/**
 * Start local dev server for main site or a specific subsite.
 *
 * Usage:
 *   node scripts/dev.mjs
 *   node scripts/dev.mjs --target xinggui
 *   node scripts/dev.mjs xinggui
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT = path.resolve(import.meta.dirname, '..');

export function parseDevArgs(argv) {
  let target = 'main';
  let positionalSeen = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--target' || arg === '-t') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        throw new Error(`Missing value for ${arg}`);
      }
      target = next;
      i++;
    } else if (arg.startsWith('--target=')) {
      const value = arg.slice('--target='.length);
      if (!value) throw new Error('Missing value for --target');
      target = value;
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown argument for dev.mjs: ${arg}`);
    } else if (!positionalSeen) {
      target = arg;
      positionalSeen = true;
    } else {
      throw new Error(`Unexpected extra argument for dev.mjs: ${arg}`);
    }
  }

  return { target };
}

export function resolveDevTargetDir(rootDir, target = 'main') {
  const trimmed = String(target || '').trim();
  if (
    !trimmed ||
    trimmed === '.' ||
    trimmed === '..' ||
    trimmed.includes('/') ||
    trimmed.includes('\\')
  ) {
    throw new Error(`Invalid target name: ${target}`);
  }

  const dir = trimmed === 'main' ? path.join(rootDir, 'main') : path.join(rootDir, 'subsites', trimmed);
  if (!existsSync(path.join(dir, 'package.json'))) {
    throw new Error(`Target '${trimmed}' not found at ${dir}`);
  }
  return dir;
}

export function runDev({ rootDir = DEFAULT_ROOT, target = 'main' } = {}) {
  const dir = resolveDevTargetDir(rootDir, target);
  const result =
    process.platform === 'win32'
      ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npm', 'run', 'dev'], {
          cwd: dir,
          stdio: 'inherit',
        })
      : spawnSync('npm', ['run', 'dev'], {
          cwd: dir,
          stdio: 'inherit',
        });

  if (result.error) {
    throw result.error;
  }
  return result.status ?? 0;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const code = runDev(parseDevArgs(process.argv.slice(2)));
    process.exit(code);
  } catch (err) {
    console.error(`[ERROR] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
