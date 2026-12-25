/**
 * Minimal shared helpers for workspace CLI scripts (`scripts/*.mjs`).
 */
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function safeRealpath(targetPath) {
  try {
    return realpathSync(targetPath);
  } catch {
    return path.resolve(targetPath);
  }
}

export function isExecutedDirectly(metaUrl, entryArg = process.argv[1]) {
  if (!entryArg) return false;
  return safeRealpath(entryArg) === safeRealpath(fileURLToPath(metaUrl));
}

export function buildNpmInvocation(
  npmArgs,
  { platform = process.platform, comSpec = process.env.ComSpec || 'cmd.exe' } = {},
) {
  if (platform === 'win32') {
    return {
      command: comSpec,
      args: ['/d', '/s', '/c', 'npm', ...npmArgs],
    };
  }
  return {
    command: 'npm',
    args: npmArgs,
  };
}
