<#
.SYNOPSIS
  Windows PowerShell compatibility wrapper for scripts/worktree-deps.mjs.
#>
param(
  [ValidateSet('Link', 'Unlink')]
  [string]$Action = 'Link',
  [string]$SourceRoot = ''
)

$ErrorActionPreference = 'Stop'
$nodeArgs = @((Join-Path $PSScriptRoot 'worktree-deps.mjs'), '--action', $Action)
if ($SourceRoot) {
  $nodeArgs += @('--source-root', $SourceRoot)
}

& node @nodeArgs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
