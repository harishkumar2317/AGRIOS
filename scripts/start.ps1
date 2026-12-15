<#
.SYNOPSIS
    Starts the full AgriOS stack (PostgreSQL check → FastAPI backend → Next.js frontend).

.EXAMPLE
    ./scripts/start.ps1
    ./scripts/start.ps1 -BackendPort 8000 -FrontendPort 3000 -SkipSeed
#>
[CmdletBinding()]
param(
    [int]$BackendPort = 8000,
    [int]$FrontendPort = 3000,
    [switch]$SkipSeed,
    [switch]$NoFrontend
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

function Write-Step($msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }

# 1. PostgreSQL ------------------------------------------------------------
Write-Step "Checking PostgreSQL"
$pg = Get-Service -Name "postgresql*" -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq "Running" }
if (-not $pg) {
    Write-Warning "PostgreSQL service is not running."
    $start = Read-Host "Start it now? [y/N]"
    if ($start -match '^[Yy]') {
        Get-Service -Name "postgresql*" | Where-Object { $_.Status -ne "Running" } | Start-Service
        Start-Sleep -Seconds 3
    } else {
        Write-Error "PostgreSQL is required. Aborting."
    }
}
Write-Host "    PostgreSQL is running."

# 2. Backend environment ---------------------------------------------------
Write-Step "Checking backend configuration"
$backendDir = Join-Path $root "backend"
if (-not (Test-Path (Join-Path $backendDir ".env"))) {
    Copy-Item (Join-Path $backendDir ".env.example") (Join-Path $backendDir ".env")
    Write-Host "    Created backend/.env from .env.example (edit DATABASE_URL if needed)."
}

# 3. Database --------------------------------------------------------------
Write-Step "Ensuring database schema and demo data"
Push-Location $backendDir
try {
    if (-not $SkipSeed) {
        python scripts/seed.py
        if ($LASTEXITCODE -ne 0) { Write-Warning "Seeding reported a problem - continuing anyway." }
    }
} finally {
    Pop-Location
}

# 4. Backend ---------------------------------------------------------------
Write-Step "Starting FastAPI backend on http://localhost:$BackendPort"
$backendJob = Start-Job -ScriptBlock {
    param($dir, $port)
    Set-Location $dir
    python -m uvicorn app.main:app --host 127.0.0.1 --port $port
} -ArgumentList $backendDir, $BackendPort

Start-Sleep -Seconds 6
try {
    $health = Invoke-RestMethod -Uri "http://localhost:$BackendPort/api/health" -TimeoutSec 10
    Write-Host "    Backend healthy: db=$($health.database) model=$($health.disease_model) market=$($health.market_source)" -ForegroundColor Green
} catch {
    Write-Warning "Backend health check failed: $($_.Exception.Message)"
    Write-Warning "Inspect the job output with: Receive-Job $backendJob.Id"
}

# 5. Frontend --------------------------------------------------------------
if ($NoFrontend) {
    Write-Host "`nBackend running. Stop it with: Stop-Job $backendJob.Id" -ForegroundColor Yellow
    return
}

Write-Step "Starting Next.js frontend on http://localhost:$FrontendPort"
$frontendDir = Join-Path $root "frontend"
if (-not (Test-Path (Join-Path $frontendDir "node_modules"))) {
    Write-Host "    Installing frontend dependencies..."
    Push-Location $frontendDir
    npm install
    Pop-Location
}
if (-not (Test-Path (Join-Path $frontendDir ".env.local"))) {
    Copy-Item (Join-Path $frontendDir ".env.example") (Join-Path $frontendDir ".env.local")
}

Write-Host "`n-------------------------------------------------------------" -ForegroundColor Cyan
Write-Host " AgriOS is starting" -ForegroundColor Cyan
Write-Host "   Frontend : http://localhost:$FrontendPort" -ForegroundColor White
Write-Host "   Backend  : http://localhost:$BackendPort  (docs at /docs)" -ForegroundColor White
Write-Host "   Press Ctrl+C to stop both." -ForegroundColor White
Write-Host "-------------------------------------------------------------" -ForegroundColor Cyan

try {
    Push-Location $frontendDir
    npm run dev -- -p $FrontendPort
} finally {
    Pop-Location
    Stop-Job $backendJob -ErrorAction SilentlyContinue
    Remove-Job $backendJob -ErrorAction SilentlyContinue
}
