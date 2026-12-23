@echo off
setlocal
cd /d "%~dp0"
if exist "%~dp0platform\launcher\runtime\node\node.exe" (
  "%~dp0platform\launcher\runtime\node\node.exe" "%~dp0platform\launcher\start.mjs" --portable --open
) else (
  where node >nul 2>nul
  if errorlevel 1 (
    echo Node.js 22.24 or newer is required.
    pause
    exit /b 1
  )
  node "%~dp0platform\launcher\start.mjs" --open
)
if errorlevel 1 (
  pause
  exit /b 1
)
