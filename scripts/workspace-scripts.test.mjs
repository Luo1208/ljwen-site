import assert from 'node:assert/strict';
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
import {
  buildTarPackSpec,
  findForbiddenArchiveEntries,
  packAndInspectDistArchive,
  parseDeployArgs,
  parseEnvDeploy,
  runDeploy,
  shellQuoteSingle,
  verifyLiveEndpoints,
} from './deploy.mjs';
import { parseDevArgs, resolveDevTargetDir } from './dev.mjs';
import {
  normalizePathForCompare,
  parsePrimaryWorktreeFromPorcelain,
  parseWorktreeDepsArgs,
  runWorktreeDeps,
} from './worktree-deps.mjs';

function makeTempDir(prefix) {
  return mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('scripts/build-all.mjs', () => {
  it('parses --skip-subsites and --skip-guardrails flags and rejects unknown flags', () => {
    assert.deepEqual(parseBuildAllArgs([]), {
      skipSubsites: false,
      skipGuardrails: false,
    });
    assert.deepEqual(parseBuildAllArgs(['--skip-subsites', '--skip-guardrails']), {
      skipSubsites: true,
      skipGuardrails: true,
    });
    assert.throws(() => parseBuildAllArgs(['--bogus']), /Unknown argument/i);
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

      runBuildAll({ rootDir: tmp, runCommand: runner });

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

describe('scripts/deploy.mjs', () => {
  it('parses --skip-build and --dry-run flags and rejects unknown flags', () => {
    assert.deepEqual(parseDeployArgs([]), { skipBuild: false, dryRun: false });
    assert.deepEqual(parseDeployArgs(['--skip-build', '--dry-run']), {
      skipBuild: true,
      dryRun: true,
    });
    assert.throws(() => parseDeployArgs(['--nope']), /Unknown argument/i);
  });

  it('parses .env.deploy ignoring comments/blank lines and fails closed on missing required keys', () => {
    const parsed = parseEnvDeploy(
      '# comment\r\n\r\nDEPLOY_SSH_HOST = demo-host \r\nDEPLOY_REMOTE_DIR=/srv/caddy/site\nDEPLOY_PUBLIC_URL=https://ljwen.com/\n',
    );
    assert.deepEqual(parsed, {
      sshHost: 'demo-host',
      remoteDir: '/srv/caddy/site',
      publicUrl: 'https://ljwen.com/',
    });

    assert.throws(() => parseEnvDeploy('DEPLOY_SSH_HOST=only-host\n'), /DEPLOY_REMOTE_DIR/);
    assert.throws(() => parseEnvDeploy('DEPLOY_REMOTE_DIR=/srv/site\n'), /DEPLOY_SSH_HOST/);
  });

  it('builds macOS anti-AppleDouble tar flags on darwin and portable flags elsewhere', () => {
    const macSpec = buildTarPackSpec({
      distDir: '/tmp/dist',
      archivePath: '/tmp/out.tar.gz',
      platform: 'darwin',
    });
    assert.equal(macSpec.command, '/usr/bin/tar');
    assert.equal(macSpec.env.COPYFILE_DISABLE, '1');
    assert.ok(macSpec.args.includes('--no-mac-metadata'));
    assert.ok(macSpec.args.includes('--no-xattrs'));
    assert.ok(macSpec.args.includes('--exclude=.DS_Store'));
    assert.ok(macSpec.args.includes('--exclude=._*'));

    const winSpec = buildTarPackSpec({
      distDir: '/tmp/dist',
      archivePath: '/tmp/out.tar.gz',
      platform: 'win32',
    });
    assert.equal(winSpec.command, 'tar');
    assert.equal(winSpec.env.COPYFILE_DISABLE, '1');
    assert.equal(winSpec.args.includes('--no-mac-metadata'), false);
    assert.ok(winSpec.args.includes('--no-xattrs'));
    assert.ok(winSpec.args.includes('--exclude=.DS_Store'));
    assert.ok(winSpec.args.includes('--exclude=._*'));
  });

  it('detects AppleDouble ._* and .DS_Store entries across nested archive paths', () => {
    const clean = ['./', './index.html', './assets/app.js', './_headers', './audio/vinyl/a.mp3'];
    assert.deepEqual(findForbiddenArchiveEntries(clean), []);

    const dirty = [
      './index.html',
      './._index.html',
      '._top',
      './assets/._icon.png',
      './.DS_Store',
      'sub/.DS_Store',
    ];
    assert.deepEqual(findForbiddenArchiveEntries(dirty), [
      './._index.html',
      '._top',
      './assets/._icon.png',
      './.DS_Store',
      'sub/.DS_Store',
    ]);
  });

  it('packs a real dist fixture excluding .DS_Store and ._* and verifies index.html presence', () => {
    const tmp = makeTempDir('ljwen-deploy-tar-');
    try {
      const distDir = path.join(tmp, 'dist');
      const archivePath = path.join(tmp, 'out.tar.gz');
      mkdirSync(path.join(distDir, 'about'), { recursive: true });
      writeFileSync(path.join(distDir, 'index.html'), '<h1>ok</h1>');
      writeFileSync(path.join(distDir, 'about', 'index.html'), '<h1>about</h1>');
      writeFileSync(path.join(distDir, '.DS_Store'), 'junk');
      writeFileSync(path.join(distDir, '._index.html'), 'appledouble');

      const result = packAndInspectDistArchive({ distDir, archivePath });
      assert.equal(existsSync(archivePath), true);
      assert.ok(result.sizeBytes > 0);
      assert.ok(result.entryCount >= 2);
      assert.deepEqual(findForbiddenArchiveEntries(result.entries), []);
      assert.ok(result.entries.some((e) => /(?:^|\/)index\.html$/.test(e)));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('runDeploy --dry-run packs and verifies archive, cleans up temp tar, and makes zero network calls', async () => {
    const tmp = makeTempDir('ljwen-deploy-dry-');
    try {
      const distDir = path.join(tmp, 'main', 'dist');
      mkdirSync(path.join(distDir, 'audio', 'vinyl'), { recursive: true });
      writeFileSync(path.join(distDir, 'index.html'), '<h1>site</h1>');
      writeFileSync(path.join(distDir, 'audio', 'vinyl', 'track1.mp3'), 'mp3');
      writeFileSync(path.join(distDir, 'audio', 'vinyl', 'track2.mp3'), 'mp3');
      writeFileSync(path.join(distDir, '._stray'), 'must be excluded');
      writeFileSync(
        path.join(tmp, '.env.deploy'),
        'DEPLOY_SSH_HOST=mock-host\nDEPLOY_REMOTE_DIR=/srv/caddy/site\nDEPLOY_PUBLIC_URL=https://ljwen.com\n',
      );

      const tempDir = path.join(tmp, 'scratch-tmp');
      mkdirSync(tempDir, { recursive: true });

      let remoteCalled = false;
      const summary = await runDeploy({
        rootDir: tmp,
        tempDir,
        skipBuild: true,
        dryRun: true,
        runRemoteCommand: () => {
          remoteCalled = true;
        },
        logger: { log() {} },
      });

      assert.equal(remoteCalled, false);
      assert.equal(summary.dryRun, true);
      assert.equal(summary.vinylCount, 2);
      assert.equal(summary.forbiddenEntries.length, 0);
      assert.ok(summary.archiveEntryCount >= 3);
      assert.equal(existsSync(summary.archivePath), false, 'temp archive should be cleaned up');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('verifyLiveEndpoints checks /, /about/, /xinggui/ and fails on non-200 status', async () => {
    const seen = [];
    await verifyLiveEndpoints('https://ljwen.com/', {
      fetchImpl: async (url) => {
        seen.push(url);
        return { status: 200 };
      },
      logger: { log() {} },
    });
    assert.deepEqual(seen, [
      'https://ljwen.com/',
      'https://ljwen.com/about/',
      'https://ljwen.com/xinggui/',
    ]);

    await assert.rejects(
      () =>
        verifyLiveEndpoints('https://ljwen.com', {
          fetchImpl: async (url) => ({ status: url.endsWith('/xinggui/') ? 502 : 200 }),
          logger: { log() {} },
        }),
      /HTTP 502/,
    );
  });

  it('shellQuoteSingle safely escapes single quotes for POSIX remote commands', () => {
    assert.equal(shellQuoteSingle('/srv/caddy/site'), "'/srv/caddy/site'");
    assert.equal(shellQuoteSingle("/srv/it's/site"), "'/srv/it'\\''s/site'");
  });
});

describe('scripts/dev.mjs', () => {
  it('parses default, --target, --target=, and positional targets while rejecting invalid flags', () => {
    assert.deepEqual(parseDevArgs([]), { target: 'main' });
    assert.deepEqual(parseDevArgs(['xinggui']), { target: 'xinggui' });
    assert.deepEqual(parseDevArgs(['--target', 'xinggui']), { target: 'xinggui' });
    assert.deepEqual(parseDevArgs(['--target=xinggui']), { target: 'xinggui' });
    assert.throws(() => parseDevArgs(['--target']), /Missing value/i);
    assert.throws(() => parseDevArgs(['--unknown']), /Unknown argument/i);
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

describe('scripts/worktree-deps.mjs', () => {
  it('parses Link/Unlink actions case-insensitively and --source-root option', () => {
    assert.deepEqual(parseWorktreeDepsArgs([]), { action: 'Link', sourceRoot: '' });
    assert.deepEqual(parseWorktreeDepsArgs(['--action', 'unlink', '--source-root', '/tmp/src']), {
      action: 'Unlink',
      sourceRoot: '/tmp/src',
    });
    assert.deepEqual(parseWorktreeDepsArgs(['--action=Link', '--source-root=/tmp/src']), {
      action: 'Link',
      sourceRoot: '/tmp/src',
    });
    assert.throws(() => parseWorktreeDepsArgs(['--action', 'delete']), /Invalid action/i);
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

describe('scripts/deploy.mjs: error & full-deploy seams', () => {
  it('fails closed when .env.deploy or main/dist/index.html is missing', async () => {
    const tmp = makeTempDir('ljwen-deploy-err-');
    try {
      await assert.rejects(
        () => runDeploy({ rootDir: tmp, skipBuild: true, dryRun: true, logger: { log() {} } }),
        /Missing \.env\.deploy/,
      );

      writeFileSync(
        path.join(tmp, '.env.deploy'),
        'DEPLOY_SSH_HOST=mock-host\nDEPLOY_REMOTE_DIR=/srv/caddy/site\n',
      );
      await assert.rejects(
        () => runDeploy({ rootDir: tmp, skipBuild: true, dryRun: true, logger: { log() {} } }),
        /main\/dist\/index\.html missing/,
      );
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('non-dry-run uploads via scp, extracts in-place via ssh preserving inode, verifies HTTP 200, and cleans temp tar', async () => {
    const tmp = makeTempDir('ljwen-deploy-live-');
    try {
      const distDir = path.join(tmp, 'main', 'dist');
      mkdirSync(distDir, { recursive: true });
      writeFileSync(path.join(distDir, 'index.html'), '<h1>live</h1>');
      writeFileSync(
        path.join(tmp, '.env.deploy'),
        'DEPLOY_SSH_HOST=mock-host\nDEPLOY_REMOTE_DIR=/srv/caddy/site\nDEPLOY_PUBLIC_URL=https://ljwen.com\n',
      );

      const tempDir = path.join(tmp, 'scratch-tmp');
      mkdirSync(tempDir, { recursive: true });

      const remoteCalls = [];
      const fetchedUrls = [];
      const res = await runDeploy({
        rootDir: tmp,
        tempDir,
        skipBuild: true,
        dryRun: false,
        runRemoteCommand: (cmd, args) => remoteCalls.push({ cmd, args }),
        fetchImpl: async (url) => {
          fetchedUrls.push(url);
          return { status: 200 };
        },
        logger: { log() {} },
      });

      assert.equal(res.dryRun, false);
      assert.equal(existsSync(res.archivePath), false, 'temp tar must be cleaned up');
      assert.equal(remoteCalls.length, 2);
      assert.equal(remoteCalls[0].cmd, 'scp');
      assert.equal(remoteCalls[0].args[1].startsWith('mock-host:/tmp/ljwen-dist-'), true);
      assert.equal(remoteCalls[1].cmd, 'ssh');
      assert.equal(remoteCalls[1].args[0], 'mock-host');
      assert.match(remoteCalls[1].args[1], /find '\/srv\/caddy\/site' -mindepth 1 -maxdepth 1/);
      assert.match(remoteCalls[1].args[1], /tar -xzf '\/tmp\/ljwen-dist-/);
      assert.deepEqual(fetchedUrls, [
        'https://ljwen.com/',
        'https://ljwen.com/about/',
        'https://ljwen.com/xinggui/',
      ]);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('scripts/cli-utils.mjs: symlink-safe CLI entrypoint detection', () => {
  it('detects direct execution even when invoked through a symlinked directory path', async () => {
    const { isExecutedDirectly } = await import('./cli-utils.mjs');
    const tmp = makeTempDir('ljwen-symlink-main-');
    try {
      const realDir = path.join(tmp, 'real-dir');
      const linkDir = path.join(tmp, 'link-dir');
      mkdirSync(realDir, { recursive: true });
      const scriptFile = path.join(realDir, 'tool.mjs');
      writeFileSync(scriptFile, 'export {};\n');

      const { symlinkSync } = await import('node:fs');
      const { pathToFileURL } = await import('node:url');
      symlinkSync(realDir, linkDir, process.platform === 'win32' ? 'junction' : 'dir');

      const metaUrl = pathToFileURL(scriptFile).href;
      const viaLink = path.join(linkDir, 'tool.mjs');
      assert.equal(isExecutedDirectly(metaUrl, viaLink), true);
      assert.equal(isExecutedDirectly(metaUrl, scriptFile), true);
      assert.equal(isExecutedDirectly(metaUrl, path.join(realDir, 'other.mjs')), false);
      assert.equal(isExecutedDirectly(metaUrl, undefined), false);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
