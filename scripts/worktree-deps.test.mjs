import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

import {
  normalizePathForCompare,
  parsePrimaryWorktreeFromPorcelain,
  parseWorktreeDepsArgs,
  runWorktreeDeps,
} from './worktree-deps.mjs';

function makeTempDir(prefix) {
  return mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('scripts/worktree-deps.mjs', () => {
  it('parses Link/Unlink actions case-insensitively and --source-root option while rejecting invalid args', () => {
    assert.deepEqual(parseWorktreeDepsArgs([]), { action: 'Link', sourceRoot: '' });
    assert.deepEqual(parseWorktreeDepsArgs(['--action', 'unlink', '--source-root', '/tmp/src']), {
      action: 'Unlink',
      sourceRoot: '/tmp/src',
    });
    assert.deepEqual(parseWorktreeDepsArgs(['-a', 'unlink', '-s', '/tmp/src']), {
      action: 'Unlink',
      sourceRoot: '/tmp/src',
    });
    assert.deepEqual(parseWorktreeDepsArgs(['--action=Link', '--source-root=/tmp/src']), {
      action: 'Link',
      sourceRoot: '/tmp/src',
    });
    assert.throws(() => parseWorktreeDepsArgs(['--action', 'delete']), /Invalid action/i);
    assert.throws(() => parseWorktreeDepsArgs(['--action=']), /Invalid action/i);
    assert.throws(() => parseWorktreeDepsArgs(['--source-root=']), /Missing value/i);
    assert.throws(() => parseWorktreeDepsArgs(['--source-root', '']), /Missing value/i);
    assert.throws(() => parseWorktreeDepsArgs(['--source-root']), /missing/i);
    assert.throws(() => parseWorktreeDepsArgs(['--bogus']), /Unknown option/i);
    assert.throws(() => parseWorktreeDepsArgs(['extra']), /Unexpected argument/i);
  });

  it('handles CLI parse errors cleanly via runCliMain without an unhandled stack trace', () => {
    const scriptPath = path.join(import.meta.dirname, 'worktree-deps.mjs');
    const res = spawnSync(process.execPath, [scriptPath, '--source-root='], { encoding: 'utf8' });
    assert.equal(res.status, 1);
    assert.match(res.stderr, /^\[ERROR\] /);
    assert.doesNotMatch(res.stderr, /^\s+at /m);
  });

  it('extracts primary worktree path from git worktree list --porcelain output', () => {
    const porcelain = [
      'worktree /tmp/repo-main',
      'HEAD 1234567890abcdef',
      'branch refs/heads/main',
      '',
      'worktree /tmp/repo-wt',
      'HEAD fedcba0987654321',
      'branch refs/heads/feat',
    ].join('\n');
    assert.equal(parsePrimaryWorktreeFromPorcelain(porcelain), '/tmp/repo-main');
    assert.throws(() => parsePrimaryWorktreeFromPorcelain('HEAD abc\n'), /Could not determine/);
  });

  it('normalizes trailing slashes and case sensitivity per platform', () => {
    assert.equal(
      normalizePathForCompare('/tmp/DemoRepo/', 'darwin'),
      normalizePathForCompare('/tmp/demorepo', 'darwin'),
    );
    assert.notEqual(
      normalizePathForCompare('/tmp/DemoRepo', 'linux'),
      normalizePathForCompare('/tmp/demorepo', 'linux'),
    );
  });

  it('fails closed when --source-root does not exist', () => {
    const tmp = makeTempDir('ljwen-wt-missing-src-');
    try {
      const wt = path.join(tmp, 'worktree');
      const missingSource = path.join(tmp, 'does-not-exist');
      mkdirSync(wt, { recursive: true });

      assert.throws(
        () =>
          runWorktreeDeps({
            action: 'Link',
            currentRoot: wt,
            sourceRoot: missingSource,
            logger: { log() {}, warn() {} },
          }),
        new RegExp(`Source root does not exist: ${missingSource.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
      );
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('links and unlinks node_modules safely, refuses primary workspace and real directories', () => {
    const tmp = makeTempDir('ljwen-wt-deps-');
    try {
      const primary = path.join(tmp, 'primary');
      const wt = path.join(tmp, 'worktree');
      mkdirSync(path.join(primary, 'main', 'node_modules', 'pkg'), { recursive: true });
      writeFileSync(path.join(primary, 'main', 'node_modules', 'pkg', 'index.js'), 'export {};');
      mkdirSync(path.join(primary, 'subsites', 'xinggui', 'node_modules'), { recursive: true });
      mkdirSync(path.join(wt, 'main'), { recursive: true });
      mkdirSync(path.join(wt, 'subsites', 'xinggui'), { recursive: true });

      // Must refuse running on primary workspace itself
      assert.throws(
        () => runWorktreeDeps({ action: 'Link', currentRoot: primary, sourceRoot: primary }),
        /Refusing to modify node_modules on the primary workspace/i,
      );

      // Link creates links for main and subsite
      const linkRes = runWorktreeDeps({
        action: 'Link',
        currentRoot: wt,
        sourceRoot: primary,
        logger: { log() {}, warn() {} },
      });
      assert.deepEqual(linkRes.linked, ['main/node_modules', 'subsites/xinggui/node_modules']);
      assert.equal(existsSync(path.join(wt, 'main', 'node_modules', 'pkg', 'index.js')), true);

      // Re-running Link is idempotent (skips existing links)
      const secondLink = runWorktreeDeps({
        action: 'Link',
        currentRoot: wt,
        sourceRoot: primary,
        logger: { log() {}, warn() {} },
      });
      assert.deepEqual(secondLink.linked, []);
      assert.deepEqual(secondLink.skipped, ['main/node_modules', 'subsites/xinggui/node_modules']);

      // Unlink removes only links while leaving primary intact
      const unlinkRes = runWorktreeDeps({
        action: 'Unlink',
        currentRoot: wt,
        sourceRoot: primary,
        logger: { log() {}, warn() {} },
      });
      assert.deepEqual(unlinkRes.unlinked, ['main/node_modules', 'subsites/xinggui/node_modules']);
      assert.equal(existsSync(path.join(wt, 'main', 'node_modules')), false);
      assert.equal(existsSync(path.join(primary, 'main', 'node_modules', 'pkg', 'index.js')), true);

      // Must refuse to unlink a real non-symlink directory
      mkdirSync(path.join(wt, 'main', 'node_modules'), { recursive: true });
      assert.throws(
        () =>
          runWorktreeDeps({
            action: 'Unlink',
            currentRoot: wt,
            sourceRoot: primary,
            logger: { log() {}, warn() {} },
          }),
        /Refusing to remove non-symlink directory/i,
      );

      // Must refuse to overwrite a real non-symlink directory on Link
      assert.throws(
        () =>
          runWorktreeDeps({
            action: 'Link',
            currentRoot: wt,
            sourceRoot: primary,
            logger: { log() {}, warn() {} },
          }),
        /Real directory already exists/i,
      );
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
