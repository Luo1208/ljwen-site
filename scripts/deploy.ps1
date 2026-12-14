<#
.SYNOPSIS
  Safely deploy built static output (main/dist/) to the remote static directory
  configured in local gitignored `.env.deploy`, without touching Caddyfile or
  breaking Docker bind-mount inodes.
#>
param(
  [switch]$SkipBuild,
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$EnvFile = Join-Path $Root '.env.deploy'

if (-not (Test-Path $EnvFile)) {
  throw "Missing .env.deploy! Copy .env.deploy.example to .env.deploy and fill in your SSH alias."
}

$cfg = @{}
foreach ($line in Get-Content $EnvFile) {
  $t = $line.Trim()
  if (-not $t -or $t.StartsWith('#')) { continue }
  $parts = $t -split '=', 2
  if ($parts.Length -eq 2) { $cfg[$parts[0].Trim()] = $parts[1].Trim() }
}

$SshHost = $cfg['DEPLOY_SSH_HOST']
$RemoteDir = $cfg['DEPLOY_REMOTE_DIR']
$PublicUrl = $cfg['DEPLOY_PUBLIC_URL']
if (-not $SshHost -or -not $RemoteDir) {
  throw "DEPLOY_SSH_HOST and DEPLOY_REMOTE_DIR must be set in .env.deploy"
}

if (-not $SkipBuild) {
  & (Join-Path $PSScriptRoot 'build-all.ps1')
  if ($LASTEXITCODE -ne 0) { throw "Build failed; aborting deploy." }
}

$DistDir = Join-Path $Root 'main\dist'
if (-not (Test-Path (Join-Path $DistDir 'index.html'))) {
  throw "main/dist/index.html missing. Run scripts/build-all.ps1 first."
}

# Verify vinyl audio presence notice (not blocking, just informative)
$vinylCount = (Get-ChildItem -Path (Join-Path $DistDir 'audio\vinyl') -Filter '*.mp3' -ErrorAction SilentlyContinue).Count
Write-Host "[INFO] Packaged vinyl tracks in dist: $vinylCount MP3 file(s)" -ForegroundColor Cyan

if ($DryRun) {
  Write-Host "[DRY-RUN] Would archive $DistDir and extract inside ${SshHost}:${RemoteDir} (preserving bind-mount inode, never touching Caddyfile)." -ForegroundColor Yellow
  exit 0
}

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$tmpTar = Join-Path $env:TEMP "ljwen-dist-$stamp.tar.gz"
$remoteTar = "/tmp/ljwen-dist-$stamp.tar.gz"

try {
  Write-Host "=== 1. Packing main/dist/ ===" -ForegroundColor Cyan
  tar -czf $tmpTar -C $DistDir .
  if ($LASTEXITCODE -ne 0) { throw "tar pack failed" }
  $tarMb = [Math]::Round((Get-Item $tmpTar).Length / 1MB, 2)
  Write-Host "[OK] Packed $tarMb MB -> $tmpTar" -ForegroundColor Green

  Write-Host "=== 2. Uploading archive to $SshHost ===" -ForegroundColor Cyan
  scp $tmpTar "${SshHost}:${remoteTar}"
  if ($LASTEXITCODE -ne 0) { throw "scp upload failed" }

  Write-Host "=== 3. Updating remote static directory in-place (preserving mount inode) ===" -ForegroundColor Cyan
  $remoteCmd = "set -e; test -d '$RemoteDir'; find '$RemoteDir' -mindepth 1 -maxdepth 1 -exec rm -rf {} +; tar -xzf '$remoteTar' -C '$RemoteDir'; rm -f '$remoteTar'; ls -la '$RemoteDir' | head -n 12"
  ssh $SshHost $remoteCmd
  if ($LASTEXITCODE -ne 0) { throw "Remote extract failed" }

  if ($PublicUrl) {
    Write-Host "=== 4. Verifying live endpoints ===" -ForegroundColor Cyan
    foreach ($ep in @("$PublicUrl/", "$PublicUrl/about/", "$PublicUrl/xinggui/")) {
      $code = curl.exe -sS -o NUL -w '%{http_code}' $ep
      if ($code -ne '200') { throw "Live verification failed for $ep (HTTP $code)" }
      Write-Host "[PASS] $ep -> HTTP $code" -ForegroundColor Green
    }
  }
  Write-Host "`n[DEPLOY COMPLETE] Static site updated cleanly (Caddyfile untouched)." -ForegroundColor Green
} finally {
  if (Test-Path $tmpTar) { Remove-Item -Force $tmpTar -ErrorAction SilentlyContinue }
}
