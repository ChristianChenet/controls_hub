@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "C:\Control S Hub\scripts\diagnosticar-serie-conferencia.mjs" %1 > "C:\Control S Hub\logs\diagnosticar-serie-conferencia.log" 2>&1
