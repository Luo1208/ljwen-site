/**
 * Minimal shared helpers for workspace CLI scripts (`scripts/*.mjs`).
 */
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function safeRealpath(targetPath) {
  if (typeof realpathSync.native === 'function') {
    try {
      return realpathSync.native(targetPath);
    } catch {
      // Fall through to realpathSync / path.resolve
    }
  }
  try {
    return realpathSync(targetPath);
  } catch {
    return path.resolve(targetPath);
  }
}

export function isExecutedDirectly(
  metaUrl,
  entryArg = process.argv[1],
  platform = process.platform,
) {
  if (!entryArg) return false;
  const foldCase = platform === 'win32' || platform === 'darwin';
  const entryPath = safeRealpath(entryArg);
  const modulePath = safeRealpath(fileURLToPath(metaUrl));
  return foldCase
    ? entryPath.toLowerCase() === modulePath.toLowerCase()
    : entryPath === modulePath;
}

export function runCliMain(
  metaUrl,
  mainFn,
  {
    entryArg = process.argv[1],
    logger = console,
    exit = (code) => process.exit(code),
  } = {},
) {
  if (!isExecutedDirectly(metaUrl, entryArg)) return undefined;

  const handleError = (err) => {
    logger.error(`[ERROR] ${err instanceof Error ? err.message : String(err)}`);
    exit(1);
  };

  try {
    const result = mainFn();
    if (result && typeof result.then === 'function') {
      return result.then(
        (resolved) => {
          if (typeof resolved === 'number') exit(resolved);
          return resolved;
        },
        handleError,
      );
    }
    if (typeof result === 'number') {
      exit(result);
    }
    return result;
  } catch (err) {
    handleError(err);
    return undefined;
  }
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
