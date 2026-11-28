# AFTERFALL: Earth-sized planet & hydrology lab (PowerShell 5.1 / 7+)
# Run from repository root: .\scripts\Start-EarthLab.ps1
param([int]$Port = 8765)
$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Page = Join-Path $Root 'cube-sphere\earth-lab\index.html'
if (-not (Test-Path $Page)) { throw "Earth-lab prototype not found at $Page" }
$Url = "http://127.0.0.1:$Port/cube-sphere/earth-lab/index.html"
$PythonArgs = $null
$Py = Get-Command py -ErrorAction SilentlyContinue
$Python = Get-Command python -ErrorAction SilentlyContinue
if ($Py) {
    $PythonArgs = @('-3', '-m', 'http.server', "$Port", '--bind', '127.0.0.1')
    $Exe = $Py.Source
} elseif ($Python) {
    $PythonArgs = @('-m', 'http.server', "$Port", '--bind', '127.0.0.1')
    $Exe = $Python.Source
} else {
    throw 'Python 3 not found. Install Python 3 (or Windows py launcher), then rerun.'
}
Write-Host "AFTERFALL Earth-lab (isolated prototype)" -ForegroundColor Cyan
Write-Host "Repository: $Root"
Write-Host "Server: $Url"
Write-Host 'Use Ctrl+C to stop the local web server.'
Push-Location $Root
try {
    Start-Process $Url
    & $Exe @PythonArgs
} finally {
    Pop-Location
}
