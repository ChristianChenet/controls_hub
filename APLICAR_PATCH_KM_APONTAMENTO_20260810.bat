@echo off
if not defined PGPASSWORD (
  echo Configure PGPASSWORD antes de executar este script.
  exit /b 1
)
if exist "C:\Program Files\PostgreSQL\17\bin\psql.exe" (
  "C:\Program Files\PostgreSQL\17\bin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -d controlshub -v ON_ERROR_STOP=1 -f "C:\Control S Hub\database\scripts\PATCH_KM_APONTAMENTO_20260810.sql"
) else (
  "C:\Program Files\PostgreSQL\16\bin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -d controlshub -v ON_ERROR_STOP=1 -f "C:\Control S Hub\database\scripts\PATCH_KM_APONTAMENTO_20260810.sql"
)
set PGPASSWORD=
