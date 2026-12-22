@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22.24 or newer is required.
  pause
  exit /b 1
)
node platform\launcher\start.mjs --open
if errorlevel 1 (
  pause
  exit /b 1
)
