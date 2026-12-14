<#
.SYNOPSIS
  Start local dev server for main site or a specific subsite.
.EXAMPLE
  pwsh -File scripts/dev.ps1
  pwsh -File scripts/dev.ps1 -Target xinggui
#>
param(
  [string]$Target = 'main'
)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

if ($Target -eq 'main') {
  $dir = Join-Path $Root 'main'
} else {
  $dir = Join-Path $Root "subsites\$Target"
}

if (-not (Test-Path (Join-Path $dir 'package.json'))) {
  throw "Target '$Target' not found at $dir"
}

Push-Location $dir
try {
  npm run dev
} finally {
  Pop-Location
}
