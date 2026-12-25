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
import { parseArgs } from 'node:util';

import { buildNpmInvocation, runCliMain } from './cli-utils.mjs';

const DEFAULT_ROOT = path.resolve(import.meta.dirname, '..');

export function parseDevArgs(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    strict: true,
    allowPositionals: true,
    options: {
      target: { type: 'string', short: 't' },
    },
  });

  if (values.target !== undefined && !values.target.trim()) {
    throw new Error('Missing value for --target');
  }
  if (values.target !== undefined && positionals.length > 0) {
    throw new Error(`Unexpected extra argument for dev.mjs: ${positionals[0]}`);
  }
  if (positionals.length > 1) {
    throw new Error(`Unexpected extra argument for dev.mjs: ${positionals[1]}`);
  }

  return { target: values.target ?? positionals[0] ?? 'main' };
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
  const inv = buildNpmInvocation(['run', 'dev']);
  const result = spawnSync(inv.command, inv.args, {
    cwd: dir,
    stdio: 'inherit',
  });

  if (result.error) {
    throw result.error;
  }
  return result.status ?? 0;
}

runCliMain(import.meta.url, () => runDev(parseDevArgs(process.argv.slice(2))));
