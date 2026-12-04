@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "C:\Control S Hub\scripts\wms-agendado.mjs" INICIAL > "C:\Control S Hub\logs\wms-agendado-inicial.log" 2>&1
