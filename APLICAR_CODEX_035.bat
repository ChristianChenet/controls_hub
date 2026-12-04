@echo off
setlocal EnableExtensions EnableDelayedExpansion
set "RAIZ=C:\Control S Hub"
set "LOG=%RAIZ%\logs\codex_aplicar_035_%DATE:~-4%%DATE:~3,2%%DATE:~0,2%_%TIME:~0,2%%TIME:~3,2%%TIME:~6,2%.log"
set "LOG=%LOG: =0%"
if not exist "%RAIZ%\logs" mkdir "%RAIZ%\logs"
call :log "=================================================="
call :log "Control S Hub - atualizacao Codex 035"
call :log "=================================================="
call :log "Parando servicos do Control S Hub..."
sc stop ControlSHubFrontend >> "%LOG%" 2>&1
sc stop ControlSHubBackend >> "%LOG%" 2>&1
timeout /t 5 /nobreak >nul

cd /d "%RAIZ%"
call :log "Aplicando ZIP sem migrations gerais..."
echo N|"%RAIZ%\APLICAR_ZIP_ATUALIZACAO_SERVIDOR.bat" >> "%LOG%" 2>&1
if errorlevel 1 goto :falha

if not defined DATABASE_URL (
  echo Configure DATABASE_URL antes de executar este script.
  exit /b 1
)
call :log "Aplicando migration 035_permissao_alterar_frete_apos_cte.sql..."
psql "%DATABASE_URL%" -v ON_ERROR_STOP=1 -f "%RAIZ%\database\migrations\035_permissao_alterar_frete_apos_cte.sql" >> "%LOG%" 2>&1
if errorlevel 1 goto :falha

call :log "Subindo servicos do Control S Hub..."
sc start ControlSHubBackend >> "%LOG%" 2>&1
sc start ControlSHubFrontend >> "%LOG%" 2>&1
timeout /t 5 /nobreak >nul

call :log "Status final dos servicos:"
sc query ControlSHubBackend >> "%LOG%" 2>&1
sc query ControlSHubFrontend >> "%LOG%" 2>&1
call :log "Atualizacao concluida com sucesso."
exit /b 0

:falha
call :log "FALHA na atualizacao. Tentando subir servicos novamente."
sc start ControlSHubBackend >> "%LOG%" 2>&1
sc start ControlSHubFrontend >> "%LOG%" 2>&1
exit /b 1

:log
echo %~1
>> "%LOG%" echo %~1
exit /b 0
