@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "C:\Control S Hub\scripts\balanco-escopo-servidor.mjs" > "C:\Control S Hub\logs\balanco-escopo-migracao.log" 2>&1
echo EXITCODE=%ERRORLEVEL%>> "C:\Control S Hub\logs\balanco-escopo-migracao.log"
