#requires -Version 7.0
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$parent = [IO.DirectoryInfo]::new([IO.Path]::GetTempPath())
$name = "harbor-check-$([guid]::NewGuid().ToString('N'))"
$checkout = Join-Path $parent.FullName $name
function Invoke-ControlBuild([string]$Project,[string]$Code,[string]$Expected,[bool]$VisualStudio) {
    $file = Join-Path $checkout "src/$Project/Control.cs"
    Set-Content -LiteralPath $file -Value $Code
    try {
        $path = "src/$Project/$Project.csproj"
        $log = if ($VisualStudio) { & $msbuild $path -v:q } else { dotnet build $path --no-restore -v:q }
        if ($Expected) {
            if (!$LASTEXITCODE -or ($log -join ' ') -notmatch $Expected) { throw "Expected $Expected in $log" }
        } elseif ($LASTEXITCODE) { throw "Unexpected failure: $log" }
    } finally { Remove-Item -LiteralPath $file }
}
try {
    git clone --quiet --local --no-hardlinks $root $checkout
    if ($LASTEXITCODE) { throw 'Clone failed' }
    Push-Location $checkout
    try {
        npm ci
        if ($LASTEXITCODE) { throw 'Dependency restore failed' }
        $msbuild = if ($IsWindows) {
            $locator = "${env:ProgramFiles(x86)}/Microsoft Visual Studio/Installer/vswhere.exe"
            if (Test-Path $locator) { & $locator -latest -products '*' -find 'MSBuild\**\Bin\MSBuild.exe' | Select-Object -First 1 }
        }
        foreach ($vs in $false,$true) {
            if ($vs -and !$msbuild) { continue }
            if ($vs) { & $msbuild src/MetricHarbor.slnx -restore -t:Rebuild -v:q }
            else { dotnet build src/MetricHarbor.slnx -t:Rebuild -v:q }
            if ($LASTEXITCODE) { throw 'Clean build failed' }
            $type = 'internal sealed class Control { internal Control() {} public int Value => 1; public void Start() {} }'
            Invoke-ControlBuild Models $type 'MH0001' $vs
            Invoke-ControlBuild Models.Tests $type '' $vs
            Invoke-ControlBuild Models.Tests 'interface IOne {} interface ITwo {}' 'MH0001' $vs
            Invoke-ControlBuild Models.Tests 'class Outer { private class Inner {} }' 'MH0001' $vs
            Invoke-ControlBuild Models "/// <summary>Inline</summary>`ninternal class Inline {}" 'MH0001' $vs
            Invoke-ControlBuild Models "/// <summary>`n/// Contract.`n/// </summary>`ninternal record Probe(int Value);" 'Document parameter' $vs
            Invoke-ControlBuild MetricHarbor 'internal class Raw(IConfiguration configuration) {}' 'Resolve configuration' $vs
            Invoke-ControlBuild MetricHarbor 'internal class Log(ILogger? logger=null) {}' 'Require a logger' $vs
            Invoke-ControlBuild MetricHarbor 'internal class Route(List<MetricHarbor.Abstractions.IDatabase> db) {}' 'application ports' $vs
            Invoke-ControlBuild Models.Tests 'class Test { int _value; void Change() => _value++; }' 'fields and constants' $vs
            Invoke-ControlBuild Models "/// <inheritdoc/>`ninternal class NoContract {}" 'inherited contract' $vs
            Invoke-ControlBuild Models "/// <summary>`n/// Declaration.`n/// </summary>`n/// <param name=`"Phantom`">`n/// Missing.`n/// </param>`ninternal class Extra {}" 'actual parameter' $vs
            Invoke-ControlBuild Models "/// <summary>`n/// Disposable control.`n/// </summary>`ninternal class Valid : System.IDisposable {`n    /// <inheritdoc/>`n    public void Dispose() {}`n}" '' $vs
            Invoke-ControlBuild MetricHarbor 'internal class Late { public Late(ILogger log) { var copy=log; ArgumentNullException.ThrowIfNull(log); } }' 'Require a logger' $vs
            Invoke-ControlBuild MetricHarbor 'namespace Other; internal class Composition(IConfiguration c) {}' 'Resolve configuration' $vs
            Invoke-ControlBuild MetricHarbor 'internal class InlineLog { void Run() { Action<ILogger> log = x => x.LogInformation("Hi"); } }' 'Require a logger' $vs
            Invoke-ControlBuild MetricHarbor 'internal class LocalLog { void Run() { void Log(ILogger x) { x.LogInformation("Hi"); } } }' 'Require a logger' $vs
            Invoke-ControlBuild Models 'class Limit { const int maximumCount = 5; }' 'upper snake case' $vs
            Invoke-ControlBuild MetricHarbor 'internal class Fallback { object Get() => Microsoft.Extensions.Logging.Abstractions.NullLogger.Instance; }' 'configured logger' $vs
            Invoke-ControlBuild Models ('class TooLong {} //' + ('x' * 110)) 'max_line_length' $vs
            Invoke-ControlBuild Abstractions 'interface IRaw { void Save(System.Guid id); }' 'typed identifier' $vs
            Invoke-ControlBuild Models 'class Limit { bool Large(int[] x) => x.Length > 50; }' 'size limits' $vs
            Invoke-ControlBuild Models.Tests 'class Input { bool Large(int[] x) => x.Length > 50; }' '' $vs
            Invoke-ControlBuild Logic 'class Port { void Save(System.Guid id) {} }' 'typed identifier' $vs
            Invoke-ControlBuild Persistence 'class Reader { System.Guid Get() => default; }' 'typed identifier' $vs
            Invoke-ControlBuild Logic 'class Wire { System.Text.Json.JsonElement raw; }' 'outside Logic' $vs
            Invoke-ControlBuild Models 'class Wrong { private class Undocumented {} }' 'Document the declaration' $vs
            # Finish with a successful compiler invocation so CI sees the restored test project.
            Invoke-ControlBuild Models.Tests $type '' $vs
            Write-Output "Analyzer controls passed (Visual Studio = $vs)"
        }
    } finally { Pop-Location }
} finally {
    if (Test-Path -LiteralPath $checkout) {
        $folder = Get-Item -LiteralPath $checkout -Force
        if ($folder.Name -cne $name -or $folder.Parent.FullName -ne $parent.FullName.TrimEnd([IO.Path]::DirectorySeparatorChar) -or
            ($folder.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw "Unexpected sandbox: $checkout" }
        Remove-Item -LiteralPath $folder.FullName -Recurse -Force
    }
}
