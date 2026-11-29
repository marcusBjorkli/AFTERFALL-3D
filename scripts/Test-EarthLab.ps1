# Run from repository root: .\scripts\Test-EarthLab.ps1
$ErrorActionPreference='Stop'
$Root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Push-Location $Root
try {
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        throw 'Node.js is required for CPU tests. Install Node.js LTS and retry.'
    }
    Write-Host "AFTERFALL Earth-sized planet and hydrology regression tests" -ForegroundColor Cyan
    & node --test cube-sphere/tests/planet-scale.test.mjs cube-sphere/earth-lab/earth-model.test.mjs cube-sphere/earth-lab/hydrology-model.test.mjs cube-sphere/earth-lab/hydrology-calibration.test.mjs cube-sphere/earth-lab/coupled-hydrology.test.mjs cube-sphere/earth-lab/hydrology-inspector.test.mjs cube-sphere/earth-lab/hydrology-analysis-map.test.mjs cube-sphere/earth-lab/hydrology-natural-drainage.test.mjs cube-sphere/earth-lab/watershed-supercluster.test.mjs cube-sphere/earth-lab/planet-climate-biomes.test.mjs cube-sphere/earth-lab/biome-calibration.test.mjs cube-sphere/earth-lab/polar-seasonal-lighting.test.mjs cube-sphere/earth-lab/climate-hydrology-h5.test.mjs cube-sphere/earth-lab/watershed-inflow-h51.test.mjs
    if ($LASTEXITCODE -ne 0) { throw "Tests failed (node exit code $LASTEXITCODE)" }
    Write-Host "CPU / procedural / topology / hydrology checks PASSED" -ForegroundColor Green
    Write-Host "Browser and device tests are separate and not implied by this result."
} finally {
    Pop-Location
}
