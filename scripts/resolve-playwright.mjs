// Zero-dependency Playwright loader shared by main/ and subsites/* verifiers.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import { buildNpmInvocation } from './cli-utils.mjs';

const require = createRequire(import.meta.url);

function tryRequire(target) {
  try {
    return require(target);
  } catch {
    return null;
  }
}

export function loadPlaywright() {
  const envPath = process.env.PLAYWRIGHT_PATH?.trim();
  if (envPath) {
    return require(envPath);
  }

  const direct = tryRequire('playwright');
  if (direct) return direct;

  const execSiblingCandidates = [
    path.join(path.dirname(process.execPath), 'node_modules', '@playwright', 'cli', 'node_modules', 'playwright'),
    path.join(path.dirname(process.execPath), 'node_modules', 'playwright'),
  ];
  for (const candidate of execSiblingCandidates) {
    if (existsSync(candidate)) {
      const mod = tryRequire(candidate);
      if (mod) return mod;
    }
  }

  try {
    const inv = buildNpmInvocation(['root', '-g']);
    const globalRoot = execFileSync(inv.command, inv.args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (globalRoot) {
      for (const candidate of [
        path.join(globalRoot, '@playwright', 'cli', 'node_modules', 'playwright'),
        path.join(globalRoot, 'playwright'),
      ]) {
        if (existsSync(candidate)) {
          const mod = tryRequire(candidate);
          if (mod) return mod;
        }
      }
    }
  } catch {
    // Fall through to descriptive error below.
  }

  throw new Error(
    'Unable to resolve Playwright. Set PLAYWRIGHT_PATH or install @playwright/cli / playwright.',
  );
}
