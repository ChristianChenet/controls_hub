@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "C:\Control S Hub\scripts\wms-servidor.mjs" migrar-selecao > "C:\Control S Hub\logs\wms-selecao-servidor.log" 2>&1
