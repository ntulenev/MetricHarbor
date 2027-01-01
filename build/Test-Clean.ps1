#requires -Version 7.0
# Exercise the real cleanup script in a temporary checkout. Requires Git, with no external test modules.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$parent = [IO.DirectoryInfo]::new([IO.Path]::GetTempPath())
$name = "dotnet-clean-$([guid]::NewGuid().ToString('N'))"
$sandbox = Join-Path $parent.FullName $name
$checkout = Join-Path $sandbox 'checkout'
$clean = Join-Path $checkout 'build/Clean.ps1'

function New-FixtureFile([string]$Relative, [string]$Content = 'test') {
    $file = Join-Path $checkout $Relative
    $null = [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($file))
    [IO.File]::WriteAllText($file, $Content)
}

function Assert-FixturePath([string]$Relative, [bool]$Exists) {
    if ((Test-Path -LiteralPath (Join-Path $checkout $Relative)) -ne $Exists) {
        throw "Unexpected existence of $Relative. Expected $Exists."
    }
}

function Assert-CleanupBlocked([string]$Reason) {
    try { & $clean -Apply | Out-Null }
    catch {
        if ($_.Exception.Message -notmatch $Reason) { throw }
        Assert-FixturePath 'src/App/bin/Debug/app.dll' $true
        return
    }
    throw "Expected cleanup to stop for $Reason"
}

$null = New-Item -ItemType Directory -Path $sandbox
try {
    New-FixtureFile 'src/App.slnx' '<Solution><Project Path="App/App.csproj"/></Solution>'
    New-FixtureFile 'Tools.slnx' '<Solution><Folder Name="/Tests/"><Project Path="tests/Suite/Suite.csproj"/></Folder></Solution>'
    New-FixtureFile 'src/App/App.csproj'
    New-FixtureFile 'src/App/bin/Debug/app.dll'
    New-FixtureFile 'src/App/obj/Release/cache'
    New-FixtureFile 'tests/Suite/Suite.csproj'
    New-FixtureFile 'tests/Suite/obj/cache'
    New-FixtureFile 'build/bin/tool'
    New-FixtureFile 'artifacts/publish/app.dll'
    New-FixtureFile '../external/bin/keep'
    New-FixtureFile '../external/External.csproj'
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Clean.ps1') -Destination $clean
    git -C $checkout init --quiet
    if ($LASTEXITCODE) { throw 'Fixture Git init failed.' }

    & $clean | Out-Null
    Assert-FixturePath 'src/App/bin/Debug/app.dll' $true
    & $clean -Apply -WhatIf | Out-Null
    Assert-FixturePath 'src/App/obj/Release/cache' $true
    Assert-FixturePath 'tests/Suite/obj/cache' $true

    $active = "tests/Suite/bin/TestRuns/.active-$PID.lock"
    New-FixtureFile $active
    Assert-CleanupBlocked 'Active test process'
    Assert-FixturePath $active $true
    Remove-Item -LiteralPath (Join-Path $checkout $active)
    Remove-Item -LiteralPath (Join-Path $checkout 'tests/Suite/bin/TestRuns')
    Remove-Item -LiteralPath (Join-Path $checkout 'tests/Suite/bin')

    New-FixtureFile 'External.slnx' '<Solution><Project Path="../external/External.csproj"/></Solution>'
    Assert-CleanupBlocked 'outside the checkout'
    Remove-Item -LiteralPath (Join-Path $checkout 'External.slnx')

    New-FixtureFile 'tests/Suite/obj/.git'
    Assert-CleanupBlocked 'Nested repository'
    Remove-Item -LiteralPath (Join-Path $checkout 'tests/Suite/obj/.git') -Force
    New-FixtureFile 'Missing.slnx' '<Solution><Project Path="Missing.csproj"/></Solution>'
    Assert-CleanupBlocked 'Missing'
    Remove-Item -LiteralPath (Join-Path $checkout 'Missing.slnx')
    $kind = if ($IsWindows) { 'Junction' } else { 'SymbolicLink' }
    foreach ($relative in 'tests/Suite/bin', 'tests/Suite/obj/link') {
        $redirect = Join-Path $checkout $relative
        $null = New-Item -ItemType $kind -Path $redirect -Target (Join-Path $sandbox 'external')
        try { Assert-CleanupBlocked 'link' }
        finally { Remove-Item -LiteralPath $redirect -Force }
    }
    Assert-FixturePath '../external/bin/keep' $true

    git -C $checkout add --force -- tests/Suite/obj/cache
    if ($LASTEXITCODE) { throw 'Fixture Git add failed.' }
    Assert-CleanupBlocked 'tracked'
    Assert-FixturePath 'tests/Suite/obj/cache' $true
    git -C $checkout rm --cached --quiet -- tests/Suite/obj/cache
    if ($LASTEXITCODE) { throw 'Fixture Git reset failed.' }

    & $clean -Apply | Out-Null
    foreach ($path in 'src/App/bin', 'src/App/obj', 'tests/Suite/obj') { Assert-FixturePath $path $false }
    & $clean -Apply | Out-Null
    foreach ($path in 'src/App/App.csproj', 'build/bin/tool', 'artifacts/publish/app.dll', '../external/bin/keep') {
        Assert-FixturePath $path $true
    }
    # Exercise Git's actual hook dispatch in the fixture, including an idempotent install.
    $install = Join-Path $checkout 'build/Install-MergeCleanup.ps1'
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Install-MergeCleanup.ps1') -Destination $install
    git -C $checkout config user.name "Example builder"
    git -C $checkout config user.email "builder@example.invalid"
    # Keep path expansion inside the fixture on every platform.
    git -C $checkout add -- src/App.slnx src/App/App.csproj tests/Suite/Suite.csproj Tools.slnx `
        build/Clean.ps1 build/Install-MergeCleanup.ps1
    if ($LASTEXITCODE) { throw 'Could not stage fixture.' }
    git -C $checkout commit --quiet -m "Initial fixture"
    if ($LASTEXITCODE) { throw 'Could not commit fixture.' }
    $base = git -C $checkout branch --show-current
    git -C $checkout switch --quiet -c feature/fixture
    git -C $checkout commit --quiet --allow-empty -m "Fixture branch"
    git -C $checkout switch --quiet $base
    if ($LASTEXITCODE) { throw 'Could not switch fixture branch.' }
    & $install | Out-Null
    & $install | Out-Null
    New-FixtureFile 'src/App/bin/TestRuns/gallery/temporary.png'
    New-FixtureFile 'tests/Suite/obj/cache'
    git -C $checkout merge --no-ff --quiet feature/fixture -m "Merge fixture"
    if ($LASTEXITCODE) { throw 'Could not merge fixture.' }
    Assert-FixturePath 'src/App/bin' $false
    Assert-FixturePath 'tests/Suite/obj' $false
    Assert-FixturePath 'artifacts/publish/app.dll' $true
    New-FixtureFile '.git/hooks/post-merge' 'existing hook'
    try {
        & $install | Out-Null
        throw 'Expected existing hook refusal.'
    } catch {
        if ($_.Exception.Message -notmatch 'needs to be preserved') { throw }
    }
    if ([IO.File]::ReadAllText((Join-Path $checkout '.git/hooks/post-merge')) -cne 'existing hook') {
        throw 'The install modified another hook.'
    }
    Write-Output 'Cleanup checks passed.'
} finally {
    $folder = Get-Item -LiteralPath $sandbox -Force
    if ($folder.Name -cne $name -or $folder.Parent.FullName -ne $parent.FullName.TrimEnd([IO.Path]::DirectorySeparatorChar) -or
        ($folder.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "Unexpected fixture path: $sandbox"
    }
    Remove-Item -LiteralPath $folder.FullName -Recurse -Force
}

