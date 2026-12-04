@echo off
cd /d "C:\Control S Hub"
node scripts\portal-transportadora-servidor.mjs > logs\portal-transportadora-migracao.log 2>&1
echo EXITCODE=%ERRORLEVEL%>> logs\portal-transportadora-migracao.log
exit /b %ERRORLEVEL%

