<#
.SYNOPSIS
  Safely link or unlink node_modules junctions for isolated git worktrees.
.DESCRIPTION
  Prevents accidental deletion of primary workspace node_modules by strictly
  checking ReparsePoint attributes on unlink and refusing to run on the
  primary worktree itself.
#>
param(
  [ValidateSet('Link', 'Unlink')]
  [string]$Action = 'Link',
  [string]$SourceRoot = ''
)

$ErrorActionPreference = 'Stop'

function Normalize-WinPath([string]$PathValue) {
  return ([System.IO.Path]::GetFullPath($PathValue)).TrimEnd('\', '/').ToLowerInvariant()
}

$CurrentRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

if (-not $SourceRoot) {
  $wtLines = git -C $CurrentRoot worktree list --porcelain
  if ($LASTEXITCODE -ne 0) {
    throw "Failed to inspect git worktrees."
  }
  $firstWorktree = $wtLines | Where-Object { $_ -like 'worktree *' } | Select-Object -First 1
  if (-not $firstWorktree) {
    throw "Could not determine primary git worktree path."
  }
  $SourceRoot = $firstWorktree.Substring('worktree '.Length).Trim()
}

$SourceRoot = (Resolve-Path $SourceRoot).Path

if ((Normalize-WinPath $CurrentRoot) -eq (Normalize-WinPath $SourceRoot)) {
  throw "Refusing to modify node_modules on the primary workspace: $CurrentRoot"
}

$RelativeTargets = @('main\node_modules')
$SubsitesRoot = Join-Path $SourceRoot 'subsites'
if (Test-Path $SubsitesRoot) {
  Get-ChildItem -Path $SubsitesRoot -Directory | ForEach-Object {
    $candidate = Join-Path $_.FullName 'node_modules'
    if (Test-Path $candidate) {
      $RelativeTargets += "subsites\$($_.Name)\node_modules"
    }
  }
}

foreach ($rel in $RelativeTargets) {
  $src = Join-Path $SourceRoot $rel
  $dst = Join-Path $CurrentRoot $rel

  if ($Action -eq 'Link') {
    if (-not (Test-Path $src)) {
      Write-Warning "Source missing, skipping: $src"
      continue
    }
    if (Test-Path $dst) {
      $item = Get-Item -Force $dst
      if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
        Write-Host "[SKIP] Junction already exists: $rel" -ForegroundColor Yellow
        continue
      }
      throw "Real directory already exists at $dst; refusing to overwrite."
    }
    $parent = Split-Path -Parent $dst
    if (-not (Test-Path $parent)) {
      New-Item -ItemType Directory -Force -Path $parent | Out-Null
    }
    cmd /c mklink /J "`"$dst`"" "`"$src`"" | Out-Null
    if ($LASTEXITCODE -ne 0) {
      throw "mklink /J failed for $rel (exit $LASTEXITCODE)"
    }
    Write-Host "[LINKED] $rel -> $src" -ForegroundColor Green
  } else {
    if (-not (Test-Path $dst)) {
      Write-Host "[SKIP] Not present: $rel" -ForegroundColor Yellow
      continue
    }
    $item = Get-Item -Force $dst
    if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0) {
      throw "Refusing to remove non-junction directory: $dst"
    }
    cmd /c rmdir "`"$dst`"" | Out-Null
    if ($LASTEXITCODE -ne 0) {
      throw "rmdir failed for junction $rel (exit $LASTEXITCODE)"
    }
    Write-Host "[UNLINKED] $rel" -ForegroundColor Green
  }
}
