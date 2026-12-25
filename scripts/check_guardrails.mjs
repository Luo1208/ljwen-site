#!/usr/bin/env node
/**
 * Deterministic pre-commit & CI guardrail checker for 空想阁 · LJWen.
 * Runs in < 1s with zero third-party dependencies.
 *
 * Usage:
 *   node scripts/check_guardrails.mjs              # fast check (pre-commit hook)
 *   node scripts/check_guardrails.mjs --with-tests # fast check + Node unit tests
 *   node scripts/check_guardrails.mjs --tests-only # Node unit tests only
 *   node scripts/check_guardrails.mjs --full       # fast check + TypeScript typechecks + project lint + Node unit tests
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import { buildNpmInvocation, isExecutedDirectly } from './cli-utils.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

const SKIP_DIRS = new Set([
  '.git',
  '.scratch',
  'node_modules',
  'dist',
  '__pycache__',
  'raw-assets',
  'stage2_tmp',
]);

const TEXT_EXTS = new Set([
  '.ts', '.tsx', '.js', '.mjs', '.cjs', '.json', '.css', '.html',
  '.md', '.py', '.ps1', '.sh', '.txt', '.yml', '.yaml',
]);

const MAX_TRACKED_BYTES = 10 * 1024 * 1024; // 10 MB single-file ceiling

// Redline patterns
const PRIVATE_KEY_RE = /-----BEGIN [A-Z ]*PRIVATE KEY-----/;
const PHONE_RE = /(?<!\d)1[3-9]\d{9}(?!\d)/;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const LOCAL_USER_PATH_RE =
  /(?:[A-Za-z]:[\\/](?:Users|nvm4w|Program Files|Note)[\\/][^\s"'`]+|AI_agent[\\/]网站设计|\/Users\/[A-Za-z0-9._-]+\/|\/Volumes\/MacData\/)/i;
const PUBLIC_CDN_RE = /https?:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)/i;
const PUBLIC_IPV4_RE = /\b(?!(?:127\.0\.0\.1|0\.0\.0\.0|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+))(?:\d{1,3}\.){3}\d{1,3}\b/g;

// Allowed placeholder/example emails & non-IP version strings
const ALLOWED_EMAILS = new Set(['me@ljwen.com']);
const NOREPLY_EMAIL_RE = /^[A-Za-z0-9._%+-]+@users\.noreply\.github\.com$/i;

export function isAllowedGitAuthorEmail(email) {
  return NOREPLY_EMAIL_RE.test(String(email || '').trim());
}

export function hasLocalUserPath(text) {
  return LOCAL_USER_PATH_RE.test(text);
}

export function validatePreCommitHook({ content, gitIndexLine }) {
  const errors = [];
  if (String(content || '').includes('\r\n')) {
    errors.push('.githooks/pre-commit contains CRLF line endings (must be LF)');
  }
  if (!/^100755\s/.test(String(gitIndexLine || '').trim())) {
    errors.push('.githooks/pre-commit Git index mode must be 100755 (executable)');
  }
  return { ok: errors.length === 0, errors };
}

function runGuardrailsCli(argv = process.argv.slice(2)) {
const FULL = argv.includes('--full');
const TESTS_ONLY = argv.includes('--tests-only');
const RUN_GUARDRAILS = !TESTS_ONLY;
const RUN_TSC = FULL && !TESTS_ONLY;
const RUN_TESTS = FULL || TESTS_ONLY || argv.includes('--with-tests');

const failures = [];
const passes = [];

function check(ok, msg) {
  if (ok) {
    passes.push(msg);
  } else {
    failures.push(msg);
  }
}

function isIgnoredRelPath(relPosix) {
  if (relPosix === '.env.deploy' || relPosix === '.env') return true;
  if (relPosix.startsWith('main/public/xinggui/')) return true;
  if (/^main\/public\/audio\/vinyl\/.*\.mp3$/i.test(relPosix)) return true;
  return false;
}

function walkTrackableFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(ROOT, full).replaceAll('\\', '/');
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name) || rel === 'main/public/xinggui') continue;
      walkTrackableFiles(full, out);
    } else {
      if (isIgnoredRelPath(rel)) continue;
      out.push({ full, rel });
    }
  }
  return out;
}

function isLikelyPublicIp(match, line) {
  // Ignore obvious software/schema/font versions like 1.2.3.4 or CSS/data numbers
  const parts = match.split('.').map(Number);
  if (parts.some((n) => n > 255)) return false;
  if (parts[0] === 0) return false;
  // Exclude common non-IP patterns (e.g. OID/version strings) only if explicitly safe
  if (/version|schema|urn:|xmlns/i.test(line)) return false;
  return true;
}

// 1-3. Fast static guardrails (privacy, git index, content contracts)
const privacyHits = [];
const cdnHits = [];
const localPathHits = [];
const oversizeHits = [];
const subsitesDir = path.join(ROOT, 'subsites');
const subsiteDirs = existsSync(subsitesDir)
  ? readdirSync(subsitesDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
  : [];

if (RUN_GUARDRAILS) {
  // 1. Scan all trackable text & binary files
  const files = walkTrackableFiles(ROOT);

  for (const { full, rel } of files) {
    const size = statSync(full).size;
    if (size > MAX_TRACKED_BYTES) {
      oversizeHits.push(`${rel} (${(size / 1024 / 1024).toFixed(2)} MB)`);
    }
    const ext = path.extname(full).toLowerCase();
    if (!TEXT_EXTS.has(ext) && path.basename(full) !== 'pre-commit') continue;
    // Skip this guardrail script itself for regex-definition false positives
    if (rel === 'scripts/check_guardrails.mjs') continue;

    const text = readFileSync(full, 'utf8');
    if (PRIVATE_KEY_RE.test(text)) {
      privacyHits.push(`${rel}: private key header`);
    }
    if (PHONE_RE.test(text) && !rel.endsWith('package-lock.json')) {
      privacyHits.push(`${rel}: phone-like number`);
    }
    if (!rel.endsWith('package-lock.json') && !rel.endsWith('-OFL.txt')) {
      const emails = text.match(EMAIL_RE) || [];
      for (const em of new Set(emails)) {
        if (!ALLOWED_EMAILS.has(em.toLowerCase()) && !em.endsWith('@types') && !em.includes('example.com')) {
          // Skip npm scoped packages or code annotations that look like emails? Regex requires TLD.
          privacyHits.push(`${rel}: unexpected email ${em}`);
        }
      }
    }
    if (hasLocalUserPath(text)) {
      localPathHits.push(rel);
    }
    if (
      PUBLIC_CDN_RE.test(text) &&
      !rel.endsWith('.md') &&
      !rel.endsWith('-OFL.txt') &&
      !rel.endsWith('package-lock.json')
    ) {
      cdnHits.push(rel);
    }
    if (!rel.endsWith('package-lock.json') && !rel.endsWith('.json')) {
      const lines = text.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const m = lines[i].match(PUBLIC_IPV4_RE);
        if (m) {
          for (const ip of m) {
            if (isLikelyPublicIp(ip, lines[i])) {
              privacyHits.push(`${rel}:${i + 1}: public IPv4 ${ip}`);
            }
          }
        }
      }
    }
  }

  check(privacyHits.length === 0, `Privacy & zero-entry redline clean (${privacyHits.length} hits)`);
  check(localPathHits.length === 0, `Zero hardcoded local user/workspace paths (${localPathHits.length} hits)`);
  check(cdnHits.length === 0, `Zero blocked external CDN references (${cdnHits.length} hits)`);
  check(oversizeHits.length === 0, `Zero single trackable file > 10 MB (${oversizeHits.length} hits)`);

  // 2. Git index / tracked hygiene check (when inside a git repo)
  if (existsSync(path.join(ROOT, '.git'))) {
    try {
      const tracked = execFileSync('git', ['ls-files', '--cached'], { cwd: ROOT, encoding: 'utf8' })
        .split(/\r?\n/)
        .filter(Boolean);
      const forbiddenTracked = tracked.filter(
        (f) =>
          f === '.env.deploy' ||
          f === '.env' ||
          f.startsWith('main/public/xinggui/') ||
          /^main\/public\/audio\/vinyl\/.*\.mp3$/i.test(f) ||
          f.includes('node_modules/') ||
          f.startsWith('main/dist/') ||
          f.startsWith('.scratch/'),
      );
      check(
        forbiddenTracked.length === 0,
        `Git index excludes private deploy config, vinyl MP3s, dist & subsite mirror (${forbiddenTracked.length} hits)`,
      );
      if (forbiddenTracked.length) {
        failures.push(`  Forbidden tracked files: ${forbiddenTracked.slice(0, 10).join(', ')}`);
      }

      // Enforce public-repo GitHub noreply commit author email (AGENTS.md redline #1)
      let authorEmail = '';
      try {
        authorEmail = execFileSync('git', ['config', 'user.email'], { cwd: ROOT, encoding: 'utf8' }).trim();
      } catch {
        authorEmail = '';
      }
      check(
        isAllowedGitAuthorEmail(authorEmail),
        'Git user.email uses GitHub noreply address (*@users.noreply.github.com)',
      );

      // Enforce .githooks/pre-commit stays LF and executable (100755) across macOS/Windows
      const preCommitPath = path.join(ROOT, '.githooks', 'pre-commit');
      const preCommitContent = existsSync(preCommitPath) ? readFileSync(preCommitPath, 'utf8') : '';
      const preCommitStage = execFileSync(
        'git',
        ['ls-files', '--stage', '--', '.githooks/pre-commit'],
        { cwd: ROOT, encoding: 'utf8' },
      ).trim();
      const hookCheck = validatePreCommitHook({
        content: preCommitContent,
        gitIndexLine: preCommitStage,
      });
      check(
        hookCheck.ok,
        hookCheck.ok
          ? '.githooks/pre-commit has LF line endings and executable mode 100755'
          : `.githooks/pre-commit hygiene failed: ${hookCheck.errors.join('; ')}`,
      );
    } catch (err) {
      failures.push(`git ls-files failed: ${err.message}`);
    }
  }

  // 3. Content data contract checks (essays.ts & works.ts slug uniqueness + subsites layout)
  function extractSlugs(relPath) {
    const txt = readFileSync(path.join(ROOT, relPath), 'utf8');
    return [...txt.matchAll(/^\s+slug:\s*'([a-z0-9-]+)'/gm)].map((m) => m[1]);
  }

  const essaySlugs = extractSlugs('main/src/data/essays.ts');
  const workSlugs = extractSlugs('main/src/data/works.ts');
  check(
    essaySlugs.length > 0 && new Set(essaySlugs).size === essaySlugs.length,
    `Essays data contract valid (${essaySlugs.length} unique slugs)`,
  );
  check(
    workSlugs.length > 0 && new Set(workSlugs).size === workSlugs.length,
    `Works data contract valid (${workSlugs.length} unique slugs)`,
  );

  const badSubsites = subsiteDirs.filter(
    (name) => !existsSync(path.join(subsitesDir, name, 'package.json')) || !existsSync(path.join(subsitesDir, name, 'vite.config.ts')),
  );
  check(
    subsiteDirs.length > 0 && badSubsites.length === 0,
    `Subsite slots valid (${subsiteDirs.join(', ')})`,
  );

  // Mechanical check: any Vite project importing shared/ must configure server.fs.allow
  const SHARED_IMPORT_RE = /(?:from|import)\s*\(?\s*['"][^'"]*shared\//;
  const FS_ALLOW_RE = /fs\s*:\s*\{[\s\S]*?allow\s*:/;
  const missingFsAllow = [];

  function importsShared(dir) {
    if (!existsSync(dir)) return false;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (importsShared(full)) return true;
      } else if (/\.(?:ts|tsx|js|mjs)$/.test(entry.name)) {
        if (SHARED_IMPORT_RE.test(readFileSync(full, 'utf8'))) return true;
      }
    }
    return false;
  }

  const viteProjects = [
    { label: 'main/', dir: path.join(ROOT, 'main') },
    ...subsiteDirs.map((name) => ({ label: `subsites/${name}/`, dir: path.join(subsitesDir, name) })),
  ];
  for (const proj of viteProjects) {
    if (!importsShared(path.join(proj.dir, 'src'))) continue;
    const viteCfg = path.join(proj.dir, 'vite.config.ts');
    const cfgText = existsSync(viteCfg) ? readFileSync(viteCfg, 'utf8') : '';
    if (!FS_ALLOW_RE.test(cfgText)) {
      missingFsAllow.push(proj.label);
    }
  }
  check(
    missingFsAllow.length === 0,
    `Vite projects importing shared/ declare server.fs.allow (${missingFsAllow.length} missing)`,
  );
  if (missingFsAllow.length) {
    failures.push(`  Add server.fs.allow to vite.config.ts in: ${missingFsAllow.join(', ')}`);
  }
}

// 4. Optional --full TypeScript typecheck & project lint across main + all subsites
if (RUN_TSC) {
  function runLocalTsc(projectDir, args, label) {
    const tscBin = path.join(projectDir, 'node_modules', 'typescript', 'bin', 'tsc');
    if (!existsSync(tscBin)) {
      check(false, `Missing typescript binary in ${label} (run npm ci first)`);
      return;
    }
    try {
      execFileSync(process.execPath, [tscBin, ...args], { cwd: projectDir, stdio: 'pipe' });
      check(true, `TypeScript typecheck passed: ${label}`);
    } catch (err) {
      check(false, `TypeScript typecheck failed in ${label}: ${err.stdout?.toString() || err.message}`);
    }
  }
  function runProjectLint(projectDir, label) {
    const pkgPath = path.join(projectDir, 'package.json');
    if (!existsSync(pkgPath)) return;
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    if (!pkg.scripts?.lint) return;
    try {
      const inv = buildNpmInvocation(['run', 'lint']);
      execFileSync(inv.command, inv.args, {
        cwd: projectDir,
        stdio: 'pipe',
      });
      check(true, `Lint passed: ${label}`);
    } catch (err) {
      const output = [err.stdout?.toString(), err.stderr?.toString()].filter(Boolean).join('\n') || err.message;
      check(false, `Lint failed in ${label}:\n${output}`);
    }
  }
  runLocalTsc(path.join(ROOT, 'main'), ['--noEmit'], 'main/');
  runProjectLint(path.join(ROOT, 'main'), 'main/');
  for (const name of subsiteDirs) {
    const dir = path.join(subsitesDir, name);
    runLocalTsc(dir, ['-b', '--noEmit'], `subsites/${name}/`);
    runProjectLint(dir, `subsites/${name}/`);
  }
}

// 5. Optional Node native unit tests (--with-tests / --tests-only / --full)
if (RUN_TESTS) {
  function collectUnitTests(dir, out = []) {
    if (!existsSync(dir)) return out;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        collectUnitTests(full, out);
      } else if (/\.test\.(?:ts|mjs)$/.test(entry.name)) {
        out.push(full);
      }
    }
    return out;
  }

  const unitTests = [
    ...collectUnitTests(path.join(ROOT, 'main', 'tests')),
    ...collectUnitTests(path.join(ROOT, 'shared')),
    ...collectUnitTests(path.join(ROOT, 'scripts')),
  ];
  if (unitTests.length === 0) {
    check(false, 'No Node unit test files found under main/tests/, shared/, or scripts/');
  } else {
    try {
      execFileSync(process.execPath, ['--test', ...unitTests], { cwd: ROOT, stdio: 'pipe' });
      const labels = unitTests.map((f) => path.relative(ROOT, f).replaceAll('\\', '/'));
      check(true, `Node unit tests passed (${labels.join(', ')})`);
    } catch (err) {
      const output = [err.stdout?.toString(), err.stderr?.toString()].filter(Boolean).join('\n') || err.message;
      check(false, `Node unit tests failed:\n${output}`);
    }
  }
}

// Report
for (const p of passes) console.log(`[PASS] ${p}`);
if (privacyHits.length) console.error('Privacy hits:', privacyHits.slice(0, 15));
if (localPathHits.length) console.error('Hardcoded local path hits:', localPathHits.slice(0, 15));
if (cdnHits.length) console.error('External CDN hits:', cdnHits.slice(0, 15));
if (oversizeHits.length) console.error('Oversize file hits:', oversizeHits.slice(0, 15));
for (const f of failures) console.error(`[FAIL] ${f}`);

console.log(`\nGuardrails summary: ${passes.length} passed, ${failures.length} failed.`);
process.exit(failures.length ? 1 : 0);
}

if (isExecutedDirectly(import.meta.url)) {
  runGuardrailsCli();
}
