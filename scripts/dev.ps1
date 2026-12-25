<#
.SYNOPSIS
  Windows PowerShell compatibility wrapper for scripts/dev.mjs.
.EXAMPLE
  pwsh -File scripts/dev.ps1
  pwsh -File scripts/dev.ps1 -Target xinggui
#>
param(
  [string]$Target = 'main'
)

$ErrorActionPreference = 'Stop'
& node (Join-Path $PSScriptRoot 'dev.mjs') --target $Target
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
