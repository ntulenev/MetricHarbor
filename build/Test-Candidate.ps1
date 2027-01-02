#requires -Version 7.0
# Run only against committed source. Each run has its own disposable checkout.
[CmdletBinding()]
param([ValidateRange(1,3)][int]$Cycles = 3)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$root = Split-Path $PSScriptRoot
$parent = [IO.DirectoryInfo]::new([IO.Path]::GetTempPath())
$name = "harbor-candidate-$([guid]::NewGuid().ToString('N'))"
$checkout = Join-Path $parent.FullName $name
$previous = $env:HARBOR_DLL
try {
    git clone --quiet --local --no-hardlinks $root $checkout
    Push-Location $checkout
    try {
        $baseline = $null
        Write-Output "Commit $(git rev-parse HEAD), SDK $(dotnet --version), Node $(node --version)"
        dotnet --list-runtimes | ForEach-Object { ($_ -split ' \[')[0] }
        for ($cycle=1; $cycle -le $Cycles; $cycle++) {
            $env:HARBOR_DLL = $null
            node build/check-release.mjs
            npm ci --prefer-offline --no-audit --no-fund
            dotnet restore src/MetricHarbor.slnx
            dotnet build src/MetricHarbor.slnx --no-restore -v:q
            dotnet format src/MetricHarbor.slnx --no-restore --verify-no-changes
            dotnet test src/MetricHarbor.slnx --no-build --logger "console;verbosity=normal"
            npm run typecheck
            npm run test:client
            node tests/access.mjs
            node tests/workspace.mjs
            node tests/data.mjs
            node tests/demo.mjs
            node tests/quality.mjs
            node tests/reports.mjs
            node tests/proposals.mjs
            node tests/upgrade.mjs
            npx playwright install chromium --only-shell
            node tests/recovery.mjs
            node tests/decision-restore.mjs
            node tests/portfolio-restore.mjs
            npm run test:e2e -- --workers=2 --reporter=list
            dotnet publish src/MetricHarbor -c Release --no-restore
            $stage = Join-Path $checkout ".git/published-$cycle"
            $output = 'src/MetricHarbor/bin/Release/net10.0/publish'
            Copy-Item -LiteralPath $output -Destination $stage -Recurse
            $env:HARBOR_DLL = (Resolve-Path (Join-Path $stage 'MetricHarbor.dll')).Path
            $manifest = node build/publish-manifest.mjs $stage
            $identity = ($manifest | ConvertFrom-Json).comparisonSha256
            Write-Output "Cycle $cycle publish manifest $manifest"
            if ($baseline -and $identity -ne $baseline) { throw 'Published file set changed between cycles' }
            $baseline = $identity
            node tests/demo.mjs
            npx playwright test timeline.spec.js chart-regressions.spec.js page-consistency.spec.js comparison.spec.js project-setup.spec.js --workers=2 --reporter=list
            if (git status --porcelain) { throw 'Unexpected changes after verification' }
            $files = Get-ChildItem src -Recurse -File | Measure-Object Length -Sum
            Write-Output "Cycle $cycle passed with $($files.Count) files and $($files.Sum) bytes under src."
            foreach ($directory in Get-ChildItem -LiteralPath src -Directory) {
                $part = Get-ChildItem -LiteralPath $directory.FullName -Recurse -File | Measure-Object Length -Sum
                Write-Output "Cycle $cycle $($directory.Name) $($part.Count) files $($part.Sum) bytes"
            }
            ./build/Clean.ps1
            if ($cycle -lt $Cycles) { ./build/Clean.ps1 -Apply }
        }
        ./build/Test-Clean.ps1
    } finally { Pop-Location }
} finally {
    $env:HARBOR_DLL = $previous
    if (Test-Path -LiteralPath $checkout) {
        $resolved = (Resolve-Path -LiteralPath $checkout).Path
        if ($resolved -ne $checkout -or (Split-Path $resolved) -ne $parent.FullName.TrimEnd('/','\') -or
            (Split-Path $resolved -Leaf) -ne $name) { throw "Unexpected checkout path $resolved" }
        Remove-Item -Recurse -Force -LiteralPath $resolved
    }
}
