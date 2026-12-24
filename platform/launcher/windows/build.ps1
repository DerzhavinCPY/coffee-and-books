$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..'))
$compiler = Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $compiler)) {
    $compiler = Join-Path $env:SystemRoot 'Microsoft.NET\Framework\v4.0.30319\csc.exe'
}
if (-not (Test-Path -LiteralPath $compiler)) { throw 'Не найден системный компилятор .NET Framework.' }
$output = Join-Path $root 'Coffee and Books Windows 10 и 11.exe'
& $compiler /nologo /target:winexe /platform:anycpu /optimize+ /debug- /codepage:65001 /utf8output "/win32manifest:$(Join-Path $PSScriptRoot 'app.manifest')" /reference:System.dll /reference:System.Windows.Forms.dll "/out:$output" (Join-Path $PSScriptRoot 'Program.cs')
if ($LASTEXITCODE -ne 0) { throw 'Не удалось собрать Coffee and Books Windows 10 и 11.exe.' }
if (-not (Test-Path -LiteralPath $output)) { throw 'EXE не создан.' }
Get-Item -LiteralPath $output | Select-Object FullName, Length
