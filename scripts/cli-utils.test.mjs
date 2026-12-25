import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';

import {
  buildNpmInvocation,
  isExecutedDirectly,
  runCliMain,
  safeRealpath,
} from './cli-utils.mjs';

function makeTempDir(prefix) {
  return mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('scripts/cli-utils.mjs', () => {
  it('safeRealpath resolves symlinks via native realpath and falls back to path.resolve for missing paths', () => {
    const tmp = makeTempDir('ljwen-safe-realpath-');
    try {
      const realDir = path.join(tmp, 'real-dir');
      const linkDir = path.join(tmp, 'link-dir');
      mkdirSync(realDir, { recursive: true });
      const scriptFile = path.join(realDir, 'tool.mjs');
      writeFileSync(scriptFile, 'export {};\n');
      symlinkSync(realDir, linkDir, process.platform === 'win32' ? 'junction' : 'dir');

      const expectedReal = realpathSync.native(scriptFile);
      assert.equal(safeRealpath(path.join(linkDir, 'tool.mjs')), expectedReal);

      const missing = path.join(tmp, 'does-not-exist', 'tool.mjs');
      assert.equal(safeRealpath(missing), path.resolve(missing));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('detects direct execution through symlinks and applies case-folding on win32/darwin only', () => {
    const tmp = makeTempDir('ljwen-symlink-main-');
    try {
      const realDir = path.join(tmp, 'real-dir');
      const linkDir = path.join(tmp, 'link-dir');
      mkdirSync(realDir, { recursive: true });
      const scriptFile = path.join(realDir, 'tool.mjs');
      writeFileSync(scriptFile, 'export {};\n');

      symlinkSync(realDir, linkDir, process.platform === 'win32' ? 'junction' : 'dir');

      const metaUrl = pathToFileURL(scriptFile).href;
      const viaLink = path.join(linkDir, 'tool.mjs');
      assert.equal(isExecutedDirectly(metaUrl, viaLink), true);
      assert.equal(isExecutedDirectly(metaUrl, scriptFile), true);
      assert.equal(isExecutedDirectly(metaUrl, path.join(realDir, 'other.mjs')), false);
      assert.equal(isExecutedDirectly(metaUrl, undefined), false);

      // Non-existent path exercises safeRealpath -> path.resolve fallback preserving input casing
      const lowerMissing = path.join(tmp, 'nonexistent-case', 'entry.mjs');
      const upperMissing = path.join(tmp, 'NONEXISTENT-CASE', 'ENTRY.MJS');
      const missingMetaUrl = pathToFileURL(lowerMissing).href;
      assert.equal(isExecutedDirectly(missingMetaUrl, upperMissing, 'win32'), true);
      assert.equal(isExecutedDirectly(missingMetaUrl, upperMissing, 'darwin'), true);
      assert.equal(isExecutedDirectly(missingMetaUrl, upperMissing, 'linux'), false);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('buildNpmInvocation wraps npm through ComSpec on win32 and invokes npm directly on darwin/linux', () => {
    assert.deepEqual(
      buildNpmInvocation(['run', 'build'], {
        platform: 'win32',
        comSpec: 'C:\\Custom\\cmd.exe',
      }),
      {
        command: 'C:\\Custom\\cmd.exe',
        args: ['/d', '/s', '/c', 'npm', 'run', 'build'],
      },
    );

    const prevComSpec = process.env.ComSpec;
    try {
      delete process.env.ComSpec;
      assert.deepEqual(buildNpmInvocation(['run', 'dev'], { platform: 'win32' }), {
        command: 'cmd.exe',
        args: ['/d', '/s', '/c', 'npm', 'run', 'dev'],
      });
    } finally {
      if (prevComSpec === undefined) {
        delete process.env.ComSpec;
      } else {
        process.env.ComSpec = prevComSpec;
      }
    }

    assert.deepEqual(buildNpmInvocation(['run', 'dev'], { platform: 'darwin' }), {
      command: 'npm',
      args: ['run', 'dev'],
    });
    assert.deepEqual(buildNpmInvocation(['run', 'build'], { platform: 'linux' }), {
      command: 'npm',
      args: ['run', 'build'],
    });
  });

  it('runCliMain skips when not executed directly, catches sync & async errors, and respects numeric exit codes', async () => {
    const tmp = makeTempDir('ljwen-cli-main-');
    try {
      const entryFile = path.join(tmp, 'script.mjs');
      const otherFile = path.join(tmp, 'other.mjs');
      writeFileSync(entryFile, 'export {};\n');
      writeFileSync(otherFile, 'export {};\n');
      const metaUrl = pathToFileURL(entryFile).href;

      // Skipped when imported rather than executed directly
      let ran = false;
      runCliMain(
        metaUrl,
        () => {
          ran = true;
        },
        { entryArg: otherFile },
      );
      assert.equal(ran, false);

      // Sync throw -> logs [ERROR] and exits 1
      const syncErrors = [];
      const syncExits = [];
      runCliMain(
        metaUrl,
        () => {
          throw new Error('sync boom');
        },
        {
          entryArg: entryFile,
          logger: { error: (msg) => syncErrors.push(msg) },
          exit: (code) => syncExits.push(code),
        },
      );
      assert.deepEqual(syncErrors, ['[ERROR] sync boom']);
      assert.deepEqual(syncExits, [1]);

      // Async rejection -> logs [ERROR] and exits 1
      const asyncErrors = [];
      const asyncExits = [];
      await runCliMain(
        metaUrl,
        async () => {
          throw new Error('async boom');
        },
        {
          entryArg: entryFile,
          logger: { error: (msg) => asyncErrors.push(msg) },
          exit: (code) => asyncExits.push(code),
        },
      );
      assert.deepEqual(asyncErrors, ['[ERROR] async boom']);
      assert.deepEqual(asyncExits, [1]);

      // Sync numeric exit code (e.g. dev.mjs returning child process status)
      const codeExits = [];
      runCliMain(metaUrl, () => 2, {
        entryArg: entryFile,
        exit: (code) => codeExits.push(code),
      });
      assert.deepEqual(codeExits, [2]);

      // Async numeric exit code
      const asyncCodeExits = [];
      await runCliMain(metaUrl, async () => 0, {
        entryArg: entryFile,
        exit: (code) => asyncCodeExits.push(code),
      });
      assert.deepEqual(asyncCodeExits, [0]);

      // Non-numeric return value does not force process.exit
      const noExits = [];
      await runCliMain(metaUrl, async () => ({ ok: true }), {
        entryArg: entryFile,
        exit: (code) => noExits.push(code),
      });
      assert.deepEqual(noExits, []);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
