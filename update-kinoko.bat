@echo off
rem Gets the latest Kinoko from GitHub and rebuilds it. Your library is kept (it lives in your browser).
cd /d "%~dp0"
git pull || (echo Couldn't download the update. & pause & exit /b 1)
call npm install || (pause & exit /b 1)
call npm run build || (pause & exit /b 1)
echo Updated. Run start-kinoko.bat to start it.
pause
