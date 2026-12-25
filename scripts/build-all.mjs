#!/usr/bin/env node
/**
 * Build all independent subsites under subsites/*, mirror each cleanly into
 * main/public/<slug>/, build main/, and run deterministic guardrails.
 *
 * Usage:
 *   node scripts/build-all.mjs
 *   node scripts/build-all.mjs --skip-subsites
 *   node scripts/build-all.mjs --skip-guardrails
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT = path.resolve(import.meta.dirname, '..');

export function parseBuildAllArgs(argv) {
  let skipSubsites = false;
  let skipGuardrails = false;

  for (const arg of argv) {
    if (arg === '--skip-subsites') {
      skipSubsites = true;
    } else if (arg === '--skip-guardrails') {
      skipGuardrails = true;
    } else {
      throw new Error(`Unknown argument for build-all.mjs: ${arg}`);
    }
  }

  return { skipSubsites, skipGuardrails };
}

export function discoverSubsites(subsitesRoot) {
  if (!existsSync(subsitesRoot)) return [];
  return readdirSync(subsitesRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({
      name: entry.name,
      dir: path.join(subsitesRoot, entry.name),
    }))
    .filter((sub) => existsSync(path.join(sub.dir, 'package.json')))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function mirrorDirectory(srcDir, targetDir) {
  if (!existsSync(srcDir)) {
    throw new Error(`Mirror source directory missing: ${srcDir}`);
  }
  rmSync(targetDir, { recursive: true, force: true });
  mkdirSync(targetDir, { recursive: true });
  cpSync(srcDir, targetDir, { recursive: true });
}

function defaultRunCommand(cmd, args, options) {
  if (process.platform === 'win32' && cmd === 'npm') {
    execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npm', ...args], {
      stdio: 'inherit',
      ...options,
    });
    return;
  }
  execFileSync(cmd, args, {
    stdio: 'inherit',
    ...options,
  });
}

export function runBuildAll({
  rootDir = DEFAULT_ROOT,
  skipSubsites = false,
  skipGuardrails = false,
  runCommand = defaultRunCommand,
  logger = console,
} = {}) {
  const mainDir = path.join(rootDir, 'main');
  const subsitesRoot = path.join(rootDir, 'subsites');

  if (!skipSubsites) {
    const subsites = discoverSubsites(subsitesRoot);
    for (const sub of subsites) {
      logger.log(`\n=== Building subsite: ${sub.name} ===`);
      runCommand('npm', ['run', 'build'], { cwd: sub.dir });

      const subDist = path.join(sub.dir, 'dist');
      const targetMirror = path.join(mainDir, 'public', sub.name);
      mirrorDirectory(subDist, targetMirror);
      logger.log(`[OK] Mirrored subsites/${sub.name}/dist -> main/public/${sub.name}/`);
    }
  }

  logger.log('\n=== Building main site (空想阁 · LJWen) ===');
  runCommand('npm', ['run', 'build'], { cwd: mainDir });

  logger.log('\n=== Running Node unit tests & guardrails ===');
  const guardrailScript = path.join(rootDir, 'scripts', 'check_guardrails.mjs');
  const guardrailFlag = skipGuardrails ? '--tests-only' : '--with-tests';
  runCommand(process.execPath, [guardrailScript, guardrailFlag], { cwd: rootDir });

  logger.log('\n[DONE] Full workspace build succeeded -> main/dist/');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    runBuildAll(parseBuildAllArgs(process.argv.slice(2)));
  } catch (err) {
    console.error(`[ERROR] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
