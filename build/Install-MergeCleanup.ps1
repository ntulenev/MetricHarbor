#requires -Version 7.0
# Install only in this checkout's default hooks directory. Never replace an existing hook.
[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$root = [IO.Directory]::GetParent($PSScriptRoot).FullName
$top = git -C $root rev-parse --show-toplevel
if ($LASTEXITCODE -or [IO.Path]::GetFullPath($top) -ne $root) { throw 'Cannot verify checkout.' }
$path = git -C $root rev-parse --git-path hooks
if ($LASTEXITCODE -or [IO.Path]::GetFullPath($path, $root) -ne (Join-Path $root '.git/hooks')) {
    throw 'Custom or shared hooks directory. Add the cleanup command to your own post-merge hook.'
}
$directory = Join-Path $root '.git'
foreach ($name in '.git', '.git/hooks', '.git/hooks/post-merge') {
    $entry = Join-Path $root $name
    if ((Test-Path -LiteralPath $entry) -and
        ((Get-Item -LiteralPath $entry -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "Refusing to follow a link at $entry"
    }
}
$hooks = Join-Path $directory 'hooks'
$null = [IO.Directory]::CreateDirectory($hooks)
$target = Join-Path $hooks 'post-merge'
$content = @'
#!/bin/sh
# MetricHarbor checkout cleanup
if [ -f ./build/Clean.ps1 ]; then
    pwsh -NoLogo -NoProfile -File ./build/Clean.ps1 -Apply || {
        echo 'Merge completed. Cleanup failed. Check the output and rerun ./build/Clean.ps1 -Apply.' >&2
        exit 1
    }
fi
'@
$content = $content.Replace("`r", '') + "`n"
if (Test-Path -LiteralPath $target) {
    if ([IO.File]::ReadAllText($target) -cne $content) {
        throw 'An existing post-merge hook needs to be preserved. Add the cleanup command to it manually.'
    }
} else {
    $stream = [IO.File]::Open($target, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write)
    try { $stream.Write([Text.Encoding]::UTF8.GetBytes($content)) }
    finally { $stream.Dispose() }
}
if (!$IsWindows) {
    $mode = [IO.File]::GetUnixFileMode($target) -bor [IO.UnixFileMode]::UserExecute
    [IO.File]::SetUnixFileMode($target, $mode)
}
Write-Output "Merge cleanup enabled in $root"
