@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "C:\Control S Hub\scripts\wms-carga-decis.mjs" previa > "C:\Control S Hub\logs\wms-carga-decis-previa.log" 2>&1
