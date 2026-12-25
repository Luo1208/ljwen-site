import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import {
  hasLocalUserPath,
  isAllowedGitAuthorEmail,
  validatePreCommitHook,
} from './check_guardrails.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('scripts/check_guardrails.mjs: public-repo & cross-platform hardenings', () => {
  it('accepts GitHub noreply commit emails and rejects personal or empty emails', () => {
    const noreplySample = ['194928801+Luo1208', 'users.noreply.github.com'].join('@');
    const upperSample = ['octocat', 'USERS.NOREPLY.GITHUB.COM'].join('@');
    const personalSample = ['user', 'example.org'].join('@');
    const missingLocal = ['', 'users.noreply.github.com'].join('@');

    assert.equal(isAllowedGitAuthorEmail(noreplySample), true);
    assert.equal(isAllowedGitAuthorEmail(upperSample), true);
    assert.equal(isAllowedGitAuthorEmail(''), false);
    assert.equal(isAllowedGitAuthorEmail('   '), false);
    assert.equal(isAllowedGitAuthorEmail(personalSample), false);
    assert.equal(isAllowedGitAuthorEmail(missingLocal), false);
  });

  it('detects both Windows and macOS local user/volume paths while allowing clean repo paths', () => {
    const winUserPath = ['C:', 'Users', 'demo', 'project'].join('\\');
    const winNotePath = ['D:', 'Note', 'Obsidian', 'vault'].join('/');
    const macUserPath = ['', 'Users', 'demo', 'Documents', 'a.txt'].join('/');
    const macVolumePath = ['', 'Volumes', 'MacData', 'Workspaces', 'site'].join('/');

    assert.equal(hasLocalUserPath(`path=${winUserPath}`), true);
    assert.equal(hasLocalUserPath(`path=${winNotePath}`), true);
    assert.equal(hasLocalUserPath(`path=${macUserPath}`), true);
    assert.equal(hasLocalUserPath(`path=${macVolumePath}`), true);

    assert.equal(hasLocalUserPath('scripts/deploy.mjs'), false);
    assert.equal(hasLocalUserPath('https://ljwen.com/xinggui/'), false);
    assert.equal(hasLocalUserPath('~/Obsidian/workspaces'), false);
  });

  it('validates .githooks/pre-commit requires LF endings and 100755 executable index mode', () => {
    const ok = validatePreCommitHook({
      content: '#!/usr/bin/env sh\nset -eu\nexec node scripts/check_guardrails.mjs\n',
      gitIndexLine: '100755 50b08847ca35323a64fecee73c59c71a16aaa8b9 0\t.githooks/pre-commit',
    });
    assert.equal(ok.ok, true);
    assert.deepEqual(ok.errors, []);

    const crlf = validatePreCommitHook({
      content: '#!/usr/bin/env sh\r\nset -eu\r\n',
      gitIndexLine: '100755 50b08847ca35323a64fecee73c59c71a16aaa8b9 0\t.githooks/pre-commit',
    });
    assert.equal(crlf.ok, false);
    assert.ok(crlf.errors.some((e) => /CRLF/i.test(e)));

    const nonExec = validatePreCommitHook({
      content: '#!/usr/bin/env sh\nset -eu\n',
      gitIndexLine: '100644 50b08847ca35323a64fecee73c59c71a16aaa8b9 0\t.githooks/pre-commit',
    });
    assert.equal(nonExec.ok, false);
    assert.ok(nonExec.errors.some((e) => /100755/.test(e)));
  });

  it('locks LF/CRLF policy in .gitattributes and removes shell: win32 DEP0190 calls in scripts/', () => {
    const attrPath = path.join(ROOT, '.gitattributes');
    assert.equal(existsSync(attrPath), true, '.gitattributes must exist at repo root');
    const attrText = readFileSync(attrPath, 'utf8');
    assert.match(attrText, /\* text=auto eol=lf/);
    assert.match(attrText, /pre-commit text eol=lf/);
    assert.match(attrText, /\*\.ps1 text eol=crlf/);

    for (const rel of ['scripts/check_guardrails.mjs', 'scripts/resolve-playwright.mjs']) {
      const src = readFileSync(path.join(ROOT, rel), 'utf8');
      assert.equal(
        /shell\s*:\s*process\.platform\s*===\s*['"]win32['"]/.test(src),
        false,
        `${rel} must not use shell: process.platform === 'win32' (triggers Node 24 DEP0190)`,
      );
    }
  });
});
