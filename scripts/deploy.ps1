<#
.SYNOPSIS
  Windows PowerShell compatibility wrapper for scripts/deploy.mjs.
#>
param(
  [switch]$SkipBuild,
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$nodeArgs = @((Join-Path $PSScriptRoot 'deploy.mjs'))
if ($SkipBuild) { $nodeArgs += '--skip-build' }
if ($DryRun) { $nodeArgs += '--dry-run' }

& node @nodeArgs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
