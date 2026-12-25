<#
.SYNOPSIS
  Windows PowerShell compatibility wrapper for scripts/build-all.mjs.
#>
param(
  [switch]$SkipSubsites,
  [switch]$SkipGuardrails
)

$ErrorActionPreference = 'Stop'
$nodeArgs = @((Join-Path $PSScriptRoot 'build-all.mjs'))
if ($SkipSubsites) { $nodeArgs += '--skip-subsites' }
if ($SkipGuardrails) { $nodeArgs += '--skip-guardrails' }

& node @nodeArgs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
