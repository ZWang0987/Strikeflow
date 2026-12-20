@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 (
  python -I "relay\host.py" --local
) else (
  py -3 -I "relay\host.py" --local
)
pause
