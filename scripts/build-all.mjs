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
import { parseArgs } from 'node:util';

import { buildNpmInvocation, runCliMain } from './cli-utils.mjs';

const DEFAULT_ROOT = path.resolve(import.meta.dirname, '..');

export function parseBuildAllArgs(argv) {
  const { values } = parseArgs({
    args: argv,
    strict: true,
    allowPositionals: false,
    options: {
      'skip-subsites': { type: 'boolean', default: false },
      'skip-guardrails': { type: 'boolean', default: false },
    },
  });

  return {
    skipSubsites: values['skip-subsites'],
    skipGuardrails: values['skip-guardrails'],
  };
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
  if (cmd === 'npm') {
    const inv = buildNpmInvocation(args);
    execFileSync(inv.command, inv.args, {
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

runCliMain(import.meta.url, () => {
  runBuildAll(parseBuildAllArgs(process.argv.slice(2)));
});
