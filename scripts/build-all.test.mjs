import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

import {
  discoverSubsites,
  mirrorDirectory,
  parseBuildAllArgs,
  runBuildAll,
} from './build-all.mjs';

function makeTempDir(prefix) {
  return mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('scripts/build-all.mjs', () => {
  it('parses --skip-subsites and --skip-guardrails flags and rejects unknown options or positionals', () => {
    assert.deepEqual(parseBuildAllArgs([]), {
      skipSubsites: false,
      skipGuardrails: false,
    });
    assert.deepEqual(parseBuildAllArgs(['--skip-subsites', '--skip-guardrails']), {
      skipSubsites: true,
      skipGuardrails: true,
    });
    assert.throws(() => parseBuildAllArgs(['--bogus']), /Unknown option/i);
    assert.throws(() => parseBuildAllArgs(['extra-positional']), /Unexpected argument/i);
  });

  it('handles CLI parse errors cleanly via runCliMain without an unhandled stack trace', () => {
    const scriptPath = path.join(import.meta.dirname, 'build-all.mjs');
    const res = spawnSync(process.execPath, [scriptPath, '--bogus'], { encoding: 'utf8' });
    assert.equal(res.status, 1);
    assert.match(res.stderr, /^\[ERROR\] /);
    assert.doesNotMatch(res.stderr, /^\s+at /m);
  });

  it('discovers only subsite directories containing package.json in deterministic order', () => {
    const tmp = makeTempDir('ljwen-build-discover-');
    try {
      mkdirSync(path.join(tmp, 'zeta'), { recursive: true });
      writeFileSync(path.join(tmp, 'zeta', 'package.json'), '{}');
      mkdirSync(path.join(tmp, 'alpha'), { recursive: true });
      writeFileSync(path.join(tmp, 'alpha', 'package.json'), '{}');
      mkdirSync(path.join(tmp, 'empty-dir'), { recursive: true });
      writeFileSync(path.join(tmp, 'README.md'), 'ignore file');

      const found = discoverSubsites(tmp);
      assert.deepEqual(
        found.map((s) => s.name),
        ['alpha', 'zeta'],
      );
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('mirrorDirectory cleanly replaces target directory and removes stale files', () => {
    const tmp = makeTempDir('ljwen-build-mirror-');
    try {
      const src = path.join(tmp, 'src');
      const dst = path.join(tmp, 'dst');
      mkdirSync(path.join(src, 'assets'), { recursive: true });
      writeFileSync(path.join(src, 'index.html'), '<h1>fresh</h1>');
      writeFileSync(path.join(src, 'assets', 'app.js'), 'console.log(1);');

      mkdirSync(path.join(dst, 'assets'), { recursive: true });
      writeFileSync(path.join(dst, 'stale.txt'), 'must be removed');
      writeFileSync(path.join(dst, 'assets', 'old.js'), 'stale');

      mirrorDirectory(src, dst);

      assert.equal(existsSync(path.join(dst, 'stale.txt')), false);
      assert.equal(existsSync(path.join(dst, 'assets', 'old.js')), false);
      assert.equal(readFileSync(path.join(dst, 'index.html'), 'utf8'), '<h1>fresh</h1>');
      assert.equal(readFileSync(path.join(dst, 'assets', 'app.js'), 'utf8'), 'console.log(1);');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('runBuildAll builds subsites, mirrors dist into main/public/<slug>, builds main, and runs guardrails', () => {
    const tmp = makeTempDir('ljwen-build-run-');
    try {
      const subDir = path.join(tmp, 'subsites', 'xinggui');
      const mainDir = path.join(tmp, 'main');
      mkdirSync(subDir, { recursive: true });
      mkdirSync(path.join(mainDir, 'public', 'xinggui'), { recursive: true });
      writeFileSync(path.join(subDir, 'package.json'), '{"name":"xinggui"}');
      writeFileSync(path.join(mainDir, 'package.json'), '{"name":"main"}');
      writeFileSync(path.join(mainDir, 'public', 'xinggui', 'stale.html'), 'old');

      const calls = [];
      const runner = (cmd, args, opts) => {
        calls.push({ cmd, args, cwd: opts.cwd });
        if (cmd === 'npm' && opts.cwd === subDir) {
          mkdirSync(path.join(subDir, 'dist'), { recursive: true });
          writeFileSync(path.join(subDir, 'dist', 'index.html'), '<main>xinggui</main>');
        }
      };

      runBuildAll({ rootDir: tmp, runCommand: runner, logger: { log() {} } });

      assert.equal(calls.length, 3);
      assert.deepEqual(calls[0], { cmd: 'npm', args: ['run', 'build'], cwd: subDir });
      assert.deepEqual(calls[1], { cmd: 'npm', args: ['run', 'build'], cwd: mainDir });
      assert.equal(calls[2].cmd, process.execPath);
      assert.deepEqual(calls[2].args, [
        path.join(tmp, 'scripts', 'check_guardrails.mjs'),
        '--with-tests',
      ]);
      assert.equal(existsSync(path.join(mainDir, 'public', 'xinggui', 'stale.html')), false);
      assert.equal(
        readFileSync(path.join(mainDir, 'public', 'xinggui', 'index.html'), 'utf8'),
        '<main>xinggui</main>',
      );
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('runBuildAll honors skipSubsites and skipGuardrails (--tests-only)', () => {
    const tmp = makeTempDir('ljwen-build-flags-');
    try {
      const subDir = path.join(tmp, 'subsites', 'xinggui');
      const mainDir = path.join(tmp, 'main');
      mkdirSync(subDir, { recursive: true });
      mkdirSync(mainDir, { recursive: true });
      writeFileSync(path.join(subDir, 'package.json'), '{}');
      writeFileSync(path.join(mainDir, 'package.json'), '{}');

      const calls = [];
      runBuildAll({
        rootDir: tmp,
        skipSubsites: true,
        skipGuardrails: true,
        runCommand: (cmd, args, opts) => calls.push({ cmd, args, cwd: opts.cwd }),
        logger: { log() {} },
      });

      assert.equal(calls.length, 2);
      assert.deepEqual(calls[0], { cmd: 'npm', args: ['run', 'build'], cwd: mainDir });
      assert.deepEqual(calls[1].args, [
        path.join(tmp, 'scripts', 'check_guardrails.mjs'),
        '--tests-only',
      ]);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
