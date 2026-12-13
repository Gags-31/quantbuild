@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Installing dependencies...
  call npm install
)
echo.
echo Starting StudSmartDude on http://localhost:3000
echo.
call npm run dev
pause
