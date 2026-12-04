@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "C:\Control S Hub\scripts\wms-preparar-agendamentos.mjs" > "C:\Control S Hub\logs\wms-preparar-agendamentos.log" 2>&1
