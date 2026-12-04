[CmdletBinding()]
param(
  [string]$Description = "Local full-project backup."
)

$ErrorActionPreference = "Stop"

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$backupRoot = "C:\Users\wdoman\Desktop\apdf-app-backups"
$timestamp = Get-Date -Format "yyyy-MM-dd-HHmm"
$backupName = "backup-$timestamp"
$backupPath = Join-Path $backupRoot $backupName

New-Item -ItemType Directory -Path $backupRoot -Force | Out-Null
if (Test-Path -LiteralPath $backupPath) {
  $backupName = "{0}-{1}" -f $backupName, (Get-Date -Format "ssfff")
  $backupPath = Join-Path $backupRoot $backupName
}
New-Item -ItemType Directory -Path $backupPath -Force | Out-Null

$excludedDirectories = @(
  (Join-Path $projectRoot "node_modules"),
  (Join-Path $projectRoot ".next"),
  (Join-Path $projectRoot ".git"),
  (Join-Path $projectRoot "backups")
)

$robocopyArguments = @(
  $projectRoot,
  $backupPath,
  "/E",
  "/COPY:DAT",
  "/DCOPY:DAT",
  "/R:2",
  "/W:1",
  "/XJ",
  "/XD"
) + $excludedDirectories

& robocopy @robocopyArguments
$robocopyExitCode = $LASTEXITCODE
if ($robocopyExitCode -ge 8) {
  throw "Robocopy failed with exit code $robocopyExitCode. Partial backup: $backupPath"
}

$gitCommit = (& git -C $projectRoot log -1 --format="%H %s" 2>$null | Out-String).Trim()
if ([string]::IsNullOrWhiteSpace($gitCommit)) {
  $gitCommit = "Unavailable (project is not a Git repository or has no commits)."
}

$backupDate = Get-Date -Format "yyyy-MM-dd HH:mm:ss zzz"
$info = @(
  "Backup date: $backupDate",
  "Last Git commit: $gitCommit",
  "Description: $Description",
  "Excluded directories: node_modules, .next, .git, backups"
)
Set-Content -LiteralPath (Join-Path $backupPath "backup-info.txt") -Value $info -Encoding UTF8

Write-Output "Backup created at: $backupPath"
Write-Output "Robocopy exit code: $robocopyExitCode"