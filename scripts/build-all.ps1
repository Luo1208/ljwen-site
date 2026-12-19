<#
.SYNOPSIS
  Build all independent subsites under subsites/*, mirror each cleanly into
  main/public/<slug>/, build main/, and run deterministic guardrails.
#>
param(
  [switch]$SkipSubsites,
  [switch]$SkipGuardrails
)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$MainDir = Join-Path $Root 'main'
$SubsitesRoot = Join-Path $Root 'subsites'

if (-not $SkipSubsites -and (Test-Path $SubsitesRoot)) {
  $subsites = Get-ChildItem -Path $SubsitesRoot -Directory | Where-Object {
    Test-Path (Join-Path $_.FullName 'package.json')
  }
  foreach ($sub in $subsites) {
    Write-Host "`n=== Building subsite: $($sub.Name) ===" -ForegroundColor Cyan
    Push-Location $sub.FullName
    try {
      npm run build
      if ($LASTEXITCODE -ne 0) { throw "Subsite build failed: $($sub.Name)" }
    } finally {
      Pop-Location
    }

    $subDist = Join-Path $sub.FullName 'dist'
    $targetMirror = Join-Path $MainDir "public\$($sub.Name)"
    if (Test-Path $targetMirror) {
      Remove-Item -Recurse -Force $targetMirror
    }
    New-Item -ItemType Directory -Force -Path $targetMirror | Out-Null
    robocopy $subDist $targetMirror /E /NFL /NDL /NJH /NJS /NC /NS | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "robocopy failed syncing $($sub.Name) (exit $LASTEXITCODE)" }
    Write-Host "[OK] Mirrored subsites/$($sub.Name)/dist -> main/public/$($sub.Name)/" -ForegroundColor Green
  }
}

Write-Host "`n=== Building main site (空想阁 · LJWen) ===" -ForegroundColor Cyan
Push-Location $MainDir
try {
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "Main site build failed" }
} finally {
  Pop-Location
}

Write-Host "`n=== Running Node unit tests & guardrails ===" -ForegroundColor Cyan
Push-Location $Root
try {
  $guardrailFlag = if ($SkipGuardrails) { '--tests-only' } else { '--with-tests' }
  node scripts/check_guardrails.mjs $guardrailFlag
  if ($LASTEXITCODE -ne 0) { throw "Node unit tests or guardrails failed" }
} finally {
  Pop-Location
}

Write-Host "`n[DONE] Full workspace build succeeded -> main/dist/" -ForegroundColor Green
