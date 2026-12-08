@echo off
cd /d "%~dp0"
if not exist "node_modules\ws\package.json" call npm ci --omit=dev
if not exist "node_modules\ws\package.json" (
  echo Dependency installation failed. Run npm ci in this folder and try again.
  pause
  exit /b 1
)
start "" "http://127.0.0.1:4173"
node server.mjs
