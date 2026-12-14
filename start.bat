@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

echo ========================================================
echo   CleanYourDroid — Windows Launcher
echo ========================================================

where py >nul 2>nul
if %errorlevel%==0 (
  py -3 scripts\ui_server.py --port 8765 --open %*
  goto :done
)

where python >nul 2>nul
if %errorlevel%==0 (
  python scripts\ui_server.py --port 8765 --open %*
  goto :done
)

echo [Error] Python 3 not found. Please install Python 3.9+ from https://www.python.org/
pause
exit /b 1

:done
if not %errorlevel%==0 pause
