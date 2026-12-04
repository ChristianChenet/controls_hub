@echo off
cd /d "C:\Control S Hub"
if not defined PGPASSWORD (
  echo Configure PGPASSWORD antes de executar este script.
  exit /b 1
)
"C:\Program Files\PostgreSQL\17\bin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -d controlshub -v ON_ERROR_STOP=1 -f "C:\Control S Hub\APLICAR_PATCH_KM_COORDENADOR.sql"
set PGPASSWORD=
call npm.cmd run build --workspace apps/backend
call npm.cmd run build --workspace apps/frontend
call "C:\Control S Hub\REINICIAR_SISTEMA.bat"
