# AFTERFALL: start the isolated Earth-sized lab on Windows PowerShell 5.1 / 7.
# From repository root: .\scripts\Start-EarthLab.ps1
param([ValidateRange(1024,65535)][int]$Port = 8765)
$ErrorActionPreference='Stop'
$Root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Page=Join-Path $Root 'cube-sphere\earth-lab\index.html'
if (-not (Test-Path $Page)) { throw "Earth lab is not present: $Page" }
$Url="http://127.0.0.1:$Port/cube-sphere/earth-lab/index.html"
$Python=Get-Command python -ErrorAction SilentlyContinue
$Py=Get-Command py -ErrorAction SilentlyContinue
if ($Python) {
    $Executable=$Python.Source
    $Arguments=@('-m','http.server',"$Port",'--bind','127.0.0.1')
} elseif ($Py) {
    $Executable=$Py.Source
    $Arguments=@('-3','-m','http.server',"$Port",'--bind','127.0.0.1')
} else {
    throw 'Python 3 is missing. Install Python 3 and reopen PowerShell.'
}
Write-Host 'AFTERFALL – Isolated Earth-size and hydrology lab' -ForegroundColor Cyan
Write-Host "Repository: $Root"
Write-Host "URL: $Url"
$Server=$null
try {
    $Server=Start-Process -FilePath $Executable -ArgumentList $Arguments -WorkingDirectory $Root -PassThru -WindowStyle Hidden
    $Ready=$false
    for ($Try=0; $Try -lt 30; $Try++) {
        Start-Sleep -Milliseconds 200
        if ($Server.HasExited) { throw "Local web server exited with code $($Server.ExitCode). Is port $Port already in use?" }
        try {
            $Response=Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
            if ($Response.StatusCode -eq 200) { $Ready=$true;break }
        } catch {
            # The server may still be starting; retry.
        }
    }
    if (-not $Ready) { throw "Local web server did not become ready at $Url" }
    Start-Process $Url
    Write-Host 'Page opened. Check WASD movement, globe and river/lake overlay.' -ForegroundColor Green
    Write-Host 'Press Enter here to stop the local server.'
    [void](Read-Host)
} finally {
    if ($Server -and -not $Server.HasExited) {
        Stop-Process -Id $Server.Id -Force -ErrorAction SilentlyContinue
    }
}
