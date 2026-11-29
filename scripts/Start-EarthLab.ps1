# AFTERFALL EarthLab L1.1 - Windows PowerShell 5.1 / 7.
# Run from project root: .\scripts\Start-EarthLab.ps1
# Uses a small Node server with explicit MIME for .mjs ES modules.
# Automatically avoids stale servers by selecting an unused local port.
param([ValidateRange(1024,65535)][int]$Port = 8765)
$ErrorActionPreference='Stop'
$Root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$ServerJs=Join-Path $PSScriptRoot 'earth-lab-server.cjs'
$RequiredFiles=@(
    'cube-sphere\earth-lab\index.html',
    'cube-sphere\earth-lab\earth-app.mjs',
    'cube-sphere\earth-lab\earth-model.mjs',
    'cube-sphere\earth-lab\hydrology-model.mjs',
    'cube-sphere\earth-lab\hydrology-calibration.mjs',
    'cube-sphere\earth-lab\regional-hydrology.mjs',
    'cube-sphere\earth-lab\coupled-hydrology.mjs',
    'cube-sphere\earth-lab\hydrology-inspector.mjs',
    'cube-sphere\earth-lab\hydrology-analysis-map.mjs',
    'cube-sphere\earth-lab\watershed-supercluster.mjs',
    'cube-sphere\earth-lab\planet-climate-biomes.mjs',
    'cube-sphere\earth-lab\polar-seasonal-lighting.mjs',
    'cube-sphere\earth-lab\climate-hydrology-h5.mjs',
    'cube-sphere\earth-lab\watershed-inflow-h51.mjs',
    'cube-sphere\planet-scale.mjs'
)
foreach ($Relative in $RequiredFiles) {
    $Full=Join-Path $Root $Relative
    if (-not (Test-Path -LiteralPath $Full -PathType Leaf)) {
        throw "MISSING FILE: $Full. From this project folder, run: git pull --ff-only origin feature/global-watershed-inflow-h51"
    }
}
if (-not (Test-Path $ServerJs)) {
    throw "Updated local server missing: $ServerJs. Run git pull --ff-only origin feature/global-watershed-inflow-h51"
}
$Node=Get-Command node -ErrorAction SilentlyContinue
if (-not $Node) { throw 'Node.js is missing. Install the current Node.js LTS and reopen PowerShell.' }

function Test-PortFree([int]$Candidate) {
    $Socket=New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback,$Candidate)
    try { $Socket.Start();return $true }
    catch [System.Net.Sockets.SocketException] { return $false }
    finally { $Socket.Stop() }
}
$RequestedPort=$Port
while (-not (Test-PortFree $Port)) {
    $Port++
    if ($Port -gt 65535 -or $Port -gt $RequestedPort+50) {
        throw 'No free local port found within 50 ports of the requested port.'
    }
}
if ($Port -ne $RequestedPort) {
    Write-Host "Port $RequestedPort is occupied. Using $Port instead." -ForegroundColor Yellow
}
$Url="http://127.0.0.1:$Port/cube-sphere/earth-lab/index.html"
$HealthUrl="http://127.0.0.1:$Port/_afterfall/health"
$ModuleUrl="http://127.0.0.1:$Port/cube-sphere/earth-lab/earth-app.mjs"
$Server=$null
Write-Host 'AFTERFALL - EarthLab L1.1 (local Windows test)' -ForegroundColor Cyan
Write-Host "Project folder: $Root"
try {
    $Server=Start-Process -FilePath $Node.Source -ArgumentList @("`"$ServerJs`"","$Port") -WorkingDirectory $Root -WindowStyle Hidden -PassThru
    $Ready=$false
    for ($Attempt=0;$Attempt -lt 40;$Attempt++) {
        Start-Sleep -Milliseconds 250
        if ($Server.HasExited) { throw "Node web server stopped (exit code $($Server.ExitCode))." }
        try {
            $Health=Invoke-RestMethod -Uri $HealthUrl -TimeoutSec 2 -ErrorAction Stop
            if ($Health.ready -ne $true) {
                throw "EarthLab files missing: $($Health.missing -join ', ')"
            }
            if ($Health.root -ne $Root) {
                throw "Incorrect served folder: $($Health.root) (expected $Root)"
            }
            $Mjs=Invoke-WebRequest -Uri $ModuleUrl -Method Head -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
            $Mime=[string]$Mjs.Headers['Content-Type']
            if ($Mjs.StatusCode -ne 200 -or $Mime -notmatch '^text/javascript\b') {
                throw "earth-app.mjs could not load correctly (HTTP $($Mjs.StatusCode), MIME $Mime)."
            }
            $Ready=$true
            break
        }
        catch {
            if ($Attempt -eq 39) { throw "Local server diagnostics failed: $($_.Exception.Message)" }
        }
    }
    if (-not $Ready) { throw "Local server was not ready: $HealthUrl" }
    Write-Host "ES module check PASSED (HTTP 200, MIME: $Mime)" -ForegroundColor Green
    Write-Host "Opening: $Url" -ForegroundColor Green
    Start-Process $Url
    Write-Host 'Press Enter to stop this server after testing.'
    [void](Read-Host)
}
finally {
    if ($Server -and -not $Server.HasExited) {
        Stop-Process -Id $Server.Id -Force -ErrorAction SilentlyContinue
    }
}
