# One-command local development launcher for Sophtrix
$ErrorActionPreference = "Stop"

Write-Host "Starting Sophtrix Backend (FastAPI on http://127.0.0.1:8000)..." -ForegroundColor Cyan
$backend = Start-Process -FilePath "python" -ArgumentList "-m", "uvicorn", "backend.app.main:app", "--reload", "--port", "8000" -PassThru -NoNewWindow

try {
    Write-Host "Starting Sophtrix Frontend (Vite on http://localhost:5173)..." -ForegroundColor Green
    npm --prefix frontend run dev
}
finally {
    if ($backend -and -not $backend.HasExited) {
        Write-Host "Stopping Sophtrix Backend..." -ForegroundColor Yellow
        Stop-Process -Id $backend.Id -Force
    }
}
