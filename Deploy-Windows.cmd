@echo off
setlocal
cd /d "%~dp0fitpulse" || goto fail
if not exist "fitpulse_server\web\site\coach.html" goto fail
where dart >nul 2>&1
if errorlevel 1 (
  echo Install the current Dart SDK from https://dart.dev/get-dart and reopen this script.
  goto fail
)
set "PATH=%LOCALAPPDATA%\Dart\install\bin;%LOCALAPPDATA%\Pub\Cache\bin;%PATH%"
where scloud >nul 2>&1
if errorlevel 1 (
  echo Installing the official Serverpod Cloud CLI with Dart...
  call dart install serverpod_cloud_cli
  if errorlevel 1 goto fail
)
call dart pub get
if errorlevel 1 goto fail
echo Use your CodeStorm account. Choose a NEW trial project. No database is required.
echo Check trial details before confirming in the console. This will upload the FitPulse demo.
choice /C YN /M "Launch the Serverpod Cloud deployment"
if errorlevel 2 exit /b 0
if errorlevel 1 goto launch
exit /b 1
:launch
call scloud launch
if errorlevel 1 goto fail
echo Test the Web URL in a private window before submitting it on Unstop.
pause
exit /b 0
:fail
echo Setup or launch stopped. Check the message above.
pause
exit /b 1
