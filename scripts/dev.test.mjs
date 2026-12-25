import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

import { parseDevArgs, resolveDevTargetDir } from './dev.mjs';

function makeTempDir(prefix) {
  return mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('scripts/dev.mjs', () => {
  it('parses default, --target, -t, --target=, and positional targets while rejecting invalid flags', () => {
    assert.deepEqual(parseDevArgs([]), { target: 'main' });
    assert.deepEqual(parseDevArgs(['xinggui']), { target: 'xinggui' });
    assert.deepEqual(parseDevArgs(['--target', 'xinggui']), { target: 'xinggui' });
    assert.deepEqual(parseDevArgs(['-t', 'xinggui']), { target: 'xinggui' });
    assert.deepEqual(parseDevArgs(['--target=xinggui']), { target: 'xinggui' });
    assert.throws(() => parseDevArgs(['--target']), /missing/i);
    assert.throws(() => parseDevArgs(['--target=']), /Missing value/i);
    assert.throws(() => parseDevArgs(['--target', '']), /Missing value/i);
    assert.throws(() => parseDevArgs(['--target', 'xinggui', 'extra']), /Unexpected extra argument/i);
    assert.throws(() => parseDevArgs(['xinggui', 'extra']), /Unexpected extra argument/i);
    assert.throws(() => parseDevArgs(['--unknown']), /Unknown option/i);
  });

  it('handles CLI parse errors cleanly via runCliMain without an unhandled stack trace', () => {
    const scriptPath = path.join(import.meta.dirname, 'dev.mjs');
    const res = spawnSync(process.execPath, [scriptPath, '--target='], { encoding: 'utf8' });
    assert.equal(res.status, 1);
    assert.match(res.stderr, /^\[ERROR\] /);
    assert.doesNotMatch(res.stderr, /^\s+at /m);
  });

  it('resolves main and subsite dirs and rejects missing targets or path traversal', () => {
    const tmp = makeTempDir('ljwen-dev-resolve-');
    try {
      mkdirSync(path.join(tmp, 'main'), { recursive: true });
      writeFileSync(path.join(tmp, 'main', 'package.json'), '{}');
      mkdirSync(path.join(tmp, 'subsites', 'xinggui'), { recursive: true });
      writeFileSync(path.join(tmp, 'subsites', 'xinggui', 'package.json'), '{}');

      assert.equal(resolveDevTargetDir(tmp, 'main'), path.join(tmp, 'main'));
      assert.equal(
        resolveDevTargetDir(tmp, 'xinggui'),
        path.join(tmp, 'subsites', 'xinggui'),
      );
      assert.throws(() => resolveDevTargetDir(tmp, 'missing'), /not found/i);
      assert.throws(() => resolveDevTargetDir(tmp, '../main'), /Invalid target/i);
      assert.throws(() => resolveDevTargetDir(tmp, 'a/b'), /Invalid target/i);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
