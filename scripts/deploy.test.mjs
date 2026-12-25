import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { gzipSync } from 'node:zlib';

import {
  buildTarPackSpec,
  findForbiddenArchiveEntries,
  inspectTarGzArchive,
  listTarGzEntries,
  packAndInspectDistArchive,
  parseDeployArgs,
  parseEnvDeploy,
  runDeploy,
  shellQuoteSingle,
  verifyLiveEndpoints,
} from './deploy.mjs';

function makeTempDir(prefix) {
  return mkdtempSync(path.join(os.tmpdir(), prefix));
}

function buildTarHeader({
  name,
  size = 0,
  typeflag = '0',
  prefix = '',
  magic = 'ustar\0',
  version = '00',
}) {
  const header = Buffer.alloc(512, 0);
  Buffer.from(name, 'utf8').copy(header, 0, 0, 100);
  Buffer.from('0000644\0', 'ascii').copy(header, 100);
  Buffer.from('0000000\0', 'ascii').copy(header, 108);
  Buffer.from('0000000\0', 'ascii').copy(header, 116);
  Buffer.from(`${size.toString(8).padStart(11, '0')}\0`, 'ascii').copy(header, 124);
  Buffer.from('00000000000\0', 'ascii').copy(header, 136);
  header.fill(0x20, 148, 156);
  header[156] = typeflag.charCodeAt(0);
  Buffer.from(magic, 'latin1').copy(header, 257, 0, 6);
  Buffer.from(version, 'latin1').copy(header, 263, 0, 2);
  if (prefix) {
    Buffer.from(prefix, 'utf8').copy(header, 345, 0, 155);
  }

  let sum = 0;
  for (let i = 0; i < 512; i++) sum += header[i];
  Buffer.from(`${sum.toString(8).padStart(6, '0')}\0 `, 'ascii').copy(header, 148);
  return header;
}

function buildTarEntry(opts, content = Buffer.alloc(0)) {
  const data = typeof content === 'string' ? Buffer.from(content, 'utf8') : content;
  const header = buildTarHeader({ ...opts, size: data.length });
  const padLen = (512 - (data.length % 512)) % 512;
  return padLen ? Buffer.concat([header, data, Buffer.alloc(padLen, 0)]) : Buffer.concat([header, data]);
}

function buildPaxPayload(records) {
  const chunks = [];
  for (const [key, value] of records) {
    const valBuf = Buffer.isBuffer(value) ? value : Buffer.from(String(value), 'utf8');
    const body = Buffer.concat([Buffer.from(` ${key}=`, 'utf8'), valBuf, Buffer.from('\n', 'ascii')]);
    let len = body.length + 1;
    while (String(len).length + body.length !== len) {
      len = String(len).length + body.length;
    }
    chunks.push(Buffer.concat([Buffer.from(String(len), 'ascii'), body]));
  }
  return Buffer.concat(chunks);
}

function writeSyntheticTarGz(archivePath, entries) {
  const tarBuf = Buffer.concat([...entries, Buffer.alloc(1024, 0)]);
  writeFileSync(archivePath, gzipSync(tarBuf));
}

describe('scripts/deploy.mjs', () => {
  it('parses --skip-build and --dry-run flags and rejects unknown options or positionals', () => {
    assert.deepEqual(parseDeployArgs([]), { skipBuild: false, dryRun: false });
    assert.deepEqual(parseDeployArgs(['--skip-build', '--dry-run']), {
      skipBuild: true,
      dryRun: true,
    });
    assert.throws(() => parseDeployArgs(['--nope']), /Unknown option/i);
    assert.throws(() => parseDeployArgs(['extra']), /Unexpected argument/i);
  });

  it('catches synchronous CLI arg errors via runCliMain without an unhandled stack trace', () => {
    const scriptPath = path.join(import.meta.dirname, 'deploy.mjs');
    const res = spawnSync(process.execPath, [scriptPath, '--bogus'], { encoding: 'utf8' });
    assert.equal(res.status, 1);
    assert.match(res.stderr, /^\[ERROR\] /);
    assert.doesNotMatch(res.stderr, /^\s+at /m);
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

  it('listTarGzEntries parses raw POSIX ustar prefix, GNU LongLink (L), and PAX (x) path headers', () => {
    const tmp = makeTempDir('ljwen-deploy-raw-list-');
    try {
      const archivePath = path.join(tmp, 'raw.tar.gz');
      const gnuLongPath = `${'a/'.repeat(60)}very-long-name.js`;
      const paxOverridePath = 'pax-dir/about/index.html';

      writeSyntheticTarGz(archivePath, [
        buildTarEntry({ name: './index.html' }, '<h1>home</h1>'),
        buildTarEntry({ name: 'bundle.js', prefix: 'assets/nested' }, 'console.log(1);'),
        buildTarEntry(
          { name: '././@LongLink', typeflag: 'L', magic: 'ustar ', version: ' \0' },
          `${gnuLongPath}\0`,
        ),
        buildTarEntry(
          { name: gnuLongPath.slice(0, 100), magic: 'ustar ', version: ' \0' },
          'export {};',
        ),
        buildTarEntry(
          { name: 'PaxHeaders.0/about', typeflag: 'x' },
          buildPaxPayload([
            ['mtime', '1700000000'],
            ['path', paxOverridePath],
          ]),
        ),
        buildTarEntry({ name: 'truncated-name' }, '<h1>about</h1>'),
      ]);

      const entries = listTarGzEntries(archivePath);
      assert.deepEqual(entries, [
        './index.html',
        'assets/nested/bundle.js',
        gnuLongPath,
        paxOverridePath,
      ]);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('inspectTarGzArchive rejects synthetic ._index.html, .DS_Store, LIBARCHIVE.xattr, SCHILY.xattr, and missing index.html', () => {
    const tmp = makeTempDir('ljwen-deploy-raw-inspect-');
    try {
      // 1. Synthetic AppleDouble ._index.html (macOS bsdtar -tzf would silently hide this!)
      const appleDoubleTar = path.join(tmp, 'appledouble.tar.gz');
      writeSyntheticTarGz(appleDoubleTar, [
        buildTarEntry({ name: './._index.html' }, Buffer.from([0x00, 0x05, 0x16, 0x07])),
        buildTarEntry({ name: './index.html' }, '<h1>hi</h1>'),
      ]);
      assert.throws(
        () => inspectTarGzArchive(appleDoubleTar),
        /forbidden macOS metadata entries.*._index\.html/,
      );

      // 2. Synthetic .DS_Store
      const dsStoreTar = path.join(tmp, 'dsstore.tar.gz');
      writeSyntheticTarGz(dsStoreTar, [
        buildTarEntry({ name: './index.html' }, '<h1>hi</h1>'),
        buildTarEntry({ name: './sub/.DS_Store' }, 'junk'),
      ]);
      assert.throws(
        () => inspectTarGzArchive(dsStoreTar),
        /forbidden macOS metadata entries.*\.DS_Store/,
      );

      // 3. Synthetic PAX 'x' header with LIBARCHIVE.xattr (including binary bytes with newline)
      const libarchiveXattrTar = path.join(tmp, 'libarchive-xattr.tar.gz');
      writeSyntheticTarGz(libarchiveXattrTar, [
        buildTarEntry(
          { name: 'PaxHeaders.0/index.html', typeflag: 'x' },
          buildPaxPayload([
            ['LIBARCHIVE.xattr.com.apple.quarantine', Buffer.from('0081;\nbin\0data')],
          ]),
        ),
        buildTarEntry({ name: './index.html' }, '<h1>hi</h1>'),
      ]);
      assert.throws(
        () => inspectTarGzArchive(libarchiveXattrTar),
        /forbidden PAX.*LIBARCHIVE\.xattr\.com\.apple\.quarantine/,
      );

      // 4. Synthetic PAX 'g' global header with SCHILY.xattr
      const schilyXattrTar = path.join(tmp, 'schily-xattr.tar.gz');
      writeSyntheticTarGz(schilyXattrTar, [
        buildTarEntry(
          { name: 'pax_global_header', typeflag: 'g' },
          buildPaxPayload([['SCHILY.xattr.com.apple.macl', 'opaque']]),
        ),
        buildTarEntry({ name: './index.html' }, '<h1>hi</h1>'),
      ]);
      assert.throws(
        () => inspectTarGzArchive(schilyXattrTar),
        /forbidden PAX.*SCHILY\.xattr\.com\.apple\.macl/,
      );

      // 5. Missing index.html
      const missingIndexTar = path.join(tmp, 'no-index.tar.gz');
      writeSyntheticTarGz(missingIndexTar, [
        buildTarEntry({ name: './assets/app.js' }, 'console.log(1);'),
      ]);
      assert.throws(() => inspectTarGzArchive(missingIndexTar), /missing index\.html/);

      // 6. Clean archive with benign PAX metadata passes
      const cleanTar = path.join(tmp, 'clean.tar.gz');
      writeSyntheticTarGz(cleanTar, [
        buildTarEntry(
          { name: 'PaxHeaders.0/index.html', typeflag: 'x' },
          buildPaxPayload([['mtime', '1700000000.5']]),
        ),
        buildTarEntry({ name: './index.html' }, '<h1>clean</h1>'),
      ]);
      const inspected = inspectTarGzArchive(cleanTar);
      assert.deepEqual(inspected.entries, ['./index.html']);
      assert.deepEqual(inspected.forbiddenEntries, []);
      assert.deepEqual(inspected.forbiddenPaxKeys, []);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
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
      assert.deepEqual(result.forbiddenPaxKeys, []);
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

  it('verifyLiveEndpoints uses redirect: manual + AbortSignal timeout and rejects 301/302/502', async () => {
    const calls = [];
    await verifyLiveEndpoints('https://ljwen.com/', {
      fetchImpl: async (url, init) => {
        calls.push({ url, init });
        return { status: 200 };
      },
      logger: { log() {} },
    });
    assert.deepEqual(
      calls.map((c) => c.url),
      ['https://ljwen.com/', 'https://ljwen.com/about/', 'https://ljwen.com/xinggui/'],
    );
    for (const call of calls) {
      assert.equal(call.init.redirect, 'manual');
      assert.ok(call.init.signal instanceof AbortSignal);
    }

    for (const status of [301, 302, 502]) {
      await assert.rejects(
        () =>
          verifyLiveEndpoints('https://ljwen.com', {
            fetchImpl: async (url) => ({ status: url.endsWith('/xinggui/') ? status : 200 }),
            logger: { log() {} },
          }),
        new RegExp(`HTTP ${status}`),
      );
    }
  });

  it('shellQuoteSingle safely escapes single quotes for POSIX remote commands', () => {
    assert.equal(shellQuoteSingle('/srv/caddy/site'), "'/srv/caddy/site'");
    assert.equal(shellQuoteSingle("/srv/it's/site"), "'/srv/it'\\''s/site'");
  });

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
