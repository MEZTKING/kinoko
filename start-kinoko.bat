@echo off
rem Starts Kinoko on this computer at http://localhost:3000. Close this window to stop it.
cd /d "%~dp0"
where node >nul 2>nul || (echo Kinoko needs Node.js 20 or newer. Get it from https://nodejs.org then run this again. & pause & exit /b 1)
if not exist node_modules (
  echo First run: installing, this takes a few minutes...
  call npm install || goto fail
)
if not exist .next\BUILD_ID (
  echo Building Kinoko, this takes 1 to 2 minutes...
  call npm run build || goto fail
)
start "" cmd /c "timeout /t 6 >nul & start http://localhost:3000/tracked"
call npm start
exit /b 0
:fail
echo Something went wrong above. Nothing was changed on your computer apart from this folder.
pause
exit /b 1
